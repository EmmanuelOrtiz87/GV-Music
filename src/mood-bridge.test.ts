/**
 * CONTRATESTS del mood bridge (slice 4, GB-20261107).
 *
 * La regla de oro (absorbida de gentle-stream): la IA NUNCA inyecta notas —
 * solo elige entre moods acotados. Estos tests verifican que:
 *   - parseMoodAnswer rechaza TODO lo que no sea un mood válido (el modelo
 *     puede alucinar "epic" o inventar géneros: no pasa).
 *   - askMoodOllama NUNCA lanza: ollama caído / 500 / respuesta basura → null
 *     (la música sigue; el llamador cae al fallback determinista).
 *
 * Corre con: node --import tsx --test src/mood-bridge.test.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  askMoodOllama,
  buildMoodPrompt,
  DEFAULT_OLLAMA,
  fallbackMood,
  parseMoodAnswer,
} from "./mood-bridge.js";

describe("mood-bridge: parseMoodAnswer (la IA no inyecta nada fuera del catálogo)", () => {
  it("acepta la respuesta JSON limpia del modelo", () => {
    assert.equal(parseMoodAnswer('{"mood": "calma"}'), "calma");
  });

  it("tolera ruido alrededor (texto, comillas, mayúsculas)", () => {
    assert.equal(parseMoodAnswer('Claro! {"mood": "VIAJE"} — acá va.'), "viaje");
    assert.equal(parseMoodAnswer("mood: melancolia"), "melancolia");
  });

  it("NEGATIVO: un mood alucinado NO pasa (devuelve null, nunca inventa)", () => {
    assert.equal(parseMoodAnswer('{"mood": "epic"}'), null);
    assert.equal(parseMoodAnswer('{"mood": "techno"}'), null);
    assert.equal(parseMoodAnswer('{"genre": "dubstep"}'), null);
    assert.equal(parseMoodAnswer(""), null);
  });
});

describe("mood-bridge: askMoodOllama (ollama caído = sin humo, sin throw)", () => {
  function fakeFetch(status: number, body: unknown): typeof fetch {
    return (async () =>
      new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  }

  it("POSITIVO: 200 con respuesta válida → mood correlacionado", async () => {
    const got = await askMoodOllama(
      "noche de lluvia",
      DEFAULT_OLLAMA,
      fakeFetch(200, { response: '{"mood": "melancolia"}' }),
    );
    assert.equal(got, "melancolia");
  });

  it("NEGATIVO: 500 → null (sin throw)", async () => {
    const got = await askMoodOllama("fiesta", DEFAULT_OLLAMA, fakeFetch(500, {}));
    assert.equal(got, null);
  });

  it("NEGATIVO: el modelo responde basura → null (no mood inventado)", async () => {
    const got = await askMoodOllama(
      "fiesta",
      DEFAULT_OLLAMA,
      fakeFetch(200, { response: "hago un dubstep épico!!!" }),
    );
    assert.equal(got, null);
  });

  it("NEGATIVO: conexión rechazada (ollama caído) → null sin throw", async () => {
    const failing = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const got = await askMoodOllama("calma profunda", DEFAULT_OLLAMA, failing);
    assert.equal(got, null);
  });
});

describe("mood-bridge: fallback determinista", () => {
  it("el mismo texto SIEMPRE cae en el mismo mood (local-first sin IA)", () => {
    assert.equal(fallbackMood("noche de truenos"), fallbackMood("noche de truenos"));
    assert.equal(
      ["focus", "energia", "calma", "melancolia", "viaje"].includes(fallbackMood("x")),
      true,
    );
  });

  it("el prompt pide JSON de una línea y nombra solo los moods válidos", () => {
    const p = buildMoodPrompt("triste y nublado");
    assert.ok(p.includes("melancolia"));
    assert.ok(p.includes('{"mood": "<id>"}'));
    assert.ok(!p.includes("dubstep"));
  });
});
