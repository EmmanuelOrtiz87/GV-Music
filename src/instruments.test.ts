import assert from "node:assert/strict";
import test from "node:test";

import {
  detectPitch,
  drumPattern,
  INSTRUMENTS,
  mulberry32,
  peak,
  planPhrase,
  renderBowedString,
  renderDrumPattern,
  renderFmPiano,
  renderFlute,
  renderKarplusStrong,
  rms,
} from "./instruments.js";

const SR = 22050;

/** Energia espectral en una banda (Goertzel) — base de las metricas de brillo. */
function bandEnergy(buf: Float32Array, sr: number, fLow: number, fHigh: number): number {
  const n = Math.min(buf.length, 4096);
  const win = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    win[i] = buf[i]! * w;
  }
  const bins = 96;
  let total = 0;
  for (let b = 0; b < bins; b += 1) {
    const f = fLow + ((fHigh - fLow) * (b + 0.5)) / bins;
    const w = (2 * Math.PI * f) / sr;
    const coeff = 2 * Math.cos(w);
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i += 1) {
      s0 = win[i]! + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    total += s1 * s1 + s2 * s2 - coeff * s1 * s2;
  }
  return total;
}

/** Fraccion de energia espectral por encima de 1.6*f0 (brillo del timbre). */
function brightness(buf: Float32Array, sr: number, f0: number): number {
  const total = bandEnergy(buf, sr, f0 * 0.4, f0 * 8);
  const high = bandEnergy(buf, sr, f0 * 1.6, f0 * 8);
  return total > 0 ? high / total : 0;
}

/** Energia en una banda con paso de bin FIJO (comparables entre rangos). */
function narrowBand(buf: Float32Array, sr: number, fLow: number, fHigh: number, step = 0.5): number {
  const n = Math.min(buf.length, 4096);
  const win = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    win[i] = buf[i]! * w;
  }
  let total = 0;
  for (let f = fLow; f < fHigh; f += step) {
    const w = (2 * Math.PI * f) / sr;
    const coeff = 2 * Math.cos(w);
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i += 1) {
      s0 = win[i]! + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    total += s1 * s1 + s2 * s2 - coeff * s1 * s2;
  }
  return total;
}

test("catalogo de instrumentos: 5 voces con claves i18n", () => {
  assert.equal(INSTRUMENTS.length, 5);
  assert.deepEqual(
    INSTRUMENTS.map((i) => i.id),
    ["guitar", "drums", "flute", "violin", "piano"],
  );
  for (const inst of INSTRUMENTS) {
    assert.ok(inst.nameKey.startsWith("synth.instr."), `nameKey sin prefijo: ${inst.nameKey}`);
    assert.ok(inst.hintKey.startsWith("synth.instr."), `hintKey sin prefijo: ${inst.hintKey}`);
    assert.ok(inst.icon.length > 0);
  }
});

test("karplus-strong: afinacion correcta y decaimiento (cuerda pulsada)", () => {
  const buf = renderKarplusStrong(220, { seconds: 2, sampleRate: SR });
  assert.equal(buf.length, 2 * SR);
  assert.ok(peak(buf) > 0.5, "la cuerda debe sonar con amplitud util");
  assert.ok(rms(buf) > 0.01, "la cuerda debe tener energia");
  const detected = detectPitch(buf, SR);
  assert.ok(Math.abs(detected - 220) < 12, `afinidad fuera de rango: ${detected}`);
  const half = buf.length / 2;
  const first = rms(buf.slice(0, half));
  const second = rms(buf.slice(half));
  assert.ok(first > second * 1.5, `sin decaimiento (inicio ${first}, fin ${second})`);
});

test("karplus-strong: render determinista (mismo seed, mismo buffer)", () => {
  const a = renderKarplusStrong(196, { seconds: 0.5, sampleRate: SR, seed: 42 });
  const b = renderKarplusStrong(196, { seconds: 0.5, sampleRate: SR, seed: 42 });
  assert.deepEqual(Array.from(a), Array.from(b));
});

test("piano FM: el indice del modulador controla el brillo del timbre", () => {
  const suave = renderFmPiano(261.63, { seconds: 1.5, sampleRate: SR, index: 1 });
  const brillante = renderFmPiano(261.63, { seconds: 1.5, sampleRate: SR, index: 7 });
  const suaveBrillo = brightness(suave, SR, 261.63);
  const brillanteBrillo = brightness(brillante, SR, 261.63);
  assert.ok(
    brillanteBrillo > suaveBrillo * 3,
    `el indice debe agregar armónicos (${brillanteBrillo} vs ${suaveBrillo})`,
  );
  // Con indice alto la energia se reparte en bandas laterales: la afinacion se
  // verifica sobre el indice suave, donde la portadora manda.
  const detected = detectPitch(suave, SR);
  assert.ok(Math.abs(detected - 261.63) < 15, `afinidad fuera de rango: ${detected}`);
});

test("violin: vibrato (modulacion de la afinacion) y ataque lento de arco", () => {
  const f0 = 196;
  const buf = renderBowedString(f0, { seconds: 2.5, sampleRate: SR });
  assert.ok(rms(buf) > 0.01);
  const detected = detectPitch(buf, SR);
  assert.ok(Math.abs(detected - f0) < 14, `afinidad fuera de rango: ${detected}`);
  // Ataque: el arco tarda en entrar (inicio mas debil que el cuerpo).
  const attack = rms(buf.slice(0, Math.round(0.05 * SR)));
  const body = rms(buf.slice(Math.round(0.6 * SR), Math.round(1.2 * SR)));
  assert.ok(body > attack * 2, `ataque demasiado brusco (${attack} vs ${body})`);
  // Vibrato: la diferencia con la misma cuerda SIN vibrato se concentra
  // alrededor de la fundamental -> es modulacion de afinacion, no de timbre.
  const conVib = renderBowedString(f0, { seconds: 2.5, sampleRate: SR, vibratoDepth: 0.006 });
  const sinVib = renderBowedString(f0, { seconds: 2.5, sampleRate: SR, vibratoDepth: 0 });
  const diff = new Float32Array(conVib.length);
  for (let i = 0; i < diff.length; i += 1) diff[i] = conVib[i]! - sinVib[i]!;
  assert.ok(rms(diff) > 0.01, "el vibrato debe cambiar la senal");
  const cerca = narrowBand(diff, SR, f0 - 12, f0 + 15);
  const total = narrowBand(diff, SR, 20, 400);
  assert.ok(cerca / total > 0.3, `el vibrato debe modular la afinacion (${cerca / total})`);
});

test("flauta: el aire (ruido) esta presente pero el tono domina", () => {
  const f0 = 293.66;
  const buf = renderFlute(f0, { seconds: 1.5, sampleRate: SR });
  assert.ok(rms(buf) > 0.01);
  const detected = detectPitch(buf, SR);
  assert.ok(Math.abs(detected - f0) < 16, `afinidad fuera de rango: ${detected}`);
  assert.ok(brightness(buf, SR, f0) < 0.2, `el tono debe dominar sobre el aire (${brightness(buf, SR, f0)})`);
});

test("bateria: patron pop de 13 golpes y ventana en silencio en sparse", () => {
  const pop = drumPattern("pop");
  assert.equal(pop.length, 13);
  assert.equal(pop.filter((h) => h.kind === "kick").length, 3);
  assert.equal(pop.filter((h) => h.kind === "snare").length, 2);
  assert.equal(pop.filter((h) => h.kind === "hat").length, 8);
  assert.equal(drumPattern("sparse").length, 2);

  const bpm = 120;
  const buf = renderDrumPattern({ bpm, style: "sparse", sampleRate: SR });
  const barSec = (60 / bpm) * 4;
  assert.equal(buf.length, Math.round(barSec * SR));
  // Kick al inicio (paso 0) y caja a mitad de compas (paso 8 = 1.0 s):
  // entre ambos hay una ventana en silencio.
  const silencio = rms(buf.slice(Math.round(0.3 * SR), Math.round(0.9 * SR)));
  assert.ok(silencio < 0.02, `esperaba silencio entre golpes (${silencio})`);
  const golpe = rms(buf.slice(0, Math.round(0.2 * SR)));
  assert.ok(golpe > 0.05, `esperaba un golpe audible al inicio (${golpe})`);
  const caja = rms(buf.slice(Math.round(1.0 * SR), Math.round(1.2 * SR)));
  assert.ok(caja > 0.02, `esperaba la caja a mitad de compas (${caja})`);
});

test("bateria: render determinista y normalizado", () => {
  const a = renderDrumPattern({ bpm: 100, style: "pop", sampleRate: SR, seed: 7 });
  const b = renderDrumPattern({ bpm: 100, style: "pop", sampleRate: SR, seed: 7 });
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.ok(peak(a) <= 1, `el buffer no debe pasar de 1.0 (${peak(a)})`);
  assert.ok(peak(a) > 0.5, "el buffer debe usar el rango disponible");
});

test("planificacion de frases: cada instrumento tiene su propia figura", () => {
  const chord = [220, 261.63, 329.63];
  const guitar = planPhrase("guitar", chord, { seconds: 6 });
  assert.equal(guitar.length, 4);
  assert.ok(guitar[1]!.startSec > guitar[0]!.startSec, "la guitarra debe ser secuencial");

  const piano = planPhrase("piano", chord, { seconds: 6 });
  assert.equal(piano.length, 3);
  assert.ok(piano[0]!.durationSec >= 2, "el piano debe sostener el acorde");

  const violin = planPhrase("violin", chord, { seconds: 6 });
  assert.equal(violin.length, 2);
  assert.ok(violin[0]!.durationSec >= 5, "el violin debe sostener hasta el cambio de acorde");

  const flute = planPhrase("flute", chord, { seconds: 6 });
  assert.equal(flute.length, 5);
  assert.ok(flute[4]!.hz > chord[0]!, "la flauta debe subir de registro");

  assert.equal(planPhrase("drums", chord, { seconds: 6 }).length, 0, "la bateria no usa notas planificadas");
});

test("PRNG determinista y con rango util", () => {
  const rng = mulberry32(123);
  const values = Array.from({ length: 100 }, () => rng());
  assert.ok(values.every((v) => v >= 0 && v < 1), "el PRNG debe quedar en [0,1)");
  const again = mulberry32(123)();
  assert.equal(values[0], again, "misma semilla, misma secuencia");
});
