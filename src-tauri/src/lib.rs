mod proxy;

// Unit tests run without a GUI. The Windows Common Controls manifest is
// attached by Tauri to the app binary, not to Cargo's library test runner.
#[cfg(not(test))]
mod desktop;
#[cfg(not(test))]
pub use desktop::run;

use rusqlite::{params, Connection};
use std::path::PathBuf;

struct LibraryDb(PathBuf);

fn open_library_db(state: &LibraryDb) -> Result<Connection, String> {
    let connection = Connection::open(&state.0).map_err(|error| error.to_string())?;
    connection
        .execute(
            "CREATE TABLE IF NOT EXISTS library_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, updated_at TEXT NOT NULL)",
            [],
        )
        .map_err(|error| error.to_string())?;
    Ok(connection)
}

fn load(state: &LibraryDb) -> Result<Option<String>, String> {
    let connection = open_library_db(state)?;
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

fn save(state: &LibraryDb, payload: String) -> Result<(), String> {
    let connection = open_library_db(state)?;
    connection
        .execute(
            "INSERT INTO library_state (id, payload, updated_at) VALUES (1, ?1, datetime('now')) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at",
            params![payload],
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_database_has_no_saved_library() {
        let db = LibraryDb(":memory:".into());
        assert_eq!(load(&db).unwrap(), None);
    }

    #[test]
    fn saved_library_survives_reopening_and_is_replaced() {
        let temp = std::env::temp_dir().join(format!(
            "gv-music-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&temp).unwrap();
        let db = LibraryDb(temp.join("library.sqlite3"));
        for payload in [r#"{"name":"L'été & música"}"#, r#"{"tracks":[]}"#] {
            save(&db, payload.into()).unwrap();
            assert_eq!(load(&db).unwrap().as_deref(), Some(payload));
        }
        let rows: i64 = open_library_db(&db)
            .unwrap()
            .query_row("SELECT COUNT(*) FROM library_state", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows, 1);
        std::fs::remove_file(db.0).unwrap();
        std::fs::remove_dir(temp).unwrap();
    }

    #[test]
    fn database_errors_are_not_empty_libraries() {
        assert!(load(&LibraryDb(std::env::temp_dir())).is_err());
    }
}
