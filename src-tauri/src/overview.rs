//! The Overview's month summary: cumulative spending per day, the envelope
//! split, the top categories and the observations the carousel shows.

use std::collections::HashMap;

use chrono::{Duration, Months, NaiveDate};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;

use crate::entries::{self, Envelope};
use crate::error::AppError;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DayTotal {
    pub day: u32,
    pub cumulative_cents: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EnvelopeTotal {
    pub envelope: Envelope,
    pub cents: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CategoryTotal {
    pub name: String,
    pub icon: String,
    pub cents: i64,
}

/// Everything the Overview shows for one `YYYY-MM` month.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MonthSummary {
    pub month: String,
    pub entry_count: i64,
    pub spent_cents: i64,
    pub received_cents: i64,
    pub saved_cents: i64,
    pub burned_cents: i64,
    pub from_savings_cents: i64,
    pub want_cents: i64,
    pub surprise_cents: i64,
    pub previous_spent_cents: i64,
    pub want_share_percent: Option<u32>,
    pub surprise_share_percent: Option<u32>,
    pub top_surprise_category: Option<String>,
    pub change_percent: Option<i32>,
    pub daily: Vec<DayTotal>,
    pub previous_daily: Vec<DayTotal>,
    pub envelopes: Vec<EnvelopeTotal>,
    pub top_categories: Vec<CategoryTotal>,
}

/// The most categories the donut's list shows.
const TOP_CATEGORIES: usize = 3;

/// Sums one month for the Overview. The previous month is included for the
/// chart's dashed line and the change observation.
pub fn month_summary(connection: &Connection, month: &str) -> Result<MonthSummary, AppError> {
    let start = entries::month_start(month)?;
    let next = start
        .checked_add_months(Months::new(1))
        .ok_or_else(|| AppError::invalid(format!("{month} is not a month")))?;
    let previous_start = start
        .checked_sub_months(Months::new(1))
        .ok_or_else(|| AppError::invalid(format!("{month} is not a month")))?;

    let daily_spent = spent_by_day(connection, start, next)?;
    let previous_daily_spent = spent_by_day(connection, previous_start, start)?;
    let daily = cumulative_days(start, next, &daily_spent);
    let previous_daily = cumulative_days(previous_start, start, &previous_daily_spent);

    let envelopes = envelope_totals(connection, start, next)?;
    let spent_cents = envelopes.iter().map(|total| total.cents).sum();
    let previous_spent_cents: i64 = previous_daily_spent.values().sum();
    let received_cents = received_total(connection, start, next)?;
    let burned_cents = burned_total(connection, start, next)?;
    let from_savings_cents = from_savings_total(connection, start, next)?;
    let entry_count = entry_count(connection, start, next)?;

    let want_cents = cents_for(&envelopes, Envelope::Want);
    let surprise_cents = cents_for(&envelopes, Envelope::Surprise);
    let saved_cents = cents_for(&envelopes, Envelope::Saving);

    Ok(MonthSummary {
        month: month.to_string(),
        entry_count,
        spent_cents,
        received_cents,
        saved_cents,
        burned_cents,
        from_savings_cents,
        want_cents,
        surprise_cents,
        previous_spent_cents,
        want_share_percent: percent(want_cents, spent_cents),
        surprise_share_percent: percent(surprise_cents, spent_cents),
        top_surprise_category: top_surprise_category(connection, start, next)?,
        change_percent: change_percent(spent_cents, previous_spent_cents),
        daily,
        previous_daily,
        envelopes,
        top_categories: top_categories(connection, start, next)?,
    })
}

fn spent_by_day(
    connection: &Connection,
    start: NaiveDate,
    end: NaiveDate,
) -> Result<HashMap<String, i64>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT date, SUM(amount_cents)
             FROM entries
             WHERE kind = 'spent' AND date >= ?1 AND date < ?2
             GROUP BY date",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map(params![start.to_string(), end.to_string()], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })
        .map_err(AppError::from)?;
    let mut totals = HashMap::new();
    for row in rows {
        let (date, cents) = row.map_err(AppError::from)?;
        totals.insert(date, cents);
    }
    Ok(totals)
}

/// One cumulative point for every day of the month, so the chart has a value
/// even on days with no entries.
fn cumulative_days(start: NaiveDate, end: NaiveDate, spent: &HashMap<String, i64>) -> Vec<DayTotal> {
    let days = (end - start).num_days();
    let mut total = 0;
    (0..days)
        .map(|offset| {
            let date = start + Duration::days(offset);
            total += spent.get(&date.to_string()).copied().unwrap_or(0);
            DayTotal { day: (offset + 1) as u32, cumulative_cents: total }
        })
        .collect()
}

fn envelope_totals(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<Vec<EnvelopeTotal>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT envelope, SUM(amount_cents)
             FROM entries
             WHERE kind = 'spent' AND date >= ?1 AND date < ?2
             GROUP BY envelope",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map(params![start.to_string(), end.to_string()], |row| {
            Ok((row.get::<_, Option<String>>(0)?, row.get::<_, i64>(1)?))
        })
        .map_err(AppError::from)?;
    let mut sums = HashMap::new();
    for row in rows {
        let (envelope, cents) = row.map_err(AppError::from)?;
        if let Some(envelope) = envelope {
            sums.insert(envelope, cents);
        }
    }
    // Every envelope is returned, in the order the donut draws them, so the
    // colours stay put when one envelope has nothing in it.
    Ok([Envelope::Need, Envelope::Want, Envelope::Saving, Envelope::Surprise]
        .into_iter()
        .map(|envelope| EnvelopeTotal {
            envelope,
            cents: sums.get(envelope.as_str()).copied().unwrap_or(0),
        })
        .collect())
}

fn received_total(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<i64, AppError> {
    connection
        .query_row(
            "SELECT COALESCE(SUM(amount_cents), 0)
             FROM entries
             WHERE kind = 'received' AND date >= ?1 AND date < ?2",
            params![start.to_string(), end.to_string()],
            |row| row.get(0),
        )
        .map_err(AppError::from)
}

/// Money burned from savings. Wish purchases are left out.
fn burned_total(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<i64, AppError> {
    savings_spent(connection, start, end, "AND wish_id IS NULL")
}

/// Money that came from savings, including wish purchases.
fn from_savings_total(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<i64, AppError> {
    savings_spent(connection, start, end, "")
}

fn savings_spent(connection: &Connection, start: NaiveDate, end: NaiveDate, filter: &str) -> Result<i64, AppError> {
    connection
        .query_row(
            &format!(
                "SELECT COALESCE(SUM(from_general_cents + from_wish_fund_cents), 0)
                 FROM entries
                 WHERE kind = 'spent' AND date >= ?1 AND date < ?2 {filter}"
            ),
            params![start.to_string(), end.to_string()],
            |row| row.get(0),
        )
        .map_err(AppError::from)
}

fn entry_count(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<i64, AppError> {
    connection
        .query_row(
            "SELECT COUNT(*) FROM entries WHERE date >= ?1 AND date < ?2",
            params![start.to_string(), end.to_string()],
            |row| row.get(0),
        )
        .map_err(AppError::from)
}

fn top_categories(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<Vec<CategoryTotal>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT c.name, c.icon, SUM(e.amount_cents) AS total
             FROM entries e
             JOIN categories c ON c.id = e.category_id
             WHERE e.kind = 'spent' AND e.date >= ?1 AND e.date < ?2
             GROUP BY c.id
             ORDER BY total DESC, c.name
             LIMIT ?3",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map(params![start.to_string(), end.to_string(), TOP_CATEGORIES as i64], |row| {
            Ok(CategoryTotal { name: row.get(0)?, icon: row.get(1)?, cents: row.get(2)? })
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

fn top_surprise_category(connection: &Connection, start: NaiveDate, end: NaiveDate) -> Result<Option<String>, AppError> {
    connection
        .query_row(
            "SELECT c.name
             FROM entries e
             JOIN categories c ON c.id = e.category_id
             WHERE e.kind = 'spent' AND e.envelope = 'surprise' AND e.date >= ?1 AND e.date < ?2
             GROUP BY c.id
             ORDER BY SUM(e.amount_cents) DESC, c.name
             LIMIT 1",
            params![start.to_string(), end.to_string()],
            |row| row.get(0),
        )
        .optional()
        .map_err(AppError::from)
}

fn cents_for(envelopes: &[EnvelopeTotal], wanted: Envelope) -> i64 {
    envelopes
        .iter()
        .find(|total| total.envelope == wanted)
        .map(|total| total.cents)
        .unwrap_or(0)
}

fn percent(part: i64, whole: i64) -> Option<u32> {
    if whole <= 0 {
        None
    } else {
        Some((((part as f64 / whole as f64) * 100.0).round()) as u32)
    }
}

fn change_percent(current: i64, previous: i64) -> Option<i32> {
    if previous <= 0 {
        None
    } else {
        Some((((current - previous) as f64 / previous as f64) * 100.0).round() as i32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Kind, add_entry};

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn spent(date: &str, category_id: i64, envelope: Envelope, amount_cents: i64) -> EntryInput {
        EntryInput {
            date: date.to_string(),
            kind: Kind::Spent,
            envelope: Some(envelope),
            category_id,
            amount_cents,
            note: String::new(),
        }
    }

    fn received(date: &str, amount_cents: i64) -> EntryInput {
        EntryInput {
            date: date.to_string(),
            kind: Kind::Received,
            envelope: None,
            category_id: 16,
            amount_cents,
            note: String::new(),
        }
    }

    fn add(connection: &Connection, input: &EntryInput) {
        add_entry(connection, input, day("2026-10-31")).unwrap();
    }

    #[test]
    fn sums_the_month_and_builds_the_cumulative_days() {
        let connection = open_memory();
        add(&connection, &spent("2026-10-05", 1, Envelope::Need, 10_000));
        add(&connection, &spent("2026-10-06", 8, Envelope::Want, 2_500));

        let summary = month_summary(&connection, "2026-10").unwrap();

        assert_eq!(summary.entry_count, 2);
        assert_eq!(summary.spent_cents, 12_500);
        assert_eq!(summary.daily.len(), 31);
        assert_eq!(summary.daily[3].cumulative_cents, 0);
        assert_eq!(summary.daily[4], DayTotal { day: 5, cumulative_cents: 10_000 });
        assert_eq!(summary.daily[5], DayTotal { day: 6, cumulative_cents: 12_500 });
        assert_eq!(summary.daily[30], DayTotal { day: 31, cumulative_cents: 12_500 });
        assert_eq!(
            summary.envelopes,
            vec![
                EnvelopeTotal { envelope: Envelope::Need, cents: 10_000 },
                EnvelopeTotal { envelope: Envelope::Want, cents: 2_500 },
                EnvelopeTotal { envelope: Envelope::Saving, cents: 0 },
                EnvelopeTotal { envelope: Envelope::Surprise, cents: 0 },
            ]
        );
        assert_eq!(summary.top_categories.len(), 2);
        assert_eq!(summary.top_categories[0].name, "Groceries");
        assert_eq!(summary.top_categories[0].icon, "shopping-cart");
        assert_eq!(summary.top_categories[1].name, "Coffee");
    }

    #[test]
    fn keeps_the_previous_month_for_the_dashed_line_and_the_change() {
        let connection = open_memory();
        add(&connection, &spent("2026-09-30", 1, Envelope::Need, 5_000));
        add(&connection, &spent("2026-10-01", 1, Envelope::Need, 2_000));

        let summary = month_summary(&connection, "2026-10").unwrap();

        assert_eq!(summary.previous_spent_cents, 5_000);
        assert_eq!(summary.previous_daily.len(), 30);
        assert_eq!(summary.previous_daily[29].cumulative_cents, 5_000);
        assert_eq!(summary.change_percent, Some(-60));
    }

    #[test]
    fn observes_wants_surprises_and_the_top_surprise_category() {
        let connection = open_memory();
        add(&connection, &spent("2026-10-02", 6, Envelope::Want, 3_000));
        add(&connection, &spent("2026-10-03", 8, Envelope::Want, 1_000));
        add(&connection, &spent("2026-10-04", 13, Envelope::Surprise, 2_000));
        add(&connection, &spent("2026-10-05", 1, Envelope::Need, 4_000));

        let summary = month_summary(&connection, "2026-10").unwrap();

        assert_eq!(summary.want_cents, 4_000);
        assert_eq!(summary.surprise_cents, 2_000);
        assert_eq!(summary.want_share_percent, Some(40));
        assert_eq!(summary.surprise_share_percent, Some(20));
        assert_eq!(summary.top_surprise_category.as_deref(), Some("Repairs"));
    }

    #[test]
    fn lists_only_the_three_largest_categories() {
        let connection = open_memory();
        add(&connection, &spent("2026-10-02", 1, Envelope::Need, 1_000));
        add(&connection, &spent("2026-10-03", 8, Envelope::Want, 4_000));
        add(&connection, &spent("2026-10-04", 13, Envelope::Surprise, 3_000));
        add(&connection, &spent("2026-10-05", 14, Envelope::Saving, 2_000));

        let summary = month_summary(&connection, "2026-10").unwrap();

        let names: Vec<&str> = summary.top_categories.iter().map(|item| item.name.as_str()).collect();
        assert_eq!(names, vec!["Coffee", "Repairs", "Savings"]);
        assert_eq!(summary.saved_cents, 2_000);
    }

    #[test]
    fn counts_savings_and_income_without_treating_income_as_spending() {
        let connection = open_memory();
        add(&connection, &spent("2026-10-05", 14, Envelope::Saving, 100_000));
        add(&connection, &received("2026-10-25", 1_800_000));

        let summary = month_summary(&connection, "2026-10").unwrap();

        assert_eq!(summary.spent_cents, 100_000);
        assert_eq!(summary.saved_cents, 100_000);
        assert_eq!(summary.received_cents, 1_800_000);
        assert_eq!(summary.entry_count, 2);
        assert_eq!(summary.want_share_percent, Some(0));
        assert_eq!(summary.top_surprise_category, None);
    }

    #[test]
    fn an_empty_month_has_no_shares_or_top_categories() {
        let connection = open_memory();

        let summary = month_summary(&connection, "2026-10").unwrap();

        assert_eq!(summary.entry_count, 0);
        assert_eq!(summary.spent_cents, 0);
        assert_eq!(summary.daily.len(), 31);
        assert!(summary.daily.iter().all(|day| day.cumulative_cents == 0));
        assert!(summary.top_categories.is_empty());
        assert_eq!(summary.want_share_percent, None);
        assert_eq!(summary.surprise_share_percent, None);
        assert_eq!(summary.top_surprise_category, None);
        assert_eq!(summary.change_percent, None);
    }

    #[test]
    fn counts_a_burn_as_spending_and_records_how_much_came_from_savings() {
        let connection = open_memory();
        add(&connection, &spent("2026-10-05", 14, Envelope::Saving, 100_000));
        let burn = crate::savings::BurnInput {
            date: "2026-10-20".to_string(),
            envelope: Some(Envelope::Surprise),
            category_id: 13,
            amount_cents: 70_000,
            note: "Repair".to_string(),
        };
        crate::savings::add_burn(&connection, &burn, day("2026-10-31")).unwrap();

        let summary = month_summary(&connection, "2026-10").unwrap();
        assert_eq!(summary.spent_cents, 170_000);
        assert_eq!(summary.saved_cents, 100_000);
        assert_eq!(summary.burned_cents, 70_000);
        assert_eq!(summary.from_savings_cents, 70_000);
    }

    #[test]
    fn a_wish_purchase_is_from_savings_but_not_a_burn() {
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
        connection
            .execute(
                "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, note,
                    from_general_cents, from_wish_fund_cents, created_at)
                 VALUES ('2026-10-20', 'spent', 'surprise', 13, 5000, 'Repair', 5000, 0, '2026-10-20T00:00:00')",
                [],
            )
            .unwrap();

        let summary = month_summary(&connection, "2026-10").unwrap();
        assert_eq!(summary.burned_cents, 5_000);
        assert_eq!(summary.from_savings_cents, 65_000);
    }

    #[test]
    fn refuses_a_month_that_is_not_a_month() {
        let connection = open_memory();
        assert!(month_summary(&connection, "2026-13").is_err());
        assert!(month_summary(&connection, "October").is_err());
    }
}
