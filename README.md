# YUJIN's Desk v5.6.1 — Rust Student Workspace

Offline-first, human-centric student desk powered by **Rust + WebAssembly** — featuring a dedicated **`You`** Profile, Sync & Configuration hub (Profile, Preferences, **Conflict-Free Multi-Platform Smart Sync** via GitHub Private Gist / Supabase, zero-setup **Calendar `.ics` Import** onto Sectograph, pure-offline **QR Code Pairing**, and **`YJD-DESK1.`** transfer), **Unified Command Palette (`Ctrl+K`)**, **Persistent Focus & Audio Dock Bar**, **Ambient Sync Presence Pill**, **Universal 5.5s Undo Toasts**, **Direct Sectograph Gap Painting & End-Edge Drag Resize**, **Collapsible Today Summary Ribbons**, **First-Time Fresh Start Banner**, **Low-Battery Day Mode**, **5-Minute Sunday Reset**, **Mood & Trying To Be Better** with **Grace Days**, **1-Tap Quick Expenses + 48h Impulse Pause Waitlist**, PUP GPA & Summer (`2u–6u`) guide, and **zero-crackle 9-track Music + 6-Color Noise Lab** across **Windows (`.exe`)**, **Android (`.apk`)**, and **Web**.

---

## What's Inside (v5.6.1 Rust Edition)

- **Dedicated `You` Hub (Profile, Preferences, Sync & Studio):**
  - Personal Profile (Display Name, Course/Year, Tagline, Currency `₱/$/€/¥`, PUP/US Grade Scale, Commute Buffer, Low-Battery, Compact Rows, Reduce Motion) alongside **Conflict-Free Multi-Platform Smart Sync** (GitHub Private Gist & Supabase), zero-setup **Calendar `.ics` Import** + 1-tap `+ GCal ↗` links on Sectograph, **Pure-Offline Scannable SVG QR Codes** for Pairing & Schedule Sharing, **Start Fresh Empty Desk**, Themes, Music & FX, and Reminders.
- **Top-Notch UI & UX Craft:**
  - **Unified Command Palette (`Ctrl+K`):** Natural-language `log 85 jeep`, `focus 25`, `quiz MATH 014 fri`, live search of tasks/classes/notes, lighting, music/noise, and instant navigation.
  - **Mobile Thumb-Zone & Persistent Controls:** 7-tab mobile bottom dock (`Today · Sched · Grades · Tasks · Money · Notes · You`), swipe-down-to-dismiss bottom sheets, horizontal subtab swipes, **Ambient Live Sync Presence Pill**, **Universal 5.5s Undo Toasts** on destructive deletes, **Persistent Focus-Sprint + Audio Floating Dock Bar**, tabular numerals (`tabular-nums`), and **Collapsible Today Cards**.
- **100% Pure Rust Core (`crates/yujin-core`, `crates/yujin-wasm`, `crates/yujin-desktop`):**
  - Every GPA/target calculation (including PUP Summer/Midyear `2u–6u` load rules), schedule countdown, free-gap band, 4-week heatmap, natural-language deadline parser, reminder schedule, WCAG theme contrast clamp, and **60fps Time-of-Day reactive Desk Scene renderer** runs in compiled Rust WebAssembly (`wasm32-unknown-unknown`).
  - The Windows desktop executable is compiled natively in pure Rust (`x86_64-pc-windows-gnu`) with a stable loopback port (`127.0.0.1:47321`) for rock-solid local storage persistence and built-in background Windows Toast Notifications.
- **Today (`YUJIN's Study Desk`) — Horological Sectograph & Human-Centric Hub:**
  - **Chronograph-Grade Sectograph Planner:** Responsive overlap-free header across every phone & desktop width, `12h Live` rolling window (1h past trail + 11h ahead), `AM`, `PM`, and `24h` (with Day/Night horizon rim); **Rounded vs Crisp** pie sectors with concentric overlap lanes, live **elapsed-vs-remaining split**, **60fps drag-to-scrub dial**, **tap empty ring gap to paint a pre-filled block**, **direct end-edge drag resize knob**, in-place **Sector Inspector**, daily **Time Blocks**, and hatched **Commute/Prep buffers**.
  - **Low-Battery Day Mode, 5-Minute Sunday Reset, Quiet Pace Milestones, Mood & Grace Days, Weekly Small Wins, and 1-Tap Clear Sample Data.**
- **Schedule, Grades, Tasks, Finance, Notes & Zero-Crackle Audio:**
  - Blockmate **Share Block (`YJD-SCHED1.` + QR)**, PUP `1.00–5.00` & Summer `2u–6u` GWA + Auto-Sort/Self-Arrange terms, Applications with Edit + Notes + Docs, 1-Tap Quick Expenses + 48h Impulse Waitlist, plain-text Tagged Notes & Journal (zero LaTeX), and 9 Zero-Crackle Music Tracks + 6-Color Noise Lab.

---

## Direct Downloads (v5.6.1)

| Platform | File | Notes |
| --- | --- | --- |
| **Windows Installer (Recommended)** | `dist/YUJINs-Desk-v5-Setup.exe` | 1-click user install, Start Menu & Desktop shortcut, stable loopback storage, native Rust Windows Toast reminders |
| **Windows Portable** | `dist/YUJINs-Desk-v5-Portable.exe` | Single pure-Rust `.exe` (no install needed) |
| **Android 8.0+ (Signed APK)** | `dist/YUJINs-Desk-v5.apk` | `versionCode 561` — upgrades cleanly in place without losing local data |

---

## Build & Test From Source

```bash
cargo test --workspace
node scripts/build-standalone.mjs
node scripts/test-core.mjs
bash scripts/build-exe.sh
bash scripts/build-apk.sh
```
