//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::categories::{self, Category};
use crate::clock::Clock;
use crate::db::Database;
use crate::entries::{self, Entry, EntryInput};
use crate::error::AppError;
#[cfg(feature = "wdio")]
use tauri::Manager;
use tauri::State;

/// The entries of one month, newest first.
#[tauri::command]
pub async fn list_entries(month: String, database: State<'_, Database>) -> Result<Vec<Entry>, AppError> {
    database.with(|connection| entries::list_entries(connection, &month))
}

/// Adds one entry and returns its id.
#[tauri::command]
pub async fn add_entry(
    input: EntryInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<i64, AppError> {
    database.with(|connection| entries::add_entry(connection, &input, clock.today()))
}

/// Changes one entry.
#[tauri::command]
pub async fn update_entry(
    id: i64,
    input: EntryInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| entries::update_entry(connection, id, &input, clock.today()))
}

/// Removes one entry.
#[tauri::command]
pub async fn delete_entry(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| entries::delete_entry(connection, id))
}

/// Every category, spending first.
#[tauri::command]
pub async fn list_categories(database: State<'_, Database>) -> Result<Vec<Category>, AppError> {
    database.with(|connection| categories::list_categories(connection))
}

/// Moves today's date, or with no date goes back to the real one. Only a
/// `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_set_today(date: Option<String>, clock: State<'_, Clock>) -> Result<(), AppError> {
    let date = date
        .map(|text| {
            chrono::NaiveDate::parse_from_str(&text, "%Y-%m-%d")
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
pub async fn e2e_reset(
    database: State<'_, Database>,
    paths: State<'_, crate::paths::Paths>,
    app: tauri::AppHandle,
) -> Result<(), AppError> {
    database.with(|connection| crate::db::reset(connection))?;
    let mut files = vec![
        paths.data_dir.join("settings.e2e.json"),
        paths.data_dir.join("settings.json"),
    ];
    // The store plugin keeps its file in the app data folder, which the e2e
    // override does not move.
    if let Ok(dir) = app.path().app_data_dir() {
        files.push(dir.join("settings.e2e.json"));
    }
    for path in files {
        if path.exists() {
            std::fs::remove_file(&path)
                .map_err(|e| AppError::storage(format!("Could not remove {}: {e}", path.display())))?;
        }
    }
    Ok(())
}
