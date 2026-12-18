import type { MusicTrack } from "./jamendo.js";

/*
 * Spotify Podcasts — embed oficial por iframe, sin API ni credenciales.
 * Igual que YouTube en domain.ts: playbackMode "official-embed" (no se extrae
 * audio, no entra a la cola local). Catálogo SEMILLA curado con IDs verificados
 * (2026-10-29); Spotify no permite búsqueda sin OAuth, así que el grow-path es
 * pegar una URL de show/episodio en la búsqueda del catálogo.
 */

export interface SpotifyPodcast {
  readonly id: string;
  readonly name: string;
  readonly categories: readonly string[];
  readonly lang: string;
}

export const SPOTIFY_PODCAST_CATALOG: readonly SpotifyPodcast[] = [
  { id: "3CF9ANEicXGxEROA3cOryE", name: "6 Minute English (BBC)", categories: ["language", "news"], lang: "en" },
  { id: "3wSLMyngTcRLDyI5PKLdmx", name: "Learning English For Work (BBC)", categories: ["language"], lang: "en" },
  { id: "7l4KpwrKmT4tVu3kdEfsPZ", name: "Learning English Vocabulary (BBC)", categories: ["language"], lang: "en" },
  { id: "33450hhCQdEEqRpd4w1TBe", name: "Learning English Conversations (BBC)", categories: ["language"], lang: "en" },
  { id: "2cOv2r93UovlubXwlTrTMI", name: "BBC Learning English – 6 Minute English", categories: ["language"], lang: "en" },
  { id: "2MAi0BvDc6GTFvKFPXnkCL", name: "Lex Fridman Podcast", categories: ["tech", "science", "talks"], lang: "en" },
  { id: "6wVeXmXdT9nh5QKiZxPSmy", name: "The Daily (The New York Times)", categories: ["news"], lang: "en" },
];

export interface ParsedSpotifyUrl {
  readonly type: "show" | "episode" | "playlist" | "album";
  readonly id: string;
}

/** Acepta open.spotify.com/{type}/{id} (con o sin /intl-xx/), spotify:type:id y querystrings. */
export function parseSpotifyUrl(raw: string): ParsedSpotifyUrl | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const web = value.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(show|episode|playlist|album)\/([A-Za-z0-9]+)/);
  if (web) return { type: web[1] as ParsedSpotifyUrl["type"], id: web[2] };
  const uri = value.match(/spotify:(show|episode|playlist|album):([A-Za-z0-9]+)/);
  if (uri) return { type: uri[1] as ParsedSpotifyUrl["type"], id: uri[2] };
  return null;
}

export function spotifyEmbedUrl(type: ParsedSpotifyUrl["type"], id: string): string {
  return `https://open.spotify.com/embed/${type}/${id}?utm_source=gv-music`;
}

/** Filtra el catálogo semilla por query (nombre, categoría o idioma); vacío = todo. */
export function searchSpotifyCatalog(query: string): SpotifyPodcast[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...SPOTIFY_PODCAST_CATALOG];
  return SPOTIFY_PODCAST_CATALOG.filter((podcast) =>
    podcast.name.toLowerCase().includes(q)
    || podcast.categories.some((c) => c.includes(q))
    || podcast.lang.includes(q));
}

/** Card con embed oficial; el play sucede dentro del iframe (same "official-embed" que YouTube). */
export function podcastRow(podcast: SpotifyPodcast): string {
  const embed = spotifyEmbedUrl("show", podcast.id);
  const tags = podcast.categories.map((c) => `#${c}`).join(" ");
  return `
    <div class="library-row podcast-row" data-podcast="${podcast.id}">
      <div class="podcast-meta">
        <strong>${podcast.name}</strong>
        <span class="track-artist">${tags}</span>
      </div>
      <iframe src="${embed}" width="100%" height="152" loading="lazy" frameborder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        title="${podcast.name}"></iframe>
    </div>`;
}

/** Si la query es una URL/URI de Spotify → card directa de ese show/episodio. */
export function podcastRowFromUrl(raw: string): string | null {
  const parsed = parseSpotifyUrl(raw);
  if (!parsed) return null;
  const name = `Spotify ${parsed.type} · ${parsed.id.slice(0, 8)}…`;
  return `
    <div class="library-row podcast-row" data-podcast="${parsed.id}">
      <div class="podcast-meta"><strong>${name}</strong><span class="track-artist">#custom</span></div>
      <iframe src="${spotifyEmbedUrl(parsed.type, parsed.id)}" width="100%" height="152" loading="lazy" frameborder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        title="${name}"></iframe>
    </div>`;
}

// Type-check helper: garantiza que el módulo sigue alineado al dominio de pistas.
export type PodcastTrackLike = Pick<MusicTrack, "id" | "title" | "artist">;
