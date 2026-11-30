# YUJIN's Desk (v4) — Cozy 5-Cat Student Life Manager

A cozy, grounded, student-built all-in-one life manager — featuring a **5-cat roaming pixel AI squad** (a different specialist cat for every management section), a **Personal Trainer with per-set weight logging & auto-PR detection**, **PUPSIS GWA & Class Schedule capture**, **Google Calendar sync**, **Cross-Section & GPA Statistics**, and **Cafe Jazz / Fireplace / Lo-Fi procedural study ambience**.

Built cleanly with Vanilla HTML, CSS, and ES Modules JS (zero build step needed, zero external CDNs), plus **Phone PWA support**, optional **Supabase Cloud Sync**, and an unpacked **Chrome/Edge PUPSIS Extension**.

---

## Fast Install — Windows `.exe` & Android `.apk`

Direct 1-click downloads (also listed on the **[v4.2.0 Release Page](https://github.com/yujin1143/yujins-desk/releases/tag/v4.2.0)**):

- **Windows 10 / 11 Installer (`2.2 MB`)** — **[Download `YUJINs-Desk-v4-Setup.exe`](https://github.com/yujin1143/yujins-desk/raw/v4.2.0/dist/YUJINs-Desk-v4-Setup.exe)** — 1-click install, no admin password required. Adds Desktop & Start Menu shortcuts + Uninstaller, keyboard shortcuts (`Alt+1..6`, `Ctrl+K`, `Ctrl+S`, `Esc`), and keeps all your grades/notes/workouts saved safely in `%LOCALAPPDATA%\YUJINsDesk\`.
- **Windows Portable (`6.5 MB`)** — **[Download `YUJINs-Desk-v4-Portable.exe`](https://github.com/yujin1143/yujins-desk/raw/v4.2.0/dist/YUJINs-Desk-v4-Portable.exe)** — single `.exe` file, zero installation needed. Just double-click and run (great for USB drives or school PCs!).
- **Android App (`150 KB`)** — **[Download `YUJINs-Desk-v4.apk`](https://github.com/yujin1143/yujins-desk/raw/v4.2.0/dist/YUJINs-Desk-v4.apk)** — tiny native offline Android app (Android 7.0–15) with persistent mobile bottom dock, touch-friendly forms & bottom-sheet modals, auto-sync on app resume, native `.ics` / `.json` / `.pdf` / `.docx` file import & export, and full Cafe Jazz / Lo-Fi Web Audio.
  - *Install tip:* Tap the downloaded `.apk` on your Android phone → if prompted, allow *"Install unknown apps"* for your browser/Files app → tap **Install**. Upgrades cleanly over v4.0.0 / v4.1.0 without losing local data!

*(Note: Because these are student-built indie binaries without a paid Apple/Microsoft code-signing certificate, Windows SmartScreen or Play Protect may show a one-time "Unknown publisher" prompt — click **More info → Run anyway** / **Install anyway**.)*

---

## Quick Start (Dev & Self-Build)

Run any local server inside the repo:

```bash
python3 -m http.server 8080
# or: npx -y serve .
```

Build the standalone `.html`, Windows `.exe`, or Android `.apk` yourself:

```bash
node scripts/build-standalone.mjs   # -> dist/yujins-desk-standalone.html
bash scripts/build-exe.sh           # -> dist/YUJINs-Desk-v4-Portable.exe + YUJINs-Desk-v4-Setup.exe
bash scripts/build-apk.sh           # -> dist/YUJINs-Desk-v4.apk
```

Run automated tests (PUPSIS parsers, GWA math, Google Calendar `.ics` round-trip, GPA & section stats, 5-Cat Squad, per-set weight & auto-PR detection, and AI):

```bash
node scripts/test-core.mjs
```

---

## How to Load Your PUP Data (PUPSIS) — 3 Easy Ways

Zero PUPSIS passwords are ever entered or stored in YUJIN's Desk.

### Method 1 — 10-Second Copy & Paste (Fastest · Laptop or Phone)
1. Log in to **`sisstudents.pup.edu.ph`** and open **Grades** (or **Enrollment / Schedule**).
2. Highlight the table rows (works on both desktop tab-separated tables AND phone expanded rows like `Units 3.0` / `Final Grade 1.50`) and tap **Copy** (`Ctrl+C`).
3. In **YUJIN's Desk → Academics → GWA / PUPSIS** (or **Class Schedule**), paste into the import box and click **Parse & Import**.
   - `CWTS` / `ROTC` / `NSTP` are auto-unchecked from GWA.
   - Schedule patterns like `MWF`, `TTH`, `M/TH`, `12:00NN`, `ONLINE`, and `TBA` are parsed automatically!

### Method 2 — 1-Click Chrome / Edge / Brave Extension (`pupsis-extension/`)
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Toggle **Developer mode** (top right) → click **Load unpacked** → pick the `pupsis-extension/` folder.
3. Click the extension icon once and paste your YUJIN's Desk URL (e.g. `https://yujin1143.github.io/yujins-desk/`).
4. Visit PUPSIS Grades or Schedule and tap **Send Grades** or **Send Schedule** to open & auto-import in 1 click.

### Method 3 — 1-Click Bookmarklet (No Extension Install)
Open **Academics → GWA / PUPSIS → 1-Click PUPSIS Capture**, copy the bookmarklet snippet into a browser bookmark, and click it whenever you're viewing PUPSIS.

---

## What's Inside (v4 Highlights)

- **5-Cat Roaming AI Squad** ([`src/core/cat.js`](src/core/cat.js), [`src/core/roaming-cat.js`](src/core/roaming-cat.js)):
  - **Today's Desk / AI Lab** → **Mingming** (Orange Tabby · Cozy Beanie · Desk Buddy)
  - **Academics** → **Mochi** (Calico · Study Specs · Study Coach)
  - **Notes & Journal** → **Chai** (Chai Siamese · Leaf Sprout · Note Archivist)
  - **Money & Invest** → **Oreo** (Tuxedo · Finance Bowtie · Money Cat)
  - **Fitness & Mind** → **Matcha** (Matcha Mochi · Gym Sweatband · Personal Trainer)
- **Personal Trainer with Per-Set Weight Logging & Auto-PRs** ([`src/modules/fitness.js`](src/modules/fitness.js)):
  - Generates 3–5 day splits (`No Equipment`, `Dumbbells`, `Full Gym`).
  - Live guided workout runner with editable **Load (kg/BW)** and **Reps** inputs on every set, auto-starting rest timer, total volume tracking, and **automatic PR detection** when you beat a past lift or rep record!
- **Google Calendar Schedule Sync** ([`src/core/calendar.js`](src/core/calendar.js)):
  - **+ GCal** 1-click button on every class block (sets weekly recurrence).
  - Export full recurring schedule (or Classes + Open Exam/Task Deadlines) as `.ics` for Google Calendar, OR import a Google Calendar `.ics` file directly into your weekly grid.
- **Section Statistics & GPA Analytics** ([`src/core/stats.js`](src/core/stats.js)):
  - Overall Life Progress overview on Today's Desk.
  - Semester-by-semester **GWA/GPA Trend Chart** + **Grade Distribution Histogram** inside `GWA / PUPSIS` and `Academics → Stats & GPA`.
  - Dedicated **Stats** sub-tabs across Academics, Notes & Journal, Money & Investments, and Fitness & Mind.
- **Previous Semesters & Multi-Semester PUPSIS Transcript History** ([`src/core/pupsis.js`](src/core/pupsis.js)):
  - Quick **+ Add Previous Semester** bar (pick AY & Term or custom label), full **All Semesters History** table (`Open` / `Rename` / `Delete`), and 1-paste **Multi-Semester PUPSIS Transcript** import that automatically splits past semesters and computes live cumulative GWA & Latin honors pace.
- **Offline LaTeX Math Formatting** ([`src/core/latex.js`](src/core/latex.js)):
  - Zero-CDN recursive LaTeX math engine supporting inline `$...$` / `\(...\)` and display `$$...$$` / `\[...\]` (fractions, roots, powers, subscripts, integrals, summations, limits, Greek symbols, matrices) across **Flashcards**, **Practice Problems**, **Notes**, **AI Lab**, and **Roaming Cat Chat**, plus clickable LaTeX quick-insert toolbars!
- **Upload Files → AI Notes, Flashcards & Practice Problems** ([`src/core/file-ai.js`](src/core/file-ai.js)):
  - Upload `.pdf`, `.docx`, `.pptx`, `.txt`, `.md`, `.csv`, `.tex`, `.html`, or lecture/board photos (`.png`/`.jpg` with Gemini/OpenAI) directly inside **Notes**, **Flashcards & Practice**, or **AI Lab** to generate tagged notes, LaTeX flashcards, and computation practice problems (works both offline and with Gemini / OpenAI / Ollama!).
- **Expanded Cozy Study Ambience** ([`src/core/sound.js`](src/core/sound.js)):
  - **Late-Night Cafe Jazz**, **Rainy Cafe Jazz**, **Warm Lo-Fi Chords**, **Rain on Roof**, **Cozy Fireplace**, and **Study Brown Noise** — 100% Web Audio API synth, works offline!
- **Phone + Windows UI/UX Overhaul (v4.2)**:
  - **Android / Mobile (`<= 860px`)**: Persistent 6-tab **Mobile Bottom Navigation Dock** with open-task badge, streamlined single-row topbar, roaming cat & AI chat automatically positioned above the bottom dock, bottom-sheet modals with sticky `Close ✕` headers, `16px` touch-friendly inputs, and horizontal scroll-snap schedule day cards.
  - **Windows / Desktop**: Live **Sync Status Pill** in the topbar, cozy custom scrollbars matching all 3 themes, 3-tab Settings hub (`Cat Squad & Theme` / `Multi-Platform Sync` / `Backups & Data`), and desktop shortcuts (`Alt+1..6`, `Ctrl+K`, `Ctrl+S`, `Esc`).
- **True Multi-Platform Auto-Sync (Windows `.exe` ↔ Android `.apk` ↔ Web)** ([`src/core/sync.js`](src/core/sync.js)):
  - Supports **GitHub Private Gist** (free, zero SQL, auto-creates secret `yujins-desk-sync.json`) and **Supabase Free Tier**.
  - Automatic bi-directional timestamp sync (newest wins): debounced 2.5s auto-push after edits, auto-pull on launch and when switching back between PC and Android, plus **1-Tap Device Pairing Codes (`YUJIN-PAIR:...`)** so you never have to type tokens on a phone keyboard. Local secrets (`aiApiKey`, `ghToken`, `anonKey`) are never uploaded.

---

## Folder Map

```text
yujins-desk/
├── index.html                  # App shell + PWA manifest & service worker registration
├── manifest.json               # Phone home-screen PWA manifest ("YUJIN's Desk")
├── icon.svg                    # Crisp pixel-cat app icon
├── sw.js                       # Offline-first service worker (v4.2)
├── pupsis-extension/           # Unpacked Chrome/Edge Manifest V3 PUPSIS bridge
├── styles/
│   ├── theme.css               # Oat & Espresso, Matcha Notebook, Late-Night Cram
│   └── app.css                 # Responsive Windows + Phone Bottom Dock + roaming cat styles
├── src/
│   ├── app.js                  # Persistent shell (#mm-view + #mm-roam-host), shortcuts & auto-sync
│   ├── core/
│   │   ├── store.js            # LocalStorage persistence, device detection, sync timestamps & 16 tips
│   │   ├── sound.js            # Cozy game SFX + Jazz, Rainy Jazz, Fireplace, Lo-Fi & Rain synth
│   │   ├── cat.js              # 5-Cat Squad, multi-frame sprites & 8 wearable gear items
│   │   ├── roaming-cat.js      # Mobile-aware roaming cat, drag, treat chase & per-cat AI chat
│   │   ├── priority.js         # Automated Priority Markers & Tip #13 batching
│   │   ├── pupsis.js           # PUP GWA math, multi-sem transcript & mobile/desktop PUPSIS parser
│   │   ├── calendar.js         # Google Calendar template links + .ics export & import
│   │   ├── stats.js            # GPA trend/distribution + cross-section progress analytics
│   │   ├── sync.js             # Multi-platform auto-sync (GitHub Private Gist, Supabase, 1-Tap Pairing)
│   │   └── utils.js            # Helpers & 14x14 pixel SVG icons
│   └── modules/
│       ├── home.js             # Today's Desk + Overall Life Progress strip
│       ├── academics.js        # All 7 student tools + Google Calendar + Stats & GPA
│       ├── notes.js            # Tagged Notes (+ Make Cards), Daily Journal & Stats
│       ├── finance.js          # Budget, Safe Daily Spend, Goals, Investments & Stats
│       ├── fitness.js          # Personal Trainer: Splits, Per-Set Weight Logging, Auto-PRs
│       ├── health.js           # Body, Mind & Fitness hub + Stats
│       └── ai.js               # Section-specialist cat AI chat, Offline decisions & BYOK LLM
├── native/
│   ├── android/                # Native Android APK wrapper (LocalDeskServer + WebView bridge)
│   └── windows/                # Pure-Go Windows .exe launcher + NSIS installer script
└── scripts/
    ├── build-standalone.mjs    # Bundles single portable dist/yujins-desk-standalone.html
    ├── generate-icons.py       # Renders pixel-art Android mipmaps & Windows multi-size .ico
    ├── build-exe.sh            # Cross-compiles Windows Portable .exe & NSIS Setup .exe
    ├── build-apk.sh            # Compiles, aligns & signs native Android .apk
    └── test-core.mjs           # Automated v4 verification test suite
```
