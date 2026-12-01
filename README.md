# YUJIN's Desk v5.1 — Rust Student Workspace

Offline-first, interactive student desk powered by **Rust + WebAssembly** — your classes, PUPSIS GPA & Summer/Midyear 2–6 unit guide, unified deadlines, outside-the-app reminders, finances & editable holdings, plain-text notes + journal, lively 6-track Desk Jukebox, and Time-of-Day reactive pixel-art desks across **Windows (`.exe`)**, **Android (`.apk`)**, and **Web**.

---

## What's Inside (v5.1 Rust Edition)

- **100% Pure Rust Core (`crates/yujin-core`, `crates/yujin-wasm`, `crates/yujin-desktop`):**
  - Every GPA/target calculation (including PUP Summer/Midyear 2–6 unit load rules), schedule countdown, free-gap band, 4-week heatmap, natural-language deadline parser, reminder schedule, WCAG theme contrast clamp, and **60fps Time-of-Day reactive Desk Scene renderer** runs in compiled Rust WebAssembly (`wasm32-unknown-unknown`).
  - The Windows desktop executable is compiled natively in pure Rust (`x86_64-pc-windows-gnu`) with built-in background Windows Toast Notifications.
- **Interactive, Data-Reactive Desk Scenes + Time-of-Day Ambience:**
  - Every desk window reacts to **Morning Sunlight**, **Noon Daylight**, **Golden Sunset**, and **Midnight** (automatic real-time clock or manual override) with rising/high/setting sun, sunlight shafts, twinkling stars, and toggleable brass desk lamp.
  - Each of the 7 sections renders its own clickable 60fps pixel-art desk that visually reflects your live items:
    1. **Today (`YUJIN's Study Desk`)** — Live books/papers reflecting due counts, steaming mug, keyboard LEDs, clickable window/lamp/mug/clock, Up Next / In Session pixel-numeral hero, and unified Due list with Stamp-Done + 5s Undo.
    2. **Schedule (`Wall Planner & Clock Shelf`)** — Live sticky blocks reflecting weekly/day classes, 7×4 four-week deadline heatmap, Day & Pixel Week views, free-gap bands, live now-line, `ONLINE`/`VACANT` stamps, **PUPSIS Sync Hub**, and `.ics` export with `VALARM` reminders.
    3. **Grades & Stats (`Honor Shelf & Monitor`)** — PUP 1.00–5.00 & US 4.00 units-weighted GPA, Regular & **Summer / Midyear (2–6u)** term support with PUP load guide badge, real GPA trend plotted on the CRT monitor, `PERSONAL BEST` & `ALL PASSED` stamps, Rust **"What Do I Need?"** target GPA solver, pure academic grade distribution, and **PUPSIS Sync Hub**.
    4. **Tasks (`Corkboard Workbench`)** — Live pinned cards & red urgent pins matching your open tasks, 7-day completion momentum, Academic vs Work/Org split, Applications tracker, and **Academic + Life Tips** (add & delete your own tips!) with Focus Sprint timer.
    5. **Finance (`Ledger & Coin Vault`)** — Monthly cashflow, **Finance & Savings Snapshot** (moved here from Grades for clean separation), editable monthly budget cap, crisp Philippine Peso (`₱`) pixel & UI rendering, **Edit Holding** modal for every investment/vault item, and a live coin jar + bar chart reflecting savings rate and holdings.
    6. **Notes (`Open Notebook & Nook`)** — Clean plain-text tagged notes (no LaTeX clutter), instant search, interactive checkboxes, Markdown export, and a 3-line Daily Journal with stacked books & pages reflecting your library.
    7. **Desk Studio (`Room & Theme Bench`)** — 8 curated Desk Rooms + Custom Theme Studio (Hue, Night→Day, Ground Pattern, Corners, Card Style, Moving Glow, Dice Roll), Time-of-Day lighting overrides, **6-track lively Web Audio Desk Jukebox** (Midnight Lo-Fi, Cozy Jazz Trio, Sunny Bossa, Felt Piano, Rainy Café, Cozy Pixel Town) with volume controls, and `YJD1.` share codes.
- **PUPSIS Sync Integration (`pupsis-extension/` + In-App Hub):**
  - Gather PUPSIS Grades & Class Schedules via Smart Paste (with live Rust preview), 1-click safe Bookmarklet, or the bundled `pupsis-extension/` Chrome/Edge bridge (`#pupsis-grades=` / `#pupsis-sched=` URL hash auto-import). Zero passwords ever touch the app.
- **Outside-the-App Reminders:**
  - **Android (`.apk`)**: Native `NotificationChannel` + `AlarmManager` scheduled class/deadline/custom notifications + ongoing status-bar next-class countdown.
  - **Windows (`.exe`)**: Native background Rust reminder thread delivering Windows Toast Notifications in Action Center.
  - **Web / PWA**: Browser OS Notification API + `.ics` calendar export with built-in alarms.

---

## Direct Downloads (v5.1.0)

| Platform | File | Notes |
| --- | --- | --- |
| **Windows Installer (Recommended)** | `dist/YUJINs-Desk-v5-Setup.exe` | 1-click user install, Start Menu & Desktop shortcut, native Rust Windows Toast reminders |
| **Windows Portable** | `dist/YUJINs-Desk-v5-Portable.exe` | Single pure-Rust `.exe` (no install needed) |
| **Android 8.0+ (Signed APK)** | `dist/YUJINs-Desk-v5.apk` | `versionCode 510` — upgrades cleanly over v5.0 / v4 without losing local data |

---

## Build & Test From Source

```bash
# 1. Run all Rust core, WASM & desktop unit tests
cargo test --workspace

# 2. Build Rust WebAssembly & run full-view verification tests
node scripts/build-standalone.mjs
node scripts/test-core.mjs

# 3. Build Windows (.exe) packages (requires rustup target x86_64-pc-windows-gnu + mingw-w64 + makensis)
bash scripts/build-exe.sh

# 4. Build signed Android APK (requires Android SDK 35 + JDK 11+)
bash scripts/build-apk.sh
```
