import { version as appVersion } from "../package.json";
import "./design/fonts.css";
import "./styles.css";
import './design/back-to-top';
import {
  ArrowRight,
  CirclePlus,
  createElement,
  Eye,
  EyeOff,
  ExternalLink,
  Home,
  Info,
  Languages,
  LibraryBig,
  ListMusic,
  ListPlus,
  Minus,
  Moon,
  Music2,
  Pause,
  Play,
  Plus,
  Download,
  Upload,
  Repeat,
  Repeat1,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume1,
  Volume2,
  X,
  Youtube,
  ChevronsUp,
  type IconNode,
} from "lucide";
import { SUPPORTED_PROVIDER_POLICIES, type ProviderConnection } from "./domain.js";
import { configureEpidemicApiKey, getEpidemicStreamProxy, searchEpidemicProxy } from "./epidemic.js";
import { searchJamendo, type MusicTrack } from "./jamendo.js";
import { searchOpenverse } from "./openverse.js";
import { radioStationsByTag, searchRadioStations } from "./radio.js";
import { searchYouTubeProxy } from "./youtube.js";
import { podcastRow, podcastRowFromUrl, searchSpotifyCatalog } from "./spotify.js";
import { INSTRUMENTS, instrumentById, mixProfileFor, type InstrumentId } from "./instruments.js";
import {
  SYNTH_SOURCE,
  COMPOSER_SOURCE,
  createComposedEngine,
  createSynthEngine,
  isComposedUrl,
  isSynthUrl,
  parseComposedUrl,
  parseSynthMood,
  parseSynthTarget,
  type ComposedEngine,
} from "./synth.js";
import { adaptiveMood, askMoodLocal, fallbackMood } from "./mood-bridge.js";
import { pieceToMidi } from "./midi-export.js";
import { COMPOSER_MOODS, compose } from "./composer.js";
import { isTauri, loadNativeLibraryState, saveNativeLibraryState, tauriPickAudioFiles, tauriReviveUrl, proxyFetch, type NativeLibraryState } from "./tauri-library.js";
import { playlistEvidence, reconcileSmartPlaylists, isSmartPlaylist } from "./smart-playlists.js";
import type Hls from "hls.js";

/* ════════════════════════════════════════════════════════════════════
   i18n — es/en/pt, shared key `gv-cc-lang` (NORM-APP-001 homologación)
   ════════════════════════════════════════════════════════════════════ */

type Locale = "es" | "en" | "pt";
const LOCALES: Array<{ id: Locale; flag: string; label: string }> = [
  { id: "es", flag: "🇪🇸", label: "Español" },
  { id: "en", flag: "🇬🇧", label: "English" },
  { id: "pt", flag: "🇧🇷", label: "Português" },
];

const STRINGS: Record<Locale, Record<string, string>> = {
  es: {
    "nav.home": "Inicio",
    "nav.library": "Biblioteca",
    "nav.discover": "Descubrir",
    "nav.settings": "Conexiones",
    "nav.aria": "Secciones de Gentle Music",
    "nav.menu": "Abrir navegación",
    "nav.closeMenu": "Cerrar navegación",
    "aria.lang": "Idioma",
    "aria.theme": "Cambiar tema",
    "theme.toLight": "Activar tema claro",
    "theme.toDark": "Activar tema oscuro",
    "shell.app": "Gentle Music",
    "shell.local": "Local · listo",
    "footer.tag": "Gentle Music",
    "footer.local": "local-first",
    "side.playlists": "Tus playlists",
    "side.newPlaylist": "Crear playlist",
    "side.localMode": "Modo local",
    "side.localModeHint": "Audio bajo tu control",
    "side.policy": "Política de licencias",
    "side.empty": "Aún no tienes playlists",
    "home.eyebrow": "TU ESPACIO DE TRABAJO",
    "home.greeting": "Buenas tardes.",
    "home.subheading": "Una banda sonora con licencias claras para concentrarte y crear.",
    "home.explore": "Descubrir música",
    "home.heroEyebrow": "TU BIBLIOTECA · LOCAL-FIRST",
    "synth.eyebrow": "GENERADOR LOCAL · SIN ARCHIVOS NI RED",
    "synth.title": "Música generativa por mood",
    "composer.label": "Compositor · piezas con forma (no loops)",
    "composer.trackTitle": "Pieza compuesta",
    "composer.next": "Otra pieza",
    "composer.nextHint": "Misma idea, obra nueva: otra tonalidad, otro motivo",
    "composer.hint": "El compositor arma intro, secciones, cadencia y release",
    "composer.status": "{section} · compás {bar}/{total}",
    "composer.mood.focus": "Enfoque",
    "composer.mood.energia": "Energía",
    "composer.mood.calma": "Calma",
    "composer.mood.melancolia": "Melancolía",
    "composer.mood.fiesta": "Fiesta",
    "composer.share": "Compartir",
    "composer.shareHint": "Envía la partitura .mid por WhatsApp/mail (o descarga)",
    "composer.mood.viaje": "Viaje",
    "composer.save": "Guardar pieza",
    "composer.saveHint": "Guarda la pieza exacta (mood + seed) para volver a ella",
    "composer.record": "Grabar",
    "composer.recordHint": "Graba la pieza a un archivo .webm en tus descargas",
    "composer.savedFile": "Pieza guardada en descargas",
    "composer.recording": "Grabando… pará con el mismo botón",
    "composer.needPlaying": "Primero reproducí una pieza del compositor",
    "composer.promptName": "Nombre de la pieza:",
    "composer.free": "Crear",
    "composer.freeHint": "Ollama local elige el mood (sin costo de API)",
    "composer.freeLabel": "Describí cómo querés que suene",
    "composer.freePlaceholder": "Ej: lluvia en un café a la noche…",
    "composer.midi": "MIDI",
    "composer.midiHint": "Descarga la pieza como archivo .mid para tu DAW",
    "composer.midiSaved": "Partitura .mid en descargas",
    "composer.adaptive": "Adaptativo",
    "composer.adaptiveHint": "Mood según la hora del día (mañana energía, noche calma)",
    "composer.via": "Mood elegido por {server} ✓",
    "composer.thinking": "Eligiendo el mood con IA local… unos segundos",
    "synth.desc": "Sintetizada en vivo en tu navegador con Web Audio: pads y arpegios infinitos para concentrarte, cargarte o relajarte. Sin descargas, sin licencias, siempre disponible.",
    "synth.mood.focus": "Focus",
    "synth.mood.energia": "Energía",
    "synth.mood.calma": "Calma",
    "synth.mood.sueno": "Sueño", "synth.suenoHint": "Pads graves sin arpegio para dormir profundo",
    "synth.mood.meditacion": "Meditación", "synth.meditacionHint": "Pentatónica lenta y respirada para meditar",
    "synth.mood.noche": "Noche", "synth.nocheHint": "Frigio tenue, como lluvia de madrugada",
    "synth.mood.inspiracion": "Inspiración", "synth.inspiracionHint": "Mixolidio con arpegio medio para crear",
    "synth.mood.nostalgia": "Nostalgia", "synth.nostalgiaHint": "Menor cálido y melódico para recordar",
    "synth.mood.ritmo": "Ritmo", "synth.ritmoHint": "Pentatónica brillante a 118 BPM para limpiar o ordenar",
    "synth.mood.euforia": "Euforia", "synth.euforiaHint": "Lidio a 140 BPM con saw para moverte",
    "synth.focusHint": "Pads menores sostenidos para concentración profunda",
    "synth.energiaHint": "Arpegios brillantes a 132 BPM para cargar energía",
    "synth.calmaHint": "Acordes dóricos lentos para relajarte",
    "synth.album": "Generador local",
    "synth.license": "Generado en vivo por Web Audio — sin derechos de terceros",
    "synth.unavailable": "Este navegador no soporta la síntesis local (Web Audio).",
    "synth.instrumentLabel": "Voz instrumentada",
    "synth.mix.label": "Mezcla",
    "synth.mix.hint": "Nivel de la voz instrumentada sobre el pad (el perfil se aplica solo)",
    "synth.mix.padsOnly": "Solo pads — elegí una voz para ver la mezcla",
    "synth.mix.applied": "Perfil aplicado: voz {level}%, pad al {duck}%",
    "synth.instr.pads": "Solo pads",
    "synth.instr.padsHint": "El pad y el arpegio del mood, sin instrumento",
    "synth.instr.guitar": "Guitarra",
    "synth.instr.guitarHint": "Cuerda pulsada con Karplus-Strong: decae sola",
    "synth.instr.drums": "Batería",
    "synth.instr.drumsHint": "Bombo, caja y charles sintetizados en loop",
    "synth.instr.flute": "Flauta",
    "synth.instr.fluteHint": "Aire y armónicos suaves con vibrato",
    "synth.instr.violin": "Violín",
    "synth.instr.violinHint": "Cuerda frotada con arco lento y vibrato",
    "synth.instr.piano": "Piano",
    "synth.instr.pianoHint": "FM de 2 operadores: golpe percusivo y cola brillante",
    "home.heroTitle": "Tu espacio empieza aquí",
    "home.heroCopy": "Añade archivos locales desde Biblioteca o descubre música mediante un proveedor oficial. Gentle Music no inventa contenido ni licencias.",
    "home.addMusic": "Añadir música",
    "home.noDemos": "Sin demos",
    "home.tracks": "temas",
    "home.track": "tema",
    "home.recentEyebrow": "TU MÚSICA",
    "home.recentTitle": "Continuar escuchando",
    "home.viewLibrary": "Ver biblioteca",
    "home.recentEmpty": "No hay reproducciones todavía",
    "home.recentEmptyHint": "Explora un proveedor o añade archivos para comenzar.",
    "home.playlistsEyebrow": "COLECCIONES",
    "home.playlistsTitle": "Tus playlists",
    "home.newPlaylist": "+ Nueva playlist",
    "home.playlistEmpty": "Crea tu primera playlist",
    "home.playlistEmptyHint": "Las playlists se llenan con archivos de tu Biblioteca o resultados reproducibles que añadas manualmente.",
    "lib.eyebrow": "COLECCIÓN LOCAL",
    "lib.title": "Biblioteca",
    "lib.subheading": "Tus temas disponibles, con procedencia y licencia a la vista.",
    "lib.add": "+ Añadir música",
    "lib.searchPlaceholder": "Buscar en tu biblioteca local...",
    "lib.filterAll": "Todos",
    "lib.empty": "Tu biblioteca está vacía",
    "lib.emptyHint": "Añade archivos de audio desde este equipo. Los resultados de proveedores se reproducen desde Descubrir y no se copian aquí.",
    "disc.eyebrow": "CATÁLOGO ABIERTO",
    "disc.title": "Descubrir",
    "disc.subheading": "Explora música pública o Creative Commons. Cada resultado conserva su fuente y su ficha de licencia.",
    "disc.searchPlaceholder": "Ej. piano, ambient, classical...",
    "disc.searchButton": "Buscar catálogo",
    "disc.presets": "Prueba:",
    "disc.sourceAll": "Todos los catálogos",
    "disc.playerTitle": "REPRODUCTOR OFICIAL",
    "disc.playerClose": "Cerrar",
    "disc.playerNote": "Este vídeo se reproduce dentro del reproductor oficial de YouTube. No se extrae audio ni se añade a la cola local.",
    "disc.defaultNotice": "Fuente: Wikimedia Commons API · solo mostramos archivos con licencia identificable.",
    "source.podcasts": "Podcasts (Spotify)",
    "pod.hint": "Embed oficial de Spotify: el play sucede dentro del reproductor oficial. Pegá una URL de show/episodio para escuchar cualquiera.",
    "set.eyebrow": "FUENTES Y CUENTAS",
    "set.title": "Conexiones",
    "set.subheading": "Configura catálogos oficiales sin entregar credenciales a Gentle Music.",
    "set.bannerTitle": "Privacidad primero",
    "set.bannerBody": "Gentle Music no persiste secretos en localStorage. Epidemic Sound usa un token Bearer temporal del Partner API; para producción debe vivir en el almacén seguro/proxy Tauri.",
    "set.noteTitle": "Qué significa “gratis”",
    "set.noteBody": "Una cuenta activa o una pista visible en una web no autoriza automáticamente la reproducción dentro de otra aplicación. Cada proveedor debe permitirlo mediante su API, reproductor oficial o licencia de la obra.",
    "prov.openSite": "Abrir sitio oficial",
    "prov.modeEmbed": "Reproductor oficial · sin descarga",
    "prov.modeStream": "Stream autorizado · licencia visible",
    "prov.modeUnavailable": "Requiere acuerdo/API oficial",
    "prov.connected": "Conectado",
    "prov.configured": "Configurado",
    "prov.noKey": "Sin clave",
    "prov.disconnected": "No conectado",
    "prov.clientIdRequired": "Client ID requerido",
    "prov.tokenRequired": "Token requerido",
    "prov.configure": "Configurar",
    "prov.configureToken": "Configurar token",
    "prov.configureKey": "Configurar API key",
    "prov.configureClientId": "Configurar client_id",
    "prov.unlink": "Desvincular",
    "play.queue": "REPRODUCIENDO",
    "play.pick": "Elige un tema",
    "play.emptyArtist": "Tu cola está vacía",
    "play.emptyLicense": "Selecciona una pista para comenzar",
    "play.collapse": "Minimizar reproductor",
    "play.expand": "Expandir reproductor",
    "play.upcoming": "Próximos en la cola",
    "play.clear": "Limpiar",
    "play.clearQueue": "Limpiar cola",
    "play.emptyQueue": "Añade temas desde la biblioteca o Descubrir.",
    "play.emptyQueueTail": "No hay más temas. Añade otros desde la biblioteca.",
    "play.removeQueue": "Quitar de la cola",
    "play.previous": "Anterior",
    "play.next": "Siguiente",
    "play.toggle": "Reproducir",
    "play.pause": "Pausar",
    "play.progress": "Progreso",
    "play.volume": "Volumen",
    "play.repeat": "Repetir",
    "play.repeatOff": "Repetición desactivada",
    "play.repeatAll": "Repetir toda la cola",
    "play.repeatOne": "Repetir este tema",
    "play.shuffle": "Aleatorio",
    "play.shuffleOn": "Aleatorio activado",
    "play.shuffleOff": "Aleatorio desactivado",
    "eq.title": "Ecualizador",
    "eq.open": "Ecualizador",
    "eq.toggleOn": "Activar ecualizador",
    "eq.toggleOff": "Desactivar ecualizador",
    "eq.enabled": "Ecualizador activado.",
    "eq.disabled": "Ecualizador desactivado.",
    "eq.preset": "Preset",
    "eq.presetFlat": "Plano",
    "eq.presetBass": "Graves potenciados",
    "eq.presetVocals": "Vocales",
    "eq.presetRock": "Rock",
    "eq.presetElectronic": "Electrónica",
    "eq.presetAcoustic": "Acústico",
    "eq.presetCustom": "Personalizado",
    "eq.reset": "Restablecer",
    "eq.note": "Se aplica en tiempo real a archivos locales y fuentes con CORS. Radios y hosts sin CORS se reproducen sin EQ de forma automática: el audio nunca se corta.",
    "eq.bypassed": "El ecualizador no puede procesar esta fuente (sin CORS). Queda activo y se aplicará solo con archivos locales y fuentes compatibles; la reproducción sigue normal.",
    "eq.unavailable": "Este navegador no soporta Web Audio: el ecualizador no está disponible.",
    "eq.healed": "La fuente bloqueó el audio enrutado por el ecualizador: se reanudó sin EQ automáticamente.",
    "track.rowPlay": "Reproducir {title}",
    "track.play": "Reproducir",
    "track.addQueue": "Añadir a la cola",
    "track.addQueueDone": "Tema añadido a la cola.",
    "track.alreadyQueued": "Este tema ya está en la cola.",
    "track.addPlaylist": "Añadir a una playlist",
    "track.addPlaylistPick": "Añadir a playlist",
    "track.addPlaylistHint": "Elige la colección local donde quieres guardar este tema.",
    "track.addedTo": "Tema añadido a {name}.",
    "track.detail": "Ver ficha del tema",
    "track.hideDetail": "Ocultar ficha",
    "track.album": "Álbum",
    "track.license": "Licencia",
    "track.source": "Fuente",
    "track.mood": "Ámbito",
    "track.reference": "Abrir ficha de origen",
    "track.localUnavailable": "Archivo local · reimportar para reproducir",
    "track.reimportNeeded": "Los archivos locales no sobreviven a un reinicio del navegador. Vuelve a añadir el archivo desde Biblioteca para reproducirlo.",
    "track.needsPermission": "Haz clic para autorizar el acceso",
    "track.permissionDenied": "Permiso de acceso al archivo denegado.",
    "track.playFailed": "No se pudo reproducir la pista.",
    "pl.title": "Playlist",
    "pl.playAll": "Reproducir todo",
    "pl.addTracks": "Añadir temas",
    "pl.addTracksHint": "Ve a Biblioteca o Descubrir y usa el botón “{add}” de cada tema para guardarlo aquí.",
    "pl.rename": "Renombrar",
    "pl.delete": "Eliminar",
    "pl.removeTrack": "Quitar de la playlist",
    "pl.empty": "Esta playlist está vacía",
    "pl.emptyHint": "Añade temas desde la Biblioteca o desde Descubrir con el botón “{add}”.",
    "pl.goLibrary": "Ir a la Biblioteca",
    "pl.export": "Exportar",
    "pl.evidence": "Para revisar · Sin ficha {missing} · Volver a vincular {reconnect} · Licencia pendiente {pending}. El informe conserva las referencias y no certifica permisos.",
    "pl.import": "Importar",
    "pl.importAria": "Importar playlist (JSON)",
    "pl.importedToast": "Playlist {name} importada con {count} temas.",
    "pl.importInvalid": "El archivo no es una playlist válida de Gentle Music.",
    "pl.importNameTaken": "{name} (importada)",
    "dlg.newTitle": "Nueva playlist",
    "dlg.newDesc": "Las playlists se guardan localmente en este perfil de Gentle Music.",
    "dlg.nameLabel": "Nombre",
    "dlg.create": "Crear playlist",
    "dlg.created": "Playlist {name} creada.",
    "dlg.renameTitle": "Renombrar playlist",
    "dlg.renameDesc": "El nuevo nombre se guarda al confirmar.",
    "dlg.save": "Guardar",
    "dlg.deletePlaylistTitle": "Eliminar playlist",
    "dlg.deletePlaylistDesc": "¿Eliminar «{name}»? Los temas no se borran de tu biblioteca ni de la cola.",
    "dlg.confirmDelete": "Eliminar definitivamente",
    "dlg.deleted": "Playlist {name} eliminada.",
    "dlg.cancel": "Cancelar",
    "dlg.close": "Cerrar",
    "dlg.configure": "Configurar",
    "dlg.jamendoTitle": "Configurar Jamendo",
    "dlg.jamendoDesc": "El client_id oficial se guarda únicamente en este navegador. Puedes verlo, editarlo o eliminarlo.",
    "dlg.clientId": "Client ID",
    "dlg.deleteClientId": "Eliminar client_id",
    "dlg.epidemicTitle": "Configurar Epidemic Sound",
    "dlg.epidemicDesc": "La API key permanece en el proxy local durante esta sesión. Puedes revelarla, editarla o eliminarla.",
    "dlg.apiKeySaved": "API key guardada ({masked})",
    "dlg.apiKey": "API key del Developer Portal",
    "dlg.deleteApiKey": "Eliminar API key",
    "dlg.youtubeTitle": "Configurar YouTube",
    "dlg.youtubeDesc": "La clave se guarda en .env.local, fuera de Git. Puedes revelarla, editarla o eliminarla.",
    "dlg.youtubeKey": "API key de Google Cloud",
    "status.searchingIn": "Buscando “{query}” en {source}…",
    "status.consulting": "Consultando catálogo público…",
    "status.noResults": "No encontramos resultados para esa búsqueda.",
    "status.resultsCount": "{count} resultados de {source}. Abre la ficha de un tema para revisar su licencia.",
    "status.resultsMulti": "{count} resultados combinados de: {sources}.",
    "status.partialFail": "Sin respuesta de: {sources}.",
    "status.retrying": "Reintentar",
    "toast.createFirst": "Crea una playlist antes de añadir temas.",
    "toast.providerSaved": "Configuración guardada localmente. La autenticación externa sigue pendiente del contrato OAuth oficial.",
    "toast.providerRemoved": "Conexión local eliminada; no se revocó ninguna cuenta externa.",
    "toast.jamendoSaved": "Jamendo configurado localmente.",
    "toast.jamendoRemoved": "Configuración de Jamendo eliminada.",
    "toast.epidemicSaved": "Epidemic Sound quedó configurado para esta sesión.",
    "toast.epidemicRemoved": "API key de Epidemic Sound eliminada.",
    "toast.youtubeSaved": "YouTube quedó configurado en el proxy local y .env.local.",
    "toast.youtubeRemoved": "API key de YouTube eliminada de .env.local.",
    "toast.policy": "Gentle Music reproduce audio con licencia identificable. Conserva la referencia de la obra antes de usarla en un live o proyecto.",
    "toast.smartPlaylistAuto": "Las listas inteligentes se regeneran automáticamente y no se pueden borrar.",
    "source.commons": "Commons",
    "source.archive": "Archive",
    "source.jamendo": "Jamendo",
    "source.epidemic": "Epidemic",
    "source.youtube": "YouTube",
    "source.local": "Local",
    "source.thisMachine": "Este equipo",
    "source.openverse": "Openverse",
    "source.radio": "Radio",
    "play.live": "EN VIVO",
  },
  en: {
    "nav.home": "Home",
    "nav.library": "Library",
    "nav.discover": "Discover",
    "nav.settings": "Connections",
    "nav.aria": "Gentle Music sections",
    "nav.menu": "Open navigation",
    "nav.closeMenu": "Close navigation",
    "aria.lang": "Language",
    "aria.theme": "Toggle theme",
    "theme.toLight": "Switch to light theme",
    "theme.toDark": "Switch to dark theme",
    "shell.app": "Gentle Music",
    "shell.local": "Local · ready",
    "footer.tag": "Gentle Music",
    "footer.local": "local-first",
    "side.playlists": "Your playlists",
    "side.newPlaylist": "Create playlist",
    "side.localMode": "Local mode",
    "side.localModeHint": "Audio under your control",
    "side.policy": "Licensing policy",
    "side.empty": "No playlists yet",
    "home.eyebrow": "YOUR WORKSPACE",
    "home.greeting": "Good afternoon.",
    "home.subheading": "A soundtrack with clear licenses to focus and create.",
    "home.explore": "Discover music",
    "home.heroEyebrow": "YOUR LIBRARY · LOCAL-FIRST",
    "synth.eyebrow": "LOCAL GENERATOR · NO FILES, NO NETWORK",
    "synth.title": "Generative music by mood",
    "composer.label": "Composer · shaped pieces (not loops)",
    "composer.trackTitle": "Composed piece",
    "composer.next": "Another piece",
    "composer.nextHint": "Same idea, new work: new key, new motif",
    "composer.hint": "The composer builds intro, sections, cadence and release",
    "composer.status": "{section} · bar {bar}/{total}",
    "composer.mood.focus": "Focus",
    "composer.mood.energia": "Energy",
    "composer.mood.calma": "Calm",
    "composer.mood.melancolia": "Melancholy",
    "composer.mood.fiesta": "Party",
    "composer.share": "Share",
    "composer.shareHint": "Send the .mid score via WhatsApp/mail (or download)",
    "composer.mood.viaje": "Journey",
    "composer.save": "Save piece",
    "composer.saveHint": "Stores the exact piece (mood + seed) so you can return",
    "composer.record": "Record",
    "composer.recordHint": "Records the piece to a .webm file in your downloads",
    "composer.savedFile": "Piece saved to downloads",
    "composer.recording": "Recording… stop with the same button",
    "composer.needPlaying": "Play a composer piece first",
    "composer.promptName": "Piece name:",
    "composer.free": "Create",
    "composer.freeHint": "Local Ollama picks the mood (zero API cost)",
    "composer.freeLabel": "Describe how it should feel",
    "composer.freePlaceholder": "E.g.: rainy night in a small café…",
    "composer.midi": "MIDI",
    "composer.midiHint": "Downloads the piece as a .mid file for your DAW",
    "composer.midiSaved": ".mid score in downloads",
    "composer.adaptive": "Adaptive",
    "composer.adaptiveHint": "Mood by time of day (morning energy, night calm)",
    "composer.via": "Mood picked by {server} ✓",
    "composer.thinking": "Picking the mood with local AI… a few seconds",
    "synth.desc": "Synthesized live in your browser with Web Audio: infinite pads and arpeggios to focus, energize or unwind. No downloads, no licenses, always available.",
    "synth.mood.focus": "Focus",
    "synth.mood.energia": "Energy",
    "synth.mood.calma": "Calm",
    "synth.mood.sueno": "Sleep", "synth.suenoHint": "Deep low pads with no arpeggio for deep sleep",
    "synth.mood.meditacion": "Meditation", "synth.meditacionHint": "Slow breathing pentatonic for meditating",
    "synth.mood.noche": "Night", "synth.nocheHint": "Soft phrygian, like late-night rain",
    "synth.mood.inspiracion": "Inspiration", "synth.inspiracionHint": "Mixolydian with a mid arpeggio for creating",
    "synth.mood.nostalgia": "Nostalgia", "synth.nostalgiaHint": "Warm melodic minor for remembering",
    "synth.mood.ritmo": "Groove", "synth.ritmoHint": "Bright pentatonic at 118 BPM for cleaning or tidying",
    "synth.mood.euforia": "Euphoria", "synth.euforiaHint": "Lydian at 140 BPM with saw to move",
    "synth.focusHint": "Sustained minor pads for deep concentration",
    "synth.energiaHint": "Bright arpeggios at 132 BPM to boost energy",
    "synth.calmaHint": "Slow dorian chords to unwind",
    "synth.album": "Local generator",
    "synth.license": "Generated live via Web Audio — no third-party rights",
    "synth.unavailable": "This browser doesn't support local synthesis (Web Audio).",
    "synth.instrumentLabel": "Instrument layer",
    "synth.mix.label": "Mix",
    "synth.mix.hint": "Instrument level over the pad (the profile applies itself)",
    "synth.mix.padsOnly": "Pads only — pick a voice to see the mix",
    "synth.mix.applied": "Profile applied: voice {level}%, pad at {duck}%",
    "synth.instr.pads": "Pads only",
    "synth.instr.padsHint": "The mood's pad and arpeggio, no instrument",
    "synth.instr.guitar": "Guitar",
    "synth.instr.guitarHint": "Plucked string with Karplus-Strong: decays on its own",
    "synth.instr.drums": "Drums",
    "synth.instr.drumsHint": "Synthesized kick, snare and hats in a loop",
    "synth.instr.flute": "Flute",
    "synth.instr.fluteHint": "Air and soft harmonics with vibrato",
    "synth.instr.violin": "Violin",
    "synth.instr.violinHint": "Bowed string with slow attack and vibrato",
    "synth.instr.piano": "Piano",
    "synth.instr.pianoHint": "2-operator FM: percussive strike with bright tail",
    "home.heroTitle": "Your space starts here",
    "home.heroCopy": "Add local files from Library or discover music through an official provider. Gentle Music never invents content or licenses.",
    "home.addMusic": "Add music",
    "home.noDemos": "No demos",
    "home.tracks": "tracks",
    "home.track": "track",
    "home.recentEyebrow": "YOUR MUSIC",
    "home.recentTitle": "Continue listening",
    "home.viewLibrary": "View library",
    "home.recentEmpty": "Nothing played yet",
    "home.recentEmptyHint": "Explore a provider or add files to get started.",
    "home.playlistsEyebrow": "COLLECTIONS",
    "home.playlistsTitle": "Your playlists",
    "home.newPlaylist": "+ New playlist",
    "home.playlistEmpty": "Create your first playlist",
    "home.playlistEmptyHint": "Playlists fill up with files from your Library or playable results you add manually.",
    "lib.eyebrow": "LOCAL COLLECTION",
    "lib.title": "Library",
    "lib.subheading": "Your available tracks, with provenance and license in plain sight.",
    "lib.add": "+ Add music",
    "lib.searchPlaceholder": "Search your local library...",
    "lib.filterAll": "All",
    "lib.empty": "Your library is empty",
    "lib.emptyHint": "Add audio files from this computer. Provider results play from Discover and are not copied here.",
    "disc.eyebrow": "OPEN CATALOG",
    "disc.title": "Discover",
    "disc.subheading": "Explore public or Creative Commons music. Every result keeps its source and license sheet.",
    "disc.searchPlaceholder": "e.g. piano, ambient, classical...",
    "disc.searchButton": "Search catalog",
    "disc.presets": "Try:",
    "disc.sourceAll": "All catalogs",
    "disc.playerTitle": "OFFICIAL PLAYER",
    "disc.playerClose": "Close",
    "disc.playerNote": "This video plays inside YouTube's official player. No audio is extracted and nothing is added to the local queue.",
    "disc.defaultNotice": "Source: Wikimedia Commons API · we only show files with an identifiable license.",
    "source.podcasts": "Podcasts (Spotify)",
    "pod.hint": "Official Spotify embed: playback happens inside the official player. Paste a show/episode URL to listen to anything.",
    "set.eyebrow": "SOURCES & ACCOUNTS",
    "set.title": "Connections",
    "set.subheading": "Set up official catalogs without handing credentials to Gentle Music.",
    "set.bannerTitle": "Privacy first",
    "set.bannerBody": "Gentle Music does not persist secrets in localStorage. Epidemic Sound uses a temporary Partner API Bearer token; for production it must live in the Tauri secure store/proxy.",
    "set.noteTitle": "What “free” means",
    "set.noteBody": "An active account or a track visible on a website does not automatically authorize playback inside another app. Each provider must allow it via its API, official player or the work's license.",
    "prov.openSite": "Open official site",
    "prov.modeEmbed": "Official player · no download",
    "prov.modeStream": "Authorized stream · visible license",
    "prov.modeUnavailable": "Requires official agreement/API",
    "prov.connected": "Connected",
    "prov.configured": "Configured",
    "prov.noKey": "No key needed",
    "prov.disconnected": "Not connected",
    "prov.clientIdRequired": "Client ID required",
    "prov.tokenRequired": "Token required",
    "prov.configure": "Configure",
    "prov.configureToken": "Configure token",
    "prov.configureKey": "Configure API key",
    "prov.configureClientId": "Configure client_id",
    "prov.unlink": "Unlink",
    "play.queue": "NOW PLAYING",
    "play.pick": "Pick a track",
    "play.emptyArtist": "Your queue is empty",
    "play.emptyLicense": "Select a track to get started",
    "play.collapse": "Minimize player",
    "play.expand": "Expand player",
    "play.upcoming": "Up next",
    "play.clear": "Clear",
    "play.clearQueue": "Clear queue",
    "play.emptyQueue": "Add tracks from the library or Discover.",
    "play.emptyQueueTail": "No more tracks. Add others from the library.",
    "play.removeQueue": "Remove from queue",
    "play.previous": "Previous",
    "play.next": "Next",
    "play.toggle": "Play",
    "play.pause": "Pause",
    "play.progress": "Progress",
    "play.volume": "Volume",
    "play.repeat": "Repeat",
    "play.repeatOff": "Repeat off",
    "play.repeatAll": "Repeat the whole queue",
    "play.repeatOne": "Repeat this track",
    "play.shuffle": "Shuffle",
    "play.shuffleOn": "Shuffle on",
    "play.shuffleOff": "Shuffle off",
    "eq.title": "Equalizer",
    "eq.open": "Equalizer",
    "eq.toggleOn": "Enable equalizer",
    "eq.toggleOff": "Disable equalizer",
    "eq.enabled": "Equalizer enabled.",
    "eq.disabled": "Equalizer disabled.",
    "eq.preset": "Preset",
    "eq.presetFlat": "Flat",
    "eq.presetBass": "Bass boost",
    "eq.presetVocals": "Vocals",
    "eq.presetRock": "Rock",
    "eq.presetElectronic": "Electronic",
    "eq.presetAcoustic": "Acoustic",
    "eq.presetCustom": "Custom",
    "eq.reset": "Reset",
    "eq.note": "Applied in real time to local files and CORS-enabled sources. Radio and non-CORS hosts play without EQ automatically: audio never stops.",
    "eq.bypassed": "The equalizer can't process this source (no CORS). It stays on and will apply to local files and compatible sources; playback continues normally.",
    "eq.unavailable": "This browser doesn't support Web Audio: the equalizer is unavailable.",
    "eq.healed": "The source blocked equalizer-routed audio: playback resumed without EQ automatically.",
    "track.rowPlay": "Play {title}",
    "track.play": "Play",
    "track.addQueue": "Add to queue",
    "track.addQueueDone": "Track added to the queue.",
    "track.alreadyQueued": "This track is already in the queue.",
    "track.addPlaylist": "Add to a playlist",
    "track.addPlaylistPick": "Add to playlist",
    "track.addPlaylistHint": "Choose the local collection where you want to save this track.",
    "track.addedTo": "Track added to {name}.",
    "track.detail": "View track sheet",
    "track.hideDetail": "Hide sheet",
    "track.album": "Album",
    "track.license": "License",
    "track.source": "Source",
    "track.mood": "Mood",
    "track.reference": "Open source sheet",
    "track.localUnavailable": "Local file · re-import to play",
    "track.reimportNeeded": "Local files do not survive a browser restart. Add the file again from Library to play it.",
    "track.needsPermission": "Click to grant access",
    "track.permissionDenied": "File access permission denied.",
    "track.playFailed": "The track could not be played.",
    "pl.title": "Playlist",
    "pl.playAll": "Play all",
    "pl.addTracks": "Add tracks",
    "pl.addTracksHint": "Go to Library or Discover and use each track's “{add}” button to save it here.",
    "pl.rename": "Rename",
    "pl.delete": "Delete",
    "pl.removeTrack": "Remove from playlist",
    "pl.empty": "This playlist is empty",
    "pl.emptyHint": "Add tracks from the Library or Discover with the “{add}” button.",
    "pl.goLibrary": "Go to Library",
    "pl.export": "Export",
    "pl.evidence": "Review · Missing entries {missing} · Reconnect {reconnect} · Pending license {pending}. The report retains references and does not certify permissions.",
    "pl.import": "Import",
    "pl.importAria": "Import playlist (JSON)",
    "pl.importedToast": "Playlist {name} imported with {count} tracks.",
    "pl.importInvalid": "The file is not a valid Gentle Music playlist.",
    "pl.importNameTaken": "{name} (imported)",
    "dlg.newTitle": "New playlist",
    "dlg.newDesc": "Playlists are stored locally in this Gentle Music profile.",
    "dlg.nameLabel": "Name",
    "dlg.create": "Create playlist",
    "dlg.created": "Playlist {name} created.",
    "dlg.renameTitle": "Rename playlist",
    "dlg.renameDesc": "The new name is saved on confirm.",
    "dlg.save": "Save",
    "dlg.deletePlaylistTitle": "Delete playlist",
    "dlg.deletePlaylistDesc": "Delete “{name}”? Tracks are not removed from your library or queue.",
    "dlg.confirmDelete": "Delete permanently",
    "dlg.deleted": "Playlist {name} deleted.",
    "dlg.cancel": "Cancel",
    "dlg.close": "Close",
    "dlg.configure": "Configure",
    "dlg.jamendoTitle": "Configure Jamendo",
    "dlg.jamendoDesc": "The official client_id is stored only in this browser. You can view, edit or remove it.",
    "dlg.clientId": "Client ID",
    "dlg.deleteClientId": "Delete client_id",
    "dlg.epidemicTitle": "Configure Epidemic Sound",
    "dlg.epidemicDesc": "The API key stays in the local proxy during this session. You can reveal, edit or remove it.",
    "dlg.apiKeySaved": "API key saved ({masked})",
    "dlg.apiKey": "Developer Portal API key",
    "dlg.deleteApiKey": "Delete API key",
    "dlg.youtubeTitle": "Configure YouTube",
    "dlg.youtubeDesc": "The key is stored in .env.local, outside Git. You can reveal, edit or remove it.",
    "dlg.youtubeKey": "Google Cloud API key",
    "status.searchingIn": "Searching “{query}” on {source}…",
    "status.consulting": "Querying the public catalog…",
    "status.noResults": "No results found for that search.",
    "status.resultsCount": "{count} results from {source}. Open a track's sheet to review its license.",
    "status.resultsMulti": "{count} combined results from: {sources}.",
    "status.partialFail": "No response from: {sources}.",
    "status.retrying": "Retry",
    "toast.createFirst": "Create a playlist before adding tracks.",
    "toast.providerSaved": "Configuration saved locally. External authentication is still pending the official OAuth contract.",
    "toast.providerRemoved": "Local connection removed; no external account was revoked.",
    "toast.jamendoSaved": "Jamendo configured locally.",
    "toast.jamendoRemoved": "Jamendo configuration removed.",
    "toast.epidemicSaved": "Epidemic Sound configured for this session.",
    "toast.epidemicRemoved": "Epidemic Sound API key removed.",
    "toast.youtubeSaved": "YouTube configured in the local proxy and .env.local.",
    "toast.youtubeRemoved": "YouTube API key removed from .env.local.",
    "toast.policy": "Gentle Music plays audio with an identifiable license. Keep the work's reference before using it in a live stream or project.",
    "toast.smartPlaylistAuto": "Smart playlists regenerate automatically and cannot be deleted.",
    "source.commons": "Commons",
    "source.archive": "Archive",
    "source.jamendo": "Jamendo",
    "source.epidemic": "Epidemic",
    "source.youtube": "YouTube",
    "source.local": "Local",
    "source.thisMachine": "This computer",
    "source.openverse": "Openverse",
    "source.radio": "Radio",
    "play.live": "LIVE",
  },
  pt: {
    "nav.home": "Início",
    "nav.library": "Biblioteca",
    "nav.discover": "Descobrir",
    "nav.settings": "Conexões",
    "nav.aria": "Seções do Gentle Music",
    "nav.menu": "Abrir navegação",
    "nav.closeMenu": "Fechar navegação",
    "aria.lang": "Idioma",
    "aria.theme": "Alternar tema",
    "theme.toLight": "Ativar tema claro",
    "theme.toDark": "Ativar tema escuro",
    "shell.app": "Gentle Music",
    "shell.local": "Local · pronto",
    "footer.tag": "Gentle Music",
    "footer.local": "local-first",
    "side.playlists": "Suas playlists",
    "side.newPlaylist": "Criar playlist",
    "side.localMode": "Modo local",
    "side.localModeHint": "Áudio sob seu controle",
    "side.policy": "Política de licenças",
    "side.empty": "Você ainda não tem playlists",
    "home.eyebrow": "SEU ESPAÇO DE TRABALHO",
    "home.greeting": "Boa tarde.",
    "home.subheading": "Uma trilha sonora com licenças claras para você se concentrar e criar.",
    "home.explore": "Descobrir música",
    "home.heroEyebrow": "SUA BIBLIOTECA · LOCAL-FIRST",
    "synth.eyebrow": "GERADOR LOCAL · SEM ARQUIVOS OU REDE",
    "composer.label": "Compositor · peças com forma (não loops)",
    "composer.trackTitle": "Peça composta",
    "composer.next": "Outra peça",
    "composer.nextHint": "Mesma ideia, obra nova: outro tom, outro motivo",
    "composer.hint": "O compositor arma intro, seções, cadência e release",
    "composer.status": "{section} · compasso {bar}/{total}",
    "composer.mood.focus": "Foco",
    "composer.mood.energia": "Energia",
    "composer.mood.calma": "Calma",
    "composer.mood.melancolia": "Melancolia",
    "composer.mood.fiesta": "Festa",
    "composer.share": "Compartilhar",
    "composer.shareHint": "Envia a partitura .mid por WhatsApp/mail (ou download)",
    "composer.mood.viaje": "Viagem",
    "composer.save": "Salvar peça",
    "composer.saveHint": "Guarda a peça exata (mood + seed) para voltar a ela",
    "composer.record": "Gravar",
    "composer.recordHint": "Grava a peça num arquivo .webm nos seus downloads",
    "composer.savedFile": "Peça salva nos downloads",
    "composer.recording": "Gravando… pare no mesmo botão",
    "composer.needPlaying": "Primeiro reproduza uma peça do compositor",
    "composer.promptName": "Nome da peça:",
    "composer.free": "Criar",
    "composer.freeHint": "Ollama local escolhe o mood (sem custo de API)",
    "composer.freeLabel": "Descreva como deve soar",
    "composer.freePlaceholder": "Ex: noite de chuva num pequeno café…",
    "composer.midi": "MIDI",
    "composer.midiHint": "Baixa a peça como arquivo .mid para seu DAW",
    "composer.midiSaved": "Partitura .mid nos downloads",
    "composer.adaptive": "Adaptativo",
    "composer.adaptiveHint": "Mood pela hora do dia (manhã energia, noite calma)",
    "composer.via": "Mood escolhido por {server} ✓",
    "composer.thinking": "Escolhendo o mood com IA local… alguns segundos",
    "synth.title": "Música generativa por mood",
    "synth.desc": "Sintetizada ao vivo no seu navegador com Web Audio: pads e arpejos infinitos para focar, energizar ou relaxar. Sem downloads, sem licenças, sempre disponível.",
    "synth.mood.focus": "Foco",
    "synth.mood.energia": "Energia",
    "synth.mood.calma": "Calma",
    "synth.mood.sueno": "Sono", "synth.suenoHint": "Pads graves sem arpejo para dormir profundo",
    "synth.mood.meditacion": "Meditação", "synth.meditacionHint": "Pentatônica lenta e respirada para meditar",
    "synth.mood.noche": "Noite", "synth.nocheHint": "Frígio tenue, como chuva de madrugada",
    "synth.mood.inspiracion": "Inspiração", "synth.inspiracionHint": "Mixolídio com arpejo médio para criar",
    "synth.mood.nostalgia": "Nostalgia", "synth.nostalgiaHint": "Menor quente e melódico para lembrar",
    "synth.mood.ritmo": "Ritmo", "synth.ritmoHint": "Pentatônica brilhante a 118 BPM para limpar ou organizar",
    "synth.mood.euforia": "Euforia", "synth.euforiaHint": "Lídio a 140 BPM com saw para se mexer",
    "synth.focusHint": "Pads menores sustentados para concentração profunda",
    "synth.energiaHint": "Arpejos brilhantes a 132 BPM para energizar",
    "synth.calmaHint": "Acordes dóricos lentos para relaxar",
    "synth.album": "Gerador local",
    "synth.license": "Gerado ao vivo via Web Audio — sem direitos de terceiros",
    "synth.unavailable": "Este navegador não suporta síntese local (Web Audio).",
    "synth.instrumentLabel": "Camada instrumental",
    "synth.mix.label": "Mixagem",
    "synth.mix.hint": "Nível da voz instrumentada sobre o pad (o perfil se aplica sozinho)",
    "synth.mix.padsOnly": "Só pads — escolha uma voz para ver a mixagem",
    "synth.mix.applied": "Perfil aplicado: voz {level}%, pad em {duck}%",
    "synth.instr.pads": "Só pads",
    "synth.instr.padsHint": "O pad e o arpejo do mood, sem instrumento",
    "synth.instr.guitar": "Violão",
    "synth.instr.guitarHint": "Corda pulsada com Karplus-Strong: decaindo sozinha",
    "synth.instr.drums": "Bateria",
    "synth.instr.drumsHint": "Bumbo, caixa e chimes sintetizados em loop",
    "synth.instr.flute": "Flauta",
    "synth.instr.fluteHint": "Ar e harmônicos suaves com vibrato",
    "synth.instr.violin": "Violino",
    "synth.instr.violinHint": "Corda friccionada com arco lento e vibrato",
    "synth.instr.piano": "Piano",
    "synth.instr.pianoHint": "FM de 2 operadores: golpe percussivo com cauda brilhante",
    "home.heroTitle": "Seu espaço começa aqui",
    "home.heroCopy": "Adicione arquivos locais pela Biblioteca ou descubra música através de um provedor oficial. O Gentle Music não inventa conteúdo nem licenças.",
    "home.addMusic": "Adicionar música",
    "home.noDemos": "Sem demos",
    "home.tracks": "faixas",
    "home.track": "faixa",
    "home.recentEyebrow": "SUA MÚSICA",
    "home.recentTitle": "Continuar ouvindo",
    "home.viewLibrary": "Ver biblioteca",
    "home.recentEmpty": "Nada tocado ainda",
    "home.recentEmptyHint": "Explore um provedor ou adicione arquivos para começar.",
    "home.playlistsEyebrow": "COLEÇÕES",
    "home.playlistsTitle": "Suas playlists",
    "home.newPlaylist": "+ Nova playlist",
    "home.playlistEmpty": "Crie sua primeira playlist",
    "home.playlistEmptyHint": "As playlists se enchem com arquivos da sua Biblioteca ou resultados reproduzíveis adicionados manualmente.",
    "lib.eyebrow": "COLEÇÃO LOCAL",
    "lib.title": "Biblioteca",
    "lib.subheading": "Seus temas disponíveis, com procedência e licença à vista.",
    "lib.add": "+ Adicionar música",
    "lib.searchPlaceholder": "Buscar na sua biblioteca local...",
    "lib.filterAll": "Todos",
    "lib.empty": "Sua biblioteca está vazia",
    "lib.emptyHint": "Adicione arquivos de áudio deste computador. Os resultados de provedores tocam desde Descobrir e não são copiados para cá.",
    "disc.eyebrow": "CATÁLOGO ABERTO",
    "disc.title": "Descobrir",
    "disc.subheading": "Explore música pública ou Creative Commons. Cada resultado mantém sua fonte e ficha de licença.",
    "disc.searchPlaceholder": "Ex. piano, ambient, classical...",
    "disc.searchButton": "Buscar catálogo",
    "disc.presets": "Tente:",
    "disc.sourceAll": "Todos os catálogos",
    "disc.playerTitle": "REPRODUTOR OFICIAL",
    "disc.playerClose": "Fechar",
    "disc.playerNote": "Este vídeo é reproduzido dentro do reprodutor oficial do YouTube. Nenhum áudio é extraído e nada é adicionado à fila local.",
    "disc.defaultNotice": "Fonte: Wikimedia Commons API · só mostramos arquivos com licença identificável.",
    "set.eyebrow": "FONTES E CONTAS",
    "set.title": "Conexões",
    "set.subheading": "Configure catálogos oficiais sem entregar credenciais ao Gentle Music.",
    "set.bannerTitle": "Privacidade primeiro",
    "set.bannerBody": "O Gentle Music não persiste segredos no localStorage. O Epidemic Sound usa um token Bearer temporário do Partner API; para produção deve viver no cofre/proxy Tauri.",
    "set.noteTitle": "O que significa “grátis”",
    "set.noteBody": "Uma conta ativa ou uma faixa visível num site não autoriza automaticamente a reprodução dentro de outro aplicativo. Cada provedor deve permitir via sua API, reprodutor oficial ou licença da obra.",
    "prov.openSite": "Abrir site oficial",
    "prov.modeEmbed": "Reprodutor oficial · sem download",
    "prov.modeStream": "Stream autorizado · licença visível",
    "prov.modeUnavailable": "Requer acordo/API oficial",
    "prov.connected": "Conectado",
    "prov.configured": "Configurado",
    "prov.noKey": "Sem chave",
    "prov.disconnected": "Não conectado",
    "prov.clientIdRequired": "Client ID obrigatório",
    "prov.tokenRequired": "Token obrigatório",
    "prov.configure": "Configurar",
    "prov.configureToken": "Configurar token",
    "prov.configureKey": "Configurar API key",
    "prov.configureClientId": "Configurar client_id",
    "prov.unlink": "Desvincular",
    "play.queue": "TOCANDO AGORA",
    "play.pick": "Escolha um tema",
    "play.emptyArtist": "Sua fila está vazia",
    "play.emptyLicense": "Selecione uma faixa para começar",
    "play.collapse": "Minimizar reprodutor",
    "play.expand": "Expandir reprodutor",
    "play.upcoming": "A seguir na fila",
    "play.clear": "Limpar",
    "play.clearQueue": "Limpar fila",
    "play.emptyQueue": "Adicione temas da biblioteca ou do Descobrir.",
    "play.emptyQueueTail": "Não há mais temas. Adicione outros da biblioteca.",
    "play.removeQueue": "Remover da fila",
    "play.previous": "Anterior",
    "play.next": "Próximo",
    "play.toggle": "Reproduzir",
    "play.pause": "Pausar",
    "play.progress": "Progresso",
    "play.volume": "Volume",
    "play.repeat": "Repetir",
    "play.repeatOff": "Repetição desativada",
    "play.repeatAll": "Repetir toda a fila",
    "play.repeatOne": "Repetir este tema",
    "play.shuffle": "Aleatório",
    "play.shuffleOn": "Aleatório ativado",
    "play.shuffleOff": "Aleatório desativado",
    "eq.title": "Equalizador",
    "eq.open": "Equalizador",
    "eq.toggleOn": "Ativar equalizador",
    "eq.toggleOff": "Desativar equalizador",
    "eq.enabled": "Equalizador ativado.",
    "eq.disabled": "Equalizador desativado.",
    "eq.preset": "Preset",
    "eq.presetFlat": "Plano",
    "eq.presetBass": "Graves reforçados",
    "eq.presetVocals": "Vocais",
    "eq.presetRock": "Rock",
    "eq.presetElectronic": "Eletrônica",
    "eq.presetAcoustic": "Acústico",
    "eq.presetCustom": "Personalizado",
    "eq.reset": "Redefinir",
    "eq.note": "Aplicado em tempo real a arquivos locais e fontes com CORS. Rádios e hosts sem CORS tocam sem EQ automaticamente: o áudio nunca para.",
    "eq.bypassed": "O equalizador não pode processar esta fonte (sem CORS). Permanece ativo e será aplicado a arquivos locais e fontes compatíveis; a reprodução continua normal.",
    "eq.unavailable": "Este navegador não suporta Web Audio: o equalizador não está disponível.",
    "eq.healed": "A fonte bloqueou o áudio roteado pelo equalizador: a reprodução continuou sem EQ automaticamente.",
    "track.rowPlay": "Reproduzir {title}",
    "track.play": "Reproduzir",
    "track.addQueue": "Adicionar à fila",
    "track.addQueueDone": "Tema adicionado à fila.",
    "track.alreadyQueued": "Este tema já está na fila.",
    "track.addPlaylist": "Adicionar a uma playlist",
    "track.addPlaylistPick": "Adicionar à playlist",
    "track.addPlaylistHint": "Escolha a coleção local onde quer guardar este tema.",
    "track.addedTo": "Tema adicionado a {name}.",
    "track.detail": "Ver ficha do tema",
    "track.hideDetail": "Ocultar ficha",
    "track.album": "Álbum",
    "track.license": "Licença",
    "track.source": "Fonte",
    "track.mood": "Clima",
    "track.reference": "Abrir ficha de origem",
    "track.localUnavailable": "Arquivo local · reimporte para tocar",
    "track.reimportNeeded": "Arquivos locais não sobrevivem a um reinício do navegador. Adicione o arquivo novamente pela Biblioteca para tocá-lo.",
    "track.needsPermission": "Clique para autorizar o acesso",
    "track.permissionDenied": "Permissão de acesso ao arquivo negada.",
    "track.playFailed": "Não foi possível reproduzir a faixa.",
    "pl.title": "Playlist",
    "pl.playAll": "Tocar tudo",
    "pl.addTracks": "Adicionar temas",
    "pl.addTracksHint": "Vá à Biblioteca ou Descobrir e use o botão “{add}” de cada tema para salvá-lo aqui.",
    "pl.rename": "Renomear",
    "pl.delete": "Excluir",
    "pl.removeTrack": "Remover da playlist",
    "pl.empty": "Esta playlist está vazia",
    "pl.emptyHint": "Adicione temas da Biblioteca ou do Descobrir com o botão “{add}”.",
    "pl.goLibrary": "Ir à Biblioteca",
    "pl.export": "Exportar",
    "pl.evidence": "Revisar · Sem ficha {missing} · Reconectar {reconnect} · Licença pendente {pending}. O relatório mantém as referências e não certifica permissões.",
    "pl.import": "Importar",
    "pl.importAria": "Importar playlist (JSON)",
    "pl.importedToast": "Playlist {name} importada com {count} temas.",
    "pl.importInvalid": "O arquivo não é uma playlist válida do Gentle Music.",
    "pl.importNameTaken": "{name} (importada)",
    "dlg.newTitle": "Nova playlist",
    "dlg.newDesc": "As playlists ficam salvas localmente neste perfil do Gentle Music.",
    "dlg.nameLabel": "Nome",
    "dlg.create": "Criar playlist",
    "dlg.created": "Playlist {name} criada.",
    "dlg.renameTitle": "Renomear playlist",
    "dlg.renameDesc": "O novo nome é salvo ao confirmar.",
    "dlg.save": "Salvar",
    "dlg.deletePlaylistTitle": "Excluir playlist",
    "dlg.deletePlaylistDesc": "Excluir “{name}”? Os temas não são apagados da sua biblioteca nem da fila.",
    "dlg.confirmDelete": "Excluir definitivamente",
    "dlg.deleted": "Playlist {name} excluída.",
    "dlg.cancel": "Cancelar",
    "dlg.close": "Fechar",
    "dlg.configure": "Configurar",
    "dlg.jamendoTitle": "Configurar Jamendo",
    "dlg.jamendoDesc": "O client_id oficial fica salvo apenas neste navegador. Você pode vê-lo, editá-lo ou removê-lo.",
    "dlg.clientId": "Client ID",
    "dlg.deleteClientId": "Excluir client_id",
    "dlg.epidemicTitle": "Configurar Epidemic Sound",
    "dlg.epidemicDesc": "A API key permanece no proxy local durante esta sessão. Você pode revelá-la, editá-la ou removê-la.",
    "dlg.apiKeySaved": "API key salva ({masked})",
    "dlg.apiKey": "API key do Developer Portal",
    "dlg.deleteApiKey": "Excluir API key",
    "dlg.youtubeTitle": "Configurar YouTube",
    "dlg.youtubeDesc": "A chave fica em .env.local, fora do Git. Você pode revelá-la, editá-la ou removê-la.",
    "dlg.youtubeKey": "API key do Google Cloud",
    "status.searchingIn": "Buscando “{query}” no {source}…",
    "status.consulting": "Consultando o catálogo público…",
    "status.noResults": "Não encontramos resultados para essa busca.",
    "status.resultsCount": "{count} resultados de {source}. Abra a ficha de um tema para revisar sua licença.",
    "status.resultsMulti": "{count} resultados combinados de: {sources}.",
    "status.partialFail": "Sem resposta de: {sources}.",
    "status.retrying": "Tentar novamente",
    "toast.createFirst": "Crie uma playlist antes de adicionar temas.",
    "toast.providerSaved": "Configuração salva localmente. A autenticação externa continua pendente do contrato OAuth oficial.",
    "toast.providerRemoved": "Conexão local removida; nenhuma conta externa foi revogada.",
    "toast.jamendoSaved": "Jamendo configurado localmente.",
    "toast.jamendoRemoved": "Configuração do Jamendo removida.",
    "toast.epidemicSaved": "Epidemic Sound configurado para esta sessão.",
    "toast.epidemicRemoved": "API key do Epidemic Sound removida.",
    "toast.youtubeSaved": "YouTube configurado no proxy local e .env.local.",
    "toast.youtubeRemoved": "API key do YouTube removida do .env.local.",
    "toast.policy": "O Gentle Music reproduz áudio com licença identificável. Guarde a referência da obra antes de usá-la num live ou projeto.",
    "toast.smartPlaylistAuto": "As listas inteligentes regeneram automaticamente e não podem ser apagadas.",
    "source.commons": "Commons",
    "source.archive": "Archive",
    "source.jamendo": "Jamendo",
    "source.epidemic": "Epidemic",
    "source.youtube": "YouTube",
    "source.local": "Local",
    "source.thisMachine": "Este computador",
    "source.openverse": "Openverse",
    "source.radio": "Rádio",
    "play.live": "AO VIVO",
  },
};

const PROVIDER_NOTE_I18N: Record<Locale, Record<string, string>> = {
  es: {
    "wikimedia-commons": "Solo archivos con licencia identificable en la ficha de Commons.",
    openverse: "Agregador oficial de audio Creative Commons (Jamendo, FMA y más). Sin registro: 200 búsquedas/día.",
    "radio-browser": "Directorio comunitario de estaciones de radio en vivo con streams públicos; sin registro.",
    "spotify-podcasts": "Pegá el enlace de un programa o episodio para escucharlo en el reproductor oficial de Spotify.",
    youtube: "Requiere el reproductor oficial de YouTube; no se extrae ni descarga audio.",
    "internet-archive": "Búsqueda y archivos públicos; cada ítem requiere revisión de derechos.",
    jamendo: "Requiere client_id oficial y respeta la licencia Creative Commons de cada pista.",
    "epidemic-sound": "Partner API oficial: requiere token Bearer de corta duración y reproduce previews HLS firmados.",
  },
  en: {
    "wikimedia-commons": "Only files with an identifiable license on the Commons sheet.",
    openverse: "Official Creative Commons audio aggregator (Jamendo, FMA and more). No signup: 200 searches/day.",
    "radio-browser": "Community directory of live radio stations with public streams; no signup.",
    "spotify-podcasts": "Paste a show or episode link to listen in the official Spotify player.",
    youtube: "Requires YouTube's official player; no audio is extracted or downloaded.",
    "internet-archive": "Public search and files; each item needs a rights review.",
    jamendo: "Requires an official client_id and respects each track's Creative Commons license.",
    "epidemic-sound": "Official Partner API: requires a short-lived Bearer token and plays signed HLS previews.",
  },
  pt: {
    "wikimedia-commons": "Só arquivos com licença identificável na ficha do Commons.",
    openverse: "Agregador oficial de áudio Creative Commons (Jamendo, FMA e mais). Sem registro: 200 buscas/dia.",
    "radio-browser": "Diretório comunitário de estações de rádio ao vivo com streams públicos; sem registro.",
    "spotify-podcasts": "Cole o link de um programa ou episódio para ouvir no reprodutor oficial do Spotify.",
    youtube: "Requer o reprodutor oficial do YouTube; nenhum áudio é extraído ou baixado.",
    "internet-archive": "Busca e arquivos públicos; cada ítem exige revisão de direitos.",
    jamendo: "Requer client_id oficial e respeita a licença Creative Commons de cada faixa.",
    "epidemic-sound": "Partner API oficial: requer token Bearer de curta duração e reproduz previews HLS assinados.",
  },
};

let locale: Locale = (["es", "en", "pt"] as const).includes(localStorage.getItem("gv-cc-lang") as Locale)
  ? localStorage.getItem("gv-cc-lang") as Locale
  : "es";

function t(key: string, params?: Record<string, string>): string {
  const value = STRINGS[locale]?.[key] ?? STRINGS.es[key] ?? key;
  if (!params) return value;
  return value.replace(/\{(\w+)\}/gu, (_, name: string) => params[name] ?? `{${name}}`);
}

/* ════════════════════════════════════════════════════════════════════
   Estado y persistencia
   ════════════════════════════════════════════════════════════════════ */

type Playlist = {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
};

function icon(iconNode: IconNode, className = ""): string {
  return createElement(iconNode, {
    "aria-hidden": "true",
    class: `lucide-icon${className ? ` ${className}` : ""}`,
    "stroke-width": 1.8,
  }).outerHTML;
}

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Gentle Music root element was not found.");
const appRoot: HTMLElement = app;

/* ── File System Access API (tipos mínimos; queryPermission no está en lib.dom) ── */

interface GvFileSystemFileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
  queryPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
}

const showOpenFilePicker = (window as unknown as {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<GvFileSystemFileHandle[]>;
}).showOpenFilePicker;

/* ── IndexedDB: persistencia de file handles entre sesiones ───────── */

const IDB_NAME = "gv-music-fs";
const IDB_STORE = "handles";

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(IDB_STORE)) request.result.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbRun<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openHandlesDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(IDB_STORE, mode);
      const request = run(transaction.objectStore(IDB_STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

function storeFileHandle(id: string, handle: GvFileSystemFileHandle): Promise<IDBValidKey> {
  return idbRun("readwrite", (store) => store.put(handle, id));
}

function deleteFileHandle(id: string): Promise<undefined> {
  return idbRun("readwrite", (store) => store.delete(id) as IDBRequest<undefined>);
}

async function loadFileHandles(): Promise<Map<string, GvFileSystemFileHandle>> {
  const db = await openHandlesDb();
  try {
    return await new Promise<Map<string, GvFileSystemFileHandle>>((resolve, reject) => {
      const transaction = db.transaction(IDB_STORE, "readonly");
      const store = transaction.objectStore(IDB_STORE);
      const keysRequest = store.getAllKeys();
      const valuesRequest = store.getAll();
      transaction.oncomplete = () => {
        const map = new Map<string, GvFileSystemFileHandle>();
        keysRequest.result.forEach((key, index) => map.set(String(key), valuesRequest.result[index] as GvFileSystemFileHandle));
        resolve(map);
      };
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const fileHandles = new Map<string, GvFileSystemFileHandle>();

// Revive un archivo local persistido: pide permiso si hace falta (requiere
// gesto del usuario — llega desde el click en play) y devuelve una blob URL.
async function reviveLocalTrack(track: MusicTrack): Promise<string> {
  // Tauri: la biblioteca persiste paths absolutos — leer de disco revive el
  // track en cualquier sesión futura sin permisos ni re-import.
  if (track.localPath && isTauri()) {
    const url = await tauriReviveUrl(track.localPath);
    tracksById.set(track.id, { ...track, url });
    return url;
  }
  const handle = fileHandles.get(track.id);
  if (!handle) throw new Error(t("track.reimportNeeded"));
  if (handle.queryPermission && await handle.queryPermission({ mode: "read" }) !== "granted") {
    if (!handle.requestPermission || await handle.requestPermission({ mode: "read" }) !== "granted") {
      throw new Error(t("track.permissionDenied"));
    }
  }
  const file = await handle.getFile();
  const url = URL.createObjectURL(file);
  tracksById.set(track.id, { ...track, url });
  return url;
}

// Hidrata los archivos locales persistentes: los que conservan permiso
// granted quedan reproducibles de inmediato; el resto revive al primer play.
async function hydrateLocalFiles(): Promise<void> {
  const handles = await loadFileHandles().catch(() => new Map<string, GvFileSystemFileHandle>());
  for (const [id, handle] of handles) {
    if (!trackIndex.has(id)) {
      await deleteFileHandle(id).catch(() => undefined);
      continue;
    }
    fileHandles.set(id, handle);
    try {
      if (handle.queryPermission && await handle.queryPermission({ mode: "read" }) === "granted") {
        const file = await handle.getFile();
        const track = trackIndex.get(id)!;
        tracksById.set(id, { ...track, url: URL.createObjectURL(file) });
      }
    } catch {
      // El archivo desapareció o el permiso fue revocado: revive con error claro al play.
    }
  }
  renderAll();
}

// El <audio> vive fuera de #app para sobrevivir re-renders del shell.
// Es `let`: un MediaElementSource no se puede desconectar, así que soltar el
// grafo Web Audio del EQ (fuentes sin CORS) exige reemplazar el elemento.
let audio = document.createElement("audio");
audio.preload = "metadata";
audio.setAttribute("hidden", "");
document.body.appendChild(audio);
bindAudioEvents(audio);
let epidemicHls: Hls | undefined;

const tracksById = new Map<string, MusicTrack>();
const trackIndex = new Map<string, MusicTrack>(); // tracks persistentes (playlist/cola/recientes)
let recentIds: string[] = [];

let playlists: Playlist[] = [];
let queue: string[] = [];
let currentId: string | undefined;
let nativeStateHydrated = !isTauri();
let isPlaying = false;
let currentView = "home";
let currentPlaylistId: string | undefined;
let playerCollapsed = localStorage.getItem("gv-music-player-collapsed") === "1";
let providerConnections: ProviderConnection[] = [];
let catalogRequest = 0;
let epidemicApiKeyConfigured = false;
let toastTimer = 0;
type RepeatMode = "off" | "all" | "one";
let repeatMode: RepeatMode = "off";
let shuffle = false;

/* ── Ecualizador (Web Audio, grafo perezoso: se crea al activar) ──── */

const EQ_FREQS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  vocals: [-2, -1, 0, 3, 5, 5, 3, 1, 0, -1],
  rock: [5, 4, 2, -1, -2, 1, 4, 5, 5, 4],
  electronic: [5, 4, 1, 0, -2, 1, 2, 3, 4, 5],
  acoustic: [3, 2, 1, 1, 2, 1, 2, 3, 3, 2],
};

interface EqState {
  enabled: boolean;
  preset: string;
  gains: number[];
}

function loadEqState(): EqState {
  try {
    const saved = JSON.parse(localStorage.getItem("gv-music-eq") ?? "null") as Partial<EqState> | null;
    if (saved && Array.isArray(saved.gains) && saved.gains.length === EQ_FREQS.length
      && saved.gains.every((gain) => typeof gain === "number" && gain >= -12 && gain <= 12)) {
      return { enabled: false, preset: saved.preset ?? "flat", gains: saved.gains.map(Number) };
    }
  } catch { /* estado corrupto: plano */ }
  return { enabled: false, preset: "flat", gains: [...EQ_PRESETS.flat!] };
}

const eq = loadEqState();
let eqContext: AudioContext | undefined;
let eqFilters: BiquadFilterNode[] = [];
let eqSelfHealedOnce = false;

/* ── Local Synth (música generativa por mood — zero archivos/red) ──── */

let synthEngine: ReturnType<typeof createSynthEngine> | null = null;
let composedEngine: ComposedEngine | null = null;
let composedInfoTimer = 0;

const COMPOSER_PRESETS_KEY = "gv-composer-presets";

interface ComposerPreset {
  name: string;
  moodId: string;
  seed: number;
}

function readComposerPresets(): ComposerPreset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(COMPOSER_PRESETS_KEY) ?? "[]") as ComposerPreset[];
    return Array.isArray(raw)
      ? raw.filter((p) => p && typeof p.name === "string" && typeof p.seed === "number")
      : [];
  } catch {
    return [];
  }
}

function saveComposerPreset(name: string, moodId: string, seed: number): void {
  const list = readComposerPresets().filter((p) => p.name !== name);
  list.push({ name, moodId, seed });
  localStorage.setItem(COMPOSER_PRESETS_KEY, JSON.stringify(list.slice(-20)));
  renderComposerPresets();
}

/** Reproduce exactamente la misma pieza (seed + mood = plan determinista). */
function playComposerPreset(preset: ComposerPreset): void {
  const track: MusicTrack = {
    id: `synth:composed:${preset.moodId}@${preset.seed}`,
    title: `${preset.name}`,
    artist: COMPOSER_SOURCE,
    album: t("synth.album"),
    license: t("synth.license"),
    source: COMPOSER_SOURCE,
    url: `synth:composed:${preset.moodId}@${preset.seed}`,
    reference: "",
    mood: t(`composer.mood.${preset.moodId}`),
  };
  tracksById.set(track.id, track);
  trackIndex.set(track.id, track);
  dropSynthEntries(track.id);
  void playTrack(track.id);
}

function renderComposerPresets(): void {
  const box = document.getElementById("composer-presets");
  if (!box) return;
  const presets = readComposerPresets();
  box.innerHTML = presets
    .map(
      (p) =>
        `<button class="synth-mood" data-composer-preset="${p.name.replace(/"/g, "&quot;")}" title="${p.moodId} · ${p.seed}"><span class="synth-mood-icon">★</span>${p.name}</button>`,
    )
    .join("");
}

/** Graba la pieza sonando a archivo .webm (descarga directa, 100% local). */
let composerRecorder: MediaRecorder | null = null;
const composerChunks: Blob[] = [];

function toggleComposerRecord(): void {
  const btn = document.querySelector<HTMLElement>("[data-composer-record]");
  if (!composedEngine?.stream) {
    showToast(t("composer.needPlaying"), "error");
    return;
  }
  if (composerRecorder && composerRecorder.state === "recording") {
    composerRecorder.stop();
    return;
  }
  try {
    composerChunks.length = 0;
    composerRecorder = new MediaRecorder(composedEngine.stream);
    composerRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) composerChunks.push(e.data);
    };
    composerRecorder.onstop = () => {
      const blob = new Blob(composerChunks, { type: "audio/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gv-composer-${Date.now()}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      composerRecorder = null;
      btn?.classList.remove("is-recording");
      showToast(t("composer.savedFile"), "success");
    };
    composerRecorder.start();
    btn?.classList.add("is-recording");
    showToast(t("composer.recording"), "success");
  } catch {
    showToast(t("synth.unavailable"), "error");
  }
}

/** Exporta la pieza que suena (o una nueva) a .mid — abre en cualquier DAW. */
function exportComposerMidi(): void {
  const info = composedEngine?.info();
  const moodId = info?.moodId ?? "focus";
  const seed = info?.seed ?? ((Date.now() % 2147483647) >>> 0);
  const piece = compose({ mood: COMPOSER_MOODS[moodId] ?? COMPOSER_MOODS.focus!, seed });
  const bytes = pieceToMidi(piece);
  const blob = new Blob([bytes], { type: "audio/midi" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gv-composer-${piece.genreId}-${piece.seed}.mid`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast(t("composer.midiSaved"), "success");
}

/** Comparte la pieza como .mid (Web Share API; fallback: descarga). */
async function shareComposerMidi(): Promise<void> {
  const info = composedEngine?.info();
  const moodId = info?.moodId ?? "focus";
  const seed = info?.seed ?? ((Date.now() % 2147483647) >>> 0);
  const bytes = pieceToMidi(compose({ mood: COMPOSER_MOODS[moodId] ?? COMPOSER_MOODS.focus!, seed }));
  const file = new File([bytes], `gv-composer-${seed}.mid`, { type: "audio/midi" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: `GentleVanguard Compositor · ${moodId}` });
      return;
    } catch {
      return; // cancelado por el usuario: no es error
    }
  }
  exportComposerMidi(); // fallback: descarga directa
}

/** Mood libre: ollama local elige entre los 5 (0 tokens de API). */
let composerThinking = false;
async function playComposerFromText(text: string): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed || composerThinking) return;
  composerThinking = true;
  showToast(t("composer.thinking"), "info");
  const answered = await askMoodLocal(trimmed);
  composerThinking = false;
  if (answered) showToast(t("composer.via").replace("{server}", answered.via), "success");
  playSynthComposed(answered?.moodId ?? fallbackMood(trimmed));
}

function stopSynth(): void {
  if (synthEngine?.playing) synthEngine.stop();
  if (composedEngine) {
    composedEngine.stop();
    stopComposerInfo();
  }
}

/* ── Capa de instrumentos del generador (voz sobre el pad del mood) ── */

const SYNTH_INSTRUMENT_KEY = "gv-music-synth-instrument";
const SYNTH_MOOD_KEY = "gv-music-synth-mood";
let synthInstrument: string | null = loadSynthInstrument();
let lastSynthMood: string = loadLastSynthMood();

function loadSynthInstrument(): string | null {
  const saved = localStorage.getItem(SYNTH_INSTRUMENT_KEY)?.trim();
  return saved && instrumentById(saved) ? saved : null;
}

function loadLastSynthMood(): string {
  const saved = localStorage.getItem(SYNTH_MOOD_KEY)?.trim();
  return saved && parseSynthMood(saved).id === saved ? saved : "focus";
}

/* ── mezcla: el perfil de la voz se aplica solo, el owner lo ajusta ──── */

const SYNTH_MIX_KEY = "gv-music-synth-mix";
let synthMixLevel: number = loadSynthMixLevel();

function loadSynthMixLevel(): number {
  const saved = Number(localStorage.getItem(SYNTH_MIX_KEY) ?? "1");
  return Number.isFinite(saved) && saved >= 0 && saved <= 1.5 ? saved : 1;
}

/** Texto de la fila de mezcla: que se aplico automaticamente. */
function synthMixNote(): string {
  if (!synthInstrument) return t("synth.mix.padsOnly");
  const profile = mixProfileFor(synthInstrument as InstrumentId);
  if (!profile) return t("synth.mix.padsOnly");
  return t("synth.mix.applied", {
    level: String(Math.round(profile.level * 100)),
    duck: String(Math.round(profile.padDuck * 100)),
  });
}

/** Refleja el estado de la mezcla en la UI (slider, valor y nota). */
function syncSynthMix(): void {
  const slider = document.querySelector<HTMLInputElement>("#synth-mix-level");
  const value = document.querySelector<HTMLElement>("#synth-mix-value");
  const note = document.querySelector<HTMLElement>("#synth-mix-note");
  if (slider) {
    slider.value = String(Math.round(synthMixLevel * 100));
    slider.disabled = !synthInstrument;
  }
  if (value) value.textContent = `${Math.round(synthMixLevel * 100)}%`;
  if (note) note.textContent = synthMixNote();
}

/** El owner ajusta el nivel de la voz; el motor lo aplica al instante. */
function setSynthMixLevel(level: number): void {
  synthMixLevel = Math.min(1.5, Math.max(0, Number.isFinite(level) ? level : 1));
  localStorage.setItem(SYNTH_MIX_KEY, String(synthMixLevel));
  synthEngine?.setInstrumentLevel(synthMixLevel);
  syncSynthMix();
}

/** Elige la voz instrumentada y la aplica en caliente: el sonido se acomoda solo. */
function setSynthInstrument(id: string | null): void {
  synthInstrument = id && instrumentById(id) ? id : null;
  if (synthInstrument) localStorage.setItem(SYNTH_INSTRUMENT_KEY, synthInstrument);
  else localStorage.removeItem(SYNTH_INSTRUMENT_KEY);
  syncSynthInstrumentChips();
  renderComposerPresets();
  syncSynthMix();
  // Si ya sonaba el generador, se re-toca con la nueva voz; si no, arranca el
  // ultimo mood con esa voz (elegir el instrumento NO obliga a elegir el mood).
  const current = currentId ? tracksById.get(currentId) : undefined;
  if (current && isSynthUrl(current.url)) {
    playSynthMood(parseSynthTarget(current.url).mood.id);
    return;
  }
  if (synthInstrument) playSynthMood(lastSynthMood);
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof HTMLElement ? event.target : null;
  const playBtn = target?.closest<HTMLElement>("[data-composer-play]");
  if (playBtn) {
    playSynthComposed(playBtn.dataset.composerPlay!);
    return;
  }
  if (target?.closest("[data-composer-next]")) composedEngine?.nextPiece();
  if (target?.closest("[data-composer-record]")) toggleComposerRecord();
  if (target?.closest("[data-composer-midi]")) exportComposerMidi();
  if (target?.closest("[data-composer-share]")) void shareComposerMidi();
  if (target?.closest("[data-composer-adaptive]")) playSynthComposed(adaptiveMood(new Date().getHours()));
  const saveBtn = target?.closest<HTMLElement>("[data-composer-save]");
  if (saveBtn) {
    const i = composedEngine?.info();
    if (!i) {
      showToast(t("composer.needPlaying"), "error");
      return;
    }
    const name = window.prompt(t("composer.promptName"), `${i.section}-${i.seed}`);
    if (name?.trim()) saveComposerPreset(name.trim().slice(0, 40), i.moodId, i.seed);
  }
  const presetBtn = target?.closest<HTMLElement>("[data-composer-preset]");
  if (presetBtn) {
    const preset = readComposerPresets().find((p) => p.name === presetBtn.dataset.composerPreset);
    if (preset) playComposerPreset(preset);
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target instanceof HTMLFormElement ? event.target : null;
  if (!form?.matches("[data-composer-mood-form]")) return;
  event.preventDefault();
  const input = form.querySelector<HTMLInputElement>("#composer-mood-input");
  if (input) void playComposerFromText(input.value);
});

function syncSynthInstrumentChips(): void {
  for (const chip of Array.from(document.querySelectorAll<HTMLElement>("[data-synth-instrument]"))) {
    const id = chip.dataset.synthInstrument?.trim() ?? "";
    chip.classList.toggle("is-active", id === (synthInstrument ?? ""));
  }
}

/** Saca la fuente de red/HLS del <audio> antes de enganchar el stream synth. */
function stopNormalPlayback(): void {
  epidemicHls?.destroy();
  epidemicHls = undefined;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

async function playEpidemicSource(source: string): Promise<void> {
  if (!/\.m3u8(?:$|[?#])/iu.test(source)) {
    audio.src = source;
    await audio.play();
    return;
  }

  epidemicHls?.destroy();
  epidemicHls = undefined;
  audio.removeAttribute("crossorigin");

  if (audio.canPlayType("application/vnd.apple.mpegurl")) {
    audio.src = source;
    await audio.play();
    return;
  }
  // La variante light mantiene el streaming HLS necesario y evita cargar
  // parsers/controladores no usados por Gentle Music en el bundle principal.
  const HlsPlayer = (await import("hls.js/light")).default;
  if (!HlsPlayer.isSupported()) {
    throw new Error("Este navegador no puede reproducir el stream HLS de Epidemic Sound.");
  }

  const hls = new HlsPlayer({ enableWorker: true, lowLatencyMode: false });
  epidemicHls = hls;
  await new Promise<void>((resolve, reject) => {
    const fail = (error: Error) => {
      hls.destroy();
      epidemicHls = undefined;
      reject(error);
    };
    hls.once(HlsPlayer.Events.MANIFEST_PARSED, () => {
      void audio.play().then(() => resolve()).catch((error: unknown) => {
        fail(error instanceof Error ? error : new Error("No se pudo iniciar el stream HLS."));
      });
    });
    hls.once(HlsPlayer.Events.ERROR, (_event, data) => {
      if (data.fatal) fail(new Error(`Epidemic Sound no pudo cargar el stream (${data.details}).`));
    });
    hls.attachMedia(audio);
    hls.loadSource(source);
  });
}

function buildSynthTrack(moodId: string): MusicTrack {
  const mood = parseSynthMood(moodId);
  const instrument = synthInstrument;
  const suffix = instrument ? ` · ${t(`synth.instr.${instrument}`)}` : "";
  return {
    // Id estable por combinacion mood+instrumento: repetir la misma seleccion
    // NO crea entradas nuevas en cola ni recientes (el id unico con Date.now()
    // hacia que cada click ensuciase la lista de reproduccion).
    id: `synth:${mood.id}${instrument ? `:${instrument}` : ""}`,
    title: `${t(`synth.mood.${mood.id}`)}${suffix}`,
    artist: SYNTH_SOURCE,
    album: t("synth.album"),
    license: t("synth.license"),
    source: SYNTH_SOURCE,
    url: `synth:${mood.id}${instrument ? `:${instrument}` : ""}`,
    reference: "",
    mood: mood.id.charAt(0).toUpperCase() + mood.id.slice(1),
  };
}

/** El generador ocupa UNA entrada viva: las selecciones anteriores se van. */
function dropSynthEntries(keepId: string): void {
  // Un track es del generador por su URL (no por el id): los ids viejos
  // ("synth-<mood>-<inst>-<timestamp>") deben tambien salir de la cola.
  const isSynth = (id: string): boolean => {
    const track = tracksById.get(id) ?? trackIndex.get(id);
    return track ? isSynthUrl(track.url) : id.startsWith("synth:");
  };
  queue = queue.filter((id) => !isSynth(id) || id === keepId);
  recentIds = recentIds.filter((id) => !isSynth(id) || id === keepId);
}

function playSynthMood(moodId: string): void {
  const mood = parseSynthMood(moodId);
  lastSynthMood = mood.id;
  localStorage.setItem(SYNTH_MOOD_KEY, mood.id);
  const track = buildSynthTrack(mood.id);
  tracksById.set(track.id, track);
  trackIndex.set(track.id, track);
  dropSynthEntries(track.id);
  void playTrack(track.id);
}

/** Reproduce una pieza del Compositor (mood de COMPOSER_MOODS, seed nueva). */
function playSynthComposed(moodId: string): void {
  const seed = (Date.now() % 2147483647) >>> 0 || 1;
  const track: MusicTrack = {
    id: `synth:composed:${moodId}`,
    title: `${t("composer.trackTitle")} · ${t(`composer.mood.${moodId}`)}`,
    artist: COMPOSER_SOURCE,
    album: t("synth.album"),
    license: t("synth.license"),
    source: COMPOSER_SOURCE,
    url: `synth:composed:${moodId}@${seed}`,
    reference: "",
    mood: t(`composer.mood.${moodId}`),
  };
  tracksById.set(track.id, track);
  trackIndex.set(track.id, track);
  dropSynthEntries(track.id);
  void playTrack(track.id);
}

/** Panel vivo del compositor: seccion y compas que esta sonando. */
let spectrumRaf = 0;
function startComposerSpectrum(): void {
  stopComposerSpectrum();
  const canvas = document.getElementById("composer-spectrum") as HTMLCanvasElement | null;
  if (!canvas || !composedEngine) return;
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) return;
  const bins = composedEngine.spectrumBins;
  const out = new Uint8Array(new ArrayBuffer(bins));
  const draw = (): void => {
    if (!composedEngine?.playing) {
      spectrumRaf = 0;
      return;
    }
    composedEngine.spectrum(out);
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    const bw = canvas.width / bins;
    for (let i = 0; i < bins; i++) {
      const h = (out[i]! / 255) * canvas.height;
      ctx2d.fillStyle = `rgba(103, 232, 249, ${0.25 + (out[i]! / 255) * 0.6})`;
      ctx2d.fillRect(i * bw, canvas.height - h, bw - 1, h);
    }
    spectrumRaf = requestAnimationFrame(draw);
  };
  draw();
}

function stopComposerSpectrum(): void {
  if (spectrumRaf) cancelAnimationFrame(spectrumRaf);
  spectrumRaf = 0;
  const canvas = document.getElementById("composer-spectrum") as HTMLCanvasElement | null;
  if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
}

function startComposerInfo(): void {
  stopComposerInfo();
  startComposerSpectrum();
  const el = document.getElementById("composer-info");
  if (!el) return;
  const tick = (): void => {
    if (!composedEngine) return stopComposerInfo();
    const i = composedEngine.info();
    el.textContent = t("composer.status")
      .replace("{genre}", i.genreId)
      .replace("{section}", i.section)
      .replace("{bar}", String(i.bar))
      .replace("{total}", String(i.totalBars));
  };
  tick();
  composedInfoTimer = window.setInterval(tick, 500);
}

function stopComposerInfo(): void {
  if (composedInfoTimer) window.clearInterval(composedInfoTimer);
  composedInfoTimer = 0;
  stopComposerSpectrum();
}

// Fuentes remotas cuyos CDNs sirven Access-Control-Allow-Origin y pueden
// enrutarse por Web Audio sin quedarse silenciadas. Radios (icecast directo)
// y Openverse (hosts arbitrarios) NO lo garantizan: el EQ las omite.
const EQ_CORS_SOURCES = new Set(["Jamendo", "Wikimedia Commons", "Internet Archive", "Epidemic Sound"]);

function eqTrackCompatible(track: MusicTrack | undefined, url: string): boolean {
  if (url.startsWith("blob:") || url.startsWith("data:")) return true; // archivos locales
  if (isSynthUrl(url)) return true; // MediaStream local: sin CORS
  if (track?.source === "Epidemic Sound") return true; // HLS vía MSE: mismo origen
  if (track && EQ_CORS_SOURCES.has(track.source)) return true;
  try {
    return new URL(url, location.href).origin === location.origin; // proxy local de Vite
  } catch {
    return false;
  }
}

function persistEqState(): void {
  localStorage.setItem("gv-music-eq", JSON.stringify(eq));
}

function applyEqGains(): void {
  for (let index = 0; index < eqFilters.length; index += 1) {
    eqFilters[index]!.gain.value = eq.enabled ? eq.gains[index] ?? 0 : 0;
  }
}

function ensureEqGraph(): boolean {
  if (eqFilters.length) return true;
  try {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return false;
    eqContext = new AudioCtor();
    // El MediaElementSource debe crearse UNA sola vez por elemento.
    const source = eqContext.createMediaElementSource(audio);
    eqFilters = EQ_FREQS.map((frequency, index) => {
      const filter = eqContext!.createBiquadFilter();
      filter.type = index === 0 ? "lowshelf" : index === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
      filter.frequency.value = frequency;
      filter.Q.value = 1;
      filter.gain.value = 0;
      return filter;
    });
    let node: AudioNode = source;
    for (const filter of eqFilters) {
      node.connect(filter);
      node = filter;
    }
    node.connect(eqContext.destination);
    return true;
  } catch {
    eqFilters = [];
    eqContext = undefined;
    return false;
  }
}

// Reemplaza el <audio> por uno limpio sin grafo Web Audio ni crossOrigin.
// Única forma de garantizar que una fuente sin CORS suene con audio directo
// después de que el EQ enroutó el elemento (taint permanente del elemento).
function detachEqGraph(): void {
  const wasRouted = eqFilters.length > 0 || eqContext !== undefined;
  if (!wasRouted) return;
  try { void eqContext?.close(); } catch { /* contexto ya cerrado */ }
  eqContext = undefined;
  eqFilters = [];
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  audio.remove();
  const fresh = document.createElement("audio");
  fresh.preload = "metadata";
  fresh.setAttribute("hidden", "");
  document.body.appendChild(fresh);
  bindAudioEvents(fresh);
  audio = fresh;
}

function setEqEnabled(enabled: boolean): void {
  if (enabled) {
    const track = currentId ? tracksById.get(currentId) : undefined;
    if (!eqTrackCompatible(track, audio.currentSrc)) {
      // Radio/host sin CORS: activar como intención sin enrutar ni recargar.
      // El grafo se engancha cuando entre una fuente compatible y la
      // reproducción actual no se interrumpe en ningún momento.
      eq.enabled = true;
      persistEqState();
      updatePlaybackModeButtons();
      updateEqDialog();
      showToast(t("eq.bypassed"), "info");
      return;
    }
    // Los streams con CORS necesitan crossOrigin ANTES de (re)cargar.
    const needsReload = audio.currentSrc && audio.crossOrigin !== "anonymous";
    audio.crossOrigin = "anonymous";
    const wasPlaying = !audio.paused && !audio.ended;
    const resumeAt = audio.currentTime;
    if (!ensureEqGraph()) {
      audio.crossOrigin = null;
      showToast(t("eq.unavailable"), "error");
      return;
    }
    void eqContext?.resume();
    if (needsReload) {
      const currentSrc = audio.currentSrc;
      audio.src = currentSrc;
      audio.load();
      audio.addEventListener("loadedmetadata", () => { audio.currentTime = resumeAt; }, { once: true });
      if (wasPlaying) void audio.play().catch(() => undefined);
    }
    eq.enabled = true;
    showToast(t("eq.enabled"), "success");
  } else {
    eq.enabled = false;
    showToast(t("eq.disabled"), "info");
  }
  applyEqGains();
  persistEqState();
  updatePlaybackModeButtons();
  updateEqDialog();
}

function eqPresetLabel(preset: string): string {
  const map: Record<string, string> = {
    flat: t("eq.presetFlat"), bass: t("eq.presetBass"), vocals: t("eq.presetVocals"),
    rock: t("eq.presetRock"), electronic: t("eq.presetElectronic"), acoustic: t("eq.presetAcoustic"),
    custom: t("eq.presetCustom"),
  };
  return map[preset] ?? preset;
}

function setEqPreset(preset: string): void {
  const gains = EQ_PRESETS[preset];
  if (!gains) return;
  eq.preset = preset;
  eq.gains = [...gains];
  applyEqGains();
  persistEqState();
  updateEqDialog();
}

function updateEqDialog(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#eq-dialog");
  if (!dialog || !dialog.open) return;
  const toggle = dialog.querySelector<HTMLButtonElement>("#eq-toggle");
  if (toggle) {
    toggle.textContent = eq.enabled ? t("eq.toggleOff") : t("eq.toggleOn");
    toggle.classList.toggle("is-on", eq.enabled);
    toggle.setAttribute("aria-pressed", String(eq.enabled));
  }
  const preset = dialog.querySelector<HTMLSelectElement>("#eq-preset");
  if (preset) preset.value = eq.preset;
  dialog.querySelectorAll<HTMLInputElement>("[data-eq-band]").forEach((slider) => {
    const band = Number(slider.dataset.eqBand);
    slider.value = String(eq.gains[band] ?? 0);
    const value = dialog.querySelector(`#eq-band-value-${band}`);
    if (value) {
      const gain = eq.gains[band] ?? 0;
      value.textContent = `${gain > 0 ? "+" : ""}${gain} dB`;
    }
  });
}

/* ── Popover ágil de playlists ────────────────────────────────────── */

let popoverTrackId: string | undefined;

function closePlaylistPopover(): void {
  document.querySelector(".playlist-popover")?.remove();
  popoverTrackId = undefined;
}

function addTrackToPlaylist(trackId: string, playlistId: string): void {
  const playlist = playlists.find((item) => item.id === playlistId);
  const track = tracksById.get(trackId);
  if (!playlist || !track) return;
  if (playlist.trackIds.includes(trackId)) {
    showToast(t("track.addedTo", { name: playlist.name }), "info");
    return;
  }
  playlist.trackIds.push(trackId);
  registerTrack(track);
  persistPlaylists();
  renderAll();
  showToast(t("track.addedTo", { name: playlist.name }), "success");
}

function openPlaylistPopover(trackId: string, anchor: HTMLElement): void {
  closePlaylistPopover();
  const popover = document.createElement("div");
  popover.className = "playlist-popover";
  popover.setAttribute("role", "menu");
  popover.innerHTML = `<div class="playlist-popover-heading">${t("track.addPlaylistPick")}</div>`
    + playlists.map((playlist) => `<button type="button" role="menuitem" data-pop-playlist="${playlist.id}"><span>${escapeHtml(playlist.name)}</span>${playlist.trackIds.includes(trackId) ? `<span class="gv-lang-check">✓</span>` : ""}</button>`).join("")
    + `<button type="button" role="menuitem" class="playlist-popover-new" data-pop-new>${icon(CirclePlus)} ${t("home.newPlaylist")}</button>`;
  document.body.appendChild(popover);
  popoverTrackId = trackId;
  const rect = anchor.getBoundingClientRect();
  const top = rect.bottom + 6 + popover.offsetHeight > window.innerHeight - 8
    ? Math.max(8, rect.top - popover.offsetHeight - 6)
    : rect.bottom + 6;
  popover.style.top = `${top}px`;
  popover.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - popover.offsetWidth - 8))}px`;
  popover.querySelector<HTMLButtonElement>("button")?.focus();
}

function isPlayable(track: MusicTrack): boolean {
  if (track.source === "Epidemic Sound") return true;
  if (isSynthUrl(track.url)) return true;
  return track.url.startsWith("http") || track.url.startsWith("blob:");
}

function loadAllPersistedState(): void {
  const savedTheme = localStorage.getItem("gv-cc-theme") === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = savedTheme;
  document.documentElement.lang = locale;

  try {
    const index = JSON.parse(localStorage.getItem("gv-music-track-index") ?? "[]") as MusicTrack[];
    for (const track of index) {
      if (track?.id && typeof track.url === "string") {
        trackIndex.set(track.id, track);
        tracksById.set(track.id, track);
      }
    }
  } catch { /* índice corrupto: empezar limpio */ }

  try {
    const saved = JSON.parse(localStorage.getItem("gv-music-playlists") ?? "[]") as Playlist[];
    playlists = saved.filter((playlist) => playlist && typeof playlist.id === "string").map((playlist) => ({
      id: playlist.id,
      name: playlist.name,
      description: playlist.description ?? "",
      trackIds: Array.isArray(playlist.trackIds) ? playlist.trackIds.filter((id) => typeof id === "string") : [],
    }));
  } catch {
    playlists = [];
  }

  try {
    recentIds = (JSON.parse(localStorage.getItem("gv-music-recent") ?? "[]") as unknown[])
      .filter((id): id is string => typeof id === "string")
      .slice(0, 8);
  } catch {
    recentIds = [];
  }

  try {
    providerConnections = JSON.parse(localStorage.getItem("gv-music-provider-connections") ?? "[]") as ProviderConnection[];
  } catch {
    providerConnections = [];
  }

  try {
    const saved = JSON.parse(localStorage.getItem("gv-music-playback") ?? "{}") as Partial<{
      queue: unknown;
      currentTrackId: unknown;
      volume: unknown;
      repeatMode: unknown;
      shuffle: unknown;
    }>;
    queue = (Array.isArray(saved.queue) ? saved.queue : [])
      .filter((id): id is string => typeof id === "string" && tracksById.has(id));
    const candidate = typeof saved.currentTrackId === "string" ? saved.currentTrackId : undefined;
    currentId = candidate && tracksById.has(candidate) ? candidate : undefined;
    const volume = typeof saved.volume === "number" && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 0.8;
    audio.volume = volume;
    const volumeInput = document.querySelector<HTMLInputElement>("#volume");
    if (volumeInput) volumeInput.value = String(volume);
    repeatMode = saved.repeatMode === "all" || saved.repeatMode === "one" ? saved.repeatMode : "off";
    shuffle = saved.shuffle === true;
  } catch {
    queue = [];
  }
}

function persistPlaylists(): void {
  localStorage.setItem("gv-music-playlists", JSON.stringify(playlists));
  persistNativeState();
}

// Smart playlists (P2-#22): reglas declarativas recomputadas sobre el índice
// vivo + recientes; se materializan como playlists normales (id smart:) con
// timestamps estables — la UI de playlists existente las consume sin casos
// especiales y no se pueden borrar (se regeneran).
function refreshSmartPlaylists(): void {
  const next: Playlist[] = reconcileSmartPlaylists(playlists, {
    tracks: [...tracksById.values()],
    recentIds,
  }).map((p) =>
    isSmartPlaylist(p)
      ? { id: p.id, name: p.name, description: "", trackIds: [...p.trackIds] }
      : (p as Playlist),
  );
  if (JSON.stringify(next) !== JSON.stringify(playlists)) {
    playlists = next;
    persistPlaylists();
  }
}

function persistPlaybackState(): void {
  localStorage.setItem("gv-music-playback", JSON.stringify({
    queue,
    currentTrackId: currentId,
    volume: audio.volume,
    repeatMode,
    shuffle,
  }));
  persistNativeState();
}

function persistRecent(): void {
  localStorage.setItem("gv-music-recent", JSON.stringify(recentIds));
  persistNativeState();
}

// Persiste los tracks referenciados (playlist/cola/recientes). Los archivos
// locales guardan url:"" (su blob URL muere con la sesión); reviven vía el
// handle en IndexedDB (File System Access) o pidiendo reimportar.
function persistTrackIndex(): void {
  const referenced = new Set<string>([
    ...playlists.flatMap((playlist) => playlist.trackIds),
    ...queue,
    ...recentIds,
    ...(currentId ? [currentId] : []),
  ]);
  const entries = [...trackIndex.entries()]
    .filter(([id]) => referenced.has(id))
    .map(([, track]) => track.url.startsWith("blob:") ? { ...track, url: "" } : track);
  localStorage.setItem("gv-music-track-index", JSON.stringify(entries));
  persistNativeState();
}

function persistNativeState(): void {
  if (!isTauri() || !nativeStateHydrated) return;
  const state: NativeLibraryState = {
    trackIndex: [...trackIndex.values()].map((track) => track.url.startsWith("blob:") ? { ...track, url: "" } : track),
    playlists,
    recentIds,
    queue,
    ...(currentId ? { currentTrackId: currentId } : {}),
    playback: { volume: audio.volume, repeatMode, shuffle },
    providerConnections,
  };
  void saveNativeLibraryState(state);
}

async function hydrateNativeState(): Promise<void> {
  const state = await loadNativeLibraryState();
  if (!state) {
    nativeStateHydrated = true;
    return;
  }
  trackIndex.clear();
  tracksById.clear();
  for (const candidate of state.trackIndex) {
    const track = candidate as MusicTrack;
    if (track?.id && typeof track.url === "string") {
      trackIndex.set(track.id, track);
      tracksById.set(track.id, track);
    }
  }
  playlists = state.playlists.filter((item): item is Playlist => Boolean(item && typeof item === "object" && typeof (item as Playlist).id === "string"));
  recentIds = state.recentIds.filter((id): id is string => typeof id === "string").slice(0, 8);
  queue = state.queue.filter((id) => trackIndex.has(id));
  currentId = state.currentTrackId && trackIndex.has(state.currentTrackId) ? state.currentTrackId : undefined;
  providerConnections = state.providerConnections as ProviderConnection[];
  if (state.playback?.volume !== undefined) audio.volume = state.playback.volume;
  repeatMode = state.playback?.repeatMode === "all" || state.playback?.repeatMode === "one" ? state.playback.repeatMode : "off";
  shuffle = state.playback?.shuffle === true;
  nativeStateHydrated = true;
  refreshSmartPlaylists();
  renderAll();
  void hydrateLocalFiles();
}

function registerTrack(track: MusicTrack): void {
  tracksById.set(track.id, track);
  trackIndex.set(track.id, track);
  persistTrackIndex();
}

function persistProviderConnections(): void {
  localStorage.setItem("gv-music-provider-connections", JSON.stringify(providerConnections));
  persistNativeState();
}

/* ════════════════════════════════════════════════════════════════════
   Utilidades
   ════════════════════════════════════════════════════════════════════ */

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/gu, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}

function sourceKey(track: MusicTrack): string {
  const source = track.source.toLowerCase();
  if (source.includes("radio")) return "source.radio";
  if (source.includes("openverse")) return "source.openverse";
  if (source.includes("commons")) return "source.commons";
  if (source.includes("archive")) return "source.archive";
  if (source.includes("jamendo")) return "source.jamendo";
  if (source.includes("epidemic")) return "source.epidemic";
  if (source.includes("youtube")) return "source.youtube";
  return "source.local";
}

/* ── Portadas: artwork real del proveedor; arte generativo solo como CSS ──
   Las imágenes no-http (data:/blob:) en CSS disparan un fetch fallido en el
   resource loader (ERR_INVALID_URL/ERR_FILE_NOT_FOUND) aunque rendericen:
   la UI usa gradientes mood + icono (cero fetch de imágenes), el artwork
   real llega por https del proveedor, y Media Session recibe una miniatura
   data: pequeña (verificado: ese pipeline sí la acepta). */

const generatedThumbCache = new Map<string, string>();
const GENERATED_ARTWORK_PALETTES: Record<string, readonly [string, string]> = {
  calm: ["#155e75", "#4c1d95"],
  focus: ["#5b21b6", "#164e63"],
  atmospheric: ["#6d28d9", "#0e7490"],
  cinematic: ["#92400e", "#4c1d95"],
};

function generatedArtworkThumb(mood: string): string {
  const key = mood.toLowerCase();
  const cached = generatedThumbCache.get(key);
  if (cached !== undefined) return cached;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const context = canvas.getContext("2d");
    if (!context) return "";
    const [from, to] = GENERATED_ARTWORK_PALETTES[key] ?? ["#6d28d9", "#0e7490"];
    const gradient = context.createLinearGradient(0, 0, 96, 96);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 96, 96);
    context.fillStyle = "rgba(255, 255, 255, 0.92)";
    context.font = "40px system-ui, serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("♪", 48, 52);
    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrl) generatedThumbCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    return "";
  }
}

// Solo artwork real (https) para la UI; el arte generativo es CSS puro.
function trackArtwork(track: MusicTrack): string {
  return /^https?:/u.test(track.artwork ?? "") ? track.artwork! : "";
}

// La notificación del OS no puede hacer fetch de blob:; para artwork
// generado usa la miniatura data: pequeña.
function mediaSessionArtwork(track: MusicTrack): string {
  const direct = trackArtwork(track);
  if (direct) return direct;
  return generatedArtworkThumb(track.mood);
}

function showToast(message: string, tone: "success" | "error" | "info" = "info"): void {
  const toast = document.querySelector<HTMLElement>("#app-toast");
  if (!toast) return;
  window.clearTimeout(toastTimer);
  toast.setAttribute("role", tone === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", tone === "error" ? "assertive" : "polite");
  toast.textContent = message;
  toast.dataset.tone = tone;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 5200);
}

interface ActionRequest {
  title: string;
  description: string;
  label: string;
  value?: string | undefined;
  type?: "text" | "password";
  confirmLabel?: string;
  allowEmpty?: boolean;
  deleteLabel?: string | undefined;
  options?: Array<{ value: string; label: string }>;
  /** Diálogo solo-confirmación (sin campos). */
  confirmOnly?: boolean;
  /** En modo confirmOnly, usa el botón danger como acción principal. */
  dangerConfirm?: boolean;
}

type ActionResult = { action: "confirm"; value: string } | { action: "delete" } | null;

function requestAction(request: ActionRequest): Promise<ActionResult> {
  const dialog = document.querySelector<HTMLDialogElement>("#action-dialog")!;
  const title = document.querySelector<HTMLElement>("#action-dialog-title")!;
  const description = document.querySelector<HTMLElement>("#action-dialog-description")!;
  const inputField = document.querySelector<HTMLElement>("#action-input-field")!;
  const selectField = document.querySelector<HTMLElement>("#action-select-field")!;
  const inputLabel = document.querySelector<HTMLElement>("#action-input-label")!;
  const selectLabel = document.querySelector<HTMLElement>("#action-select-label")!;
  const input = document.querySelector<HTMLInputElement>("#action-input")!;
  const select = document.querySelector<HTMLSelectElement>("#action-select")!;
  const confirm = document.querySelector<HTMLButtonElement>("#action-confirm")!;
  const deleteButton = document.querySelector<HTMLButtonElement>("#action-delete")!;
  const visibility = document.querySelector<HTMLButtonElement>("#action-visibility")!;
  const usesSelect = Boolean(request.options?.length);
  const confirmOnly = Boolean(request.confirmOnly);

  title.textContent = request.title;
  description.textContent = request.description;
  inputField.hidden = usesSelect || confirmOnly;
  selectField.hidden = !usesSelect || confirmOnly;
  inputLabel.textContent = request.label;
  selectLabel.textContent = request.label;
  input.type = request.type ?? "text";
  input.value = request.value ?? "";
  // El control inactivo se deshabilita: un required en un input oculto
  // bloquea el submit del form ("not focusable") cuando el diálogo usa select.
  input.disabled = usesSelect || confirmOnly;
  input.required = !usesSelect && !confirmOnly && !request.allowEmpty;
  select.disabled = !usesSelect || confirmOnly;
  select.required = usesSelect && !confirmOnly && !request.allowEmpty;
  select.replaceChildren(...(request.options ?? []).map((option) => new Option(option.label, option.value)));
  confirm.textContent = request.confirmLabel ?? t("dlg.save");
  confirm.hidden = false;
  deleteButton.value = "delete";
  deleteButton.hidden = !request.deleteLabel;
  if (request.deleteLabel) deleteButton.lastChild!.textContent = ` ${request.deleteLabel}`;
  if (confirmOnly && request.dangerConfirm) {
    deleteButton.hidden = false;
    deleteButton.value = "confirm";
    deleteButton.lastChild!.textContent = ` ${request.confirmLabel ?? t("dlg.save")}`;
    confirm.hidden = true;
  }
  visibility.hidden = request.type !== "password";
  visibility.innerHTML = icon(Eye);
  visibility.onclick = () => {
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    visibility.innerHTML = icon(reveal ? EyeOff : Eye);
  };
  dialog.returnValue = "";
  dialog.showModal();
  window.setTimeout(() => (usesSelect ? select : input).focus(), 0);

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "delete") {
        resolve({ action: "delete" });
        return;
      }
      if (dialog.returnValue !== "confirm") {
        resolve(null);
        return;
      }
      resolve({ action: "confirm", value: (usesSelect ? select.value : input.value).trim() });
    }, { once: true });
  });
}

/* ════════════════════════════════════════════════════════════════════
   Shell (se re-renderiza al cambiar idioma; el audio sobrevive)
   ════════════════════════════════════════════════════════════════════ */

function themeIcon(): string {
  return document.documentElement.dataset.theme === "light" ? icon(Moon) : icon(Sun);
}

function buildShellHtml(): string {
  return `
  <div class="gv-app-shell app-shell">
    <div class="gv-grid-bg" aria-hidden="true"></div>
    <div class="gv-glow-a" aria-hidden="true"></div>
    <div class="gv-glow-b" aria-hidden="true"></div>
    <header class="gv-topbar">
      <div class="gv-topbar-inner">
        <div class="gv-brand">
          <img
            src="/logo.svg"
            alt=""
            class="gv-brand-logo"
            width="32"
            height="32"
          />
          <span class="gv-brand-wordmark">Gentle<span>Vanguard</span></span>
          <span class="gv-shell-context"><small>GV Music</small></span>
        </div>
        <button class="gv-shell-menu" data-action="toggle-shell-nav" aria-label="${t("nav.menu")}" aria-expanded="false"><span></span></button>
        <nav class="gv-view-tabs gv-collapsible" aria-label="${t("nav.aria")}">
          <button class="nav-item" data-view="home">${icon(Home)} ${t("nav.home")}</button>
          <button class="nav-item" data-view="library">${icon(LibraryBig)} ${t("nav.library")}</button>
          <button class="nav-item" data-view="search">${icon(Search)} ${t("nav.discover")}</button>
          <button class="nav-item" data-view="settings">${icon(Settings)} ${t("nav.settings")}</button>
        </nav>
        <div class="gv-system-state ready"><span></span>${t("shell.local")}</div>
        <div class="gv-shell-controls">
          <div class="gv-lang-dropdown">
            <button class="gv-icon-btn gv-lang-dropdown-toggle" data-action="language" aria-label="${t("aria.lang")}" aria-haspopup="true" aria-expanded="false" title="${t("aria.lang")}">${icon(Languages)}</button>
            <div class="gv-lang-dropdown-menu" hidden>
              ${LOCALES.map((item) => `<button type="button" data-locale="${item.id}"><span>${item.flag}</span><span>${item.label}</span><span class="gv-lang-check">${item.id === locale ? "✓" : ""}</span></button>`).join("")}
            </div>
          </div>
          <button class="gv-icon-btn gv-theme-toggle" data-action="toggle-theme" aria-label="${document.documentElement.dataset.theme === "light" ? t("theme.toDark") : t("theme.toLight")}" title="${document.documentElement.dataset.theme === "light" ? t("theme.toDark") : t("theme.toLight")}">${themeIcon()}</button>
        </div>
      </div>
    </header>

    <div class="workspace-shell">
    <aside class="sidebar" aria-label="${t("side.playlists")}">
      <div class="sidebar-heading sidebar-heading-primary"><span>${t("side.playlists")}</span><span class="sidebar-heading-actions"><button class="add-playlist" data-action="import-playlists" aria-label="${t("pl.importAria")}" title="${t("pl.import")} (JSON)">${icon(Upload)}</button><button class="add-playlist" data-action="new-playlist" aria-label="${t("side.newPlaylist")}" title="${t("side.newPlaylist")}">${icon(CirclePlus)}</button></span></div>
      <div class="sidebar-section">
        <div id="playlist-nav"></div>
      </div>
      <div class="sidebar-bottom">
        <div class="local-status"><span class="status-dot"></span><span><strong>${t("side.localMode")}</strong><small>${t("side.localModeHint")}</small></span></div>
        <button class="text-button" data-action="policy">${t("side.policy")} ${icon(ExternalLink)}</button>
      </div>
    </aside>

    <main class="main-content">
      <div class="content-scroll">
        <section id="home-view" class="view">
          <input id="playlist-import-file" type="file" accept=".json,application/json" hidden />
          <div class="welcome-row">
            <div><p class="eyebrow">${t("home.eyebrow")}</p><h1>${t("home.greeting")}</h1><p class="subheading">${t("home.subheading")}</p></div>
            <button class="primary-button" data-view-target="search">${t("home.explore")}</button>
          </div>
          <section class="hero-card">
            <div class="hero-art"><span class="art-orbit orbit-one"></span><span class="art-orbit orbit-two"></span><span class="art-note">${icon(Music2)}</span></div>
            <div class="hero-copy"><p class="eyebrow cyan">${t("home.heroEyebrow")}</p><h2>${t("home.heroTitle")}</h2><p>${t("home.heroCopy")}</p><button class="primary-button library-link" data-view-target="library">${icon(CirclePlus)} ${t("home.addMusic")}</button></div>
            <div class="hero-meta"><span id="home-library-count">0 ${t("home.tracks")}</span><span>·</span><span>${t("home.noDemos")}</span></div>
          </section>
          <section class="synth-card">
            <div class="synth-copy">
              <p class="eyebrow">${t("synth.eyebrow")}</p>
              <h2>${t("synth.title")}</h2>
              <p>${t("synth.desc")}</p>
            </div>
            <div class="synth-moods">
              <button class="synth-mood" data-synth-mood="focus" title="${t("synth.focusHint")}"><span class="synth-mood-icon">🎧</span>${t("synth.mood.focus")}</button>
              <button class="synth-mood" data-synth-mood="energia" title="${t("synth.energiaHint")}"><span class="synth-mood-icon">⚡</span>${t("synth.mood.energia")}</button>
              <button class="synth-mood" data-synth-mood="calma" title="${t("synth.calmaHint")}"><span class="synth-mood-icon">🌙</span>${t("synth.mood.calma")}</button>
              <button class="synth-mood" data-synth-mood="sueno" title="${t("synth.suenoHint")}"><span class="synth-mood-icon">🌌</span>${t("synth.mood.sueno")}</button>
              <button class="synth-mood" data-synth-mood="meditacion" title="${t("synth.meditacionHint")}"><span class="synth-mood-icon">🧘</span>${t("synth.mood.meditacion")}</button>
              <button class="synth-mood" data-synth-mood="noche" title="${t("synth.nocheHint")}"><span class="synth-mood-icon">🌧️</span>${t("synth.mood.noche")}</button>
              <button class="synth-mood" data-synth-mood="inspiracion" title="${t("synth.inspiracionHint")}"><span class="synth-mood-icon">✨</span>${t("synth.mood.inspiracion")}</button>
              <button class="synth-mood" data-synth-mood="nostalgia" title="${t("synth.nostalgiaHint")}"><span class="synth-mood-icon">📻</span>${t("synth.mood.nostalgia")}</button>
              <button class="synth-mood" data-synth-mood="ritmo" title="${t("synth.ritmoHint")}"><span class="synth-mood-icon">🥁</span>${t("synth.mood.ritmo")}</button>
              <button class="synth-mood" data-synth-mood="euforia" title="${t("synth.euforiaHint")}"><span class="synth-mood-icon">🎆</span>${t("synth.mood.euforia")}</button>
            </div>
            <div class="synth-composer">
              <span class="synth-instruments-label">${t("composer.label")}</span>
              <button class="synth-mood" data-composer-play="fiesta" title="${t("composer.mood.fiesta")}"><span class="synth-mood-icon">🎉</span>${t("composer.mood.fiesta")}</button>
              <button class="synth-mood" data-composer-play="focus" title="${t("composer.hint")}"><span class="synth-mood-icon">🎼</span>${t("composer.mood.focus")}</button>
              <button class="synth-mood" data-composer-play="energia"><span class="synth-mood-icon">⚡</span>${t("composer.mood.energia")}</button>
              <button class="synth-mood" data-composer-play="calma"><span class="synth-mood-icon">🌙</span>${t("composer.mood.calma")}</button>
              <button class="synth-mood" data-composer-play="melancolia"><span class="synth-mood-icon">🌫️</span>${t("composer.mood.melancolia")}</button>
              <button class="synth-mood" data-composer-play="viaje"><span class="synth-mood-icon">🛤️</span>${t("composer.mood.viaje")}</button>
              <button class="synth-instr" data-composer-next title="${t("composer.nextHint")}"><span class="synth-instr-icon">🎲</span>${t("composer.next")}</button>
              <button class="synth-instr" data-composer-save title="${t("composer.saveHint")}"><span class="synth-instr-icon">💾</span>${t("composer.save")}</button>
              <button class="synth-instr" data-composer-record title="${t("composer.recordHint")}"><span class="synth-instr-icon">⏺</span>${t("composer.record")}</button>
              <button class="synth-instr" data-composer-midi title="${t("composer.midiHint")}"><span class="synth-instr-icon">🎹</span>${t("composer.midi")}</button>
              <button class="synth-instr" data-composer-share title="${t("composer.shareHint")}"><span class="synth-instr-icon">📤</span>${t("composer.share")}</button>
              <button class="synth-instr" data-composer-adaptive title="${t("composer.adaptiveHint")}"><span class="synth-instr-icon">☀️</span>${t("composer.adaptive")}</button>
              <canvas id="composer-spectrum" width="140" height="34" aria-hidden="true"></canvas>
              <span class="synth-mix-note" id="composer-info"></span>
              <form class="synth-composer-mood-form" data-composer-mood-form>
                <input id="composer-mood-input" type="text" placeholder="${t("composer.freePlaceholder")}" aria-label="${t("composer.freeLabel")}">
                <button class="synth-mood" type="submit" title="${t("composer.freeHint")}"><span class="synth-mood-icon">✨</span>${t("composer.free")}</button>
              </form>
              <div class="composer-presets" id="composer-presets"></div>
            </div>
            <div class="synth-instruments">
              <span class="synth-instruments-label">${t("synth.instrumentLabel")}</span>
              <button class="synth-instr${synthInstrument ? "" : " is-active"}" data-synth-instrument="" title="${t("synth.instr.padsHint")}"><span class="synth-instr-icon">🎛️</span>${t("synth.instr.pads")}</button>
              ${INSTRUMENTS.map((inst) => `<button class="synth-instr${synthInstrument === inst.id ? " is-active" : ""}" data-synth-instrument="${inst.id}" title="${t(inst.hintKey)}"><span class="synth-instr-icon">${inst.icon}</span>${t(inst.nameKey)}</button>`).join("")}
            </div>
            <div class="synth-mix" id="synth-mix">
              <span class="synth-mix-label">${t("synth.mix.label")}</span>
              <input class="synth-mix-slider" id="synth-mix-level" type="range" min="0" max="150" step="5"
                value="${Math.round(synthMixLevel * 100)}" aria-label="${t("synth.mix.label")}" title="${t("synth.mix.hint")}">
              <span class="synth-mix-value" id="synth-mix-value">${Math.round(synthMixLevel * 100)}%</span>
              <span class="synth-mix-note" id="synth-mix-note">${synthMixNote()}</span>
            </div>
          </section>
          <div class="section-heading"><div><p class="eyebrow">${t("home.recentEyebrow")}</p><h2>${t("home.recentTitle")}</h2></div><button class="link-button" data-view-target="library">${t("home.viewLibrary")} ${icon(ArrowRight)}</button></div>
          <div class="track-list" id="home-tracks"></div>
          <div class="section-heading playlists-heading"><div><p class="eyebrow">${t("home.playlistsEyebrow")}</p><h2>${t("home.playlistsTitle")}</h2></div><button class="link-button" data-action="new-playlist">${t("home.newPlaylist")}</button></div>
          <div class="playlist-grid" id="playlist-cards"></div>
        </section>

        <section id="library-view" class="view" hidden>
          <div class="page-heading"><div><p class="eyebrow">${t("lib.eyebrow")}</p><h1>${t("lib.title")}</h1><p class="subheading">${t("lib.subheading")}</p></div><button class="primary-button" data-action="add-source">${t("lib.add")}</button><input id="local-files" type="file" accept="audio/*,.mp3,.ogg,.oga,.wav,.flac,.m4a,.aac,.opus" multiple hidden /></div>
          <div class="library-toolbar"><label class="library-search">${icon(Search)}<input id="library-search" type="search" aria-label="${t("lib.searchPlaceholder")}" placeholder="${t("lib.searchPlaceholder")}" /></label><div class="filter-row"><button class="filter is-active" data-filter="all">${t("lib.filterAll")}</button><button class="filter" data-filter="Focus">Focus</button><button class="filter" data-filter="Calm">Calm</button><button class="filter" data-filter="Cinematic">Cinematic</button></div></div>
          <div class="library-list" id="library-list"></div>
        </section>

        <section id="search-view" class="view" hidden>
          <div class="page-heading"><div><p class="eyebrow">${t("disc.eyebrow")}</p><h1>${t("disc.title")}</h1><p class="subheading">${t("disc.subheading")}</p></div></div>
          <div class="discover-search"><select id="catalog-source" aria-label="${t("disc.title")}"><option value="all">${t("disc.sourceAll")}</option><option value="commons">Wikimedia Commons</option><option value="openverse">Openverse (CC)</option><option value="archive">Internet Archive</option><option value="radio">Radio en vivo · Live radio</option><option value="jamendo">Jamendo</option><option value="epidemic">Epidemic Sound</option><option value="youtube">YouTube</option><option value="spotify-podcasts">Podcasts · Spotify</option></select><input id="catalog-search" type="search" placeholder="${t("disc.searchPlaceholder")}" /><button class="primary-button" data-action="catalog-search">${t("disc.searchButton")}</button></div>
          <p class="notice" id="catalog-status">${t("disc.defaultNotice")}</p>
          <div class="library-list" id="catalog-list"></div>
          <div id="youtube-player-panel" class="youtube-player-panel" hidden><div class="section-heading"><div><p class="eyebrow">${t("disc.playerTitle")}</p><h2 id="youtube-player-title">YouTube</h2></div><button class="link-button" data-action="close-youtube">${t("disc.playerClose")}</button></div><div id="youtube-player"></div><p class="notice">${t("disc.playerNote")}</p></div>
        </section>

        <section id="playlist-view" class="view" hidden></section>

        <section id="settings-view" class="view" hidden>
          <div class="page-heading"><div><p class="eyebrow">${t("set.eyebrow")}</p><h1>${t("set.title")}</h1><p class="subheading">${t("set.subheading")}</p></div></div>
          <div class="settings-banner"><strong>${t("set.bannerTitle")}</strong><span>${t("set.bannerBody")}</span></div>
          <div class="provider-grid" id="provider-list"></div>
          <div class="settings-note"><strong>${t("set.noteTitle")}</strong><p>${t("set.noteBody")}</p></div>
        </section>
        <footer class="gv-footer"><span class="gv-brand-wordmark">Gentle<span>Vanguard</span></span> · ${t("footer.tag")} — v${appVersion} · ${new Date().getFullYear()} <span>·</span> ${t("footer.local")}</footer>
      </div>
    </main>

    <aside class="queue-panel" aria-label="${t("play.upcoming")}">
      <div class="queue-header"><div><p class="eyebrow">${t("play.queue")}</p><h2 id="now-playing-title">${t("play.pick")}</h2></div><button class="icon-button" data-action="collapse-player" aria-label="${t("play.collapse")}" title="${t("play.collapse")}">${icon(ChevronsUp)}</button></div>
      <div class="now-playing-art" id="now-playing-art"><span>${icon(Music2)}</span></div>
      <div class="now-playing-meta"><strong id="now-playing-artist">${t("play.emptyArtist")}</strong><span id="now-playing-license">${t("play.emptyLicense")}</span></div>
      <div class="queue-controls"><button class="round-control" data-action="previous" aria-label="${t("play.previous")}" title="${t("play.previous")}">${icon(SkipBack)}</button><button class="round-control play-button" data-action="toggle-play" aria-label="${t("play.toggle")}" title="${t("play.toggle")}">${icon(Play)}</button><button class="round-control" data-action="next" aria-label="${t("play.next")}" title="${t("play.next")}">${icon(SkipForward)}</button></div>
      <div class="mode-row"><button class="round-control mode-toggle" data-action="toggle-shuffle" aria-label="${t("play.shuffle")}" title="${t("play.shuffleOff")}" aria-pressed="false">${icon(Shuffle)}</button><button class="round-control mode-toggle" data-action="toggle-repeat" aria-label="${t("play.repeat")}" title="${t("play.repeatOff")}" aria-pressed="false">${icon(Repeat)}</button><button class="round-control mode-toggle" data-action="open-eq" aria-label="${t("eq.open")}" title="${t("eq.open")}" aria-pressed="false">${icon(SlidersHorizontal)}</button></div>
      <div class="progress-wrap"><span id="current-time">0:00</span><input id="progress" type="range" min="0" max="100" value="0" aria-label="${t("play.progress")}" /><span id="total-time">–:––</span></div>
      <div class="queue-heading"><strong>${t("play.upcoming")}</strong><button class="link-button" data-action="clear-queue">${t("play.clear")}</button></div>
      <div class="queue-list" id="queue-list"></div>
      <div class="volume-row"><span>${icon(Volume1)}</span><input id="volume" type="range" min="0" max="1" step="0.01" value="${audio.volume}" aria-label="${t("play.volume")}" /><span>${icon(Volume2)}</span></div>
    </aside>
    </div>

    <div class="mini-player" aria-label="${t("footer.tag")}">
      <button class="mini-expand" data-action="expand-player" aria-label="${t("play.expand")}" title="${t("play.expand")}">${icon(ChevronsUp)}</button>
      <div class="mini-art" id="mini-art"><span>${icon(Music2)}</span></div>
      <div class="mini-meta"><strong id="mini-title">${t("play.pick")}</strong><span id="mini-artist">${t("play.emptyArtist")}</span></div>
      <div class="mini-controls">
        <button class="round-control" data-action="previous" aria-label="${t("play.previous")}" title="${t("play.previous")}">${icon(SkipBack)}</button>
        <button class="round-control play-button" data-action="toggle-play" aria-label="${t("play.toggle")}" title="${t("play.toggle")}">${icon(Play)}</button>
        <button class="round-control" data-action="next" aria-label="${t("play.next")}" title="${t("play.next")}">${icon(SkipForward)}</button>
        <button class="round-control mode-toggle" data-action="toggle-shuffle" aria-label="${t("play.shuffle")}" title="${t("play.shuffleOff")}" aria-pressed="false">${icon(Shuffle)}</button>
        <button class="round-control mode-toggle" data-action="toggle-repeat" aria-label="${t("play.repeat")}" title="${t("play.repeatOff")}" aria-pressed="false">${icon(Repeat)}</button>
        <button class="round-control mode-toggle" data-action="open-eq" aria-label="${t("eq.open")}" title="${t("eq.open")}" aria-pressed="false">${icon(SlidersHorizontal)}</button>
      </div>
      <div class="mini-progress"><span id="mini-current-time">0:00</span><input id="mini-progress" type="range" min="0" max="100" value="0" aria-label="${t("play.progress")}" /><span id="mini-total-time">0:00</span></div>
    </div>

    <dialog id="eq-dialog" class="action-dialog eq-dialog" aria-labelledby="eq-dialog-title">
      <div class="eq-dialog-body">
        <div class="dialog-heading">
          <div><p class="eyebrow cyan">${t("shell.app").toUpperCase()}</p><h2 id="eq-dialog-title">${t("eq.title")}</h2></div>
          <button class="icon-button" data-action="close-eq" aria-label="${t("dlg.close")}">${icon(X)}</button>
        </div>
        <div class="eq-toolbar">
          <button class="outline-button" id="eq-toggle" data-action="eq-toggle" aria-pressed="false">${t("eq.toggleOn")}</button>
          <label class="eq-preset-field"><span>${t("eq.preset")}</span><select id="eq-preset">
            <option value="flat">${t("eq.presetFlat")}</option>
            <option value="bass">${t("eq.presetBass")}</option>
            <option value="vocals">${t("eq.presetVocals")}</option>
            <option value="rock">${t("eq.presetRock")}</option>
            <option value="electronic">${t("eq.presetElectronic")}</option>
            <option value="acoustic">${t("eq.presetAcoustic")}</option>
            <option value="custom">${t("eq.presetCustom")}</option>
          </select></label>
          <span class="dialog-actions-spacer"></span>
          <button class="outline-button" data-action="eq-reset">${t("eq.reset")}</button>
        </div>
        <div class="eq-bands">
          ${EQ_FREQS.map((frequency, band) => `<label class="eq-band"><span class="eq-band-freq">${frequency >= 1000 ? `${frequency / 1000}k` : frequency} Hz</span><input type="range" min="-12" max="12" step="1" value="0" data-eq-band="${band}" aria-label="${frequency} Hz" /><span class="eq-band-value" id="eq-band-value-${band}">0 dB</span></label>`).join("")}
        </div>
        <p class="notice">${t("eq.note")}</p>
      </div>
    </dialog>

    <dialog id="action-dialog" class="action-dialog" aria-labelledby="action-dialog-title">
      <form id="action-form" method="dialog">
        <div class="dialog-heading">
          <div><p class="eyebrow">—</p><h2 id="action-dialog-title"></h2></div>
          <button class="icon-button" type="submit" value="cancel" formnovalidate aria-label="${t("dlg.close")}">${icon(X)}</button>
        </div>
        <p id="action-dialog-description" class="dialog-description"></p>
        <label class="dialog-field" id="action-input-field"><span id="action-input-label"></span><span class="secret-input-wrap"><input id="action-input" autocomplete="off" /><button class="gv-icon-btn secret-visibility" id="action-visibility" type="button" aria-label="👁" hidden>${icon(Eye)}</button></span></label>
        <label class="dialog-field" id="action-select-field" hidden><span id="action-select-label"></span><select id="action-select"></select></label>
        <div class="dialog-actions"><button class="danger-button" id="action-delete" type="submit" value="delete" formnovalidate hidden>${icon(Trash2)} <span></span></button><span class="dialog-actions-spacer"></span><button class="outline-button" type="submit" value="cancel" formnovalidate>${t("dlg.cancel")}</button><button class="primary-button" id="action-confirm" type="submit" value="confirm"></button></div>
      </form>
    </dialog>
    <div id="app-toast" class="app-toast" role="status" aria-live="polite" hidden></div>
  </div>
`;
}


function renderShell(): void {
  appRoot.innerHTML = buildShellHtml();
  document.body.classList.toggle("player-collapsed", playerCollapsed);
  renderAll();
  showView(currentView);
  updatePlaybackModeButtons();
}

/* ════════════════════════════════════════════════════════════════════
   Renderers de contenido
   ════════════════════════════════════════════════════════════════════ */

function eqBarsHtml(): string {
  return `<span class="eq-bars" aria-hidden="true"><span></span><span></span><span></span><span></span></span>`;
}

function renderTrackRow(track: MusicTrack, options?: { context?: "library" | "catalog" | "playlist" | "home"; extraClass?: string }): string {
  const context = options?.context ?? "library";
  const live = tracksById.get(track.id) ?? track;
  const playable = isPlayable(live);
  const hasHandle = fileHandles.has(track.id);
  const unavailable = !playable;
  const playing = currentId === track.id;
  const playCell = playing ? eqBarsHtml() : icon(Play);
  const mood = track.mood.toLowerCase();
  const unavailableNote = unavailable ? (hasHandle ? t("track.needsPermission") : t("track.localUnavailable")) : "";
  const detailFields = [
    `<div class="detail-field"><small>${t("track.album")}</small><span>${escapeHtml(track.album || "—")}</span></div>`,
    `<div class="detail-field detail-license"><small>${t("track.license")}</small><span>${escapeHtml(track.license || "—")}</span></div>`,
    `<div class="detail-field"><small>${t("track.source")}</small><span>${escapeHtml(track.source)}</span></div>`,
    `<div class="detail-field"><small>${t("track.mood")}</small><span>${track.mood === "Live" ? t("play.live") : escapeHtml(track.mood)}</span></div>`,
    ...(typeof track.durationSeconds === "number"
      ? [`<div class="detail-field"><small>${t("play.progress")}</small><span>${formatTime(track.durationSeconds)}</span></div>`]
      : []),
  ].join("");
  const reference = track.reference
    ? `<a class="link-button detail-reference" href="${track.reference}" target="_blank" rel="noreferrer">${t("track.reference")} ${icon(ExternalLink)}</a>`
    : "";
  const removeButton = context === "playlist"
    ? `<button class="more-button" data-remove-playlist-track="${track.id}" aria-label="${t("pl.removeTrack")}" title="${t("pl.removeTrack")}">${icon(Minus)}</button>`
    : "";
  const bgmButton = track.localPath
    ? `<button class="more-button" data-export-bgm="${escapeHtml(track.id)}" aria-label="Usar como BGM en Shorts" title="Usar como BGM en Shorts">${icon(Download)}</button>`
    : "";
  const artwork = trackArtwork(track);
  return `<article class="library-row track-context-${context} ${playing ? "is-playing" : ""} ${unavailable ? "is-unavailable" : ""} ${options?.extraClass ?? ""}" data-track-row="${track.id}">
    <button class="row-play mood-${mood} ${artwork ? "has-artwork" : ""}" data-play-track="${track.id}" aria-label="${t("track.play")} ${escapeHtml(track.title)}" ${unavailable && !hasHandle ? "disabled" : ""}>${artwork ? `<img class="row-art" src="${escapeHtml(artwork)}" alt="" loading="lazy" />` : ""}${playCell}</button>
    <button class="row-title" data-row-play="${track.id}" title="${escapeHtml(track.title)} — ${escapeHtml(track.artist)}" ${unavailable && !hasHandle ? "disabled" : ""}><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}${unavailableNote ? ` · <em class="unavailable-note">${unavailableNote}</em>` : ""}</span></button>
    <span class="row-source src-${sourceKey(track).split(".")[1]}">${t(sourceKey(track))}</span>
    <div class="row-actions">
      <button class="more-button" data-add-queue="${track.id}" aria-label="${t("track.addQueue")}" title="${t("track.addQueue")}" ${unavailable && !hasHandle ? "disabled" : ""}>${icon(Plus)}</button>
      <button class="more-button" data-add-playlist="${track.id}" aria-label="${t("track.addPlaylist")}" title="${t("track.addPlaylist")}">${icon(ListPlus)}</button>
      ${bgmButton}
      ${removeButton}
      <button class="more-button" data-toggle-detail="${track.id}" aria-label="${t("track.detail")}" title="${t("track.detail")}" aria-expanded="false">${icon(Info)}</button>
    </div>
    <div class="row-detail" hidden>${detailFields}${reference}</div>
  </article>`;
}

function renderYouTubeRow(track: MusicTrack): string {
  const artwork = trackArtwork(track);
  return `<article class="library-row track-context-catalog youtube-result" data-youtube-track="${track.id}">
    <button class="row-play mood-atmospheric ${artwork ? "has-artwork" : ""}" data-youtube-play="${track.id}" aria-label="${t("track.play")} ${escapeHtml(track.title)}">${artwork ? `<img class="row-art" src="${escapeHtml(artwork)}" alt="" loading="lazy" />` : ""}${icon(Play)}</button>
    <button class="row-title" data-youtube-play="${track.id}" title="${escapeHtml(track.title)} — ${escapeHtml(track.artist)}"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}</span></button>
    <span class="row-source src-youtube">${t("source.youtube")}</span>
    <div class="row-actions">
      <a class="more-button" href="${track.reference}" target="_blank" rel="noreferrer" aria-label="${t("track.reference")}" title="${t("track.reference")}">${icon(ExternalLink)}</a>
      <button class="more-button" data-toggle-detail="${track.id}" aria-label="${t("track.detail")}" title="${t("track.detail")}" aria-expanded="false">${icon(Info)}</button>
    </div>
    <div class="row-detail" hidden>
      <div class="detail-field"><small>${t("track.source")}</small><span>YouTube Data API v3</span></div>
      <div class="detail-field detail-license"><small>${t("track.license")}</small><span>${escapeHtml(track.license)}</span></div>
      <a class="link-button detail-reference" href="${track.reference}" target="_blank" rel="noreferrer">${t("track.reference")} ${icon(ExternalLink)}</a>
    </div>
  </article>`;
}

function localTracksList(): MusicTrack[] {
  return [...trackIndex.values()].filter((track) => track.source === "Este equipo" || track.source === "This computer" || track.source === "Este computador");
}

function renderLibrary(): void {
  const list = document.querySelector<HTMLElement>("#library-list");
  if (!list) return;
  const tracks = [...trackIndex.values()].filter((track) => !track.id.startsWith("commons-") && !track.id.startsWith("archive-") && !track.id.startsWith("jamendo-") && !track.id.startsWith("epidemic-"));
  // La biblioteca muestra archivos locales + nada más: los de catálogo viven en playlists/cola.
  const locals = localTracksList();
  list.innerHTML = locals.length
    ? locals.map((track) => renderTrackRow(track, { context: "library" })).join("")
    : `<div class="empty-library"><strong>${t("lib.empty")}</strong><p>${t("lib.emptyHint")}</p><button class="primary-button" data-action="add-source">${t("lib.add")}</button></div>`;
  const count = document.querySelector<HTMLElement>("#home-library-count");
  if (count) count.textContent = `${locals.length} ${locals.length === 1 ? t("home.track") : t("home.tracks")}`;
}

function renderHomeTracks(): void {
  const container = document.querySelector<HTMLElement>("#home-tracks");
  if (!container) return;
  const recent = recentIds.map((id) => tracksById.get(id)).filter((track): track is MusicTrack => Boolean(track)).slice(0, 6);
  if (recent.length) {
    container.innerHTML = recent.map((track) => renderTrackRow(track, { context: "home" })).join("");
    return;
  }
  const locals = localTracksList().slice(0, 6);
  container.innerHTML = locals.length
    ? locals.map((track) => renderTrackRow(track, { context: "home" })).join("")
    : `<div class="empty-library"><strong>${t("home.recentEmpty")}</strong><p>${t("home.recentEmptyHint")}</p></div>`;
}

function renderPlaylists(): void {
  const nav = document.querySelector<HTMLElement>("#playlist-nav");
  const cards = document.querySelector<HTMLElement>("#playlist-cards");
  if (nav) nav.innerHTML = playlists.length
    ? playlists.map((playlist) => `<div class="playlist-nav-item ${playlist.id === currentPlaylistId ? "is-active" : ""}"><button class="playlist-nav-name" data-open-playlist="${playlist.id}" title="${escapeHtml(playlist.name)}"><span class="playlist-dot"></span>${escapeHtml(playlist.name)}</button><button class="playlist-nav-play" data-play-playlist="${playlist.id}" aria-label="${t("track.play")} ${escapeHtml(playlist.name)}" ${playlist.trackIds.length ? "" : "disabled"}>${icon(Play)}</button><button class="playlist-nav-delete" data-delete-playlist="${playlist.id}" aria-label="${t("pl.delete")} ${escapeHtml(playlist.name)}" title="${t("pl.delete")}">${icon(Trash2)}</button></div>`).join("")
    : `<p class="sidebar-empty">${t("side.empty")}</p>`;
  if (cards) cards.innerHTML = playlists.length
    ? playlists.map((playlist) => `<article class="playlist-card"><button class="playlist-art" data-open-playlist="${playlist.id}" aria-label="${escapeHtml(playlist.name)}"><span>${icon(ListMusic)}</span></button><div class="playlist-card-copy"><strong data-open-playlist="${playlist.id}">${escapeHtml(playlist.name)}</strong><span>${escapeHtml(playlist.description)}</span><small>${playlist.trackIds.length} ${playlist.trackIds.length === 1 ? t("home.track") : t("home.tracks")}</small><button class="playlist-card-play" data-play-playlist="${playlist.id}" ${playlist.trackIds.length ? "" : "disabled"}>${icon(Play)} ${t("pl.playAll")}</button></div></article>`).join("")
    : `<div class="empty-library"><strong>${t("home.playlistEmpty")}</strong><p>${t("home.playlistEmptyHint")}</p><button class="link-button" data-action="new-playlist">${icon(CirclePlus)} ${t("home.newPlaylist")}</button></div>`;
}

function renderPlaylistView(): void {
  const view = document.querySelector<HTMLElement>("#playlist-view");
  if (!view) return;
  const playlist = playlists.find((item) => item.id === currentPlaylistId);
  if (!playlist) {
    view.innerHTML = `<div class="empty-library"><strong>${t("pl.title")}</strong></div>`;
    return;
  }
  const tracks = playlist.trackIds.map((id) => tracksById.get(id)).filter((track): track is MusicTrack => Boolean(track));
  const { entries } = playlistEvidence(playlist, tracksById);
  const missing = entries.filter((item) => item.availability === "missing");
  const reconnect = entries.filter((item) => item.availability === "reconnect");
  const pending = entries.filter((item) => item.rightsReview === "pending");
  view.innerHTML = `
    <div class="page-heading">
      <div><p class="eyebrow">${t("pl.title").toUpperCase()}</p><h1>${escapeHtml(playlist.name)}</h1><p class="subheading">${escapeHtml(playlist.description || `—`)}</p></div>
      <div class="page-actions">
        <button class="primary-button" data-play-playlist="${playlist.id}" ${playlist.trackIds.length ? "" : "disabled"}>${icon(Play)} ${t("pl.playAll")}</button>
        <button class="outline-button" data-view-target="library">${icon(Plus)} ${t("pl.addTracks")}</button>
        <button class="outline-button" data-export-playlist="${playlist.id}">${icon(Download)} ${t("pl.export")}</button>
        <button class="outline-button" data-action="rename-playlist">${t("pl.rename")}</button>
        <button class="danger-button" data-action="delete-playlist">${icon(Trash2)} ${t("pl.delete")}</button>
      </div>
    </div>
    <p class="notice">${t("pl.addTracksHint", { add: t("track.addPlaylist") })}</p>
    ${missing.length || reconnect.length || pending.length ? `<p role="status" class="notice" style="overflow-wrap:anywhere">${t("pl.evidence", {
      missing: String(missing.length), reconnect: String(reconnect.length), pending: String(pending.length)
    })} ${[...missing, ...reconnect].map((item) => escapeHtml(item.title || item.id)).join(" · ")}</p>` : ""}
    <div class="library-list">${tracks.length || missing.length
      ? tracks.map((track) => renderTrackRow(track, { context: "playlist" })).join("")
      : `<div class="empty-library"><strong>${t("pl.empty")}</strong><p>${t("pl.emptyHint", { add: t("track.addPlaylist") })}</p><button class="primary-button" data-view-target="library">${t("pl.goLibrary")}</button></div>`}
    </div>`;
}

function renderQueue(): void {
  const list = document.querySelector<HTMLElement>("#queue-list");
  if (!list) return;
  const upcoming = queue.filter((id) => id !== currentId);
  list.innerHTML = upcoming.length ? upcoming.map((id) => {
    const track = tracksById.get(id);
    return track ? `<div class="queue-item ${currentId === id ? "is-playing" : ""}" draggable="true" data-queue-id="${track.id}"><button class="queue-item-play" data-play-track="${track.id}"><strong>${escapeHtml(track.title)}</strong><small>${escapeHtml(track.artist)}</small></button><button class="queue-item-remove" data-remove-queue="${track.id}" aria-label="${t("play.removeQueue")}" title="${t("play.removeQueue")}">${icon(X)}</button></div>` : "";
  }).join("") : `<p class="empty-state">${currentId ? t("play.emptyQueueTail") : t("play.emptyQueue")}</p>`;
}

function updatePlayingRows(): void {
  document.querySelectorAll<HTMLElement>("[data-track-row]").forEach((row) => {
    const playing = row.dataset.trackRow === currentId;
    row.classList.toggle("is-playing", playing);
    row.classList.toggle("is-paused", playing && !isPlaying);
    if (playing) {
      const playCell = row.querySelector(".row-play");
      if (playCell && !playCell.querySelector(".eq-bars")) playCell.innerHTML = eqBarsHtml();
    } else {
      const playCell = row.querySelector(".row-play");
      if (playCell?.querySelector(".eq-bars")) playCell.innerHTML = icon(Play);
    }
  });
}

function updatePlayerUI(): void {
  const track = currentId ? tracksById.get(currentId) : undefined;
  const title = document.querySelector<HTMLElement>("#now-playing-title");
  const artist = document.querySelector<HTMLElement>("#now-playing-artist");
  const license = document.querySelector<HTMLElement>("#now-playing-license");
  const art = document.querySelector<HTMLElement>("#now-playing-art");
  const artwork = track ? trackArtwork(track) : "";
  const toggle = document.querySelector<HTMLButtonElement>(".queue-panel [data-action='toggle-play']");
  if (title) title.textContent = track?.title ?? t("play.pick");
  if (artist) artist.textContent = track?.artist ?? t("play.emptyArtist");
  if (license) license.textContent = track ? `${track.license} · ${track.source}` : t("play.emptyLicense");
  if (art) {
    art.className = `now-playing-art ${track ? `mood-${track.mood.toLowerCase()}` : ""} ${artwork ? "has-artwork" : ""}`;
    art.style.backgroundImage = artwork ? `url("${artwork}")` : "";
  }
  if (toggle) {
    toggle.innerHTML = icon(isPlaying ? Pause : Play);
    toggle.setAttribute("aria-label", isPlaying ? t("play.pause") : t("play.toggle"));
  }
  const miniTitle = document.querySelector<HTMLElement>("#mini-title");
  const miniArtist = document.querySelector<HTMLElement>("#mini-artist");
  const miniArt = document.querySelector<HTMLElement>("#mini-art");
  const miniToggle = document.querySelector<HTMLButtonElement>(".mini-player [data-action='toggle-play']");
  if (miniTitle) miniTitle.textContent = track?.title ?? t("play.pick");
  if (miniArtist) miniArtist.textContent = track?.artist ?? t("play.emptyArtist");
  if (miniArt) {
    miniArt.className = `mini-art ${track ? `mood-${track.mood.toLowerCase()}` : ""} ${artwork ? "has-artwork" : ""}`;
    miniArt.style.backgroundImage = artwork ? `url("${artwork}")` : "";
  }
  if (miniToggle) {
    miniToggle.innerHTML = icon(isPlaying ? Pause : Play);
    miniToggle.setAttribute("aria-label", isPlaying ? t("play.pause") : t("play.toggle"));
  }
  renderQueue();
  updatePlayingRows();
  updateMediaSession();
}

/* ── Media Session (teclas multimedia / control del OS) ───────────── */

function updateMediaSession(): void {
  if (!("mediaSession" in navigator)) return;
  const track = currentId ? tracksById.get(currentId) : undefined;
  const session = navigator.mediaSession;
  if (!track) {
    session.metadata = null;
    session.playbackState = "none";
    return;
  }
  const sessionArtwork = mediaSessionArtwork(track);
  try {
    session.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: sessionArtwork ? [{ src: sessionArtwork, sizes: sessionArtwork.startsWith("data:") ? "96x96" : "512x512" }] : [],
    });
  } catch {
    session.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: track.album });
  }
  session.playbackState = isPlaying ? "playing" : "paused";
}

function syncMediaSessionPosition(): void {
  if (!("mediaSession" in navigator) || !audio.duration || !Number.isFinite(audio.duration)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate,
      position: Math.min(audio.currentTime, audio.duration),
    });
  } catch {
    // Duración aún no válida: se reintenta en el próximo timeupdate.
  }
}

function bindMediaSessionActions(): void {
  if (!("mediaSession" in navigator)) return;
  const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler): void => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Acción no soportada por este navegador/OS.
    }
  };
  bind("play", () => togglePlay());
  bind("pause", () => togglePlay());
  bind("previoustrack", () => previousTrack());
  bind("nexttrack", () => nextTrack());
  bind("seekbackward", () => { audio.currentTime = Math.max(0, audio.currentTime - 10); });
  bind("seekforward", () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); });
  bind("seekto", (details) => {
    if (typeof details.seekTime === "number" && audio.duration) {
      audio.currentTime = Math.min(details.seekTime, audio.duration);
    }
  });
  bind("stop", () => clearQueue());
}

/* ── Drag & drop de la cola ───────────────────────────────────────── */

let dragQueueId: string | undefined;

function clearDragIndicators(): void {
  document.querySelectorAll(".queue-item.drag-over, .queue-item.is-dragging").forEach((element) => {
    element.classList.remove("drag-over", "is-dragging");
  });
}

function renderProviders(): void {
  const list = document.querySelector<HTMLElement>("#provider-list");
  if (!list) return;
  list.innerHTML = SUPPORTED_PROVIDER_POLICIES.map((policy) => {
    const connection = providerConnections.find((item) => item.providerId === policy.providerId);
    const status = policy.providerId === "jamendo" && getJamendoClientId()
      ? "configured"
      : connection?.status ?? "disconnected";
    const labels: Record<string, string> = {
      "wikimedia-commons": "Wikimedia Commons",
      openverse: "Openverse (CC)",
      "radio-browser": "Radio Browser",
      "spotify-podcasts": "Spotify Podcasts",
      youtube: "YouTube",
      "internet-archive": "Internet Archive",
      jamendo: "Jamendo",
      "epidemic-sound": "Epidemic Sound",
    };
    const links: Record<string, string> = {
      "wikimedia-commons": "https://commons.wikimedia.org/",
      openverse: "https://api.openverse.org/",
      "radio-browser": "https://www.radio-browser.info/",
      "spotify-podcasts": "https://open.spotify.com/",
      youtube: "https://www.youtube.com/",
      "internet-archive": "https://archive.org/",
      jamendo: "https://developer.jamendo.com/v3.0",
      "epidemic-sound": "https://www.epidemicsound.com/",
    };
    // Proveedores públicos sin configuración: solo enlace oficial.
    const noConfig = ["openverse", "radio-browser", "spotify-podcasts"].includes(policy.providerId);
    const unavailable = policy.playbackMode === "unavailable";
    const epidemicConfigured = policy.providerId === "epidemic-sound" && Boolean(getEpidemicToken());
    const effectiveStatus = policy.providerId === "epidemic-sound" && epidemicConfigured ? "configured" : status;
    const effectiveStatusLabel = policy.providerId === "epidemic-sound" && !epidemicConfigured
      ? t("prov.tokenRequired")
      : policy.providerId === "jamendo" && !getJamendoClientId()
        ? t("prov.clientIdRequired")
        : effectiveStatus === "connected" ? t("prov.connected") : effectiveStatus === "configured" ? t("prov.configured") : t("prov.disconnected");
    const note = PROVIDER_NOTE_I18N[locale]?.[policy.providerId] ?? policy.notes;
    const connectLabel = policy.providerId === "epidemic-sound"
      ? t("prov.configureToken")
      : policy.providerId === "youtube"
        ? t("prov.configureKey")
        : policy.providerId === "jamendo"
          ? t("prov.configureClientId")
          : status === "connected" ? t("prov.unlink") : t("prov.configure");
    return `<article class="provider-card ${unavailable ? "is-unavailable" : ""}">
      <div class="provider-icon">${policy.providerId === "youtube" ? icon(Youtube) : policy.providerId === "epidemic-sound" ? "ES" : policy.providerId === "jamendo" ? "J" : policy.providerId === "internet-archive" ? "IA" : policy.providerId === "openverse" ? "OV" : policy.providerId === "radio-browser" ? "FM" : policy.providerId === "spotify-podcasts" ? "SP" : "WC"}</div>
      <div class="provider-copy"><div class="provider-title"><strong>${escapeHtml(labels[policy.providerId] ?? policy.providerId)}</strong><span class="connection-status status-${noConfig ? "configured" : effectiveStatus}">${noConfig ? t("prov.noKey") : effectiveStatusLabel}</span></div>
      <p>${escapeHtml(note)}</p><small>${policy.playbackMode === "official-embed" ? t("prov.modeEmbed") : policy.playbackMode === "official-stream" ? t("prov.modeStream") : t("prov.modeUnavailable")}</small></div>
      <div class="provider-actions"><a class="outline-button provider-link" href="${links[policy.providerId]}" target="_blank" rel="noreferrer">${t("prov.openSite")} ${icon(ExternalLink)}</a>${noConfig ? "" : policy.providerId === "epidemic-sound" || policy.providerId === "youtube" || policy.providerId === "jamendo" ? `<button class="primary-button" data-provider-connect="${policy.providerId}">${connectLabel}</button>` : unavailable ? "" : `<button class="primary-button" data-provider-connect="${policy.providerId}">${connectLabel}</button>`}</div>
    </article>`;
  }).join("");
}

function renderAll(): void {
  renderPlaylists();
  renderLibrary();
  renderHomeTracks();
  syncSynthMix();
  if (currentView === "playlist") renderPlaylistView();
  updatePlayerUI();
  renderProviders();
}

/* ════════════════════════════════════════════════════════════════════
   Navegación
   ════════════════════════════════════════════════════════════════════ */

function showView(view: string): void {
  currentView = view;
  document.querySelectorAll<HTMLElement>(".view").forEach((element) => {
    const visible = element.id === `${view}-view`;
    element.hidden = !visible;
    if (visible) {
      // Canon: transición de vista gv-view-fade (re-trigger en cada cambio)
      element.classList.remove("gv-view-fade");
      void element.offsetWidth;
      element.classList.add("gv-view-fade");
    }
  });
  document.querySelectorAll(".gv-view-tabs .nav-item").forEach((element) => {
    element.classList.toggle("active", (element as HTMLElement).dataset.view === view);
  });
  if (view === "playlist") renderPlaylistView();
}

/* ════════════════════════════════════════════════════════════════════
   Reproducción
   ════════════════════════════════════════════════════════════════════ */

function setPlayerCollapsed(collapsed: boolean): void {
  playerCollapsed = collapsed;
  localStorage.setItem("gv-music-player-collapsed", collapsed ? "1" : "0");
  document.body.classList.toggle("player-collapsed", collapsed);
}

function togglePlay(): void {
  if (!currentId) {
    showView("library");
    return;
  }
  if (audio.paused) {
    void audio.play().then(() => { isPlaying = true; updatePlayerUI(); }).catch(() => { isPlaying = false; updatePlayerUI(); });
  } else {
    audio.pause();
    isPlaying = false;
    updatePlayerUI();
  }
}

async function playTrack(id: string): Promise<void> {
  const track = tracksById.get(id);
  if (!track) return;
  if (!isPlayable(track) && !fileHandles.has(id) && !isSynthUrl(track.url) && !(track.localPath && isTauri())) {
    showToast(t("track.reimportNeeded"), "info");
    return;
  }
  currentId = id;
  if (!queue.includes(id)) queue.push(id);
  recentIds = [id, ...recentIds.filter((recent) => recent !== id)].slice(0, 8);
  registerTrack(track);
  persistPlaybackState();
  persistRecent();
  refreshSmartPlaylists();
  updatePlayerUI();
  try {
    // ── Local Synth (generativo): stream Web Audio vía srcObject. El elemento
    // <audio> reproduce el MediaStream: cola/volumen/EQ/live-scrubber funcionan
    // igual que con cualquier fuente (duration Infinity = EN VIVO).
    if (isComposedUrl(track.url)) {
      // ── Compositor (GB-20261107): plan determinista del composer.
      stopNormalPlayback();
      const target = parseComposedUrl(track.url)!;
      const info = composedEngine?.info();
      const needsNew =
        !composedEngine ||
        info?.moodId !== target.moodId ||
        info?.seed !== target.seed;
      if (needsNew) {
        composedEngine?.stop();
        composedEngine = createComposedEngine(target.moodId, target.seed);
      }
      if (!composedEngine || !composedEngine.stream) {
        showToast(t("synth.unavailable"), "error");
        return;
      }
      audio.srcObject = composedEngine.stream;
      composedEngine.start();
      startComposerInfo();
      await audio.play();
      isPlaying = true;
      updatePlayerUI();
      return;
    }
    if (isSynthUrl(track.url)) {
      stopNormalPlayback();
      if (!synthEngine) synthEngine = createSynthEngine();
      if (!synthEngine || !synthEngine.stream) {
        showToast(t("synth.unavailable"), "error");
        return;
      }
      audio.srcObject = synthEngine.stream;
      synthEngine.start(track.url);
      // El ajuste manual de la voz se aplica despues del start (el start aplica
      // el perfil por voz; este multiplica el nivel que eligio el owner).
      synthEngine.setInstrumentLevel(synthMixLevel);
      await audio.play();
      isPlaying = true;
      updatePlayerUI();
      return;
    }
    stopSynth();
    audio.srcObject = null;
    let source: string;
    if (track.source === "Epidemic Sound") {
      source = await getEpidemicStreamProxy(track.id, proxyFetch);
    } else if (!isPlayable(track)) {
      source = await reviveLocalTrack(track);
    } else {
      source = track.url;
    }
    // EQ: enganchar/soltar el grafo ANTES de asignar src. Una fuente sin CORS
    // enrutada por Web Audio queda silenciada (taint del elemento); si el grafo
    // quedó conectado de un track anterior, se reemplaza el <audio> para que
    // esta fuente suene con audio directo.
    const isEpidemicHls = track.source === "Epidemic Sound" && /\.m3u8(?:$|[?#])/iu.test(source);
    const eqOk = !isEpidemicHls && eqTrackCompatible(track, source);
    if (eqOk && eq.enabled) {
      audio.crossOrigin = "anonymous";
      if (!ensureEqGraph()) {
        audio.crossOrigin = null;
        showToast(t("eq.unavailable"), "error");
      }
    } else if (!eqOk) {
      detachEqGraph();
      audio.crossOrigin = null;
    }
    if (track.source === "Epidemic Sound") {
      await playEpidemicSource(source);
      isPlaying = true;
      updatePlayerUI();
    } else {
      audio.src = source;
      await audio.play();
      isPlaying = true;
      updatePlayerUI();
    }
  } catch (error) {
    isPlaying = false;
    updatePlayerUI();
    const message = error instanceof Error ? error.message : t("track.playFailed");
    showToast(message, "error");
  }
}

function playPlaylist(id: string): void {
  const playlist = playlists.find((item) => item.id === id);
  if (!playlist) return;
  const playable = playlist.trackIds.filter((trackId) => {
    const track = tracksById.get(trackId);
    return track && isPlayable(track);
  });
  if (!playable.length) {
    showToast(playlist.trackIds.length ? t("track.reimportNeeded") : t("pl.empty"), "info");
    currentPlaylistId = id;
    showView("playlist");
    renderAll();
    return;
  }
  queue = [...playable];
  void playTrack(queue[0]!);
}

function advance(direction: 1 | -1): void {
  if (!queue.length) return;
  const index = currentId ? queue.indexOf(currentId) : -1;
  if (direction === 1 && shuffle && queue.length > 1) {
    let next: string | undefined = currentId;
    while (next === currentId) next = queue[Math.floor(Math.random() * queue.length)]!;
    if (next) void playTrack(next);
    return;
  }
  if (direction === 1) {
    const next = queue[index + 1];
    if (next) void playTrack(next);
    else if (repeatMode === "all") void playTrack(queue[0]!);
    return;
  }
  const previous = index > 0 ? queue[index - 1] : repeatMode === "all" ? queue[queue.length - 1] : undefined;
  if (previous) void playTrack(previous);
}

function nextTrack(): void {
  advance(1);
}

function previousTrack(): void {
  if (audio.currentTime > 4) { audio.currentTime = 0; return; }
  advance(-1);
}

function onTrackEnded(): void {
  if (repeatMode === "one" && currentId) {
    audio.currentTime = 0;
    void audio.play();
    return;
  }
  advance(1);
}

function cycleRepeatMode(): void {
  repeatMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  persistPlaybackState();
  updatePlaybackModeButtons();
  showToast(repeatMode === "all" ? t("play.repeatAll") : repeatMode === "one" ? t("play.repeatOne") : t("play.repeatOff"), "info");
}

function toggleShuffleMode(): void {
  shuffle = !shuffle;
  persistPlaybackState();
  updatePlaybackModeButtons();
  showToast(shuffle ? t("play.shuffleOn") : t("play.shuffleOff"), "info");
}

function updatePlaybackModeButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-action='toggle-repeat']").forEach((button) => {
    button.classList.toggle("is-active", repeatMode !== "off");
    button.setAttribute("aria-pressed", String(repeatMode !== "off"));
    button.title = repeatMode === "all" ? t("play.repeatAll") : repeatMode === "one" ? t("play.repeatOne") : t("play.repeatOff");
    button.innerHTML = icon(repeatMode === "one" ? Repeat1 : Repeat);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-action='toggle-shuffle']").forEach((button) => {
    button.classList.toggle("is-active", shuffle);
    button.setAttribute("aria-pressed", String(shuffle));
    button.title = shuffle ? t("play.shuffleOn") : t("play.shuffleOff");
  });
  document.querySelectorAll<HTMLButtonElement>("[data-action='open-eq']").forEach((button) => {
    button.classList.toggle("is-active", eq.enabled);
    button.setAttribute("aria-pressed", String(eq.enabled));
  });
}

function clearQueue(): void {
  queue = [];
  currentId = undefined;
  isPlaying = false;
  audio.pause();
  audio.removeAttribute("src");
  persistPlaybackState();
  persistTrackIndex();
  updatePlayerUI();
}

/* ════════════════════════════════════════════════════════════════════
   Catálogos públicos (Commons / Archive / Jamendo / Epidemic / YouTube)
   ════════════════════════════════════════════════════════════════════ */

function getJamendoClientId(): string {
  return (import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined)?.trim()
    || localStorage.getItem("gv-music-jamendo-client-id")?.trim()
    || "";
}

function getEpidemicToken(): string {
  return epidemicApiKeyConfigured ? "proxy" : "";
}

interface ProviderSecret {
  configured: boolean;
  masked: string;
  value?: string;
  persistence: "session" | "env-local";
}

async function getProviderSecret(provider: "epidemic" | "youtube"): Promise<ProviderSecret> {
  const response = await proxyFetch(`/api/provider-config?provider=${provider}&reveal=1`);
  const payload = await response.json() as ProviderSecret & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "No se pudo leer la configuración local.");
  return payload;
}

async function deleteProviderSecret(provider: "epidemic" | "youtube"): Promise<void> {
  const response = await proxyFetch(`/api/provider-config?provider=${provider}`, { method: "DELETE" });
  if (!response.ok) {
    const payload = await response.json() as { error?: string };
    throw new Error(payload.error ?? "No se pudo eliminar la configuración local.");
  }
}

function openYouTubePlayer(track: MusicTrack): void {
  if (!track.videoId) return;
  // Exclusividad de audio: YouTube embed entra → se pausa el reproductor local.
  try { audio.pause(); isPlaying = false; updatePlayerUI(); } catch { /* noop */ }
  const panel = document.querySelector<HTMLElement>("#youtube-player-panel");
  const container = document.querySelector<HTMLElement>("#youtube-player");
  const title = document.querySelector<HTMLElement>("#youtube-player-title");
  if (!panel || !container || !title) return;
  title.textContent = track.title;
  container.innerHTML = `<iframe title="${escapeHtml(track.title)}" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(track.videoId)}?autoplay=1&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  panel.hidden = false;
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function catalogStatusSet(text: string): void {
  const status = document.querySelector<HTMLElement>("#catalog-status");
  if (status) status.textContent = text;
}

function catalogSourceName(source: string): string {
  return source === "commons" ? "Wikimedia Commons"
    : source === "archive" ? "Internet Archive"
    : source === "jamendo" ? "Jamendo"
    : source === "epidemic" ? "Epidemic Sound"
    : source === "openverse" ? "Openverse"
    : source === "radio" ? t("source.radio")
    : source === "spotify-podcasts" ? t("source.podcasts")
    : "YouTube";
}

function resultsCountMessage(source: string, count: number): string {
  return t("status.resultsCount", { source: catalogSourceName(source), count: String(count) });
}

async function fetchCommonsTracks(query: string, requestId: number): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrnamespace: "6",
    gsrlimit: "24",
    gsrsearch: `${query.trim()} filetype:audio`,
    prop: "imageinfo",
    iiprop: "url|extmetadata",
  });
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: controller.signal });
    if (requestId !== catalogRequest) return [];
    if (!response.ok) throw new Error(`Commons API respondió ${response.status}.`);
    const payload = await response.json() as {
      query?: { pages?: Record<string, { pageid: number; title: string; imageinfo?: Array<{ url: string; extmetadata?: Record<string, { value?: string }> }> }> };
    };
    const pages = Object.values(payload.query?.pages ?? {}).filter((page) => {
      const info = page.imageinfo?.[0];
      const url = info?.url.toLowerCase() ?? "";
      const metadata = Object.values(info?.extmetadata ?? {}).map((item) => item.value ?? "").join(" ").toLowerCase();
      return /\.(ogg|oga|opus|mp3|flac)(\?|$)/u.test(url)
        && /(public domain|creative commons|cc0)/u.test(metadata);
    });
    return pages.map((page) => {
      const info = page.imageinfo?.[0]!;
      const title = page.title.replace(/^File:/u, "").replace(/\.(ogg|oga|opus|mp3|flac|wav)$/iu, "");
      const license = Object.values(info.extmetadata ?? {}).map((item) => item.value ?? "").find((value) => /(public domain|creative commons|cc0)/iu.test(value)) ?? "Licencia Commons por revisar";
      return {
        id: `commons-${page.pageid}`,
        title,
        artist: "Wikimedia Commons",
        album: "Catálogo público",
        license: license.replace(/<[^>]+>/gu, ""),
        source: "Wikimedia Commons",
        url: info.url,
        reference: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /gu, "_"))}`,
        mood: "Atmospheric",
      } satisfies MusicTrack;
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("La fuente tardó demasiado en responder.");
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchArchiveTracks(query: string, requestId: number): Promise<MusicTrack[]> {
  const search = new URLSearchParams({
    q: `mediatype:audio AND title:${query.trim()}`,
    fl: "identifier,title,creator,licenseurl",
    rows: "12",
    page: "1",
    output: "json",
  });
  const response = await fetch(`https://archive.org/advancedsearch.php?${search}`);
  if (!response.ok) throw new Error(`Internet Archive respondió ${response.status}.`);
  const payload = await response.json() as { response?: { docs?: Array<{ identifier: string; title?: string; creator?: string; licenseurl?: string }> } };
  const candidates = payload.response?.docs ?? [];
  // Los fetches de metadata por ítem van en paralelo (12 máx): la versión
  // secuencial tardaba ~10s en la búsqueda unificada.
  const metadataResults = await Promise.allSettled(candidates.map(async (item) => {
    const metadataResponse = await fetch(`https://archive.org/metadata/${encodeURIComponent(item.identifier)}`);
    if (!metadataResponse.ok) throw new Error("metadata");
    return { item, metadata: await metadataResponse.json() as {
      metadata?: { licenseurl?: string; license?: string; description?: string };
      files?: Array<{ name?: string }>;
    } };
  }));
  if (requestId !== catalogRequest) return [];
  const tracks: MusicTrack[] = [];
  for (const result of metadataResults) {
    if (result.status !== "fulfilled") continue;
    const { item, metadata } = result.value;
    const rights = `${item.licenseurl ?? ""} ${metadata.metadata?.licenseurl ?? ""} ${metadata.metadata?.license ?? ""} ${metadata.metadata?.description ?? ""}`.toLowerCase();
    if (!/(creativecommons.org|public domain|publicdomain|cc0)/u.test(rights)) continue;
    const file = (metadata.files ?? []).find((candidate) => /\.(mp3|ogg|oga|opus|flac|wav)$/iu.test(candidate.name ?? ""));
    if (!file?.name) continue;
    tracks.push({
      id: `archive-${item.identifier}-${file.name}`,
      title: item.title ?? file.name.replace(/\.(mp3|ogg|oga|opus|flac|wav)$/iu, ""),
      artist: item.creator ?? "Internet Archive",
      album: "Internet Archive",
      license: item.licenseurl ?? metadata.metadata?.licenseurl ?? "Licencia del ítem",
      source: "Internet Archive",
      url: `https://archive.org/download/${encodeURIComponent(item.identifier)}/${file.name.split("/").map(encodeURIComponent).join("/")}`,
      reference: `https://archive.org/details/${encodeURIComponent(item.identifier)}`,
      mood: "Atmospheric",
    });
  }
  return tracks;
}

async function searchPublicCatalog(query: string): Promise<void> {
  const requestId = ++catalogRequest;
  const list = document.querySelector<HTMLElement>("#catalog-list");
  const source = document.querySelector<HTMLSelectElement>("#catalog-source")?.value ?? "all";
  if (!list || (!query.trim() && source !== "spotify-podcasts")) return;
  const cleanQuery = query.trim();

  const searching = t("status.searchingIn", { query: cleanQuery || "—", source: source === "all" ? t("disc.sourceAll") : catalogSourceName(source) });
  list.innerHTML = `<p class="empty-state">${escapeHtml(searching)}</p>`;
  catalogStatusSet(t("status.consulting"));

  const renderTracks = (tracks: MusicTrack[]): void => {
    tracks.forEach((track) => tracksById.set(track.id, track));
    list.innerHTML = tracks.map((track) => renderTrackRow(track, { context: "catalog" })).join("");
  };

  if (source === "spotify-podcasts") {
    // Embeds oficiales de Spotify: URL pegada → card directa; query → filtra catálogo semilla;
    // vacío → catálogo completo. Sin OAuth: Spotify no ofrece búsqueda pública de shows.
    // Exclusividad de audio: podcasts entran → se pausa el reproductor local.
    try { audio.pause(); isPlaying = false; updatePlayerUI(); } catch { /* noop */ }
    const customRow = podcastRowFromUrl(cleanQuery);
    const matches = customRow ? [] : searchSpotifyCatalog(cleanQuery);
    const rows = customRow ?? matches.map(podcastRow).join("");
    list.innerHTML = (customRow ? "" : `<p class="empty-state notice">${t("pod.hint")}</p>`)
      + (rows || `<p class="empty-state">${t("status.noResults")}</p>`);
    catalogStatusSet(resultsCountMessage(source, customRow ? 1 : matches.length));
    return;
  }

  if (source === "all") {
    // Render progresivo: cada catálogo pinta sus filas apenas responde,
    // sin esperar al más lento (la cola lenta no bloquea la lista visible).
    const tasks: Array<{ label: string; render: (track: MusicTrack) => string; run: () => Promise<MusicTrack[]> }> = [
      { label: "Openverse", render: (track) => renderTrackRow(track, { context: "catalog" }), run: () => searchOpenverse(query) },
      { label: "Wikimedia Commons", render: (track) => renderTrackRow(track, { context: "catalog" }), run: () => fetchCommonsTracks(query, requestId) },
      { label: "Internet Archive", render: (track) => renderTrackRow(track, { context: "catalog" }), run: () => fetchArchiveTracks(query, requestId) },
    ];
    if (getJamendoClientId()) tasks.push({ label: "Jamendo", render: (track) => renderTrackRow(track, { context: "catalog" }), run: () => searchJamendo(query, getJamendoClientId()) });
    if (getEpidemicToken()) tasks.push({ label: "Epidemic Sound", render: (track) => renderTrackRow(track, { context: "catalog" }), run: () => searchEpidemicProxy(query, proxyFetch) });
    if (providerConnections.some((item) => item.providerId === "youtube" && item.status !== "disconnected")) {
      tasks.push({ label: "YouTube", render: renderYouTubeRow, run: () => searchYouTubeProxy(query, proxyFetch) });
    }
    const rendered = new Set<string>();
    const okSources: string[] = [];
    const failedSources: string[] = [];
    let settledTasks = 0;
    const finalize = (): void => {
      settledTasks += 1;
      if (settledTasks < tasks.length) return;
      if (!rendered.size) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}${failedSources.length ? ` ${escapeHtml(t("status.partialFail", { sources: failedSources.join(", ") }))}` : ""}</p>`;
        catalogStatusSet("0.");
        return;
      }
      catalogStatusSet(t("status.resultsMulti", { count: String(rendered.size), sources: okSources.join(" · ") })
        + (failedSources.length ? ` ${t("status.partialFail", { sources: failedSources.join(", ") })}` : ""));
    };
    for (const task of tasks) {
      void task.run().then((tracks) => {
        if (requestId !== catalogRequest) return;
        okSources.push(task.label);
        const fresh = tracks.filter((track) => !rendered.has(track.id));
        for (const track of fresh) {
          rendered.add(track.id);
          tracksById.set(track.id, track);
        }
        if (fresh.length) {
          list.querySelector(".empty-state")?.remove();
          list.insertAdjacentHTML("beforeend", fresh.map(task.render).join(""));
        }
        finalize();
      }).catch(() => {
        if (requestId !== catalogRequest) return;
        failedSources.push(task.label);
        finalize();
      });
    }
    return;
  }

  if (source === "archive") {
    try {
      const tracks = await fetchArchiveTracks(query, requestId);
      if (requestId !== catalogRequest) return;
      if (!tracks.length) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
        catalogStatusSet("0 Internet Archive.");
        return;
      }
      renderTracks(tracks);
      catalogStatusSet(resultsCountMessage(source, tracks.length));
    } catch (error) {
      list.innerHTML = `<p class="empty-state">${escapeHtml(error instanceof Error ? error.message : "Error desconocido")}</p>`;
      catalogStatusSet("—");
    }
    return;
  }
  if (source === "epidemic") {
    try {
      const tracks = await searchEpidemicProxy(query, proxyFetch);
      if (requestId !== catalogRequest) return;
      if (!tracks.length) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
        catalogStatusSet("0 Epidemic Sound.");
        return;
      }
      renderTracks(tracks);
      catalogStatusSet(resultsCountMessage(source, tracks.length));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Error desconocido";
      list.innerHTML = `<p class="empty-state">${escapeHtml(reason)}</p>`;
      catalogStatusSet(t("prov.tokenRequired"));
    }
    return;
  }
  if (source === "youtube") {
    try {
      const tracks = await searchYouTubeProxy(query, proxyFetch);
      if (requestId !== catalogRequest) return;
      tracks.forEach((track) => tracksById.set(track.id, track));
      list.innerHTML = tracks.length
        ? tracks.map(renderYouTubeRow).join("")
        : `<p class="empty-state">${t("status.noResults")}</p>`;
      catalogStatusSet(resultsCountMessage(source, tracks.length));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Error desconocido";
      list.innerHTML = `<p class="empty-state">${escapeHtml(reason)}</p>`;
      catalogStatusSet(t("prov.configureKey"));
    }
    return;
  }
  if (source === "jamendo") {
    try {
      const tracks = await searchJamendo(query, getJamendoClientId());
      if (requestId !== catalogRequest) return;
      if (!tracks.length) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
        catalogStatusSet("0 Jamendo.");
        return;
      }
      renderTracks(tracks);
      catalogStatusSet(resultsCountMessage(source, tracks.length));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Error desconocido";
      list.innerHTML = `<p class="empty-state">${escapeHtml(reason)}</p>`;
      catalogStatusSet(t("prov.clientIdRequired"));
    }
    return;
  }

  if (source === "openverse") {
    try {
      const tracks = await searchOpenverse(query);
      if (requestId !== catalogRequest) return;
      if (!tracks.length) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
        catalogStatusSet("0 Openverse.");
        return;
      }
      renderTracks(tracks);
      catalogStatusSet(resultsCountMessage(source, tracks.length));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Error desconocido";
      list.innerHTML = `<p class="empty-state">${escapeHtml(reason)}</p>`;
      catalogStatusSet("Openverse.");
    }
    return;
  }
  if (source === "radio") {
    try {
      // Con query vacía se listan las estaciones más votadas por el tag música.
      const tracks = query.trim().length >= 2
        ? await searchRadioStations(query)
        : await radioStationsByTag("music");
      if (requestId !== catalogRequest) return;
      if (!tracks.length) {
        list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
        catalogStatusSet("0.");
        return;
      }
      renderTracks(tracks);
      catalogStatusSet(resultsCountMessage("radio", tracks.length));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Error desconocido";
      list.innerHTML = `<p class="empty-state">${escapeHtml(reason)} <button class="link-button" data-action="retry-catalog">${t("status.retrying")}</button></p>`;
      catalogStatusSet("—");
    }
    return;
  }

  try {
    const catalogTracks = await fetchCommonsTracks(query, requestId);
    if (requestId !== catalogRequest) return;
    if (!catalogTracks.length) {
      list.innerHTML = `<p class="empty-state">${t("status.noResults")}</p>`;
      catalogStatusSet("0.");
      return;
    }
    renderTracks(catalogTracks);
    catalogStatusSet(resultsCountMessage("commons", catalogTracks.length));
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Error desconocido";
    list.innerHTML = `<p class="empty-state">${escapeHtml(reason)} <button class="link-button" data-action="retry-catalog">${t("status.retrying")}</button></p>`;
    catalogStatusSet("—");
  }
}

function exportPlaylist(playlistId: string): void {
  const playlist = playlists.find((item) => item.id === playlistId);
  if (!playlist) return;
  const tracks = playlist.trackIds.map((id) => tracksById.get(id)).filter((track): track is MusicTrack => Boolean(track));
  const payload = {
    app: "gentle-music",
    version: 1,
    exportedAt: new Date().toISOString(),
    name: playlist.name,
    description: playlist.description,
    evidence: playlistEvidence(playlist, tracksById),
    tracks,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `gentle-music-${playlist.name.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "") || "playlist"}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportBgmManifest(trackId: string): void {
  const track = tracksById.get(trackId);
  if (!track?.localPath) {
    showToast("Este tema no tiene una ruta local exportable.", "error");
    return;
  }
  const payload = {
    app: "gentle-music",
    contract: "gv-shorts-bgm",
    version: 1,
    exportedAt: new Date().toISOString(),
    bgm: { source: "gv-music", trackId: track.id, path: track.localPath, gainDb: -18 },
    track: { id: track.id, title: track.title, artist: track.artist, license: track.license, reference: track.reference },
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `gv-music-bgm-${track.title.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "") || "track"}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("Manifiesto BGM exportado para Shorts.", "success");
}

async function importPlaylistFile(file: File): Promise<void> {
  let payload: { name?: unknown; description?: unknown; tracks?: unknown };
  try {
    payload = JSON.parse(await file.text()) as typeof payload;
  } catch {
    showToast(t("pl.importInvalid"), "error");
    return;
  }
  const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : file.name.replace(/\.json$/iu, "");
  if (!Array.isArray(payload.tracks)) {
    showToast(t("pl.importInvalid"), "error");
    return;
  }
  const tracks: MusicTrack[] = [];
  for (const raw of payload.tracks) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Partial<MusicTrack>;
    if (typeof candidate.id !== "string" || typeof candidate.title !== "string" || typeof candidate.url !== "string" || !/^https?:/u.test(candidate.url)) continue;
    tracks.push({
      id: candidate.id,
      title: candidate.title,
      artist: typeof candidate.artist === "string" ? candidate.artist : "—",
      album: typeof candidate.album === "string" ? candidate.album : "—",
      license: typeof candidate.license === "string" ? candidate.license : "Licencia por revisar",
      source: typeof candidate.source === "string" ? candidate.source : "Importada",
      url: candidate.url,
      reference: typeof candidate.reference === "string" ? candidate.reference : "",
      mood: typeof candidate.mood === "string" ? candidate.mood : "Atmospheric",
      ...(typeof candidate.artwork === "string" && /^https?:/u.test(candidate.artwork) ? { artwork: candidate.artwork } : {}),
    });
  }
  const finalName = playlists.some((playlist) => playlist.name === name) ? t("pl.importNameTaken", { name }) : name;
  const playlist: Playlist = {
    id: `playlist-${Date.now()}`,
    name: finalName,
    description: typeof payload.description === "string" ? payload.description : "",
    trackIds: tracks.map((track) => track.id),
  };
  for (const track of tracks) registerTrack(track);
  playlists.push(playlist);
  persistPlaylists();
  renderAll();
  currentPlaylistId = playlist.id;
  showView("playlist");
  showToast(t("pl.importedToast", { name: finalName, count: String(tracks.length) }), "success");
}

/* ════════════════════════════════════════════════════════════════════
   Acciones de UI
   ════════════════════════════════════════════════════════════════════ */

async function createPlaylistFlow(trackId?: string): Promise<void> {
  const name = await requestAction({
    title: t("dlg.newTitle"),
    description: t("dlg.newDesc"),
    label: t("dlg.nameLabel"),
    confirmLabel: t("dlg.create"),
  });
  if (name?.action === "confirm" && name.value) {
    const playlist: Playlist = { id: `playlist-${Date.now()}`, name: name.value, description: "", trackIds: [] };
    playlists.push(playlist);
    persistPlaylists();
    if (trackId) addTrackToPlaylist(trackId, playlist.id);
    else renderAll();
    showToast(t("dlg.created", { name: name.value }), "success");
  }
}

async function deletePlaylistFlow(playlistId: string): Promise<void> {
  const playlist = playlists.find((item) => item.id === playlistId);
  if (!playlist) return;
  if (isSmartPlaylist(playlist)) {
    showToast(t("toast.smartPlaylistAuto"), "error");
    return;
  }
  const confirmation = await requestAction({
    title: t("dlg.deletePlaylistTitle"),
    description: t("dlg.deletePlaylistDesc", { name: playlist.name }),
    label: t("dlg.nameLabel"),
    confirmLabel: t("dlg.confirmDelete"),
    confirmOnly: true,
    dangerConfirm: true,
  });
  if (confirmation?.action === "confirm") {
    playlists = playlists.filter((item) => item.id !== playlistId);
    persistPlaylists();
    if (currentPlaylistId === playlistId) currentPlaylistId = undefined;
    showView(currentView === "playlist" ? "home" : currentView);
    renderAll();
    showToast(t("dlg.deleted", { name: playlist.name }), "success");
  }
}

async function renamePlaylistFlow(): Promise<void> {
  const playlist = playlists.find((item) => item.id === currentPlaylistId);
  if (!playlist) return;
  const name = await requestAction({
    title: t("dlg.renameTitle"),
    description: t("dlg.renameDesc"),
    label: t("dlg.nameLabel"),
    value: playlist.name,
    confirmLabel: t("dlg.save"),
  });
  if (name?.action === "confirm" && name.value && name.value !== playlist.name) {
    playlist.name = name.value;
    persistPlaylists();
    renderAll();
    showView("playlist");
  }
}

function buildLocalTrack(file: File): MusicTrack {
  return {
    id: `local-${crypto.randomUUID()}`,
    title: file.name.replace(/\.[^.]+$/u, ""),
    artist: t("source.thisMachine"),
    album: t("source.local"),
    license: "Propiedad del usuario · verificar derechos",
    source: t("source.thisMachine"),
    url: URL.createObjectURL(file),
    reference: "",
    mood: "Focus",
  };
}

function registerLocalFiles(
  files: File[],
  handlesByFile?: Map<File, GvFileSystemFileHandle>,
  pathsByFile?: Map<File, string>,
): void {
  for (const file of files) {
    const track = { ...buildLocalTrack(file) } as MusicTrack & { localPath?: string };
    if (pathsByFile?.has(file)) track.localPath = pathsByFile.get(file);
    tracksById.set(track.id, track);
    const persistable = handlesByFile?.has(file) || track.localPath ? { ...track, url: "" } : track;
    trackIndex.set(track.id, persistable);
    const handle = handlesByFile?.get(file);
    if (handle) {
      fileHandles.set(track.id, handle);
      void storeFileHandle(track.id, handle).catch(() => undefined);
    }
  }
  refreshSmartPlaylists();
  persistTrackIndex();
  renderAll();
  showView("library");
}

// Selector nativo (File System Access): el handle persiste en IndexedDB y el
// archivo sobrevive recargas; si la API no existe, cae al input file clásico.
// Bajo Tauri usa el dialog plugin nativo y persiste el path absoluto (la
// biblioteca revive sesión a sesión leyendo de disco — sin re-importar).
async function pickLocalFiles(): Promise<void> {
  if (isTauri()) {
    try {
      const picks = await tauriPickAudioFiles();
      if (!picks.length) return;
      const files = picks.map((p) => p.file);
      const pathsByFile = new Map(picks.map((p) => [p.file, p.path]));
      registerLocalFiles(files, undefined, pathsByFile);
      return;
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), "error");
      return;
    }
  }
  if (!showOpenFilePicker) {
    document.querySelector<HTMLInputElement>("#local-files")?.click();
    return;
  }
  try {
    const handles = await showOpenFilePicker({
      multiple: true,
      types: [{
        description: "Audio",
        accept: { "audio/*": [".mp3", ".ogg", ".oga", ".wav", ".flac", ".m4a", ".aac", ".opus"] },
      }],
    });
    if (!handles.length) return;
    const files: File[] = [];
    const handlesByFile = new Map<File, GvFileSystemFileHandle>();
    for (const handle of handles) {
      const file = await handle.getFile().catch(() => undefined);
      if (file) {
        files.push(file);
        handlesByFile.set(file, handle);
      }
    }
    registerLocalFiles(files, handlesByFile);
  } catch (error) {
    // AbortError = el usuario canceló el diálogo: silencio.
    if (error instanceof DOMException && error.name === "AbortError") return;
    showToast(error instanceof Error ? error.message : String(error), "error");
  }
}

async function handleProviderConnect(providerId: string): Promise<void> {
  const existing = providerConnections.find((item) => item.providerId === providerId);
  if (providerId === "jamendo") {
    const current = getJamendoClientId();
    const clientId = await requestAction({
      title: t("dlg.jamendoTitle"),
      description: t("dlg.jamendoDesc"),
      label: t("dlg.clientId"),
      value: current,
      allowEmpty: true,
      deleteLabel: current ? t("dlg.deleteClientId") : undefined,
    });
    if (!clientId) return;
    if (clientId.action === "delete") localStorage.removeItem("gv-music-jamendo-client-id");
    else if (clientId.value) localStorage.setItem("gv-music-jamendo-client-id", clientId.value);
    else localStorage.removeItem("gv-music-jamendo-client-id");
    renderProviders();
    showToast(clientId.action === "confirm" && clientId.value ? t("toast.jamendoSaved") : t("toast.jamendoRemoved"), "success");
    return;
  }
  if (providerId === "epidemic-sound") {
    try {
      const saved = await getProviderSecret("epidemic");
      epidemicApiKeyConfigured = saved.configured;
      const token = await requestAction({
        title: t("dlg.epidemicTitle"),
        description: t("dlg.epidemicDesc"),
        label: saved.configured ? t("dlg.apiKeySaved", { masked: saved.masked }) : t("dlg.apiKey"),
        value: saved.value,
        type: "password",
        deleteLabel: saved.configured ? t("dlg.deleteApiKey") : undefined,
      });
      if (token?.action === "delete") {
        await deleteProviderSecret("epidemic");
        epidemicApiKeyConfigured = false;
        providerConnections = providerConnections.filter((item) => item.providerId !== providerId);
        persistProviderConnections();
        renderProviders();
        showToast(t("toast.epidemicRemoved"), "success");
      } else if (token?.action === "confirm" && token.value) {
        await configureEpidemicApiKey(token.value, proxyFetch);
        epidemicApiKeyConfigured = true;
        providerConnections = [
          ...providerConnections.filter((item) => item.providerId !== providerId),
          { providerId, status: "configured", connectedAt: new Date().toISOString() },
        ];
        persistProviderConnections();
        renderProviders();
        showToast(t("toast.epidemicSaved"), "success");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("toast.epidemicRemoved"), "error");
    }
    return;
  }
  if (providerId === "youtube") {
    try {
      const saved = await getProviderSecret("youtube");
      const key = await requestAction({
        title: t("dlg.youtubeTitle"),
        description: t("dlg.youtubeDesc"),
        label: saved.configured ? t("dlg.apiKeySaved", { masked: saved.masked }) : t("dlg.youtubeKey"),
        value: saved.value,
        type: "password",
        deleteLabel: saved.configured ? t("dlg.deleteApiKey") : undefined,
      });
      if (key?.action === "delete") {
        await deleteProviderSecret("youtube");
        providerConnections = providerConnections.filter((item) => item.providerId !== providerId);
        persistProviderConnections();
        renderProviders();
        showToast(t("toast.youtubeRemoved"), "success");
      } else if (key?.action === "confirm" && key.value) {
        const response = await proxyFetch("/api/youtube/configure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apiKey: key.value }),
        });
        if (!response.ok) {
          const payload = await response.json() as { error?: string };
          throw new Error(payload.error ?? `Proxy YouTube respondió ${response.status}.`);
        }
        providerConnections = [
          ...providerConnections.filter((item) => item.providerId !== providerId),
          { providerId, status: "configured", connectedAt: new Date().toISOString() },
        ];
        persistProviderConnections();
        renderProviders();
        showToast(t("toast.youtubeSaved"), "success");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("toast.youtubeRemoved"), "error");
    }
    return;
  }
  providerConnections = existing
    ? providerConnections.filter((item) => item.providerId !== providerId)
    : [...providerConnections, { providerId, status: "configured", connectedAt: new Date().toISOString() }];
  persistProviderConnections();
  renderProviders();
  showToast(existing ? t("toast.providerRemoved") : t("toast.providerSaved"), "success");
}

function toggleLangMenu(open?: boolean): void {
  const menu = document.querySelector<HTMLElement>(".gv-lang-dropdown-menu");
  const toggle = document.querySelector<HTMLButtonElement>("[data-action='language']");
  if (!menu || !toggle) return;
  const next = open ?? menu.hidden;
  menu.hidden = !next;
  toggle.setAttribute("aria-expanded", String(next));
}

function setLocale(next: Locale): void {
  locale = next;
  localStorage.setItem("gv-cc-lang", next);
  document.documentElement.lang = next;
  renderShell();
}

/* ════════════════════════════════════════════════════════════════════
   Event delegation (el shell se puede re-renderizar sin re-bind)
   ════════════════════════════════════════════════════════════════════ */

document.addEventListener("error", (event) => {
  // Capture-phase: los <img> de portada remota que 404 (thumbs de YouTube
  // de vídeos borrados, etc.) se retiran y queda el gradiente mood.
  const image = event.target;
  if (image instanceof HTMLImageElement && image.classList.contains("row-art")) image.remove();
}, true);

document.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;

  // ── Popover de playlists (ágil: un clic) ──
  const popover = document.querySelector<HTMLElement>(".playlist-popover");
  if (popover) {
    if (popover.contains(target)) {
      const pick = target.closest<HTMLElement>("[data-pop-playlist]");
      if (pick?.dataset.popPlaylist && popoverTrackId) {
        addTrackToPlaylist(popoverTrackId, pick.dataset.popPlaylist);
        closePlaylistPopover();
        return;
      }
      if (target.closest("[data-pop-new]")) {
        const trackId = popoverTrackId;
        closePlaylistPopover();
        await createPlaylistFlow(trackId);
        return;
      }
      return;
    }
    closePlaylistPopover();
    return; // el clic que cierra el popover no dispara otras acciones
  }

  const localeButton = target.closest<HTMLElement>("[data-locale]");
  if (localeButton?.dataset.locale) {
    setLocale(localeButton.dataset.locale as Locale);
    return;
  }
  if (!target.closest(".gv-lang-dropdown") && document.querySelector<HTMLElement>(".gv-lang-dropdown-menu")?.hidden === false) {
    toggleLangMenu(false);
  }
  if (target.closest("[data-action='language']")) {
    toggleLangMenu();
    return;
  }
  if (target.closest("[data-action='toggle-theme']")) {
    const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("gv-cc-theme", nextTheme);
    const button = document.querySelector<HTMLButtonElement>("[data-action='toggle-theme']");
    if (button) {
      button.innerHTML = themeIcon();
      button.setAttribute("aria-label", nextTheme === "light" ? t("theme.toDark") : t("theme.toLight"));
      button.title = nextTheme === "light" ? t("theme.toDark") : t("theme.toLight");
    }
    return;
  }

  const nav = target.closest<HTMLElement>(".gv-view-tabs .nav-item");
  if (nav?.dataset.view) {
    showView(nav.dataset.view);
    document.querySelector(".gv-view-tabs")?.classList.remove("is-open");
    const menu = document.querySelector("[data-action='toggle-shell-nav']");
    menu?.setAttribute("aria-expanded", "false");
    menu?.setAttribute("aria-label", t("nav.menu"));
    if (nav.dataset.view === "search" && !document.querySelector("#catalog-list .library-row")) void searchPublicCatalog("ambient");
    return;
  }
  if (target.closest("[data-action='toggle-shell-nav']")) {
    const menu = document.querySelector<HTMLButtonElement>("[data-action='toggle-shell-nav']")!;
    const tabs = document.querySelector<HTMLElement>(".gv-view-tabs")!;
    const open = tabs.classList.toggle("is-open");
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", t(open ? "nav.closeMenu" : "nav.menu"));
    return;
  }

  const viewTarget = target.closest<HTMLElement>("[data-view-target]");
  if (viewTarget?.dataset.viewTarget) {
    if (viewTarget.dataset.viewTarget === "library" && currentView === "playlist") {
      showToast(t("pl.addTracksHint", { add: t("track.addPlaylist") }), "info");
    }
    showView(viewTarget.dataset.viewTarget);
    return;
  }

  const play = target.closest<HTMLElement>("[data-play-track]");
  if (play?.dataset.playTrack) { void playTrack(play.dataset.playTrack); return; }

  const synthMood = target.closest<HTMLElement>("[data-synth-mood]");
  if (synthMood?.dataset.synthMood) {
    playSynthMood(synthMood.dataset.synthMood);
    return;
  }

  const synthInstr = target.closest<HTMLElement>("[data-synth-instrument]");
  if (synthInstr) {
    setSynthInstrument(synthInstr.dataset.synthInstrument?.trim() || null);
    return;
  }

  const rowPlay = target.closest<HTMLElement>("[data-row-play]");
  if (rowPlay?.dataset.rowPlay) { void playTrack(rowPlay.dataset.rowPlay); return; }

  const addQueue = target.closest<HTMLElement>("[data-add-queue]");
  if (addQueue?.dataset.addQueue) {
    const track = tracksById.get(addQueue.dataset.addQueue);
    if (track) registerTrack(track);
    if (!queue.includes(addQueue.dataset.addQueue)) {
      queue.push(addQueue.dataset.addQueue);
      persistPlaybackState();
      renderQueue();
      showToast(t("track.addQueueDone"), "success");
    } else {
      showToast(t("track.alreadyQueued"), "info");
    }
    return;
  }

  const addPlaylistButton = target.closest<HTMLElement>("[data-add-playlist]");
  if (addPlaylistButton?.dataset.addPlaylist) {
    openPlaylistPopover(addPlaylistButton.dataset.addPlaylist, addPlaylistButton);
    return;
  }

  const toggleDetail = target.closest<HTMLElement>("[data-toggle-detail]");
  if (toggleDetail?.dataset.toggleDetail) {
    const row = toggleDetail.closest<HTMLElement>("[data-track-row], .youtube-result");
    const detail = row?.querySelector<HTMLElement>(".row-detail");
    if (detail) {
      detail.hidden = !detail.hidden;
      toggleDetail.setAttribute("aria-expanded", String(!detail.hidden));
    }
    return;
  }

  const openPlaylist = target.closest<HTMLElement>("[data-open-playlist]");
  if (openPlaylist?.dataset.openPlaylist) {
    currentPlaylistId = openPlaylist.dataset.openPlaylist;
    renderAll();
    showView("playlist");
    return;
  }
  const playPlaylistButton = target.closest<HTMLElement>("[data-play-playlist]");
  if (playPlaylistButton?.dataset.playPlaylist) {
    playPlaylist(playPlaylistButton.dataset.playPlaylist);
    return;
  }
  const removePlaylistTrack = target.closest<HTMLElement>("[data-remove-playlist-track]");
  if (removePlaylistTrack?.dataset.removePlaylistTrack) {
    const playlist = playlists.find((item) => item.id === currentPlaylistId);
    if (playlist) {
      playlist.trackIds = playlist.trackIds.filter((id) => id !== removePlaylistTrack.dataset.removePlaylistTrack);
      persistPlaylists();
      renderAll();
    }
    return;
  }

  const removeQueue = target.closest<HTMLElement>("[data-remove-queue]");
  if (removeQueue?.dataset.removeQueue) {
    queue = queue.filter((id) => id !== removeQueue.dataset.removeQueue);
    persistPlaybackState();
    renderQueue();
    return;
  }

  const youtubeTrack = target.closest<HTMLElement>("[data-youtube-play]")?.dataset.youtubePlay
    ?? target.closest<HTMLElement>(".youtube-result")?.dataset.youtubeTrack;
  if (youtubeTrack) {
    const track = tracksById.get(youtubeTrack);
    if (track) openYouTubePlayer(track);
    return;
  }
  if (target.closest("[data-action='close-youtube']")) {
    document.querySelector<HTMLElement>("#youtube-player-panel")!.hidden = true;
    document.querySelector<HTMLElement>("#youtube-player")!.replaceChildren();
    return;
  }

  if (target.closest("[data-action='add-source']")) {
    await pickLocalFiles();
    return;
  }
  if (target.closest("[data-action='new-playlist']")) {
    await createPlaylistFlow();
    return;
  }
  if (target.closest("[data-action='import-playlists']")) {
    document.querySelector<HTMLInputElement>("#playlist-import-file")?.click();
    return;
  }
  const exportButton = target.closest<HTMLElement>("[data-export-playlist]");
  if (exportButton?.dataset.exportPlaylist) {
    exportPlaylist(exportButton.dataset.exportPlaylist);
    return;
  }
  const bgmButton = target.closest<HTMLElement>("[data-export-bgm]");
  if (bgmButton?.dataset.exportBgm) {
    exportBgmManifest(bgmButton.dataset.exportBgm);
    return;
  }
  if (target.closest("[data-action='rename-playlist']")) {
    await renamePlaylistFlow();
    return;
  }
  if (target.closest("[data-action='delete-playlist']")) {
    if (currentPlaylistId) await deletePlaylistFlow(currentPlaylistId);
    return;
  }
  const sidebarDelete = target.closest<HTMLElement>("[data-delete-playlist]");
  if (sidebarDelete?.dataset.deletePlaylist) {
    await deletePlaylistFlow(sidebarDelete.dataset.deletePlaylist);
    return;
  }
  if (target.closest("[data-action='toggle-play']")) { togglePlay(); return; }
  if (target.closest("[data-action='next']")) { nextTrack(); return; }
  if (target.closest("[data-action='previous']")) { previousTrack(); return; }
  if (target.closest("[data-action='toggle-repeat']")) { cycleRepeatMode(); return; }
  if (target.closest("[data-action='toggle-shuffle']")) { toggleShuffleMode(); return; }
  if (target.closest("[data-action='collapse-player']")) { setPlayerCollapsed(true); return; }
  if (target.closest("[data-action='expand-player']")) { setPlayerCollapsed(false); return; }
  if (target.closest("[data-action='clear-queue']")) { clearQueue(); return; }
  if (target.closest("[data-action='open-eq']")) {
    const dialog = document.querySelector<HTMLDialogElement>("#eq-dialog");
    if (dialog) { dialog.showModal(); updateEqDialog(); }
    return;
  }
  if (target.closest("[data-action='close-eq']")) {
    document.querySelector<HTMLDialogElement>("#eq-dialog")?.close();
    return;
  }
  if (target.closest("[data-action='eq-toggle']")) { setEqEnabled(!eq.enabled); return; }
  if (target.closest("[data-action='eq-reset']")) { setEqPreset("flat"); return; }
  if (target.closest("[data-action='policy']")) {
    showToast(t("toast.policy"));
    return;
  }
  if (target.closest("[data-action='catalog-search']")) {
    const query = document.querySelector<HTMLInputElement>("#catalog-search")?.value ?? "";
    void searchPublicCatalog(query);
    return;
  }
  if (target.closest("[data-action='retry-catalog']")) {
    void searchPublicCatalog(document.querySelector<HTMLInputElement>("#catalog-search")?.value || "ambient");
    return;
  }
  const providerConnect = target.closest<HTMLElement>("[data-provider-connect]");
  if (providerConnect?.dataset.providerConnect) {
    await handleProviderConnect(providerConnect.dataset.providerConnect);
    return;
  }
  const filter = target.closest<HTMLElement>("[data-filter]")?.dataset.filter;
  if (filter) {
    document.querySelectorAll<HTMLElement>(".filter").forEach((button) => button.classList.toggle("is-active", button.dataset.filter === filter));
    document.querySelectorAll<HTMLElement>("#library-list .library-row").forEach((row) => {
      row.hidden = filter !== "all" && !row.textContent?.toLowerCase().includes(filter.toLowerCase());
    });
  }
});

document.addEventListener("input", (event) => {
  const target = event.target as HTMLElement;
  const eqBand = target.closest<HTMLElement>("[data-eq-band]")?.dataset.eqBand;
  if (eqBand !== undefined && target instanceof HTMLInputElement) {
    const band = Number(eqBand);
    const gain = Number(target.value);
    if (Number.isInteger(band) && band >= 0 && band < EQ_FREQS.length) {
      eq.gains[band] = gain;
      eq.preset = "custom";
      applyEqGains();
      persistEqState();
      const preset = document.querySelector<HTMLSelectElement>("#eq-preset");
      if (preset) preset.value = "custom";
      const value = document.querySelector(`#eq-band-value-${band}`);
      if (value) value.textContent = `${gain > 0 ? "+" : ""}${gain} dB`;
    }
    return;
  }
  if (target.id === "synth-mix-level" && target instanceof HTMLInputElement) {
    setSynthMixLevel(Number(target.value) / 100);
    return;
  }
  if (target.id === "volume") {
    audio.volume = Number((target as HTMLInputElement).value);
    persistPlaybackState();
    return;
  }
  if (target.id === "progress" || target.id === "mini-progress") {
    if (audio.duration && Number.isFinite(audio.duration)) audio.currentTime = (Number((target as HTMLInputElement).value) / 100) * audio.duration;
    return;
  }
  if (target.id === "library-search") {
    const query = (target as HTMLInputElement).value.toLowerCase().trim();
    document.querySelectorAll<HTMLElement>("#library-list .library-row").forEach((row) => {
      row.hidden = Boolean(query) && !row.textContent?.toLowerCase().includes(query);
    });
  }
});

document.addEventListener("change", async (event) => {
  const target = event.target as HTMLElement;
  if (target.id === "local-files") {
    registerLocalFiles(Array.from((target as HTMLInputElement).files ?? []));
    (target as HTMLInputElement).value = "";
    return;
  }
  if (target.id === "playlist-import-file") {
    const file = (target as HTMLInputElement).files?.[0];
    if (file) await importPlaylistFile(file);
    (target as HTMLInputElement).value = "";
    return;
  }
  if (target.id === "catalog-source" && target instanceof HTMLSelectElement) {
    // Podcasts: query vacío = catálogo completo (no "ambient", que no matchea nada ahí).
    const raw = document.querySelector<HTMLInputElement>("#catalog-search")?.value ?? "";
    const query = target.value === "spotify-podcasts" ? raw : (raw || "ambient");
    void searchPublicCatalog(query);
    return;
  }
  if (target.id === "eq-preset" && target instanceof HTMLSelectElement) {
    setEqPreset(target.value);
  }
});

document.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement;
  if (event.key === "Escape" && document.querySelector(".playlist-popover")) {
    closePlaylistPopover();
    return;
  }
  const typing = ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName) || target.isContentEditable;
  if (target.id === "catalog-search" && event.key === "Enter") {
    void searchPublicCatalog((target as HTMLInputElement).value);
    return;
  }
  if (typing) return;  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
    return;
  }
  if (event.key === "ArrowRight" && audio.duration) {
    audio.currentTime = Math.min(audio.currentTime + 5, audio.duration);
    return;
  }
  if (event.key === "ArrowLeft" && audio.duration) {
    audio.currentTime = Math.max(audio.currentTime - 5, 0);
  }
});

document.addEventListener("dragstart", (event) => {
  const item = (event.target as HTMLElement).closest<HTMLElement>(".queue-item");
  if (!item?.dataset.queueId) return;
  dragQueueId = item.dataset.queueId;
  item.classList.add("is-dragging");
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", dragQueueId);
  }
});
document.addEventListener("dragover", (event) => {
  clearDragIndicatorsKeepDragging();
  const item = (event.target as HTMLElement).closest<HTMLElement>(".queue-item");
  if (!item?.dataset.queueId || !dragQueueId || item.dataset.queueId === dragQueueId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  item.classList.add("drag-over");
});
document.addEventListener("drop", (event) => {
  const item = (event.target as HTMLElement).closest<HTMLElement>(".queue-item");
  const dragged = dragQueueId;
  clearDragIndicators();
  dragQueueId = undefined;
  if (!item?.dataset.queueId || !dragged || item.dataset.queueId === dragged) return;
  event.preventDefault();
  const from = queue.indexOf(dragged);
  const target = queue.indexOf(item.dataset.queueId);
  if (from === -1 || target === -1) return;
  queue.splice(from, 1);
  queue.splice(queue.indexOf(item.dataset.queueId) + 1, 0, dragged);
  persistPlaybackState();
  renderQueue();
});
document.addEventListener("dragend", () => {
  dragQueueId = undefined;
  clearDragIndicators();
});
function clearDragIndicatorsKeepDragging(): void {
  document.querySelectorAll(".queue-item.drag-over").forEach((element) => element.classList.remove("drag-over"));
}

// Lista los listeners del <audio> en una función: al reemplazar el elemento
// (detachEqGraph) hay que reengancharlos sobre el nuevo nodo.
function bindAudioEvents(el: HTMLAudioElement): void {
  // Exclusividad de audio: el reproductor local entra → cierra el embed de YouTube
  // (destruye el iframe = corta su audio). Los iframes de Spotify no se pueden
  // pausar desde fuera: se pausan al RENDERIZAR, y el usuario corta el podcast
  // cambiando de fuente o recargando la búsqueda.
  el.addEventListener("play", () => {
    const panel = document.querySelector<HTMLElement>("#youtube-player-panel");
    if (panel && !panel.hidden) {
      panel.hidden = true;
      const container = document.querySelector<HTMLElement>("#youtube-player");
      if (container) container.innerHTML = "";
    }
  });
  el.addEventListener("timeupdate", () => {
    const live = audio.duration === Infinity;
    const percent = live ? 0 : audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    const progress = document.querySelector<HTMLInputElement>("#progress");
    const miniProgress = document.querySelector<HTMLInputElement>("#mini-progress");
    if (progress) {
      progress.disabled = live;
      if (!live && audio.duration && document.activeElement !== progress) progress.value = String(percent);
    }
    if (miniProgress) {
      miniProgress.disabled = live;
      if (!live && audio.duration && document.activeElement !== miniProgress) miniProgress.value = String(percent);
    }
    const currentTime = document.querySelector("#current-time");
    const miniCurrent = document.querySelector("#mini-current-time");
    if (currentTime) currentTime.textContent = live ? t("play.live") : formatTime(audio.currentTime);
    if (miniCurrent) miniCurrent.textContent = live ? t("play.live") : formatTime(audio.currentTime);
    const totalLabel = live ? t("play.live") : audio.duration ? formatTime(audio.duration) : "–:––";
    const totalTime = document.querySelector("#total-time");
    const miniTotal = document.querySelector("#mini-total-time");
    if (totalTime) totalTime.textContent = totalLabel;
    if (miniTotal) miniTotal.textContent = totalLabel;
    syncMediaSessionPosition();
    if (Math.floor(audio.currentTime) % 5 === 0) persistPlaybackState();
  });
  el.addEventListener("ended", onTrackEnded);
  el.addEventListener("play", () => { isPlaying = true; eqSelfHealedOnce = false; updatePlayerUI(); });
  el.addEventListener("pause", () => { isPlaying = false; updatePlayerUI(); });
  el.addEventListener("error", () => {
    const failure = el.error;
    if (!failure) return;
    // Un fallo de carga con crossOrigin=anonymous casi siempre es CORS. Si el
    // modo EQ enroutó la fuente y el CDN no lo permite: soltar el grafo y
    // reintentar UNA vez sin CORS para no dejar al usuario sin audio.
    if (el.crossOrigin === "anonymous" && (eqFilters.length > 0 || eq.enabled) && !eqSelfHealedOnce) {
      eqSelfHealedOnce = true;
      const retrySrc = el.currentSrc || el.src;
      detachEqGraph();
      if (!retrySrc) return;
      audio.src = retrySrc;
      void audio.play().then(() => { isPlaying = true; updatePlayerUI(); })
        .catch(() => { isPlaying = false; updatePlayerUI(); showToast(t("track.playFailed"), "error"); });
      showToast(t("eq.healed"), "info");
    }
  });
}

/* ════════════════════════════════════════════════════════════════════
   Arranque
   ════════════════════════════════════════════════════════════════════ */

loadAllPersistedState();
void hydrateNativeState();
renderShell();
bindMediaSessionActions();
refreshSmartPlaylists();
void hydrateLocalFiles();

void getProviderSecret("epidemic").then((secret) => {
  epidemicApiKeyConfigured = secret.configured;
  if (secret.configured && !providerConnections.some((item) => item.providerId === "epidemic-sound")) {
    providerConnections.push({ providerId: "epidemic-sound", status: "configured", connectedAt: new Date().toISOString() });
    persistProviderConnections();
  } else if (!secret.configured && providerConnections.some((item) => item.providerId === "epidemic-sound")) {
    providerConnections = providerConnections.filter((item) => item.providerId !== "epidemic-sound");
    persistProviderConnections();
  }
  renderProviders();
}).catch(() => undefined);
void getProviderSecret("youtube").then((secret) => {
  if (secret.configured && !providerConnections.some((item) => item.providerId === "youtube")) {
    providerConnections.push({ providerId: "youtube", status: "configured", connectedAt: new Date().toISOString() });
    renderProviders();
  }
}).catch(() => undefined);
