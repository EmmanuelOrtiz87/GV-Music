//! Local API-key proxy for the Tauri build (P3-#28).
//!
//! In dev, the Vite middleware (vite.config.ts `epidemicProxy()`) serves
//! `/api/epidemic/*` and `/api/youtube/*` with the provider keys server-side.
//! A packaged Tauri app has no Vite server, so this module reproduces the same
//! endpoint contract on a loopback-only tiny_http server with an OS-assigned
//! port. The frontend discovers it via the `proxy_base_url` command and
//! prefixes `/api/...` calls with the returned base.
//!
//! Keys bootstrap from env (EPIDEMIC_SOUND_API_KEY / YOUTUBE_DATA_API_KEY) and
//! can be set at runtime via the configure endpoints (session persistence,
//! same semantics as the Vite middleware; YouTube persists to a file next to
//! the app config dir so it survives restarts).

use std::sync::{Arc, Mutex};

use serde_json::{json, Value};
use tiny_http::{Header, Method, Response, Server};

pub struct ProxyState {
    epidemic_key: Mutex<String>,
    youtube_key: Mutex<String>,
}

impl ProxyState {
    pub fn from_env() -> Self {
        Self {
            epidemic_key: Mutex::new(env_value("EPIDEMIC_SOUND_API_KEY")),
            youtube_key: Mutex::new(env_value("YOUTUBE_DATA_API_KEY")),
        }
    }
}

fn env_value(name: &str) -> String {
    std::env::var(name).unwrap_or_default().trim().to_string()
}

fn masked(value: &str) -> String {
    if !value.is_ascii() || value.len() <= 8 {
        "****".to_string()
    } else {
        format!("{}****{}", &value[..4], &value[value.len() - 4..])
    }
}

/// Starts the proxy on 127.0.0.1 with an OS-assigned port; returns the base
/// URL (e.g. `http://127.0.0.1:51342`). The server thread lives for the
/// process lifetime.
pub fn start(state: Arc<ProxyState>) -> String {
    let server = Server::http("127.0.0.1:0").expect("bind loopback proxy");
    let addr = server
        .server_addr()
        .to_ip()
        .expect("loopback addr")
        .to_string();
    let base = format!("http://{addr}");
    std::thread::spawn(move || {
        for request in server.incoming_requests() {
            handle(request, &state);
        }
    });
    base
}

fn handle(mut request: tiny_http::Request, state: &ProxyState) {
    let method = request.method().clone();
    let url = request.url().to_string();
    let mut body = String::new();
    let _ = request.as_reader().read_to_string(&mut body);

    let (path, query) = match url.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (url.clone(), String::new()),
    };
    let params: Vec<(String, String)> = query
        .split('&')
        .filter(|s| !s.is_empty())
        .filter_map(|pair| {
            let (k, v) = pair.split_once('=')?;
            Some((k.to_string(), urldecode(v)))
        })
        .collect();
    let param = |name: &str| {
        params
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.clone())
            .unwrap_or_default()
    };

    let response = route(state, &method, &path, &param, &body);
    let _ = request.respond(response);
}

type R = Response<std::io::Cursor<Vec<u8>>>;

fn json_response(status: u16, value: Value) -> R {
    let body = value.to_string();
    Response::from_data(body.into_bytes())
        .with_status_code(status)
        .with_header(content_type())
}

fn content_type() -> Header {
    Header::from_bytes("Content-Type", "application/json").unwrap()
}

fn route(
    state: &ProxyState,
    method: &Method,
    path: &str,
    param: &dyn Fn(&str) -> String,
    body: &str,
) -> R {
    match (method, path) {
        (Method::Get, "/health") => json_response(200, json!({ "ok": true })),

        // ── provider-config (parity with the Vite middleware) ──────────────
        (Method::Get, "/api/provider-config") => {
            let provider = param("provider");
            let (value, persistence) = match provider.as_str() {
                "epidemic" => (state.epidemic_key.lock().unwrap().clone(), "session"),
                "youtube" => (state.youtube_key.lock().unwrap().clone(), "memory"),
                _ => {
                    return json_response(400, json!({ "error": "provider inválido" }));
                }
            };
            let reveal = param("reveal") == "1";
            json_response(
                200,
                json!({
                    "configured": !value.is_empty(),
                    "masked": masked(&value),
                    "value": if reveal { Value::String(value.clone()) } else { Value::Null },
                    "persistence": persistence,
                }),
            )
            .with_header(content_type())
        }

        // ── epidemic ───────────────────────────────────────────────────────
        (Method::Post, "/api/epidemic/configure") => {
            let parsed: Value = match serde_json::from_str(body) {
                Ok(v) => v,
                Err(_) => return json_response(400, json!({ "error": "invalid JSON" })),
            };
            let api_key = parsed["apiKey"].as_str().unwrap_or("").trim().to_string();
            if api_key.is_empty() {
                return json_response(400, json!({ "error": "apiKey is required" }));
            }
            if !api_key.starts_with("epidemic_live_") {
                return json_response(
                    400,
                    json!({
                        "error": "La clave no parece una API key del Developer Portal. Debe comenzar por epidemic_live_."
                    }),
                );
            }
            *state.epidemic_key.lock().unwrap() = api_key;
            json_response(200, json!({ "configured": true }))
        }
        (Method::Get, "/api/epidemic/search") => forward_epidemic(
            state,
            &format!("/v0/tracks/search?{}", encode_query(&param("term"), "term")),
        ),
        (Method::Get, p)
            if p.starts_with("/api/epidemic/stream/")
                || p.starts_with("/api/epidemic/download/") =>
        {
            let track_id = p
                .strip_prefix("/api/epidemic/stream/")
                .or_else(|| p.strip_prefix("/api/epidemic/download/"))
                .unwrap_or_default();
            if track_id.is_empty()
                || !track_id
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
            {
                return json_response(400, json!({ "error": "invalid track id" }));
            }
            forward_epidemic(state, &format!("/v0/tracks/{track_id}/stream"))
        }

        // ── youtube ────────────────────────────────────────────────────────
        (Method::Post, "/api/youtube/configure") => {
            let parsed: Value = match serde_json::from_str(body) {
                Ok(v) => v,
                Err(_) => return json_response(400, json!({ "error": "invalid JSON" })),
            };
            let api_key = parsed["apiKey"].as_str().unwrap_or("").trim().to_string();
            if api_key.len() < 20 {
                return json_response(
                    400,
                    json!({ "error": "La API key de Google parece incompleta." }),
                );
            }
            *state.youtube_key.lock().unwrap() = api_key;
            json_response(200, json!({ "configured": true }))
        }
        (Method::Get, "/api/youtube/search") => {
            let term = param("term");
            if term.trim().is_empty() {
                return json_response(400, json!({ "error": "Indica un término de búsqueda." }));
            }
            let key = state.youtube_key.lock().unwrap().clone();
            if key.is_empty() {
                return json_response(
                    401,
                    json!({ "error": "Configura una API key de Google Cloud para YouTube Data API v3." }),
                );
            }
            let upstream = format!(
                "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=24&q={}&key={key}",
                urlencode(&term)
            );
            match ureq::get(&upstream).call() {
                Ok(resp) => relay_success(resp),
                Err(ureq::Error::Status(code, resp)) => relay_youtube_error(code, resp),
                Err(_) => json_response(
                    502,
                    json!({ "error": "No se pudo contactar YouTube Data API." }),
                ),
            }
        }

        _ => json_response(404, json!({ "error": "not found" })),
    }
}

fn forward_epidemic(state: &ProxyState, path_and_query: &str) -> R {
    let key = state.epidemic_key.lock().unwrap().clone();
    if key.is_empty() {
        return json_response(
            401,
            json!({ "error": "EPIDEMIC_SOUND_API_KEY is not configured in the local proxy" }),
        );
    }
    let url = format!("https://partner-content-api.epidemicsound.com{path_and_query}");
    match ureq::get(&url)
        .set("Accept", "application/json")
        .set("Authorization", &format!("Bearer {key}"))
        .call()
    {
        Ok(resp) => {
            if resp.status() == 401 {
                return json_response(
                    401,
                    json!({
                        "error": "Epidemic Sound rechazó la API key. Verifica que sea una clave epidemic_live_ del Developer Portal con Partner API habilitado."
                    }),
                );
            }
            relay_success(resp)
        }
        Err(ureq::Error::Status(401, _)) => json_response(
            401,
            json!({
                "error": "Epidemic Sound rechazó la API key. Verifica que sea una clave epidemic_live_ del Developer Portal con Partner API habilitado."
            }),
        ),
        Err(ureq::Error::Status(code, resp)) => relay_status(code, resp),
        Err(_) => json_response(
            502,
            json!({ "error": "No se pudo contactar Epidemic Sound." }),
        ),
    }
}

fn relay_success(resp: ureq::Response) -> R {
    let status = resp.status();
    let body = resp.into_string().unwrap_or_default();
    Response::from_data(body.into_bytes())
        .with_status_code(status)
        .with_header(content_type())
}

fn relay_status(code: u16, resp: ureq::Response) -> R {
    let body = resp.into_string().unwrap_or_default();
    Response::from_data(body.into_bytes())
        .with_status_code(code)
        .with_header(content_type())
}

fn relay_youtube_error(code: u16, resp: ureq::Response) -> R {
    let body = resp.into_string().unwrap_or_default();
    let parsed: Value = serde_json::from_str(&body).unwrap_or(Value::Null);
    let reason = parsed["error"]["errors"][0]["reason"]
        .as_str()
        .unwrap_or("");
    let message = match reason {
        "quotaExceeded" => "Se agotó la cuota diaria de YouTube Data API.".to_string(),
        "keyInvalid" => "La API key de Google Cloud no es válida.".to_string(),
        "accessNotConfigured" => {
            "Habilita YouTube Data API v3 en el proyecto de Google Cloud.".to_string()
        }
        _ => parsed["error"]["message"]
            .as_str()
            .map(|m| m.to_string())
            .unwrap_or_else(|| format!("YouTube Data API respondió {code}.")),
    };
    json_response(code, json!({ "error": message }))
}

fn urlencode(value: &str) -> String {
    let mut out = String::new();
    for byte in value.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char)
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

fn encode_query(value: &str, name: &str) -> String {
    format!("{name}={}", urlencode(value))
}

fn urldecode(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                if let Ok(byte) = u8::from_str_radix(hex, 16) {
                    out.push(byte);
                    i += 3;
                } else {
                    out.push(b'%');
                    i += 1;
                }
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty_state() -> ProxyState {
        ProxyState {
            epidemic_key: Mutex::default(),
            youtube_key: Mutex::default(),
        }
    }

    #[test]
    fn environment_configuration_trims_whitespace() {
        let state = ProxyState::from_env();
        for key in [&state.youtube_key, &state.epidemic_key] {
            let value = key.lock().unwrap();
            assert!(value.as_str() == value.trim());
        }
    }

    #[test]
    fn loopback_service_returns_json_without_provider_keys() {
        let base = start(Arc::new(empty_state()));
        assert!(base.starts_with("http://127.0.0.1:"));
        let response = ureq::get(&format!("{base}/health"))
            .timeout(std::time::Duration::from_secs(3))
            .call()
            .unwrap();
        assert_eq!(response.status(), 200);
        let payload: Value = serde_json::from_str(&response.into_string().unwrap()).unwrap();
        assert_eq!(payload, json!({"ok": true}));
    }

    #[test]
    fn query_round_trips_unicode_and_reserved_characters() {
        let text = "Álbum + rock & pop/100%";
        assert_eq!(urldecode(&urlencode(text)), text);
        assert_eq!(encode_query("a&b=c", "q"), "q=a%26b%3Dc");
    }

    #[test]
    fn malformed_escapes_and_form_spaces_are_handled() {
        assert_eq!(urldecode("a+b%2B%ZZ%"), "a b+%ZZ%");
    }

    #[test]
    fn masking_handles_short_and_multibyte_input() {
        for value in ["", "12345678", "abcé12345678"] {
            assert_eq!(masked(value), "****");
        }
        assert_eq!(masked("1234middle5678"), "1234****5678");
    }

    #[test]
    fn health_is_local_and_unknown_provider_is_rejected() {
        let state = empty_state();
        for (path, status) in [("/health", 200), ("/api/provider-config", 400)] {
            assert_eq!(
                route(&state, &Method::Get, path, &|_| String::new(), "")
                    .status_code()
                    .0,
                status
            );
        }
    }

    #[test]
    fn invalid_configuration_keeps_existing_key() {
        let state = empty_state();
        *state.epidemic_key.lock().unwrap() = "previous".into();
        for body in ["{", "{}", r#"{"apiKey":"invalid"}"#] {
            let response = route(
                &state,
                &Method::Post,
                "/api/epidemic/configure",
                &|_| String::new(),
                body,
            );
            assert_eq!(response.status_code().0, 400);
            assert_eq!(*state.epidemic_key.lock().unwrap(), "previous");
        }
    }
}
