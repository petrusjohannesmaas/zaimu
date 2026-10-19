//! Categories: the spending and income buckets entries carry. The seeded 15
//! spending and 3 income categories come from migration 1.

use rusqlite::Connection;
use serde::Serialize;

use crate::entries::Envelope;
use crate::error::AppError;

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
}

/// Every category, spending first, each kind in its own order.
pub fn list_categories(connection: &Connection) -> Result<Vec<Category>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT id, name, kind, default_envelope, icon, position, archived, is_tithing
             FROM categories
             ORDER BY CASE kind WHEN 'spending' THEN 0 ELSE 1 END, position, id",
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
            })
        })
        .map_err(AppError::from)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;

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

        let tithing = categories.iter().find(|item| item.is_tithing).unwrap();
        assert_eq!(tithing.name, "Tithing");

        // Spending comes before income.
        assert_eq!(categories[15].name, "Salary");
        assert_eq!(categories[15].default_envelope, None);
    }
}
