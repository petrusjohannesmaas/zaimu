# Zaimu handover

20 October 2026. Branch `1-tauri-rebuild`, from `main`.

The rebuild is in progress. Eight of the fifteen sub-issues are finished and
sit in Review (#2 to #9). #10, the Wishlist, has its backend started and is In
Progress; the page and form are not built. Finished sub-issues stay open in
Review until `/archive`; they are not closed or marked Done. The parent issue
#1 stays In Progress while sub-issues remain, and moves to Review when all
fifteen are finished.

## Finished, in Review

### Scaffold the Tauri app and its test tooling (#2)

Commit `3fbf8d5`.

- Plain Vite + Svelte 5 frontend in `src/`, with Tailwind 4 through
  `@tailwindcss/vite` and Geist bundled.
- Tauri 2 shell in `src-tauri/`, identifier
  `com.petrusjohannesmaas.zaimu`, product name Zaimu, one undecorated window
  labelled `main` at 1366 x 768 with a 1024 x 640 minimum.
- Backend skeleton: `paths.rs`, `clock.rs`, `error.rs`, `commands.rs`, and the
  `wdio` cargo feature behind `tauri.wdio.json`.
- All three test layers run: `cargo test`, `npm test`, and `npm run test:e2e`.
- `scripts/install-desktop.sh` and `npm run desktop:install`.
- `app-icon.png` is a made-up placeholder. Replace it with the owner's file and
  run `npm run tauri icon app-icon.png`.

### Database, seeded categories, money format and daily backup (#3)

Commit `ca26813`.

- `src-tauri/src/db.rs` holds migration 1 with the six tables from
  `DESIGN.md`, the 18 seeded categories, the FNV-1a migration hash pin,
  `zaimu.db.bak` before an upgrade, and the refusal of a database from a newer
  app.
- `backup_daily` writes `backups/zaimu-YYYY-MM-DD.db` with `VACUUM INTO` once a
  day and keeps the 7 newest. It runs before the shared connection opens.
- `reset` empties the tables, reseeds the categories and is exposed only
  through `e2e_reset` in a `wdio` build.
- `src/lib/money.ts` formats and parses rands. `src/lib/dates.ts` formats the
  short and long styles and finds the Monday of a week.

### App shell, navigation and theming (#4)

Commits `387d6b5` and `b31b14d`.

- Sidebar in the accent colour with the logo and Overview, Entries, Wishlist
  and Settings. The content panel has a 28 px corner and overlaps the sidebar
  by 24 px.
- `src/App.svelte` keeps the open page in `$state` and counts every sidebar
  click as a visit, so opening the page already showing reloads it.
- `src/pages/settings/Appearance.svelte` offers System, Light and Dark and the
  nine accents. `src/lib/settings.svelte.ts` applies the choice at once and
  follows `prefers-color-scheme` for System.
- `src/lib/accents.ts` darkens each accent in OKLab for `--accent-card`; a unit
  test checks 4.5:1 against white for all nine.
- The e2e steps use XPath where WebdriverIO's `button=Text` shorthand is not
  accepted by the embedded driver.

### Entries: the entry form and the Entries page (#5)

Commit `952afdc`.

- `src-tauri/src/entries.rs` has `list_entries`, `add_entry`, `update_entry`
  and `delete_entry`, with the amount, date, note, kind and category rules.
- `EntryForm.svelte` opens from Ctrl+N on any page or the Add entry button. It
  switches between Spent and Received, takes the last-used category from the
  settings store, shows the note counter, refuses bad values and deletes after
  a confirmation.
- The Entries page shows one month at a time, grouped by day with each day's
  spend, and filters by envelope or category and by note text. The next-month
  arrow is disabled on the current month.
- The form is mounted only while it is open, so its fields are initialised
  once from the entry. Do not move those initial values back into an effect;
  that was the source of a value being reset after the first keystroke.
- `e2e_reset` removes `settings.e2e.json` from the real app data folder, where
  the store plugin keeps it, as well as from the e2e folder.

### Category settings and the icon picker (#6)

Commit `1172227`.

- `src-tauri/src/categories.rs` lists, adds, updates, reorders, archives and
  deletes categories. Names are unique within a kind, deleting needs no
  entries, and archived categories stay on past entries.
- `src/lib/icons.ts` resolves any Lucide name from
  `/node_modules/@lucide/svelte/dist/icons/*.svelte` and offers a shortlist of
  44 icons.
- `src/pages/settings/Categories.svelte` shows the seeded 15 spending and 3
  income categories, drags to reorder, and opens `CategoryForm` and
  `IconPicker`. The entry form picks up a change on its next open.
- Renaming a category renames it on past entries through the join in
  `list_entries`; past entries keep their stored envelope.

### Overview: header, charts, recent entries and carousel (#7)

Commits `716ee56` and `0616cc3`.

- `src-tauri/src/overview.rs` adds `month_summary(month)`: cumulative spending
  for every day of the month and the month before, all four envelope totals,
  the three largest categories, and the want share, surprise share with its
  top category, and the change from last month. It also returns
  `burned_cents`, the part of the month's spending paid from savings.
- `src/pages/overview/Overview.svelte` has the month arrows, Add entry, and
  placeholder areas for the streak and profile. It shows the area chart and
  the envelope donut through shadcn-svelte's Chart (LayerChart), the five
  newest entries, the tithing block and the carousel.
- `Carousel.svelte` advances every 6 seconds, pauses while the pointer is over
  it, changes with the dots and arrows, and stays still under reduced motion.
  `src/lib/overview.ts` turns the summary into the seven slides and the
  empty-month slide, adding the pots and any burn to the Saved and Spent
  slides.
- Placeholder WebP files for the five carousel slides sit in
  `src/assets/illustrations/` until the owner's files arrive.
- The e2e feature seeds entries through the backend, which bypasses the store
  counter the page watches, so the visit counter is what makes the page
  reload.

### Tithing block (#8)

Commit `a119e87`.

- `src-tauri/src/tithing.rs` sums all income and every entry in the category
  flagged `is_tithing`, over every month. It returns the share in tenths of a
  percent, what is left to reach 10%, and whether the target is reached. An
  archived or missing category returns `null`, which hides the block.
- `src-tauri/src/savings.rs` holds `TITHING_TARGET = 0.10`.
- `TithingBlock.svelte` sits beside the donut, shows the category's current
  name and a Church icon, a bar where the 10% marker is halfway, and
  "R... to reach 10%" or "Target reached".
- Tests: 7 Rust tests, 4 Vitest tests for the block, and 4 BDD scenarios.

### Savings pots, burns and rebalancing (#9)

Commit `13daf9c`.

- `savings.rs` holds `WISH_SHARE` (40 percent), the pot sums from the stored
  columns, the allocation waterfall, burns and rebalances. A saving stores
  `to_wish_fund_cents`; a burn stores `from_general_cents` and
  `from_wish_fund_cents`, taking general savings first. A rebalance writes one
  `transfers` row.
- Editing or deleting a saving that would take a pot below zero is refused.
  A burn cannot be edited; delete it and log it again.
- `Settings, Savings` shows both pots, the burn overlay with a message from
  `content/burn-messages.ts`, and the rebalance preview. The overlay stays
  open after a burn so it can name any wish that lost progress.
- At zero the Burn and Rebalance buttons are disabled, and Burn offers a
  Surprise entry through `EntryForm`'s `presetCategoryId`.
- Burn entries and any entry paid from savings show a flame in the Entries
  list and the Overview's recent list.
- `e2e_add_wish` is a wdio-only command for scenarios that need a wish before
  the wishlist screen exists.
- Tests: 8 Rust savings tests, 4 new entry tests, 5 Vitest settings tests, and
  8 BDD scenarios.

## In progress

### Wishlist (#10)

Commit `6192f05`. The backend is started and tested; it is not wired to
commands or the UI.

Done in that commit:

- `src-tauri/src/wishes.rs` has `list_wishes`, `add_wish`, `update_wish`,
  `reorder_wishes` and `delete_wish`. It enforces at most three active wishes,
  a title, a price above R0, a note of up to 280 characters, and a link that
  starts with `http://` or `https://`. `list_wishes` fills each wish's
  `allocated_cents` from the wish fund in position order and adds
  `days_on_list`.
- `savings::allocations(connection)` is now public and returns
  `(wish_id, cents)` in position order. The savings tests use
  `wishes::add_wish`.
- Ten Rust tests cover the three-wish limit, the link rule, the waterfall
  after a reorder, a price change and a delete, the days on the list, a
  partial reorder, the field checks and missing rows.

Still to do:

- Add the five Tauri commands in `commands.rs` and register them in `lib.rs`.
- Add the `Wish`, `WishInput` and call types to `src/lib/api.ts`, plus
  `listWishes`, `addWish`, `updateWish`, `reorderWishes` and `deleteWish`.
- Add `openUrl` to `src/lib/platform.ts` using
  `@tauri-apps/plugin-opener`. The `opener:allow-open-url` permission is
  already in `src-tauri/capabilities/default.json`.
- Build `src/pages/wishlist/Wishlist.svelte` (replace the stub),
  `WishCard.svelte` and `WishForm.svelte`. Add `features/wishlist.feature` and
  `features/step-definitions/wishlist.steps.ts`.
- Switch the savings step `a wish called ...` from `e2e_add_wish` to the real
  `add_wish`, then remove `e2e_add_wish` from `commands.rs` and `lib.rs`, and
  `insert_for_e2e` from `wishes.rs`. Remove the `e2e_add_wish` sentence from
  the end-to-end overrides in `DESIGN.md`.
- Run all three suites, tick the boxes, commit with `Refs #10`, and move it to
  Review. Leave it open.

Notes for the wishlist work:

- `days_on_list` counts the day a wish is added as day one, so it is
  `(today - created_on) + 1`.
- A wish with no image shows a placeholder until #11 adds image cropping.
- Drag with pointer events like `Categories.svelte`, but do not call
  `setPointerCapture`: synthetic pointer events in the e2e run cannot capture
  a real pointer. The reorder step can dispatch `pointerdown` on
  `[data-testid="wish-drag"]`, then `pointermove` and `pointerup` on
  `window` at the centre of the target card.
- The issue asks for the funding order, the "On the list N days" line, Open
  link, the three-wish limit and the delete confirmation. Avoid pulling #12's
  buying flow or #11's image cropper into this sub-issue.

## Tests at this point

- `cargo test --manifest-path src-tauri/Cargo.toml`: 84 passed, including the
  ten wishlist backend tests.
- `npm test`: 61 passed in 14 files.
- `npm run test:e2e`: all 8 feature files pass, 331 Cucumber steps in total
  (app-window 6, appearance 38, categories 45, entries 80, overview 45,
  savings 68, shell 25, tithing 24). This ran before `6192f05`; the binary
  keeps `e2e_add_wish`, so the savings feature should still pass, but rerun
  it with the wishlist work.

## Next

Finish #10, then take the remaining sub-issues in order: #11 images, #12 wish
funding, #13 streak, #14 reflection, #15 profile, #16 CSV export.

Each one follows the same loop: write the Gherkin scenarios for UI work, write
the unit tests and watch them fail, write the smallest code that passes, run
the whole suite, run `graphify update .`, tick the boxes, commit with
`Refs #N`, and move the sub-issue to Review. Leave it open. The parent moves to
Review only when all fifteen are finished.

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

- `npm run test:e2e` needs `GDK_BACKEND=x11` and `xvfb-run`, both present. It
  takes about a minute once the debug binary is warm.
- The embedded WebDriver server uses port 4655, not the default 4445, so a
  Taskflow test run on the same machine cannot take it. The app relaunch in
  `features/step-definitions/app.ts` uses the same constant.
- A release build takes a long time because of LTO. Run
  `npm run desktop:install` in the background and do not start a second cargo
  command until it finishes.
- `src-tauri/gen/`, the Android and iOS icons and `.env` files are ignored.
  `features/fixtures/` has no files yet.

## Notes for the next session

- WebKitGTK quirks in the e2e driver: a click on a native `<option>` does
  nothing, so `chooseOption` sets the value and dispatches `change`. The
  driver's `moveTo` does not send `mouseenter`, so the Overview hover step
  dispatches it too. Setting a text field with WebDriver updates the DOM
  without Svelte seeing it, so `setField` sets the value and dispatches
  `input` and `change`. The editing scenario changes the envelope for this
  reason; the amount edit is covered by the Rust and Vitest suites.
- `settings.e2e.json` lives in `~/.local/share/com.petrusjohannesmaas.zaimu/`
  because `tauri-plugin-store` resolves relative paths against the app data
  folder, not the e2e folder. If a run starts with old theme or accent values,
  delete that file; `e2e_reset` now does it for you.
- The backend clock has `today()` only. Entries store `created_at` as the date
  at midnight (`YYYY-MM-DDT00:00:00`), so ordering inside a day is by id.
- The money parser returns `null` for text that is not a number and rounds to
  the nearest cent.
- The window's inner size is 1366 x 768. The e2e step allows a one-pixel
  rounding difference.
- The carousel and burn illustrations and the real app icon have not arrived.
  Keep placeholders named after the files in `needed-images.txt` until they do.
  The six Illustration files that exist are solid cream placeholders.
- Do not edit an existing migration. Add migration 2 and extend the hash pin.
- Issue #1 and each sub-issue hold the requirements. Read the parent's
  "Out of scope" list before building anything.
- A finished sub-issue stays open with project status Review. Closing one makes
  the project automation mark it Done, which belongs to `/archive`, so do not
  close it in `/apply`.
- Tests can seed a database directly when a screen does not exist yet. The
  savings feature uses `e2e_add_wish` for that reason; replace it with the
  real command while finishing #10.
