# Zaimu

A personal money diary based on the Kakeibo method, built as a Tauri 2 desktop app for Debian. Each entry goes into one of four envelopes: Need, Want, Saving or Surprise. Savings fill two pots, and one of them funds a wishlist of up to three items.

`DESIGN.md` describes how the app works: the stack, the data model, the savings rules and the test commands.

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
