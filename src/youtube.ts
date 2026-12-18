import type { MusicTrack } from "./jamendo.js";

export interface YouTubeSearchItem {
  readonly id?: { readonly videoId?: unknown };
  readonly snippet?: { readonly title?: unknown; readonly channelTitle?: unknown; readonly thumbnails?: { readonly medium?: { readonly url?: unknown } } };
}

export function parseYouTubeResults(payload: unknown): MusicTrack[] {
  if (!payload || typeof payload !== "object") return [];
  const items = (payload as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is YouTubeSearchItem => Boolean(item) && typeof item === "object")
    .flatMap((item): MusicTrack[] => {
      const videoId = typeof item.id?.videoId === "string" ? item.id.videoId : "";
      const title = typeof item.snippet?.title === "string" ? item.snippet.title : "";
      if (!videoId || !title) return [];
      return [{
        id: `youtube-${videoId}`,
        videoId,
        title: title.replace(/<[^>]+>/gu, ""),
        artist: typeof item.snippet?.channelTitle === "string" ? item.snippet.channelTitle : "YouTube",
        album: "YouTube",
        license: "YouTube · reproducción mediante IFrame oficial",
        source: "YouTube",
        url: "",
        reference: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
        mood: "Atmospheric",
        artwork: typeof item.snippet?.thumbnails?.medium?.url === "string" ? item.snippet.thumbnails.medium.url : undefined,
      } satisfies MusicTrack];
    })
}

export async function searchYouTubeProxy(query: string, fetcher: typeof fetch = fetch): Promise<MusicTrack[]> {
  const response = await fetcher(`/api/youtube/search?term=${encodeURIComponent(query.trim())}`);
  if (!response.ok) {
    let message = `Proxy YouTube respondió ${response.status}.`;
    try {
      const payload = await response.json() as { error?: unknown };
      if (typeof payload.error === "string") message = payload.error;
    } catch {
      // Keep the HTTP status for non-JSON proxy errors.
    }
    throw new Error(message);
  }
  return parseYouTubeResults(await response.json());
}
