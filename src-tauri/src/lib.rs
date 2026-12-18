mod proxy;

use std::{
    path::PathBuf,
    sync::{Arc, OnceLock},
};

use rusqlite::{params, Connection};
use tauri::{Manager, State};

static PROXY_BASE: OnceLock<String> = OnceLock::new();

struct LibraryDb(PathBuf);

fn open_library_db(state: &State<'_, LibraryDb>) -> Result<Connection, String> {
    let connection = Connection::open(&state.0).map_err(|error| error.to_string())?;
    connection
        .execute(
            "CREATE TABLE IF NOT EXISTS library_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at TEXT NOT NULL)",
            [],
        )
        .map_err(|error| error.to_string())?;
    Ok(connection)
}

#[tauri::command]
fn library_load(state: State<'_, LibraryDb>) -> Result<Option<String>, String> {
    let connection = open_library_db(&state)?;
    connection
        .query_row(
            "SELECT payload FROM library_state WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .map(Some)
        .or_else(|error| match error {
            rusqlite::Error::QueryReturnedNoRows => Ok(None),
            other => Err(other.to_string()),
        })
}

#[tauri::command]
fn library_save(payload: String, state: State<'_, LibraryDb>) -> Result<(), String> {
    let connection = open_library_db(&state)?;
    connection
        .execute(
            "INSERT INTO library_state (id, payload, updated_at) VALUES (1, ?1, datetime('now')) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
            params![payload],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
fn proxy_base_url() -> String {
    PROXY_BASE.get().cloned().unwrap_or_default()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Local API-key proxy (P3-#28): loopback tiny_http server with an
    // OS-assigned port; the frontend resolves it via `proxy_base_url`.
    let state = Arc::new(proxy::ProxyState::from_env());
    let base = proxy::start(state);
    let _ = PROXY_BASE.set(base);

    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            app.manage(LibraryDb(data_dir.join("library.sqlite3")));
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            app_version,
            proxy_base_url,
            library_load,
            library_save
        ])
        .run(tauri::generate_context!())
        .expect("error while running Gentle Music");
}
