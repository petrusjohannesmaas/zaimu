//! The three active wishes, their order and the part of the wish fund each
//! one holds.

use std::collections::HashSet;

use chrono::NaiveDate;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::entries::{EntryInput, Envelope, Kind, MAX_AMOUNT_CENTS, MAX_NOTE_CHARS};
use crate::error::AppError;
use crate::savings::WishRef;

/// The most wishes that can be active at once.
pub const MAX_ACTIVE_WISHES: i64 = 3;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Wish {
    pub id: i64,
    pub title: String,
    pub price_cents: i64,
    pub url: String,
    pub note: String,
    pub position: i64,
    pub created_on: String,
    pub image: Option<String>,
    pub allocated_cents: i64,
    pub days_on_list: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WishInput {
    pub title: String,
    pub price_cents: i64,
    pub url: String,
    pub note: String,
}

/// A bought wish, kept under the active list until it is given away.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BoughtWish {
    pub id: i64,
    pub title: String,
    pub price_cents: i64,
    pub image: Option<String>,
    pub bought_on: String,
}

/// The fields the buy form sends.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuyInput {
    pub date: String,
    pub envelope: Option<Envelope>,
    pub category_id: i64,
    pub amount_cents: i64,
    pub note: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BuyResult {
    pub entry_id: i64,
    pub from_wish_fund_cents: i64,
    pub from_this_month_cents: i64,
}

/// The active wishes in priority order, each with its share of the wish fund.
pub fn list_wishes(connection: &Connection, today: NaiveDate) -> Result<Vec<Wish>, AppError> {
    let shares: std::collections::HashMap<i64, i64> = crate::savings::allocations(connection)?.into_iter().collect();
    let mut statement = connection
        .prepare(
            "SELECT id, title, price_cents, url, note, position, created_on, image
             FROM wishes
             WHERE status = 'active'
             ORDER BY position, id",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map([], |row| {
            Ok(Wish {
                id: row.get(0)?,
                title: row.get(1)?,
                price_cents: row.get(2)?,
                url: row.get(3)?,
                note: row.get(4)?,
                position: row.get(5)?,
                created_on: row.get(6)?,
                image: row.get(7)?,
                allocated_cents: 0,
                days_on_list: 0,
            })
        })
        .map_err(AppError::from)?;

    let mut wishes = Vec::new();
    for row in rows {
        let mut wish = row.map_err(AppError::from)?;
        wish.allocated_cents = shares.get(&wish.id).copied().unwrap_or(0);
        wish.days_on_list = days_on_list(&wish.created_on, today);
        wishes.push(wish);
    }
    Ok(wishes)
}

pub fn add_wish(connection: &Connection, input: &WishInput, today: NaiveDate) -> Result<i64, AppError> {
    validate(input)?;
    let active: i64 = connection
        .query_row("SELECT COUNT(*) FROM wishes WHERE status = 'active'", [], |row| row.get(0))
        .map_err(AppError::from)?;
    if active >= MAX_ACTIVE_WISHES {
        return Err(AppError::invalid("Only three wishes can be active. Buy or remove a wish to add another"));
    }
    let position: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM wishes WHERE status = 'active'",
            [],
            |row| row.get(0),
        )
        .map_err(AppError::from)?;
    connection
        .execute(
            "INSERT INTO wishes (title, price_cents, url, note, position, status, created_on)
             VALUES (?1, ?2, ?3, ?4, ?5, 'active', ?6)",
            params![
                input.title.trim(),
                input.price_cents,
                input.url.trim(),
                input.note,
                position,
                today.format("%Y-%m-%d").to_string(),
            ],
        )
        .map_err(AppError::from)?;
    Ok(connection.last_insert_rowid())
}

pub fn update_wish(connection: &Connection, id: i64, input: &WishInput) -> Result<Vec<WishRef>, AppError> {
    let before = crate::savings::ready_wishes(connection)?;
    validate(input)?;
    let changed = connection
        .execute(
            "UPDATE wishes SET title = ?2, price_cents = ?3, url = ?4, note = ?5
             WHERE id = ?1 AND status = 'active'",
            params![id, input.title.trim(), input.price_cents, input.url.trim(), input.note],
        )
        .map_err(AppError::from)?;
    if changed == 0 {
        return Err(AppError::not_found("That wish is not on the list"));
    }
    let after = crate::savings::ready_wishes(connection)?;
    Ok(newly_ready(&before, after))
}

/// Puts the active wishes in the given order. Every active wish appears once.
pub fn reorder_wishes(connection: &Connection, ids: &[i64]) -> Result<Vec<WishRef>, AppError> {
    let mut statement = connection
        .prepare("SELECT id FROM wishes WHERE status = 'active'")
        .map_err(AppError::from)?;
    let rows = statement.query_map([], |row| row.get::<_, i64>(0)).map_err(AppError::from)?;
    let active: HashSet<i64> = rows.collect::<Result<_, _>>().map_err(AppError::from)?;
    let wanted: HashSet<i64> = ids.iter().copied().collect();
    if ids.len() != active.len() || wanted != active {
        return Err(AppError::invalid("The new order must include every active wish once"));
    }

    let before = crate::savings::ready_wishes(connection)?;
    let transaction = connection.unchecked_transaction().map_err(AppError::from)?;
    for (index, id) in ids.iter().enumerate() {
        transaction
            .execute("UPDATE wishes SET position = ?2 WHERE id = ?1", params![id, index as i64 + 1])
            .map_err(AppError::from)?;
    }
    transaction.commit().map_err(AppError::from)?;
    let after = crate::savings::ready_wishes(connection)?;
    Ok(newly_ready(&before, after))
}

/// Removes an active wish. The fund it held flows to the wishes after it.
pub fn delete_wish(connection: &Connection, id: i64) -> Result<Vec<WishRef>, AppError> {
    let before = crate::savings::ready_wishes(connection)?;
    let removed = connection
        .execute("DELETE FROM wishes WHERE id = ?1 AND status = 'active'", [id])
        .map_err(AppError::from)?;
    if removed == 0 {
        return Err(AppError::not_found("That wish is not on the list"));
    }
    let after = crate::savings::ready_wishes(connection)?;
    Ok(newly_ready(&before, after))
}

/// The active wishes the fund covers completely, as the wishlist shows them.
pub fn ready_wishes(connection: &Connection, today: NaiveDate) -> Result<Vec<Wish>, AppError> {
    Ok(list_wishes(connection, today)?
        .into_iter()
        .filter(|wish| wish.allocated_cents == wish.price_cents)
        .collect())
}

/// The wishes that were bought, newest first.
pub fn list_bought_wishes(connection: &Connection) -> Result<Vec<BoughtWish>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT w.id, w.title, w.price_cents, w.image, COALESCE(e.date, w.created_on)
             FROM wishes w
             LEFT JOIN entries e ON e.id = w.bought_entry_id
             WHERE w.status = 'bought'
             ORDER BY COALESCE(e.date, w.created_on) DESC, w.id DESC",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map([], |row| {
            Ok(BoughtWish {
                id: row.get(0)?,
                title: row.get(1)?,
                price_cents: row.get(2)?,
                image: row.get(3)?,
                bought_on: row.get(4)?,
            })
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Buys an active wish. The wish fund pays up to the wish's allocation and
/// the rest comes from this month's money.
pub fn buy_wish(
    connection: &Connection,
    id: i64,
    input: &BuyInput,
    today: NaiveDate,
) -> Result<BuyResult, AppError> {
    let found: Option<(String, String)> = connection
        .query_row("SELECT status, title FROM wishes WHERE id = ?1", [id], |row| {
            Ok((row.get(0)?, row.get(1)?))
        })
        .optional()
        .map_err(AppError::from)?;
    let (status, _) = found.ok_or_else(|| AppError::not_found("That wish is not on the list"))?;
    if status != "active" {
        return Err(AppError::invalid("That wish is not on the list"));
    }

    if input.envelope == Some(Envelope::Saving) {
        return Err(AppError::invalid(crate::savings::SAVING_ENVELOPE_REFUSED));
    }
    let entry = EntryInput {
        date: input.date.clone(),
        kind: Kind::Spent,
        envelope: Some(input.envelope.unwrap_or(Envelope::Want)),
        category_id: input.category_id,
        amount_cents: input.amount_cents,
        note: input.note.clone(),
    };
    let date = crate::entries::validate(connection, &entry, today, None)?;
    let allocated = crate::savings::allocations(connection)?
        .into_iter()
        .find(|(wish_id, _)| *wish_id == id)
        .map(|(_, cents)| cents)
        .unwrap_or(0);
    let from_wish = allocated.min(input.amount_cents);
    let extra = input.amount_cents - from_wish;

    let transaction = connection.unchecked_transaction().map_err(AppError::from)?;
    transaction
        .execute(
            "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, note,
                                  wish_id, from_wish_fund_cents, created_at)
             VALUES (?1, 'spent', ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                date.format("%Y-%m-%d").to_string(),
                input.envelope.unwrap_or(Envelope::Want).as_str(),
                input.category_id,
                input.amount_cents,
                input.note,
                id,
                from_wish,
                format!("{}T00:00:00", today),
            ],
        )
        .map_err(AppError::from)?;
    let entry_id = transaction.last_insert_rowid();
    transaction
        .execute(
            "UPDATE wishes SET status = 'bought', bought_entry_id = ?2 WHERE id = ?1",
            params![id, entry_id],
        )
        .map_err(AppError::from)?;
    transaction.commit().map_err(AppError::from)?;

    Ok(BuyResult { entry_id, from_wish_fund_cents: from_wish, from_this_month_cents: extra })
}

/// Returns a bought wish to the list and deletes the entry that bought it.
pub fn put_back(connection: &Connection, id: i64) -> Result<WishRef, AppError> {
    let found: Option<(String, Option<i64>, String)> = connection
        .query_row("SELECT status, bought_entry_id, title FROM wishes WHERE id = ?1", [id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })
        .optional()
        .map_err(AppError::from)?;
    let (status, entry_id, title) =
        found.ok_or_else(|| AppError::not_found("That wish does not exist"))?;
    if status != "bought" {
        return Err(AppError::invalid("Only a bought wish can be put back"));
    }

    let active: i64 = connection
        .query_row("SELECT COUNT(*) FROM wishes WHERE status = 'active'", [], |row| row.get(0))
        .map_err(AppError::from)?;
    if active >= MAX_ACTIVE_WISHES {
        return Err(AppError::invalid(
            "Only three wishes can be active. Buy or remove a wish to add another",
        ));
    }

    let transaction = connection.unchecked_transaction().map_err(AppError::from)?;
    if let Some(entry_id) = entry_id {
        transaction.execute("DELETE FROM entries WHERE id = ?1", [entry_id]).map_err(AppError::from)?;
    }
    let position: i64 = transaction
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM wishes WHERE status = 'active'",
            [],
            |row| row.get(0),
        )
        .map_err(AppError::from)?;
    transaction
        .execute(
            "UPDATE wishes SET status = 'active', bought_entry_id = NULL, position = ?2 WHERE id = ?1",
            params![id, position],
        )
        .map_err(AppError::from)?;
    transaction.commit().map_err(AppError::from)?;
    Ok(WishRef { id, title })
}

/// Gives a bought wish away. Its entry stays, so the star and title remain.
pub fn give_away(connection: &Connection, id: i64) -> Result<(), AppError> {
    let changed = connection
        .execute("UPDATE wishes SET status = 'given_away' WHERE id = ?1 AND status = 'bought'", [id])
        .map_err(AppError::from)?;
    if changed == 0 {
        return Err(AppError::invalid("Only a bought wish can be given away"));
    }
    Ok(())
}

fn newly_ready(before: &[WishRef], after: Vec<WishRef>) -> Vec<WishRef> {
    after
        .into_iter()
        .filter(|wish| !before.iter().any(|old| old.id == wish.id))
        .collect()
}

/// The stored image file name and crop for one wish.
pub fn image_info(connection: &Connection, id: i64) -> Result<(String, crate::images::Crop), AppError> {
    let row = connection
        .query_row(
            "SELECT image, crop_x, crop_y, crop_size FROM wishes WHERE id = ?1",
            [id],
            |row| {
                Ok((
                    row.get::<_, Option<String>>(0)?,
                    row.get::<_, Option<f64>>(1)?,
                    row.get::<_, Option<f64>>(2)?,
                    row.get::<_, Option<f64>>(3)?,
                ))
            },
        )
        .optional()
        .map_err(AppError::from)?;
    match row {
        None => Err(AppError::not_found("That wish does not exist")),
        Some((None, ..)) => Err(AppError::invalid("That wish has no image")),
        Some((Some(file), Some(x), Some(y), Some(size))) => {
            Ok((file, crate::images::Crop { x, y, size }))
        }
        Some(_) => Err(AppError::invalid("That wish has no crop")),
    }
}

/// Stores the image file name and crop on one wish.
pub fn set_image_info(
    connection: &Connection,
    id: i64,
    file: &str,
    crop: crate::images::Crop,
) -> Result<(), AppError> {
    let changed = connection
        .execute(
            "UPDATE wishes SET image = ?2, crop_x = ?3, crop_y = ?4, crop_size = ?5 WHERE id = ?1",
            params![id, file, crop.x, crop.y, crop.size],
        )
        .map_err(AppError::from)?;
    if changed == 0 {
        return Err(AppError::not_found("That wish does not exist"));
    }
    Ok(())
}

/// Checks that a wish exists, before an image is written for it.
pub fn check_exists(connection: &Connection, id: i64) -> Result<(), AppError> {
    let found: bool = connection
        .query_row("SELECT EXISTS(SELECT 1 FROM wishes WHERE id = ?1)", [id], |row| row.get(0))
        .map_err(AppError::from)?;
    if found { Ok(()) } else { Err(AppError::not_found("That wish does not exist")) }
}

/// The clock decides how long a wish has been on the list. The first day
/// counts as day one.
fn days_on_list(created_on: &str, today: NaiveDate) -> i64 {
    NaiveDate::parse_from_str(created_on, "%Y-%m-%d")
        .map(|created| (today - created).num_days().max(0) + 1)
        .unwrap_or(1)
}

fn validate(input: &WishInput) -> Result<(), AppError> {
    if input.title.trim().is_empty() {
        return Err(AppError::invalid("A wish needs a title"));
    }
    if input.price_cents <= 0 {
        return Err(AppError::invalid("A wish needs a price above R0.00"));
    }
    if input.price_cents > MAX_AMOUNT_CENTS {
        return Err(AppError::invalid("The price cannot be above R10,000,000.00"));
    }
    if input.note.chars().count() > MAX_NOTE_CHARS {
        return Err(AppError::invalid(format!("The note cannot be longer than {MAX_NOTE_CHARS} characters")));
    }
    let url = input.url.trim();
    if !url.is_empty() && !url.starts_with("http://") && !url.starts_with("https://") {
        return Err(AppError::invalid("The link must start with http:// or https://"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Envelope, Kind, add_entry, add_entry_with_ready, list_entries};

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").unwrap()
    }

    fn today() -> NaiveDate {
        day("2026-10-20")
    }

    fn wish(title: &str, price_cents: i64) -> WishInput {
        WishInput { title: title.to_string(), price_cents, url: String::new(), note: String::new() }
    }

    fn add(connection: &Connection, title: &str, price_cents: i64) -> i64 {
        add_wish(connection, &wish(title, price_cents), today()).unwrap()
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

    fn save(connection: &Connection, amount_cents: i64) {
        add_entry(connection, &saving(amount_cents), today()).unwrap();
    }

    fn buy(connection: &Connection, id: i64, amount_cents: i64) -> BuyResult {
        buy_wish(
            connection,
            id,
            &BuyInput {
                date: "2026-10-20".to_string(),
                envelope: Some(Envelope::Want),
                category_id: 9,
                amount_cents,
                note: "Bought".to_string(),
            },
            today(),
        )
        .unwrap()
    }

    #[test]
    fn adds_up_to_three_active_wishes() {
        let connection = open_memory();
        add(&connection, "Bicycle", 100_000);
        add(&connection, "Camera", 200_000);
        add(&connection, "Desk", 300_000);

        let error = add_wish(&connection, &wish("Lamp", 50_000), today()).unwrap_err();
        assert!(error.message.contains("Buy or remove a wish"), "{}", error.message);
        assert_eq!(list_wishes(&connection, today()).unwrap().len(), 3);
    }

    #[test]
    fn refuses_a_link_that_is_not_http_or_https() {
        let connection = open_memory();
        let mut input = wish("Bicycle", 100_000);

        input.url = "ftp://example.com/bike".to_string();
        assert!(add_wish(&connection, &input, today()).is_err());
        input.url = "example.com/bike".to_string();
        assert!(add_wish(&connection, &input, today()).is_err());

        input.url = "https://example.com/bike".to_string();
        assert!(add_wish(&connection, &input, today()).is_ok());
        input.title = "Camera".to_string();
        input.url = "http://example.com/camera".to_string();
        assert!(add_wish(&connection, &input, today()).is_ok());
    }

    #[test]
    fn fills_the_wish_fund_in_order_and_after_a_reorder() {
        let connection = open_memory();
        save(&connection, 100_000);
        let first = add(&connection, "Bicycle", 30_000);
        let second = add(&connection, "Camera", 30_000);
        let third = add(&connection, "Desk", 30_000);

        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.iter().map(|wish| wish.allocated_cents).collect::<Vec<_>>(), vec![30_000, 10_000, 0]);

        reorder_wishes(&connection, &[third, second, first]).unwrap();
        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.iter().map(|wish| wish.title.as_str()).collect::<Vec<_>>(), vec!["Desk", "Camera", "Bicycle"]);
        assert_eq!(listed.iter().map(|wish| wish.allocated_cents).collect::<Vec<_>>(), vec![30_000, 10_000, 0]);
    }

    #[test]
    fn a_new_price_recalculates_the_waterfall() {
        let connection = open_memory();
        save(&connection, 100_000);
        let first = add(&connection, "Bicycle", 20_000);
        add(&connection, "Camera", 30_000);

        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.iter().map(|wish| wish.allocated_cents).collect::<Vec<_>>(), vec![20_000, 20_000]);

        update_wish(&connection, first, &wish("Bicycle", 30_000)).unwrap();
        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.iter().map(|wish| wish.allocated_cents).collect::<Vec<_>>(), vec![30_000, 10_000]);
    }

    #[test]
    fn deleting_a_wish_moves_its_money_on() {
        let connection = open_memory();
        save(&connection, 100_000);
        let first = add(&connection, "Bicycle", 30_000);
        let second = add(&connection, "Camera", 30_000);
        assert_eq!(list_wishes(&connection, today()).unwrap()[1].allocated_cents, 10_000);

        delete_wish(&connection, first).unwrap();
        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, second);
        assert_eq!(listed[0].allocated_cents, 30_000);
    }

    #[test]
    fn days_on_list_counts_from_the_clock() {
        let connection = open_memory();
        add_wish(&connection, &wish("Bicycle", 100_000), day("2026-10-18")).unwrap();

        assert_eq!(list_wishes(&connection, day("2026-10-18")).unwrap()[0].days_on_list, 1);
        assert_eq!(list_wishes(&connection, day("2026-10-20")).unwrap()[0].days_on_list, 3);
    }

    #[test]
    fn refuses_a_partial_reorder() {
        let connection = open_memory();
        let first = add(&connection, "Bicycle", 100_000);
        add(&connection, "Camera", 200_000);

        let error = reorder_wishes(&connection, &[first]).unwrap_err();
        assert!(error.message.contains("every active wish"), "{}", error.message);
    }

    #[test]
    fn checks_the_title_the_price_and_the_note() {
        let connection = open_memory();
        assert!(add_wish(&connection, &wish("  ", 100_000), today()).is_err());
        assert!(add_wish(&connection, &wish("Bicycle", 0), today()).is_err());

        let mut long = wish("Bicycle", 100_000);
        long.note = "a".repeat(281);
        let error = add_wish(&connection, &long, today()).unwrap_err();
        assert!(error.message.contains("280"), "{}", error.message);
    }

    #[test]
    fn update_and_delete_explain_a_missing_wish() {
        let connection = open_memory();
        assert_eq!(update_wish(&connection, 99, &wish("Bicycle", 100_000)).unwrap_err().kind, crate::error::ErrorKind::NotFound);
        assert_eq!(delete_wish(&connection, 99).unwrap_err().kind, crate::error::ErrorKind::NotFound);
    }

    #[test]
    fn an_unknown_created_date_still_counts_as_one_day() {
        let connection = open_memory();
        connection
            .execute(
                "INSERT INTO wishes (title, price_cents, position, status, created_on)
                 VALUES ('Bicycle', 100000, 1, 'active', 'not-a-date')",
                [],
            )
            .unwrap();
        assert_eq!(list_wishes(&connection, today()).unwrap()[0].days_on_list, 1);
    }

    #[test]
    fn buying_uses_the_fund_and_marks_the_wish_bought() {
        let connection = open_memory();
        save(&connection, 100_000);
        let id = add(&connection, "Bicycle", 100_000);

        let result = buy(&connection, id, 100_000);
        assert_eq!(result.from_wish_fund_cents, 40_000);
        assert_eq!(result.from_this_month_cents, 60_000);
        assert!(list_wishes(&connection, today()).unwrap().is_empty());
        assert_eq!(crate::savings::pots(&connection).unwrap().wish_fund_cents, 0);

        let bought = list_bought_wishes(&connection).unwrap();
        assert_eq!(bought.len(), 1);
        assert_eq!(bought[0].title, "Bicycle");

        let entries = list_entries(&connection, "2026-10").unwrap();
        assert_eq!(entries[0].wish_id, Some(id));
        assert_eq!(entries[0].amount_cents, 100_000);
    }

    #[test]
    fn buying_cannot_use_the_saving_envelope() {
        let connection = open_memory();
        save(&connection, 100_000);
        let id = add(&connection, "Bicycle", 100_000);

        let error = buy_wish(
            &connection,
            id,
            &BuyInput {
                date: "2026-10-20".to_string(),
                envelope: Some(Envelope::Saving),
                category_id: 9,
                amount_cents: 100_000,
                note: "Bought".to_string(),
            },
            today(),
        )
        .unwrap_err();
        assert!(error.message.contains("can't go back into the Saving envelope"), "{}", error.message);
        assert_eq!(list_wishes(&connection, today()).unwrap().len(), 1);
    }

    #[test]
    fn buying_before_a_wish_is_funded_charges_the_rest_to_the_month() {
        let connection = open_memory();
        save(&connection, 10_000);
        let id = add(&connection, "Bicycle", 100_000);

        let result = buy(&connection, id, 100_000);
        assert_eq!(result.from_wish_fund_cents, 4_000);
        assert_eq!(result.from_this_month_cents, 96_000);
    }

    #[test]
    fn over_funding_leaves_the_rest_for_the_next_wish() {
        let connection = open_memory();
        save(&connection, 500_000);
        let first = add(&connection, "Bicycle", 100_000);
        let second = add(&connection, "Camera", 100_000);
        assert_eq!(ready_wishes(&connection, today()).unwrap().len(), 2);

        let result = buy(&connection, first, 100_000);
        assert_eq!(result.from_wish_fund_cents, 100_000);
        let listed = list_wishes(&connection, today()).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, second);
        assert_eq!(listed[0].allocated_cents, 100_000);
        assert_eq!(crate::savings::pots(&connection).unwrap().wish_fund_cents, 100_000);
    }

    #[test]
    fn put_back_deletes_the_entry_and_restores_the_fund() {
        let connection = open_memory();
        save(&connection, 250_000);
        let id = add(&connection, "Bicycle", 100_000);
        buy(&connection, id, 100_000);
        assert_eq!(crate::savings::pots(&connection).unwrap().wish_fund_cents, 0);

        put_back(&connection, id).unwrap();
        assert_eq!(list_wishes(&connection, today()).unwrap()[0].id, id);
        assert!(list_bought_wishes(&connection).unwrap().is_empty());
        assert_eq!(crate::savings::pots(&connection).unwrap().wish_fund_cents, 100_000);
        assert_eq!(list_entries(&connection, "2026-10").unwrap().len(), 1);
    }

    #[test]
    fn put_back_is_refused_while_three_wishes_are_active() {
        let connection = open_memory();
        save(&connection, 500_000);
        let first = add(&connection, "Bicycle", 10_000);
        add(&connection, "Camera", 10_000);
        add(&connection, "Desk", 10_000);
        buy(&connection, first, 10_000);
        add(&connection, "Lamp", 10_000);

        let error = put_back(&connection, first).unwrap_err();
        assert!(error.message.contains("three wishes"), "{}", error.message);
    }

    #[test]
    fn giving_away_keeps_the_entry() {
        let connection = open_memory();
        save(&connection, 100_000);
        let id = add(&connection, "Bicycle", 50_000);
        buy(&connection, id, 50_000);

        give_away(&connection, id).unwrap();
        assert!(list_bought_wishes(&connection).unwrap().is_empty());
        let entries = list_entries(&connection, "2026-10").unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].wish_id, Some(id));
    }

    #[test]
    fn a_saving_that_completes_a_wish_returns_it_as_ready() {
        let connection = open_memory();
        save(&connection, 200_000);
        let id = add(&connection, "Bicycle", 100_000);
        assert!(ready_wishes(&connection, today()).unwrap().is_empty());

        let result = add_entry_with_ready(&connection, &saving(50_000), today()).unwrap();
        assert_eq!(result.ready_wishes, vec![WishRef { id, title: "Bicycle".to_string() }]);
    }

    #[test]
    fn a_reorder_that_completes_a_wish_returns_it_as_ready() {
        let connection = open_memory();
        save(&connection, 250_000);
        let first = add(&connection, "Bicycle", 50_000);
        let second = add(&connection, "Camera", 100_000);

        let ready = reorder_wishes(&connection, &[second, first]).unwrap();
        assert_eq!(ready, vec![WishRef { id: second, title: "Camera".to_string() }]);
    }

    #[test]
    fn a_lower_price_returns_the_wish_as_ready() {
        let connection = open_memory();
        save(&connection, 250_000);
        let id = add(&connection, "Bicycle", 200_000);

        let ready = update_wish(&connection, id, &wish("Bicycle", 100_000)).unwrap();
        assert_eq!(ready, vec![WishRef { id, title: "Bicycle".to_string() }]);
    }

    #[test]
    fn ready_wishes_lists_only_the_fully_funded() {
        let connection = open_memory();
        save(&connection, 250_000);
        add(&connection, "Bicycle", 50_000);
        add(&connection, "Camera", 200_000);

        let ready = ready_wishes(&connection, today()).unwrap();
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0].title, "Bicycle");
    }

    #[test]
    fn buying_and_giving_away_explain_a_missing_or_active_wish() {
        let connection = open_memory();
        let id = add(&connection, "Bicycle", 100_000);

        assert_eq!(buy_wish(&connection, 99, &BuyInput {
            date: "2026-10-20".to_string(),
            envelope: None,
            category_id: 9,
            amount_cents: 100_000,
            note: String::new(),
        }, today()).unwrap_err().kind, crate::error::ErrorKind::NotFound);
        assert!(give_away(&connection, id).is_err());
        assert_eq!(put_back(&connection, 99).unwrap_err().kind, crate::error::ErrorKind::NotFound);
    }
}
