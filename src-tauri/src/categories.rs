//! Categories: the spending and income buckets entries carry. The seeded 15
//! spending and 3 income categories come from migration 1.

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::entries::Envelope;
use crate::error::AppError;

const MAX_NAME_CHARS: usize = 60;

/// One category as the screens read it.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub kind: String,
    pub default_envelope: Option<Envelope>,
    pub icon: String,
    pub position: i64,
    pub archived: bool,
    pub is_tithing: bool,
    pub entry_count: i64,
}

/// The fields the category form sends.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryInput {
    pub name: String,
    pub kind: String,
    pub default_envelope: Option<Envelope>,
    pub icon: String,
}

/// Every category, spending first, each kind in its own order.
pub fn list_categories(connection: &Connection) -> Result<Vec<Category>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT c.id, c.name, c.kind, c.default_envelope, c.icon, c.position, c.archived, c.is_tithing,
                    (SELECT count(*) FROM entries e WHERE e.category_id = c.id) AS entry_count
             FROM categories c
             ORDER BY CASE c.kind WHEN 'spending' THEN 0 ELSE 1 END, c.position, c.id",
        )
        .map_err(AppError::from)?;
    let rows = statement
        .query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                default_envelope: row.get::<_, Option<String>>(3)?.as_deref().and_then(Envelope::from_str),
                icon: row.get(4)?,
                position: row.get(5)?,
                archived: row.get(6)?,
                is_tithing: row.get(7)?,
                entry_count: row.get(8)?,
            })
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Adds a category at the end of its kind and returns its id.
pub fn add_category(connection: &Connection, input: &CategoryInput) -> Result<i64, AppError> {
    validate_kind(&input.kind)?;
    let name = clean_name(&input.name)?;
    let icon = clean_icon(&input.icon)?;
    let envelope = envelope_for(&input.kind, input.default_envelope)?;
    ensure_unique(connection, &name, &input.kind, None)?;
    let position: i64 = connection
        .query_row(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM categories WHERE kind = ?1",
            [&input.kind],
            |row| row.get(0),
        )
        .map_err(AppError::from)?;
    connection
        .execute(
            "INSERT INTO categories (name, kind, default_envelope, icon, position) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![name, input.kind, envelope.map(Envelope::as_str), icon, position],
        )
        .map_err(AppError::from)?;
    Ok(connection.last_insert_rowid())
}

/// Changes a category's name, icon and default envelope. The kind never
/// changes, and past entries keep their own envelope.
pub fn update_category(connection: &Connection, id: i64, input: &CategoryInput) -> Result<(), AppError> {
    let kind: Option<String> = connection
        .query_row("SELECT kind FROM categories WHERE id = ?1", [id], |row| row.get(0))
        .optional()
        .map_err(AppError::from)?;
    let kind = kind.ok_or_else(|| AppError::not_found("That category does not exist"))?;
    let name = clean_name(&input.name)?;
    let icon = clean_icon(&input.icon)?;
    let envelope = envelope_for(&kind, input.default_envelope)?;
    ensure_unique(connection, &name, &kind, Some(id))?;
    connection
        .execute(
            "UPDATE categories SET name = ?2, default_envelope = ?3, icon = ?4 WHERE id = ?1",
            params![id, name, envelope.map(Envelope::as_str), icon],
        )
        .map_err(AppError::from)?;
    Ok(())
}

/// Puts one kind's categories in the given order. The list must name every
/// category of that kind exactly once.
pub fn reorder_categories(connection: &Connection, kind: &str, ids: &[i64]) -> Result<(), AppError> {
    validate_kind(kind)?;
    let mut existing: Vec<i64> = connection
        .prepare("SELECT id FROM categories WHERE kind = ?1")
        .map_err(AppError::from)?
        .query_map([kind], |row| row.get(0))
        .map_err(AppError::from)?
        .collect::<Result<_, _>>()
        .map_err(AppError::from)?;
    existing.sort_unstable();
    let mut wanted = ids.to_vec();
    wanted.sort_unstable();
    if existing != wanted {
        return Err(AppError::invalid("The order must name every category of that kind once"));
    }

    let transaction = connection.unchecked_transaction().map_err(AppError::from)?;
    for (index, id) in ids.iter().enumerate() {
        transaction
            .execute("UPDATE categories SET position = ?2 WHERE id = ?1", params![id, index as i64 + 1])
            .map_err(AppError::from)?;
    }
    transaction.commit().map_err(AppError::from)
}

/// Archives or brings back a category. Archived categories leave the entry
/// form but stay on past entries.
pub fn set_archived(connection: &Connection, id: i64, archived: bool) -> Result<(), AppError> {
    let changed = connection
        .execute("UPDATE categories SET archived = ?2 WHERE id = ?1", params![id, archived as i64])
        .map_err(AppError::from)?;
    if changed == 0 {
        return Err(AppError::not_found("That category does not exist"));
    }
    Ok(())
}

/// Removes a category that no entry uses, and closes the gap in its order.
pub fn delete_category(connection: &Connection, id: i64) -> Result<(), AppError> {
    let found: Option<(String, i64)> = connection
        .query_row("SELECT kind, position FROM categories WHERE id = ?1", [id], |row| {
            Ok((row.get(0)?, row.get(1)?))
        })
        .optional()
        .map_err(AppError::from)?;
    let (kind, position) = found.ok_or_else(|| AppError::not_found("That category does not exist"))?;
    let entries: i64 = connection
        .query_row("SELECT count(*) FROM entries WHERE category_id = ?1", [id], |row| row.get(0))
        .map_err(AppError::from)?;
    if entries > 0 {
        return Err(AppError::invalid("That category has entries and cannot be deleted; archive it instead"));
    }
    connection.execute("DELETE FROM categories WHERE id = ?1", [id]).map_err(AppError::from)?;
    connection
        .execute(
            "UPDATE categories SET position = position - 1 WHERE kind = ?1 AND position > ?2",
            params![kind, position],
        )
        .map_err(AppError::from)?;
    Ok(())
}

fn validate_kind(kind: &str) -> Result<(), AppError> {
    if kind == "spending" || kind == "income" {
        Ok(())
    } else {
        Err(AppError::invalid("A category is either spending or income"))
    }
}

fn clean_name(name: &str) -> Result<String, AppError> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::invalid("Give the category a name"));
    }
    if name.chars().count() > MAX_NAME_CHARS {
        return Err(AppError::invalid(format!("A category name cannot be longer than {MAX_NAME_CHARS} characters")));
    }
    Ok(name.to_string())
}

fn clean_icon(icon: &str) -> Result<String, AppError> {
    let icon = icon.trim();
    if icon.is_empty() {
        return Err(AppError::invalid("Pick an icon"));
    }
    if !icon.chars().all(|character| character.is_ascii_lowercase() || character.is_ascii_digit() || character == '-') {
        return Err(AppError::invalid("An icon name uses lower-case letters, digits and dashes"));
    }
    Ok(icon.to_string())
}

fn envelope_for(kind: &str, envelope: Option<Envelope>) -> Result<Option<Envelope>, AppError> {
    match (kind, envelope) {
        ("spending", Some(envelope)) => Ok(Some(envelope)),
        ("spending", None) => Err(AppError::invalid("Pick a default envelope for a spending category")),
        ("income", _) => Ok(None),
        _ => Err(AppError::invalid("A category is either spending or income")),
    }
}

fn ensure_unique(connection: &Connection, name: &str, kind: &str, own: Option<i64>) -> Result<(), AppError> {
    let found: Option<i64> = connection
        .query_row(
            "SELECT id FROM categories WHERE kind = ?1 AND name = ?2 AND (?3 IS NULL OR id <> ?3)",
            params![kind, name, own],
            |row| row.get(0),
        )
        .optional()
        .map_err(AppError::from)?;
    if found.is_some() {
        return Err(AppError::invalid(format!("There is already a {kind} category called {name}")));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{self, EntryInput, Kind};

    fn input(name: &str, kind: &str) -> CategoryInput {
        CategoryInput {
            name: name.to_string(),
            kind: kind.to_string(),
            default_envelope: if kind == "spending" { Some(Envelope::Want) } else { None },
            icon: "ice-cream-cone".to_string(),
        }
    }

    #[test]
    fn lists_the_fifteen_spending_and_three_income_categories() {
        let connection = open_memory();
        let categories = list_categories(&connection).unwrap();
        assert_eq!(categories.len(), 18);
        assert_eq!(categories.iter().filter(|item| item.kind == "spending").count(), 15);
        assert_eq!(categories.iter().filter(|item| item.kind == "income").count(), 3);

        let groceries = &categories[0];
        assert_eq!(groceries.name, "Groceries");
        assert_eq!(groceries.default_envelope, Some(Envelope::Need));
        assert_eq!(groceries.icon, "shopping-cart");
        assert_eq!(groceries.position, 1);
        assert!(!groceries.archived);
        assert_eq!(groceries.entry_count, 0);

        let tithing = categories.iter().find(|item| item.is_tithing).unwrap();
        assert_eq!(tithing.name, "Tithing");

        // Spending comes before income.
        assert_eq!(categories[15].name, "Salary");
        assert_eq!(categories[15].default_envelope, None);
    }

    #[test]
    fn adds_a_category_at_the_end_of_its_kind() {
        let connection = open_memory();
        let id = add_category(&connection, &input("Ice cream", "spending")).unwrap();
        let categories = list_categories(&connection).unwrap();
        let added = categories.iter().find(|item| item.id == id).unwrap();
        assert_eq!(added.position, 16);
        assert_eq!(added.default_envelope, Some(Envelope::Want));
        assert_eq!(added.icon, "ice-cream-cone");

        let income = add_category(&connection, &input("Pocket money", "income")).unwrap();
        let categories = list_categories(&connection).unwrap();
        assert_eq!(categories.iter().find(|item| item.id == income).unwrap().position, 4);
    }

    #[test]
    fn refuses_a_blank_name_or_icon() {
        let connection = open_memory();
        let mut blank = input("  ", "spending");
        assert!(add_category(&connection, &blank).unwrap_err().message.contains("name"));
        blank = input("Fine", "spending");
        blank.icon = "  ".to_string();
        assert!(add_category(&connection, &blank).unwrap_err().message.contains("icon"));
    }

    #[test]
    fn keeps_names_unique_within_a_kind_only() {
        let connection = open_memory();
        let error = add_category(&connection, &input("Groceries", "spending")).unwrap_err();
        assert!(error.message.contains("already"), "{}", error.message);

        // The same name in the other kind is fine.
        add_category(&connection, &input("Groceries", "income")).unwrap();
    }

    #[test]
    fn renaming_a_category_renames_it_on_past_entries() {
        let connection = open_memory();
        let entry = EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id: 1,
            amount_cents: 1000,
            note: String::new(),
        };
        entries::add_entry(&connection, &entry, chrono::NaiveDate::from_ymd_opt(2026, 10, 20).unwrap()).unwrap();

        let mut changed = input("Food", "spending");
        changed.default_envelope = Some(Envelope::Need);
        update_category(&connection, 1, &changed).unwrap();

        let listed = entries::list_entries(&connection, "2026-10").unwrap();
        assert_eq!(listed[0].category_name, "Food");
    }

    #[test]
    fn changing_the_default_envelope_leaves_past_entries_alone() {
        let connection = open_memory();
        let entry = EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id: 1,
            amount_cents: 1000,
            note: String::new(),
        };
        entries::add_entry(&connection, &entry, chrono::NaiveDate::from_ymd_opt(2026, 10, 20).unwrap()).unwrap();

        let changed = input("Groceries", "spending"); // Want
        update_category(&connection, 1, &changed).unwrap();

        let listed = entries::list_entries(&connection, "2026-10").unwrap();
        assert_eq!(listed[0].envelope, Some(Envelope::Need));
        let categories = list_categories(&connection).unwrap();
        assert_eq!(categories[0].default_envelope, Some(Envelope::Want));
    }

    #[test]
    fn archives_and_brings_back_a_category() {
        let connection = open_memory();
        set_archived(&connection, 8, true).unwrap();
        let coffee = list_categories(&connection).unwrap().into_iter().find(|item| item.id == 8).unwrap();
        assert!(coffee.archived);
        set_archived(&connection, 8, false).unwrap();
        let coffee = list_categories(&connection).unwrap().into_iter().find(|item| item.id == 8).unwrap();
        assert!(!coffee.archived);
        assert!(set_archived(&connection, 99, true).is_err());
    }

    #[test]
    fn reorders_one_kind_and_refuses_a_partial_list() {
        let connection = open_memory();
        let mut spending: Vec<i64> = list_categories(&connection)
            .unwrap()
            .into_iter()
            .filter(|item| item.kind == "spending")
            .map(|item| item.id)
            .collect();
        spending.reverse();
        reorder_categories(&connection, "spending", &spending).unwrap();
        let after: Vec<i64> = list_categories(&connection)
            .unwrap()
            .into_iter()
            .filter(|item| item.kind == "spending")
            .map(|item| item.id)
            .collect();
        assert_eq!(after, spending);

        assert!(reorder_categories(&connection, "spending", &spending[..2]).is_err());
        assert!(reorder_categories(&connection, "income", &spending).is_err());
    }

    #[test]
    fn deletes_only_an_unused_category_and_closes_the_gap() {
        let connection = open_memory();
        let entry = EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id: 1,
            amount_cents: 1000,
            note: String::new(),
        };
        entries::add_entry(&connection, &entry, chrono::NaiveDate::from_ymd_opt(2026, 10, 20).unwrap()).unwrap();

        let error = delete_category(&connection, 1).unwrap_err();
        assert!(error.message.contains("entries"), "{}", error.message);

        // Home sits at position 2; deleting it moves Utilities and the rest up.
        delete_category(&connection, 2).unwrap();
        let categories = list_categories(&connection).unwrap();
        let utilities = categories.iter().find(|item| item.name == "Utilities").unwrap();
        assert_eq!(utilities.position, 2);
        assert!(categories.iter().all(|item| item.id != 2));
    }

    #[test]
    fn counts_the_entries_that_use_each_category() {
        let connection = open_memory();
        let entry = EntryInput {
            date: "2026-10-19".to_string(),
            kind: Kind::Spent,
            envelope: Some(Envelope::Need),
            category_id: 1,
            amount_cents: 1000,
            note: String::new(),
        };
        entries::add_entry(&connection, &entry, chrono::NaiveDate::from_ymd_opt(2026, 10, 20).unwrap()).unwrap();
        let groceries = list_categories(&connection).unwrap().into_iter().find(|item| item.id == 1).unwrap();
        assert_eq!(groceries.entry_count, 1);
    }
}
