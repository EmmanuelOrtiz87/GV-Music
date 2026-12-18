import assert from "node:assert/strict";
import test from "node:test";

import {
  effectiveInstrumentLevel,
  INSTRUMENT_MIX,
  INSTRUMENTS,
  mixProfileFor,
  padDuckFor,
  type InstrumentId,
} from "./instruments.js";

test("cada voz tiene perfil de mezcla", () => {
  for (const inst of INSTRUMENTS) {
    const profile = INSTRUMENT_MIX[inst.id];
    assert.ok(profile, `falta el perfil de ${inst.id}`);
    assert.ok(profile.level > 0 && profile.level <= 1, `nivel invalido en ${inst.id}`);
    assert.ok(profile.filterHz >= 1000, `filtro invalido en ${inst.id}`);
    assert.ok(profile.padDuck > 0 && profile.padDuck <= 1, `ducking invalido en ${inst.id}`);
  }
});

test("el perfil NO es generico: cada voz suena distinta", () => {
  const levels = new Set(Object.values(INSTRUMENT_MIX).map((p) => p.level));
  const filters = new Set(Object.values(INSTRUMENT_MIX).map((p) => p.filterHz));
  assert.ok(levels.size >= 3, "los niveles son todos iguales");
  assert.ok(filters.size >= 4, "los filtros son todos iguales");
});

test("la bateria se escucha mas que el pad y el violín menos", () => {
  assert.ok(INSTRUMENT_MIX.drums.level > INSTRUMENT_MIX.violin.level);
  // La bateria necesita brillo (percusion) y el pad puede bajar mas.
  assert.ok(INSTRUMENT_MIX.drums.filterHz > INSTRUMENT_MIX.guitar.filterHz);
});

test("sin instrumento el pad queda intacto (ducking = 1)", () => {
  assert.equal(padDuckFor(null), 1);
  assert.equal(padDuckFor(undefined), 1);
  assert.equal(mixProfileFor(null), null);
});

test("con instrumento el pad baja (ducking < 1) para que la voz se escuche", () => {
  for (const inst of INSTRUMENTS) {
    const duck = padDuckFor(inst.id);
    assert.ok(duck < 1, `${inst.id} deberia bajar el pad`);
    assert.ok(duck >= 0.4, `${inst.id} baja el pad de mas`);
  }
});

test("el nivel efectivo = perfil × ajuste manual, acotado a 0..150%", () => {
  const profile = INSTRUMENT_MIX.flute;
  assert.equal(effectiveInstrumentLevel("flute", 1), profile.level);
  assert.equal(effectiveInstrumentLevel("flute", 0.5), profile.level * 0.5);
  assert.equal(effectiveInstrumentLevel("flute", 2), profile.level * 1.5, "el ajuste se acota a 150%");
  assert.equal(effectiveInstrumentLevel("flute", -1), 0, "el ajuste no puede ser negativo");
  assert.equal(effectiveInstrumentLevel(null, 1), 0, "sin instrumento no hay bus de voz");
});

test("mixProfileFor devuelve el perfil de la voz o null", () => {
  assert.equal(mixProfileFor("piano" as InstrumentId)?.level, INSTRUMENT_MIX.piano.level);
  assert.equal(mixProfileFor(null), null);
});
