//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::categories::{self, Category, CategoryInput};
use crate::clock::Clock;
use crate::db::Database;
use crate::entries::{self, Entry, EntryInput};
use crate::error::AppError;
use crate::overview::{self, MonthSummary};
use crate::savings::{self, BurnInput, BurnResult, Pots, RebalancePreview, RebalanceResult};
use crate::tithing::{self, TithingSummary};
use crate::wishes::{self, Wish, WishInput};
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

/// What the two savings pots hold.
#[tauri::command]
pub async fn savings_summary(database: State<'_, Database>) -> Result<Pots, AppError> {
    database.with(|connection| savings::pots(connection))
}

/// Burns savings for one entry and returns which wishes gained or lost.
#[tauri::command]
pub async fn add_burn(
    input: BurnInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<BurnResult, AppError> {
    database.with(|connection| savings::add_burn(connection, &input, clock.today()))
}

/// What a rebalance would do to the pots and each wish.
#[tauri::command]
pub async fn rebalance_preview(database: State<'_, Database>) -> Result<RebalancePreview, AppError> {
    database.with(|connection| savings::rebalance_preview(connection))
}

/// Splits both pots 40/60 again with one transfer.
#[tauri::command]
pub async fn rebalance(
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<RebalanceResult, AppError> {
    database.with(|connection| savings::rebalance(connection, clock.today()))
}

/// The active wishes in priority order, each with its share of the wish fund.
#[tauri::command]
pub async fn list_wishes(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<Vec<Wish>, AppError> {
    database.with(|connection| wishes::list_wishes(connection, clock.today()))
}

/// Adds an active wish and returns its id.
#[tauri::command]
pub async fn add_wish(
    input: WishInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<i64, AppError> {
    database.with(|connection| wishes::add_wish(connection, &input, clock.today()))
}

/// Changes a wish's title, price, link and note.
#[tauri::command]
pub async fn update_wish(id: i64, input: WishInput, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| wishes::update_wish(connection, id, &input))
}

/// Puts the active wishes in the given order.
#[tauri::command]
pub async fn reorder_wishes(ids: Vec<i64>, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| wishes::reorder_wishes(connection, &ids))
}

/// Removes an active wish, leaving its money to the wishes after it.
#[tauri::command]
pub async fn delete_wish(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| wishes::delete_wish(connection, id))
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
