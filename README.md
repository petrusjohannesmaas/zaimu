# Zaimu

A personal money diary based on the Kakeibo method, built as a Tauri 2 desktop app for Debian. Each entry goes into one of four envelopes: Need, Want, Saving or Surprise. Savings fill two pots, and one of them funds a wishlist of up to three items.

`DESIGN.md` describes how the app works: the stack, the data model, the savings rules and the test commands.

## App shell

- The sidebar, Home header and Settings frame are a copy of the shared shell in `~/Code/app-shell`, also used by Allies and Taskflow. Change them there and copy them in with its `scripts/sync.sh`, never in `src/lib/components/shell/`.
- The sidebar holds Home, Entries, Wishlist, Savings and Settings. Savings is its own page, not a tab in Settings.
- The Home header has the title, the month switcher, the Add entry button, the streak, the theme toggle and the profile menu. Add entry opens the same form as Ctrl+N.
- `DESIGN.md` has the detail, under "Window and app identity", "Streak" and "Profile".

## Running it

```bash
npm install
npm run desktop:bundle   # builds a release bundle in ~/bundles/zaimu/ on runner
desktop-pull zaimu       # on the laptop, installs it and backs up the data
```

Zaimu then opens from the launcher. Its data lives in `~/.local/share/com.petrusjohannesmaas.zaimu/`. To install on the machine that built it instead, use `npm run desktop:install`.

## Tests

```bash
cargo test --manifest-path src-tauri/Cargo.toml
npm test
npm run test:e2e
```

## Other files

- `UI-REFERENCE.webp`: the layout the overview follows
- `needed-images.txt`: the illustrations the app needs
- `logo-attribution.txt`: the credit for the wallet icon, shown in Settings, Info
- `reports/notes.txt`: what is deferred and out of scope
