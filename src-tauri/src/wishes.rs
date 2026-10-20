//! The three active wishes, their order and the part of the wish fund each
//! one holds.

use std::collections::HashSet;

use chrono::NaiveDate;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::entries::{MAX_AMOUNT_CENTS, MAX_NOTE_CHARS};
use crate::error::AppError;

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

pub fn update_wish(connection: &Connection, id: i64, input: &WishInput) -> Result<(), AppError> {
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
    Ok(())
}

/// Puts the active wishes in the given order. Every active wish appears once.
pub fn reorder_wishes(connection: &Connection, ids: &[i64]) -> Result<(), AppError> {
    let mut statement = connection
        .prepare("SELECT id FROM wishes WHERE status = 'active'")
        .map_err(AppError::from)?;
    let rows = statement.query_map([], |row| row.get::<_, i64>(0)).map_err(AppError::from)?;
    let active: HashSet<i64> = rows.collect::<Result<_, _>>().map_err(AppError::from)?;
    let wanted: HashSet<i64> = ids.iter().copied().collect();
    if ids.len() != active.len() || wanted != active {
        return Err(AppError::invalid("The new order must include every active wish once"));
    }

    let transaction = connection.unchecked_transaction().map_err(AppError::from)?;
    for (index, id) in ids.iter().enumerate() {
        transaction
            .execute("UPDATE wishes SET position = ?2 WHERE id = ?1", params![id, index as i64 + 1])
            .map_err(AppError::from)?;
    }
    transaction.commit().map_err(AppError::from)
}

/// Removes an active wish. The fund it held flows to the wishes after it.
pub fn delete_wish(connection: &Connection, id: i64) -> Result<(), AppError> {
    let removed = connection
        .execute("DELETE FROM wishes WHERE id = ?1 AND status = 'active'", [id])
        .map_err(AppError::from)?;
    if removed == 0 {
        return Err(AppError::not_found("That wish is not on the list"));
    }
    Ok(())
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
    use crate::entries::{EntryInput, Envelope, Kind, add_entry};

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

    fn save(connection: &Connection, amount_cents: i64) {
        let saving = EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Saving),
            category_id: 14,
            amount_cents,
            note: String::new(),
        };
        add_entry(connection, &saving, today()).unwrap();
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
}
