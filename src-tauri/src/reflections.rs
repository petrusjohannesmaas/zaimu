//! One short reflection per month, keyed by `YYYY-MM`.

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;

use crate::error::AppError;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Reflection {
    pub month: String,
    pub text: String,
}

/// The month's reflection, or `None` when it has not been written.
pub fn get(connection: &Connection, month: &str) -> Result<Option<Reflection>, AppError> {
    check_month(month)?;
    connection
        .query_row("SELECT month, text FROM reflections WHERE month = ?1", [month], |row| {
            Ok(Reflection { month: row.get(0)?, text: row.get(1)? })
        })
        .optional()
        .map_err(AppError::from)
}

/// Writes or replaces a month's reflection. Empty text clears it, so the
/// prompting card can return.
pub fn save(connection: &Connection, month: &str, text: &str) -> Result<(), AppError> {
    check_month(month)?;
    let text = text.trim();
    if text.is_empty() {
        connection
            .execute("DELETE FROM reflections WHERE month = ?1", [month])
            .map_err(AppError::from)?;
        return Ok(());
    }
    connection
        .execute(
            "INSERT INTO reflections (month, text) VALUES (?1, ?2)
             ON CONFLICT (month) DO UPDATE SET text = excluded.text",
            params![month, text],
        )
        .map_err(AppError::from)?;
    Ok(())
}

/// `YYYY-MM` only. The entries module already knows how to parse a month's
/// first day, so this adds the exact length its parser is willing to stretch.
fn check_month(month: &str) -> Result<(), AppError> {
    if month.len() != 7 || month.as_bytes()[4] != b'-' {
        return Err(AppError::invalid(format!("{month} is not a month")));
    }
    crate::entries::month_start(month).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;

    #[test]
    fn a_month_without_a_reflection_reads_as_none() {
        let connection = open_memory();
        assert_eq!(get(&connection, "2026-09").unwrap(), None);
    }

    #[test]
    fn saving_and_reading_a_month() {
        let connection = open_memory();
        save(&connection, "2026-09", "I saved a little and cooked at home.").unwrap();
        assert_eq!(
            get(&connection, "2026-09").unwrap(),
            Some(Reflection {
                month: "2026-09".to_string(),
                text: "I saved a little and cooked at home.".to_string(),
            })
        );
    }

    #[test]
    fn saving_again_replaces_the_text() {
        let connection = open_memory();
        save(&connection, "2026-09", "First thought.").unwrap();
        save(&connection, "2026-09", "Second thought.").unwrap();
        assert_eq!(get(&connection, "2026-09").unwrap().unwrap().text, "Second thought.");
    }

    #[test]
    fn clearing_the_text_removes_the_reflection() {
        let connection = open_memory();
        save(&connection, "2026-09", "Something.").unwrap();
        save(&connection, "2026-09", "   ").unwrap();
        assert_eq!(get(&connection, "2026-09").unwrap(), None);
    }

    #[test]
    fn months_keep_their_own_text() {
        let connection = open_memory();
        save(&connection, "2026-08", "August.").unwrap();
        save(&connection, "2026-09", "September.").unwrap();
        save(&connection, "2026-08", "August again.").unwrap();
        assert_eq!(get(&connection, "2026-08").unwrap().unwrap().text, "August again.");
        assert_eq!(get(&connection, "2026-09").unwrap().unwrap().text, "September.");
    }

    #[test]
    fn surrounding_whitespace_is_trimmed() {
        let connection = open_memory();
        save(&connection, "2026-09", "\n  A short note.  \n").unwrap();
        assert_eq!(get(&connection, "2026-09").unwrap().unwrap().text, "A short note.");
    }

    #[test]
    fn a_month_must_be_exactly_yyyy_mm() {
        let connection = open_memory();
        for month in ["2026-9", "2026-13", "September", ""] {
            assert!(get(&connection, month).is_err(), "{month} was accepted");
            assert!(save(&connection, month, "text").is_err(), "{month} was accepted");
        }
    }
}
