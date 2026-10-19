# Zaimu handover

19 October 2026. Branch `1-tauri-rebuild`, from `main`.

The rebuild is in progress. Two of the fifteen sub-issues are closed and the
third has its code written but its end-to-end tests have not run yet. Stop here
and resume with the notes below.

## Completed

### Scaffold the Tauri app and its test tooling (#2)

Commit `3fbf8d5`.

- Plain Vite + Svelte 5 frontend in `src/`, with Tailwind 4 through
  `@tailwindcss/vite` and Geist bundled.
- Tauri 2 shell in `src-tauri/`, identifier
  `com.petrusjohannesmaas.zaimu`, product name Zaimu, one undecorated window
  labelled `main` at 1366 × 768 with a 1024 × 640 minimum.
- Backend skeleton: `paths.rs`, `clock.rs`, `error.rs`, `commands.rs`, and the
  `wdio` cargo feature behind `tauri.wdio.json`.
- All three test layers run: `cargo test` (10 tests at that commit), `npm test`
  (1 test), and `npm run test:e2e` (3 scenarios in
  `features/app-window.feature`).
- `scripts/install-desktop.sh` and `npm run desktop:install`.
- `app-icon.png` is a made-up placeholder. Replace it with the owner's file and
  run `npm run tauri icon app-icon.png`.

### Database, seeded categories, money format and daily backup (#3)

Commit `ca26813`.

- `src-tauri/src/db.rs` holds migration 1 with the six tables from `DESIGN.md`,
  the 18 seeded categories, the FNV-1a migration hash pin, `zaimu.db.bak`
  before an upgrade, and the refusal of a database from a newer app.
- `backup_daily` writes `backups/zaimu-YYYY-MM-DD.db` with `VACUUM INTO` once a
  day and keeps the 7 newest. It runs before the shared connection opens.
- `reset` empties the tables, reseeds the categories and is exposed only
  through `e2e_reset` in a `wdio` build. `e2e_reset` also removes the e2e
  settings file.
- `src/lib/money.ts` formats and parses rands. `src/lib/dates.ts` formats the
  short and long styles and finds the Monday of a week.
- 24 Rust tests and 7 Vitest tests pass.

The two Done-when boxes for #2's install were checked after a successful
`npm run desktop:install`, and #2 and #3 are closed on GitHub.

## In progress

### App shell, navigation and theming (#4)

Code is written but the work is not verified. There is a draft commit on the
branch with `Refs #4`; check `git log` for the hash.

What is in place:

- `src/components/Sidebar.svelte`: accent-coloured sidebar with the logo and
  Overview, Entries, Wishlist and Settings. The content panel has a 28 px
  rounded corner and overlaps the sidebar by 24 px.
- `src/App.svelte` keeps the open page in `$state`, with placeholder pages in
  `src/pages/`.
- `src/pages/settings/Appearance.svelte` offers System, Light and Dark and the
  nine accents. `src/lib/settings.svelte.ts` applies the choice at once, follows
  `prefers-color-scheme` for System, and saves through `platform.ts`.
- `src/lib/accents.ts` darkens each accent in OKLab for `--accent-card`. A unit
  test checks at least 4.5:1 against white for all nine.
- `features/shell.feature` and `features/appearance.feature` have their
  scenarios and step definitions. They have not run.
- `src/lib/components/ui/` holds the shadcn-svelte Button, Dialog, Input, Label,
  Select, Separator and Textarea.

What remains for #4:

1. Run `npm test`, `cargo test --manifest-path src-tauri/Cargo.toml`, and
   `npm run test:e2e`. Fix what fails.
2. The appearance steps for "the theme selector offers …" and "the accent
   swatches are …" were just added and have never run.
3. Check the focus-ring scenario. The sidebar buttons use a white outline; the
   content controls rely on the global `:focus-visible` rule.
4. Check the window at 1366 × 768 for sideways scrolling and the content panel
   corner against `UI-REFERENCE.webp`.
5. Tick the Done-when boxes, run `graphify update .`, commit, and close #4.

## Next after #4

Take the sub-issues in order: #5 entries, #6 categories, #7 overview, #8
tithing, #9 savings, #10 wishlist, #11 images, #12 wish funding, #13 streak, #14
reflection, #15 profile, #16 CSV export.

Each one follows the same loop: write the Gherkin scenarios for UI work, write
the unit tests and watch them fail, write the smallest code that passes, run the
whole suite, run `graphify update .`, tick the boxes, commit with `Refs #N`, and
close the sub-issue.

## Commands

```bash
cargo test --manifest-path src-tauri/Cargo.toml
npm test
npm run test:e2e          # builds debug with the wdio feature, then runs xvfb
npm run build:e2e         # the build on its own
npm run desktop:install   # release build, installs for the current user
graphify query "<question>"
graphify update .
```

- `npm run test:e2e` needs `GDK_BACKEND=x11` and `xvfb-run`, both already
  present. It takes several minutes because it rebuilds the debug binary with
  the WebDriver plugins.
- A release build takes a long time because of LTO. Run
  `npm run desktop:install` in the background and do not start a second cargo
  command until it finishes.
- `src-tauri/gen/`, the Android and iOS icons and `.env` files are ignored.
  `features/fixtures/` has no files yet.

## Notes for the next session

- The backend clock has `today()` only. Entries store `created_at` as the date
  at midnight (`YYYY-MM-DDT00:00:00`), so ordering inside a day is by id.
- The money parser returns `null` for text that is not a number and rounds to
  the nearest cent.
- The window's inner size is 1366 × 768. The e2e step allows a one-pixel
  rounding difference.
- `settings.json` and `settings.e2e.json` live in the data folder through
  `LazyStore`. An e2e reset deletes both files, so a scenario starts like a
  first launch.
- The carousel and burn illustrations and the real app icon have not arrived.
  Keep placeholders named after the files in `needed-images.txt` until they do.
- Do not edit an existing migration. Add migration 2 and extend the hash pin.
- Issue #1 and each sub-issue now hold the requirements. Read the parent's
  "Out of scope" list before building anything.
