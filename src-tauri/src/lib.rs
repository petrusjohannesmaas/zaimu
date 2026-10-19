pub mod clock;
pub mod commands;
pub mod error;
pub mod paths;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let paths = paths::resolve(&app.path().app_data_dir()?);
            app.manage(paths);
            app.manage(clock::Clock::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(feature = "wdio")]
            commands::e2e_set_today,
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
