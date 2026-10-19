//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

#[cfg(feature = "wdio")]
use crate::clock::Clock;
#[cfg(feature = "wdio")]
use crate::db::{self, Database};
#[cfg(feature = "wdio")]
use crate::error::AppError;
#[cfg(feature = "wdio")]
use crate::paths::Paths;
#[cfg(feature = "wdio")]
use chrono::NaiveDate;
#[cfg(feature = "wdio")]
use tauri::State;

/// Moves today's date, or with no date goes back to the real one. Only a
/// `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_set_today(date: Option<String>, clock: State<'_, Clock>) -> Result<(), AppError> {
    let date = date
        .map(|text| {
            NaiveDate::parse_from_str(&text, "%Y-%m-%d")
                .map_err(|_| AppError::invalid(format!("{text} is not a date")))
        })
        .transpose()?;
    clock.set_today(date);
    Ok(())
}

/// Empties every table and reseeds the categories, before each end-to-end
/// scenario. Only a `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_reset(database: State<'_, Database>, paths: State<'_, Paths>) -> Result<(), AppError> {
    database.with(|connection| db::reset(connection))?;
    for name in ["settings.e2e.json", "settings.json"] {
        let path = paths.data_dir.join(name);
        if path.exists() {
            std::fs::remove_file(&path)
                .map_err(|e| AppError::storage(format!("Could not remove {}: {e}", path.display())))?;
        }
    }
    Ok(())
}
