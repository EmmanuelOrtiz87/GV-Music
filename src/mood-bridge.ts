/**
 * Mood bridge (slice 4, GB-20261107): lenguaje natural → mood del compositor
 * vía ollama LOCAL (0 tokens de API). La IA solo ELIGE entre los moods
 * sembrados del composer — parámetros acotados, nunca inyecta notas (regla
 * absorbida de gentle-stream).
 *
 * Contratos (testeables sin red ni modelo):
 *   - parseMoodAnswer: acepta la respuesta del modelo SOLO si nombra un mood
 *     válido (tolerante a mayúsculas, comillas, texto alrededor); si no,
 *     devuelve null (el llamador elige al azar — el error no rompe la música).
 *   - askMoodOllama: POST /api/generate (stream:false), num_predict acotado;
 *     cualquier fallo de transporte → null (ollama caído = sin humo).
 *
 * Uso: node --import tsx (browser: fetch nativo). Fallback local-first: si
 * ollama no está, la UI sugiere un mood al azar sin pedir nada a nadie.
 */

export interface OllamaConfig {
  /** Default http://127.0.0.1:11434. */
  baseUrl: string;
  /** Modelo local (el activo del stack: ollama/qwen2.5-coder:14b). */
  model: string;
  timeoutMs?: number;
  /** LM Studio de reserva (default http://127.0.0.1:1234). */
  lmStudioBaseUrl?: string;
  /** Modelo cargado en LM Studio (default prism-ml/bonsai-27b). */
  lmStudioModel?: string;
}

export const DEFAULT_OLLAMA: OllamaConfig = {
  baseUrl: "http://127.0.0.1:11434",
  model: "qwen2.5-coder:14b",
  timeoutMs: 60_000,
  lmStudioBaseUrl: "http://127.0.0.1:1234",
  lmStudioModel: "prism-ml/bonsai-27b",
};

/** Los moods que el modelo puede elegir (misma lista que la UI). */
const COMPOSER_MOOD_IDS = ["focus", "energia", "calma", "melancolia", "viaje", "fiesta"] as const;
export type ComposerMoodId = (typeof COMPOSER_MOOD_IDS)[number];

function isComposerMoodId(value: string): value is ComposerMoodId {
  return (COMPOSER_MOOD_IDS as readonly string[]).includes(value);
}

/**
 * Extrae el moodId de la respuesta del modelo. Tolerante a ruido (comillas,
 * mayúsculas, líneas extra) — pero NUNCA acepta un mood inexistente.
 */
export function parseMoodAnswer(answer: string): ComposerMoodId | null {
  const m = /(?:mood|"mood"|mood_id)\s*[:=]?\s*["']?([a-z_]+)/iu.exec(answer);
  const candidate = (m?.[1] ?? answer).toLowerCase().replace(/[^a-z_]/g, "");
  return isComposerMoodId(candidate) ? candidate : null;
}

/** Prompt del traductor de mood: elige y responde una línea, nada más. */
export function buildMoodPrompt(userMood: string): string {
  const list = COMPOSER_MOOD_IDS.join(", ");
  return [
    "Sos el traductor de moods de un compositor musical.",
    `Elegi exactamente UNO de estos moods: ${list}.`,
    `Como se siente esto: "${userMood}"`,
    'Respondé solo una linea: {"mood": "<id>"}. Sin explicaciones.',
  ].join("\n");
}

/** Un intento contra ollama (formato /api/generate). */
async function askOllamaOnce(
  userMood: string,
  config: OllamaConfig,
  fetchImpl: typeof fetch,
): Promise<ComposerMoodId | null> {
  try {
    const res = await fetchImpl(`${config.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(config.timeoutMs ?? 60_000),
      body: JSON.stringify({
        model: config.model,
        prompt: buildMoodPrompt(userMood),
        stream: false,
        options: { num_predict: 24, temperature: 0.4 },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return parseMoodAnswer(data.response ?? "");
  } catch {
    return null;
  }
}

/** Un intento contra LM Studio (formato OpenAI /v1/chat/completions). */
async function askLmStudioOnce(
  userMood: string,
  config: OllamaConfig,
  fetchImpl: typeof fetch,
): Promise<ComposerMoodId | null> {
  try {
    const res = await fetchImpl(`${config.lmStudioBaseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(config.timeoutMs ?? 60_000),
      body: JSON.stringify({
        model: config.lmStudioModel ?? "prism-ml/bonsai-27b",
        messages: [{ role: "user", content: buildMoodPrompt(userMood) }],
        max_tokens: 48,
        temperature: 0.4,
        stream: false,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return parseMoodAnswer(data.choices?.[0]?.message?.content ?? "");
  } catch {
    return null;
  }
}

/**
 * Pregunta al primero de los servidores locales que responda: ollama
 * (11434) y, si no, LM Studio (1234) — el owner usa ambos y pidió que el
 * stack tome "cualquiera de los dos". Devuelve null si ninguno responde.
 */
export async function askMoodOllama(
  userMood: string,
  config: OllamaConfig = DEFAULT_OLLAMA,
  fetchImpl: typeof fetch = fetch,
): Promise<ComposerMoodId | null> {
  return (await askMoodLocal(userMood, config, fetchImpl))?.moodId ?? null;
}

/** Igual que askMoodOllama pero reporta QUÉ servidor respondió (visibilidad). */
export async function askMoodLocal(
  userMood: string,
  config: OllamaConfig = DEFAULT_OLLAMA,
  fetchImpl: typeof fetch = fetch,
): Promise<{ moodId: ComposerMoodId; via: "ollama" | "lm-studio" } | null> {
  const viaOllama = await askOllamaOnce(userMood, config, fetchImpl);
  if (viaOllama) return { moodId: viaOllama, via: "ollama" };
  const viaLm = await askLmStudioOnce(userMood, config, fetchImpl);
  if (viaLm) return { moodId: viaLm, via: "lm-studio" };
  return null;
}

/**
 * Modo adaptativo (Endel-style, 100% local): el mood por HORA DEL DÍA.
 * Función pura — el llamador decide cuándo consultarla.
 */
export function adaptiveMood(hour: number): ComposerMoodId {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 12 && h < 15) return "fiesta"; // mediodía: energía compartida
  if (h >= 6 && h < 12) return "energia"; // mañana: arrancar
  if (h >= 12 && h < 17) return "viaje"; // tarde: movimiento
  if (h >= 17 && h < 21) return "focus"; // atardecer: concentración
  if (h >= 21) return "calma"; // noche: bajar revoluciones
  return "melancolia"; // madrugada: introspeccion profunda
}

/** Mood de reserva cuando ni ollama ni el parseo ayudan (determinista por texto). */
export function fallbackMood(userMood: string): ComposerMoodId {
  let h = 0;
  for (const ch of userMood) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COMPOSER_MOOD_IDS[h % COMPOSER_MOOD_IDS.length]!;
}
