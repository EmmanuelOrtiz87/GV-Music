import type { MusicTrack } from "./jamendo.js";

/*
 * Radio Browser (radio-browser.info) — directorio comunitario abierto de
 * estaciones de radio en vivo. API pública sin key (espejos con CORS *).
 * Las estaciones son streams infinitos: se marcan con mood "Live" y la UI
 * desactiva seek/progreso.
 */

export const RADIO_BROWSER_MIRRORS = [
  "https://de1.api.radio-browser.info",
  "https://de2.api.radio-browser.info",
  "https://fi1.api.radio-browser.info",
] as const;

export interface RadioStationResult {
  readonly stationuuid?: unknown;
  readonly name?: unknown;
  readonly url_resolved?: unknown;
  readonly homepage?: unknown;
  readonly favicon?: unknown;
  readonly tags?: unknown;
  readonly country?: unknown;
  readonly language?: unknown;
  readonly codec?: unknown;
  readonly bitrate?: unknown;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function httpsUrl(value: unknown): string | undefined {
  const candidate = text(value);
  if (!candidate) return undefined;
  try {
    return new URL(candidate).toString();
  } catch {
    return undefined;
  }
}

const RADIO_CODECS = /^(mp3|ogg|opus|aac)$/iu;

export function parseRadioStations(payload: unknown): MusicTrack[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .filter((item): item is RadioStationResult => Boolean(item) && typeof item === "object")
    .map((item) => {
      const id = text(item.stationuuid);
      const name = text(item.name);
      const url = httpsUrl(item.url_resolved);
      if (!id || !name || !url) return undefined;
      const codec = text(item.codec) ?? "";
      // El <audio> del navegador reproduce mp3/ogg/opus/aac; el resto (aac+/flash) se descarta.
      if (codec && !RADIO_CODECS.test(codec)) return undefined;
      const tags = (text(item.tags) ?? "").split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 4);
      const country = text(item.country);
      const bitrate = typeof item.bitrate === "number" && item.bitrate > 0 ? `${item.bitrate} kbps` : "";
      const meta = [codec.toUpperCase() || "Stream", bitrate, country].filter(Boolean).join(" · ");
      // Los favicons de las emisoras suelen ser URLs muertas (CDNs renombrados,
      // hosting gratuito caído) que ensucian la consola: la portada de radio es
      // siempre el gradiente EN VIVO, sin imágenes.
      return {
        id: `radio-${id}`,
        title: name,
        artist: tags.length ? tags.join(" · ") : "Radio en vivo",
        album: meta || "Radio en vivo",
        license: "Stream público de la estación · términos de la emisora",
        source: "Radio Browser",
        url,
        reference: httpsUrl(item.homepage) ?? "",
        mood: "Live",
      } satisfies MusicTrack;
    })
    .filter((track): track is MusicTrack => Boolean(track));
}

async function fetchFirstMirror(path: string, fetcher: typeof fetch): Promise<unknown> {
  let lastError = new Error("Radio Browser no disponible.");
  for (const mirror of RADIO_BROWSER_MIRRORS) {
    try {
      const response = await fetcher(`${mirror}${path}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Radio Browser respondió ${response.status}.`);
      return await response.json();
    } catch (error) {
      lastError = error instanceof Error ? error : lastError;
    }
  }
  throw lastError;
}

export async function searchRadioStations(query: string, fetcher: typeof fetch = fetch): Promise<MusicTrack[]> {
  if (!query.trim()) return [];
  const params = new URLSearchParams({
    name: query.trim(),
    limit: "24",
    order: "votes",
    reverse: "true",
    hidebroken: "true",
  });
  return parseRadioStations(await fetchFirstMirror(`/json/stations/search?${params.toString()}`, fetcher));
}

export async function radioStationsByTag(tag: string, fetcher: typeof fetch = fetch): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    tagList: tag.trim().toLowerCase(),
    limit: "24",
    order: "votes",
    reverse: "true",
    hidebroken: "true",
  });
  return parseRadioStations(await fetchFirstMirror(`/json/stations/search?${params.toString()}`, fetcher));
}
