export const JAMENDO_TRACKS_URL = "https://api.jamendo.com/v3.0/tracks/";

export interface MusicTrack {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly license: string;
  readonly source: string;
  readonly url: string;
  readonly reference: string;
  readonly mood: string;
  readonly videoId?: string;
  readonly artwork?: string;
  readonly durationSeconds?: number;
  /** Absolute path for Tauri-picked local files — revives the track next session. */
  readonly localPath?: string;
}

export interface JamendoTrackResult {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly artist_name?: unknown;
  readonly album_name?: unknown;
  readonly license_ccurl?: unknown;
  readonly shareurl?: unknown;
  readonly audio?: unknown;
  readonly duration?: unknown;
  readonly image?: unknown;
}

export interface JamendoResponse {
  readonly results?: unknown;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function httpsUrl(value: unknown): string | undefined {
  const candidate = stringValue(value);
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function parseJamendoTracks(payload: unknown): MusicTrack[] {
  if (!payload || typeof payload !== "object") return [];
  const results = (payload as JamendoResponse).results;
  if (!Array.isArray(results)) return [];

  return results
    .filter((item): item is JamendoTrackResult => Boolean(item) && typeof item === "object")
    .map((item) => {
      const id = typeof item.id === "number" && Number.isFinite(item.id) ? String(item.id) : stringValue(item.id);
      const title = stringValue(item.name);
      const audio = httpsUrl(item.audio);
      const reference = httpsUrl(item.shareurl);
      if (!id || !title || !audio || !reference) return undefined;
      const licenseUrl = httpsUrl(item.license_ccurl);
      const artwork = httpsUrl(item.image);
      return {
        id: `jamendo-${id}`,
        title,
        artist: stringValue(item.artist_name) ?? "Artista Jamendo",
        album: stringValue(item.album_name) ?? "Jamendo",
        license: licenseUrl ? `Creative Commons · ${licenseUrl}` : "Licencia Jamendo · revisar ficha",
        source: "Jamendo",
        url: audio,
        reference,
        mood: "Atmospheric",
        ...(artwork ? { artwork } : {}),
      } satisfies MusicTrack;
    })
    .filter((track): track is MusicTrack => Boolean(track));
}

export async function searchJamendo(
  query: string,
  clientId: string,
  fetcher: typeof fetch = fetch,
): Promise<MusicTrack[]> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) throw new Error("Configura un client_id oficial de Jamendo en Conexiones.");
  if (!query.trim()) return [];

  const params = new URLSearchParams({
    client_id: trimmedClientId,
    format: "json",
    limit: "24",
    search: query.trim(),
    audioformat: "mp32",
  });
  const response = await fetcher(`${JAMENDO_TRACKS_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Jamendo API respondió ${response.status}.`);
  return parseJamendoTracks(await response.json());
}
