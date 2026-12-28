# Zaimu design

Zaimu is a personal money diary based on the Kakeibo method. It is a Tauri 2 desktop app with a Svelte 5 frontend for one person on one Debian 13 machine. The main machine runs Hyprland on Wayland at 1366 × 768. There is no login, no sync and no network access.

The owner types each entry by hand. An entry goes into one of four envelopes: Need, Want, Saving and Surprise. Income has no envelope. Savings fill two pots, and one of them funds a wishlist of up to three items.

## Stack

- Tauri 2 with a Rust backend in `src-tauri/`.
- Svelte 5 in runes mode, with Vite and TypeScript, in `src/`. Event handlers use attributes such as `onclick`. No Svelte 4 syntax and no SvelteKit.
- Tailwind 4 through `@tailwindcss/vite`.
- shadcn-svelte for shared controls (`bits-ui`, `tailwind-variants`, `cn`, `tw-animate-css`). The CLI copies each component into `src/lib/components/ui/`, where it belongs to the app. Charts use shadcn-svelte's Chart, which wraps LayerChart.
- Lucide icons through `@lucide/svelte`.
- Geist through `@fontsource-variable/geist`, bundled, with `system-ui` as the fallback.
- `tauri-plugin-store` for settings and the profile, `tauri-plugin-dialog` for the open and save dialogs, and `tauri-plugin-opener` for wish links.
- `rusqlite` with bundled SQLite for the data, and the `image` crate for cropping and resizing pictures.

## Layout

```
src/
  main.ts                  loads settings, then mounts App
  App.svelte               the shared shell, the sidebar's pages and the open page
  app.css                  Tailwind, the colour variables mapped to Tailwind, the font, the focus ring
  themes/                  light.css, dark.css and index.ts
  lib/app-info.ts          the name, description, logo and logo credit that Settings, Info shows
  lib/pages.ts             the page and Settings section ids
  lib/platform.ts          the only file that imports @tauri-apps/*
  lib/api.ts               one typed function per backend command
  lib/settings.svelte.ts   theme, accent, profile and last-used category
  lib/*.svelte.ts          shared stores for categories, entries and wishes
  lib/money.ts             cents to "R1,234.56" and back
  lib/dates.ts             "19 Oct 2026", "19 October 2026", weeks from Monday
  lib/entries.ts           envelopes, month maths, grouping and filtering entries
  lib/overview.ts, streak.ts, crop.ts, give-away.ts, profile.ts   pure helpers behind the pages
  lib/accents.ts           the nine accents
  lib/icons.ts             the icon shortlist and the lazy loader for any Lucide name
  lib/components/ui/       shadcn-svelte components
  lib/components/shell/    the sidebar, Home header and Settings frame, copied from ~/Code/app-shell
  components/              EntryForm, CategoryForm, Icon, IconPicker, ConfirmDialog, ImageCropper, ImagePreview, Overlay, WishCelebration
  pages/overview/          Overview, SpendingChart, EnvelopeDonut, Carousel, TithingBlock, RecentEntries, ReflectionCard, StreakCalendar
  pages/entries/           Entries
  pages/wishlist/          Wishlist, WishCard, WishForm, BuyWishForm
  pages/savings/           Savings, BurnForm, RebalanceDialog
  pages/settings/          SettingsPage, Profile, Appearance, Categories, Data
  assets/illustrations/    the carousel and overlay images from needed-images.txt
  content/burn-messages.ts the consoling messages, in one editable list
src-tauri/src/
  lib.rs                   builder, plugins, managed state, command registration, wdio plugins behind the feature
  commands.rs              thin #[tauri::command] wrappers
  db.rs                    opens zaimu.db, runs the migrations, the daily backup
  paths.rs                 the data folder, with the e2e override
  clock.rs                 today's date, which an e2e build can set
  overview.rs, tithing.rs  one month's totals and the tithing block
  entries.rs, categories.rs, savings.rs, wishes.rs, streak.rs, reflections.rs, images.rs, export.rs
  error.rs                 AppError { kind, message }
features/                  Gherkin scenarios, step definitions and fixtures
scripts/install-desktop.sh npm run desktop:install
```

## Window and app identity

- Identifier `com.petrusjohannesmaas.zaimu`, product name Zaimu, Cargo package and binary `zaimu`. Never change the identifier, because the data folder follows it.
- One window labelled `main` with no title bar, as in Taskflow. It starts at 1366 × 768 and every screen fits 1366 × 768 without scrolling sideways. The window's minimum is 1024 × 640, so a status bar on a 768-pixel-high screen cannot push it off screen.
- The content panel fills the window on the top, right and bottom edges. Only its two left corners are rounded, where it curves over the sidebar.
- The sidebar is the shared one from `~/Code/app-shell`. It is always collapsed, with the logo at the top, then Home, Entries, Wishlist and Savings centred, then Settings and a disabled Log out at the bottom. Each icon shows its label in a tooltip, and Log out's tooltip says it is not available yet.
- Dropdowns are `Select` from the shared shell, a native `<select>` styled like the Input. Never write a bare `<select>`, because WebKitGTK cuts off the text of one with its native look, and `shell.test.ts` fails if one appears.
- Home is the Overview. Its header has the title "Home", the month switcher, an "Add entry" button, then the streak, the light/dark toggle and the profile menu. The button opens the same entry form as Ctrl+N.
- Settings has the tabs Appearance, Categories, Info, Profile and Data. Info shows the logo, the description, the About text and the logo credit from `logo-attribution.txt`.
- The logo is a teal (`#2a9d8f`) rounded square with a white wallet, made by `~/Code/app-shell/scripts/make-logo.sh`. `public/app-logo.png` is the sidebar logo, and `app-icon.png` at the project root is the source for `npm run tauri icon`.

## Theming

- `src/themes/light.css` and `dark.css` set shadcn-svelte's colour variables on `:root[data-theme="<id>"]`. Dark's background is `#1e1e1e`. Light is shadcn's neutral light theme.
- The theme setting is `system`, `light` or `dark`, default `system`. For `system`, the app follows `prefers-color-scheme` and switches when the system does. `data-theme` on `<html>` always holds the theme in use, `light` or `dark`.
- The sidebar sits on `--secondary`.
- The Home header's theme toggle (`theme-toggle`) shows a sun in dark mode and a moon in light mode. It sets an explicit `light` or `dark` preference, so pressing it leaves `system` and the change survives a restart.
- The accent is one of nine libadwaita colours (blue, teal, green, yellow, orange, red, pink, purple, slate), default blue. The settings code sets `--accent-bg` on `<html>`. Primary buttons and focus rings use it, and the open page's sidebar icon gets a light tint of it.
- The carousel card uses `--accent-card`, the accent darkened in OKLab, so white body text reaches 4.5:1 on all nine accents. A unit test checks this.
- Envelope colours are fixed per envelope and appear only inside the content panel.

## Platform boundary

- `src/lib/platform.ts` wraps every Tauri call: `invoke`, the store, the dialogs, the opener and drag and drop events. Components never import `@tauri-apps/*`. The clipboard is read in Rust, through the `read_clipboard_image` command.
- Settings live in `settings.json` in the data folder through `LazyStore`: `theme`, `accent`, `profile` (`name`, `subtitle`, `photo`) and `lastCategoryId`. E2e builds use `settings.e2e.json`.
- A failed settings save shows where it happened. On Appearance and Profile it shows on the page. If the entry or burn form stores its entry but cannot remember the last-used category, the form stays open with its fields disabled, says the entry was saved, and closes on Close. The page that opened the form hears about the entry once, however the form closes. A failed load at start-up falls back to the defaults and shows a message above the content.

## Backend

The Rust side is the authority for every rule. A screen may repeat a check for quicker feedback, but Rust checks it again and its answer wins. Each command in `commands.rs` calls a plain function that `cargo test` can call without a window. A command returns `AppError { kind, message }`, where `message` is ready to show and `kind` is `invalid`, `not_found` or `storage`.

`lib.rs` builds the managed state at startup: the paths, the clock, and one SQLite connection behind a mutex. Before the connection opens, `db.rs` makes the daily backup.

## Data

One database, `~/.local/share/com.petrusjohannesmaas.zaimu/zaimu.db`. Images live in `images/` beside it and backups in `backups/`.

- `PRAGMA user_version` counts the migrations applied. Each migration is a string in one numbered list in `db.rs`. Before pending migrations run on an existing file, the app copies it to `zaimu.db.bak`. The migrations run in one transaction. A file whose version is newer than the app is refused. Every connection sets `PRAGMA foreign_keys = ON`.
- A test pins a hash of each migration, so editing an existing migration fails the build and a new one has to be added instead.
- On the first start each day, `VACUUM INTO` writes `backups/zaimu-YYYY-MM-DD.db`, and the app keeps the 7 newest.

Tables:

| Table | Holds |
|---|---|
| `categories` | `id`, `name`, `kind` (`spending` or `income`), `default_envelope` (null for income), `icon` (a Lucide name), `position`, `archived`, `is_tithing` |
| `entries` | `id`, `date` (`YYYY-MM-DD`), `kind` (`spent` or `received`), `envelope` (null for received), `category_id`, `amount_cents`, `note`, `wish_id`, `to_wish_fund_cents`, `from_general_cents`, `from_wish_fund_cents`, `created_at` |
| `transfers` | rebalances: `id`, `date`, `to_wish_fund_cents` (negative moves money back to general savings) |
| `wishes` | `id`, `title`, `price_cents`, `url`, `note`, `position`, `status` (`active`, `bought` or `given_away`), `created_on`, `image`, `crop_x`, `crop_y`, `crop_size`, `bought_entry_id` |
| `quiet_days` | `date`, for days marked "Nothing spent" |
| `reflections` | `month` (`YYYY-MM`), `text` |

Seeded categories are listed in issue #1. Tithing carries `is_tithing = 1`, so a rename keeps the tithing block working.

## Money and savings

All amounts are integer cents. The frontend shows them as `R1,234.56`.

The two pots are sums over stored columns, never a stored balance:

- A Saving entry stores `to_wish_fund_cents = floor(amount × 40 / 100)`. The rest goes to general savings.
- A burn is a spent entry with no `wish_id` and with `from_general_cents` and `from_wish_fund_cents` filled. It takes from general savings first, then from the wish fund. A burn cannot use the Saving envelope, because the money it takes from savings has to count as spending.
- A wish purchase fills `from_wish_fund_cents` with up to the wish's allocation. It is not a burn: the Saved slide's "Burned R…" counts burns only, while the Spent slide's "Incl. R… from savings" counts both. A wish purchase cannot use the Saving envelope either.
- A rebalance adds a `transfers` row that moves the pots to 40/60 of their total.
- Wish fund = Σ `to_wish_fund_cents` + Σ transfers − Σ `from_wish_fund_cents`. General savings = Σ Saving amounts − Σ `to_wish_fund_cents` − Σ transfers − Σ `from_general_cents`.

Any change that would leave either pot below zero is refused. The 40% (`WISH_SHARE`) and the 10% tithing target (`TITHING_TARGET`) are constants in `savings.rs`.

Wish allocation is worked out on demand. Active wishes in `position` order take from the wish fund in turn, each up to its price. A wish is ready to buy when its allocation equals its price. Every command that changes the pots, the wishes or their order works out the ready set before and after, in the same transaction, and returns the ids of wishes that became ready, so the frontend can show "Go buy it". A burn that reaches the wish fund takes from the lowest-priority wish's allocation first, and the command names the wishes that lose progress.

## Wishlist and buying

- At most three wishes are active. The fund fills wish 1, then 2, then 3. A wish is ready when its allocation equals its price.
- Saving, reordering, a price change and a delete return the wishes they made newly ready. The wishes store compares the ready set on every entry or wish change and the app shows one "Go buy it" overlay per newly ready wish. The Wishlist icon carries a dot while any active wish is ready.
- `buy_wish(id, amount, date, envelope, category, note)` writes one spent entry with `wish_id` and `from_wish_fund_cents = min(amount, the wish's allocation)` in one transaction, then marks the wish bought. The rest of the amount comes from this month's money. Buying before a wish is fully funded is allowed.
- `put_back` deletes the bought entry, so its fund returns, and makes the wish active again at the end of the list. It is refused while three wishes are active.
- `give_away` marks the wish given away and leaves its entry, so the entry keeps its star and the wish's title.
- An entry with a `wish_id` shows a star in the Entries list and the Overview's recent list, wherever it came from. A burn shows a flame. A wish purchase shows the star only.
- A bought wish's entry cannot be edited or deleted from Entries. The refusal points to Put back on the Wishlist, which keeps the wish and its entry together. The entry of a wish that was given away cannot be changed at all, because it records a past spend from the wish fund, and the refusal says so.
- The carousel's last slide is the Top wish when a wish exists: wish 1's thumbnail across the left 60%, its title, price, progress bar and days on the list.

## Streak

A day counts if it has an entry or a `quiet_days` row. The streak is the run of counted days ending yesterday, plus today if today counts, so today never breaks it before midnight. The longest streak is worked out from the same days.

The Overview header shows the current run beside a flame. Clicking it opens a Monday-first month grid: entry days and quiet days are filled, quiet days carry a mark that tells them apart, future days are disabled, and a click on today or a past day without an entry toggles its "Nothing spent" mark. The calendar reads `streak_summary(month)` and a toggle reloads the month.

## Reflection

One `reflections` row per month: `month` as `YYYY-MM` and its text. `save_reflection` trims the text and deletes the row when nothing is left, so the prompt can return. In the first 7 days of a month the Overview asks about the month before, and the card hides once that month has text. A past month's Overview shows its reflection and opens it for editing, with the Kakeibo prompts in the form's placeholder.

## Profile

The settings store's `profile` key holds `name`, `subtitle` and `photo`. The Home header shows a profile menu: the picture when there is a photo, otherwise the initials of the first and last name, or a person icon without a name. Its card shows the name and subtitle and a button, "Edit profile" or "Add your name", that opens Settings, Profile.

The profile picture goes through `images.rs` under the reserved image id zero, so its files are `images/0.jpg` and `images/0-thumb.jpg` and never clash with a wish id. The Profile page uses the same crop tool as a wish image and stores only the cropped thumbnail for the header.

## CSV export

`export_csv(scope, month, path)` writes one month's entries or every entry with the same columns: Date, Type, Envelope, Category, Amount, Note, Paid from savings and Wish. Amounts are plain decimals such as `1234.56`. Notes follow RFC 4180 quoting, so a comma, quote or line break is wrapped and its quotes are doubled. Paid from savings says `yes` when either savings column is set, and Wish carries the wish's title. An empty month still writes the header. Settings, Data asks for the path through `platform.ts`'s save dialog, with `zaimu-YYYY-MM.csv` or `zaimu-all.csv` as the default name.

## Images

Wish images and the profile photo come in by pasting, dropping a file, or the open dialog. The frontend sends the bytes, or the dropped file's path, to Rust. `images.rs` decodes PNG, JPEG or WebP and saves `images/<id>.jpg`, scaled so the long side is at most 1,600 px. The crop square is stored as fractions: `crop_x` and `crop_y` of the width and height, and `crop_size` of the shorter side, each between 0 and 1. `images/<id>-thumb.jpg` is cut from that square at 512 px. Re-cropping cuts a new thumbnail from the kept original. Rust refuses a crop smaller than 10% of the shorter side, the same limit `MIN_CROP_SHARE` gives the cropper. The frontend reads image bytes through a command and shows them as `data:` URLs, so the app needs no asset protocol.

The paste handler uses an image file from `clipboardData` when the event carries one. WebKitGTK does not always put the image there, so otherwise it calls the Rust command `read_clipboard_image`, which reads the clipboard through `tauri-plugin-clipboard-manager`'s `read_image`. Drops use Tauri's drag-and-drop window event, which gives file paths. Deleting a wish deletes its two files. An e2e build's `platform.ts` returns the path a scenario puts on `window.__zaimuImagePath` instead of opening the dialog.

The crop tool works in display pixels and stores the fractions. It drags and zooms only inside the image; Rust checks the crop again and refuses one outside the original.

## End-to-end overrides

A build with the `wdio` cargo feature reads `ZAIMU_E2E_DIR`. When it is set, the database, images and backups live in that folder. The store plugin resolves `settings.e2e.json` against the real app data folder, so the e2e settings file sits there, apart from the user's `settings.json`. The same build adds `e2e_set_today(date)`, which sets the date the clock returns, and `e2e_reset`, which empties every table, reseeds the categories, resets the clock, empties `images/` and clears the settings through the store plugin. Deleting only the file is not enough, because the plugin keeps the values in memory. A normal build ignores both.

An e2e build's `today()` in `dates.ts` reads `window.__zaimuToday` when a scenario sets it, so the screens and the backend clock can share a day. A normal build always uses the real date. An e2e build's `saveCsvFile` returns `window.__zaimuSavePath` instead of opening the save dialog, and `pickImageFile` returns `window.__zaimuImagePath` instead of the open dialog.

## Tests

| Layer | Command | Covers |
|---|---|---|
| Rust unit | `cargo test --manifest-path src-tauri/Cargo.toml` | Migrations, seeding, backups, the month summary, tithing, pots, allocation, burns, rebalances, the streak, images and CSV, against temporary folders and in-memory databases |
| Frontend unit and component | `npm test` | Vitest in jsdom with `@testing-library/svelte`. `mockIPC` fakes the backend |
| End-to-end | `npm run test:e2e` | Gherkin scenarios in `features/` run by WebdriverIO and Cucumber against a debug build |

- `npm run test:e2e` builds with `VITE_E2E=1 tauri build --debug --no-bundle --features wdio --config src-tauri/tauri.wdio.json`, then runs `GDK_BACKEND=x11 xvfb-run -a wdio run wdio.conf.ts`.
- `tauri-plugin-wdio` and `tauri-plugin-wdio-webdriver` are optional dependencies behind the `wdio` feature. The `wdio` capability is applied only through `tauri.wdio.json`, so a release binary carries none of it.
- Every `@wdio/*` package stays on 9.x, because `@wdio/tauri-service` 1.x needs WebdriverIO 9.
- `wdio.conf.ts` creates a temporary `ZAIMU_E2E_DIR` before the run and removes it afterwards. Each scenario starts with `e2e_reset`.
- The owner tries changes in the installed release build: `npm run desktop:bundle` stages it in `~/bundles/zaimu/` on runner, then `desktop-pull zaimu` installs it on the laptop.

## Decisions

- 19 October 2026. Tauri desktop app for one user on one machine, with no login and no sync. It replaces the Node web prototype.
- 19 October 2026. Money is stored as integer cents, in rands only.
- 19 October 2026. The pots are sums over stored entry columns, so the history explains every rand and no balance can drift.
- 19 October 2026. A burn's split between the pots is stored on the entry when it is saved, because working it out again later would depend on the order of entries.
- 19 October 2026. Images are processed in Rust with the `image` crate, so cropping is tested with `cargo test` and does not depend on WebKitGTK's canvas encoders.
- 20 October 2026. The crop is stored as fractions of the image, so a kept original and its crop stay together whatever size the original is.
- 20 October 2026. A paste uses the event's image when it has one and otherwise reads the clipboard through `tauri-plugin-clipboard-manager`, because WebKitGTK does not reliably carry image data on the paste event.
- 20 October 2026. The kept original is a JPEG at most 1,600 px on its long side, and each thumbnail is a 512 px JPEG square.
- 20 October 2026. Buying a wish writes the entry and marks the wish bought in one transaction, so an entry never exists without its bought wish.
- 20 October 2026. Putting a wish back deletes its entry and restores the fund; giving it away keeps the entry, so the record of the purchase stays.
- 20 October 2026. The ready set is compared on every entry and wish change rather than only on the command that changed it, so a saving, a burn, a rebalance, a reorder, a price change and a delete all reach the same "Go buy it" overlay.
- 19 October 2026. The window's minimum size is 1024 × 640 while every screen is designed for 1366 × 768. A minimum of 1366 × 768 cannot fit on a 768-pixel-high screen with a status bar.
- 20 October 2026, #1. A wish purchase takes money from the wish fund but is not a burn. Only entries with no `wish_id` count as burns, show the flame or appear in the Saved slide's "Burned R…".
- 20 October 2026, #1. Money taken from savings cannot go to the Saving envelope, so a burn or a wish purchase always lowers the pots.
- 18 November 2026, #20. The sidebar, Home header and Settings frame are a copy of `~/Code/app-shell`, shared with Allies and Taskflow. They are changed there and copied in with its `scripts/sync.sh`, never edited in `src/lib/components/shell/`.
