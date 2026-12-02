<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Zaimu logo" width="96" height="96">
</p>

<h1 align="center">Zaimu</h1>

<p align="center">A personal money diary for the Linux desktop, based on the Japanese Kakeibo budgeting method.</p>

## What it does

You type each entry by hand and put it in one of four envelopes: Need, Want, Saving or Surprise. Income has no envelope. Your savings fund a wishlist, so each amount you save brings you closer to something you want.

- Home shows the month: spending by envelope, what you saved, your recent entries and a prompt to reflect on the month before.
- Each Saving entry splits 40% into a wish fund and 60% into general savings. You can rebalance the two pots back to 40/60.
- The wishlist holds up to three items. The wish fund fills them in order, and Zaimu tells you when one is fully funded.
- The streak counts the days on which you recorded an entry or marked "Nothing spent".
- Settings, Data exports one month or every entry as CSV.
- `Ctrl + N` adds an entry from anywhere in the app.

Amounts show in rand, as `R1,234.56`.

## Install

Download the latest `.deb` from [Releases](https://github.com/petrusjohannesmaas/zaimu/releases/latest) and install it:

```bash
sudo apt install ./Zaimu_*_amd64.deb
```

## Your data

Everything is in `~/.local/share/com.petrusjohannesmaas.zaimu/`:

```
zaimu.db     the SQLite database
images/      wish pictures and your profile picture
backups/     a copy of the database from each of the last 7 days
```

## Build from source

You need Node.js, Rust and the Tauri build dependencies. On Debian or Ubuntu:

```bash
sudo apt install build-essential curl file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev librsvg2-dev patchelf
```

Then:

```bash
npm install
npm run tauri dev                      # run the app with hot reload
npm run tauri build -- --bundles deb   # build a .deb in src-tauri/target/release/bundle/deb/
```

## Tests

```bash
npm test                                         # frontend unit and component tests (Vitest)
npm run test:e2e                                 # the scenarios in features/, against a debug build
cargo test --manifest-path src-tauri/Cargo.toml  # Rust tests
```

The end-to-end tests open real windows and need `xvfb` when no display is available.

## Built with

- Tauri 2 and Rust, with SQLite
- Svelte 5 and TypeScript
- Tailwind CSS 4 and shadcn-svelte
- Vitest, WebdriverIO and Cucumber

`DESIGN.md` describes the data model and the savings rules.
