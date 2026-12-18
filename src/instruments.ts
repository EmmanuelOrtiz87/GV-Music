/* Capa de instrumentos del generador local (gv-music).
   5 voces sintetizadas sin archivos ni red: guitarra (Karplus-Strong),
   batería (sintetizada), flauta, violín (cuerda frotada) y piano (FM 2-operadores).

   El núcleo DSP es PURO (sin Web Audio): devuelve Float32Array. Eso permite
   testear acoustica en Node y reproduce en el navegador via AudioBufferSource.
   El pegamento con Web Audio vive en synth.ts. */

export type InstrumentId = "guitar" | "drums" | "flute" | "violin" | "piano";

export type InstrumentKind = "plucked" | "percussive" | "wind" | "bowed" | "keys";

export interface InstrumentDef {
  id: InstrumentId;
  /** clave i18n del nombre (es/en/pt) */
  nameKey: string;
  /** clave i18n de la description corta */
  hintKey: string;
  icon: string;
  kind: InstrumentKind;
}

export const INSTRUMENTS: readonly InstrumentDef[] = [
  { id: "guitar", nameKey: "synth.instr.guitar", hintKey: "synth.instr.guitarHint", icon: "🎸", kind: "plucked" },
  { id: "drums", nameKey: "synth.instr.drums", hintKey: "synth.instr.drumsHint", icon: "🥁", kind: "percussive" },
  { id: "flute", nameKey: "synth.instr.flute", hintKey: "synth.instr.fluteHint", icon: "🎶", kind: "wind" },
  { id: "violin", nameKey: "synth.instr.violin", hintKey: "synth.instr.violinHint", icon: "🎻", kind: "bowed" },
  { id: "piano", nameKey: "synth.instr.piano", hintKey: "synth.instr.pianoHint", icon: "🎹", kind: "keys" },
] as const;

export function instrumentById(id: string | null | undefined): InstrumentDef | null {
  if (!id) return null;
  return INSTRUMENTS.find((inst) => inst.id === id) ?? null;
}

/* ── perfil de mezcla por voz ──────────────────────────────────────── */

/**
 * Como se acomoda cada voz en la mezcla cuando el owner elige un
 * instrumento. Antes todas las voces entraban con el mismo nivel y el mismo
 * filtro (6 kHz): la flauta sonaba apagada y la bateria se comia el pad.
 *
 *   level     — ganancia del bus de la voz (0..1)
 *   filterHz  — corte del pasa-bajos del bus de la voz
 *   padDuck   — ganancia del pad mientras la voz suena (1 = pad intacto)
 */
export interface InstrumentMix {
  level: number;
  filterHz: number;
  padDuck: number;
}

export const INSTRUMENT_MIX: Record<InstrumentId, InstrumentMix> = {
  // Cordazo: cuerpo medio, se mezcla bien con el pad.
  guitar: { level: 0.85, filterHz: 4200, padDuck: 0.55 },
  // Percusion: mucho agudo y mucho cuerpo → bus abierto y nivel alto.
  drums: { level: 0.95, filterHz: 9000, padDuck: 0.62 },
  // Aerofono: mucho aire → necesita brillo.
  flute: { level: 0.8, filterHz: 8000, padDuck: 0.5 },
  // Cuerda frotada: sustaining, no debe tapar el pad.
  violin: { level: 0.75, filterHz: 6000, padDuck: 0.5 },
  // Teclas: medio, presente sin tapar.
  piano: { level: 0.8, filterHz: 7000, padDuck: 0.5 },
};

/** Ganancia del pad con la voz dada (1 = sin instrumento, el pad intacto). */
export function padDuckFor(instrument: InstrumentId | null | undefined): number {
  if (!instrument) return 1;
  return INSTRUMENT_MIX[instrument]?.padDuck ?? 1;
}

/** Perfil de mezcla de la voz (null si no hay instrumento). */
export function mixProfileFor(instrument: InstrumentId | null | undefined): InstrumentMix | null {
  if (!instrument) return null;
  return INSTRUMENT_MIX[instrument] ?? null;
}

/**
 * Nivel final del bus de la voz: perfil por voz × ajuste manual del owner.
 * El ajuste manual se acota a 0..1.5 (150 %) para que nadie rompa el balance.
 */
export function effectiveInstrumentLevel(instrument: InstrumentId | null | undefined, manual: number): number {
  const profile = mixProfileFor(instrument);
  if (!profile) return 0;
  const manual01 = Math.min(1.5, Math.max(0, manual));
  return profile.level * manual01;
}

/* ── utilidades DSP puras ─────────────────────────────────────────── */

/** PRNG determinista: los renders deben ser reproducibles (tests + caching). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Energia media (RMS) de un buffer. */
export function rms(buf: Float32Array): number {
  if (!buf.length) return 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i += 1) sum += buf[i]! * buf[i]!;
  return Math.sqrt(sum / buf.length);
}

/** Pico absoluto. */
export function peak(buf: Float32Array): number {
  let p = 0;
  for (let i = 0; i < buf.length; i += 1) {
    const v = Math.abs(buf[i]!);
    if (v > p) p = v;
  }
  return p;
}

/** Normaliza al pico pedido (sin amplificar si ya es menor). */
export function normalize(buf: Float32Array, target = 0.9): Float32Array {
  const p = peak(buf);
  if (p > 0) {
    const k = target / p;
    for (let i = 0; i < buf.length; i += 1) buf[i] = buf[i]! * k;
  }
  return buf;
}

/** Envolvente ADSR por indice de muestra (attack/decay/hold/release en segundos). */
export function adsr(i: number, total: number, sampleRate: number, a: number, d: number, s: number, r: number): number {
  const t = i / sampleRate;
  const attackEnd = a;
  const decayEnd = a + d;
  const releaseStart = Math.max(decayEnd, total / sampleRate - r);
  if (t < attackEnd) return a <= 0 ? 1 : t / attackEnd;
  if (t < decayEnd) return s + (1 - s) * (1 - (t - attackEnd) / (d || 1));
  if (t < releaseStart) return s;
  const rel = (t - releaseStart) / (r || 1);
  return s * Math.max(0, 1 - rel);
}

/** Filtro pasa-bajos de 1 polo (para ruido de aire y suavizado). */
export function onePoleLowpass(input: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const out = new Float32Array(input.length);
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoffHz) / sampleRate);
  let z = 0;
  for (let i = 0; i < input.length; i += 1) {
    z += alpha * (input[i]! - z);
    out[i] = z;
  }
  return out;
}

/** Pasa-altos de 1 polo (ruido - pasa-bajos). */
export function onePoleHighpass(input: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const low = onePoleLowpass(input, cutoffHz, sampleRate);
  const out = new Float32Array(input.length);
  for (let i = 0; i < input.length; i += 1) out[i] = input[i]! - low[i]!;
  return out;
}

/** Frecuencia fundamental estimada por pico espectral (Goertzel + refinado).
    La autocorrelacion es fragil con timbres ricos (muchos maximos locales):
    el pico espectral del parcial mas fuerte es la estimate estable para
    cuerdas, aerofonos y FM con portadora dominante. */
export function detectPitch(buf: Float32Array, sampleRate: number, minHz = 40, maxHz = 2000): number {
  const n = Math.min(buf.length, 4096);
  if (n < 64) return 0;
  const win = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    win[i] = buf[i]! * w;
  }
  const power = (f: number): number => {
    const w = (2 * Math.PI * f) / sampleRate;
    const coeff = 2 * Math.cos(w);
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i += 1) {
      s0 = win[i]! + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    return s1 * s1 + s2 * s2 - coeff * s1 * s2;
  };
  let bestF = minHz;
  let bestP = -1;
  for (let f = minHz; f <= maxHz; f += 2) {
    const p = power(f);
    if (p > bestP) {
      bestP = p;
      bestF = f;
    }
  }
  let refinedF = bestF;
  let refinedP = bestP;
  for (let f = bestF - 2; f <= bestF + 2; f += 0.1) {
    if (f < minHz || f > maxHz) continue;
    const p = power(f);
    if (p > refinedP) {
      refinedP = p;
      refinedF = f;
    }
  }
  return refinedF;
}

/* ── renderers de voz ─────────────────────────────────────────────── */

export interface RenderOptions {
  seconds: number;
  sampleRate: number;
  seed?: number;
}

function bufferFor(opts: RenderOptions): number {
  return Math.max(1, Math.round(opts.seconds * opts.sampleRate));
}

/** Guitarra: cuerda pulsada por Karplus-Strong (delay + feedback + damping). */
export function renderKarplusStrong(hz: number, opts: RenderOptions): Float32Array {
  const sr = opts.sampleRate;
  const n = bufferFor(opts);
  const out = new Float32Array(n);
  const delay = Math.max(2, Math.round(sr / hz));
  const ring = new Float32Array(delay);
  const rng = mulberry32(opts.seed ?? 20261029);
  // Excitacion con forma de pua: triangulo (la fundamental manda, 1/k^2) mas
  // un poco de ruido (textura). Una rafaga de ruido plano deja el balance
  // entre modos en manos del azar y la cuerda suena una octava arriba.
  const noise = new Float32Array(delay);
  for (let i = 0; i < delay; i += 1) noise[i] = rng() * 2 - 1;
  for (let i = 0; i < delay; i += 1) {
    const t = i / Math.max(1, delay - 1);
    const pluck = 1 - Math.abs(2 * t - 1);
    ring[i] = pluck * 0.85 + noise[i]! * 0.15;
  }
  normalize(ring, 1);
  const damping = 0.9962;
  let idx = 0;
  for (let i = 0; i < n; i += 1) {
    const cur = ring[idx]!;
    const nxt = ring[(idx + 1) % delay]!;
    ring[idx] = ((cur + nxt) * 0.5) * damping;
    out[i] = cur;
    idx = (idx + 1) % delay;
  }
  // Ataque de 4 ms (la pua no es un escalon).
  const attack = Math.max(1, Math.round(0.004 * sr));
  for (let i = 0; i < Math.min(attack, n); i += 1) out[i] = out[i]! * (i / attack);
  return normalize(out, 0.92);
}

/** Piano: FM de 2 operadores (portadora + modulador con indice decreciente). */
export function renderFmPiano(hz: number, opts: RenderOptions & { ratio?: number; index?: number }): Float32Array {
  const sr = opts.sampleRate;
  const n = bufferFor(opts);
  const out = new Float32Array(n);
  const ratio = opts.ratio ?? 3;
  const index = opts.index ?? 3.2;
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const mod = index * Math.exp(-t * 1.8) * Math.sin(2 * Math.PI * hz * ratio * t);
    const phase = 2 * Math.PI * hz * t + mod;
    const amp = Math.exp(-t * 1.5) * (1 - Math.exp(-t * 260));
    out[i] = Math.sin(phase) * amp;
  }
  return normalize(out, 0.9);
}

/** Violín: cuerda frotada (aditivo con vibrato + ruido de arco). */
export function renderBowedString(hz: number, opts: RenderOptions & { vibratoHz?: number; vibratoDepth?: number }): Float32Array {
  const sr = opts.sampleRate;
  const n = bufferFor(opts);
  const out = new Float32Array(n);
  const vibratoHz = opts.vibratoHz ?? 5.4;
  const vibratoDepth = opts.vibratoDepth ?? 0.006;
  const harmonics = 10;
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const vib = 1 + vibratoDepth * Math.sin(2 * Math.PI * vibratoHz * t);
    phase += (2 * Math.PI * hz * vib) / sr;
    let sample = 0;
    for (let k = 1; k <= harmonics; k += 1) sample += Math.sin(k * phase) / k;
    out[i] = sample;
  }
  // Ruido de arco: muy bajo, pasa-banda suave.
  const rng = mulberry32(opts.seed ?? 424242);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i += 1) noise[i] = rng() * 2 - 1;
  const bow = onePoleHighpass(onePoleLowpass(noise, 2600, sr), 700, sr);
  for (let i = 0; i < n; i += 1) out[i] = out[i]! * 0.85 + bow[i]! * 0.06;
  // Envolvente: ataque lento (arco), sustain, release.
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const dur = n / sr;
    const attack = Math.min(1, t / 0.14);
    const release = Math.min(1, Math.max(0, (dur - t) / 0.35));
    out[i] = out[i]! * attack * release;
  }
  return normalize(out, 0.82);
}

/** Flauta: fundamental + armónicos suaves + aire (ruido filtrado). */
export function renderFlute(hz: number, opts: RenderOptions & { breath?: number; vibratoHz?: number }): Float32Array {
  const sr = opts.sampleRate;
  const n = bufferFor(opts);
  const out = new Float32Array(n);
  const breathAmount = opts.breath ?? 0.09;
  const vibratoHz = opts.vibratoHz ?? 4.6;
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const vib = 1 + 0.003 * Math.sin(2 * Math.PI * vibratoHz * t);
    phase += (2 * Math.PI * hz * vib) / sr;
    const tone = Math.sin(phase) + 0.16 * Math.sin(2 * phase) + 0.05 * Math.sin(3 * phase);
    out[i] = tone;
  }
  const rng = mulberry32(opts.seed ?? 777);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i += 1) noise[i] = rng() * 2 - 1;
  const air = onePoleLowpass(noise, 3200, sr);
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    const dur = n / sr;
    const attack = Math.min(1, t / 0.08);
    const release = Math.min(1, Math.max(0, (dur - t) / 0.25));
    out[i] = (out[i]! * 0.7 + air[i]! * breathAmount) * attack * release;
  }
  return normalize(out, 0.8);
}

export type DrumStyle = "pop" | "sparse" | "cumbia";

export interface DrumPatternOptions {
  bpm: number;
  bars?: number;
  style?: DrumStyle;
  sampleRate: number;
  seed?: number;
}

export interface DrumHit {
  /** paso de 16avos dentro del compás (0..15) */
  step: number;
  kind: "kick" | "snare" | "hat";
}

/** Patrón de batería (16avos). */
export function drumPattern(style: DrumStyle = "pop"): DrumHit[] {
  if (style === "sparse") {
    return [
      { step: 0, kind: "kick" },
      { step: 8, kind: "snare" },
    ];
  }
  if (style === "cumbia") {
    // Cumbia: bombo en 1 y 3 (0/8), tambora-caja en el 2+ (guacharaca de
    // 16avos off-beat como textura). El patrón clásico NO es four-on-floor.
    const hits: DrumHit[] = [
      { step: 0, kind: "kick" },
      { step: 8, kind: "kick" },
      { step: 10, kind: "snare" },
      { step: 14, kind: "snare" },
    ];
    // Guacharaca: 16avos con acento off-beat (pasos impares).
    for (let step = 0; step < 16; step++) {
      hits.push({ step, kind: step % 2 === 1 ? "hat" : "hat" });
    }
    return hits;
  }
  const hits: DrumHit[] = [
    { step: 0, kind: "kick" },
    { step: 6, kind: "kick" },
    { step: 10, kind: "kick" },
    { step: 4, kind: "snare" },
    { step: 12, kind: "snare" },
  ];
  for (let step = 0; step < 16; step += 2) hits.push({ step, kind: "hat" });
  return hits;
}

/** Batería sintetizada: bombo (pitch env + cuerpo), caja (ruido + tono), charles. */
export function renderDrumPattern(opts: DrumPatternOptions): Float32Array {
  const sr = opts.sampleRate;
  const bars = opts.bars ?? 1;
  const bpm = Math.max(40, opts.bpm);
  const stepSec = 60 / bpm / 4;
  const barSec = stepSec * 16;
  const n = Math.max(1, Math.round(barSec * bars * sr));
  const out = new Float32Array(n);
  const rng = mulberry32(opts.seed ?? 9090);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i += 1) noise[i] = rng() * 2 - 1;

  const addAt = (offset: number, hit: DrumHit): void => {
    const start = Math.round(offset * sr);
    if (hit.kind === "kick") {
      const dur = Math.round(0.4 * sr);
      let phase = 0;
      for (let i = 0; i < dur && start + i < n; i += 1) {
        const t = i / sr;
        const freq = 45 + 110 * Math.exp(-t * 38);
        phase += (2 * Math.PI * freq) / sr;
        const amp = Math.exp(-t * 9);
        out[start + i] = out[start + i]! + Math.sin(phase) * amp;
      }
      // click de ataque
      for (let i = 0; i < Math.round(0.006 * sr) && start + i < n; i += 1) {
        out[start + i] = out[start + i]! + noise[start + i]! * 0.25 * (1 - i / (0.006 * sr));
      }
      return;
    }
    if (hit.kind === "snare") {
      const dur = Math.round(0.25 * sr);
      let phase = 0;
      for (let i = 0; i < dur && start + i < n; i += 1) {
        const t = i / sr;
        const amp = Math.exp(-t * 24);
        phase += (2 * Math.PI * 190) / sr;
        out[start + i] = out[start + i]! + (noise[start + i]! * 0.55 + Math.sin(phase) * 0.3) * amp;
      }
      return;
    }
    // charles: ruido pasa-altos con decay corto
    const dur = Math.round(0.09 * sr);
    for (let i = 0; i < dur && start + i < n; i += 1) {
      const t = i / sr;
      const amp = Math.exp(-t * 55);
      const prev = start + i - 1 >= 0 ? noise[start + i - 1]! : 0;
      out[start + i] = out[start + i]! + (noise[start + i]! - prev) * amp * 0.5;
    }
  };

  const hits = drumPattern(opts.style ?? "pop");
  for (let bar = 0; bar < bars; bar += 1) {
    for (const hit of hits) addAt(bar * barSec + hit.step * stepSec, hit);
  }
  return normalize(out, 0.9);
}

/* ── planificacion de frases (determinista, testeable) ─────────────── */

export interface PlannedNote {
  hz: number;
  startSec: number;
  durationSec: number;
  gain: number;
}

/** Planifica la frase de un instrumento sobre un acorde (Hz). */
export function planPhrase(
  instrument: InstrumentId,
  chordHz: number[],
  opts: { seconds: number; seed?: number },
): PlannedNote[] {
  const notes: PlannedNote[] = [];
  const c = chordHz.length ? chordHz : [220];
  const root = c[0]!;
  const second = c[1] ?? root;
  const third = c[2] ?? root;
  if (instrument === "guitar") {
    const seq = [root, second, third, second * 2];
    seq.forEach((hz, i) => notes.push({ hz, startSec: i * 0.26, durationSec: 1.5, gain: 0.55 }));
    return notes;
  }
  if (instrument === "piano") {
    const seq = [root, second, third];
    seq.forEach((hz, i) => notes.push({ hz, startSec: i * 0.42, durationSec: 2.4, gain: 0.5 }));
    return notes;
  }
  if (instrument === "violin") {
    notes.push({ hz: root, startSec: 0, durationSec: Math.max(1, opts.seconds), gain: 0.42 });
    notes.push({ hz: third, startSec: 0.06, durationSec: Math.max(1, opts.seconds - 0.1), gain: 0.24 });
    return notes;
  }
  if (instrument === "flute") {
    const seq = [root, second, third, second * 2, third * 2];
    seq.forEach((hz, i) => notes.push({ hz, startSec: i * 0.55, durationSec: 1.1, gain: 0.38 }));
    return notes;
  }
  return notes; // drums: buffer en loop, sin notas planificadas
}

/** Render generico de una nota (sin percusion). */
export function renderInstrumentNote(
  instrument: Exclude<InstrumentId, "drums">,
  hz: number,
  opts: RenderOptions,
): Float32Array {
  if (instrument === "guitar") return renderKarplusStrong(hz, opts);
  if (instrument === "piano") return renderFmPiano(hz, opts);
  if (instrument === "violin") return renderBowedString(hz, opts);
  return renderFlute(hz, opts);
}
