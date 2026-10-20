pub mod categories;
pub mod clock;
pub mod commands;
pub mod db;
pub mod entries;
pub mod error;
pub mod export;
pub mod images;
pub mod overview;
pub mod paths;
pub mod reflections;
pub mod savings;
pub mod streak;
pub mod tithing;
pub mod wishes;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let paths = paths::resolve(&app.path().app_data_dir()?);
            let clock = clock::Clock::default();
            // Before the database is shared, so today's copy is made from the
            // file the app is about to use.
            let database = db::Database::open(
                &paths.data_dir.join("zaimu.db"),
                &paths.data_dir.join("backups"),
                clock.today(),
            );
            app.manage(paths);
            app.manage(clock);
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_entries,
            commands::add_entry,
            commands::update_entry,
            commands::delete_entry,
            commands::month_summary,
            commands::tithing_summary,
            commands::streak_summary,
            commands::mark_quiet_day,
            commands::unmark_quiet_day,
            commands::get_reflection,
            commands::save_reflection,
            commands::export_csv,
            commands::savings_summary,
            commands::add_burn,
            commands::rebalance_preview,
            commands::rebalance,
            commands::list_wishes,
            commands::add_wish,
            commands::update_wish,
            commands::reorder_wishes,
            commands::delete_wish,
            commands::ready_wishes,
            commands::list_bought_wishes,
            commands::buy_wish,
            commands::put_back,
            commands::give_away,
            commands::prepare_wish_image,
            commands::prepare_wish_image_file,
            commands::read_clipboard_image,
            commands::set_wish_image,
            commands::update_wish_crop,
            commands::read_wish_image,
            commands::read_wish_thumb,
            commands::prepare_profile_image_file,
            commands::set_profile_image,
            commands::read_profile_thumb,
            commands::list_categories,
            commands::add_category,
            commands::update_category,
            commands::reorder_categories,
            commands::archive_category,
            commands::delete_category,
            #[cfg(feature = "wdio")]
            commands::e2e_set_today,
            #[cfg(feature = "wdio")]
            commands::e2e_reset,
        ]);

    // Only the e2e builds enable the `wdio` feature, so a normal build has no
    // WebDriver server to reach.
    #[cfg(feature = "wdio")]
    let builder = builder
        .plugin(tauri_plugin_wdio::init())
        .plugin(tauri_plugin_wdio_webdriver::init());

    builder
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
