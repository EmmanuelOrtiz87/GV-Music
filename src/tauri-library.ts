/**
 * Tauri-native library access (P2-#22) — real file picker + multi-session
 * persistence by absolute path.
 *
 * Browser mode keeps the File System Access + IndexedDB handles flow in
 * main.ts; under Tauri (WebView2) the FS Access handle persistence is not
 * reliable, so we use the native dialog plugin to pick files and the fs
 * plugin to read them from disk on every session — paths never expire, the
 * library survives restarts without re-import.
 */

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export interface NativeLibraryState {
  trackIndex: unknown[];
  playlists: unknown[];
  recentIds: string[];
  queue: string[];
  currentTrackId?: string;
  playback?: { volume?: number; repeatMode?: string; shuffle?: boolean };
  providerConnections: unknown[];
}

export async function loadNativeLibraryState(): Promise<NativeLibraryState | null> {
  if (!isTauri()) return null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const payload = await invoke<string | null>("library_load");
    if (!payload) return null;
    const parsed = JSON.parse(payload) as NativeLibraryState;
    return parsed && Array.isArray(parsed.trackIndex) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveNativeLibraryState(state: NativeLibraryState): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("library_save", { payload: JSON.stringify(state) });
  } catch {
    // localStorage remains the browser-compatible fallback.
  }
}

const AUDIO_EXTENSIONS = ["mp3", "ogg", "oga", "wav", "flac", "m4a", "aac", "opus"];

export interface TauriPick {
  file: File;
  /** Absolute path on disk — persisted so the track revives next session. */
  path: string;
}

/** Opens the native multi-file dialog and eagerly reads the picked files. */
export async function tauriPickAudioFiles(): Promise<TauriPick[]> {
  const dialog = await import("@tauri-apps/plugin-dialog");
  const fs = await import("@tauri-apps/plugin-fs");
  const picked = await dialog.open({
    multiple: true,
    title: "Gentle Music — importar audio",
    filters: [{ name: "Audio", extensions: AUDIO_EXTENSIONS }],
  });
  const paths = Array.isArray(picked) ? picked : picked ? [picked] : [];
  const out: TauriPick[] = [];
  for (const path of paths) {
    try {
      const bytes = await fs.readFile(path);
      const name = path.split(/[\\/]/).pop() ?? "audio";
      const ext = name.split(".").pop()?.toLowerCase() ?? "";
      const file = new File([bytes], name, {
        type: `audio/${ext === "mp3" ? "mpeg" : ext}`,
      });
      out.push({ file, path });
    } catch {
      /* unreadable file — skip, best effort */
    }
  }
  return out;
}

/** Reads a persisted absolute path back into a playable blob URL. */
export async function tauriReviveUrl(path: string): Promise<string> {
  const fs = await import("@tauri-apps/plugin-fs");
  const bytes = await fs.readFile(path);
  const ext = path.split(".").pop()?.toLowerCase() ?? "mpeg";
  const blob = new Blob([bytes], { type: `audio/${ext === "mp3" ? "mpeg" : ext}` });
  return URL.createObjectURL(blob);
}

/* ── Local API-key proxy (P3-#28) ────────────────────────────────────────
 * In dev the Vite middleware serves /api/epidemic/* and /api/youtube/*; a
 * packaged Tauri app has no Vite server, so the Rust side (src-tauri/src/
 * proxy.rs) runs the same contract on loopback. proxyFetch transparently
 * prefixes those calls with the base URL exposed by `proxy_base_url`.
 */

let proxyBase: string | null | undefined;

async function resolveProxyBase(): Promise<string | null> {
  if (!isTauri()) return null;
  if (proxyBase === undefined) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      proxyBase = await invoke<string>("proxy_base_url");
    } catch {
      proxyBase = null;
    }
  }
  return proxyBase || null;
}

/** Fetch wrapper: under Tauri, `/api/...` routes to the bundled Rust proxy. */
export async function proxyFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  const base = await resolveProxyBase();
  if (!base || typeof input !== "string" || !input.startsWith("/")) {
    return fetch(input, init);
  }
  return fetch(`${base}${input}`, init);
}
