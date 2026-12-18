/**
 * Export MIDI (slice GB-20261107 "otro nivel", herencia Wotja): convierte una
 * pieza compuesta en un Standard MIDI File (formato 1, una pista por voz).
 *
 * Por qué MIDI y no solo audio: la pieza ES una partitura de datos — exportar
 * el plan a .mid la hace utilizable en CUALQUIER DAW (Ableton, FL, Reaper,
 * MuseScore), y es la línea de sangre de la música generativa local (Wotja,
 * los apps de Eno). Cero dependencias: el formato SMF son bytes simples.
 *
 * Contratos (testeables sin audio):
 *   - header "MThd" + formato 1 + 4 pistas (meta + lead/counter/bass)
 *   - cada nota del plan produce un par note-on/note-off consistente
 *   - tempo del mood en el meta-event de la pista de conducción
 *   - hz → nota MIDI = 69 + 12*log2(hz/440) (A4=440)
 */

import type { ComposedPiece } from "./composer.js";

const TPQ = 480; // ticks por negra

/** hz → número de nota MIDI (0-127, clampeado). */
export function hzToMidiNote(hz: number): number {
  const n = Math.round(69 + 12 * Math.log2(hz / 440));
  return Math.max(0, Math.min(127, n));
}

/** Ganancia 0..1 → velocity MIDI 1..127. */
function gainToVelocity(gain: number): number {
  return Math.max(1, Math.min(127, Math.round(gain * 160)));
}

/** Programas GM por género: [lead, counter, bass]. */
const GENRE_GM_PROGRAMS: Record<string, [number, number, number]> = {
  cafe: [0, 24, 24], // piano, guitarra, guitarra
  ambient: [40, 73, 0], // violín, flauta, piano
  folk: [24, 0, 24], // guitarra, piano, guitarra
  nocturne: [0, 40, 0], // piano, violín, piano
  chamber: [40, 24, 0], // violín, guitarra, piano
};

function vlq(value: number): number[] {
  const bytes = [value & 0x7f];
  let v = value >> 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function u32(value: number): number[] {
  return [(value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function u16(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff];
}

function str(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0));
}

function chunk(id: string, payload: number[]): number[] {
  return [...str(id), ...u32(payload.length), ...payload];
}

interface MidiNote {
  tSec: number;
  durSec: number;
  hz: number;
  gain: number;
}

/** Eventos de una voz → pista MIDI con delta-times ordenados. */
function voiceTrack(
  notes: readonly MidiNote[],
  program: number,
  bpm: number,
  channel: number,
): number[] {
  const ticksPerSec = (bpm / 60) * TPQ;
  const toTicks = (sec: number): number => Math.round(sec * ticksPerSec);
  const events: Array<{ tick: number; data: number[] }> = [];
  events.push({ tick: 0, data: [0xc0 | channel, program] }); // program change
  for (const n of notes) {
    const start = toTicks(n.tSec);
    const end = Math.max(start + 1, toTicks(n.tSec + n.durSec));
    const note = hzToMidiNote(n.hz);
    const vel = gainToVelocity(n.gain);
    events.push({ tick: start, data: [0x90 | channel, note, vel] });
    events.push({ tick: end, data: [0x80 | channel, note, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || (a.data[0]! & 0xf0) - (b.data[0]! & 0xf0));
  const out: number[] = [];
  let last = 0;
  for (const e of events) {
    out.push(...vlq(e.tick - last), ...e.data);
    last = e.tick;
  }
  out.push(0, 0xff, 0x2f, 0x00); // end of track
  return out;
}

/** Convierte la pieza compuesta en SMF (formato 1) — ArrayBuffer para Blob. */
export function pieceToMidi(piece: ComposedPiece): ArrayBuffer {
  const secondsPerBar = (4 * 60) / piece.bpm;
  const beatSec = secondsPerBar / 4;

  const voices: Record<"lead" | "counter" | "bass", MidiNote[]> = {
    lead: [],
    counter: [],
    bass: [],
  };
  for (const bar of piece.bars) {
    const startSec = bar.index * secondsPerBar;
    const add = (notes: typeof bar.lead, key: "lead" | "counter" | "bass"): void => {
      for (const n of notes) {
        voices[key]!.push({
          tSec: startSec + n.beat * beatSec,
          durSec: n.durBeats * beatSec,
          hz: n.hz,
          gain: 0.8,
        });
      }
    };
    add(bar.lead, "lead");
    add(bar.counter, "counter");
    add(bar.bass, "bass");
  }

  const [leadProgram, counterProgram, bassProgram] =
    GENRE_GM_PROGRAMS[piece.genreId] ?? GENRE_GM_PROGRAMS.cafe!;

  // Pista de conducción: tempo + nombre + fin.
  const mpqn = Math.round(60000000 / piece.bpm);
  const tempoTrack = [
    ...vlq(0), ...[0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff],
    ...vlq(0), ...[0xff, 0x03, piece.moodId.length, ...str(piece.moodId)],
    ...vlq(0), 0xff, 0x2f, 0x00,
  ];

  const tracks = [
    chunk("MTrk", tempoTrack),
    chunk("MTrk", voiceTrack(voices.lead, leadProgram, piece.bpm, 0)),
    chunk("MTrk", voiceTrack(voices.counter, counterProgram, piece.bpm, 1)),
    chunk("MTrk", voiceTrack(voices.bass, bassProgram, piece.bpm, 2)),
  ];

  const header = chunk("MThd", [...u16(1), ...u16(tracks.length), ...u16(TPQ)]);
  const out = new Uint8Array([...header, ...tracks.flat()]);
  const ab = new ArrayBuffer(out.length);
  new Uint8Array(ab).set(out);
  return ab;
}
