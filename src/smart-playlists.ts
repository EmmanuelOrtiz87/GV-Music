/**
 * Smart playlists (P2-#22) — declarative rules evaluated over the live track
 * index, materialized as regular playlists (id prefix `smart:`) so the
 * existing playlist UI/play flow consumes them with zero special-casing.
 *
 * Pure and synchronous: recomputed whenever tracks or recents change; user
 * playlists (no `smart:` prefix) are passed through untouched. Types are
 * structural (PlaylistLike) so callers with richer Playlist shapes (e.g.
 * main.ts adds `description`) integrate without adapters.
 */
import type { MusicTrack } from "./jamendo.js";

/** Evidence accompanies the v1 track list. A documented reference never grants permission. */
export function playlistEvidence(playlist: PlaylistLike, index: ReadonlyMap<string, MusicTrack>) {
  return {
    rule: isSmartPlaylist(playlist) ? playlist.id : null,
    entries: playlist.trackIds.map((id) => {
      const track = index.get(id);
      const license = typeof track?.license === "string" ? track.license.trim() || null : null;
      const reference = typeof track?.reference === "string" ? track.reference.trim() || null : null;
      const documented = license && reference && /^https?:\/\//iu.test(reference)
        && /^(?:CC[ -]?BY\b|CC0\b|public domain\b|https?:\/\/(?:www\.)?creativecommons\.org\/(?:licenses|publicdomain)\/)/iu.test(license)
        && !/revisar|verificar|unknown|pending|pendiente|descon[oh]/iu.test(license);
      const availability = !track ? "missing" : !track.url ? "reconnect"
        : /^https?:/iu.test(track.url) ? "remote" : "session";
      return {
        id, availability, title: track?.title ?? null, source: track?.source ?? null,
        license, reference, rightsReview: documented ? "documented" : "pending",
      };
    }),
  };
}
/** Minimal structural shape any playlist representation satisfies. */
export interface PlaylistLike {
  readonly id: string;
  readonly name: string;
  readonly trackIds: readonly string[];
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

/** A computed playlist (always carries stable timestamps when unchanged). */
export interface SmartPlaylist {
  readonly id: string;
  readonly name: string;
  readonly trackIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SmartPlaylistContext {
  readonly tracks: readonly MusicTrack[];
  /** Play order, most recent first. Frequency drives "top played". */
  readonly recentIds: readonly string[];
  readonly now?: number;
}

export const SMART_PREFIX = "smart:";

function basePlaylist(id: string, name: string, trackIds: readonly string[], now: number): SmartPlaylist {
  const iso = new Date(now).toISOString();
  return { id: `${SMART_PREFIX}${id}`, name, trackIds, createdAt: iso, updatedAt: iso };
}

/**
 * Built-in smart playlists:
 *  - top-played: most replayed tracks from recents (needs ≥2 plays).
 *  - unplayed: local tracks never played (not in recents).
 *  - one bucket per provider source (≥2 tracks to be worth a playlist).
 */
export function evaluateSmartPlaylists(ctx: SmartPlaylistContext): SmartPlaylist[] {
  const now = ctx.now ?? Date.now();
  const out: SmartPlaylist[] = [];

  const playCount = new Map<string, number>();
  for (const id of ctx.recentIds) playCount.set(id, (playCount.get(id) ?? 0) + 1);

  const topPlayed = [...playCount.entries()]
    .filter(([id, count]) => count >= 2 && ctx.tracks.some((t) => t.id === id))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  if (topPlayed.length > 0) {
    out.push(basePlaylist("top-played", "★ Top escuchadas", topPlayed, now));
  }

  const played = new Set(ctx.recentIds);
  const unplayed = ctx.tracks.filter((t) => !played.has(t.id) && t.id.startsWith("local-")).map((t) => t.id);
  if (unplayed.length > 0) {
    out.push(basePlaylist("unplayed-local", "Nuevas locales sin escuchar", unplayed, now));
  }

  const bySource = new Map<string, string[]>();
  for (const track of ctx.tracks) {
    const bucket = bySource.get(track.source) ?? [];
    bucket.push(track.id);
    bySource.set(track.source, bucket);
  }
  for (const [source, ids] of [...bySource.entries()].sort((a, b) => b[1].length - a[1].length)) {
    if (ids.length < 2) continue;
    out.push(basePlaylist(`source:${source}`, `${source} · ${ids.length}`, ids, now));
  }

  return out;
}

/** Reconciles smart playlists inside a playlists array (user ones untouched). */
export function reconcileSmartPlaylists<T extends PlaylistLike>(
  playlists: readonly T[],
  ctx: SmartPlaylistContext,
): Array<T | SmartPlaylist> {
  const previous = new Map(
    playlists.filter((p) => p.id.startsWith(SMART_PREFIX)).map((p) => [p.id, p] as const),
  );
  const smart = evaluateSmartPlaylists(ctx).map((s) => {
    // Stable timestamps for unchanged contents — avoids churn for consumers
    // that persist them.
    const prev = previous.get(s.id);
    return prev?.createdAt && sameIds(prev.trackIds, s.trackIds)
      ? { ...s, createdAt: prev.createdAt, updatedAt: prev.updatedAt ?? prev.createdAt }
      : s;
  });
  const user = playlists.filter((p) => !p.id.startsWith(SMART_PREFIX));
  return [...user, ...smart];
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

export function isSmartPlaylist(playlist: { id: string }): boolean {
  return playlist.id.startsWith(SMART_PREFIX);
}
