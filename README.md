# YUJIN's Desk v5.2 — Rust Student Workspace

Offline-first, interactive student desk powered by **Rust + WebAssembly** — featuring a **Sectograph radial day clock**, PUP GPA & Summer/Midyear (`2u–6u`) guide with auto/manual term arrangement, unified deadlines & application tracker with notes/docs, **Mood & Trying To Be Better** tracker, outside-the-app reminders, finances & editable holdings, clean notes + journal, **zero-crackle 9-track Music Jukebox + 6-Color Noise Lab**, and Time-of-Day reactive pixel-art desks across **Windows (`.exe`)**, **Android (`.apk`)**, and **Web**.

---

## What's Inside (v5.2.0 Rust Edition)

- **100% Pure Rust Core (`crates/yujin-core`, `crates/yujin-wasm`, `crates/yujin-desktop`):**
  - Every GPA/target calculation (including PUP Summer/Midyear `2u–6u` load rules), schedule countdown, free-gap band, 4-week heatmap, natural-language deadline parser, reminder schedule, WCAG theme contrast clamp, and **60fps Time-of-Day reactive Desk Scene renderer** runs in compiled Rust WebAssembly (`wasm32-unknown-unknown`).
  - The Windows desktop executable is compiled natively in pure Rust (`x86_64-pc-windows-gnu`) with built-in background Windows Toast Notifications.
- **Today (`YUJIN's Study Desk`) + Sectograph Radial Day Clock:**
  - Circular **Sectograph** 12-hour (`AM` / `PM`) and `24h` schedule clock with colored clickable class sectors, sweeping live current-time hand, day quick-switcher, and timed reminder markers.
  - Warm daily **Mood Tracker** (6 moods + 1-line check-in + 7-day rhythm) and editable **"Trying To Be Better"** personal goals right on your desk.
- **Grades & Academic Stats (`Honor Shelf & Monitor`):**
  - PUP 1.00–5.00 & US 4.00 units-weighted GPA, Regular & **Summer / Midyear (`2u–6u`)** term guide, collision-free inverted-axis GPA trend chart, Rust **"What Do I Need?"** target GPA solver, plus **Auto-Sort (`'26 → '25`)** and **Self-Arrange** manual term reordering/renaming.
- **Tasks, Applications & Tips (`Corkboard Workbench`):**
  - Priority queue, Academic vs Org/Work split, **Applications** with full Edit modal, visible Notes/Info, Portal URL, quick-chip **+ Add doc**, and per-doc deletion, plus **Academic & Life Tips** with Focus Sprint timer.
- **Money & Vault (`Ledger & Coin Vault`):**
  - Monthly cashflow, **Finance & Savings Snapshot**, editable monthly budget caps, crisp Philippine Peso (`₱`) pixel & UI rendering, **Edit Holding** modal, and live glass coin jar synced to your savings rate.
- **Notes, Journal & Growth (`Open Notebook & Nook`):**
  - Clean plain-text tagged notes (zero LaTeX), clickable checklists, Markdown export, 3-line Daily Journal, and the full **Mood & Better Me** 14-day rhythm + editable personal goal tracker.
- **Zero-Crackle Audio Engine (`Desk Studio · Music & FX`):**
  - Master soft-knee limiter, Web Audio lookahead scheduler, smooth click-free envelopes, **9 musical tracks** (Lo-Fi, Cozy Jazz Trio, Sunny Bossa, Felt Piano, Rainy Café, Pixel Town, Midnight Drive Synthwave, Acoustic Porch Guitar, Starlight Celesta), and a **6-Color Noise Lab** (**White, Pink, Brown, Green, Blue, Violet**) with seamless 6-second crossfaded buffers and clear "When to use" guides.

---

## Direct Downloads (v5.2.0)

| Platform | File | Notes |
| --- | --- | --- |
| **Windows Installer (Recommended)** | `dist/YUJINs-Desk-v5-Setup.exe` | 1-click user install, Start Menu & Desktop shortcut, native Rust Windows Toast reminders |
| **Windows Portable** | `dist/YUJINs-Desk-v5-Portable.exe` | Single pure-Rust `.exe` (no install needed) |
| **Android 8.0+ (Signed APK)** | `dist/YUJINs-Desk-v5.apk` | `versionCode 520` — upgrades cleanly in place without losing local data |

---

## Build & Test From Source

```bash
cargo test --workspace
node scripts/build-standalone.mjs
node scripts/test-core.mjs
bash scripts/build-exe.sh
bash scripts/build-apk.sh
```
