export type TrackAvailability = "available" | "missing" | "unsupported";

export type LicenseKind = "owned" | "open" | "licensed" | "unknown" | "blocked";

export interface TrackRights {
  readonly kind: LicenseKind;
  readonly providerId?: string;
  readonly reference?: string;
  readonly offlinePlayback: boolean;
  readonly attribution?: string;
}

export interface Track {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly artist?: string;
  readonly album?: string;
  readonly durationSeconds?: number;
  readonly availability: TrackAvailability;
  readonly rights: TrackRights;
}

export interface Playlist {
  readonly id: string;
  readonly name: string;
  readonly trackIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PlaybackState {
  readonly queue: readonly string[];
  readonly currentTrackId?: string;
  readonly positionSeconds: number;
  readonly paused: boolean;
}

export interface ProviderCapabilities {
  readonly search: boolean;
  readonly streaming: boolean;
  readonly download: boolean;
  readonly offlinePlayback: boolean;
  readonly export: boolean;
}

export interface ProviderConnectorManifest {
  readonly providerId: string;
  readonly displayName: string;
  readonly capabilities: ProviderCapabilities;
  readonly oauthScopes: readonly string[];
  readonly termsUrl: string;
  readonly attributionRequired: boolean;
}

export type ProviderConnectionStatus = "disconnected" | "configured" | "connected";

export interface ProviderConnection {
  readonly providerId: string;
  readonly status: ProviderConnectionStatus;
  readonly accountLabel?: string;
  readonly connectedAt?: string;
}

export interface ProviderCatalogPolicy {
  readonly providerId: string;
  readonly playbackMode: "official-embed" | "official-stream" | "local-only" | "unavailable";
  readonly requiresOAuth: boolean;
  readonly supportsBackgroundPlayback: boolean;
  readonly supportsDownload: boolean;
  readonly notes: string;
}

export const SUPPORTED_PROVIDER_POLICIES: readonly ProviderCatalogPolicy[] = [
  {
    providerId: "wikimedia-commons",
    playbackMode: "official-stream",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: true,
    notes: "Solo archivos con licencia identificable en la ficha de Commons.",
  },
  {
    providerId: "openverse",
    playbackMode: "official-stream",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Agregador CC (Jamendo, FMA y más) vía API oficial de Openverse; 200 búsquedas/día anónimas.",
  },
  {
    providerId: "radio-browser",
    playbackMode: "official-stream",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Directorio comunitario de estaciones de radio en vivo con streams públicos.",
  },
  {
    providerId: "youtube",
    playbackMode: "official-embed",
    requiresOAuth: false,
    supportsBackgroundPlayback: false,
    supportsDownload: false,
    notes: "Requiere el reproductor oficial de YouTube; no se extrae ni descarga audio.",
  },
  {
    providerId: "spotify-podcasts",
    playbackMode: "official-embed",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Podcasts vía embed oficial de Spotify (iframe); catálogo semilla curado + URL pegada. No se extrae audio.",
  },
  {
    providerId: "internet-archive",
    playbackMode: "official-stream",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Búsqueda y archivos públicos; cada ítem requiere revisión de derechos.",
  },
  {
    providerId: "jamendo",
    playbackMode: "official-stream",
    requiresOAuth: false,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Requiere client_id oficial y respeta la licencia Creative Commons de cada pista.",
  },
  {
    providerId: "epidemic-sound",
    playbackMode: "official-stream",
    requiresOAuth: true,
    supportsBackgroundPlayback: true,
    supportsDownload: false,
    notes: "Partner API oficial: requiere token Bearer de corta duración y reproduce previews HLS firmados.",
  },
];

export function canConnectProvider(
  policy: ProviderCatalogPolicy,
  connection: ProviderConnection,
): PlaybackDecision {
  if (policy.playbackMode === "unavailable") {
    return { allowed: false, reason: "Este proveedor aún no ofrece una integración oficial configurada." };
  }

  if (policy.requiresOAuth && connection.status !== "connected") {
    return { allowed: false, reason: "La cuenta debe vincularse mediante OAuth oficial." };
  }

  return { allowed: true };
}

export type PlaybackDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

export function canPlayTrack(track: Track, offline: boolean): PlaybackDecision {
  if (track.availability !== "available") {
    return { allowed: false, reason: "La pista no está disponible localmente." };
  }

  if (track.rights.kind === "blocked") {
    return { allowed: false, reason: "La licencia bloquea la reproducción." };
  }

  if (offline && !track.rights.offlinePlayback) {
    return { allowed: false, reason: "Esta licencia requiere conexión o streaming autorizado." };
  }

  return { allowed: true };
}

export function canExportTrack(track: Track): PlaybackDecision {
  if (track.rights.kind === "blocked") {
    return { allowed: false, reason: "La licencia bloquea la exportación." };
  }

  if (track.rights.kind === "licensed" && !track.rights.reference) {
    return { allowed: false, reason: "Falta la referencia de licencia para exportar." };
  }

  return { allowed: true };
}

export function addToPlaylist(playlist: Playlist, trackId: string): Playlist {
  if (playlist.trackIds.includes(trackId)) {
    return playlist;
  }

  return {
    ...playlist,
    trackIds: [...playlist.trackIds, trackId],
    updatedAt: new Date().toISOString(),
  };
}

export function removeFromPlaylist(playlist: Playlist, trackId: string): Playlist {
  return {
    ...playlist,
    trackIds: playlist.trackIds.filter((id) => id !== trackId),
    updatedAt: new Date().toISOString(),
  };
}

export function enqueue(state: PlaybackState, trackId: string): PlaybackState {
  return {
    ...state,
    queue: [...state.queue, trackId],
    currentTrackId: state.currentTrackId ?? trackId,
  };
}

export function clearPlaybackQueue(state: PlaybackState): PlaybackState {
  return {
    queue: [],
    currentTrackId: undefined,
    positionSeconds: 0,
    paused: true,
  };
}

export function validateProviderManifest(
  manifest: ProviderConnectorManifest,
): readonly string[] {
  const errors: string[] = [];

  if (!manifest.providerId.trim()) errors.push("providerId es obligatorio.");
  if (!manifest.displayName.trim()) errors.push("displayName es obligatorio.");
  if (!/^https:\/\//u.test(manifest.termsUrl)) {
    errors.push("termsUrl debe usar HTTPS.");
  }
  if (manifest.capabilities.offlinePlayback && !manifest.capabilities.streaming) {
    errors.push("offlinePlayback requiere streaming autorizado.");
  }
  if (manifest.capabilities.download && !manifest.capabilities.export) {
    errors.push("download requiere una política explícita de exportación.");
  }

  return errors;
}
