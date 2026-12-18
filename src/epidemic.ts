import type { MusicTrack } from "./jamendo.js";

export const EPIDEMIC_API_BASE = "https://partner-content-api.epidemicsound.com";

interface EpidemicTrack {
  readonly id?: unknown;
  readonly title?: unknown;
  readonly mainArtists?: unknown;
  readonly length?: unknown;
  readonly isPreviewOnly?: unknown;
  readonly images?: { readonly default?: unknown };
}

interface EpidemicTracksResponse {
  readonly tracks?: unknown;
}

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

export function parseEpidemicTracks(payload: unknown): MusicTrack[] {
  if (!payload || typeof payload !== "object") return [];
  const tracks = (payload as EpidemicTracksResponse).tracks;
  if (!Array.isArray(tracks)) return [];

  return tracks
    .filter((item): item is EpidemicTrack => Boolean(item) && typeof item === "object")
    .map((item) => {
      const id = text(item.id);
      const title = text(item.title);
      if (!id || !title) return undefined;
      const artists = Array.isArray(item.mainArtists)
        ? item.mainArtists.filter((artist): artist is string => typeof artist === "string").join(", ")
        : "Epidemic Sound";
      const artwork = httpsUrl(item.images?.default);
      return {
        id: `epidemic-${id}`,
        title,
        artist: artists || "Epidemic Sound",
        album: "Epidemic Sound",
        license: item.isPreviewOnly === true ? "Preview oficial · licencia de cuenta requerida para publicar" : "Licencia Epidemic Sound · revisar cuenta",
        source: "Epidemic Sound",
        url: "",
        reference: `https://www.epidemicsound.com/music/${encodeURIComponent(id)}/`,
        mood: "Atmospheric",
        ...(artwork ? { artwork } : {}),
        ...(typeof item.length === "number" ? { durationSeconds: item.length } : {}),
      } as MusicTrack;
    })
    .filter((track): track is MusicTrack => Boolean(track));
}

function requireToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) throw new Error("Configura un token Bearer del Partner API de Epidemic Sound.");
  return trimmed;
}

async function epidemicFetch(path: string, token: string, fetcher: typeof fetch): Promise<Response> {
  const response = await fetcher(`${EPIDEMIC_API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${requireToken(token)}`, Accept: "application/json" },
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Epidemic Sound rechazó el token. Una API key de cuenta no sustituye al token Partner/User.");
    throw new Error(`Epidemic Sound respondió ${response.status}.`);
  }
  return response;
}

export async function searchEpidemic(
  query: string,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<MusicTrack[]> {
  if (!query.trim()) return [];
  const params = new URLSearchParams({ term: query.trim(), limit: "24", sort: "Relevance", order: "Asc" });
  const response = await epidemicFetch(`/v0/tracks/search?${params.toString()}`, token, fetcher);
  return parseEpidemicTracks(await response.json());
}

export async function getEpidemicStream(
  trackId: string,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const rawId = trackId.replace(/^epidemic-/u, "");
  const response = await epidemicFetch(`/v0/tracks/${encodeURIComponent(rawId)}/stream`, token, fetcher);
  const payload = await response.json() as { url?: unknown };
  const url = httpsUrl(payload.url);
  if (!url) throw new Error("Epidemic Sound no devolvió una URL temporal de reproducción.");
  return url;
}

export async function configureEpidemicApiKey(apiKey: string, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher("/api/epidemic/configure", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: apiKey.trim() }),
  });
  if (!response.ok) throw new Error("No se pudo configurar la API key en el proxy local.");
}

export async function searchEpidemicProxy(query: string, fetcher: typeof fetch = fetch): Promise<MusicTrack[]> {
  const params = new URLSearchParams({ term: query.trim() });
  const response = await fetcher(`/api/epidemic/search?${params.toString()}`);
  if (!response.ok) throw await proxyError(response, "búsqueda");
  return parseEpidemicTracks(await response.json());
}

export async function getEpidemicStreamProxy(trackId: string, fetcher: typeof fetch = fetch): Promise<string> {
  const rawId = trackId.replace(/^epidemic-/u, "");
  const response = await fetcher(`/api/epidemic/stream/${encodeURIComponent(rawId)}`);
  if (!response.ok) throw await proxyError(response, "reproducción");
  const payload = await response.json() as { url?: unknown };
  const url = httpsUrl(payload.url);
  if (!url) throw new Error("El proxy no devolvió una URL de audio válida.");
  return url;
}

async function proxyError(response: Response, operation: string): Promise<Error> {
  let detail = "";
  try {
    const payload = await response.json() as { error?: unknown; detail?: unknown };
    detail = typeof payload.error === "string"
      ? payload.error
      : typeof payload.detail === "string" ? payload.detail : "";
  } catch {
    // Keep the HTTP status when the proxy returned a non-JSON upstream response.
  }
  return new Error(detail || `Proxy Epidemic Sound respondió ${response.status} durante ${operation}.`);
}
