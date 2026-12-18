/* Motor de música generativa local (Local Synth).
   Reconstruye la capacidad del legacy gentle-music como proveedor nativo de
   gv-music: pads y arpegios por mood con Web Audio, sin archivos ni red.
   Se enruta a <audio>.srcObject vía MediaStreamDestination, así el pipeline
   estándar (cola/EQ/volumen/live-scrubber) funciona sin cambios.

   Capa de instrumentos (2026-10-29): sobre el pad/arpegio se puede sumar una
   voz instrumentada — guitarra (Karplus-Strong), bateria, flauta, violin o
   piano FM. El DSP vive en instruments.ts (puro, testeable); aqui solo se
   agenda en Web Audio. URL: synth:<mood> o synth:<mood>:<instrumento>. */

import { COMPOSER_MOODS, compose, genreFor, nextPieceSeed, schedulePiece, type ComposerMood } from "./composer.js";
import {
  effectiveInstrumentLevel,
  instrumentById,
  mixProfileFor,
  padDuckFor,
  planPhrase,
  renderDrumPattern,
  renderInstrumentNote,
  type InstrumentId,
} from "./instruments.js";

export interface SynthMood {
  id: string;
  scale: number[]; // semitonos relativos a la tónica
  rootHz: number;
  chordProgression: number[][]; // índices de la escala por acorde
  padType: OscillatorType;
  arpType: OscillatorType | null; // null = sin arpegio
  arpTempoBpm: number;
  filterHz: number;
  gain: number;
}

export const SYNTH_MOODS: Record<string, SynthMood> = {
  focus: {
    id: "focus",
    scale: [0, 2, 3, 5, 7, 8, 10], // menor natural
    rootHz: 220, // A3
    chordProgression: [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]],
    padType: "sine",
    arpType: null,
    arpTempoBpm: 0,
    filterHz: 900,
    gain: 0.5,
  },
  energia: {
    id: "energia",
    scale: [0, 2, 4, 5, 7, 9, 11], // mayor
    rootHz: 261.63, // C4
    chordProgression: [[0, 4, 6], [3, 0, 4], [4, 6, 1], [1, 3, 5]],
    padType: "triangle",
    arpType: "square",
    arpTempoBpm: 132,
    filterHz: 2200,
    gain: 0.42,
  },
  calma: {
    id: "calma",
    scale: [0, 2, 3, 5, 7, 9, 10], // dórico
    rootHz: 174.61, // F3
    chordProgression: [[0, 2, 4], [2, 4, 6], [5, 0, 3], [0, 3, 5]],
    padType: "sine",
    arpType: "triangle",
    arpTempoBpm: 68,
    filterHz: 650,
    gain: 0.55,
  },
  sueno: {
    id: "sueno",
    scale: [0, 2, 3, 5, 7, 8, 10], // menor natural, registro grave
    rootHz: 130.81, // C3
    chordProgression: [[0, 2, 4], [3, 5, 0], [4, 6, 1], [2, 4, 6]],
    padType: "sine",
    arpType: null,
    arpTempoBpm: 0,
    filterHz: 420,
    gain: 0.5,
  },
  meditacion: {
    id: "meditacion",
    scale: [0, 2, 4, 7, 9], // pentatónica mayor
    rootHz: 196.0, // G3
    chordProgression: [[0, 1, 2], [1, 2, 3], [2, 3, 4], [0, 2, 4]],
    padType: "sine",
    arpType: "triangle",
    arpTempoBpm: 50,
    filterHz: 550,
    gain: 0.55,
  },
  noche: {
    id: "noche",
    scale: [0, 1, 3, 5, 7, 8, 10], // frigio, tenue
    rootHz: 164.81, // E3
    chordProgression: [[0, 2, 4], [1, 3, 5], [4, 6, 1], [0, 3, 5]],
    padType: "sine",
    arpType: "sine",
    arpTempoBpm: 55,
    filterHz: 500,
    gain: 0.5,
  },
  inspiracion: {
    id: "inspiracion",
    scale: [0, 2, 4, 5, 7, 9, 10], // mixolidio
    rootHz: 233.08, // Bb3
    chordProgression: [[0, 2, 4], [4, 6, 1], [3, 5, 0], [1, 3, 5]],
    padType: "triangle",
    arpType: "triangle",
    arpTempoBpm: 96,
    filterHz: 1600,
    gain: 0.45,
  },
  nostalgia: {
    id: "nostalgia",
    scale: [0, 2, 3, 5, 7, 8, 10], // menor natural
    rootHz: 146.83, // D3
    chordProgression: [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]],
    padType: "triangle",
    arpType: "sine",
    arpTempoBpm: 60,
    filterHz: 750,
    gain: 0.5,
  },
  ritmo: {
    id: "ritmo",
    scale: [0, 2, 4, 7, 9], // pentatónica mayor brillante
    rootHz: 293.66, // D4
    chordProgression: [[0, 1, 2], [2, 3, 4], [1, 3, 4], [0, 2, 4]],
    padType: "triangle",
    arpType: "square",
    arpTempoBpm: 118,
    filterHz: 1900,
    gain: 0.4,
  },
  euforia: {
    id: "euforia",
    scale: [0, 2, 4, 6, 7, 9, 11], // lidio, máximo brillo
    rootHz: 329.63, // E4
    chordProgression: [[0, 2, 4], [3, 5, 0], [4, 6, 1], [1, 3, 5]],
    padType: "sawtooth",
    arpType: "square",
    arpTempoBpm: 140,
    filterHz: 2600,
    gain: 0.36,
  },
};

export const SYNTH_SOURCE = "Local Synth";
export const COMPOSER_SOURCE = "GV Composer";

/** Duración de un acorde (con solapamiento) en segundos. */
const CHORD_SECONDS = 8;

/** Objetivo de reproducción: mood + capa de instrumento opcional. */
export interface SynthTarget {
  mood: SynthMood;
  instrument: InstrumentId | null;
}

/** Normaliza un target ingresado (id, URL synth:// o texto libre). */
export function parseSynthTarget(raw: string): SynthTarget {
  const clean = raw.replace(/^synth:/, "").trim().toLowerCase();
  const [moodId, instrumentId] = clean.split(":");
  const mood = SYNTH_MOODS[moodId ?? ""] ?? SYNTH_MOODS.focus!;
  const instrument = instrumentById(instrumentId ?? null)?.id ?? null;
  return { mood, instrument };
}

/** Normaliza un mood ingresado (id, URL synth:// o texto libre). */
export function parseSynthMood(raw: string): SynthMood {
  return parseSynthTarget(raw).mood;
}

/** Frecuencia (Hz) de un grado de la escala en la octava dada. */
export function scaleDegreeHz(mood: SynthMood, degree: number): number {
  const octaves = Math.floor(degree / mood.scale.length);
  const within = ((degree % mood.scale.length) + mood.scale.length) % mood.scale.length;
  const semitones = mood.scale[within]! + octaves * 12;
  return mood.rootHz * Math.pow(2, semitones / 12);
}

/** Acorde (Hz) para la posición i de la progresión del mood. */
export function chordAt(mood: SynthMood, i: number): number[] {
  const chord = mood.chordProgression[i % mood.chordProgression.length]!;
  return chord.map((d) => scaleDegreeHz(mood, d));
}

/** ¿Es un track del motor generativo? (url synth://) */
export function isSynthUrl(url: string): boolean {
  return url.startsWith("synth:");
}

export interface SynthEngine {
  readonly stream: MediaStream | null;
  start(rawMood: string): void;
  stop(): void;
  /** Ajuste manual del bus de la voz (1 = 100 %, 0..1.5). */
  setInstrumentLevel(level: number): void;
  /** Estado de la mezcla para la UI (perfil aplicado + ajuste manual). */
  mix(): { instrument: InstrumentId | null; level: number; filterHz: number; padDuck: number };
  playing: boolean;
}

/** Crea el motor. Requiere navegador con AudioContext + MediaStreamDestination. */
export function createSynthEngine(): SynthEngine | null {
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor || typeof MediaStreamAudioDestinationNode === "undefined") return null;

  const ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.7;
  // Ducking del pad: cuando entra una voz, el pad baja para que la voz se
  // escuche (sin esto el pad tapa a la flauta o a la guitarra).
  const padGain = ctx.createGain();
  padGain.gain.value = 1;
  // Bus de instrumento: el pad lo colorea el filtro del mood (420 Hz en
  // "sueno" apagaria la voz), asi que la voz tiene su propio brillo y nivel.
  const instrumentFilter = ctx.createBiquadFilter();
  instrumentFilter.type = "lowpass";
  instrumentFilter.frequency.value = 6000;
  instrumentFilter.Q.value = 0.5;
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.value = 0;
  const dest = ctx.createMediaStreamDestination();
  filter.connect(padGain);
  padGain.connect(master);
  instrumentFilter.connect(instrumentGain);
  instrumentGain.connect(master);
  master.connect(dest);

  let mood: SynthMood = SYNTH_MOODS.focus!;
  let instrument: InstrumentId | null = null;
  let chordTimer = 0;
  let arpTimer = 0;
  let chordIndex = 0;
  let running = false;
  let drumSource: AudioBufferSourceNode | null = null;
  let currentChord: number[] = [];
  const noteBuffers = new Map<string, AudioBuffer>();
  /** Ajuste manual del owner sobre el bus de la voz (1 = 100 %). */
  let instrumentLevel = 1;

  /**
   * Aplica el perfil de mezcla de la voz: nivel del bus, brillo del filtro y
   * ducking del pad. El ramp evita clics; el ducking del pad es lo que hace
   * que la voz "se acomode" sola al mood (sin esto el pad la tapa).
   */
  const applyMix = (voice: InstrumentId | null, immediate = false): void => {
    const now = ctx.currentTime;
    const seconds = immediate ? 0.01 : 0.35;
    const ramp = (param: AudioParam, value: number, time: number): void => {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(value, now + time);
    };
    const profile = mixProfileFor(voice);
    ramp(instrumentGain.gain, effectiveInstrumentLevel(voice, instrumentLevel), seconds);
    ramp(instrumentFilter.frequency, profile?.filterHz ?? 6000, seconds);
    ramp(padGain.gain, padDuckFor(voice), immediate ? 0.01 : 0.6);
  };

  // Fade in/out del pad para evitar clicks.
  const fade = (to: number): void => {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(to, now + 1.2);
  };

  const playChord = (): void => {
    const freqs = chordAt(mood, chordIndex);
    currentChord = freqs;
    chordIndex += 1;
    const now = ctx.currentTime;
    for (const hz of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = mood.padType;
      osc.frequency.value = hz;
      osc.detune.value = (Math.random() - 0.5) * 6; // coro natural
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(mood.gain / freqs.length, now + 1.6);
      g.gain.linearRampToValueAtTime(0, now + 7.5);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 8);
    }
    scheduleInstrumentPhrase(freqs, now);
  };

  /** Buffer de nota instrumentada (cacheado: la misma nota se repite). */
  const noteBuffer = (voice: Exclude<InstrumentId, "drums">, hz: number, seconds: number): AudioBuffer => {
    const key = `${voice}:${hz.toFixed(2)}:${seconds.toFixed(2)}`;
    const cached = noteBuffers.get(key);
    if (cached) return cached;
    const data = renderInstrumentNote(voice, hz, { seconds, sampleRate: ctx.sampleRate });
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    noteBuffers.set(key, buffer);
    return buffer;
  };

  /** Agenda la frase del instrumento sobre el acorde actual. */
  const scheduleInstrumentPhrase = (chordHz: number[], at: number): void => {
    const voice = instrument;
    if (!voice || voice === "drums") return;
    const notes = planPhrase(voice, chordHz, { seconds: CHORD_SECONDS });
    for (const note of notes) {
      const seconds = Math.min(3.2, note.durationSec + 0.4);
      const source = ctx.createBufferSource();
      source.buffer = noteBuffer(voice, note.hz, seconds);
      const g = ctx.createGain();
      g.gain.value = note.gain;
      source.connect(g);
      g.connect(instrumentFilter);
      source.start(at + note.startSec);
      source.stop(at + note.startSec + note.durationSec + 0.2);
    }
  };

  /** Bateria: un compas en loop (se relanza al cambiar de mood/instrumento). */
  const startDrums = (): void => {
    stopDrums();
    if (instrument !== "drums") return;
    const bpm = mood.arpTempoBpm > 0 ? mood.arpTempoBpm : 100;
    const data = renderDrumPattern({ bpm, style: "pop", sampleRate: ctx.sampleRate });
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0.55;
    source.connect(g);
    g.connect(instrumentFilter);
    source.start();
    drumSource = source;
  };

  const stopDrums = (): void => {
    if (!drumSource) return;
    try {
      drumSource.stop();
    } catch {
      // el source ya estaba detenido: sin efecto
    }
    drumSource.disconnect();
    drumSource = null;
  };

  const playArpNote = (step: number): void => {
    if (!mood.arpType) return;
    const degree = (mood.chordProgression[chordIndex % mood.chordProgression.length] ?? [0])[step % 3]! + 7; // octava arriba
    const hz = scaleDegreeHz(mood, degree);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = mood.arpType;
    osc.frequency.value = hz;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(mood.gain * 0.25, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    osc.stop(now + 0.6);
  };

  const engine: SynthEngine = {
    stream: dest.stream,
    playing: false,
    start(rawMood: string): void {
      const target = parseSynthTarget(rawMood);
      const instrumentChanged = target.instrument !== instrument;
      mood = target.mood;
      instrument = target.instrument;
      filter.frequency.value = mood.filterHz;
      void ctx.resume();
      if (instrumentChanged) applyMix(instrument, !running);
      if (!running) {
        running = true;
        chordIndex = 0;
        playChord();
        // Cada acorde dura ~8s con solapamiento (re-launch antes del fade-out).
        chordTimer = window.setInterval(playChord, 6800);
        if (mood.arpType && mood.arpTempoBpm > 0) {
          let step = 0;
          const beat = 60000 / mood.arpTempoBpm / 2;
          arpTimer = window.setInterval(() => {
            playArpNote(step);
            step += 1;
          }, beat);
        }
      }
      if (instrumentChanged) {
        // La voz cambia en caliente: se relanza la bateria y se entra ya con
        // una frase sobre el acorde que esta sonando (no esperar 6.8s).
        startDrums();
        if (instrument && instrument !== "drums" && currentChord.length) {
          scheduleInstrumentPhrase(currentChord, ctx.currentTime);
        }
      }
      fade(mood.gain);
      engine.playing = true;
    },
    stop(): void {
      fade(0);
      if (chordTimer) window.clearInterval(chordTimer);
      if (arpTimer) window.clearInterval(arpTimer);
      chordTimer = 0;
      arpTimer = 0;
      stopDrums();
      running = false;
      engine.playing = false;
    },
    setInstrumentLevel(level: number): void {
      instrumentLevel = Math.min(1.5, Math.max(0, Number.isFinite(level) ? level : 1));
      applyMix(instrument);
    },
    mix(): { instrument: InstrumentId | null; level: number; filterHz: number; padDuck: number } {
      const profile = mixProfileFor(instrument);
      return {
        instrument,
        level: effectiveInstrumentLevel(instrument, instrumentLevel),
        filterHz: profile?.filterHz ?? 6000,
        padDuck: padDuckFor(instrument),
      };
    },
  };
  return engine;
}
// ══════════════════════════════════════════════════════════════════════════
// Composed Engine (GB-20261107): ejecuta el plan del composer.
//
// Ciclo de pieza por GENERACIONES con bus propio y crossfade (leccion del
// reporte del owner: 'otra pieza = silencio y ruidos raros'):
//   - cada pieza suena por SU bus (GainNode) hacia master; el cambio de
//     pieza hace fade-out del bus viejo y fade-in del nuevo. NUNCA stop()
//     sobre buffers sonando (eso eran los clics/pops),
//   - un contador de generacion invalida los onended viejos: el stop() de un
//     buffer dispara onended y SIN este guard el lazo re-encadenaba
//     composiciones superpuestas (la cascada que producía caos),
//   - los sources de una generacion muerta se liberan recien tras su fade.
// ══════════════════════════════════════════════════════════════════════════

export interface ComposedEngine {
  readonly stream: MediaStream | null;
  start(): void;
  stop(): void;
  /** Corta la pieza actual con crossfade y compone la siguiente. */
  nextPiece(): void;
  /** Estado para la UI: seccion sonando, pieza, progreso. */
  info(): { moodId: string; genreId: string; seed: number; section: string; bar: number; totalBars: number };
  /** Espectro actual (0..255 por bin) para el visualizador de la UI. */
  spectrum(out: Uint8Array<ArrayBuffer>): void;
  readonly spectrumBins: number;
  playing: boolean;
}

/** URLs del compositor: synth:composed:<moodId>[@<seed>]. */
export function isComposedUrl(url: string): boolean {
  return url.startsWith("synth:composed:");
}

export function parseComposedUrl(url: string): { moodId: string; seed: number } | null {
  if (!isComposedUrl(url)) return null;
  const body = url.slice("synth:composed:".length);
  const [moodId, seedRaw] = body.split("@");
  if (!moodId) return null;
  const seed = seedRaw ? Number(seedRaw) : (Date.now() % 2147483647) >>> 0;
  return { moodId, seed: Number.isFinite(seed) && seed > 0 ? seed : 1 };
}

const CROSSFADE_SEC = 0.4;

export function createComposedEngine(moodId: string, initialSeed: number): ComposedEngine | null {
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor || typeof MediaStreamAudioDestinationNode === "undefined") return null;

  const mood = COMPOSER_MOODS[moodId] ?? COMPOSER_MOODS.focus!;
  const ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.value = 0;
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.Q.value = 0.7;
  padFilter.frequency.value = 1400;
  const voiceFilter = ctx.createBiquadFilter();
  voiceFilter.type = "lowpass";
  voiceFilter.frequency.value = 6500;
  voiceFilter.Q.value = 0.5;
  const dest = ctx.createMediaStreamDestination();

  // ── Cadena de master (absorbida de gentle-stream: es EL sonido producido
  // que faltaba). Todo con nodos nativos, cero dependencias:
  //   bus → [dry + reverb(IR generada)] → compresor de bus → saturacion de
  //   cinta (soft clip) → master.
  const chainInput = ctx.createGain();
  const sum = ctx.createGain();
  const dry = ctx.createGain();
  dry.gain.value = 0.82;
  const convolver = ctx.createConvolver();
  convolver.buffer = (() => {
    // IR procedural (2.2s, decaimiento exponencial): espacio de sala chica
    // generado por codigo, sin samples con licencia (regla gentle-stream).
    const seconds = 2.2;
    const len = Math.floor(seconds * ctx.sampleRate);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
    }
    return ir;
  })();
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  chainInput.connect(dry);
  dry.connect(sum);
  chainInput.connect(convolver);
  convolver.connect(wet);
  wet.connect(sum);
  // Analyser del bus de cadena: alimenta el visualizador de la UI.
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 128;
  analyser.smoothingTimeConstant = 0.78;
  chainInput.connect(analyser);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 24;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.25;
  const tape = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4); // saturacion suave de cinta
  }
  tape.curve = curve;
  tape.oversample = "2x";
  sum.connect(compressor);
  compressor.connect(tape);
  tape.connect(master);
  master.connect(dest);

  let seed = initialSeed >>> 0 || 1;
  let piece = compose({ mood, seed });
  let schedule = schedulePiece(piece);
  let generation = 0;
  let playing = false;
  let scheduleStart = 0;
  let activeBus: GainNode | null = null;
  let activeSources: AudioScheduledSourceNode[] = [];
  const noteBuffers = new Map<string, AudioBuffer>();

  const instrumentBuffer = (
    instrument: Exclude<InstrumentId, "drums">,
    hz: number,
    durSec: number,
  ): AudioBuffer => {
    const seconds = Math.min(3.5, durSec + 0.35);
    const key = instrument + ":" + hz.toFixed(2) + ":" + seconds.toFixed(2);
    const cached = noteBuffers.get(key);
    if (cached) return cached;
    const data = renderInstrumentNote(instrument, hz, { seconds, sampleRate: ctx.sampleRate });
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    noteBuffers.set(key, buffer);
    return buffer;
  };

  /** Muerte diferida: fade-out del bus y liberacion diferida de sources. */
  const retireGeneration = (bus: GainNode, sources: AudioScheduledSourceNode[]): void => {
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + CROSSFADE_SEC);
    window.setTimeout(() => {
      for (const src of sources) {
        try {
          src.onended = null;
          src.stop();
        } catch {
          // ya detenido
        }
        try {
          src.disconnect();
        } catch {
          // ya desconectado
        }
      }
      try {
        bus.disconnect();
      } catch {
        // ya desconectado
      }
    }, CROSSFADE_SEC * 1000 + 200);
  };

  /** Pieza siguiente: seed nueva + schedule nuevo; la vieja se retira con fade. */
  const advancePiece = (): void => {
    const oldBus = activeBus;
    const oldSources = activeSources;
    const oldGen = generation;
    generation += 1; // invalida los onended de la pieza que se retira
    seed = nextPieceSeed(piece);
    piece = compose({ mood, seed });
    schedule = schedulePiece(piece);
    schedulePieceAudio();
    if (oldBus) retireGeneration(oldBus, oldSources);
    void oldGen;
  };

  /** Programa la pieza completa en UN bus propio (generacion nueva). */
  const schedulePieceAudio = (): void => {
    generation += 1;
    const gen = generation;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    padFilter.disconnect();
    voiceFilter.disconnect();
    padFilter.connect(bus);
    voiceFilter.connect(bus);
    bus.connect(chainInput);
    activeBus = bus;
    activeSources = [];
    const sources = activeSources;
    const t0 = ctx.currentTime + 0.12;
    scheduleStart = t0;
    // El espacio del género: la reverb del master se ajusta por pieza.
    wet.gain.value = genreFor(piece.genreId).reverb;
    bus.gain.linearRampToValueAtTime(1, t0 + CROSSFADE_SEC);

    // Pad: acorde sostenido por compas.
    for (const bar of schedule.bars) {
      for (const hz of bar.chordHz) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = hz;
        const peak = 0.13 * (0.6 + 0.4 * (bar.section === "release" ? 1.4 : 1));
        g.gain.setValueAtTime(0, t0 + bar.startSec);
        g.gain.linearRampToValueAtTime(peak, t0 + bar.startSec + 0.9);
        g.gain.linearRampToValueAtTime(0, t0 + bar.startSec + schedule.secondsPerBar + 0.4);
        osc.connect(g);
        g.connect(padFilter);
        osc.start(t0 + bar.startSec);
        osc.stop(t0 + bar.startSec + schedule.secondsPerBar + 0.5);
        sources.push(osc);
      }
    }

    // Bateria por compas (el breakdown no lleva).
    for (const bar of schedule.bars) {
      if (bar.drumsDensity < 0.2) continue;
      const data = renderDrumPattern({ bpm: mood.bpm, style: "pop", sampleRate: ctx.sampleRate });
      const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buffer.getChannelData(0).set(data);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = Math.min(0.6, bar.drumsDensity * 0.55);
      source.connect(g);
      g.connect(voiceFilter);
      source.start(t0 + bar.startSec);
      sources.push(source);
    }

    // Voces del plan (lead/counter/bass) con buffers instrumentados.
    for (const note of schedule.notes) {
      const source = ctx.createBufferSource();
      source.buffer = instrumentBuffer(note.instrument, note.hz, note.durSec);
      const g = ctx.createGain();
      g.gain.value = note.gain;
      source.connect(g);
      g.connect(voiceFilter);
      source.start(t0 + note.tSec);
      source.stop(t0 + note.tSec + note.durSec + 0.25);
      sources.push(source);
    }

    // Lazo: al terminar la pieza, la siguiente entra con crossfade. El guard
    // de generacion evita que un onended de una pieza retirada re-encadene.
    const loopSource = ctx.createBufferSource();
    const silence = ctx.createBuffer(
      1,
      Math.ceil(schedule.durationSec * ctx.sampleRate),
      ctx.sampleRate,
    );
    loopSource.buffer = silence;
    loopSource.onended = () => {
      if (!playing || gen !== generation) return;
      advancePiece();
    };
    loopSource.connect(chainInput);
    // Arranca en t0 (no al final): el buffer de silencio dura EXACTAMENTE la
    // pieza, asi onended dispara cuando la musica termina. Si arrancara al
    // final, dispararia al doble y habria un hueco de silencio entre piezas.
    loopSource.start(t0);
    sources.push(loopSource);
  };

  const engine: ComposedEngine = {
    stream: dest.stream,
    spectrum(out: Uint8Array<ArrayBuffer>): void {
      analyser.getByteFrequencyData(out);
    },
    get spectrumBins(): number {
      return analyser.frequencyBinCount;
    },
    playing: false,
    start(): void {
      void ctx.resume();
      if (!engine.playing) {
        playing = true;
        schedulePieceAudio();
      }
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.35);
      engine.playing = true;
    },
    stop(): void {
      playing = false;
      generation += 1; // invalida TODOS los onended pendientes
      if (activeBus) retireGeneration(activeBus, activeSources);
      activeBus = null;
      activeSources = [];
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
      engine.playing = false;
    },
    nextPiece(): void {
      if (!playing) return;
      advancePiece();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.6);
    },
    info() {
      const barSec = schedule.secondsPerBar;
      // Anclado al inicio REAL de la pieza (modulo del reloj global se
      // desalinea tras cada auto-avance).
      const elapsed = Math.max(0, ctx.currentTime - scheduleStart);
      const idx = Math.min(schedule.piece.totalBars - 1, Math.floor(elapsed / barSec));
      const bar = schedule.piece.bars[idx] ?? schedule.piece.bars[0]!;
      return {
        moodId: piece.moodId,
        genreId: piece.genreId,
        seed: piece.seed,
        section: bar.section,
        bar: bar.index + 1,
        totalBars: piece.totalBars,
      };
    },
  };
  return engine;
}
