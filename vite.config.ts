import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const localEnvPath = resolve(process.cwd(), ".env.local");
function localEnvValue(name: string): string {
  try {
    const line = readFileSync(localEnvPath, "utf8").split(/\r?\n/u).find((entry) => entry.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim().replace(/^['"]|['"]$/gu, "") ?? "";
  } catch {
    return "";
  }
}

function redactSecret(value: string): string {
  if (!value) return "";
  return value.length <= 8 ? "****" : `${value.slice(0, 4)}****${value.slice(-4)}`;
}

function writeLocalEnvValue(name: string, value: string): void {
  const existing = (() => {
    try {
      return readFileSync(localEnvPath, "utf8").split(/\r?\n/u);
    } catch {
      return [];
    }
  })().filter((line) => line && !line.startsWith(`${name}=`));
  if (value) existing.push(`${name}=${value}`);
  writeFileSync(localEnvPath, existing.length ? `${existing.join("\n")}\n` : "", { encoding: "utf8", mode: 0o600 });
}

let epidemicApiKey = process.env.EPIDEMIC_SOUND_API_KEY?.trim() || localEnvValue("EPIDEMIC_SOUND_API_KEY");
let youtubeApiKey = process.env.YOUTUBE_DATA_API_KEY?.trim() || localEnvValue("YOUTUBE_DATA_API_KEY");

function epidemicProxy(): Plugin {
  return {
    name: "gv-music-epidemic-proxy",
    configureServer(server) {
      server.middlewares.use("/api/provider-config", async (request, response) => {
        response.setHeader("Content-Type", "application/json");
        const url = new URL(request.url ?? "", "http://127.0.0.1");
        const provider = url.searchParams.get("provider");
        if (provider !== "epidemic" && provider !== "youtube") {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: "provider inválido" }));
          return;
        }
        const value = provider === "epidemic" ? epidemicApiKey : youtubeApiKey;
        const persistence = "env-local";
        if (request.method === "GET") {
          response.end(JSON.stringify({
            configured: Boolean(value),
            masked: redactSecret(value),
            ...(url.searchParams.get("reveal") === "1" ? { value } : {}),
            persistence,
          }));
          return;
        }
        if (request.method === "DELETE") {
          try {
            if (provider === "epidemic") {
              epidemicApiKey = "";
              writeLocalEnvValue("EPIDEMIC_SOUND_API_KEY", "");
            } else {
              youtubeApiKey = "";
              writeLocalEnvValue("YOUTUBE_DATA_API_KEY", "");
            }
            response.end(JSON.stringify({ configured: false, persistence }));
          } catch (error) {
            response.statusCode = 500;
            response.end(JSON.stringify({ error: error instanceof Error ? error.message : "No se pudo eliminar la configuración" }));
          }
          return;
        }
        response.statusCode = 405;
        response.end(JSON.stringify({ error: "method not allowed" }));
      });

      server.middlewares.use("/api/epidemic/configure", async (request, response) => {
        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end();
          return;
        }
        let body = "";
        request.on("data", (chunk: Buffer) => { body += chunk.toString("utf8"); });
        request.on("end", () => {
          try {
            const parsed = JSON.parse(body) as { apiKey?: unknown };
            if (typeof parsed.apiKey !== "string" || !parsed.apiKey.trim()) {
              response.statusCode = 400;
              response.end(JSON.stringify({ error: "apiKey is required" }));
              return;
            }
            if (!parsed.apiKey.trim().startsWith("epidemic_live_")) {
              response.statusCode = 400;
              response.end(JSON.stringify({
                error: "La clave no parece una API key del Developer Portal. Debe comenzar por epidemic_live_.",
              }));
              return;
            }
            epidemicApiKey = parsed.apiKey.trim();
            try {
              writeLocalEnvValue("EPIDEMIC_SOUND_API_KEY", epidemicApiKey);
            } catch (error) {
              response.statusCode = 500;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({
                error: `No se pudo guardar la API key localmente: ${error instanceof Error ? error.message : "error desconocido"}`,
              }));
              return;
            }
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ configured: true, persisted: true }));
          } catch {
            response.statusCode = 400;
            response.end(JSON.stringify({ error: "invalid JSON" }));
          }
        });
      });

      server.middlewares.use("/api/epidemic/search", async (request, response) => {
        if (request.method !== "GET") {
          response.statusCode = 405;
          response.end();
          return;
        }
        await proxyEpidemicRequest(request.url ?? "", response, "/v0/tracks/search");
      });

      const epidemicStream = async (request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse<import("node:http").IncomingMessage>) => {
        if (request.method !== "GET") {
          response.statusCode = 405;
          response.end();
          return;
        }
        const trackId = (request.url ?? "").split("?")[0].split("/").filter(Boolean).at(-1);
        if (!trackId || !/^[A-Za-z0-9_-]+$/u.test(trackId)) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: "invalid track id" }));
          return;
        }
        await proxyEpidemicRequest("", response, `/v0/tracks/${encodeURIComponent(trackId)}/stream`);
      };
      server.middlewares.use("/api/epidemic/stream", epidemicStream);
      // Backward-compatible alias for older clients.
      server.middlewares.use("/api/epidemic/download", epidemicStream);

      server.middlewares.use("/api/youtube/configure", async (request, response) => {
        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end();
          return;
        }
        let body = "";
        request.on("data", (chunk: Buffer) => { body += chunk.toString("utf8"); });
        request.on("end", () => {
          try {
            const parsed = JSON.parse(body) as { apiKey?: unknown };
            if (typeof parsed.apiKey !== "string" || parsed.apiKey.trim().length < 20) {
              response.statusCode = 400;
              response.end(JSON.stringify({ error: "La API key de Google parece incompleta." }));
              return;
            }
            youtubeApiKey = parsed.apiKey.trim();
            try {
              writeLocalEnvValue("YOUTUBE_DATA_API_KEY", youtubeApiKey);
            } catch (error) {
              response.statusCode = 500;
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ error: `No se pudo guardar la configuración local: ${error instanceof Error ? error.message : "error desconocido"}` }));
              return;
            }
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify({ configured: true, persisted: true }));
          } catch {
            response.statusCode = 400;
            response.end(JSON.stringify({ error: "invalid JSON" }));
          }
        });
      });

      server.middlewares.use("/api/youtube/search", async (request, response) => {
        if (!youtubeApiKey) {
          response.statusCode = 401;
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify({ error: "Configura una API key de Google Cloud para YouTube Data API v3." }));
          return;
        }
        const url = new URL(request.url ?? "", "http://localhost");
        const term = url.searchParams.get("term")?.trim() ?? "";
        if (!term) {
          response.statusCode = 400;
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify({ error: "Indica un término de búsqueda." }));
          return;
        }
        const params = new URLSearchParams({
          part: "snippet",
          type: "video",
          maxResults: "24",
          q: term,
          key: youtubeApiKey,
        });
        const referer = request.headers.referer?.startsWith("http://127.0.0.1:1420/")
          || request.headers.referer?.startsWith("http://localhost:1420/")
          ? request.headers.referer
          : "http://127.0.0.1:1420/";
        const upstream = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
          headers: { Referer: referer },
        });
        response.statusCode = upstream.status;
        response.setHeader("Content-Type", "application/json");
        const body = await upstream.text();
        if (!upstream.ok) {
          let error = `YouTube Data API respondió ${upstream.status}.`;
          try {
            const payload = JSON.parse(body) as { error?: { errors?: Array<{ reason?: string }>; message?: string } };
            const reason = payload.error?.errors?.[0]?.reason;
            if (reason === "quotaExceeded") error = "Se agotó la cuota diaria de YouTube Data API.";
            else if (reason === "keyInvalid") error = "La API key de Google Cloud no es válida.";
            else if (reason === "accessNotConfigured") error = "Habilita YouTube Data API v3 en el proyecto de Google Cloud.";
            else if (payload.error?.message) error = payload.error.message;
            if (reason === "ipRefererBlocked" || /referer/i.test(payload.error?.message ?? "")) {
              error = "Google bloqueó el referer. En Credenciales, añade http://127.0.0.1:1420/* y http://localhost:1420/*, o usa restricción por API sin restricción HTTP para este proxy local.";
            }
          } catch {
            // Keep the HTTP status when Google returns a non-JSON response.
          }
          response.end(JSON.stringify({ error }));
          return;
        }
        response.end(body);
      });
    },
  };
}

async function proxyEpidemicRequest(
  requestUrl: string,
  response: import("node:http").ServerResponse<import("node:http").IncomingMessage>,
  path: string,
): Promise<void> {
  if (!epidemicApiKey) {
    response.statusCode = 401;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ error: "EPIDEMIC_SOUND_API_KEY is not configured in the local proxy" }));
    return;
  }
  const query = requestUrl.includes("?") ? requestUrl.slice(requestUrl.indexOf("?")) : "";
  const upstream = await fetch(`https://partner-content-api.epidemicsound.com${path}${query}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${epidemicApiKey}` },
  });
  response.statusCode = upstream.status;
  response.setHeader("Content-Type", upstream.headers.get("content-type") ?? "application/json");
  const upstreamBody = await upstream.text();
  if (upstream.status === 401) {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({
      error: "Epidemic Sound rechazó la API key. Verifica que sea una clave epidemic_live_ del Developer Portal con Partner API habilitado.",
    }));
    return;
  }
  response.end(upstreamBody);
}

export default defineConfig({
  clearScreen: false,
  plugins: [epidemicProxy()],
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
  },
});
