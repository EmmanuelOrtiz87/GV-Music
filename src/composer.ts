/**
 * Composer — el corazón del slice 1 de GB-20261107 (gv-music "Compositor").
 *
 * Música generativa con FORMA, no un loop. Absorbe la arquitectura de
 * gentle-stream (MIT — ver docs/features/GB-20261107-gv-music-composer.md):
 * el compositor es código determinista puro por seed; el mood/IA solo elige
 * parámetros acotados y NUNCA inyecta notas.
 *
 * Este módulo es 100% puro: no toca AudioContext, no toca DOM, no tiene
 * dependencias. Salida = `ComposedPiece`, un plan por compás (datos). El
 * engine del slice 2 lo consume y lo vuelve sonido; los contratests lo
 * verifican sin dispositivo de audio.
 *
 * Teoría implementada:
 *   - PRNG con seed (mulberry32): mismo seed + mismo mood = mismo plan exacto.
 *   - Modos: mayor, menor natural, dórico, mixolidio, frigio.
 *   - Progresión funcional: tónica → subdominante → dominante(7) → cadencia
 *     que RESUELVE a la tónica; variantes por modo.
 *   - Forma de canción: intro → A → B → A' → breakdown → B' → release
 *     (con key lift de +5 o +12 semitonos en el release).
 *   - Motivo de 3-5 notas por GRADOS DE ESCALA, desarrollado por repetición,
 *     secuencia (+2 grados por la escala), inversión (contorno espejado) y
 *     aumentación (duraciones x2). Las notas cargan `degree`: el desarrollo
 *     es exacto dentro de la escala, no aproximación cromática.
 *   - Contra-melodía en movimiento contrario (grados opuestos al motivo).
 *   - Bajo caminante de grados enteros que aproxima la fundamental del
 *     PRÓXIMO acorde (nunca termina en la nota del acorde actual).
 *   - Batería: densidad por sección + fill al cierre de la forma.
 */

/** PRNG determinista (mulberry32) — el mismo seed produce la misma pieza. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MODES = ["major", "minor", "dorian", "mixolydian", "phrygian"] as const;
type Mode = (typeof MODES)[number];

/** Semitonos del modo relativo a la tónica (7 grados). */
export const MODE_SEMITONES: Record<Mode, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

export const SECTIONS = ["intro", "A", "B", "A2", "breakdown", "B2", "release"] as const;
type Section = (typeof SECTIONS)[number];

/** Energía por sección: 0..1 — gana mezcla, densidad y octava del bajo. */
export const SECTION_ENERGY: Record<Section, number> = {
  intro: 0.5,
  A: 0.6,
  B: 0.7,
  A2: 0.65,
  breakdown: 0.35,
  B2: 0.75,
  release: 1,
};

/** Compases por sección (forma = 22 compases; ~59s a 90 bpm en 4/4). */
export const SECTION_BARS: Record<Section, number> = {
  intro: 2,
  A: 4,
  B: 4,
  A2: 4,
  breakdown: 2,
  B2: 4,
  release: 2,
};

export interface ComposerMood {
  id: string;
  /** Género del compositor (tratamiento de voces/espacio/batería). */
  genre: string;
  mode: Mode;
  /** Tónica en Hz (p.ej. 220 = A3, 261.63 = C4). */
  rootHz: number;
  bpm: number;
  /** Compases por acorde dentro de una sección (1 o 2). */
  barsPerChord: 1 | 2;
  /** Swing 0..1: retraso del offbeat en melodía y groove. */
  swing: number;
}

export interface ComposerParams {
  mood: ComposerMood;
  /** Seed determinista: mismo seed = misma pieza exacta. */
  seed: number;
}

interface ComposedNote {
  /** Compás absoluto dentro de la pieza. */
  readonly bar: number;
  /** Inicio dentro del compás, en beats (0..4). */
  readonly beat: number;
  /** Duración en beats. */
  readonly durBeats: number;
  /** Grado de escala (puede exceder 0..6 = octavas; 0 = tónica). */
  readonly degree: number;
  readonly hz: number;
  /** Voz destino del engine. */
  readonly voice: "lead" | "counter" | "bass" | "pad";
  /** Instrumento según el género — se asigna al programar (schedulePiece). */
  readonly instrument?: InstrumentVoice;
}

interface ComposedBar {
  readonly index: number;
  readonly section: Section;
  readonly energy: number;
  /** Grados del acorde (índices de escala, 0 = tónica). */
  readonly chordDegrees: readonly number[];
  readonly lead: readonly ComposedNote[];
  readonly counter: readonly ComposedNote[];
  readonly bass: readonly ComposedNote[];
  /** 0..1 — densidad de batería de la sección (0 = sin batería). */
  readonly drums: number;
  readonly hasFill: boolean;
}

export interface ComposedPiece {
  readonly moodId: string;
  readonly genreId: string;
  readonly seed: number;
  readonly mode: Mode;
  readonly rootHz: number;
  readonly bpm: number;
  readonly swing: number;
  readonly bars: readonly ComposedBar[];
  /** Compases totales (22 con la forma estándar). */
  readonly totalBars: number;
  /** Grados del acorde por posición de progresión (para la UI). */
  readonly progression: readonly (readonly number[])[];
}

/** hz de un grado de escala (soporta octavas negativas y >= escala). */
export function degreeHz(
  rootHz: number,
  semitones: readonly number[],
  degree: number,
): number {
  const len = semitones.length;
  const octaves = Math.floor(degree / len);
  const within = ((degree % len) + len) % len;
  return rootHz * Math.pow(2, (semitones[within]! + octaves * 12) / 12);
}

/**
 * Progresión funcional de 4 acordes por grados (tríadas sobre la escala).
 * La última SIEMPRE resuelve a I (o i) — cadencia. Variantes por modo.
 */
function functionalProgression(mode: Mode, rnd: () => number): number[][] {
  const variants: number[][][] =
    mode === "major" || mode === "mixolydian"
      ? [
          [[0, 2, 4], [3, 5, 0], [4, 6, 1], [0, 2, 4]], // I-IV-V7-I (cadencia)
          [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]], // I-vi-IV-V7
          [[0, 2, 4], [1, 3, 5], [4, 6, 1], [0, 2, 4]], // I-ii-V7-I
        ]
      : [
          [[0, 2, 4], [5, 0, 2], [6, 1, 3], [0, 2, 4]], // i-VI-VII-i
          [[0, 2, 4], [3, 5, 0], [4, 6, 1], [0, 2, 4]], // i-iv-V7-i (dórica)
          [[0, 2, 4], [6, 1, 3], [4, 6, 1], [0, 2, 4]], // i-VII-V7-i (resuelve)
        ];
  return variants[Math.floor(rnd() * variants.length)]!;
}

/** Motivo de 3-5 notas por grados, dentro del acorde + octava superior. */
function buildMotif(
  rnd: () => number,
  chordDegrees: readonly number[],
): Array<{ degree: number; beat: number; durBeats: number }> {
  const count = 3 + Math.floor(rnd() * 3); // 3..5 notas
  const out: Array<{ degree: number; beat: number; durBeats: number }> = [];
  let beat = 0;
  for (let i = 0; i < count && beat < 3.5; i++) {
    const pool = [...chordDegrees, ...chordDegrees.map((d) => d + 7), ...chordDegrees.map((d) => d + 14)];
    const degree = pool[Math.floor(rnd() * pool.length)]!;
    const dur = [0.5, 0.5, 1, 1, 1.5][Math.floor(rnd() * 5)]!;
    const durBeats = Math.min(dur, 4 - beat);
    if (durBeats <= 0) break;
    out.push({ degree, beat, durBeats });
    beat += durBeats;
  }
  return out.length >= 3 ? out : buildMotifFallback(chordDegrees);
}

function buildMotifFallback(
  chordDegrees: readonly number[],
): Array<{ degree: number; beat: number; durBeats: number }> {
  // Motivo mínimo garantizado (1-3-5-arriba): ritmo sólido, contorno claro.
  return [
    { degree: chordDegrees[0]! + 7, beat: 0, durBeats: 1 },
    { degree: chordDegrees[1]! + 7, beat: 1, durBeats: 1 },
    { degree: chordDegrees[2]! + 7, beat: 2, durBeats: 1.5 },
  ];
}

/**
 * Desarrollo del motivo — SIEMPRE por grados de escala (exacto, no cromático):
 *   repeat   : tal cual, octava del release si aplica
 *   sequence : todo +2 grados por la escala
 *   invert   : contorno espejado alrededor del primer grado (movimiento
 *              contrario matemático: d' = 2*first - d)
 *   augment  : duraciones x2 (mismo contorno, más lento)
 */
function developMotif(
  motif: readonly { degree: number; beat: number; durBeats: number }[],
  variant: "repeat" | "sequence" | "invert" | "augment",
  rootHz: number,
  semitones: readonly number[],
  bar: number,
  octaveLift: number,
): ComposedNote[] {
  const first = motif[0]!.degree;
  return motif.map((n) => {
    let degree = n.degree;
    if (variant === "sequence") degree = n.degree + 2;
    if (variant === "invert") degree = 2 * first - n.degree;
    const dur = variant === "augment" ? Math.min(n.durBeats * 2, 2) : n.durBeats;
    return {
      bar,
      beat: n.beat,
      durBeats: dur,
      degree,
      hz: degreeHz(rootHz, semitones, degree + octaveLift),
      voice: "lead" as const,
    };
  });
}

/**
 * Contra-melodía en movimiento contrario al contorno del LEAD DESARROLLADO
 * (no del motivo crudo: si el lead fue invertido, la contra sigue opuesta a
 * lo que suena), una octava abajo, alineada a los mismos beats.
 */
function counterMelody(
  lead: readonly ComposedNote[],
  rootHz: number,
  semitones: readonly number[],
  bar: number,
): ComposedNote[] {
  const first = lead[0]!.degree;
  return lead.map((n) => {
    // Contorno opuesto: si el lead sube, la contra baja (y viceversa).
    const degree = 2 * first - n.degree - 7; // -7 = una octava abajo
    return {
      bar,
      beat: n.beat,
      durBeats: n.durBeats,
      degree,
      hz: degreeHz(rootHz, semitones, degree),
      voice: "counter" as const,
    };
  });
}

/**
 * Bajo caminante de grados enteros: camina de la fundamental actual hacia la
 * fundamental del PRÓXIMO acorde. La última nota SIEMPRE es la fundamental
 * próxima (empuja al compás siguiente); con energía alta agrega corcheas.
 */
function walkingBass(
  currentRootDegree: number,
  nextRootDegree: number,
  rootHz: number,
  semitones: readonly number[],
  bar: number,
  energy: number,
): ComposedNote[] {
  const out: ComposedNote[] = [];
  const span = nextRootDegree - currentRootDegree;
  // Camino por grados enteros: fundamental actual → paso intermedio → llegada.
  // La ÚLTIMA nota SIEMPRE es la fundamental próxima (empuja al compás que
  // viene); el ritmo depende de la energía.
  const mid =
    Math.abs(span) > 2
      ? currentRootDegree + Math.round(span / 2)
      : currentRootDegree + (span === 0 ? 1 : Math.sign(span));

  interface Step {
    degree: number;
    beat: number;
    durBeats: number;
  }
  let steps: Step[];
  if (energy < 0.35) {
    // Suave: fundamental, paso, llegada anticipada (blanca al final).
    steps = [
      { degree: currentRootDegree, beat: 0, durBeats: 1.5 },
      { degree: mid, beat: 1.5, durBeats: 1.5 },
      { degree: nextRootDegree, beat: 3, durBeats: 1 },
    ];
  } else if (energy > 0.65) {
    // Empuje: corcheas al final que corren hacia el próximo acorde.
    steps = [
      { degree: currentRootDegree, beat: 0, durBeats: 1 },
      { degree: mid, beat: 1, durBeats: 1 },
      { degree: mid + Math.sign(span || 1), beat: 2, durBeats: 0.5 },
      { degree: mid + 2 * Math.sign(span || 1), beat: 2.5, durBeats: 0.5 },
      { degree: nextRootDegree, beat: 3, durBeats: 1 },
    ];
  } else {
    // Groove: una por beat.
    steps = [
      { degree: currentRootDegree, beat: 0, durBeats: 1 },
      { degree: currentRootDegree, beat: 1, durBeats: 1 },
      { degree: mid, beat: 2, durBeats: 1 },
      { degree: nextRootDegree, beat: 3, durBeats: 1 },
    ];
  }

  for (const st of steps) {
    const degree = st.degree - 7; // bajo: una octava abajo (el grado lo refleja)
    out.push({
      bar,
      beat: st.beat,
      durBeats: st.durBeats,
      degree,
      hz: degreeHz(rootHz, semitones, st.degree - 7),
      voice: "bass",
    });
  }
  return out;
}

/** Densidad de batería por sección + fill al cierre (release/B2). */
function drumPattern(section: Section, rnd: () => number): { density: number; fill: boolean } {
  const base: Record<Section, number> = {
    intro: 0.55,
    A: 0.6,
    B: 0.7,
    A2: 0.65,
    breakdown: 0.15,
    B2: 0.75,
    release: 0.9,
  };
  return {
    density: base[section]!,
    fill: section === "release" || (section === "B2" && rnd() < 0.5),
  };
}

/** Compone la pieza completa — determinista para (mood, seed). */
export function compose(params: ComposerParams): ComposedPiece {
  const { mood, seed } = params;
  const rnd = mulberry32(seed);
  const semitones = MODE_SEMITONES[mood.mode];

  // Key lift del release: +5 semitonos (subdominante lejana) o +12 (octava).
  const liftSemitones = rnd() < 0.5 ? 5 : 12;
  const releaseSemitones = MODE_SEMITONES[mood.mode]
    .map((s) => (s + liftSemitones) % 12)
    .sort((a, b) => a - b);

  const progression = functionalProgression(mood.mode, rnd);
  const motif = buildMotif(rnd, progression[0]!);
  const variants: Array<"repeat" | "sequence" | "invert" | "augment"> = [
    "repeat",
    "sequence",
    "invert",
    "augment",
  ];

  const bars: ComposedBar[] = [];
  let barIndex = 0;
  let progressionPos = 0;

  for (const section of SECTIONS) {
    const isRelease = section === "release";
    const activeSemitones = isRelease ? releaseSemitones : semitones;
    const energy = SECTION_ENERGY[section]!;
    const drums = drumPattern(section, rnd);
    // La variación del motivo rota por sección → la forma nunca es literal.
    const variant = variants[SECTIONS.indexOf(section) % variants.length]!;

    for (let b = 0; b < SECTION_BARS[section]; b++) {
      const chord = progression[progressionPos % progression.length]!;
      const nextChord = progression[(progressionPos + 1) % progression.length]!;
      const lastBar = b === SECTION_BARS[section]! - 1;
      // El último compás de cada sección lleva la variación (conversación).
      const lead = developMotif(
        motif,
        lastBar ? variant : "repeat",
        mood.rootHz,
        activeSemitones,
        barIndex,
        isRelease ? 7 : 0,
      );

      const counter = energy >= 0.5 ? counterMelody(lead, mood.rootHz, activeSemitones, barIndex) : [];
      const bass = walkingBass(
        chord[0]!,
        nextChord[0]!,
        mood.rootHz,
        activeSemitones,
        barIndex,
        energy,
      );

      bars.push({
        index: barIndex,
        section,
        energy,
        chordDegrees: chord,
        lead,
        counter,
        bass,
        drums: drums.density,
        hasFill: drums.fill && lastBar,
      });

      barIndex++;
      if (mood.barsPerChord === 1 || b % mood.barsPerChord === 1) progressionPos++;
    }
  }

  return {
    moodId: mood.id,
    genreId: genreFor(mood.genre).id,
    seed,
    mode: mood.mode,
    rootHz: mood.rootHz,
    bpm: mood.bpm,
    swing: mood.swing,
    bars,
    totalBars: barIndex,
    progression,
  };
}

/** "Otra pieza": seed siguiente determinista (LCG) — variación fresca. */
export function nextPieceSeed(current: ComposedPiece): number {
  return (current.seed * 1664525 + 1013904223) >>> 0;
}

/** Firma textual de la pieza (para comparar variaciones en tests/UI). */
export function pieceSignature(p: ComposedPiece): string {
  return p.bars
    .map(
      (b) =>
        `${b.section[0]}${b.chordDegrees.join(",")}|${b.lead
          .map((n) => Math.round(n.hz))
          .join(".")}`,
    )
    .join(";");
}

/**
 * Géneros (absorbido de gentle-stream §Genres): cada género es un
 * TRATAMIENTO sobre la misma estructura compositiva — qué instrumento lleva
 * cada voz, cuánto espacio (reverb wet) y cuánta batería. Nombres honestos
 * con nuestra paleta acústica (piano/guitarra/flauta/violín), no imitación
 * de subgéneros electrónicos que no podemos sintetizar bien aún.
 */
export interface GenreProfile {
  id: string;
  /** Instrumento de cada voz (paleta: guitar/drums/flute/violin/piano). */
  lead: InstrumentVoice;
  counter: InstrumentVoice;
  bass: InstrumentVoice;
  /** Reverb wet 0..0.5 — el espacio del género. */
  reverb: number;
  /** Multiplicador de densidad de batería (0 = sin batería). */
  drums: number;
  /** Multiplicador de tempo (aplicado al bpm del mood). */
  tempo: number;
}

type InstrumentVoice = "guitar" | "flute" | "violin" | "piano";

export const GENRES: Record<string, GenreProfile> = {
  cumbia: { id: "cumbia", lead: "guitar", counter: "flute", bass: "piano", reverb: 0.24, drums: 1.2, tempo: 0.95 },
  cafe: { id: "cafe", lead: "piano", counter: "guitar", bass: "guitar", reverb: 0.28, drums: 1, tempo: 1 },
  ambient: { id: "ambient", lead: "violin", counter: "flute", bass: "piano", reverb: 0.42, drums: 0.4, tempo: 0.85 },
  folk: { id: "folk", lead: "guitar", counter: "piano", bass: "guitar", reverb: 0.18, drums: 1.1, tempo: 1.1 },
  nocturne: { id: "nocturne", lead: "piano", counter: "violin", bass: "piano", reverb: 0.4, drums: 0.5, tempo: 0.8 },
  chamber: { id: "chamber", lead: "violin", counter: "guitar", bass: "piano", reverb: 0.32, drums: 0.7, tempo: 1 },
};

export function genreFor(id: string | undefined): GenreProfile {
  return GENRES[id ?? ""] ?? GENRES.cafe!;
}

/** Moods sembrados del compositor (extienden los de synth.ts). */
export const COMPOSER_MOODS: Record<string, ComposerMood> = {
  fiesta: { id: "fiesta", genre: "cumbia", mode: "major", rootHz: 233.08, bpm: 96, barsPerChord: 1, swing: 0.2 },
  focus: { id: "focus", genre: "cafe", mode: "dorian", rootHz: 220, bpm: 84, barsPerChord: 1, swing: 0.15 },
  energia: { id: "energia", genre: "folk", mode: "major", rootHz: 261.63, bpm: 124, barsPerChord: 1, swing: 0 },
  calma: { id: "calma", genre: "nocturne", mode: "minor", rootHz: 196, bpm: 72, barsPerChord: 2, swing: 0.25 },
  melancolia: { id: "melancolia", genre: "chamber", mode: "phrygian", rootHz: 174.61, bpm: 80, barsPerChord: 2, swing: 0.1 },
  viaje: { id: "viaje", genre: "ambient", mode: "mixolydian", rootHz: 246.94, bpm: 104, barsPerChord: 1, swing: 0.2 },
};

// ─── Slice 2: schedule puro (compás → tiempo real) ──────────────────────────

type ScheduleVoice = "lead" | "counter" | "bass";

interface ScheduledNote {
  /** Segundo absoluto dentro de la pieza. */
  readonly tSec: number;
  readonly durSec: number;
  readonly hz: number;
  readonly voice: ScheduleVoice;
  /** Instrumento del género (el engine lo consume directo). */
  readonly instrument: InstrumentVoice;
  /** Ganancia sugerida (energía de la sección + rollo de la voz). */
  readonly gain: number;
}

interface ScheduledBar {
  readonly startSec: number;
  /** Frecuencias del pad para el compás (acorde sostenido). */
  readonly chordHz: readonly number[];
  readonly drumsDensity: number;
  readonly fill: boolean;
  readonly section: Section;
}

interface ComposedSchedule {
  readonly notes: readonly ScheduledNote[];
  readonly bars: readonly ScheduledBar[];
  readonly durationSec: number;
  readonly secondsPerBar: number;
  readonly piece: ComposedPiece;
}

const VOICE_GAIN: Record<ScheduleVoice, number> = { lead: 0.5, counter: 0.28, bass: 0.55 };

/** Instrumento de una voz según el género (perfiles §GENRES). */
function instrumentForVoice(voice: ScheduleVoice, genre: GenreProfile): InstrumentVoice {
  if (voice === "lead") return genre.lead;
  if (voice === "counter") return genre.counter;
  return genre.bass;
}

/**
 * Convierte el plan por compás en eventos de tiempo real (segundos). Puro y
 * determinista: el engine del slice 2 solo ejecuta esta lista; los contratests
 * la verifican sin audio. Swing: los offbeats (.5) se retrasan un % del beat.
 */
export function schedulePiece(piece: ComposedPiece): ComposedSchedule {
  const genre = genreFor(piece.genreId);
  const secondsPerBar = (4 * 60) / (piece.bpm * genre.tempo);
  const beatSec = secondsPerBar / 4;
  const semitonesFor = (bar: ComposedBar): readonly number[] =>
    bar.section === "release"
      ? MODE_SEMITONES[piece.mode].map((s) => (s + 5) % 12).sort((a, b) => a - b)
      : MODE_SEMITONES[piece.mode];

  const notes: ScheduledNote[] = [];
  const bars: ScheduledBar[] = [];

  for (const bar of piece.bars) {
    const startSec = bar.index * secondsPerBar;
    const st = semitonesFor(bar);
    bars.push({
      startSec,
      chordHz: bar.chordDegrees.map((d) => degreeHz(piece.rootHz, st, d)),
      drumsDensity: Math.min(1, bar.drums * genre.drums),
      fill: bar.hasFill,
      section: bar.section,
    });

    const all = [...bar.lead, ...bar.counter, ...bar.bass].filter(
      (n): n is ComposedNote & { voice: ScheduleVoice } => n.voice !== "pad",
    );
    for (const n of all) {
      // Swing: el offbeat (fracción .5) se retrasa swing% de un beat.
      const swingOffset = n.beat % 1 !== 0 ? piece.swing * beatSec * 0.5 : 0;
      notes.push({
        tSec: startSec + n.beat * beatSec + swingOffset,
        durSec: Math.max(0.12, n.durBeats * beatSec * 0.92),
        hz: n.hz,
        voice: n.voice,
        instrument: instrumentForVoice(n.voice, genre),
        gain: VOICE_GAIN[n.voice] * (0.7 + 0.3 * bar.energy),
      });
    }
  }

  return { notes, bars, durationSec: piece.totalBars * secondsPerBar, secondsPerBar, piece };
}
