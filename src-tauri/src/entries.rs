//! Entries: what was spent or received. The clock and the category rules live
//! here, so `cargo test` covers them with no window.

use chrono::{Months, NaiveDate};
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// R10,000,000, the amount the form refuses above.
pub const MAX_AMOUNT_CENTS: i64 = 10_000_000_00;

/// The most a note may hold.
pub const MAX_NOTE_CHARS: usize = 280;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Spent,
    Received,
}

impl Kind {
    pub fn as_str(self) -> &'static str {
        match self {
            Kind::Spent => "spent",
            Kind::Received => "received",
        }
    }

    fn from_str(value: &str) -> Option<Self> {
        match value {
            "spent" => Some(Kind::Spent),
            "received" => Some(Kind::Received),
            _ => None,
        }
    }

    /// The category kind an entry of this kind needs.
    fn category_kind(self) -> &'static str {
        match self {
            Kind::Spent => "spending",
            Kind::Received => "income",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Envelope {
    Need,
    Want,
    Saving,
    Surprise,
}

impl Envelope {
    pub fn as_str(self) -> &'static str {
        match self {
            Envelope::Need => "need",
            Envelope::Want => "want",
            Envelope::Saving => "saving",
            Envelope::Surprise => "surprise",
        }
    }

    pub fn from_str(value: &str) -> Option<Self> {
        match value {
            "need" => Some(Envelope::Need),
            "want" => Some(Envelope::Want),
            "saving" => Some(Envelope::Saving),
            "surprise" => Some(Envelope::Surprise),
            _ => None,
        }
    }
}

/// One entry as the screens read it.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: i64,
    pub date: String,
    pub kind: Kind,
    pub envelope: Option<Envelope>,
    pub category_id: i64,
    pub category_name: String,
    pub icon: String,
    pub amount_cents: i64,
    pub note: String,
    pub from_savings: bool,
    pub wish_id: Option<i64>,
}

/// The fields the entry form sends.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryInput {
    pub date: String,
    pub kind: Kind,
    pub envelope: Option<Envelope>,
    pub category_id: i64,
    pub amount_cents: i64,
    pub note: String,
}

/// A saved entry, with any wish the saving just completed.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EntryResult {
    pub id: i64,
    pub ready_wishes: Vec<crate::savings::WishRef>,
}

/// The entries of one `YYYY-MM` month, newest day first and newest entry
/// first inside a day.
pub fn list_entries(connection: &Connection, month: &str) -> Result<Vec<Entry>, AppError> {
    let start = month_start(month)?;
    let end = start
        .checked_add_months(Months::new(1))
        .ok_or_else(|| AppError::invalid(format!("{month} is not a month")))?;

    let mut statement = connection
        .prepare(
            "SELECT e.id, e.date, e.kind, e.envelope, e.category_id, c.name, c.icon, e.amount_cents, e.note,
                    (e.from_general_cents + e.from_wish_fund_cents) > 0 AND e.wish_id IS NULL, e.wish_id
             FROM entries e
             JOIN categories c ON c.id = e.category_id
             WHERE e.date >= ?1 AND e.date < ?2
             ORDER BY e.date DESC, e.id DESC",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map(params![start.format("%Y-%m-%d").to_string(), end.format("%Y-%m-%d").to_string()], |row| {
            Ok(Entry {
                id: row.get(0)?,
                date: row.get(1)?,
                kind: Kind::from_str(&row.get::<_, String>(2)?).unwrap_or(Kind::Spent),
                envelope: row.get::<_, Option<String>>(3)?.as_deref().and_then(Envelope::from_str),
                category_id: row.get(4)?,
                category_name: row.get(5)?,
                icon: row.get(6)?,
                amount_cents: row.get(7)?,
                note: row.get(8)?,
                from_savings: row.get(9)?,
                wish_id: row.get(10)?,
            })
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Adds one entry and returns its id.
pub fn add_entry(connection: &Connection, input: &EntryInput, today: NaiveDate) -> Result<i64, AppError> {
    let date = validate(connection, input, today, None)?;
    connection
        .execute(
            "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, note,
                                  to_wish_fund_cents, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                date.format("%Y-%m-%d").to_string(),
                input.kind.as_str(),
                input.envelope.map(Envelope::as_str),
                input.category_id,
                input.amount_cents,
                input.note,
                to_wish_fund(input),
                format!("{}T00:00:00", today),
            ],
        )
        .map_err(AppError::from)?;
    Ok(connection.last_insert_rowid())
}

/// The part of a saving that goes to the wish fund. Other entries store zero.
fn to_wish_fund(input: &EntryInput) -> i64 {
    if input.kind == Kind::Spent && input.envelope == Some(Envelope::Saving) {
        crate::savings::wish_share_cents(input.amount_cents)
    } else {
        0
    }
}

/// Adds one entry and returns its id. A saving may complete a wish, so its
/// newly ready ids come back too.
pub fn add_entry_with_ready(
    connection: &Connection,
    input: &EntryInput,
    today: NaiveDate,
) -> Result<EntryResult, AppError> {
    let before = crate::savings::pots(connection)?;
    let id = add_entry(connection, input, today)?;
    let after = crate::savings::pots(connection)?;
    let ready_wishes = crate::savings::newly_ready_between(connection, before, after)?;
    Ok(EntryResult { id, ready_wishes })
}

/// Changes every editable field of one entry. The created date stays.
pub fn update_entry(connection: &Connection, id: i64, input: &EntryInput, today: NaiveDate) -> Result<(), AppError> {
    let existing = stored_entry(connection, id)?.ok_or_else(|| AppError::not_found("That entry does not exist"))?;
    existing.refuse_wish_entry(connection)?;
    if existing.is_burn() {
        return Err(AppError::invalid("A burn cannot be edited. Delete it and log it again."));
    }
    let date = validate(connection, input, today, Some(existing.category_id))?;

    let becomes_saving = input.kind == Kind::Spent && input.envelope == Some(Envelope::Saving);
    let new_to_wish = to_wish_fund(input);
    if existing.is_saving() || becomes_saving {
        // Take the old saving out of the pots and put the new one in. A change
        // that spends money the pots no longer hold is refused.
        let pots = crate::savings::pots(connection)?;
        let general = pots.general_cents - if existing.is_saving() { existing.amount_cents } else { 0 }
            + if becomes_saving { input.amount_cents } else { 0 };
        let wish = pots.wish_fund_cents - if existing.is_saving() { existing.to_wish_fund_cents } else { 0 }
            + if becomes_saving { new_to_wish } else { 0 };
        if general < 0 || wish < 0 {
            return Err(AppError::invalid(
                "That change would take the savings below zero, because the money has already been spent or moved",
            ));
        }
    }

    connection
        .execute(
            "UPDATE entries SET date = ?2, kind = ?3, envelope = ?4, category_id = ?5,
                    amount_cents = ?6, note = ?7, to_wish_fund_cents = ?8
             WHERE id = ?1",
            params![
                id,
                date.format("%Y-%m-%d").to_string(),
                input.kind.as_str(),
                input.envelope.map(Envelope::as_str),
                input.category_id,
                input.amount_cents,
                input.note,
                new_to_wish,
            ],
        )
        .map_err(AppError::from)?;
    Ok(())
}

/// Removes one entry. A saving that has already been spent stays.
pub fn delete_entry(connection: &Connection, id: i64) -> Result<(), AppError> {
    let existing = stored_entry(connection, id)?.ok_or_else(|| AppError::not_found("That entry does not exist"))?;
    existing.refuse_wish_entry(connection)?;
    if existing.is_saving() {
        let pots = crate::savings::pots(connection)?;
        if pots.general_cents - existing.amount_cents < 0 || pots.wish_fund_cents - existing.to_wish_fund_cents < 0 {
            return Err(AppError::invalid("That saving has already been spent, so it cannot be deleted"));
        }
    }
    connection.execute("DELETE FROM entries WHERE id = ?1", [id]).map_err(AppError::from)?;
    Ok(())
}

/// The stored columns the saving rules need before an edit or a delete.
struct StoredEntry {
    kind: Kind,
    envelope: Option<Envelope>,
    category_id: i64,
    amount_cents: i64,
    to_wish_fund_cents: i64,
    from_general_cents: i64,
    from_wish_fund_cents: i64,
    wish_id: Option<i64>,
}

impl StoredEntry {
    fn is_saving(&self) -> bool {
        self.kind == Kind::Spent && self.envelope == Some(Envelope::Saving)
    }

    fn refuse_wish_entry(&self, connection: &Connection) -> Result<(), AppError> {
        let Some(wish_id) = self.wish_id else {
            return Ok(());
        };
        let status: String = connection
            .query_row("SELECT status FROM wishes WHERE id = ?1", [wish_id], |row| row.get(0))
            .map_err(AppError::from)?;
        if status == "given_away" {
            return Err(AppError::invalid(
                "This entry paid for a wish you gave away, so it stays as it is.",
            ));
        }
        Err(AppError::invalid(
            "This entry is a bought wish. Use Put back on the Wishlist to change it.",
        ))
    }

    fn is_burn(&self) -> bool {
        self.from_general_cents > 0 || self.from_wish_fund_cents > 0
    }
}

fn stored_entry(connection: &Connection, id: i64) -> Result<Option<StoredEntry>, AppError> {
    connection
        .query_row(
            "SELECT kind, envelope, category_id, amount_cents, to_wish_fund_cents,
                    from_general_cents, from_wish_fund_cents, wish_id
             FROM entries WHERE id = ?1",
            [id],
            |row| {
                Ok(StoredEntry {
                    kind: Kind::from_str(&row.get::<_, String>(0)?).unwrap_or(Kind::Spent),
                    envelope: row.get::<_, Option<String>>(1)?.as_deref().and_then(Envelope::from_str),
                    category_id: row.get(2)?,
                    amount_cents: row.get(3)?,
                    to_wish_fund_cents: row.get(4)?,
                    from_general_cents: row.get(5)?,
                    from_wish_fund_cents: row.get(6)?,
                    wish_id: row.get(7)?,
                })
            },
        )
        .optional()
        .map_err(AppError::from)
}

/// The checks every save runs. Returns the parsed date.
pub(crate) fn validate(
    connection: &Connection,
    input: &EntryInput,
    today: NaiveDate,
    own_category: Option<i64>,
) -> Result<NaiveDate, AppError> {
    let date = NaiveDate::parse_from_str(&input.date, "%Y-%m-%d")
        .map_err(|_| AppError::invalid(format!("{} is not a date", input.date)))?;
    if date > today {
        return Err(AppError::invalid("The date cannot be after today"));
    }
    if input.amount_cents <= 0 {
        return Err(AppError::invalid("Enter an amount above R0.00"));
    }
    if input.amount_cents > MAX_AMOUNT_CENTS {
        return Err(AppError::invalid("The amount cannot be above R10,000,000.00"));
    }
    if input.note.chars().count() > MAX_NOTE_CHARS {
        return Err(AppError::invalid(format!("The note cannot be longer than {MAX_NOTE_CHARS} characters")));
    }
    match input.kind {
        Kind::Spent if input.envelope.is_none() => {
            return Err(AppError::invalid("Pick an envelope for the entry"));
        }
        Kind::Received if input.envelope.is_some() => {
            return Err(AppError::invalid("A received entry has no envelope"));
        }
        _ => {}
    }

    let found: Option<(String, bool)> = connection
        .query_row("SELECT kind, archived FROM categories WHERE id = ?1", [input.category_id], |row| {
            Ok((row.get(0)?, row.get(1)?))
        })
        .optional()
        .map_err(AppError::from)?;
    let (kind, archived) = found.ok_or_else(|| AppError::invalid("That category does not exist"))?;
    if kind != input.kind.category_kind() {
        return Err(AppError::invalid(match input.kind {
            Kind::Spent => "Pick a spending category for a spent entry",
            Kind::Received => "Pick an income category for a received entry",
        }));
    }
    // An entry that already uses the category keeps it after archiving; a new
    // entry may not pick an archived one.
    if archived && own_category != Some(input.category_id) {
        return Err(AppError::invalid("That category is archived"));
    }
    Ok(date)
}

/// Parses `YYYY-MM` into its first day.
pub(crate) fn month_start(month: &str) -> Result<NaiveDate, AppError> {
    NaiveDate::parse_from_str(&format!("{month}-01"), "%Y-%m-%d")
        .map_err(|_| AppError::invalid(format!("{month} is not a month")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn input(amount_cents: i64) -> EntryInput {
        EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id: 1,
            amount_cents,
            note: String::new(),
        }
    }

    fn today() -> NaiveDate {
        day("2026-10-20")
    }

    #[test]
    fn adds_an_entry_and_lists_it_for_the_month() {
        let connection = open_memory();
        let id = add_entry(&connection, &input(4550), today()).unwrap();

        let listed = list_entries(&connection, "2026-10").unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, id);
        assert_eq!(listed[0].date, "2026-10-19");
        assert_eq!(listed[0].kind, Kind::Spent);
        assert_eq!(listed[0].envelope, Some(Envelope::Need));
        assert_eq!(listed[0].category_name, "Groceries");
        assert_eq!(listed[0].icon, "shopping-cart");
        assert_eq!(listed[0].amount_cents, 4550);
        assert!(list_entries(&connection, "2026-09").unwrap().is_empty());
    }

    #[test]
    fn lists_the_newest_day_first_and_the_newest_entry_first_in_a_day() {
        let connection = open_memory();
        let older = add_entry(&connection, &input(100), today()).unwrap();
        let mut yesterday = input(200);
        yesterday.date = "2026-10-18".to_string();
        let yesterday = add_entry(&connection, &yesterday, today()).unwrap();
        let newer = add_entry(&connection, &input(300), today()).unwrap();

        let ids: Vec<i64> = list_entries(&connection, "2026-10").unwrap().iter().map(|entry| entry.id).collect();
        assert_eq!(ids, vec![newer, older, yesterday]);
    }

    #[test]
    fn a_received_entry_has_no_envelope() {
        let connection = open_memory();
        let mut salary = input(1_800_000);
        salary.kind = Kind::Received;
        salary.envelope = None;
        salary.category_id = 16;
        salary.note = "Monthly salary".to_string();
        add_entry(&connection, &salary, today()).unwrap();

        let listed = list_entries(&connection, "2026-10").unwrap();
        assert_eq!(listed[0].kind, Kind::Received);
        assert_eq!(listed[0].envelope, None);
        assert_eq!(listed[0].category_name, "Salary");
    }

    #[test]
    fn update_changes_every_field_and_delete_removes_the_entry() {
        let connection = open_memory();
        let id = add_entry(&connection, &input(1000), today()).unwrap();

        let mut changed = input(2000);
        changed.date = "2026-10-01".to_string();
        changed.envelope = Some(Envelope::Want);
        changed.category_id = 6;
        changed.note = "Snacks".to_string();
        update_entry(&connection, id, &changed, today()).unwrap();

        let listed = list_entries(&connection, "2026-10").unwrap();
        assert_eq!(listed[0].amount_cents, 2000);
        assert_eq!(listed[0].date, "2026-10-01");
        assert_eq!(listed[0].envelope, Some(Envelope::Want));
        assert_eq!(listed[0].category_name, "Snacks");
        assert_eq!(listed[0].note, "Snacks");

        delete_entry(&connection, id).unwrap();
        assert!(list_entries(&connection, "2026-10").unwrap().is_empty());
    }

    #[test]
    fn refuses_an_amount_of_zero_or_less() {
        let connection = open_memory();
        let error = add_entry(&connection, &input(0), today()).unwrap_err();
        assert!(error.message.contains("above R0.00"), "{}", error.message);

        let error = add_entry(&connection, &input(-100), today()).unwrap_err();
        assert!(error.message.contains("above R0.00"), "{}", error.message);
    }

    #[test]
    fn refuses_an_amount_above_ten_million_rand() {
        let connection = open_memory();
        let error = add_entry(&connection, &input(MAX_AMOUNT_CENTS + 1), today()).unwrap_err();
        assert!(error.message.contains("R10,000,000.00"), "{}", error.message);
    }

    #[test]
    fn refuses_a_date_after_today() {
        let connection = open_memory();
        let mut future = input(1000);
        future.date = "2026-10-21".to_string();
        let error = add_entry(&connection, &future, today()).unwrap_err();
        assert!(error.message.contains("after today"), "{}", error.message);

        // Today itself is fine.
        let mut current = input(1000);
        current.date = "2026-10-20".to_string();
        add_entry(&connection, &current, today()).unwrap();
    }

    #[test]
    fn refuses_a_note_longer_than_280_characters() {
        let connection = open_memory();
        let mut long = input(1000);
        long.note = "a".repeat(281);
        let error = add_entry(&connection, &long, today()).unwrap_err();
        assert!(error.message.contains("280"), "{}", error.message);
    }

    #[test]
    fn refuses_a_received_entry_with_an_envelope() {
        let connection = open_memory();
        let mut received = input(1000);
        received.kind = Kind::Received;
        received.category_id = 16;
        let error = add_entry(&connection, &received, today()).unwrap_err();
        assert!(error.message.contains("no envelope"), "{}", error.message);
    }

    #[test]
    fn refuses_an_income_category_on_a_spent_entry() {
        let connection = open_memory();
        let mut spent = input(1000);
        spent.category_id = 16;
        let error = add_entry(&connection, &spent, today()).unwrap_err();
        assert!(error.message.contains("spending category"), "{}", error.message);
    }

    #[test]
    fn refuses_a_new_entry_on_an_archived_category_but_keeps_an_existing_one() {
        let connection = open_memory();
        let id = add_entry(&connection, &input(1000), today()).unwrap();
        connection.execute("UPDATE categories SET archived = 1 WHERE id = 1", []).unwrap();

        let error = add_entry(&connection, &input(1000), today()).unwrap_err();
        assert!(error.message.contains("archived"), "{}", error.message);

        let mut kept = input(2000);
        kept.note = "Still fine".to_string();
        update_entry(&connection, id, &kept, today()).unwrap();
    }

    fn saving(amount_cents: i64) -> EntryInput {
        EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Saving),
            category_id: 14,
            amount_cents,
            note: String::new(),
        }
    }

    fn burn(amount_cents: i64) -> crate::savings::BurnInput {
        crate::savings::BurnInput {
            date: "2026-10-20".to_string(),
            envelope: Some(Envelope::Surprise),
            category_id: 13,
            amount_cents,
            note: "Repair".to_string(),
        }
    }

    #[test]
    fn a_saving_stores_the_part_that_goes_to_the_wish_fund() {
        let connection = open_memory();
        let id = add_entry(&connection, &saving(1_005), today()).unwrap();

        let to_wish: i64 = connection
            .query_row("SELECT to_wish_fund_cents FROM entries WHERE id = ?1", [id], |row| row.get(0))
            .unwrap();
        assert_eq!(to_wish, 402);

        let listed = list_entries(&connection, "2026-10").unwrap();
        assert!(!listed[0].from_savings);
    }

    #[test]
    fn a_burn_entry_shows_that_it_came_from_savings() {
        let connection = open_memory();
        add_entry(&connection, &saving(100_000), today()).unwrap();
        crate::savings::add_burn(&connection, &burn(70_000), today()).unwrap();

        let listed = list_entries(&connection, "2026-10").unwrap();
        let spent = listed.iter().find(|entry| entry.note == "Repair").unwrap();
        assert!(spent.from_savings);
        assert_eq!(spent.envelope, Some(Envelope::Surprise));
        assert_eq!(spent.amount_cents, 70_000);
    }

    fn bought_wish_entry(connection: &Connection) -> i64 {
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
        connection.last_insert_rowid()
    }

    #[test]
    fn a_bought_wish_entry_is_not_marked_as_a_burn() {
        let connection = open_memory();
        bought_wish_entry(&connection);
        let listed = list_entries(&connection, "2026-10").unwrap();
        assert!(!listed[0].from_savings);
        assert_eq!(listed[0].wish_id, Some(1));
    }

    #[test]
    fn a_bought_wish_entry_cannot_be_edited_or_deleted() {
        let connection = open_memory();
        let id = bought_wish_entry(&connection);
        let mut input = wish_purchase_input();
        input.note = "Changed".to_string();

        let error = update_entry(&connection, id, &input, today()).unwrap_err();
        assert!(error.message.contains("Put back on the Wishlist"), "{}", error.message);
        let error = delete_entry(&connection, id).unwrap_err();
        assert!(error.message.contains("Put back on the Wishlist"), "{}", error.message);
        assert_eq!(list_entries(&connection, "2026-10").unwrap().len(), 1);
    }

    #[test]
    fn a_given_away_wish_entry_cannot_be_edited_or_deleted() {
        let connection = open_memory();
        let id = bought_wish_entry(&connection);
        connection.execute("UPDATE wishes SET status = 'given_away' WHERE id = 1", []).unwrap();
        let mut input = wish_purchase_input();
        input.note = "Changed".to_string();
        let message = "This entry paid for a wish you gave away, so it stays as it is.";

        let error = update_entry(&connection, id, &input, today()).unwrap_err();
        assert_eq!(error.message, message);
        let error = delete_entry(&connection, id).unwrap_err();
        assert_eq!(error.message, message);
        assert_eq!(list_entries(&connection, "2026-10").unwrap().len(), 1);
    }

    fn wish_purchase_input() -> EntryInput {
        EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Want),
            category_id: 9,
            amount_cents: 100_000,
            note: String::new(),
        }
    }

    #[test]
    fn a_spent_saving_cannot_be_deleted_or_made_smaller() {
        let connection = open_memory();
        let id = add_entry(&connection, &saving(100_000), today()).unwrap();
        crate::savings::add_burn(&connection, &burn(70_000), today()).unwrap();

        let error = delete_entry(&connection, id).unwrap_err();
        assert!(error.message.contains("already been spent"), "{}", error.message);

        let mut smaller = saving(50_000);
        smaller.note = "Smaller".to_string();
        let error = update_entry(&connection, id, &smaller, today()).unwrap_err();
        assert!(error.message.contains("below zero"), "{}", error.message);

        let mut bigger = saving(200_000);
        bigger.note = "Bigger".to_string();
        update_entry(&connection, id, &bigger, today()).unwrap();
        let to_wish: i64 = connection
            .query_row("SELECT to_wish_fund_cents FROM entries WHERE id = ?1", [id], |row| row.get(0))
            .unwrap();
        assert_eq!(to_wish, 80_000);
        assert_eq!(
            crate::savings::pots(&connection).unwrap(),
            crate::savings::Pots { general_cents: 60_000, wish_fund_cents: 70_000 }
        );
    }

    #[test]
    fn a_burn_cannot_be_edited() {
        let connection = open_memory();
        add_entry(&connection, &saving(100_000), today()).unwrap();
        let result = crate::savings::add_burn(&connection, &burn(70_000), today()).unwrap();

        let error = update_entry(&connection, result.entry_id, &input(5_000), today()).unwrap_err();
        assert!(error.message.contains("burn cannot be edited"), "{}", error.message);
    }

    #[test]
    fn refuses_a_month_that_is_not_a_month() {
        let connection = open_memory();
        assert!(list_entries(&connection, "2026-13").is_err());
        assert!(list_entries(&connection, "October").is_err());
    }

    #[test]
    fn update_and_delete_explain_a_missing_entry() {
        let connection = open_memory();
        assert_eq!(update_entry(&connection, 99, &input(100), today()).unwrap_err().kind, crate::error::ErrorKind::NotFound);
        assert_eq!(delete_entry(&connection, 99).unwrap_err().kind, crate::error::ErrorKind::NotFound);
    }
}
