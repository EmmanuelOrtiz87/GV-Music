import type { MusicTrack } from "./jamendo.js";

/*
 * Openverse (api.openverse.org) — agregador oficial de audio Creative Commons.
 * Un solo endpoint consulta Jamendo, Free Music Archive y otros catálogos CC
 * sin API key (límite anónimo: 20/min, 200/día).
 */

export const OPENVERSE_AUDIO_URL = "https://api.openverse.org/v1/audio/";

export interface OpenverseAudioResult {
  readonly id?: unknown;
  readonly title?: unknown;
  readonly creator?: unknown;
  readonly foreign_landing_url?: unknown;
  readonly url?: unknown;
  readonly license?: unknown;
  readonly license_version?: unknown;
  readonly license_url?: unknown;
  readonly provider?: unknown;
  readonly genres?: unknown;
  readonly duration?: unknown;
  readonly thumbnail?: unknown;
  readonly audio_set?: { readonly title?: unknown } | null;
}

export interface OpenverseAudioResponse {
  readonly results?: unknown;
}

const LICENSE_LABELS: Record<string, string> = {
  by: "CC BY", by_sa: "CC BY-SA", by_nc: "CC BY-NC", by_nc_sa: "CC BY-NC-SA",
  by_nd: "CC BY-ND", by_nc_nd: "CC BY-NC-ND", cc0: "CC0", pdm: "Dominio público",
};

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function httpsUrl(value: unknown): string | undefined {
  const candidate = text(value);
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function parseOpenverseTracks(payload: unknown): MusicTrack[] {
  if (!payload || typeof payload !== "object") return [];
  const results = (payload as OpenverseAudioResponse).results;
  if (!Array.isArray(results)) return [];
  return results
    .filter((item): item is OpenverseAudioResult => Boolean(item) && typeof item === "object")
    .map((item) => {
      const id = text(item.id);
      const title = text(item.title);
      const url = httpsUrl(item.url);
      if (!id || !title || !url) return undefined;
      const licenseKey = text(item.license) ?? "";
      const licenseUrl = httpsUrl(item.license_url);
      const licenseLabel = LICENSE_LABELS[licenseKey] ?? licenseKey.toUpperCase();
      const version = text(item.license_version);
      const genres = Array.isArray(item.genres)
        ? item.genres.filter((genre): genre is string => typeof genre === "string").slice(0, 3)
        : [];
      return {
        id: `openverse-${id}`,
        title,
        artist: text(item.creator) ?? text(item.provider) ?? "Openverse",
        album: text(item.audio_set?.title) ?? (genres.length ? genres.join(" · ") : "Openverse CC"),
        license: `${licenseLabel}${version ? ` ${version}` : ""}${licenseUrl ? ` · ${licenseUrl}` : ""}`,
        source: `Openverse · ${text(item.provider) ?? "cc"}`,
        url,
        reference: httpsUrl(item.foreign_landing_url) ?? "",
        mood: genres.includes("ambient") || genres.includes("downtempo") ? "Atmospheric" : "Focus",
        ...(httpsUrl(item.thumbnail) ? { artwork: httpsUrl(item.thumbnail) } : {}),
        ...(typeof item.duration === "number" && item.duration > 0 ? { durationSeconds: Math.round(item.duration / 1000) } : {}),
      } as MusicTrack;
    })
    .filter((track): track is MusicTrack => Boolean(track));
}

export async function searchOpenverse(query: string, fetcher: typeof fetch = fetch): Promise<MusicTrack[]> {
  if (!query.trim()) return [];
  const params = new URLSearchParams({ q: query.trim(), page_size: "20", category: "music" });
  const response = await fetcher(`${OPENVERSE_AUDIO_URL}?${params.toString()}`);
  if (response.status === 429) throw new Error("Openverse: límite anónimo alcanzado (200/día). Intenta más tarde o registra una API key gratuita.");
  if (!response.ok) throw new Error(`Openverse API respondió ${response.status}.`);
  return parseOpenverseTracks(await response.json());
}
