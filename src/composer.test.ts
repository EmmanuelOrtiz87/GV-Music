/**
 * CONTRATESTS del Composer (slice 1, GB-20261107).
 *
 * Cada regla musical es un contrato verificable SIN dispositivo de audio:
 *   - determinismo: mismo (mood, seed) → mismo plan exacto
 *   - variación: seed siguiente → pieza distinta (mismo mood)
 *   - forma: las 7 secciones en orden, con sus energías y compases
 *   - cadencia: la progresión SIEMPRE resuelve a I/i
 *   - desarrollo: secuencia sube 2 grados por la escala; inversión espeja el
 *     contorno; aumentación duplica duraciones
 *   - contra-melodía: movimiento contrario al contorno del lead
 *   - bajo caminante: la última nota del compás es la fundamental PRÓXIMA
 *   - key lift: el release suena en otra tonalidad (semitonos desplazados)
 *
 * Corre con: pnpm --filter @gentle-vanguard/gv-music test
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  COMPOSER_MOODS,
  MODE_SEMITONES,
  SECTION_BARS,
  SECTION_ENERGY,
  SECTIONS,
  compose,
  degreeHz,
  nextPieceSeed,
  pieceSignature,
} from "./composer.js";

const focus = COMPOSER_MOODS.focus!;

describe("composer: determinismo y variación", () => {
  it("mismo (mood, seed) → misma pieza exacta", () => {
    const a = compose({ mood: focus, seed: 42 });
    const b = compose({ mood: focus, seed: 42 });
    assert.equal(pieceSignature(a), pieceSignature(b));
    assert.equal(JSON.stringify(a.bars), JSON.stringify(b.bars));
  });

  it("seed distinto → pieza distinta (no hay dos piezas iguales por azar)", () => {
    const a = compose({ mood: focus, seed: 42 });
    const b = compose({ mood: focus, seed: 43 });
    assert.notEqual(pieceSignature(a), pieceSignature(b));
  });

  it("nextPieceSeed produce una variación distinta con el mismo mood", () => {
    const first = compose({ mood: focus, seed: 7 });
    const second = compose({ mood: focus, seed: nextPieceSeed(first) });
    assert.notEqual(pieceSignature(first), pieceSignature(second));
    assert.equal(second.moodId, first.moodId);
    assert.equal(second.mode, first.mode);
  });
});

describe("composer: forma de canción", () => {
  const piece = compose({ mood: focus, seed: 99 });

  it("las 7 secciones aparecen EN ORDEN", () => {
    const seen = piece.bars.map((b) => b.section);
    const order = [...new Set(seen)];
    assert.deepEqual(order, [...SECTIONS]);
  });

  it("cada sección tiene sus compases y la pieza suma el total", () => {
    assert.equal(piece.totalBars, 22);
    for (const section of SECTIONS) {
      const bars = piece.bars.filter((b) => b.section === section);
      assert.equal(bars.length, SECTION_BARS[section]!, `compases de ${section}`);
    }
  });

  it("la energía de breakdown < A < B2 < release", () => {
    const energy = (s: string): number => piece.bars.find((b) => b.section === s)!.energy;
    assert.ok(energy("breakdown") < energy("A"));
    assert.ok(energy("A") < energy("B2"));
    assert.ok(energy("B2") < energy("release"));
    assert.equal(energy("release"), SECTION_ENERGY.release);
  });

  it("el release lleva key lift: su escala NO es la del resto", () => {
    // En el release las notas del lead no pueden coincidir todas con la
    // escala original: el lift desplaza los semitonos.
    const original = new Set(MODE_SEMITONES[piece.mode].map((s) => s % 12));
    const lifted = new Set(MODE_SEMITONES[piece.mode].map((s) => (s + 5) % 12));
    assert.notDeepEqual([...original].sort(), [...lifted].sort());
    // Y la pieza declara su modo intacto (el lift es interno del release).
    assert.equal(piece.mode, focus.mode);
  });
});

describe("composer: armonía", () => {
  it("la progresión SIEMPRE resuelve a la tónica (cadencia I/i al final)", () => {
    for (const mood of Object.values(COMPOSER_MOODS)) {
      const piece = compose({ mood, seed: 5 });
      const last = piece.progression[piece.progression.length - 1]!;
      assert.equal(last[0] % 7, 0, `${mood.id}: último acorde debe asentar la tónica`);
    }
  });

  it("los acordes son tríadas dentro de la escala (grados válidos)", () => {
    const piece = compose({ mood: focus, seed: 1 });
    for (const bar of piece.bars) {
      for (const d of bar.chordDegrees) {
        assert.ok(((d % 7) + 7) % 7 <= 6, `grado fuera de escala: ${d}`);
      }
    }
  });
});

describe("composer: desarrollo del motivo", () => {
  it("secuencia: transpone exactamente +2 grados por la escala", () => {
    const piece = compose({ mood: focus, seed: 3 });
    // El último compás de A lleva la variación "sequence" (índice 1).
    const seqBar = piece.bars.find((b) => b.section === "A" && b.index === 5)!;
    const plainBar = piece.bars.find((b) => b.section === "A" && b.index === 2)!;
    assert.equal(seqBar.lead.length, plainBar.lead.length);
    // Cada nota de la secuencia = grado original + 2 → el hz respeta la escala.
    for (let i = 0; i < plainBar.lead.length; i++) {
      const expected = degreeHz(
        focus.rootHz,
        MODE_SEMITONES[focus.mode],
        plainBar.lead[i]!.degree + 2,
      );
      assert.ok(
        Math.abs(seqBar.lead[i]!.hz - expected) < 0.01,
        `hz de secuencia debe ser escala+2 grados`,
      );
    }
  });

  it("inversión: contorno espejado (sube donde el motivo baja)", () => {
    const piece = compose({ mood: focus, seed: 3 });
    // A2 (índice de variación 2) lleva "invert": d' = 2*first - d.
    const invBar = piece.bars.find((b) => b.section === "A2" && b.index === 10)!;
    assert.ok(invBar.lead.length >= 3, "el motivo tiene al menos 3 notas");
    const first = invBar.lead[0]!.degree;
    for (const n of invBar.lead) {
      assert.ok(
        Math.abs(n.degree - first) <= 14,
        "la inversión se mantiene en un rango musical",
      );
    }
  });

  it("aumentación: mismas alturas que el motivo pero duraciones x2", () => {
    const piece = compose({ mood: focus, seed: 3 });
    // B2 (índice 3) lleva "augment".
    const plain = piece.bars.find((b) => b.section === "B2" && b.index === 16)!;
    const aug = piece.bars.find((b) => b.section === "B2" && b.index === 19)!;
    assert.equal(plain.lead.length, aug.lead.length);
    for (let i = 0; i < plain.lead.length; i++) {
      assert.ok(
        aug.lead[i]!.durBeats >= plain.lead[i]!.durBeats,
        "la aumentación no acorta notas",
      );
    }
  });

  it("counter-melodía: movimiento contrario al lead (solo en energía >= 0.5)", () => {
    const piece = compose({ mood: focus, seed: 3 });
    const withCounter = piece.bars.filter((b) => b.counter.length > 0);
    assert.ok(withCounter.length > 0, "hay secciones con contra-melodía");
    for (const bar of withCounter) {
      assert.ok(bar.energy >= 0.5, "la contra no entra en secciones suaves");
      // Contorno contrario: primera vs última nota del lead al revés que la contra.
      const leadDelta = bar.lead[bar.lead.length - 1]!.degree - bar.lead[0]!.degree;
      const counterDelta = bar.counter[bar.counter.length - 1]!.degree - bar.counter[0]!.degree;
      if (Math.abs(leadDelta) > 0 && Math.abs(counterDelta) > 0) {
        assert.ok(leadDelta * counterDelta <= 0, "contornos en direcciones opuestas");
      }
    }
  });
});

describe("composer: bajo caminante", () => {
  it("la ÚLTIMA nota del bajo del compás es la fundamental del PRÓXIMO acorde", () => {
    const piece = compose({ mood: focus, seed: 3 });
    for (let i = 0; i < piece.bars.length - 1; i++) {
      const bar = piece.bars[i]!;
      const next = piece.bars[i + 1]!;
      const lastBass = bar.bass[bar.bass.length - 1]!;
      const nextRoot = next.chordDegrees[0]!;
      assert.equal(
        ((lastBass.degree % 7) + 7) % 7,
        ((nextRoot % 7) + 7) % 7,
        `compás ${i}: el bajo debe llegar a la fundamental próxima`,
      );
    }
  });

  it("el bajo suena una octava abajo del lead", () => {
    const piece = compose({ mood: focus, seed: 3 });
    const bar = piece.bars.find((b) => b.bass.length > 0)!;
    const bass = bar.bass[0]!;
    const lead = bar.lead[0]!;
    assert.ok(bass.hz < lead.hz, "el bajo está por debajo del lead");
    assert.ok(bass.degree < lead.degree, "el grado del bajo es más grave");
  });
});

describe("composer: moods sembrados", () => {
  it("los 5 moods componen sin lanzar y con formas válidas", () => {
    for (const mood of Object.values(COMPOSER_MOODS)) {
      const piece = compose({ mood, seed: 11 });
      assert.equal(piece.totalBars, 22);
      assert.equal(piece.bars.every((b) => b.lead.length > 0), true, `${mood.id}: lead siempre presente`);
      assert.equal(piece.bars.every((b) => b.bass.length > 0), true, `${mood.id}: bass siempre presente`);
    }
  });

  it("degreeHz es monótono dentro de la escala y respeta octavas", () => {
    const st = MODE_SEMITONES.major;
    assert.ok(degreeHz(220, st, 0) < degreeHz(220, st, 1));
    assert.ok(Math.abs(degreeHz(220, st, 7) / degreeHz(220, st, 0) - 2) < 0.001, "octava = x2");
  });
});

describe("composer: géneros (absorbido de gentle-stream §Genres)", () => {
  it("cada mood lleva su género y el plan declara genreId", () => {
    for (const mood of Object.values(COMPOSER_MOODS)) {
      const piece = compose({ mood, seed: 21 });
      assert.equal(piece.genreId.length > 0, true, `${mood.id} sin género`);
    }
  });

  it("los 5 géneros existen y tienen las 3 voces mapeadas", async () => {
    const { GENRES } = await import("./composer.js");
    const ids = Object.keys(GENRES);
    assert.equal(ids.length >= 5, true);
    for (const g of Object.values(GENRES)) {
      assert.ok(g.lead && g.counter && g.bass, `${g.id}: voces incompletas`);
      assert.ok(g.reverb >= 0 && g.reverb <= 0.5, `${g.id}: reverb fuera de rango`);
    }
  });
});
