//! Thin `#[tauri::command]` wrappers. The rules live in the modules they call,
//! so `cargo test` covers them without a window.

use crate::categories::{self, Category, CategoryInput};
use crate::clock::Clock;
use crate::db::Database;
use crate::entries::{self, Entry, EntryInput, EntryResult};
use crate::error::AppError;
use crate::export::{self, Scope};
use crate::images::{self, Crop, PreparedImage, WishImage};
use crate::overview::{self, MonthSummary};
use crate::paths::Paths;
use crate::reflections::{self, Reflection};
use crate::savings::{self, BurnInput, BurnResult, Pots, RebalancePreview, RebalanceResult, WishRef};
use crate::streak::{self, StreakSummary};
use crate::tithing::{self, TithingSummary};
use crate::wishes::{self, BoughtWish, BuyInput, BuyResult, Wish, WishInput};
use tauri::State;

/// The entries of one month, newest first.
#[tauri::command]
pub async fn list_entries(month: String, database: State<'_, Database>) -> Result<Vec<Entry>, AppError> {
    database.with(|connection| entries::list_entries(connection, &month))
}

/// Adds one entry, with any wish the saving just completed.
#[tauri::command]
pub async fn add_entry(
    input: EntryInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<EntryResult, AppError> {
    database.with(|connection| entries::add_entry_with_ready(connection, &input, clock.today()))
}

/// Changes one entry.
#[tauri::command]
pub async fn update_entry(
    id: i64,
    input: EntryInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| entries::update_entry(connection, id, &input, clock.today()))
}

/// Removes one entry.
#[tauri::command]
pub async fn delete_entry(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| entries::delete_entry(connection, id))
}

/// The Overview's totals for one month, with the previous month beside it.
#[tauri::command]
pub async fn month_summary(month: String, database: State<'_, Database>) -> Result<MonthSummary, AppError> {
    database.with(|connection| overview::month_summary(connection, &month))
}

/// Tithing against all income, or nothing when the category is archived.
#[tauri::command]
pub async fn tithing_summary(database: State<'_, Database>) -> Result<Option<TithingSummary>, AppError> {
    database.with(|connection| tithing::tithing_summary(connection))
}

/// The streak, its longest run and the counted days of one month.
#[tauri::command]
pub async fn streak_summary(
    month: String,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<StreakSummary, AppError> {
    database.with(|connection| streak::summary(connection, clock.today(), &month))
}

/// Marks a day as nothing spent.
#[tauri::command]
pub async fn mark_quiet_day(
    date: String,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<(), AppError> {
    database.with(|connection| streak::mark_quiet_day(connection, &date, clock.today()))
}

/// Removes a "Nothing spent" mark from a day with no entry.
#[tauri::command]
pub async fn unmark_quiet_day(date: String, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| streak::unmark_quiet_day(connection, &date))
}

/// One month's reflection, or none when it has not been written.
#[tauri::command]
pub async fn get_reflection(month: String, database: State<'_, Database>) -> Result<Option<Reflection>, AppError> {
    database.with(|connection| reflections::get(connection, &month))
}

/// Writes or clears a month's reflection.
#[tauri::command]
pub async fn save_reflection(month: String, text: String, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| reflections::save(connection, &month, &text))
}

/// Exports this month or every entry to a CSV file, returning the row count.
#[tauri::command]
pub async fn export_csv(
    scope: Scope,
    month: String,
    path: String,
    database: State<'_, Database>,
) -> Result<usize, AppError> {
    database.with(|connection| export::export_csv(connection, scope, &month, std::path::Path::new(&path)))
}

/// What the two savings pots hold.
#[tauri::command]
pub async fn savings_summary(database: State<'_, Database>) -> Result<Pots, AppError> {
    database.with(|connection| savings::pots(connection))
}

/// Burns savings for one entry and returns which wishes gained or lost.
#[tauri::command]
pub async fn add_burn(
    input: BurnInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<BurnResult, AppError> {
    database.with(|connection| savings::add_burn(connection, &input, clock.today()))
}

/// What a rebalance would do to the pots and each wish.
#[tauri::command]
pub async fn rebalance_preview(database: State<'_, Database>) -> Result<RebalancePreview, AppError> {
    database.with(|connection| savings::rebalance_preview(connection))
}

/// Splits both pots 40/60 again with one transfer.
#[tauri::command]
pub async fn rebalance(
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<RebalanceResult, AppError> {
    database.with(|connection| savings::rebalance(connection, clock.today()))
}

/// The active wishes in priority order, each with its share of the wish fund.
#[tauri::command]
pub async fn list_wishes(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<Vec<Wish>, AppError> {
    database.with(|connection| wishes::list_wishes(connection, clock.today()))
}

/// Adds an active wish and returns its id.
#[tauri::command]
pub async fn add_wish(
    input: WishInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<i64, AppError> {
    database.with(|connection| wishes::add_wish(connection, &input, clock.today()))
}

/// Changes a wish's title, price, link and note, returning any wish the change
/// made ready.
#[tauri::command]
pub async fn update_wish(id: i64, input: WishInput, database: State<'_, Database>) -> Result<Vec<WishRef>, AppError> {
    database.with(|connection| wishes::update_wish(connection, id, &input))
}

/// Puts the active wishes in the given order, returning any wish the new
/// order made ready.
#[tauri::command]
pub async fn reorder_wishes(ids: Vec<i64>, database: State<'_, Database>) -> Result<Vec<WishRef>, AppError> {
    database.with(|connection| wishes::reorder_wishes(connection, &ids))
}

/// Removes an active wish, leaving its money to the wishes after it, and
/// deletes its image files.
#[tauri::command]
pub async fn delete_wish(
    id: i64,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<Vec<WishRef>, AppError> {
    let ready = database.with(|connection| wishes::delete_wish(connection, id))?;
    images::delete(&paths.images_dir(), id)?;
    Ok(ready)
}

/// The active wishes the fund covers completely.
#[tauri::command]
pub async fn ready_wishes(database: State<'_, Database>, clock: State<'_, Clock>) -> Result<Vec<Wish>, AppError> {
    database.with(|connection| wishes::ready_wishes(connection, clock.today()))
}

/// The wishes that were bought, newest first.
#[tauri::command]
pub async fn list_bought_wishes(database: State<'_, Database>) -> Result<Vec<BoughtWish>, AppError> {
    database.with(|connection| wishes::list_bought_wishes(connection))
}

/// Buys an active wish from the fund, with the rest from this month's money.
#[tauri::command]
pub async fn buy_wish(
    id: i64,
    input: BuyInput,
    database: State<'_, Database>,
    clock: State<'_, Clock>,
) -> Result<BuyResult, AppError> {
    database.with(|connection| wishes::buy_wish(connection, id, &input, clock.today()))
}

/// Returns a bought wish to the list and deletes its entry.
#[tauri::command]
pub async fn put_back(id: i64, database: State<'_, Database>) -> Result<WishRef, AppError> {
    database.with(|connection| wishes::put_back(connection, id))
}

/// Gives a bought wish away, keeping its entry.
#[tauri::command]
pub async fn give_away(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| wishes::give_away(connection, id))
}

/// Scales and encodes a pasted or dropped image for the crop tool.
#[tauri::command]
pub async fn prepare_wish_image(bytes: Vec<u8>) -> Result<PreparedImage, AppError> {
    images::prepare(&bytes)
}

/// Reads an image file and prepares it for the crop tool.
#[tauri::command]
pub async fn prepare_wish_image_file(path: String) -> Result<PreparedImage, AppError> {
    images::prepare_file(std::path::Path::new(&path))
}

/// Reads an image from the clipboard, for a paste whose event carried none.
#[tauri::command]
pub async fn read_clipboard_image(app: tauri::AppHandle) -> Result<PreparedImage, AppError> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    let image = app
        .clipboard()
        .read_image()
        .map_err(|error| AppError::invalid(format!("There is no image on the clipboard: {error}")))?;
    images::prepare_rgba(image.rgba(), image.width(), image.height())
}

/// Stores a prepared image and its crop on a wish.
#[tauri::command]
pub async fn set_wish_image(
    id: i64,
    data: String,
    crop: Crop,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<WishImage, AppError> {
    database.with(|connection| {
        wishes::check_exists(connection, id)?;
        let image = images::store(&paths.images_dir(), id, &data, crop)?;
        wishes::set_image_info(connection, id, &images::file_name(id), crop)?;
        Ok(image)
    })
}

/// Cuts a new thumbnail from the kept original.
#[tauri::command]
pub async fn update_wish_crop(
    id: i64,
    crop: Crop,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<WishImage, AppError> {
    database.with(|connection| {
        wishes::image_info(connection, id)?;
        let image = images::recrop(&paths.images_dir(), id, crop)?;
        wishes::set_image_info(connection, id, &images::file_name(id), crop)?;
        Ok(image)
    })
}

/// The kept original and its thumbnail, for cropping and the full view.
#[tauri::command]
pub async fn read_wish_image(
    id: i64,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<WishImage, AppError> {
    database.with(|connection| {
        let (_, crop) = wishes::image_info(connection, id)?;
        images::read(&paths.images_dir(), id, crop)
    })
}

/// The 512 px thumbnail for a wish card.
#[tauri::command]
pub async fn read_wish_thumb(
    id: i64,
    database: State<'_, Database>,
    paths: State<'_, Paths>,
) -> Result<String, AppError> {
    database.with(|connection| {
        wishes::image_info(connection, id)?;
        images::read_thumb(&paths.images_dir(), id)
    })
}

/// Reads a chosen profile picture, ready for the crop tool.
#[tauri::command]
pub async fn prepare_profile_image_file(path: String) -> Result<PreparedImage, AppError> {
    images::prepare_file(std::path::Path::new(&path))
}

/// Saves the cropped profile picture under its reserved id.
#[tauri::command]
pub async fn set_profile_image(data: String, crop: Crop, paths: State<'_, Paths>) -> Result<WishImage, AppError> {
    images::store(&paths.images_dir(), images::PROFILE_IMAGE_ID, &data, crop)
}

/// The profile picture's 512 px thumbnail.
#[tauri::command]
pub async fn read_profile_thumb(paths: State<'_, Paths>) -> Result<String, AppError> {
    images::read_thumb(&paths.images_dir(), images::PROFILE_IMAGE_ID)
}

/// Every category, spending first.
#[tauri::command]
pub async fn list_categories(database: State<'_, Database>) -> Result<Vec<Category>, AppError> {
    database.with(|connection| categories::list_categories(connection))
}

/// Adds a category and returns its id.
#[tauri::command]
pub async fn add_category(input: CategoryInput, database: State<'_, Database>) -> Result<i64, AppError> {
    database.with(|connection| categories::add_category(connection, &input))
}

/// Changes a category's name, icon and default envelope.
#[tauri::command]
pub async fn update_category(id: i64, input: CategoryInput, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::update_category(connection, id, &input))
}

/// Puts one kind's categories in the given order.
#[tauri::command]
pub async fn reorder_categories(kind: String, ids: Vec<i64>, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::reorder_categories(connection, &kind, &ids))
}

/// Archives or brings back a category.
#[tauri::command]
pub async fn archive_category(id: i64, archived: bool, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::set_archived(connection, id, archived))
}

/// Deletes a category that no entry uses.
#[tauri::command]
pub async fn delete_category(id: i64, database: State<'_, Database>) -> Result<(), AppError> {
    database.with(|connection| categories::delete_category(connection, id))
}

/// Moves today's date, or with no date goes back to the real one. Only a
/// `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_set_today(date: Option<String>, clock: State<'_, Clock>) -> Result<(), AppError> {
    let date = date
        .map(|text| {
            chrono::NaiveDate::parse_from_str(&text, "%Y-%m-%d")
                .map_err(|_| AppError::invalid(format!("{text} is not a date")))
        })
        .transpose()?;
    clock.set_today(date);
    Ok(())
}

/// Empties every table and reseeds the categories, before each end-to-end
/// scenario. Only a `wdio` build has this command.
#[cfg(feature = "wdio")]
#[tauri::command]
pub async fn e2e_reset(
    database: State<'_, Database>,
    paths: State<'_, crate::paths::Paths>,
    clock: State<'_, Clock>,
    app: tauri::AppHandle,
) -> Result<(), AppError> {
    clock.set_today(None);
    database.with(|connection| crate::db::reset(connection))?;
    crate::images::clear(&paths.images_dir())?;
    // The store plugin keeps the settings in memory and writes them back, so
    // deleting the file is not enough. Clear the store itself and save it.
    {
        use tauri_plugin_store::StoreExt;
        let store = app
            .store("settings.e2e.json")
            .map_err(|e| AppError::storage(format!("Could not open the settings store: {e}")))?;
        store.clear();
        store
            .save()
            .map_err(|e| AppError::storage(format!("Could not save the settings store: {e}")))?;
    }
    for path in [
        paths.data_dir.join("settings.e2e.json"),
        paths.data_dir.join("settings.json"),
    ] {
        if path.exists() {
            std::fs::remove_file(&path)
                .map_err(|e| AppError::storage(format!("Could not remove {}: {e}", path.display())))?;
        }
    }
    Ok(())
}
