//! Tithing measured over every month: the share of all income that went to
//! the category flagged `is_tithing`, and what is left to reach the target.

use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;

use crate::error::AppError;
use crate::savings::TITHING_TARGET;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TithingSummary {
    pub category_name: String,
    pub income_cents: i64,
    pub tithed_cents: i64,
    /// Percent times ten, so 80 is 8.0% and the screens keep one decimal.
    pub percent_tenths: i64,
    pub remaining_cents: i64,
    pub reached: bool,
}

/// The tithing block's numbers, or `None` when the flagged category is
/// archived or gone, which hides the block.
pub fn tithing_summary(connection: &Connection) -> Result<Option<TithingSummary>, AppError> {
    let category: Option<(i64, String, bool)> = connection
        .query_row(
            "SELECT id, name, archived FROM categories WHERE is_tithing = 1 LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()
        .map_err(AppError::from)?;
    let Some((category_id, category_name, archived)) = category else {
        return Ok(None);
    };
    if archived {
        return Ok(None);
    }

    let income_cents: i64 = connection
        .query_row(
            "SELECT COALESCE(SUM(amount_cents), 0) FROM entries WHERE kind = 'received'",
            [],
            |row| row.get(0),
        )
        .map_err(AppError::from)?;
    let tithed_cents: i64 = connection
        .query_row(
            "SELECT COALESCE(SUM(amount_cents), 0) FROM entries WHERE kind = 'spent' AND category_id = ?1",
            [category_id],
            |row| row.get(0),
        )
        .map_err(AppError::from)?;
    let target_cents: i64 = (income_cents as f64 * TITHING_TARGET).round() as i64;
    let remaining_cents: i64 = (target_cents - tithed_cents).max(0);

    Ok(Some(TithingSummary {
        category_name,
        income_cents,
        tithed_cents,
        percent_tenths: percent_tenths(tithed_cents, income_cents),
        remaining_cents,
        reached: income_cents > 0 && remaining_cents == 0,
    }))
}

fn percent_tenths(part: i64, whole: i64) -> i64 {
    if whole <= 0 {
        0
    } else {
        ((part as f64 / whole as f64) * 1000.0).round() as i64
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Envelope, Kind, add_entry};

    fn spent(category_id: i64, amount_cents: i64) -> EntryInput {
        EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id,
            amount_cents,
            note: String::new(),
        }
    }

    fn received(amount_cents: i64) -> EntryInput {
        EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Received,
            envelope: None,
            category_id: 16,
            amount_cents,
            note: String::new(),
        }
    }

    fn add(connection: &Connection, input: &EntryInput) {
        add_entry(connection, input, chrono::NaiveDate::from_ymd_opt(2026, 10, 31).unwrap()).unwrap();
    }

    #[test]
    fn no_income_reports_zero_and_does_not_claim_the_target() {
        let connection = open_memory();
        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.income_cents, 0);
        assert_eq!(summary.tithed_cents, 0);
        assert_eq!(summary.percent_tenths, 0);
        assert_eq!(summary.remaining_cents, 0);
        assert!(!summary.reached);
    }

    #[test]
    fn below_the_target_reports_what_is_left() {
        let connection = open_memory();
        add(&connection, &received(1_000_000));
        add(&connection, &spent(15, 80_000));

        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.income_cents, 1_000_000);
        assert_eq!(summary.tithed_cents, 80_000);
        assert_eq!(summary.percent_tenths, 80);
        assert_eq!(summary.remaining_cents, 20_000);
        assert!(!summary.reached);
    }

    #[test]
    fn exactly_ten_percent_reaches_the_target() {
        let connection = open_memory();
        add(&connection, &received(1_000_000));
        add(&connection, &spent(15, 100_000));

        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.percent_tenths, 100);
        assert_eq!(summary.remaining_cents, 0);
        assert!(summary.reached);
    }

    #[test]
    fn above_the_target_never_goes_below_zero() {
        let connection = open_memory();
        add(&connection, &received(1_000_000));
        add(&connection, &spent(15, 150_000));

        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.percent_tenths, 150);
        assert_eq!(summary.remaining_cents, 0);
        assert!(summary.reached);
    }

    #[test]
    fn counts_income_and_tithing_across_every_month() {
        let connection = open_memory();
        let mut september = received(500_000);
        september.date = "2026-09-25".to_string();
        add(&connection, &september);
        add(&connection, &received(500_000));
        let mut august = spent(15, 50_000);
        august.date = "2026-08-02".to_string();
        add(&connection, &august);

        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.income_cents, 1_000_000);
        assert_eq!(summary.tithed_cents, 50_000);
        assert_eq!(summary.percent_tenths, 50);
    }

    #[test]
    fn finds_the_category_by_its_flag_after_a_rename() {
        let connection = open_memory();
        connection.execute("UPDATE categories SET name = 'Church' WHERE is_tithing = 1", []).unwrap();
        add(&connection, &received(1_000_000));
        add(&connection, &spent(15, 80_000));

        let summary = tithing_summary(&connection).unwrap().unwrap();
        assert_eq!(summary.category_name, "Church");
        assert_eq!(summary.percent_tenths, 80);
    }

    #[test]
    fn an_archived_tithing_category_hides_the_block() {
        let connection = open_memory();
        connection.execute("UPDATE categories SET archived = 1 WHERE is_tithing = 1", []).unwrap();
        add(&connection, &received(1_000_000));

        assert!(tithing_summary(&connection).unwrap().is_none());
    }
}
