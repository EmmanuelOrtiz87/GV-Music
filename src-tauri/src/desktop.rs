use std::sync::{Arc, OnceLock};

use crate::{load, proxy, save, LibraryDb};
use tauri::{Manager, State};

static PROXY_BASE: OnceLock<String> = OnceLock::new();

#[tauri::command]
fn library_load(state: State<'_, LibraryDb>) -> Result<Option<String>, String> {
    load(&state)
}

#[tauri::command]
fn library_save(payload: String, state: State<'_, LibraryDb>) -> Result<(), String> {
    save(&state, payload)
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
