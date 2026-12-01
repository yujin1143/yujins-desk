# YUJIN's Desk v5.0 — Rust Student Workspace

Offline-first, cozy student desk powered by **Rust + WebAssembly** — your classes, PUPSIS GPA & trend stats, unified deadlines, outside-the-app reminders, finances, and tagged notes in one fast app across **Windows (`.exe`)**, **Android (`.apk`)**, and **Web**.

---

## What's Inside (v5.0 Rust Edition)

- **100% Pure Rust Core (`crates/yujin-core`, `crates/yujin-wasm`, `crates/yujin-desktop`):**
  - Every GPA/target calculation, schedule countdown, free-gap band, 4-week heatmap, natural-language deadline parser, reminder schedule, WCAG theme contrast clamp, and **60fps pixel-art Desk Scene renderer** runs in compiled Rust WebAssembly (`wasm32-unknown-unknown`).
  - The Windows desktop executable is compiled natively in pure Rust (`x86_64-pc-windows-gnu`) with built-in background Windows Toast Notifications.
- **Interactive Desk Setup Per Section (Zero Mascot Clutter):**
  - Each of the 7 sections renders its own live, clickable 60fps pixel-art desk/place in Rust WASM with a matching 16×16 pixel icon:
    1. **Today (`YUJIN's Study Desk`)** — Glowing brass desk lamp, steaming mug, keyboard LEDs, real-time ticking clock, dynamic day/night window, Up Next / In Session pixel-numeral hero, and unified Due list with Stamp-Done + 5s Undo.
    2. **Schedule (`Wall Planner & Clock Shelf`)** — 7×4 four-week deadline heatmap, Day & Pixel Week views, free-gap bands, live now-line, `ONLINE`/`VACANT` stamps, PUPSIS COR paste, and `.ics` export with `VALARM` reminders.
    3. **Grades & Stats (`Honor Shelf & Monitor`)** — PUP 1.00–5.00 & US 4.00 units-weighted GPA, semester switcher, `PERSONAL BEST` & `ALL PASSED` stamps, inverted-axis GPA trend chart, Rust **"What Do I Need?"** target GPA solver, grade distribution, 7-day task momentum, and finance snapshot.
    4. **Tasks (`Corkboard Workbench`)** — Rust automated priority markers, Academic vs Work/Org split with batching, Applications & document readiness tracker, and the 16 Student Study Tips with Focus Sprint timer.
    5. **Finance (`Ledger & Coin Vault`)** — Monthly cashflow, budget category meters, net worth, investments P/L, and a live glass coin jar that fills visually to your savings rate.
    6. **Notes (`Open Notebook & Nook`)** — Tagged notes with instant search, interactive checkboxes, LaTeX math formatting, Markdown export, and a 3-line Daily Journal.
    7. **Desk Studio (`Room & Theme Bench`)** — 8 curated Desk Rooms + Custom Theme Studio (Hue, Night→Day, Ground Pattern, Corners, Card Style, Moving Glow, Dice Roll) with automatic Rust WCAG contrast clamping and `YJD1.` share codes.
- **Outside-the-App Reminders:**
  - **Android (`.apk`)**: Native `NotificationChannel` + `AlarmManager` scheduled class/deadline/custom notifications + ongoing status-bar next-class countdown.
  - **Windows (`.exe`)**: Native background Rust reminder thread delivering Windows Toast Notifications in Action Center.
  - **Web / PWA**: Browser OS Notification API + `.ics` calendar export with built-in alarms.

---

## Direct Downloads (v5.0.0)

| Platform | File | Notes |
| --- | --- | --- |
| **Windows Installer (Recommended)** | `dist/YUJINs-Desk-v5-Setup.exe` | 1-click user install, Start Menu & Desktop shortcut, native Rust Windows Toast reminders |
| **Windows Portable** | `dist/YUJINs-Desk-v5-Portable.exe` | Single pure-Rust `.exe` (no install needed) |
| **Android 8.0+ (Signed APK)** | `dist/YUJINs-Desk-v5.apk` | `versionCode 500` — upgrades cleanly over v4 without losing local data |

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
