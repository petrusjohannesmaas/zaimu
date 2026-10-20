//! The savings pots and the rules that move money between them.

use chrono::NaiveDate;
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};

use crate::entries::{EntryInput, Envelope, Kind};
use crate::error::AppError;

/// The share of each saving that goes to the wish fund, in percent.
pub const WISH_SHARE: i64 = 40;

/// The share of all income the tithing block aims for.
pub const TITHING_TARGET: f64 = 0.10;

#[derive(Debug, Clone, Copy, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Pots {
    pub general_cents: i64,
    pub wish_fund_cents: i64,
}

impl Pots {
    pub fn total_cents(self) -> i64 {
        self.general_cents + self.wish_fund_cents
    }
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WishRef {
    pub id: i64,
    pub title: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BurnInput {
    pub date: String,
    pub envelope: Option<Envelope>,
    pub category_id: i64,
    pub amount_cents: i64,
    pub note: String,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BurnResult {
    pub entry_id: i64,
    pub from_general_cents: i64,
    pub from_wish_fund_cents: i64,
    pub ready_wishes: Vec<WishRef>,
    pub lost_wishes: Vec<WishRef>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WishShift {
    pub id: i64,
    pub title: String,
    pub before_cents: i64,
    pub after_cents: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RebalancePreview {
    pub before: Pots,
    pub after: Pots,
    pub wishes: Vec<WishShift>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RebalanceResult {
    pub preview: RebalancePreview,
    pub ready_wishes: Vec<WishRef>,
    pub lost_wishes: Vec<WishRef>,
}

#[derive(Debug)]
struct WishAllocation {
    id: i64,
    title: String,
    price_cents: i64,
    cents: i64,
}

/// The part of a saving that goes to the wish fund. It rounds down, so the
/// two pots always add up to the entry.
pub fn wish_share_cents(amount_cents: i64) -> i64 {
    amount_cents * WISH_SHARE / 100
}

/// The two pots, worked out from the stored columns every time.
pub fn pots(connection: &Connection) -> Result<Pots, AppError> {
    let to_wish: i64 = query_sum(
        connection,
        "SELECT COALESCE(SUM(to_wish_fund_cents), 0) FROM entries",
    )?;
    let transfers: i64 = query_sum(
        connection,
        "SELECT COALESCE(SUM(to_wish_fund_cents), 0) FROM transfers",
    )?;
    let from_wish: i64 = query_sum(
        connection,
        "SELECT COALESCE(SUM(from_wish_fund_cents), 0) FROM entries",
    )?;
    let from_general: i64 = query_sum(
        connection,
        "SELECT COALESCE(SUM(from_general_cents), 0) FROM entries",
    )?;
    let saved: i64 = query_sum(
        connection,
        "SELECT COALESCE(SUM(amount_cents), 0) FROM entries WHERE kind = 'spent' AND envelope = 'saving'",
    )?;

    Ok(Pots {
        general_cents: saved - to_wish - transfers - from_general,
        wish_fund_cents: to_wish + transfers - from_wish,
    })
}

/// Each active wish's share of the wish fund, in position order.
pub fn allocations(connection: &Connection) -> Result<Vec<(i64, i64)>, AppError> {
    let fund = pots(connection)?.wish_fund_cents;
    Ok(allocations_for(connection, fund)?
        .into_iter()
        .map(|wish| (wish.id, wish.cents))
        .collect())
}

/// The active wishes that the fund covers completely, in order.
pub fn ready_wishes(connection: &Connection) -> Result<Vec<WishRef>, AppError> {
    let fund = pots(connection)?.wish_fund_cents;
    Ok(allocations_for(connection, fund)?
        .into_iter()
        .filter(|wish| wish.cents == wish.price_cents)
        .map(|wish| WishRef { id: wish.id, title: wish.title })
        .collect())
}

/// The wishes that became fully funded between two pot states.
pub fn newly_ready_between(
    connection: &Connection,
    before: Pots,
    after: Pots,
) -> Result<Vec<WishRef>, AppError> {
    let before_wishes = allocations_for(connection, before.wish_fund_cents)?;
    let after_wishes = allocations_for(connection, after.wish_fund_cents)?;
    Ok(newly_ready(&before_wishes, &after_wishes))
}

/// Money taken from savings must count as spending, so it cannot go back into
/// the Saving envelope.
pub const SAVING_ENVELOPE_REFUSED: &str =
    "Money taken from savings can't go back into the Saving envelope. Pick another envelope.";

/// Burns money for something that could not wait. General savings go first,
/// then the wish fund, and a burn above both pots is refused.
pub fn add_burn(connection: &Connection, input: &BurnInput, today: NaiveDate) -> Result<BurnResult, AppError> {
    if input.envelope == Some(Envelope::Saving) {
        return Err(AppError::invalid(SAVING_ENVELOPE_REFUSED));
    }
    let entry = EntryInput {
        date: input.date.clone(),
        kind: Kind::Spent,
        envelope: input.envelope,
        category_id: input.category_id,
        amount_cents: input.amount_cents,
        note: input.note.clone(),
    };
    let date = crate::entries::validate(connection, &entry, today, None)?;

    let before = pots(connection)?;
    if input.amount_cents > before.total_cents() {
        return Err(AppError::invalid("The burn is more than both savings pots together"));
    }
    let from_general = before.general_cents.max(0).min(input.amount_cents);
    let from_wish = input.amount_cents - from_general;

    let before_wishes = allocations_for(connection, before.wish_fund_cents)?;
    let after_wishes = allocations_for(connection, before.wish_fund_cents - from_wish)?;
    let ready_wishes = newly_ready(&before_wishes, &after_wishes);
    let lost_wishes = lost_progress(&before_wishes, &after_wishes);

    connection
        .execute(
            "INSERT INTO entries (date, kind, envelope, category_id, amount_cents, note,
                                  from_general_cents, from_wish_fund_cents, created_at)
             VALUES (?1, 'spent', ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                date.format("%Y-%m-%d").to_string(),
                input.envelope.map(Envelope::as_str),
                input.category_id,
                input.amount_cents,
                input.note,
                from_general,
                from_wish,
                format!("{}T00:00:00", today),
            ],
        )
        .map_err(AppError::from)?;

    Ok(BurnResult {
        entry_id: connection.last_insert_rowid(),
        from_general_cents: from_general,
        from_wish_fund_cents: from_wish,
        ready_wishes,
        lost_wishes,
    })
}

/// What a rebalance would do, with every active wish's share before and after.
pub fn rebalance_preview(connection: &Connection) -> Result<RebalancePreview, AppError> {
    let before = pots(connection)?;
    let total = before.total_cents().max(0);
    let target_wish = total * WISH_SHARE / 100;
    let after = Pots { general_cents: total - target_wish, wish_fund_cents: target_wish };
    let before_wishes = allocations_for(connection, before.wish_fund_cents)?;
    let after_wishes = allocations_for(connection, after.wish_fund_cents)?;

    let wishes = before_wishes
        .iter()
        .map(|wish| WishShift {
            id: wish.id,
            title: wish.title.clone(),
            before_cents: wish.cents,
            after_cents: after_wishes.iter().find(|other| other.id == wish.id).map(|other| other.cents).unwrap_or(0),
        })
        .collect();

    Ok(RebalancePreview { before, after, wishes })
}

/// Moves the pots back to a 40/60 split with one transfer row.
pub fn rebalance(connection: &Connection, today: NaiveDate) -> Result<RebalanceResult, AppError> {
    let preview = rebalance_preview(connection)?;
    let transfer = preview.after.wish_fund_cents - preview.before.wish_fund_cents;
    if transfer != 0 {
        connection
            .execute(
                "INSERT INTO transfers (date, to_wish_fund_cents, created_at) VALUES (?1, ?2, ?3)",
                params![
                    today.format("%Y-%m-%d").to_string(),
                    transfer,
                    format!("{}T00:00:00", today),
                ],
            )
            .map_err(AppError::from)?;
    }

    let before_wishes = allocations_for(connection, preview.before.wish_fund_cents)?;
    let after_wishes = allocations_for(connection, preview.after.wish_fund_cents)?;
    Ok(RebalanceResult {
        ready_wishes: newly_ready(&before_wishes, &after_wishes),
        lost_wishes: lost_progress(&before_wishes, &after_wishes),
        preview,
    })
}

fn query_sum(connection: &Connection, sql: &str) -> Result<i64, AppError> {
    connection.query_row(sql, [], |row| row.get(0)).map_err(AppError::from)
}

/// Active wishes take from the fund in position order, each up to its price.
fn allocations_for(connection: &Connection, wish_fund_cents: i64) -> Result<Vec<WishAllocation>, AppError> {
    let mut statement = connection
        .prepare("SELECT id, title, price_cents FROM wishes WHERE status = 'active' ORDER BY position, id")
        .map_err(AppError::from)?;
    let rows = statement
        .query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?)))
        .map_err(AppError::from)?;

    let mut remaining = wish_fund_cents.max(0);
    let mut result = Vec::new();
    for row in rows {
        let (id, title, price_cents) = row.map_err(AppError::from)?;
        let cents = remaining.min(price_cents).max(0);
        remaining -= cents;
        result.push(WishAllocation { id, title, price_cents, cents });
    }
    Ok(result)
}

fn newly_ready(before: &[WishAllocation], after: &[WishAllocation]) -> Vec<WishRef> {
    after
        .iter()
        .filter(|wish| wish.cents == wish.price_cents)
        .filter(|wish| {
            before
                .iter()
                .find(|other| other.id == wish.id)
                .map(|other| other.cents < other.price_cents)
                .unwrap_or(true)
        })
        .map(|wish| WishRef { id: wish.id, title: wish.title.clone() })
        .collect()
}

fn lost_progress(before: &[WishAllocation], after: &[WishAllocation]) -> Vec<WishRef> {
    before
        .iter()
        .filter_map(|wish| {
            let now = after.iter().find(|other| other.id == wish.id)?.cents;
            (now < wish.cents).then(|| WishRef { id: wish.id, title: wish.title.clone() })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_memory;
    use crate::entries::{EntryInput, Kind, add_entry};

    fn day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 10, 20).unwrap()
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

    fn burn(amount_cents: i64) -> BurnInput {
        BurnInput {
            date: "2026-10-20".to_string(),
            envelope: Some(Envelope::Surprise),
            category_id: 13,
            amount_cents,
            note: String::new(),
        }
    }

    fn save(connection: &Connection, amount_cents: i64) {
        add_entry(connection, &saving(amount_cents), day()).unwrap();
    }

    fn wish(connection: &Connection, title: &str, price_cents: i64) {
        crate::wishes::add_wish(
            connection,
            &crate::wishes::WishInput {
                title: title.to_string(),
                price_cents,
                url: String::new(),
                note: String::new(),
            },
            day(),
        )
        .unwrap();
    }

    #[test]
    fn a_saving_splits_forty_sixty_rounding_down() {
        let connection = open_memory();
        save(&connection, 100_000);
        assert_eq!(pots(&connection).unwrap(), Pots { general_cents: 60_000, wish_fund_cents: 40_000 });

        save(&connection, 1_005);
        let pots = pots(&connection).unwrap();
        assert_eq!(pots.wish_fund_cents, 40_402);
        assert_eq!(pots.general_cents, 60_603);
        assert_eq!(pots.total_cents(), 101_005);
    }

    #[test]
    fn a_burn_takes_general_savings_first_then_the_wish_fund() {
        let connection = open_memory();
        save(&connection, 100_000);

        let result = add_burn(&connection, &burn(70_000), day()).unwrap();
        assert_eq!(result.from_general_cents, 60_000);
        assert_eq!(result.from_wish_fund_cents, 10_000);
        assert_eq!(pots(&connection).unwrap(), Pots { general_cents: 0, wish_fund_cents: 30_000 });
    }

    #[test]
    fn a_burn_cannot_use_the_saving_envelope() {
        let connection = open_memory();
        save(&connection, 100_000);

        let mut input = burn(10_000);
        input.envelope = Some(Envelope::Saving);
        let error = add_burn(&connection, &input, day()).unwrap_err();
        assert!(error.message.contains("can't go back into the Saving envelope"), "{}", error.message);
        assert_eq!(pots(&connection).unwrap(), Pots { general_cents: 60_000, wish_fund_cents: 40_000 });
    }

    #[test]
    fn a_burn_above_both_pots_is_refused() {
        let connection = open_memory();
        save(&connection, 10_000);

        let error = add_burn(&connection, &burn(10_001), day()).unwrap_err();
        assert!(error.message.contains("both savings pots"), "{}", error.message);
        assert_eq!(pots(&connection).unwrap(), Pots { general_cents: 6_000, wish_fund_cents: 4_000 });
    }

    #[test]
    fn a_burn_that_reaches_the_wish_fund_names_the_lost_wish() {
        let connection = open_memory();
        save(&connection, 100_000);
        wish(&connection, "Bicycle", 80_000);

        let result = add_burn(&connection, &burn(70_000), day()).unwrap();
        assert_eq!(result.from_wish_fund_cents, 10_000);
        assert_eq!(result.lost_wishes, vec![WishRef { id: 1, title: "Bicycle".to_string() }]);
    }

    #[test]
    fn a_burn_from_general_savings_leaves_wish_progress_alone() {
        let connection = open_memory();
        save(&connection, 100_000);
        wish(&connection, "Bicycle", 80_000);

        let result = add_burn(&connection, &burn(50_000), day()).unwrap();
        assert_eq!(result.from_general_cents, 50_000);
        assert_eq!(result.from_wish_fund_cents, 0);
        assert!(result.lost_wishes.is_empty());
    }

    #[test]
    fn rebalance_moves_both_pots_back_to_forty_sixty() {
        let connection = open_memory();
        save(&connection, 100_000);
        wish(&connection, "Bicycle", 20_000);
        add_burn(&connection, &burn(70_000), day()).unwrap();

        let preview = rebalance_preview(&connection).unwrap();
        assert_eq!(preview.before, Pots { general_cents: 0, wish_fund_cents: 30_000 });
        assert_eq!(preview.after, Pots { general_cents: 18_000, wish_fund_cents: 12_000 });
        assert_eq!(preview.wishes[0].before_cents, 20_000);
        assert_eq!(preview.wishes[0].after_cents, 12_000);

        let result = rebalance(&connection, day()).unwrap();
        assert_eq!(result.lost_wishes, vec![WishRef { id: 1, title: "Bicycle".to_string() }]);
        assert_eq!(pots(&connection).unwrap(), Pots { general_cents: 18_000, wish_fund_cents: 12_000 });
    }

    #[test]
    fn a_rebalance_with_nothing_to_move_writes_no_transfer() {
        let connection = open_memory();
        save(&connection, 10_000);

        // A fresh saving is already 40/60, so the transfer is zero.
        let before = pots(&connection).unwrap();
        rebalance(&connection, day()).unwrap();
        assert_eq!(pots(&connection).unwrap(), before);
        let transfers: i64 =
            connection.query_row("SELECT COUNT(*) FROM transfers", [], |row| row.get(0)).unwrap();
        assert_eq!(transfers, 0);
    }

    #[test]
    fn a_burn_cannot_use_an_archived_category() {
        let connection = open_memory();
        save(&connection, 100_000);
        connection.execute("UPDATE categories SET archived = 1 WHERE id = 13", []).unwrap();

        let error = add_burn(&connection, &burn(5_000), day()).unwrap_err();
        assert!(error.message.contains("archived"), "{}", error.message);
    }
}
