# YUJIN's Desk v5.4 — Rust Student Workspace

Offline-first, human-centric student desk powered by **Rust + WebAssembly** — featuring a **Horological Sectograph Day Planner** (Rolling `12h Live`, `AM`, `PM`, `24h` dial with rounded sectors, elapsed-vs-remaining live split, dual analog hands + second sweep, direct dial time-scrubbing, daily time blocks, and Commute/Prep buffer wedges), **Low-Battery Day Mode**, **5-Minute Sunday Reset**, Exam Quiet Pace countdowns, **Mood & Trying To Be Better** with compassionate **Grace Days**, Weekly **Small Wins**, **1-Tap Quick Expenses (with Undo) + 48-Hour Impulse Pause Waitlist**, offline privacy-safe **Blockmate Schedule Share Codes**, PUP GPA & Summer/Midyear (`2u–6u`) guide, **zero-crackle 9-track Music Jukebox + 6-Color Noise Lab**, and Time-of-Day reactive pixel-art desks across **Windows (`.exe`)**, **Android (`.apk`)**, and **Web**.

---

## What's Inside (v5.4.0 Rust Edition)

- **100% Pure Rust Core (`crates/yujin-core`, `crates/yujin-wasm`, `crates/yujin-desktop`):**
  - Every GPA/target calculation (including PUP Summer/Midyear `2u–6u` load rules), schedule countdown, free-gap band, 4-week heatmap, natural-language deadline parser, reminder schedule, WCAG theme contrast clamp, and **60fps Time-of-Day reactive Desk Scene renderer** runs in compiled Rust WebAssembly (`wasm32-unknown-unknown`).
  - The Windows desktop executable is compiled natively in pure Rust (`x86_64-pc-windows-gnu`) with built-in background Windows Toast Notifications.
- **Today (`YUJIN's Study Desk`) — Horological Sectograph & Human-Centric Hub:**
  - **Chronograph-Grade Sectograph Planner:** `12h Live` rolling window (1h past trail + 11h ahead), `AM`, `PM`, and `24h` (with Day/Night horizon rim); **Rounded vs Crisp** pie sectors with concentric overlap lanes, live **elapsed-vs-remaining split**, upright radial labels + duration badges, **dual analog hands + live ticking second sweep**, **drag-to-scrub time preview** (`-1h / -15m / Live / +15m / +1h`), in-place **Sector Inspector**, daily **Time Blocks** with live **`-15m / +15m`** sizing, and hatched **Commute/Prep buffers**.
  - **Low-Battery Day Mode & 5-Minute Sunday Reset:** 1-tap essentials filter (plus gentle nudge when Tired/Stressed) and a 4-step weekly reset ritual.
  - **Exam & Milestone Quiet Pace + Weekly Small Wins:** Calm non-anxious daily study pacing plus a 4-tile Small Wins snapshot.
  - **Mood Tracker & Compassionate Grace Days:** Log daily mood + 1-line check-in and use blue **Grace** rest days on "Trying To Be Better" goals without breaking your streak.
- **Schedule & Blockmate Sharing (`Class Schedule`):**
  - Day timeline, Pixel Week grid, `.ics` export, and offline privacy-safe **Share Block (`YJD-SCHED1.`)** templates containing ONLY class schedules (zero grades, money, or notes).
- **Grades & Academic Stats (`Honor Shelf & Monitor`):**
  - PUP 1.00–5.00 & US 4.00 units-weighted GPA, Regular & **Summer / Midyear (`2u–6u`)** term guide, collision-free inverted-axis GPA trend chart, Rust **"What Do I Need?"** target GPA solver, plus **Auto-Sort (`'26 → '25`)** and **Self-Arrange** manual term reordering/renaming.
- **Tasks, Applications & Tips (`Corkboard Workbench`):**
  - Priority queue, Academic vs Org/Work split, **Applications** with full Edit modal, visible Notes/Info, Portal URL, quick-chip **+ Add doc**, and per-doc deletion, plus **Academic & Life Tips** with Focus Sprint timer.
- **Money & Vault (`Ledger & Coin Vault`):**
  - **1-Tap Quick Expenses** (customizable buttons with instant 5-second Undo), **48-Hour Impulse Pause Waitlist** (tracks cooling-off hours & total money saved when skipped), monthly cashflow, **Finance & Savings Snapshot**, editable monthly budget caps, crisp Philippine Peso (`₱`) rendering, **Edit Holding** modal, and live glass coin jar synced to your savings rate.
- **Notes, Journal & Growth (`Open Notebook & Nook`):**
  - Clean plain-text tagged notes (zero LaTeX), clickable checklists, Markdown export, 3-line Daily Journal, and the full **Mood & Better Me** 14-day rhythm + 3-state (`Open → Done → Grace`) habit tracker.
- **Zero-Crackle Audio Engine (`Desk Studio · Music & FX`):**
  - Master soft-knee limiter, Web Audio lookahead scheduler, smooth click-free envelopes, **9 musical tracks**, and a **6-Color Noise Lab** (**White, Pink, Brown, Green, Blue, Violet**) with seamless 6-second crossfaded buffers and clear "When to use" guides.

---

## Direct Downloads (v5.4.0)

| Platform | File | Notes |
| --- | --- | --- |
| **Windows Installer (Recommended)** | `dist/YUJINs-Desk-v5-Setup.exe` | 1-click user install, Start Menu & Desktop shortcut, native Rust Windows Toast reminders |
| **Windows Portable** | `dist/YUJINs-Desk-v5-Portable.exe` | Single pure-Rust `.exe` (no install needed) |
| **Android 8.0+ (Signed APK)** | `dist/YUJINs-Desk-v5.apk` | `versionCode 540` — upgrades cleanly in place without losing local data |

---

## Build & Test From Source

```bash
cargo test --workspace
node scripts/build-standalone.mjs
node scripts/test-core.mjs
bash scripts/build-exe.sh
bash scripts/build-apk.sh
```
