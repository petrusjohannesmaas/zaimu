//! CSV export of entries, for a spreadsheet.

use std::fs;
use std::path::Path;

use chrono::Months;
use rusqlite::Connection;
use serde::Deserialize;

use crate::error::AppError;

/// The columns of the exported file, in order.
pub const HEADER: [&str; 8] = [
    "Date",
    "Type",
    "Envelope",
    "Category",
    "Amount",
    "Note",
    "Paid from savings",
    "Wish",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    Month,
    All,
}

/// Writes the entries as CSV and returns how many rows were written.
pub fn export_csv(connection: &Connection, scope: Scope, month: &str, path: &Path) -> Result<usize, AppError> {
    let mut text = String::new();
    text.push_str(&HEADER.join(","));
    text.push('\n');

    let mut written = 0;
    match scope {
        Scope::Month => {
            let start = crate::entries::month_start(month)?;
            let end = start
                .checked_add_months(Months::new(1))
                .ok_or_else(|| AppError::invalid(format!("{month} is not a month")))?;
            let mut statement = connection
                .prepare(&format!("{SELECT} WHERE e.date >= ?1 AND e.date < ?2 ORDER BY e.date, e.id"))
                .map_err(AppError::from)?;
            let rows = statement
                .query_map(
                    [
                        start.format("%Y-%m-%d").to_string(),
                        end.format("%Y-%m-%d").to_string(),
                    ],
                    row_text,
                )
                .map_err(AppError::from)?;
            for row in rows {
                text.push_str(&row.map_err(AppError::from)?);
                text.push('\n');
                written += 1;
            }
        }
        Scope::All => {
            let mut statement = connection
                .prepare(&format!("{SELECT} ORDER BY e.date, e.id"))
                .map_err(AppError::from)?;
            let rows = statement.query_map([], row_text).map_err(AppError::from)?;
            for row in rows {
                text.push_str(&row.map_err(AppError::from)?);
                text.push('\n');
                written += 1;
            }
        }
    }

    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)
            .map_err(|error| AppError::storage(format!("Could not create {}: {error}", folder.display())))?;
    }
    fs::write(path, text).map_err(|error| AppError::storage(format!("Could not write {}: {error}", path.display())))?;
    Ok(written)
}

const SELECT: &str = "SELECT e.date, e.kind, e.envelope, c.name, e.amount_cents, e.note,
        e.from_general_cents + e.from_wish_fund_cents, w.title
     FROM entries e
     JOIN categories c ON c.id = e.category_id
     LEFT JOIN wishes w ON w.id = e.wish_id";

fn row_text(row: &rusqlite::Row<'_>) -> rusqlite::Result<String> {
    let date: String = row.get(0)?;
    let kind: String = row.get(1)?;
    let envelope: Option<String> = row.get(2)?;
    let category: String = row.get(3)?;
    let amount_cents: i64 = row.get(4)?;
    let note: String = row.get(5)?;
    let from_savings: i64 = row.get(6)?;
    let wish: Option<String> = row.get(7)?;

    let fields = [
        escape(&date),
        escape(&kind),
        escape(envelope.as_deref().unwrap_or("")),
        escape(&category),
        amount(amount_cents),
        escape(&note),
        escape(if from_savings > 0 { "yes" } else { "no" }),
        escape(wish.as_deref().unwrap_or("")),
    ];
    Ok(fields.join(","))
}

/// Cents as a plain decimal, `1234.56`, so a spreadsheet reads a number.
fn amount(cents: i64) -> String {
    let sign = if cents < 0 { "-" } else { "" };
    let cents = cents.abs();
    format!("{sign}{}.{:02}", cents / 100, cents % 100)
}

/// RFC 4180 quoting: a field with a comma, quote or line break is wrapped in
/// quotes, and its quotes are doubled.
fn escape(value: &str) -> String {
    if value.contains(|character: char| matches!(character, ',' | '"' | '\n' | '\r')) {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Envelope, Kind, add_entry};
    use chrono::NaiveDate;
    use tempfile::tempdir;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn entry(connection: &Connection, date: &str, cents: i64, note: &str) {
        add_entry(
            connection,
            &EntryInput {
                date: date.to_string(),
                kind: Kind::Spent,
                envelope: Some(Envelope::Need),
                category_id: 1,
                amount_cents: cents,
                note: note.to_string(),
            },
            day("2026-10-20"),
        )
        .unwrap();
    }

    fn export(connection: &Connection, scope: Scope, month: &str) -> (usize, String) {
        let dir = tempdir().unwrap();
        let path = dir.path().join("export.csv");
        let rows = export_csv(connection, scope, month, &path).unwrap();
        (rows, fs::read_to_string(path).unwrap())
    }

    #[test]
    fn writes_the_header_and_plain_amounts() {
        let connection = open_memory();
        entry(&connection, "2026-10-19", 123_456, "Food");
        entry(&connection, "2026-10-19", 5, "Sweet");

        let (rows, text) = export(&connection, Scope::Month, "2026-10");
        assert_eq!(rows, 2);
        let lines: Vec<&str> = text.lines().collect();
        assert_eq!(
            lines[0],
            "Date,Type,Envelope,Category,Amount,Note,Paid from savings,Wish"
        );
        assert!(lines[1].contains("1234.56"), "{}", lines[1]);
        assert!(lines[1].contains(",no,"), "{}", lines[1]);
        assert!(lines[2].contains("0.05"), "{}", lines[2]);
    }

    #[test]
    fn quotes_notes_with_commas_quotes_and_line_breaks() {
        let connection = open_memory();
        entry(&connection, "2026-10-19", 100, "Coffee, \"large\"\nand cake");

        let (_, text) = export(&connection, Scope::Month, "2026-10");
        assert!(text.contains("\"Coffee, \"\"large\"\"\nand cake\""), "{text}");
    }

    #[test]
    fn fills_the_from_savings_and_wish_columns() {
        let connection = open_memory();
        connection
            .execute(
                "INSERT INTO wishes (id, title, price_cents, position, status, created_on)
                 VALUES (1, 'Bicycle', 100000, 1, 'bought', '2026-10-18')",
                [],
            )
            .unwrap();
        connection
            .execute(
                "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, note, wish_id,
                    from_general_cents, from_wish_fund_cents, created_at)
                 VALUES ('2026-10-19', 'spent', 'want', 9, 100000, 'Bicycle', 1, 20000, 40000, '2026-10-19T00:00:00')",
                [],
            )
            .unwrap();

        let (_, text) = export(&connection, Scope::Month, "2026-10");
        let row = text.lines().nth(1).unwrap();
        assert!(row.ends_with(",yes,Bicycle"), "{row}");
    }

    #[test]
    fn a_month_leaves_out_other_months_and_all_keeps_them() {
        let connection = open_memory();
        entry(&connection, "2026-09-30", 1_000, "September");
        entry(&connection, "2026-10-01", 1_000, "October");

        let (month_rows, month_text) = export(&connection, Scope::Month, "2026-10");
        assert_eq!(month_rows, 1);
        assert!(month_text.contains("October"));
        assert!(!month_text.contains("September"));

        let (all_rows, all_text) = export(&connection, Scope::All, "2026-10");
        assert_eq!(all_rows, 2);
        assert!(all_text.contains("September"));
        assert!(all_text.contains("October"));
    }

    #[test]
    fn an_income_row_has_no_envelope() {
        let connection = open_memory();
        add_entry(
            &connection,
            &EntryInput {
                date: "2026-10-19".to_string(),
                kind: Kind::Received,
                envelope: None,
                category_id: 16,
                amount_cents: 500_000,
                note: "Salary".to_string(),
            },
            day("2026-10-20"),
        )
        .unwrap();

        let (_, text) = export(&connection, Scope::Month, "2026-10");
        assert!(text.lines().nth(1).unwrap().starts_with("2026-10-19,received,,Salary,"));
    }

    #[test]
    fn an_empty_month_still_writes_the_header() {
        let connection = open_memory();
        let (rows, text) = export(&connection, Scope::Month, "2026-10");
        assert_eq!(rows, 0);
        assert_eq!(text, "Date,Type,Envelope,Category,Amount,Note,Paid from savings,Wish\n");
    }

    #[test]
    fn refuses_a_bad_month() {
        let connection = open_memory();
        let dir = tempdir().unwrap();
        assert!(export_csv(&connection, Scope::Month, "October", &dir.path().join("x.csv")).is_err());
    }
}
