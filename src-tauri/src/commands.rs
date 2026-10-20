//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::categories::{self, Category, CategoryInput};
use crate::clock::Clock;
use crate::db::Database;
use crate::entries::{self, Entry, EntryInput};
use crate::error::AppError;
use crate::overview::{self, MonthSummary};
use crate::tithing::{self, TithingSummary};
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

/// The Overview's totals for one month, with the previous month beside it.
#[tauri::command]
pub async fn month_summary(month: String, database: State<'_, Database>) -> Result<MonthSummary, AppError> {
    database.with(|connection| overview::month_summary(connection, &month))
}

/// Tithing against all income, or nothing when the category is archived.
#[tauri::command]
pub async fn tithing_summary(database: State<'_, Database>) -> Result<Option<TithingSummary>, AppError> {
    database.with(|connection| tithing::tithing_summary(connection))
}

/// Every category, spending first.
#[tauri::command]
pub async fn list_categories(database: State<'_, Database>) -> Result<Vec<Category>, AppError> {
    database.with(|connection| categories::list_categories(connection))
}

/// Adds a category and returns its id.
#[tauri::command]
pub async fn add_category(input: CategoryInput, database: State<'_, Database>) -> Result<i64, AppError> {
    database.with(|connection| categories::add_category(connection, &input))
}

/// Changes a category's name, icon and default envelope.
#[tauri::command]
pub async fn update_category(id: i64, input: CategoryInput, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::update_category(connection, id, &input))
}

/// Puts one kind's categories in the given order.
#[tauri::command]
pub async fn reorder_categories(kind: String, ids: Vec<i64>, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::reorder_categories(connection, &kind, &ids))
}

/// Archives or brings back a category.
#[tauri::command]
pub async fn archive_category(id: i64, archived: bool, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::set_archived(connection, id, archived))
}

/// Deletes a category that no entry uses.
#[tauri::command]
pub async fn delete_category(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::delete_category(connection, id))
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
