//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::clock::Clock;
use crate::error::AppError;
use chrono::NaiveDate;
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
