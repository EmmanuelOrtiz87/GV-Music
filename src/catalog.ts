import type { Track, TrackAvailability } from "./domain.js";

export interface CatalogEntry {
  readonly path: string;
  readonly title: string;
  readonly artist?: string;
  readonly album?: string;
  readonly durationSeconds?: number;
}

export interface CatalogSource {
  readonly id: string;
  readonly rootPath: string;
}

export interface CatalogFileSystem {
  listAudioFiles(rootPath: string): Promise<readonly CatalogEntry[]>;
}

export const SUPPORTED_AUDIO_EXTENSIONS = Object.freeze([
  ".aac",
  ".flac",
  ".m4a",
  ".oga",
  ".mp3",
  ".ogg",
  ".wav",
]);

export function isSupportedAudioPath(path: string): boolean {
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  return SUPPORTED_AUDIO_EXTENSIONS.includes(extension);
}

export async function indexSource(
  source: CatalogSource,
  fileSystem: CatalogFileSystem,
): Promise<readonly Track[]> {
  const entries = await fileSystem.listAudioFiles(source.rootPath);

  return entries
    .filter((entry) => isSupportedAudioPath(entry.path))
    .map((entry) => ({
      id: `${source.id}:${entry.path}`,
      path: entry.path,
      title: entry.title,
      artist: entry.artist,
      album: entry.album,
      durationSeconds: entry.durationSeconds,
      availability: "available" satisfies TrackAvailability,
      rights: {
        kind: "unknown" as const,
        offlinePlayback: true,
      },
    }));
}
