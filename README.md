# Zaimu

A personal money diary based on the Kakeibo method, built as a Tauri 2 desktop app for Debian. Each entry goes into one of four envelopes: Need, Want, Saving or Surprise. Savings fill two pots, and one of them funds a wishlist of up to three items.

`DESIGN.md` describes how the app works: the stack, the data model, the savings rules and the test commands.

## Running it

```bash
npm install
npm run desktop:install   # builds a release binary and installs it for the current user
```

Zaimu then opens from the launcher. Its data lives in `~/.local/share/com.petrusjohannesmaas.zaimu/`.

## Tests

```bash
cargo test --manifest-path src-tauri/Cargo.toml
npm test
npm run test:e2e
```

## Other files

- `FEEDBACK.md`: feedback on the earlier prototype that shaped the rebuild
- `UI-REFERENCE.webp`: the layout the overview follows
- `needed-images.txt`: the illustrations the app needs
- `reports/notes.txt`: what is deferred and out of scope
