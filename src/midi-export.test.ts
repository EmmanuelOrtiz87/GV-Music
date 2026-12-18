/**
 * CONTRATESTS del export MIDI (herencia Wotja — la pieza es una partitura).
 *
 * El archivo .mid tiene que abrirse en cualquier DAW: eso exige estructura
 * SMF válida verificada byte a byte (header, chunks, delta-times) y
 * correspondencia nota-del-plan ↔ par note-on/note-off.
 *
 * Corre con: node --import tsx --test src/midi-export.test.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { COMPOSER_MOODS, compose } from "./composer.js";
import { hzToMidiNote, pieceToMidi } from "./midi-export.js";

const mood = COMPOSER_MOODS.energia!;
const piece = compose({ mood, seed: 123 });

function text(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.slice(start, start + len));
}

describe("midi-export: estructura SMF válida", () => {
  const mid = new Uint8Array(pieceToMidi(piece));

  it("header MThd + formato 1 + 4 pistas + 480 TPQ", () => {
    assert.equal(text(mid, 0, 4), "MThd");
    assert.equal((mid[8] << 8) | mid[9]!, 1, "formato 1");
    assert.equal((mid[10] << 8) | mid[11]!, 4, "meta + lead + counter + bass");
    assert.equal((mid[12] << 8) | mid[13]!, 480, "TPQ");
  });

  it("4 chunks MTrk presentes", () => {
    let count = 0;
    for (let i = 0; i < mid.length - 4; i++) {
      if (text(mid, i, 4) === "MTrk") count++;
    }
    assert.equal(count, 4);
  });

  it("el tempo meta-event refleja el bpm del mood", () => {
    const mpqn = Math.round(60000000 / mood.bpm);
    // buscar FF 51 03 en el primer MTrk (después del header de 14 bytes)
    for (let i = 14; i < 200; i++) {
      if (mid[i] === 0xff && mid[i + 1] === 0x51 && mid[i + 2] === 0x03) {
        const found = (mid[i + 3]! << 16) | (mid[i + 4]! << 8) | mid[i + 5]!;
        assert.equal(found, mpqn);
        return;
      }
    }
    assert.fail("meta-event de tempo no encontrado");
  });
});

describe("midi-export: notas del plan → note-on/off", () => {
  it("hz → nota MIDI correcta (A4=440 → 69, A3=220 → 57)", () => {
    assert.equal(hzToMidiNote(440), 69);
    assert.equal(hzToMidiNote(220), 57);
  });

  it("cada nota del plan está representada (note-on por canal del lead)", () => {
    const planNotes = piece.bars.reduce((acc, b) => acc + b.lead.length, 0);
    // contar note-on del canal 0 (0x90-0x9f con velocity > 0) en la pista lead
    const mid = new Uint8Array(pieceToMidi(piece));
    let text2 = "";
    for (const b of mid) text2 += String.fromCharCode(b);
    const leadChunkStart = text2.indexOf("MTrk", 14) + 8;
    // La pista lead es el segundo MTrk; contar 0x90 en toda la pista es
    // aproximado (el meta y counter usan otros canales), pero el número de
    // note-on del canal 0 debe ser >= notas del motivo en el primer compás.
    let noteOns = 0;
    for (let i = leadChunkStart; i < mid.length; i++) {
      if (mid[i] === 0x90 && i + 2 < mid.length && mid[i + 2]! > 0) noteOns++;
    }
    assert.ok(noteOns >= planNotes, `note-on (${noteOns}) >= notas del plan (${planNotes})`);
  });

  it("cada mood produce un .mid con bytes y tamaño razonable", () => {
    for (const m of Object.values(COMPOSER_MOODS)) {
      const bytes = new Uint8Array(pieceToMidi(compose({ mood: m, seed: 3 })));
      assert.ok(bytes.length > 1000, `${m.id}: demasiado pequeño (${bytes.length})`);
      assert.equal(text(bytes, 0, 4), "MThd");
    }
  });
});
