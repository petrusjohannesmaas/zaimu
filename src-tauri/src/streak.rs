//! The streak: the run of days with an entry or a "Nothing spent" mark.
//! Today never breaks the run before midnight.

use std::collections::BTreeSet;

use chrono::{Months, NaiveDate};
use rusqlite::{Connection, params};
use serde::Serialize;

use crate::error::AppError;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StreakSummary {
    pub month: String,
    pub current: i64,
    pub longest: i64,
    /// The counted days in the requested month.
    pub days: Vec<String>,
    /// The days in the month marked "Nothing spent".
    pub quiet_days: Vec<String>,
}

/// The streak now and its longest run, with the counted days of one month for
/// the calendar.
pub fn summary(connection: &Connection, today: NaiveDate, month: &str) -> Result<StreakSummary, AppError> {
    let counted = counted_days(connection)?;
    let start = crate::entries::month_start(month)?;
    let end = start
        .checked_add_months(Months::new(1))
        .ok_or_else(|| AppError::invalid(format!("{month} is not a month")))?;
    let days = counted
        .range(start..end)
        .map(|day| day.format("%Y-%m-%d").to_string())
        .collect();
    let quiet_days = quiet_days_between(connection, start, end)?;

    Ok(StreakSummary {
        month: month.to_string(),
        current: current_streak(&counted, today),
        longest: longest_streak(&counted),
        days,
        quiet_days,
    })
}

/// Marks a day with nothing spent. A future day cannot be marked.
pub fn mark_quiet_day(connection: &Connection, date: &str, today: NaiveDate) -> Result<(), AppError> {
    let day = parse(date)?;
    if day > today {
        return Err(AppError::invalid("A future day cannot be marked as nothing spent"));
    }
    connection
        .execute("INSERT OR IGNORE INTO quiet_days (date) VALUES (?1)", [date])
        .map_err(AppError::from)?;
    Ok(())
}

/// Removes a "Nothing spent" mark. A day with an entry keeps its entry.
pub fn unmark_quiet_day(connection: &Connection, date: &str) -> Result<(), AppError> {
    parse(date)?;
    let has_entry: bool = connection
        .query_row("SELECT EXISTS(SELECT 1 FROM entries WHERE date = ?1)", [date], |row| row.get(0))
        .map_err(AppError::from)?;
    if has_entry {
        return Err(AppError::invalid("That day already has an entry, so its mark is not needed"));
    }
    connection
        .execute("DELETE FROM quiet_days WHERE date = ?1", [date])
        .map_err(AppError::from)?;
    Ok(())
}

fn parse(date: &str) -> Result<NaiveDate, AppError> {
    NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map_err(|_| AppError::invalid(format!("{date} is not a date")))
}

/// Every day with an entry or a quiet mark.
fn counted_days(connection: &Connection) -> Result<BTreeSet<NaiveDate>, AppError> {
    let mut days = BTreeSet::new();
    let mut statement = connection
        .prepare(
            "SELECT date FROM entries
             UNION
             SELECT date FROM quiet_days",
        )
        .map_err(AppError::from)?;
    let rows = statement.query_map([], |row| row.get::<_, String>(0)).map_err(AppError::from)?;
    for row in rows {
        let text = row.map_err(AppError::from)?;
        if let Ok(day) = NaiveDate::parse_from_str(&text, "%Y-%m-%d") {
            days.insert(day);
        }
    }
    Ok(days)
}

/// The run ending today, or ending yesterday when today has nothing yet.
fn current_streak(days: &BTreeSet<NaiveDate>, today: NaiveDate) -> i64 {
    let mut cursor = if days.contains(&today) { Some(today) } else { today.pred_opt() };
    let mut count = 0;
    while let Some(day) = cursor {
        if !days.contains(&day) {
            break;
        }
        count += 1;
        cursor = day.pred_opt();
    }
    count
}

fn longest_streak(days: &BTreeSet<NaiveDate>) -> i64 {
    let mut longest = 0;
    let mut run = 0;
    let mut previous: Option<NaiveDate> = None;
    for day in days {
        run = match previous {
            Some(last) if last.succ_opt() == Some(*day) => run + 1,
            _ => 1,
        };
        longest = longest.max(run);
        previous = Some(*day);
    }
    longest
}

fn quiet_days_between(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<Vec<String>, AppError> {
    let mut statement = connection
        .prepare("SELECT date FROM quiet_days WHERE date >= ?1 AND date < ?2 ORDER BY date")
        .map_err(AppError::from)?;
    let rows = statement
        .query_map(params![start.format("%Y-%m-%d").to_string(), end.format("%Y-%m-%d").to_string()], |row| {
            row.get::<_, String>(0)
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Envelope, Kind, add_entry};

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn today() -> NaiveDate {
        day("2026-10-20")
    }

    fn entry(connection: &Connection, date: &str) {
        add_entry(
            connection,
            &EntryInput {
                date: date.to_string(),
                kind: Kind::Spent,
                envelope: Some(Envelope::Need),
                category_id: 1,
                amount_cents: 1_000,
                note: String::new(),
            },
            today(),
        )
        .unwrap();
    }

    fn current(connection: &Connection) -> i64 {
        summary(connection, today(), "2026-10").unwrap().current
    }

    #[test]
    fn no_days_means_no_streak() {
        let connection = open_memory();
        let summary = summary(&connection, today(), "2026-10").unwrap();
        assert_eq!(summary.current, 0);
        assert_eq!(summary.longest, 0);
        assert!(summary.days.is_empty());
    }

    #[test]
    fn a_run_ending_today_counts_today() {
        let connection = open_memory();
        entry(&connection, "2026-10-18");
        entry(&connection, "2026-10-19");
        entry(&connection, "2026-10-20");
        assert_eq!(current(&connection), 3);
    }

    #[test]
    fn a_run_ending_yesterday_still_counts_before_midnight() {
        let connection = open_memory();
        entry(&connection, "2026-10-18");
        entry(&connection, "2026-10-19");
        assert_eq!(current(&connection), 2);
    }

    #[test]
    fn a_gap_resets_the_streak() {
        let connection = open_memory();
        entry(&connection, "2026-10-17");
        entry(&connection, "2026-10-19");
        entry(&connection, "2026-10-20");
        assert_eq!(current(&connection), 2);
    }

    #[test]
    fn a_missed_day_with_nothing_logged_resets_to_zero() {
        let connection = open_memory();
        entry(&connection, "2026-10-17");
        assert_eq!(current(&connection), 0);
    }

    #[test]
    fn marking_a_quiet_day_repairs_the_run() {
        let connection = open_memory();
        entry(&connection, "2026-10-18");
        entry(&connection, "2026-10-20");
        assert_eq!(current(&connection), 1);

        mark_quiet_day(&connection, "2026-10-19", today()).unwrap();
        assert_eq!(current(&connection), 3);
        let summary = summary(&connection, today(), "2026-10").unwrap();
        assert_eq!(summary.quiet_days, vec!["2026-10-19"]);
    }

    #[test]
    fn a_backfilled_entry_counts_for_its_date() {
        let connection = open_memory();
        entry(&connection, "2026-10-18");
        entry(&connection, "2026-10-20");
        entry(&connection, "2026-10-19");
        assert_eq!(current(&connection), 3);
    }

    #[test]
    fn the_longest_streak_survives_a_later_gap() {
        let connection = open_memory();
        for date in ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04"] {
            entry(&connection, date);
        }
        entry(&connection, "2026-10-19");
        entry(&connection, "2026-10-20");
        let summary = summary(&connection, today(), "2026-10").unwrap();
        assert_eq!(summary.current, 2);
        assert_eq!(summary.longest, 4);
    }

    #[test]
    fn the_month_lists_only_its_own_counted_days() {
        let connection = open_memory();
        entry(&connection, "2026-09-30");
        entry(&connection, "2026-10-01");
        entry(&connection, "2026-10-20");
        let summary = summary(&connection, today(), "2026-10").unwrap();
        assert_eq!(summary.days, vec!["2026-10-01", "2026-10-20"]);
    }

    #[test]
    fn a_future_day_cannot_be_marked_and_a_day_with_an_entry_keeps_it() {
        let connection = open_memory();
        assert!(mark_quiet_day(&connection, "2026-10-21", today()).is_err());
        entry(&connection, "2026-10-19");
        mark_quiet_day(&connection, "2026-10-19", today()).unwrap();
        assert!(unmark_quiet_day(&connection, "2026-10-19").is_err());
        unmark_quiet_day(&connection, "2026-10-18").unwrap();
    }

    #[test]
    fn an_unmarked_quiet_day_leaves_the_streak() {
        let connection = open_memory();
        mark_quiet_day(&connection, "2026-10-19", today()).unwrap();
        assert_eq!(current(&connection), 1);
        unmark_quiet_day(&connection, "2026-10-19").unwrap();
        assert_eq!(current(&connection), 0);
    }
}
