//! Wishes and their funding order. The wishlist screens come with a later
//! sub-issue; this module starts with the rows the savings rules read.

use chrono::NaiveDate;
use rusqlite::{Connection, params};

use crate::error::AppError;

/// Adds an active wish directly, for end-to-end runs before the wishlist has
/// a screen. Only a `wdio` build registers the command that calls it.
pub fn insert_for_e2e(
    connection: &Connection,
    title: &str,
    price_cents: i64,
    position: i64,
    today: NaiveDate,
) -> Result<i64, AppError> {
    if title.trim().is_empty() {
        return Err(AppError::invalid("A wish needs a title"));
    }
    if price_cents <= 0 {
        return Err(AppError::invalid("A wish needs a price above R0.00"));
    }
    connection
        .execute(
            "INSERT INTO wishes (title, price_cents, position, status, created_on)
             VALUES (?1, ?2, ?3, 'active', ?4)",
            params![title, price_cents, position, today.format("%Y-%m-%d").to_string()],
        )
        .map_err(AppError::from)?;
    Ok(connection.last_insert_rowid())
}
