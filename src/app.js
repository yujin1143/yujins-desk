/* ==========================================================================
   YUJIN's Desk v5.6 — Application Controller (Rust WebAssembly Powered)
   - Dedicated "You" Hub (Account, Profile, Preferences, Google Sign-In & Sync)
   - Unified Command Palette (Ctrl+K), Persistent Focus & Audio Dock Bar
   - Ambient Sync Indicator, Universal 5.5s Undo Toasts, Pure-Offline QR Codes
   - Direct Sectograph Gap Painting & End-Edge Drag Resize + 60fps Scrubbing
   - Mobile Bottom-Sheet Swipe-Down & Horizontal Subtab Swipes
   - Zero LaTeX · Zero Cats · Zero native prompt/confirm · Zero click blockers
   ========================================================================== */

import {
  loadState,
  saveState,
  createStarterState,
  createFreshEmptyState,
  uid,
  todayISO,
  SUBJECT_COLORS,
  MOOD_OPTIONS,
  encodeScheduleBlock,
  decodeScheduleBlock,
  markDeletedId,
  unmarkDeletedId,
} from './core/store.js';
import {
  initRustEngine,
  computeSnapshot,
  parseQuickDeadline,
  exportIcs,
  resolveTheme,
  listThemePresets,
  encodeThemeCode,
  decodeThemeCode,
  renderDeskSceneToCanvas,
  currentClockInfo,
} from './core/wasm-bridge.js';
import { DESK_SECTIONS, pixelIcon } from './core/pixel-art.js';
import { sound, MUSIC_TRACKS, NOISE_COLORS } from './core/sound.js';
import { launchPixelConfetti } from './core/confetti.js';
import {
  probeDesktopBridge,
  requestOutsidePermission,
  sendOutsideNotification,
  syncScheduledReminders,
} from './core/reminders-client.js';
import { renderQrSvg } from './core/qr.js';
import {
  signInWithGoogle,
  clearGoogleSession,
  getGoogleSession,
  getOAuthEnvironmentInfo,
  pullGoogleCalendarEvents,
  pushDeskToGoogleCalendar,
  parseIcsCalendar,
  fetchIcsFeedUrl,
} from './core/gcal.js';
import {
  smartSync,
  smartMergeStates,
  createPairingCode,
  parsePairingCode,
  encodeDeskTransferCode,
  decodeDeskTransferCode,
  isSyncConfigured,
} from './core/sync.js';
import { esc, fmtMoney } from './core/utils.js';

import { resolveTimePhase } from './modules/desk-banner.js';
import { sectoParseMins, sectoFmtHHMM, sectoFmt12, sectoFmtDur } from './modules/sectograph.js';
import { renderTodayView } from './modules/today.js';
import { renderScheduleView } from './modules/schedule.js';
import { renderGradesView } from './modules/grades.js';
import { renderTasksView } from './modules/tasks.js';
import { renderFinanceView } from './modules/finance.js';
import { renderNotesView } from './modules/notes.js';
import { renderDeskView } from './modules/desk.js';

const TAB_ORDER = DESK_SECTIONS.map((s) => s.id);

function semesterSortKey(sem) {
  const name = String(sem?.name || '').trim();
  const low = name.toLowerCase();
  // Detect year: 4-digit (2026) or 2-digit ('26 / 26' / 26)
  let year = 0;
  const m4 = name.match(/\b(19|20)\d{2}\b/);
  if (m4) {
    year = Number(m4[0]);
  } else {
    const m2 = name.match(/'(\d{2})\b|\b(\d{2})'/);
    if (m2) year = 2000 + Number(m2[1] || m2[2]);
  }
  if (!year && (low.includes('current') || low === 'this term')) {
    year = 9999;
  }
  let termRank = 0;
  if (sem?.termType === 'summer' || /sum|mid/i.test(low)) termRank = 4;
  else if (/3rd|third/i.test(low)) termRank = 3;
  else if (/2nd|second/i.test(low)) termRank = 2;
  else if (/1st|first/i.test(low)) termRank = 1;
  return year * 10 + termRank;
}

function sortSemestersChrono(semesters, desc = true) {
  return [...semesters].sort((a, b) => {
    const diff = semesterSortKey(a) - semesterSortKey(b);
    if (diff !== 0) return desc ? -diff : diff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

export async function mountApp(rootEl) {
  await initRustEngine();
  await probeDesktopBridge();

  let state = loadState();
  const presets = listThemePresets();
  let activeTheme = resolveTheme(state.theme);
  let snap = computeSnapshot(state);

  const ui = {
    tab: 'today',
    slideDir: 'none',
    schedMode: 'day',
    schedDay: snap?.schedule?.todayName || 'Mon',
    sectoMode: '',
    sectoDay: '',
    sectoScrubMins: null,
    sectoSelectedId: null,
    semSortDesc: true,
    tasksSub: 'priority',
    tipCategory: 'all',
    batchFilter: 'all',
    finSub: 'cashflow',
    notesSub: 'notes',
    noteQuery: '',
    noteTag: 'all',
    deskSub: 'account',
    stampingTaskId: null,
    undoTask: null,
    undoTimer: null,
    timerSecs: 25 * 60,
    timerTotalSecs: 25 * 60,
    timerLabel: 'Focus Sprint',
    timerRunning: false,
    timerPaused: false,
    timerHandle: null,
    modal: null,
    quickDraft: null,
    syncing: false,
    syncDirty: false,
    cmdQuery: '',
    cmdIdx: 0,
    pulseX: -1,
    pulseY: -1,
    pulseAt: -99,
  };

  rootEl.innerHTML = `
    <div class="yd-shell" id="yd-shell">
      <div class="yd-ground" aria-hidden="true">
        <div class="yd-pool yd-pool-1"></div>
        <div class="yd-pool yd-pool-2"></div>
        <div class="yd-pattern-layer"></div>
      </div>

      <aside class="yd-sidebar" aria-label="Desk navigation">
        <div class="yd-brand" data-action="nav" data-tab="today" role="button" tabindex="0">
          <div class="yd-brand-mark">${pixelIcon('today', 22)}</div>
          <div>
            <div class="yd-brand-name" id="yd-brand-name">YUJIN's Desk</div>
            <div class="yd-brand-sub yd-label">RUST DESK v5.6</div>
          </div>
        </div>
        <nav class="yd-side-nav" id="yd-side-nav"></nav>
        <div class="yd-side-foot">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="open-command-palette">
            ${pixelIcon('search', 14)} Command <span class="yd-kbd">Ctrl+K</span>
          </button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="nav" data-tab="desk" data-sub="motion">
            ${pixelIcon('sound', 14)} Music &amp; Noise
          </button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="nav" data-tab="desk" data-sub="themes">
            ${pixelIcon('desk', 14)} Theme Studio
          </button>
        </div>
      </aside>

      <div class="yd-main-wrap">
        <header class="yd-topbar">
          <div class="yd-top-brand" data-action="nav" data-tab="today" role="button" tabindex="0">
            <span class="yd-accent-text">${pixelIcon('today', 18)}</span>
            <span class="yd-top-title" id="yd-top-title">YUJIN's Desk</span>
          </div>
          <button type="button" class="yd-cmd-trigger" data-action="open-command-palette" title="Command Palette & Quick Search (Ctrl+K)">
            ${pixelIcon('search', 14)}
            <span class="yd-cmd-ph">Search, log expense, jump…</span>
            <span class="yd-kbd">Ctrl+K</span>
          </button>
          <div class="yd-top-actions">
            <button type="button" class="yd-top-btn yd-cmd-mob-btn" data-action="open-command-palette" title="Command Palette" aria-label="Search & Commands">
              ${pixelIcon('search', 15)}
            </button>
            <button type="button" class="yd-sync-pill" id="yd-sync-pill" data-action="sync-pill-click" title="Sync status — tap to Smart Sync or configure">
              <i class="yd-sync-dot" id="yd-sync-dot"></i>
              <span class="yd-sync-txt" id="yd-sync-txt">Local</span>
            </button>
            <span id="yd-timer-chip" class="yd-timer-chip" style="display:none;" data-action="focus-toggle" title="Tap to Pause/Resume Focus Sprint"></span>
            <button type="button" class="yd-music-pill" id="yd-music-pill" data-action="cycle-ambience" title="Click to switch desk music">
              ${pixelIcon('sound', 14)}
              <span id="yd-music-lbl">Music</span>
              <span class="yd-eq-bars" id="yd-eq-bars"><i></i><i></i><i></i></span>
            </button>
            <button type="button" class="yd-top-btn" data-action="nav" data-tab="desk" data-sub="reminders" title="Outside Reminders" aria-label="Reminders">
              ${pixelIcon('bell', 15)}
            </button>
            <button type="button" class="yd-you-pill" id="yd-you-pill" data-action="nav" data-tab="desk" data-sub="account" title="You · Account, Sign-In & Settings" aria-label="You Account & Settings">
              <span id="yd-you-initial">Y</span>
            </button>
          </div>
        </header>

        <main class="yd-view" id="yd-view" tabindex="-1"></main>
      </div>

      <div class="yd-floating-dock" id="yd-floating-dock" style="display:none;" aria-live="polite"></div>
      <nav class="yd-dock" id="yd-dock" aria-label="Mobile desk navigation"></nav>
      <div class="yd-modal-host" id="yd-modal-host"></div>
      <div class="yd-toast-host" id="yd-toast-host" aria-live="polite"></div>
    </div>
  `;

  const shellEl = rootEl.querySelector('#yd-shell');
  const viewEl = rootEl.querySelector('#yd-view');
  const sideNavEl = rootEl.querySelector('#yd-side-nav');
  const dockEl = rootEl.querySelector('#yd-dock');
  const modalHostEl = rootEl.querySelector('#yd-modal-host');
  const toastHostEl = rootEl.querySelector('#yd-toast-host');
  const floatingDockEl = rootEl.querySelector('#yd-floating-dock');
  const timerChipEl = rootEl.querySelector('#yd-timer-chip');
  const musicPillEl = rootEl.querySelector('#yd-music-pill');
  const musicLblEl = rootEl.querySelector('#yd-music-lbl');
  const syncPillEl = rootEl.querySelector('#yd-sync-pill');
  const syncDotEl = rootEl.querySelector('#yd-sync-dot');
  const syncTxtEl = rootEl.querySelector('#yd-sync-txt');
  const youPillEl = rootEl.querySelector('#yd-you-pill');
  const youInitEl = rootEl.querySelector('#yd-you-initial');
  const brandNameEl = rootEl.querySelector('#yd-brand-name');
  const topTitleEl = rootEl.querySelector('#yd-top-title');

  let toastTimer = null;

  function showToast(msg, { actionLabel = '', onAction = null, duration = 2800 } = {}) {
    clearTimeout(toastTimer);
    toastHostEl.innerHTML = `
      <div class="yd-toast yd-notch">
        <span>${esc(msg)}</span>
        ${actionLabel ? `<button type="button" class="yd-toast-btn" id="yd-toast-act">${esc(actionLabel)}</button>` : ''}
      </div>
    `;
    if (actionLabel && typeof onAction === 'function') {
      toastHostEl.querySelector('#yd-toast-act')?.addEventListener('click', () => {
        onAction();
        toastHostEl.innerHTML = '';
      });
    }
    toastTimer = setTimeout(() => {
      toastHostEl.innerHTML = '';
    }, duration);
  }

  function pushUndoDelete(label, restoreFn) {
    showToast(`Removed ${label}`, {
      actionLabel: 'Undo',
      duration: 5500,
      onAction: () => {
        restoreFn();
        sound.stamp();
        persist({ resyncReminders: true });
        renderView();
        showToast(`Restored ${label}!`);
      },
    });
  }

  function updateFloatingDock() {
    const tr = MUSIC_TRACKS.find((x) => x.id === (state.settings?.ambience || 'off')) || MUSIC_TRACKS[0];
    const ns = NOISE_COLORS.find((x) => x.id === (state.settings?.noiseColor || 'off')) || NOISE_COLORS[0];
    const audioPlaying = tr.id !== 'off' || ns.id !== 'off';
    const focusActive = ui.timerRunning || ui.timerPaused;

    if (!audioPlaying && !focusActive) {
      floatingDockEl.style.display = 'none';
      floatingDockEl.innerHTML = '';
      shellEl.classList.remove('has-floating-dock');
      return;
    }

    shellEl.classList.add('has-floating-dock');
    floatingDockEl.style.display = 'flex';

    const m = Math.floor(Math.max(0, ui.timerSecs) / 60);
    const s = Math.max(0, ui.timerSecs) % 60;
    const pct = ui.timerTotalSecs > 0
      ? Math.max(2, Math.min(100, Math.round(((ui.timerTotalSecs - ui.timerSecs) / ui.timerTotalSecs) * 100)))
      : 0;

    let audioLbl = '';
    if (tr.id !== 'off' && ns.id !== 'off') audioLbl = `${tr.label} + ${ns.short}`;
    else if (tr.id !== 'off') audioLbl = tr.label;
    else if (ns.id !== 'off') audioLbl = ns.label;

    floatingDockEl.innerHTML = `
      ${focusActive ? `
        <div class="yd-fd-focus">
          <div class="yd-fd-progress" style="width:${pct}%"></div>
          <span class="yd-fd-dot ${ui.timerPaused ? 'is-paused' : ''}"></span>
          <span class="yd-fd-time yd-mono" id="yd-fd-time">${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}</span>
          <span class="yd-fd-lbl yd-ellipsis">${esc(ui.timerLabel || 'Focus Sprint')}</span>
          <div class="yd-fd-btns">
            <button type="button" class="yd-fd-btn" data-action="focus-toggle" title="${ui.timerPaused ? 'Resume' : 'Pause'}" aria-label="${ui.timerPaused ? 'Resume' : 'Pause'}">
              ${pixelIcon(ui.timerPaused ? 'play' : 'pause', 12)}
            </button>
            <button type="button" class="yd-fd-btn" data-action="focus-add-5" title="Add 5 minutes">+5m</button>
            <button type="button" class="yd-fd-btn is-bad" data-action="stop-timer" title="Stop sprint" aria-label="Stop sprint">
              ${pixelIcon('stop', 11)}
            </button>
          </div>
        </div>
      ` : ''}
      ${audioPlaying ? `
        <div class="yd-fd-audio">
          <span class="yd-eq-bars is-live"><i></i><i></i><i></i></span>
          <button type="button" class="yd-fd-lbl yd-ellipsis yd-fd-link" data-action="nav" data-tab="desk" data-sub="motion">${esc(audioLbl)}</button>
          <div class="yd-fd-btns">
            <button type="button" class="yd-fd-btn" data-action="cycle-ambience" title="Next track">Next</button>
            <button type="button" class="yd-fd-btn" data-action="mute-all-audio" title="Pause all audio" aria-label="Pause all audio">Off</button>
          </div>
        </div>
      ` : ''}
    `;
  }

  function updateShellIndicators() {
    const owner = String(state.settings?.deskOwner || 'YUJIN').trim() || 'YUJIN';
    const initial = owner.slice(0, 1).toUpperCase();
    if (brandNameEl) brandNameEl.textContent = `${owner}'s Desk`;
    if (topTitleEl) topTitleEl.textContent = `${owner}'s Desk`;
    if (youInitEl) youInitEl.textContent = initial;

    const gSess = getGoogleSession();
    if (youPillEl) {
      youPillEl.classList.toggle('is-connected', Boolean(gSess));
      youPillEl.classList.toggle('is-active', ui.tab === 'desk');
    }

    if (syncPillEl && syncDotEl && syncTxtEl) {
      const configured = isSyncConfigured(state);
      let mode = 'local';
      let txt = 'Local';
      if (ui.syncing) {
        mode = 'syncing';
        txt = 'Syncing…';
      } else if (configured && ui.syncDirty) {
        mode = 'dirty';
        txt = 'Pending';
      } else if (configured && state.sync?.lastSynced) {
        mode = 'synced';
        txt = 'Synced';
      } else if (configured) {
        mode = 'dirty';
        txt = 'Ready';
      }
      syncPillEl.dataset.syncState = mode;
      syncTxtEl.textContent = txt;
      syncPillEl.title = configured
        ? `Cloud Sync (${state.sync?.provider || 'gdrive'})${state.sync?.lastSynced ? ` · Last: ${state.sync.lastSynced}` : ''} — Tap to Smart Sync`
        : 'Local-only offline mode — Tap to configure Google Drive / GitHub / Supabase sync in You';
    }
    updateFloatingDock();
  }

  function updateMusicPill() {
    const tr = MUSIC_TRACKS.find((x) => x.id === (state.settings?.ambience || 'off')) || MUSIC_TRACKS[0];
    const ns = NOISE_COLORS.find((x) => x.id === (state.settings?.noiseColor || 'off')) || NOISE_COLORS[0];
    const playing = tr.id !== 'off' || ns.id !== 'off';
    let lbl = 'Music';
    if (tr.id !== 'off' && ns.id !== 'off') lbl = `${tr.short}+${ns.short}`;
    else if (tr.id !== 'off') lbl = tr.short;
    else if (ns.id !== 'off') lbl = ns.short;
    musicLblEl.textContent = lbl;
    musicPillEl.classList.toggle('is-playing', playing);
    updateFloatingDock();
  }

  function applyTheme(nextThemeObj) {
    activeTheme = resolveTheme(nextThemeObj || state.theme);
    const targets = [document.body, shellEl];
    const vars = [
      ['--ground', activeTheme.ground],
      ['--surface', activeTheme.surface],
      ['--surface-2', activeTheme.surface2],
      ['--border', activeTheme.border],
      ['--ink', activeTheme.ink],
      ['--muted', activeTheme.muted],
      ['--accent', activeTheme.accent],
      ['--accent-ink', activeTheme.accentInk],
      ['--pool-1', activeTheme.pool1],
      ['--pool-2', activeTheme.pool2],
      ['--good', activeTheme.good],
      ['--warn', activeTheme.warn],
      ['--bad', activeTheme.bad],
    ];
    for (const el of targets) {
      if (!el) continue;
      for (const [k, v] of vars) el.style.setProperty(k, v);
    }

    const tod = resolveTimePhase(state.settings?.timeOverride || 'auto');
    shellEl.dataset.themeMode = activeTheme.isLight ? 'light' : 'dark';
    shellEl.dataset.tod = tod.id;
    shellEl.dataset.pattern = activeTheme.pattern || 'dots';
    shellEl.dataset.corners = activeTheme.corners || 'pixel';
    shellEl.dataset.cards = activeTheme.cardStyle || 'filled';
    shellEl.dataset.glow = activeTheme.glow || 'full';
    shellEl.dataset.reduceMotion = state.settings?.reduceMotion ? 'true' : 'false';
    shellEl.dataset.compact = state.settings?.compactMode ? 'true' : 'false';

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = activeTheme.ground;
  }

  function configureSound() {
    sound.configure({
      enabled: Boolean(state.settings?.sfxEnabled),
      volume: Number(state.settings?.sfxVolume ?? 0.52),
      musicVolume: Number(state.settings?.musicVolume ?? 0.55),
      ambience: state.settings?.ambience || 'off',
      noiseColor: state.settings?.noiseColor || 'off',
      noiseVolume: Number(state.settings?.noiseVolume ?? 0.32),
    });
    updateMusicPill();
  }

  function persist({ resyncReminders = true, silentSync = true } = {}) {
    saveState(state);
    snap = computeSnapshot(state);
    if (isSyncConfigured(state)) ui.syncDirty = true;
    updateShellIndicators();
    if (resyncReminders) {
      syncScheduledReminders(snap?.reminders, snap?.schedule?.hero, state.reminders, {
        onInAppBanner: (title, body) => {
          sound.bell();
          showToast(`🔔 ${title} — ${body}`, { duration: 5500 });
        },
      });
    }
    if (silentSync && state.sync?.autoSync && isSyncConfigured(state)) {
      scheduleAutoCloudSync();
    }
  }

  let autoSyncDebounce = null;
  function scheduleAutoCloudSync() {
    clearTimeout(autoSyncDebounce);
    autoSyncDebounce = setTimeout(async () => {
      if (ui.syncing) return;
      ui.syncing = true;
      updateShellIndicators();
      try {
        const res = await smartSync(state);
        if (res?.state) state = res.state;
        ui.syncDirty = false;
        saveState(state, { touch: false });
      } catch (_) {}
      ui.syncing = false;
      updateShellIndicators();
    }, 2200);
  }

  function renderNavs() {
    const dueCount = snap?.deadlines?.activeCount || 0;
    const gSess = getGoogleSession();
    sideNavEl.innerHTML = DESK_SECTIONS.map((s) => `
      <button type="button" class="yd-nav-item ${ui.tab === s.id ? 'is-active' : ''}" data-action="nav" data-tab="${s.id}">
        <span class="yd-nav-ico">${pixelIcon(s.icon, 18)}</span>
        <span class="yd-nav-txt">${esc(s.label)}</span>
        ${s.id === 'tasks' && dueCount > 0 ? `<span class="yd-nav-badge">${dueCount}</span>` : ''}
        ${s.id === 'desk' && gSess ? `<span class="yd-nav-online-dot" title="Google Connected"></span>` : ''}
      </button>
    `).join('');

    dockEl.innerHTML = DESK_SECTIONS.map((s) => `
      <button type="button" class="yd-dock-btn ${ui.tab === s.id ? 'is-active' : ''}" data-action="nav" data-tab="${s.id}">
        <span class="yd-dock-ico">${pixelIcon(s.icon, 18)}</span>
        <span class="yd-dock-lbl">${esc(s.shortLabel)}</span>
      </button>
    `).join('');
    updateShellIndicators();
  }

  function updateTimerChip() {
    if (!ui.timerRunning && !ui.timerPaused) {
      timerChipEl.style.display = 'none';
      updateFloatingDock();
      return;
    }
    const m = Math.floor(Math.max(0, ui.timerSecs) / 60);
    const s = Math.max(0, ui.timerSecs) % 60;
    timerChipEl.textContent = `${ui.timerPaused ? '❚❚ ' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    timerChipEl.style.display = 'inline-flex';
    const fdTime = floatingDockEl.querySelector('#yd-fd-time');
    if (fdTime) {
      fdTime.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      const prog = floatingDockEl.querySelector('.yd-fd-progress');
      if (prog && ui.timerTotalSecs > 0) {
        prog.style.width = `${Math.max(2, Math.min(100, Math.round(((ui.timerTotalSecs - ui.timerSecs) / ui.timerTotalSecs) * 100)))}%`;
      }
    } else {
      updateFloatingDock();
    }
  }

  function renderView() {
    renderNavs();
    let html = '';
    try {
      if (ui.tab === 'today') {
        html = renderTodayView(state, snap, ui);
      } else if (ui.tab === 'schedule') {
        html = renderScheduleView(state, snap, ui);
      } else if (ui.tab === 'grades') {
        html = renderGradesView(state, snap);
      } else if (ui.tab === 'tasks') {
        html = renderTasksView(state, snap, ui);
      } else if (ui.tab === 'finance') {
        html = renderFinanceView(state, snap, ui);
      } else if (ui.tab === 'notes') {
        html = renderNotesView(state, snap, ui);
      } else {
        const shareCode = encodeThemeCode(state.theme);
        html = renderDeskView(state, snap, ui, { presets, activeTheme, shareCode });
      }
    } catch (err) {
      console.error('[YUJIN Desk] View render guard caught:', err);
      html = `
        <div class="yd-page">
          <div class="yd-card yd-notch">
            <h2 class="yd-hero-title">View Recovery</h2>
            <p class="yd-caption yd-muted" style="margin:6px 0 12px;">Something hiccuped rendering this tab: ${esc(String(err?.message || err))}</p>
            <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="nav" data-tab="today">Return to Today</button>
          </div>
        </div>
      `;
    }

    viewEl.innerHTML = html;

    const pageEl = viewEl.querySelector('.yd-page');
    if (pageEl && ui.slideDir !== 'none' && !state.settings?.reduceMotion) {
      pageEl.classList.add(ui.slideDir === 'right' ? 'yd-enter-right' : 'yd-enter-left');
    }
    ui.slideDir = 'none';

    paintDeskFrame();
  }

  // ---- 60fps Rust/WASM Pixel-Art Desk Scene Loop ----
  const animStart = performance.now();
  let rafId = null;

  function paintDeskFrame() {
    const canvas = viewEl.querySelector('#yd-desk-canvas');
    if (!canvas) return;
    const stage = canvas.closest('.yd-desk-stage');
    const sceneId = Number(stage?.dataset.sceneId || 0);
    const metricPct = Number(stage?.dataset.metricPct || 55);
    const itemCount = Number(stage?.dataset.itemCount || 0);
    const accentCount = Number(stage?.dataset.accentCount || 0);
    const trendPacked = Number(stage?.dataset.trendPacked || 0x3C4B5A64);
    const clk = currentClockInfo();
    const tod = resolveTimePhase(state.settings?.timeOverride || 'auto', clk.hour);
    const autoLamp = tod.idx >= 2; // Lamp defaults ON in Sunset & Midnight!
    const lampOn = state.settings?.lampOn === null || state.settings?.lampOn === undefined
      ? autoLamp
      : Boolean(state.settings.lampOn);
    const nowSec = (performance.now() - animStart) / 1000;
    const pulseAge = ui.pulseAt >= 0 ? (nowSec - ui.pulseAt) : 99;

    renderDeskSceneToCanvas(canvas, {
      sceneId,
      timeSec: state.settings?.reduceMotion ? 0.5 : nowSec,
      hour: clk.hour,
      minute: clk.minute,
      isLight: Boolean(activeTheme.isLight),
      timePhase: tod.idx,
      lampOn,
      accent: activeTheme.accent,
      ground: activeTheme.ground,
      surface: activeTheme.surface,
      metricPct,
      itemCount,
      accentCount,
      trendPacked,
      pulseX: ui.pulseX,
      pulseY: ui.pulseY,
      pulseAge,
    });
  }

  function startDeskLoop() {
    let lastDraw = 0;
    function frame(now) {
      if (!document.hidden && !state.settings?.reduceMotion) {
        if (now - lastDraw >= 32) {
          lastDraw = now;
          paintDeskFrame();
        }
      }
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    shellEl.dataset.hidden = document.hidden ? 'true' : 'false';
    if (!document.hidden) {
      snap = computeSnapshot(state);
      applyTheme(state.theme);
      paintDeskFrame();
    }
  });

  // ---- Interactive Desk Hotspot Clicks (Every Desk Reacts To Where You Click!) ----
  function cycleTimeOfDay() {
    const phases = ['morning', 'noon', 'sunset', 'midnight'];
    const resolved = resolveTimePhase(state.settings.timeOverride || 'auto');
    const next = phases[(phases.indexOf(resolved.id) + 1) % phases.length];
    state.settings.timeOverride = next;
    applyTheme(state.theme);
    persist({ resyncReminders: false });
    renderView();
    const tod = resolveTimePhase(next);
    showToast(`Desk ambient: ${tod.label}`);
  }

  viewEl.addEventListener('click', (e) => {
    const canvas = e.target.closest('#yd-desk-canvas');
    if (!canvas) return;
    sound.unlockAudio();
    const rect = canvas.getBoundingClientRect();
    const px = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width);
    const py = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height);
    ui.pulseX = px;
    ui.pulseY = py;
    ui.pulseAt = (performance.now() - animStart) / 1000;
    paintDeskFrame();

    if (ui.tab === 'today') {
      if (px < 66) {
        sound.tab();
        cycleTimeOfDay();
      } else if (px < 106) {
        const curLamp = state.settings.lampOn === null ? resolveTimePhase(state.settings.timeOverride).idx >= 2 : Boolean(state.settings.lampOn);
        state.settings.lampOn = !curLamp;
        sound.lamp();
        persist({ resyncReminders: false });
        paintDeskFrame();
        showToast(state.settings.lampOn ? 'Desk lamp switched ON' : 'Desk lamp dimmed OFF');
      } else if (px < 156) {
        sound.click();
        openModal('quick-add', { bucket: 'academic' });
      } else if (px < 188) {
        startFocusTimer(15);
      } else {
        sound.bell();
        showToast('Fresh mug brew! Take a quick sip.');
      }
    } else if (ui.tab === 'schedule') {
      if (px < 80) {
        sound.click();
        openModal('class-sheet', {});
      } else if (px < 126) {
        ui.schedMode = ui.schedMode === 'day' ? 'week' : 'day';
        sound.tab();
        renderView();
      } else {
        sound.click();
        openModal('class-sheet', {});
      }
    } else if (ui.tab === 'grades') {
      if (px < 158) {
        sound.click();
        openModal('subject-sheet', {});
      } else {
        sound.celebrate();
        launchPixelConfetti({ reduceMotion: Boolean(state.settings.reduceMotion) });
        showToast(`Standing: ${snap?.grades?.current?.standing || 'Keep pushing!'}`);
      }
    } else if (ui.tab === 'tasks') {
      if (px < 150) {
        sound.click();
        openModal('quick-add', { bucket: 'academic' });
      } else if (px < 190) {
        if (ui.timerRunning) {
          clearInterval(ui.timerHandle);
          ui.timerRunning = false;
          updateTimerChip();
          sound.click();
          showToast('Paused Focus Timer');
          renderView();
        } else {
          startFocusTimer(25);
        }
      } else {
        sound.stamp();
        showToast('DONE stamp ready — clear a task below!');
      }
    } else if (ui.tab === 'finance') {
      if (px < 78) {
        ui.finSub = 'cashflow';
        sound.click();
        renderView();
        viewEl.querySelector('input[name="amount"]')?.focus();
      } else if (px < 152) {
        ui.finSub = 'invest';
        sound.tab();
        renderView();
      } else {
        sound.coin();
        showToast(`Coin dropped! Savings rate: ${Math.round(snap?.finance?.savingsRate || 0)}%`);
      }
    } else if (ui.tab === 'notes') {
      if (px < 72) {
        ui.notesSub = ui.notesSub === 'notes' ? 'journal' : 'notes';
        sound.tab();
        renderView();
      } else if (px < 164) {
        sound.click();
        openModal('note-sheet', {});
      } else {
        const curLamp = state.settings.lampOn === null ? resolveTimePhase(state.settings.timeOverride).idx >= 2 : Boolean(state.settings.lampOn);
        state.settings.lampOn = !curLamp;
        sound.lamp();
        persist({ resyncReminders: false });
        paintDeskFrame();
        showToast(state.settings.lampOn ? 'Reading lamp ON' : 'Reading lamp OFF');
      }
    } else {
      if (px < 72) {
        rollThemeDice();
      } else if (px < 156) {
        sound.tab();
        cycleTimeOfDay();
      } else {
        const curLamp = state.settings.lampOn === null ? resolveTimePhase(state.settings.timeOverride).idx >= 2 : Boolean(state.settings.lampOn);
        state.settings.lampOn = !curLamp;
        sound.lamp();
        persist({ resyncReminders: false });
        renderView();
      }
    }
  });

  // ---- Spring In-App Modal Sheets (Zero stopPropagation, Zero prompt/confirm!) ----
  function openModal(type, payload = {}) {
    ui.modal = { type, payload };
    renderModal();
  }

  function closeModal() {
    ui.modal = null;
    ui.quickDraft = null;
    modalHostEl.innerHTML = '';
  }

  function renderModal() {
    if (!ui.modal) {
      modalHostEl.innerHTML = '';
      return;
    }
    const { type, payload } = ui.modal;
    let title = '';
    let body = '';

    if (type === 'quick-add') {
      const bucket = payload.bucket || 'academic';
      title = 'Quick Add Deadline';
      body = `
        <form class="yd-form-stack" data-form="quick-add-due">
          <div class="yd-caption yd-muted">Type naturally — Rust parses date, subject & kind live (e.g. <code>quiz MATH fri</code> or <code>exam COMP bukas</code>)</div>
          <input class="yd-input yd-input-lg" type="text" name="raw" id="yd-quick-raw" placeholder="What's due? (e.g. quiz MATH 014 fri)" autocomplete="off"/>
          <div id="yd-quick-ticket" class="yd-ticket-preview">
            <div class="yd-ticket-stub"><span class="yd-label">DAY ?</span></div>
            <div class="yd-ticket-main">
              <div class="yd-due-title yd-muted">Start typing to generate ticket...</div>
              <div class="yd-caption yd-muted">Subject · Kind</div>
            </div>
          </div>
          <div class="yd-form-row">
            <select class="yd-select" name="bucket" id="yd-quick-bucket">
              <option value="academic" ${bucket === 'academic' ? 'selected' : ''}>Academic</option>
              <option value="org" ${bucket === 'org' ? 'selected' : ''}>Work / Student Org</option>
            </select>
            <input class="yd-input" type="date" name="dueDate" id="yd-quick-date" value="${todayISO(1)}"/>
          </div>
          <div class="yd-form-row">
            <select class="yd-select" name="kind" id="yd-quick-kind">
              ${['Assignment', 'Quiz', 'Exam', 'Lab', 'Project', 'Reading', 'Org Deliverable', 'Work'].map((k) => `<option value="${k}">${k}</option>`).join('')}
            </select>
            <input class="yd-input" type="text" name="context" id="yd-quick-ctx" placeholder="Course or Org (e.g. COMP 006)"/>
          </div>
          <label class="yd-check-label">
            <input type="checkbox" class="yd-pix-check" name="fixed"/>
            <span>Fixed non-negotiable deadline</span>
          </label>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Add to Desk</button>
          </div>
        </form>
      `;
    } else if (type === 'class-sheet') {
      const cls = payload.id
        ? (state.academics?.schedule || []).find((c) => c.id === payload.id)
        : null;
      title = cls ? `Edit ${cls.code}` : 'Add Class to Schedule';
      body = `
        <form class="yd-form-stack" data-form="save-class">
          <input type="hidden" name="id" value="${esc(cls?.id || '')}"/>
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="code" value="${esc(cls?.code || '')}" placeholder="Course code (e.g. COMP 006)" required/>
            <select class="yd-select" name="day">
              ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'TBA'].map((d) => `<option value="${d}" ${(cls?.day || 'Mon') === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </div>
          <input class="yd-input" type="text" name="title" value="${esc(cls?.title || '')}" placeholder="Subject title" required/>
          <div class="yd-form-row">
            <input class="yd-input" type="time" name="start" value="${esc(cls?.start || '08:00')}"/>
            <input class="yd-input" type="time" name="end" value="${esc(cls?.end || '09:30')}"/>
          </div>
          <div class="yd-form-row">
            <select class="yd-select" name="mode">
              ${['F2F', 'Online', 'Vacant', 'Async', 'TBA'].map((m) => `<option value="${m}" ${(cls?.mode || 'F2F') === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
            <input class="yd-input" type="text" name="room" value="${esc(cls?.room || '')}" placeholder="Room or Link (e.g. S404 / Teams)"/>
          </div>
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="prof" value="${esc(cls?.prof || '')}" placeholder="Instructor"/>
            <input class="yd-input" type="text" name="note" value="${esc(cls?.note || '')}" placeholder="Short class note"/>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">COURSE COLOR</div>
            <div class="yd-color-picks">
              ${SUBJECT_COLORS.map((col) => `
                <label class="yd-color-dot" style="background:${col}">
                  <input type="radio" name="color" value="${col}" ${(cls?.color || SUBJECT_COLORS[0]) === col ? 'checked' : ''}/>
                </label>
              `).join('')}
            </div>
          </div>
          <div class="yd-modal-foot">
            ${cls ? `<button type="button" class="yd-btn yd-btn-bad" data-action="delete-class" data-id="${esc(cls.id)}">Delete</button>` : '<span></span>'}
            <div class="yd-row-gap">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">Save Class</button>
            </div>
          </div>
        </form>
      `;
    } else if (type === 'subject-sheet') {
      const activeSem = (state.academics?.semesters || []).find((s) => s.id === state.academics?.activeSemesterId)
        || state.academics?.semesters?.[0];
      const isSummer = activeSem?.termType === 'summer' || /summer|midyear|mid-year/i.test(activeSem?.name || '');
      const sub = payload.id ? (activeSem?.subjects || []).find((s) => s.id === payload.id) : null;
      title = sub ? `Edit ${sub.code}` : 'Add Subject Grade';
      body = `
        <form class="yd-form-stack" data-form="save-subject">
          <input type="hidden" name="id" value="${esc(sub?.id || '')}"/>
          ${isSummer ? `<div class="yd-caption yd-accent-text">Summer / Midyear term guide: total academic load is 2–6 units.</div>` : ''}
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="code" value="${esc(sub?.code || '')}" placeholder="Code (e.g. MATH 014)" required/>
            <input class="yd-input" type="number" step="0.5" min="${isSummer ? 2 : 1}" max="6" name="units" value="${esc(sub?.units ?? 3)}" placeholder="Units" required/>
          </div>
          <input class="yd-input" type="text" name="title" value="${esc(sub?.title || '')}" placeholder="Subject description" required/>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">QUICK PUP GRADE PICKER</div>
            <div class="yd-chip-strip">
              ${['1.00', '1.25', '1.50', '1.75', '2.00', '2.25', '2.50', '2.75', '3.00', 'INC', ''].map((g) => `
                <button type="button" class="yd-chip" data-action="set-modal-grade" data-val="${g}">${g || 'Pending'}</button>
              `).join('')}
            </div>
          </div>
          <input class="yd-input yd-mono" type="text" name="grade" id="yd-modal-grade" value="${esc(sub?.grade ?? '1.50')}" placeholder="Grade (1.00–5.00, INC, or blank for Pending)"/>
          <label class="yd-check-label">
            <input type="checkbox" class="yd-pix-check" name="excluded" ${sub?.excluded ? 'checked' : ''}/>
            <span>Exclude from GWA (e.g. NSTP / non-academic)</span>
          </label>
          <div class="yd-modal-foot">
            ${sub ? `<button type="button" class="yd-btn yd-btn-bad" data-action="delete-subject" data-id="${esc(sub.id)}">Delete</button>` : '<span></span>'}
            <div class="yd-row-gap">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">Save Grade</button>
            </div>
          </div>
        </form>
      `;
    } else if (type === 'add-semester') {
      title = 'Add Semester / Summer Term';
      body = `
        <form class="yd-form-stack" data-form="save-semester">
          <div class="yd-caption yd-muted">Summer / Midyear terms automatically enforce PUP's university guide: <strong>min 2 units, max 6 units</strong>.</div>
          <select class="yd-select" name="termType">
            <option value="regular">Regular Semester (1st / 2nd Sem)</option>
            <option value="summer">Summer / Midyear Term (2–6 units)</option>
          </select>
          <input class="yd-input" type="text" name="name" placeholder="e.g. AY 2025-2026 · Summer / Midyear" required/>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Add Term</button>
          </div>
        </form>
      `;
    } else if (type === 'add-tip') {
      title = 'Add Academic or Life Tip';
      body = `
        <form class="yd-form-stack" data-form="save-tip">
          <select class="yd-select" name="category">
            <option value="academic">Academic Tip (Study / Exams)</option>
            <option value="life">Life Tip (Habits / Money / Balance)</option>
          </select>
          <input class="yd-input" type="text" name="title" placeholder="Short memorable title" required/>
          <textarea class="yd-textarea" name="note" rows="3" placeholder="Why it helps or how to apply it..." required></textarea>
          <input class="yd-input" type="number" min="0" max="90" name="timerMins" placeholder="Optional quick focus timer minutes (e.g. 15 or 25)"/>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Save Tip</button>
          </div>
        </form>
      `;
    } else if (type === 'edit-inv') {
      const inv = (state.finance?.investments || []).find((i) => i.id === payload.id);
      if (!inv) { closeModal(); return; }
      title = `Edit Holding · ${inv.name}`;
      body = `
        <form class="yd-form-stack" data-form="update-inv">
          <input type="hidden" name="id" value="${esc(inv.id)}"/>
          <input class="yd-input" type="text" name="name" value="${esc(inv.name)}" placeholder="Holding name" required/>
          <select class="yd-select" name="type">
            ${['Savings', 'Digital Bank', 'ETF', 'Stocks', 'Crypto', 'Bonds'].map((k) => `<option value="${k}" ${inv.type === k ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
          <div class="yd-form-row">
            <label class="yd-field-compact">
              <span class="yd-caption yd-muted">Cost basis (${esc(state.settings?.currency || '₱')})</span>
              <input class="yd-input" type="number" step="1" min="0" name="cost" value="${esc(inv.cost)}" required/>
            </label>
            <label class="yd-field-compact">
              <span class="yd-caption yd-muted">Current value (${esc(state.settings?.currency || '₱')})</span>
              <input class="yd-input" type="number" step="1" min="0" name="value" value="${esc(inv.value)}" required/>
            </label>
          </div>
          <input class="yd-input" type="text" name="note" value="${esc(inv.note || '')}" placeholder="Optional note"/>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-bad" data-action="delete-inv-modal" data-id="${esc(inv.id)}">Delete</button>
            <div class="yd-row-gap">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">Save Holding</button>
            </div>
          </div>
        </form>
      `;
    } else if (type === 'edit-budget') {
      title = `Edit ${payload.category} Budget`;
      body = `
        <form class="yd-form-stack" data-form="update-budget">
          <input type="hidden" name="category" value="${esc(payload.category)}"/>
          <label class="yd-field-compact">
            <span class="yd-caption yd-muted">Monthly budget cap (${esc(state.settings?.currency || '₱')})</span>
            <input class="yd-input" type="number" step="50" min="100" name="limit" value="${esc(payload.limit || 1500)}" required/>
          </label>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Update Limit</button>
          </div>
        </form>
      `;
    } else if (type === 'app-sheet' || type === 'add-app') {
      const app = payload.id ? (state.academics?.applications || []).find((a) => a.id === payload.id) : null;
      title = app ? 'Edit Application & Notes' : 'New Application';
      body = `
        <form class="yd-form-stack" data-form="save-app">
          <input type="hidden" name="id" value="${esc(app?.id || '')}"/>
          <input class="yd-input" type="text" name="title" value="${esc(app?.title || '')}" placeholder="Opportunity title (e.g. DOST Scholarship / OJT)" required/>
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="org" value="${esc(app?.org || '')}" placeholder="Organization / Company" required/>
            <select class="yd-select" name="category">
              ${['Internship', 'Scholarship', 'OJT', 'Training', 'Competition', 'Application'].map((c) => `<option value="${c}" ${(app?.category || 'Internship') === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="yd-form-row">
            <select class="yd-select" name="status">
              ${['Saved', 'Preparing Docs', 'Applied', 'Interview', 'Accepted', 'Rejected'].map((st) => `<option value="${st}" ${(app?.status || 'Preparing Docs') === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
            <input class="yd-input" type="date" name="deadline" value="${esc(app?.deadline || todayISO(14))}"/>
          </div>
          <div class="yd-form-row">
            <input class="yd-input" type="number" step="0.05" name="minGwa" value="${app?.minGwa != null ? esc(app.minGwa) : ''}" placeholder="Max GWA req (optional, e.g. 2.00)"/>
            <input class="yd-input" type="url" name="link" value="${esc(app?.link || '')}" placeholder="Portal URL (optional, https://...)"/>
          </div>
          <textarea class="yd-textarea" name="notes" rows="3" placeholder="Notes & info (e.g. office hours, contact email, interview tips, requirements details)...">${esc(app?.notes || '')}</textarea>
          ${app ? '' : `<input class="yd-input" type="text" name="docs" placeholder="Required docs (comma-separated: Resume, COR, COG)"/>`}
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">${app ? 'Save Changes' : 'Save Application'}</button>
          </div>
        </form>
      `;
    } else if (type === 'note-sheet') {
      const note = payload.id ? (state.notes?.items || []).find((n) => n.id === payload.id) : null;
      title = note ? 'Edit Note' : 'New Desk Note';
      body = `
        <form class="yd-form-stack" data-form="save-note">
          <input type="hidden" name="id" value="${esc(note?.id || '')}"/>
          <input class="yd-input" type="text" name="title" value="${esc(note?.title || '')}" placeholder="Note title" required/>
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="subject" value="${esc(note?.subject || '')}" placeholder="Subject code (optional, e.g. MATH 014)"/>
            <input class="yd-input" type="text" name="tags" value="${esc((note?.tags || []).join(', '))}" placeholder="Tags (e.g. math, exam, org)"/>
          </div>
          <textarea class="yd-textarea" name="body" rows="7" placeholder="Write clean study notes, bullet points, or checklists (- [ ] item)..." required>${esc(note?.body || '')}</textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Save Note</button>
          </div>
        </form>
      `;
    } else if (type === 'add-doc') {
      const targetApp = (state.academics?.applications || []).find((a) => a.id === payload.appId);
      title = targetApp ? `Add Doc · ${targetApp.title}` : 'Add Required Document';
      body = `
        <form class="yd-form-stack" data-form="save-doc">
          <input type="hidden" name="appId" value="${esc(payload.appId || targetApp?.id || '')}"/>
          <div class="yd-caption yd-muted">Add one document or separate multiple with commas. Tap a quick chip below to fill fast!</div>
          <input class="yd-input" id="yd-doc-name" type="text" name="name" placeholder="e.g. Certified True Copy of Grades (COG)" required/>
          <div class="yd-chip-strip" style="margin:0;">
            ${['COR', 'Certified Copy of Grades (COG)', 'Resume / CV', 'Valid Student ID', 'Good Moral', 'Endorsement Letter'].map((d) => `
              <button type="button" class="yd-chip yd-chip-xs" data-action="quick-doc-chip" data-val="${esc(d)}">+ ${esc(d)}</button>
            `).join('')}
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Add Document</button>
          </div>
        </form>
      `;
    } else if (type === 'arrange-semesters') {
      const sems = state.academics?.semesters || [];
      title = 'Arrange Academic Terms';
      body = `
        <div class="yd-form-stack">
          <div class="yd-caption yd-muted">Auto-sort chronologically (e.g. '26 → '25) or move terms up/down manually. First term is treated as "This term".</div>
          <div class="yd-row-gap yd-wrap">
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="apply-sort-semesters" data-dir="desc">Auto-Sort: Newest ('26 → '25)</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="apply-sort-semesters" data-dir="asc">Auto-Sort: Oldest ('25 → '26)</button>
          </div>
          <div class="yd-arrange-list">
            ${sems.map((s, idx) => {
              const isSum = s.termType === 'summer' || /summer|midyear|mid-year/i.test(s.name || '');
              return `
                <div class="yd-arrange-row">
                  <div class="yd-arrange-arrows">
                    <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="move-semester" data-idx="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move term up">↑</button>
                    <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="move-semester" data-idx="${idx}" data-dir="1" ${idx === sems.length - 1 ? 'disabled' : ''} aria-label="Move term down">↓</button>
                  </div>
                  <input class="yd-input yd-input-sm yd-grow" type="text" value="${esc(s.name)}" data-action="rename-semester-inline" data-id="${esc(s.id)}" aria-label="Term name"/>
                  <button type="button" class="yd-chip yd-chip-xs ${isSum ? 'is-active' : ''}" data-action="toggle-semester-type" data-id="${esc(s.id)}" title="Switch Regular / Summer (2-6u)">
                    ${isSum ? 'Sum 2–6u' : 'Regular'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-accent" data-action="close-modal">Done</button>
          </div>
        </div>
      `;
    } else if (type === 'habit-sheet') {
      const habit = payload.id ? (state.growth?.habits || []).find((h) => h.id === payload.id) : null;
      title = habit ? 'Edit Personal Goal' : 'Add "Trying To Be Better" Goal';
      body = `
        <form class="yd-form-stack" data-form="save-habit">
          <input type="hidden" name="id" value="${esc(habit?.id || '')}"/>
          <div class="yd-caption yd-muted">Pick something realistic, kind, and genuinely helpful to the person you're becoming.</div>
          <input class="yd-input" id="yd-habit-title" type="text" name="title" value="${esc(habit?.title || '')}" placeholder="e.g. Sleep before 11:30 PM, Drink 6 glasses of water, Read 10 pages..." required/>
          <input class="yd-input" type="text" name="why" value="${esc(habit?.why || '')}" placeholder="Why this matters to me (optional)"/>
          <div class="yd-modal-foot">
            ${habit ? `<button type="button" class="yd-btn yd-btn-bad" data-action="delete-habit" data-id="${esc(habit.id)}">Delete</button>` : '<span></span>'}
            <div class="yd-row-gap">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">${habit ? 'Save Goal' : 'Add Goal'}</button>
            </div>
          </div>
        </form>
      `;
    } else if (type === 'sunday-reset') {
      const step = Math.max(1, Math.min(4, Number(payload.step || 1)));
      const cur = state.settings?.currency || '₱';
      const fin = snap?.finance || {};
      const schedList = state.academics?.schedule || [];
      const dayCounts = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => ({
        day: d,
        count: schedList.filter((c) => c.day === d && !c.cancelledToday).length,
      }));
      const busiest = [...dayCounts].sort((a, b) => b.count - a.count)[0];
      const activeTasks = (state.academics?.tasks || [])
        .filter((d) => !d.done)
        .sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
      const fixedCount = activeTasks.filter((d) => d.fixed).length;
      const habits = Array.isArray(state.growth?.habits) ? state.growth.habits : [];
      const waitingItems = (state.finance?.waitlist || []).filter((w) => w.status === 'waiting');
      const hotBudgets = (fin.budgets || []).filter((b) => Number(b.pct || 0) >= 75);
      const lastReset = state.growth?.lastSundayReset || '';

      title = '5-Minute Sunday Reset';
      const stepNav = `
        <div class="yd-sunday-steps" role="tablist">
          ${[
            [1, '1. Glance'],
            [2, '2. Top 3'],
            [3, '3. Money'],
            [4, '4. Focus'],
          ].map(([n, lbl]) => `
            <button type="button" class="yd-chip yd-chip-xs ${step === n ? 'is-active' : ''}" data-action="sunday-step" data-step="${n}">${lbl}</button>
          `).join('')}
        </div>
      `;

      let stepBody = '';
      if (step === 1) {
        stepBody = `
          <div class="yd-sunday-box">
            <div class="yd-label yd-accent-text">STEP 1 OF 4 · WEEK AT A GLANCE</div>
            <div class="yd-caption yd-muted">Take a slow breath and look at the week ahead — no rush, just clarity.</div>
            <div class="yd-sunday-stats">
              <div class="yd-win-tile">
                <div class="yd-label yd-muted">CLASSES</div>
                <div class="yd-win-val">${schedList.length}</div>
                <div class="yd-caption yd-muted">${busiest && busiest.count ? `Peak: ${busiest.day} (${busiest.count})` : 'Open week'}</div>
              </div>
              <div class="yd-win-tile">
                <div class="yd-label yd-muted">ACTIVE TASKS</div>
                <div class="yd-win-val yd-accent-text">${activeTasks.length}</div>
                <div class="yd-caption yd-muted">${fixedCount} fixed anchor${fixedCount === 1 ? '' : 's'}</div>
              </div>
            </div>
            <div class="yd-sunday-days">
              ${dayCounts.map((dc) => `
                <div class="yd-sunday-day ${dc.count > 0 ? 'has-cls' : ''}">
                  <span class="yd-label">${dc.day}</span>
                  <strong>${dc.count}</strong>
                </div>
              `).join('')}
            </div>
            ${lastReset ? `<div class="yd-caption yd-muted">Last Sunday Reset: ${esc(lastReset)}</div>` : ''}
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Later</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="sunday-step" data-step="2">Next: Pick Top 3 →</button>
          </div>
        `;
      } else if (step === 2) {
        stepBody = `
          <div class="yd-sunday-box">
            <div class="yd-card-head">
              <div class="yd-label yd-accent-text">STEP 2 OF 4 · PICK TOP 3 ANCHORS</div>
              <span class="yd-pill ${fixedCount <= 3 && fixedCount > 0 ? 'yd-pill-good' : 'yd-pill-muted'}">${fixedCount}/3 fixed</span>
            </div>
            <div class="yd-caption yd-muted">Tap the 1–3 tasks that genuinely move the needle this week so everything else stays quiet.</div>
            <div class="yd-sunday-list">
              ${activeTasks.length === 0 ? `<div class="yd-caption yd-muted">All tasks clear! Enjoy the breathing room.</div>` : activeTasks.slice(0, 8).map((t) => `
                <button type="button" class="yd-sunday-pick ${t.fixed ? 'is-picked' : ''}" data-action="sunday-toggle-fixed" data-id="${esc(t.id)}" data-step="2">
                  <span class="yd-checkbox ${t.fixed ? 'is-checked' : ''}">${t.fixed ? pixelIcon('check', 12) : ''}</span>
                  <div class="yd-grow" style="text-align:left;">
                    <div class="yd-due-title">${esc(t.title)}</div>
                    <div class="yd-caption yd-muted">${esc(t.dueDate || 'No date')}${t.subject ? ` · ${esc(t.subject)}` : ''}</div>
                  </div>
                  <span class="yd-tag-mini">${t.fixed ? 'ANCHOR' : 'FLEX'}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="sunday-step" data-step="1">← Back</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="sunday-step" data-step="3">Next: Money Check →</button>
          </div>
        `;
      } else if (step === 3) {
        stepBody = `
          <div class="yd-sunday-box">
            <div class="yd-label yd-accent-text">STEP 3 OF 4 · CALM MONEY CHECK</div>
            <div class="yd-caption yd-muted">A 30-second wallet glance prevents mid-week surprises.</div>
            <div class="yd-sunday-stats">
              <div class="yd-win-tile">
                <div class="yd-label yd-muted">MONTHLY NET</div>
                <div class="yd-win-val yd-money yd-good">${esc(fmtMoney(fin.netCashflow || 0, cur))}</div>
                <div class="yd-caption yd-muted">${Math.round(fin.savingsRate || 0)}% savings pace</div>
              </div>
              <div class="yd-win-tile">
                <div class="yd-label yd-muted">IMPULSE PAUSE</div>
                <div class="yd-win-val">${waitingItems.length}</div>
                <div class="yd-caption yd-muted">${waitingItems.length ? 'items cooling off' : 'zero pending wants'}</div>
              </div>
            </div>
            ${hotBudgets.length ? `
              <div class="yd-caption yd-warn">Heads up: ${hotBudgets.map((b) => `${esc(b.category)} (${Math.round(b.pct)}%)`).join(', ')} nearing monthly limit.</div>
            ` : `<div class="yd-caption yd-good">All monthly budget meters are comfortably in range!</div>`}
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="sunday-step" data-step="2">← Back</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="sunday-step" data-step="4">Next: Weekly Intention →</button>
          </div>
        `;
      } else {
        stepBody = `
          <div class="yd-sunday-box">
            <div class="yd-label yd-accent-text">STEP 4 OF 4 · ONE WEEKLY FOCUS GOAL</div>
            <div class="yd-caption yd-muted">Star ONE "Trying To Be Better" habit to protect gently this week.</div>
            <div class="yd-sunday-list">
              ${habits.length === 0 ? `<div class="yd-caption yd-muted">No personal goals yet — you can add one anytime on Today!</div>` : habits.map((h) => `
                <button type="button" class="yd-sunday-pick ${h.weeklyFocus ? 'is-picked' : ''}" data-action="sunday-pick-focus" data-id="${esc(h.id)}">
                  <span class="yd-accent-text" style="font-size:16px;">${h.weeklyFocus ? '★' : '☆'}</span>
                  <div class="yd-grow" style="text-align:left;">
                    <div class="yd-due-title">${esc(h.title)}</div>
                    ${h.why ? `<div class="yd-caption yd-muted">${esc(h.why)}</div>` : ''}
                  </div>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="sunday-step" data-step="3">← Back</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="sunday-complete">Complete Sunday Reset ✓</button>
          </div>
        `;
      }

      body = `<div class="yd-form-stack">${stepNav}${stepBody}</div>`;
    } else if (type === 'add-preset') {
      const cur = state.settings?.currency || '₱';
      title = 'Add 1-Tap Expense Preset';
      body = `
        <form class="yd-form-stack" data-form="save-preset">
          <div class="yd-caption yd-muted">Create a 1-tap button for something you buy often (e.g. Trike, Iced Coffee, Printing).</div>
          <input class="yd-input" id="yd-preset-label" type="text" name="label" placeholder="Button label (e.g. Jeep / LRT)" required/>
          <div class="yd-form-row">
            <input class="yd-input" type="number" step="1" min="1" name="amount" placeholder="Amount (${esc(cur)})" required/>
            <select class="yd-select" name="category">
              ${['Food', 'Commute', 'School', 'Org', 'Personal', 'Other'].map((c) => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Add Preset</button>
          </div>
        </form>
      `;
    } else if (type === 'share-block') {
      const schedList = state.academics?.schedule || [];
      const curSem = (state.academics?.semesters || []).find((s) => s.id === state.academics?.activeSemesterId);
      const blockLabel = curSem?.name ? `${curSem.name} Block` : 'My Class Block';
      const code = encodeScheduleBlock(schedList, blockLabel);
      const qrSvg = renderQrSvg(code, { size: 176, label: 'Blockmate Schedule Share QR Code' });
      title = 'Share Block Schedule (Offline)';
      body = `
        <div class="yd-form-stack">
          <div class="yd-caption yd-muted">
            <strong>Privacy-safe:</strong> exports <strong>ONLY your ${schedList.length} class schedules</strong> — zero grades, zero money, zero personal notes.
          </div>
          ${qrSvg ? `
            <div class="yd-qr-card">
              ${qrSvg}
              <div class="yd-caption yd-muted">Scan with a blockmate's camera or copy the code below</div>
            </div>
          ` : ''}
          <label class="yd-label yd-muted">YOUR BLOCKMATE SHARE CODE</label>
          <textarea class="yd-textarea yd-mono" id="yd-block-code-out" rows="3" readonly>${esc(code)}</textarea>
          <div class="yd-row-gap yd-wrap">
            <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="copy-schedule-block">Copy Share Code</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="download-schedule-block">Download .json</button>
          </div>

          <hr style="border:none;border-top:1px solid var(--border);margin:6px 0;"/>

          <form class="yd-form-stack" data-form="import-schedule-block">
            <label class="yd-label yd-muted">IMPORT FROM A BLOCKMATE</label>
            <textarea class="yd-textarea yd-mono" name="raw" rows="3" placeholder="Paste YJD-SCHED1.... code or class schedule JSON here" required></textarea>
            <select class="yd-select" name="mode">
              <option value="append">Append to my current schedule (safe)</option>
              <option value="replace">Replace my current schedule</option>
            </select>
            <div class="yd-modal-foot">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Close</button>
              <button type="submit" class="yd-btn yd-btn-accent">Import Classes</button>
            </div>
          </form>
        </div>
      `;
    } else if (type === 'block-sheet') {
      const existing = payload.id ? (state.academics?.timeBlocks || []).find((b) => b.id === payload.id) : null;
      const defaultStart = existing?.start || payload.start || '14:00';
      const startM = sectoParseMins(defaultStart) ?? 14 * 60;
      const defaultEnd = existing?.end || payload.end || sectoFmtHHMM(Math.min(23 * 60 + 45, startM + 60));
      const dayVal = existing?.day || payload.day || 'Daily';
      const tagVal = existing?.tag || 'Focus';
      const colorVal = existing?.color || SUBJECT_COLORS[4];
      title = existing ? 'Edit Time Block' : 'Add Sectograph Time Block';
      body = `
        <form class="yd-form-stack" data-form="save-block">
          <input type="hidden" name="id" value="${esc(existing?.id || '')}"/>
          <input class="yd-input" id="yd-block-title" type="text" name="title" value="${esc(existing?.title || '')}" placeholder="e.g. Deep Study · MATH 014, Lunch, Gym, Wind-Down" required/>
          <div class="yd-form-row">
            <select class="yd-select" name="day">
              ${['Daily', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<option value="${d}" ${dayVal === d ? 'selected' : ''}>${d === 'Daily' ? 'Daily (Every Day)' : d}</option>`).join('')}
            </select>
            <select class="yd-select" name="tag">
              ${['Focus', 'Routine', 'Break', 'Plan', 'Org', 'Errand'].map((tg) => `<option value="${tg}" ${tagVal === tg ? 'selected' : ''}>${tg}</option>`).join('')}
            </select>
          </div>
          <div class="yd-form-row">
            <label class="yd-field-lbl"><span class="yd-label yd-muted">START</span><input class="yd-input" id="yd-block-start" type="time" name="start" value="${esc(defaultStart)}" required/></label>
            <label class="yd-field-lbl"><span class="yd-label yd-muted">END</span><input class="yd-input" id="yd-block-end" type="time" name="end" value="${esc(defaultEnd)}" required/></label>
          </div>
          <div class="yd-row-gap yd-wrap">
            <span class="yd-label yd-muted">QUICK LENGTH</span>
            ${[30, 45, 60, 90, 120].map((m) => `<button type="button" class="yd-chip yd-chip-xs" data-action="block-dur-chip" data-mins="${m}">${m >= 60 ? `${m / 60}h` : `${m}m`}</button>`).join('')}
          </div>
          <div class="yd-row-gap yd-wrap" style="align-items:center;">
            <span class="yd-label yd-muted">SECTOR COLOR</span>
            <select class="yd-select yd-grow" name="color">
              ${SUBJECT_COLORS.map((col, idx) => `<option value="${col}" ${colorVal === col ? 'selected' : ''}>Palette ${idx + 1} (${col})</option>`).join('')}
            </select>
          </div>
          <input class="yd-input" type="text" name="note" value="${esc(existing?.note || '')}" placeholder="Optional note (what you want to focus on)"/>
          <div class="yd-modal-foot">
            ${existing ? `<button type="button" class="yd-btn yd-btn-bad" data-action="delete-block" data-id="${esc(existing.id)}">Delete</button>` : '<span></span>'}
            <div class="yd-row-gap">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">${existing ? 'Save Block' : 'Place on Dial'}</button>
            </div>
          </div>
        </form>
      `;
    } else if (type === 'pairing-qr') {
      const code = payload.code || '';
      const qrSvg = renderQrSvg(code, { size: 204, label: 'Device Pairing QR Code' });
      title = 'Scan to Pair Another Device';
      body = `
        <div class="yd-form-stack">
          <div class="yd-caption yd-muted">
            Point your Android phone camera at this QR code (or copy below), then paste it inside <strong>You → Account &amp; Sync → Paste Pairing Code</strong>!
          </div>
          ${qrSvg ? `<div class="yd-qr-card">${qrSvg}<div class="yd-caption yd-muted">Pure-offline QR · Zero cloud relay</div></div>` : ''}
          <textarea class="yd-textarea yd-mono" id="yd-pairing-code-out" rows="3" readonly>${esc(code)}</textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Done</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="copy-pairing">Copy Pairing Code</button>
          </div>
        </div>
      `;
    } else if (type === 'paste-pairing') {
      title = 'Paste 1-Tap Device Pairing Code';
      body = `
        <form class="yd-form-stack" data-form="save-pairing">
          <div class="yd-caption yd-muted">Paste the pairing code copied from your other Windows PC or Android phone.</div>
          <textarea class="yd-textarea yd-mono" name="raw" rows="4" placeholder="YUJIN-PAIR:..." required></textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Load Pairing Code</button>
          </div>
        </form>
      `;
    } else if (type === 'transfer-code') {
      const code = payload.code || encodeDeskTransferCode(state);
      const qrSvg = code.length <= 1940 ? renderQrSvg(code, { size: 196, label: 'Instant Desk Transfer QR Code' }) : '';
      const kb = (code.length / 1024).toFixed(1);
      title = 'Instant Desk Transfer Code';
      body = `
        <div class="yd-form-stack">
          <div class="yd-caption yd-muted">
            Copy this compact snapshot code and paste it in <strong>You → Account &amp; Sync → Paste &amp; Smart Merge</strong> on your other device. Both devices' tasks, habits, moods, and expenses merge cleanly with zero overwrites!
          </div>
          ${qrSvg ? `
            <div class="yd-qr-card">${qrSvg}<div class="yd-caption yd-muted">Scannable offline QR (${code.length} bytes)</div></div>
          ` : `
            <div class="yd-caption yd-muted" style="padding:8px 10px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);">
              Full desk snapshot is <strong>${kb} KB</strong> (too dense for a single QR code) — tap <strong>Copy Transfer Code</strong> below or use <strong>Pairing QR + Google Drive Smart Sync</strong>!
            </div>
          `}
          <textarea class="yd-textarea yd-mono" id="yd-transfer-code-out" rows="4" readonly>${esc(code)}</textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Done</button>
            <button type="button" class="yd-btn yd-btn-accent" data-action="copy-transfer-modal-btn">Copy Transfer Code</button>
          </div>
        </div>
      `;
    } else if (type === 'paste-transfer') {
      title = 'Paste & Smart Merge Device Transfer';
      body = `
        <form class="yd-form-stack" data-form="merge-transfer-code">
          <div class="yd-caption yd-muted">
            Paste a <code>YJD-DESK1.</code> code from your Windows PC, Android phone, or Web browser. Your existing data here is preserved and combined cleanly!
          </div>
          <textarea class="yd-textarea yd-mono" id="yd-transfer-code-in" name="raw" rows="5" placeholder="YJD-DESK1...." required></textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Smart Merge Desk</button>
          </div>
        </form>
      `;
    } else if (type === 'command-palette') {
      title = 'Command Palette';
      body = `
        <div class="yd-cmd-wrap">
          <div class="yd-cmd-input-row">
            <span class="yd-muted">${pixelIcon('search', 16)}</span>
            <input class="yd-cmd-input" id="yd-cmd-input" type="text" value="${esc(ui.cmdQuery || '')}"
                   placeholder="Try: 'log 85 jeep', 'focus 25', 'quiz MATH 014 fri', 'brown noise', 'grades'…"
                   autocomplete="off" spellcheck="false"/>
          </div>
          <div class="yd-cmd-list" id="yd-cmd-list" role="listbox"></div>
          <div class="yd-cmd-foot yd-caption yd-muted">
            <span><strong>↑↓</strong> navigate · <strong>Enter</strong> run · <strong>Esc</strong> close</span>
            <span>Smart log: <code>log 75 coffee</code></span>
          </div>
        </div>
      `;
    } else if (type === 'confirm-action') {
      title = payload.title || 'Confirm Action';
      body = `
        <div class="yd-form-stack">
          <div class="yd-caption yd-muted">${esc(payload.message || 'Are you sure?')}</div>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="button" class="yd-btn yd-btn-bad" data-action="confirm-ok">${esc(payload.confirmLabel || 'Delete')}</button>
          </div>
        </div>
      `;
    }

    modalHostEl.innerHTML = `
      <div class="yd-scrim">
        <div class="yd-sheet yd-notch ${type === 'command-palette' ? 'yd-sheet-cmd' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="yd-sheet-grab" title="Swipe down to dismiss"></div>
          <div class="yd-card-head" style="margin-bottom:12px;">
            <h2 class="yd-hero-title">${esc(title)}</h2>
            <button type="button" class="yd-icon-btn" data-action="close-modal" aria-label="Close">×</button>
          </div>
          ${body}
        </div>
      </div>
    `;

    // Wire tactile swipe-down-to-dismiss on mobile bottom sheets!
    const sheetEl = modalHostEl.querySelector('.yd-sheet');
    const grabEl = modalHostEl.querySelector('.yd-sheet-grab');
    if (sheetEl && grabEl) {
      let swY0 = null;
      let swDy = 0;
      const onSwStart = (ev) => {
        if (ev.button !== undefined && ev.button !== 0) return;
        swY0 = ev.clientY;
        swDy = 0;
        sheetEl.style.transition = 'none';
        try { grabEl.setPointerCapture(ev.pointerId); } catch (_) {}
      };
      const onSwMove = (ev) => {
        if (swY0 === null) return;
        swDy = Math.max(0, ev.clientY - swY0);
        sheetEl.style.transform = `translateY(${swDy}px)`;
      };
      const onSwEnd = () => {
        if (swY0 === null) return;
        swY0 = null;
        sheetEl.style.transition = '';
        if (swDy > 72) {
          sound.click();
          closeModal();
        } else {
          sheetEl.style.transform = '';
        }
      };
      grabEl.addEventListener('pointerdown', onSwStart);
      grabEl.addEventListener('pointermove', onSwMove);
      grabEl.addEventListener('pointerup', onSwEnd);
      grabEl.addEventListener('pointercancel', onSwEnd);
    }

    if (type === 'add-doc') modalHostEl.querySelector('#yd-doc-name')?.focus();
    if (type === 'habit-sheet') modalHostEl.querySelector('#yd-habit-title')?.focus();
    if (type === 'add-preset') modalHostEl.querySelector('#yd-preset-label')?.focus();
    if (type === 'block-sheet') modalHostEl.querySelector('#yd-block-title')?.focus();
    if (type === 'command-palette') wireCommandPalette();

    // Wire live Rust natural-language quick-add preview
    if (type === 'quick-add') {
      const inp = modalHostEl.querySelector('#yd-quick-raw');
      const ticket = modalHostEl.querySelector('#yd-quick-ticket');
      const dateInp = modalHostEl.querySelector('#yd-quick-date');
      const kindSel = modalHostEl.querySelector('#yd-quick-kind');
      const ctxInp = modalHostEl.querySelector('#yd-quick-ctx');
      const buckSel = modalHostEl.querySelector('#yd-quick-bucket');
      const knownCodes = [...new Set([
        ...(state.academics?.schedule || []).map((c) => c.code),
        ...(state.academics?.semesters || []).flatMap((s) => (s.subjects || []).map((x) => x.code)),
      ].filter(Boolean))];

      inp?.focus();
      inp?.addEventListener('input', () => {
        const parsed = parseQuickDeadline(inp.value, knownCodes);
        ui.quickDraft = parsed;
        if (parsed.dueDate) dateInp.value = parsed.dueDate;
        if (parsed.kind) kindSel.value = parsed.kind;
        if (parsed.subject) ctxInp.value = parsed.subject;
        if (parsed.bucket) buckSel.value = parsed.bucket;
        ticket.innerHTML = `
          <div class="yd-ticket-stub ${parsed.dueDate ? 'is-ready' : ''}"><span class="yd-label">${esc(parsed.dueWord || 'DAY ?')}</span></div>
          <div class="yd-ticket-main">
            <div class="yd-due-title">${esc(parsed.title || 'Name your deadline...')}</div>
            <div class="yd-caption yd-muted">${esc(parsed.subject || (parsed.bucket === 'org' ? 'Org / Work' : 'General'))} · ${esc(parsed.kind || 'Assignment')}</div>
          </div>
        `;
      });
    }
  }

  // ---- Tactile Press Handler (`data-press`) ----
  let pressedEl = null;
  let pressTimer = null;
  function clearPress() {
    clearTimeout(pressTimer);
    if (pressedEl) {
      pressedEl.removeAttribute('data-press');
      pressedEl = null;
    }
  }
  rootEl.addEventListener('pointerdown', (e) => {
    sound.unlockAudio();
    const target = e.target.closest('button, .yd-glance-tile, .yd-theme-tile, .yd-class-row, .yd-track-card');
    if (!target) return;
    clearPress();
    pressedEl = target;
    target.setAttribute('data-press', 'true');
    pressTimer = setTimeout(clearPress, 1200);
  });
  window.addEventListener('pointerup', clearPress, { passive: true });
  window.addEventListener('pointercancel', clearPress, { passive: true });
  window.addEventListener('scroll', clearPress, { passive: true });

  function navigate(tab, sub = null) {
    if (!TAB_ORDER.includes(tab)) return;
    const prevIdx = TAB_ORDER.indexOf(ui.tab);
    const nextIdx = TAB_ORDER.indexOf(tab);
    if (prevIdx !== nextIdx) {
      ui.slideDir = nextIdx > prevIdx ? 'right' : 'left';
      sound.tab();
    }
    ui.tab = tab;
    if (sub) {
      if (tab === 'tasks') ui.tasksSub = sub;
      if (tab === 'finance') ui.finSub = sub;
      if (tab === 'notes') ui.notesSub = sub;
      if (tab === 'desk') ui.deskSub = sub;
    }
    renderView();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function rollThemeDice() {
    const patterns = ['dots', 'grid', 'plus', 'checks', 'stars'];
    const corners = ['pixel', 'round', 'sharp'];
    const cards = ['filled', 'tinted'];
    const names = ['Midnight Espresso', 'Amber Rain', 'Velvet Matcha', 'Golden Hour', 'Quiet Neon', 'Paper Lantern'];
    state.theme.id = 'custom';
    state.theme.accentHue = Math.floor(Math.random() * 360);
    state.theme.lightness = Math.random() > 0.3 ? (6 + Math.floor(Math.random() * 14)) : (82 + Math.floor(Math.random() * 12));
    state.theme.pattern = patterns[Math.floor(Math.random() * patterns.length)];
    state.theme.corners = corners[Math.floor(Math.random() * corners.length)];
    state.theme.cardStyle = cards[Math.floor(Math.random() * cards.length)];
    state.theme.name = names[Math.floor(Math.random() * names.length)];
    sound.lamp();
    applyTheme(state.theme);
    persist({ resyncReminders: false });
    renderView();
    showToast(`Rolled "${state.theme.name}" — contrast verified!`);
  }

  function triggerStampDone(taskId) {
    if (ui.stampingTaskId) return;
    const task = (state.academics?.tasks || []).find((t) => t.id === taskId);
    if (!task) return;

    ui.stampingTaskId = taskId;
    sound.stamp();
    renderView();

    setTimeout(() => {
      task.done = true;
      ui.stampingTaskId = null;
      ui.undoTask = { id: task.id, title: task.title };
      state.doneHistory = [
        { id: uid('dh'), title: task.title, context: task.context || '', doneDate: todayISO(0) },
        ...(state.doneHistory || []).slice(0, 29),
      ];
      persist();
      renderView();

      clearTimeout(ui.undoTimer);
      ui.undoTimer = setTimeout(() => {
        ui.undoTask = null;
        renderView();
      }, 5000);
    }, 640);
  }

  function buildCommandItems(rawQuery) {
    const q = String(rawQuery || '').trim();
    const low = q.toLowerCase();
    const items = [];
    const cur = state.settings?.currency || '₱';

    // 1. Smart Natural-Language Expense: "log 85 jeep" / "spend 120 iced coffee" / "₱95 lunch"
    const expMatch = q.match(/^(?:log|spend|spent|expense|paid|₱|\$)\s*[₱$]?\s*(\d+(?:\.\d+)?)\s*(.*)$/i);
    if (expMatch && Number(expMatch[1]) > 0) {
      const amt = Number(expMatch[1]);
      const rest = (expMatch[2] || 'Quick expense').trim();
      const cat = /jeep|lrt|mrt|grab|trike|bus|fare|commute/i.test(rest)
        ? 'Commute'
        : (/print|book|paper|school|pen|tuition|lab/i.test(rest)
            ? 'School'
            : (/org|club|fee/i.test(rest) ? 'Org' : 'Food'));
      items.push({
        group: 'SMART ACTION',
        title: `Log expense: ${fmtMoney(amt, cur)} — ${rest}`,
        meta: `${cat} · Today (with 5s Undo)`,
        run: () => {
          const txId = uid('tx');
          const txObj = { id: txId, type: 'expense', amount: amt, category: cat, date: todayISO(0), note: rest };
          state.finance.transactions.unshift(txObj);
          closeModal();
          sound.coin();
          persist({ resyncReminders: false });
          renderView();
          showToast(`Logged ${fmtMoney(amt, cur)} (${rest})`, {
            actionLabel: 'Undo',
            duration: 5000,
            onAction: () => {
              state.finance.transactions = state.finance.transactions.filter((x) => x.id !== txId);
              persist({ resyncReminders: false });
              renderView();
              showToast('Undid quick expense');
            },
          });
        },
      });
    }

    // 2. Smart Focus Timer: "focus 25" / "timer 45 math" / "pomodoro 15"
    const focMatch = q.match(/^(?:focus|timer|sprint|pomodoro)\s+(\d{1,3})(?:\s*m(?:in)?s?)?(?:\s+(.+))?$/i);
    if (focMatch) {
      const mins = Math.max(1, Math.min(180, Number(focMatch[1])));
      const lbl = (focMatch[2] || `Focus ${mins}m`).trim();
      items.push({
        group: 'SMART ACTION',
        title: `Start ${mins}-minute Focus Sprint`,
        meta: lbl,
        run: () => {
          closeModal();
          startFocusTimer(mins, lbl);
        },
      });
    }

    // 3. Smart Natural-Language Quick Deadline via Rust engine!
    if (q.length >= 4 && !expMatch && !focMatch && /\b(quiz|exam|lab|paper|due|project|assignment|submit|mon|tue|wed|thu|fri|sat|sun|tom|bukas|today)\b/i.test(q)) {
      const knownCodes = [...new Set([
        ...(state.academics?.schedule || []).map((c) => c.code),
        ...(state.academics?.semesters || []).flatMap((s) => (s.subjects || []).map((x) => x.code)),
      ].filter(Boolean))];
      const parsed = parseQuickDeadline(q, knownCodes);
      if (parsed?.title) {
        items.push({
          group: 'SMART ACTION',
          title: `Add due: ${parsed.title}`,
          meta: `${parsed.kind || 'Assignment'}${parsed.subject ? ` · ${parsed.subject}` : ''} · Due ${parsed.dueDate || todayISO(1)}`,
          run: () => {
            state.academics.tasks.unshift({
              id: uid('t'),
              bucket: 'academic',
              title: parsed.title,
              context: parsed.subject || '',
              kind: parsed.kind || 'Assignment',
              dueDate: parsed.dueDate || todayISO(1),
              fixed: false,
              effortMins: 30,
              batchTag: '',
              pinned: false,
              done: false,
            });
            closeModal();
            sound.stamp();
            persist();
            renderView();
            showToast(`Added "${parsed.title}"!`);
          },
        });
      }
    }

    // 4. Static Core Commands (Nav, Tools, Lighting, Music, Noise)
    const staticCmds = [
      { group: 'QUICK CREATE', title: 'Add Quick Deadline', meta: 'Natural-language due parser', kw: 'add task due deadline homework', run: () => { closeModal(); openModal('quick-add', {}); } },
      { group: 'QUICK CREATE', title: 'Add Sectograph Time Block', meta: 'Paint a block onto today’s clock', kw: 'time block sectograph schedule', run: () => { closeModal(); openModal('block-sheet', { day: ui.sectoDay || 'Daily', start: '14:00' }); } },
      { group: 'QUICK CREATE', title: 'Start 25m Focus Sprint', meta: 'Persistent focus bar across all tabs', kw: 'focus timer pomodoro sprint', run: () => { closeModal(); startFocusTimer(25, 'Deep Focus'); } },
      { group: 'QUICK CREATE', title: 'Toggle Low-Battery Day Mode', meta: state.settings?.lowBatteryMode ? 'Currently ON → show full desk' : 'Focus on top 2 essentials only', kw: 'low battery tired stressed calm', run: () => { closeModal(); state.settings.lowBatteryMode = !state.settings.lowBatteryMode; sound.tab(); persist({ resyncReminders: false }); renderView(); showToast(state.settings.lowBatteryMode ? 'Low-Battery Mode ON' : 'Full desk restored'); } },
      { group: 'QUICK CREATE', title: 'Open 5-Minute Sunday Reset', meta: '4-step weekly calm planning ritual', kw: 'sunday reset weekly review', run: () => { closeModal(); openModal('sunday-reset', { step: 1 }); } },
      { group: 'QUICK CREATE', title: 'Smart Sync Now', meta: 'Conflict-free cross-device merge', kw: 'sync cloud google drive github supabase', run: () => { closeModal(); rootEl.querySelector('[data-action="sync-pill-click"]')?.click(); } },
      { group: 'NAVIGATE', title: 'Go to Today', meta: 'Sectograph, Due Soon, Mood & Small Wins', kw: 'today home dashboard sectograph', run: () => { closeModal(); navigate('today'); } },
      { group: 'NAVIGATE', title: 'Go to Schedule', meta: 'Day & Pixel Week grid + Share Block', kw: 'schedule timetable classes', run: () => { closeModal(); navigate('schedule'); } },
      { group: 'NAVIGATE', title: 'Go to Grades & GWA', meta: 'PUP 1.00–5.00, Summer 2–6u, What Do I Need?', kw: 'grades gwa gpa target summer', run: () => { closeModal(); navigate('grades'); } },
      { group: 'NAVIGATE', title: 'Go to Tasks & Applications', meta: 'Priority queue, Split & Batch, Docs & Tips', kw: 'tasks applications docs tips', run: () => { closeModal(); navigate('tasks'); } },
      { group: 'NAVIGATE', title: 'Go to Money & Vault', meta: '1-Tap Expenses, 48h Waitlist, Budgets & Investments', kw: 'money finance budget expenses savings', run: () => { closeModal(); navigate('finance'); } },
      { group: 'NAVIGATE', title: 'Go to Notes, Journal & Better Me', meta: 'Tagged notes, 3-line journal & habit tracker', kw: 'notes journal mood habits growth', run: () => { closeModal(); navigate('notes'); } },
      { group: 'NAVIGATE', title: 'Go to You (Account, Sign-In & Settings)', meta: 'Profile, Google Calendar, Sync, QR, Themes & Audio', kw: 'you account settings profile sign in google calendar sync preferences', run: () => { closeModal(); navigate('desk', 'account'); } },
      { group: 'THEME & AUDIO', title: 'Roll Theme Dice', meta: 'Generate a fresh WCAG-checked desk room', kw: 'theme dice random color palette', run: () => { closeModal(); rollThemeDice(); } },
      { group: 'THEME & AUDIO', title: 'Lighting: Golden Sunset', meta: 'Switch desk sky & window lighting', kw: 'sunset dusk lighting time of day', run: () => { closeModal(); state.settings.timeOverride = 'sunset'; sound.lamp(); applyTheme(state.theme); persist({ resyncReminders: false }); renderView(); } },
      { group: 'THEME & AUDIO', title: 'Lighting: Midnight', meta: 'Cozy night lamp ambiance', kw: 'midnight dark night lighting', run: () => { closeModal(); state.settings.timeOverride = 'midnight'; sound.lamp(); applyTheme(state.theme); persist({ resyncReminders: false }); renderView(); } },
      { group: 'THEME & AUDIO', title: 'Lighting: Morning Sunlight', meta: 'Crisp sunrise window rays', kw: 'morning daylight sun lighting', run: () => { closeModal(); state.settings.timeOverride = 'morning'; sound.lamp(); applyTheme(state.theme); persist({ resyncReminders: false }); renderView(); } },
    ];

    for (const tr of MUSIC_TRACKS) {
      staticCmds.push({
        group: 'MUSIC & NOISE',
        title: tr.id === 'off' ? 'Pause Desk Music' : `Play Music: ${tr.label}`,
        meta: tr.mood || 'Zero-crackle offline synth',
        kw: `music play audio ${tr.label} ${tr.short} ${tr.mood || ''}`,
        run: () => {
          closeModal();
          state.settings.ambience = tr.id;
          configureSound();
          persist({ resyncReminders: false });
          if (ui.tab === 'desk' && ui.deskSub === 'motion') renderView();
          showToast(tr.id === 'off' ? 'Desk music paused' : `Now playing: ${tr.label}`);
        },
      });
    }
    for (const nc of NOISE_COLORS) {
      staticCmds.push({
        group: 'MUSIC & NOISE',
        title: nc.id === 'off' ? 'Turn Off Color Noise' : `Color Noise: ${nc.label}`,
        meta: nc.tagline || 'Calibrated study noise',
        kw: `noise ${nc.label} ${nc.short} ${nc.tagline || ''}`,
        run: () => {
          closeModal();
          state.settings.noiseColor = nc.id;
          configureSound();
          persist({ resyncReminders: false });
          if (ui.tab === 'desk' && ui.deskSub === 'motion') renderView();
          showToast(nc.id === 'off' ? 'Color noise turned off' : `Color noise: ${nc.label}`);
        },
      });
    }

    // 5. Live Search Across Your Own Tasks, Notes & Classes when typing!
    if (low.length >= 2) {
      for (const t of (state.academics?.tasks || [])) {
        if (t.done) continue;
        if (`${t.title} ${t.context || ''}`.toLowerCase().includes(low)) {
          items.push({
            group: 'YOUR TASKS',
            title: t.title,
            meta: `${t.context || t.kind || 'Task'} · Due ${t.dueDate || ''}`,
            run: () => { closeModal(); navigate('tasks', 'priority'); },
          });
        }
      }
      for (const n of (state.notes?.items || [])) {
        if (`${n.title} ${n.subject || ''} ${(n.tags || []).join(' ')}`.toLowerCase().includes(low)) {
          items.push({
            group: 'YOUR NOTES',
            title: n.title,
            meta: `${n.subject || 'Note'} ${(n.tags || []).map((x) => `#${x}`).join(' ')}`,
            run: () => { closeModal(); navigate('notes', 'notes'); openModal('note-sheet', { id: n.id }); },
          });
        }
      }
      for (const c of (state.academics?.schedule || [])) {
        if (`${c.code} ${c.title} ${c.room || ''}`.toLowerCase().includes(low)) {
          items.push({
            group: 'YOUR CLASSES',
            title: `${c.code} — ${c.title}`,
            meta: `${c.day} ${c.start}–${c.end} · ${c.room || c.mode}`,
            run: () => { closeModal(); navigate('schedule'); openModal('class-sheet', { id: c.id }); },
          });
        }
      }
    }

    const filteredStatic = low
      ? staticCmds.filter((c) => `${c.title} ${c.meta} ${c.kw}`.toLowerCase().includes(low))
      : staticCmds.slice(0, 12);

    return [...items, ...filteredStatic].slice(0, 14);
  }

  function wireCommandPalette() {
    const inp = modalHostEl.querySelector('#yd-cmd-input');
    const listEl = modalHostEl.querySelector('#yd-cmd-list');
    if (!inp || !listEl) return;
    let currentItems = [];
    ui.cmdIdx = 0;

    const renderList = () => {
      currentItems = buildCommandItems(inp.value);
      ui.cmdQuery = inp.value;
      if (ui.cmdIdx >= currentItems.length) ui.cmdIdx = 0;
      if (!currentItems.length) {
        listEl.innerHTML = `<div class="yd-caption yd-muted" style="padding:16px;text-align:center;">No match — try <code>log 85 jeep</code>, <code>focus 25</code>, or <code>you</code>.</div>`;
        return;
      }
      let lastGroup = '';
      listEl.innerHTML = currentItems.map((it, idx) => {
        const grp = it.group !== lastGroup ? `<div class="yd-cmd-group yd-label yd-muted">${esc(it.group)}</div>` : '';
        lastGroup = it.group;
        return `${grp}<button type="button" class="yd-cmd-item ${idx === ui.cmdIdx ? 'is-active' : ''}" data-cmd-idx="${idx}" role="option" aria-selected="${idx === ui.cmdIdx}">
          <div class="yd-grow" style="text-align:left;min-width:0;">
            <div class="yd-due-title yd-ellipsis">${esc(it.title)}</div>
            <div class="yd-caption yd-muted yd-ellipsis">${esc(it.meta || '')}</div>
          </div>
          <span class="yd-cmd-enter">↵</span>
        </button>`;
      }).join('');
    };

    renderList();
    inp.focus();
    inp.select();

    inp.addEventListener('input', () => {
      ui.cmdIdx = 0;
      renderList();
    });
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (currentItems.length) {
          ui.cmdIdx = (ui.cmdIdx + 1) % currentItems.length;
          renderList();
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (currentItems.length) {
          ui.cmdIdx = (ui.cmdIdx - 1 + currentItems.length) % currentItems.length;
          renderList();
        }
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        const chosen = currentItems[ui.cmdIdx];
        if (chosen?.run) chosen.run();
      }
    });
    listEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cmd-idx]');
      if (!btn) return;
      const chosen = currentItems[Number(btn.dataset.cmdIdx)];
      if (chosen?.run) chosen.run();
    });
  }

  function runFocusInterval() {
    clearInterval(ui.timerHandle);
    ui.timerHandle = setInterval(() => {
      ui.timerSecs -= 1;
      if (ui.timerSecs <= 0) {
        clearInterval(ui.timerHandle);
        ui.timerRunning = false;
        ui.timerPaused = false;
        ui.timerSecs = 0;
        updateTimerChip();
        sound.celebrate();
        sendOutsideNotification('Sprint Complete!', `Finished: ${ui.timerLabel || 'Focus Sprint'}.`, {
          onInAppBanner: (t, b) => showToast(`🔔 ${t} ${b}`),
        });
        if (ui.tab === 'tasks' && ui.tasksSub === 'tips') renderView();
        return;
      }
      updateTimerChip();
      const rd = viewEl.querySelector('.yd-timer-readout');
      if (rd) {
        const m = Math.floor(ui.timerSecs / 60);
        const s = ui.timerSecs % 60;
        rd.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      }
    }, 1000);
  }

  function startFocusTimer(mins, label = 'Focus Sprint') {
    clearInterval(ui.timerHandle);
    const safeMins = Math.max(1, Number(mins || 25));
    ui.timerSecs = safeMins * 60;
    ui.timerTotalSecs = safeMins * 60;
    ui.timerLabel = String(label || 'Focus Sprint').trim();
    ui.timerRunning = true;
    ui.timerPaused = false;
    sound.lamp();
    updateFloatingDock();
    updateTimerChip();
    showToast(`Focus sprint started: ${safeMins}m · ${ui.timerLabel}`);
    runFocusInterval();
    if (ui.tab === 'tasks') renderView();
  }

  function toggleFocusTimer() {
    if (!ui.timerRunning && !ui.timerPaused) return;
    if (ui.timerPaused) {
      ui.timerPaused = false;
      ui.timerRunning = true;
      runFocusInterval();
      sound.click();
      showToast('Resumed Focus Sprint');
    } else {
      clearInterval(ui.timerHandle);
      ui.timerPaused = true;
      ui.timerRunning = false;
      sound.click();
      showToast('Paused Focus Sprint');
    }
    updateFloatingDock();
    updateTimerChip();
  }

  function addFocusTimerMins(deltaMins = 5) {
    if (!ui.timerRunning && !ui.timerPaused) return;
    ui.timerSecs += deltaMins * 60;
    ui.timerTotalSecs = Math.max(ui.timerTotalSecs, ui.timerSecs);
    sound.click();
    updateTimerChip();
    showToast(`Extended sprint by +${deltaMins}m`);
  }

  function downloadTextFile(filename, mime, text) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---- Primary Delegated Click Dispatcher ----
  rootEl.addEventListener('click', async (e) => {
    if (e.target.classList?.contains('yd-scrim')) {
      closeModal();
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    sound.unlockAudio();
    const action = btn.dataset.action;

    if (action === 'nav') {
      navigate(btn.dataset.tab, btn.dataset.sub || null);
    } else if (action === 'close-modal') {
      sound.click();
      closeModal();
    } else if (action === 'confirm-ok') {
      const fn = ui.modal?.payload?.onConfirm;
      closeModal();
      if (typeof fn === 'function') fn();
    } else if (action === 'cycle-tod') {
      sound.tab();
      cycleTimeOfDay();
    } else if (action === 'set-tod') {
      state.settings.timeOverride = btn.dataset.tod || 'auto';
      sound.lamp();
      applyTheme(state.theme);
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'toggle-lamp') {
      const cur = state.settings.lampOn;
      state.settings.lampOn = cur === null ? true : (cur === true ? false : null);
      sound.lamp();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'open-quick-add') {
      sound.click();
      openModal('quick-add', { bucket: btn.dataset.bucket || 'academic' });
    } else if (action === 'stamp-done') {
      triggerStampDone(btn.dataset.id);
    } else if (action === 'undo-done') {
      if (ui.undoTask) {
        const t = (state.academics?.tasks || []).find((x) => x.id === ui.undoTask.id);
        if (t) t.done = false;
        state.doneHistory = (state.doneHistory || []).slice(1);
        ui.undoTask = null;
        clearTimeout(ui.undoTimer);
        sound.click();
        persist();
        renderView();
      }
    } else if (action === 'delete-task') {
      const delId = btn.dataset.id;
      const idx = (state.academics.tasks || []).findIndex((t) => t.id === delId);
      const removed = idx >= 0 ? state.academics.tasks[idx] : null;
      markDeletedId(state, delId);
      state.academics.tasks = (state.academics.tasks || []).filter((t) => t.id !== delId);
      sound.click();
      persist();
      renderView();
      if (removed) {
        pushUndoDelete(`"${removed.title}"`, () => {
          unmarkDeletedId(state, delId);
          state.academics.tasks.splice(Math.min(idx, state.academics.tasks.length), 0, removed);
        });
      }
    } else if (action === 'sched-mode') {
      ui.schedMode = btn.dataset.mode;
      sound.click();
      renderView();
    } else if (action === 'sched-day' || action === 'sched-day-jump') {
      ui.schedDay = btn.dataset.day;
      ui.schedMode = 'day';
      sound.click();
      renderView();
    } else if (action === 'open-class-sheet') {
      sound.click();
      openModal('class-sheet', { id: btn.dataset.id });
    } else if (action === 'open-add-class') {
      sound.click();
      openModal('class-sheet', {});
    } else if (action === 'delete-class') {
      const delId = btn.dataset.id;
      const idx = (state.academics.schedule || []).findIndex((c) => c.id === delId);
      const removed = idx >= 0 ? state.academics.schedule[idx] : null;
      markDeletedId(state, delId);
      state.academics.schedule = (state.academics.schedule || []).filter((c) => c.id !== delId);
      closeModal();
      sound.click();
      persist();
      renderView();
      if (removed) {
        pushUndoDelete(`"${removed.code || removed.title || 'Class'}"`, () => {
          unmarkDeletedId(state, delId);
          state.academics.schedule.splice(Math.min(idx, state.academics.schedule.length), 0, removed);
        });
      } else {
        showToast('Class removed');
      }
    } else if (action === 'export-ics') {
      const ics = exportIcs(state, Number(state.reminders?.classLeadMins || 15));
      downloadTextFile('yujins-desk-schedule.ics', 'text/calendar', ics);
      sound.celebrate();
      showToast('Exported schedule + deadlines (.ics)!');
    } else if (action === 'select-semester') {
      state.academics.activeSemesterId = btn.dataset.id;
      sound.tab();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'add-semester') {
      sound.click();
      openModal('add-semester', {});
    } else if (action === 'sort-semesters') {
      ui.semSortDesc = !ui.semSortDesc;
      state.academics.semesters = sortSemestersChrono(state.academics.semesters || [], ui.semSortDesc);
      sound.tab();
      persist({ resyncReminders: false });
      renderView();
      showToast(ui.semSortDesc ? "Auto-sorted terms: Newest first ('26 → '25)" : "Auto-sorted terms: Oldest first ('25 → '26)");
    } else if (action === 'arrange-semesters') {
      sound.click();
      openModal('arrange-semesters', {});
    } else if (action === 'move-semester') {
      const idx = Number(btn.dataset.idx);
      const dir = Number(btn.dataset.dir);
      const list = state.academics.semesters || [];
      const target = idx + dir;
      if (Number.isFinite(idx) && Number.isFinite(target) && target >= 0 && target < list.length) {
        const [moved] = list.splice(idx, 1);
        list.splice(target, 0, moved);
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        openModal('arrange-semesters', {});
      }
    } else if (action === 'toggle-semester-type') {
      const sem = (state.academics.semesters || []).find((s) => s.id === btn.dataset.id);
      if (sem) {
        sem.termType = sem.termType === 'summer' ? 'regular' : 'summer';
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        openModal('arrange-semesters', {});
      }
    } else if (action === 'apply-sort-semesters') {
      const desc = btn.dataset.dir !== 'asc';
      ui.semSortDesc = desc;
      state.academics.semesters = sortSemestersChrono(state.academics.semesters || [], desc);
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      openModal('arrange-semesters', {});
      showToast(desc ? "Sorted Newest → Oldest ('26 → '25)" : "Sorted Oldest → Newest ('25 → '26)");
    } else if (action === 'delete-semester') {
      if ((state.academics.semesters || []).length <= 1) {
        showToast('Keep at least one semester on your desk.');
        return;
      }
      const semId = btn.dataset.id;
      const semObj = (state.academics.semesters || []).find((s) => s.id === semId);
      sound.click();
      openModal('confirm-action', {
        title: 'Delete Semester?',
        message: `Remove "${semObj?.name || 'this semester'}" and all its subjects?`,
        confirmLabel: 'Delete Term',
        onConfirm: () => {
          state.academics.semesters = state.academics.semesters.filter((s) => s.id !== semId);
          state.academics.activeSemesterId = state.academics.semesters[0].id;
          sound.click();
          persist({ resyncReminders: false });
          renderView();
          showToast('Semester deleted');
        },
      });
    } else if (action === 'open-add-subject') {
      sound.click();
      openModal('subject-sheet', {});
    } else if (action === 'edit-subject') {
      sound.click();
      openModal('subject-sheet', { id: btn.dataset.id });
    } else if (action === 'set-modal-grade') {
      const inp = modalHostEl.querySelector('#yd-modal-grade');
      if (inp) inp.value = btn.dataset.val;
      sound.click();
    } else if (action === 'delete-subject') {
      const sem = (state.academics.semesters || []).find((s) => s.id === state.academics.activeSemesterId);
      if (sem) sem.subjects = (sem.subjects || []).filter((x) => x.id !== btn.dataset.id);
      closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Subject deleted');
    } else if (action === 'toggle-grade-scale') {
      state.settings.gradeScale = state.settings.gradeScale === 'pup' ? 'us4' : 'pup';
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'tasks-sub') {
      ui.tasksSub = btn.dataset.sub;
      sound.tab();
      renderView();
    } else if (action === 'tip-cat') {
      ui.tipCategory = btn.dataset.cat;
      sound.click();
      renderView();
    } else if (action === 'open-add-tip') {
      sound.click();
      openModal('add-tip', {});
    } else if (action === 'delete-tip') {
      state.academics.tips = (state.academics.tips || []).filter((t) => t.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Tip removed');
    } else if (action === 'batch-filter') {
      ui.batchFilter = btn.dataset.tag;
      sound.click();
      renderView();
    } else if (action === 'open-add-app') {
      sound.click();
      openModal('app-sheet', {});
    } else if (action === 'edit-app') {
      sound.click();
      openModal('app-sheet', { id: btn.dataset.id });
    } else if (action === 'add-app-doc') {
      sound.click();
      openModal('add-doc', { appId: btn.dataset.id });
    } else if (action === 'quick-doc-chip') {
      const inp = modalHostEl.querySelector('#yd-doc-name');
      if (inp) {
        const cur = inp.value.trim();
        const val = btn.dataset.val || '';
        inp.value = cur ? `${cur}, ${val}` : val;
        inp.focus();
      }
      sound.click();
    } else if (action === 'delete-app-doc') {
      const app = (state.academics.applications || []).find((a) => a.id === btn.dataset.id);
      const dIdx = Number(btn.dataset.docIdx);
      if (app && Array.isArray(app.docs) && Number.isFinite(dIdx) && dIdx >= 0 && dIdx < app.docs.length) {
        app.docs.splice(dIdx, 1);
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        showToast('Document removed');
      }
    } else if (action === 'delete-app') {
      state.academics.applications = (state.academics.applications || []).filter((a) => a.id !== btn.dataset.id);
      sound.click();
      persist();
      renderView();
    } else if (action === 'toggle-low-battery') {
      state.settings.lowBatteryMode = !state.settings.lowBatteryMode;
      sound.tab();
      persist({ resyncReminders: false });
      renderView();
      showToast(state.settings.lowBatteryMode ? 'Low-Battery Mode ON — just the top 2 essentials.' : 'Back to full desk view!');
    } else if (action === 'open-sunday-reset') {
      sound.click();
      openModal('sunday-reset', { step: 1 });
    } else if (action === 'sunday-step') {
      const step = Number(btn.dataset.step || 1);
      sound.click();
      openModal('sunday-reset', { step });
    } else if (action === 'sunday-toggle-fixed') {
      const t = (state.academics?.tasks || []).find((d) => d.id === btn.dataset.id);
      if (t) {
        t.fixed = !t.fixed;
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        openModal('sunday-reset', { step: Number(btn.dataset.step || 2) });
      }
    } else if (action === 'sunday-pick-focus') {
      const targetId = btn.dataset.id;
      for (const h of (state.growth?.habits || [])) {
        h.weeklyFocus = h.id === targetId ? !h.weeklyFocus : false;
      }
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      openModal('sunday-reset', { step: 4 });
    } else if (action === 'sunday-complete') {
      if (!state.growth) state.growth = { moods: [], habits: [] };
      state.growth.lastSundayReset = todayISO(0);
      closeModal();
      sound.celebrate();
      launchPixelConfetti({ reduceMotion: Boolean(state.settings.reduceMotion) });
      persist({ resyncReminders: false });
      renderView();
      showToast('Sunday Reset complete — clear head for the week ahead!');
    } else if (action === 'secto-mode') {
      const m = btn.dataset.mode || 'live';
      ui.sectoMode = m;
      if (m === 'live' && !Number.isFinite(ui.sectoScrubMins)) {
        ui.sectoDay = '';
      }
      sound.click();
      renderView();
    } else if (action === 'secto-day') {
      const targetDay = btn.dataset.day || 'Mon';
      const todayIdx = (new Date().getDay() + 6) % 7;
      const todayNm = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][todayIdx];
      ui.sectoDay = targetDay;
      ui.sectoSelectedId = null;
      if (targetDay !== todayNm && (!ui.sectoMode || ui.sectoMode === 'live')) {
        ui.sectoMode = '24h';
      }
      sound.click();
      renderView();
    } else if (action === 'cycle-commute-buffer') {
      const opts = [0, 30, 45, 60];
      const curBuf = Number(state.settings?.commuteBufferMins ?? 45);
      const idx = opts.indexOf(curBuf);
      const next = opts[(idx + 1) % opts.length];
      state.settings.commuteBufferMins = next;
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(next > 0 ? `Sectograph buffer: ${next}m F2F (15m Online)` : 'Sectograph commute buffer off');
    } else if (action === 'secto-style') {
      state.settings.sectoStyle = state.settings.sectoStyle === 'crisp' ? 'rounded' : 'crisp';
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Sectograph sectors: ${state.settings.sectoStyle === 'rounded' ? 'Rounded corners' : 'Crisp edges'}`);
    } else if (action === 'secto-scrub') {
      const delta = Number(btn.dataset.delta || 0);
      if (delta === 0) {
        ui.sectoScrubMins = null;
        sound.tab();
        renderView();
      } else {
        const d = new Date();
        const base = Number.isFinite(ui.sectoScrubMins)
          ? ui.sectoScrubMins
          : (d.getHours() * 60 + d.getMinutes());
        ui.sectoScrubMins = (((base + delta) % 1440) + 1440) % 1440;
        sound.click();
        renderView();
      }
    } else if (action === 'secto-select') {
      const id = btn.dataset.id || null;
      ui.sectoSelectedId = ui.sectoSelectedId === id ? null : id;
      sound.click();
      renderView();
    } else if (action === 'secto-clear-select') {
      ui.sectoSelectedId = null;
      sound.click();
      renderView();
    } else if (action === 'open-add-block') {
      sound.click();
      openModal('block-sheet', {
        day: btn.dataset.day || ui.sectoDay || 'Daily',
        start: btn.dataset.start || '14:00',
        end: btn.dataset.end || '',
      });
    } else if (action === 'edit-block') {
      sound.click();
      openModal('block-sheet', { id: btn.dataset.id });
    } else if (action === 'block-dur-chip') {
      const mins = Number(btn.dataset.mins || 60);
      const startEl = modalHostEl.querySelector('#yd-block-start');
      const endEl = modalHostEl.querySelector('#yd-block-end');
      if (startEl && endEl) {
        const sm = sectoParseMins(startEl.value) ?? 14 * 60;
        endEl.value = sectoFmtHHMM(Math.min(23 * 60 + 55, sm + mins));
      }
      sound.click();
    } else if (action === 'nudge-block') {
      const delta = Number(btn.dataset.delta || 15);
      const blk = (state.academics?.timeBlocks || []).find((b) => b.id === btn.dataset.id);
      if (blk) {
        const sm = sectoParseMins(blk.start);
        const em = sectoParseMins(blk.end);
        if (sm !== null && em !== null) {
          const nextEnd = Math.max(sm + 15, Math.min(23 * 60 + 55, em + delta));
          blk.end = sectoFmtHHMM(nextEnd);
          sound.click();
          persist({ resyncReminders: false });
          renderView();
        }
      }
    } else if (action === 'delete-block') {
      if (state.academics?.timeBlocks) {
        const delId = btn.dataset.id;
        const idx = state.academics.timeBlocks.findIndex((b) => b.id === delId);
        const removed = idx >= 0 ? state.academics.timeBlocks[idx] : null;
        markDeletedId(state, delId);
        state.academics.timeBlocks = state.academics.timeBlocks.filter((b) => b.id !== delId);
        if (ui.sectoSelectedId === delId) ui.sectoSelectedId = null;
        if (ui.modal?.type === 'block-sheet') closeModal();
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        if (removed) {
          pushUndoDelete(`"${removed.title}"`, () => {
            unmarkDeletedId(state, delId);
            state.academics.timeBlocks.splice(Math.min(idx, state.academics.timeBlocks.length), 0, removed);
          });
        } else {
          showToast('Time block removed from dial');
        }
      }
    } else if (action === 'log-mood') {
      const mood = btn.dataset.mood || 'calm';
      const today = todayISO(0);
      if (!state.growth) state.growth = { moods: [], habits: [] };
      const existing = state.growth.moods.find((m) => m.date === today);
      if (existing) existing.mood = mood;
      else state.growth.moods.push({ date: today, mood, note: '' });
      sound.tab();
      persist({ resyncReminders: false });
      renderView();
      const meta = MOOD_OPTIONS.find((m) => m.id === mood);
      showToast(`Mood logged: ${meta ? meta.label : mood}`);
    } else if (action === 'delete-mood') {
      const dt = btn.dataset.date;
      if (state.growth?.moods && dt) {
        const idx = state.growth.moods.findIndex((m) => m.date === dt);
        const removed = idx >= 0 ? state.growth.moods[idx] : null;
        state.growth.moods = state.growth.moods.filter((m) => m.date !== dt);
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        if (removed) {
          pushUndoDelete(`mood log (${dt})`, () => {
            state.growth.moods.splice(Math.min(idx, state.growth.moods.length), 0, removed);
          });
        } else {
          showToast('Mood log removed');
        }
      }
    } else if (action === 'toggle-habit') {
      const targetDate = todayISO(0);
      const habit = (state.growth?.habits || []).find((h) => h.id === btn.dataset.id);
      if (habit) {
        if (!Array.isArray(habit.doneDates)) habit.doneDates = [];
        if (!Array.isArray(habit.graceDates)) habit.graceDates = [];
        const has = habit.doneDates.includes(targetDate);
        if (has) {
          habit.doneDates = habit.doneDates.filter((d) => d !== targetDate);
          sound.click();
        } else {
          habit.doneDates.push(targetDate);
          habit.graceDates = habit.graceDates.filter((d) => d !== targetDate);
          sound.stamp();
        }
        persist({ resyncReminders: false });
        renderView();
      }
    } else if (action === 'toggle-habit-grace') {
      const targetDate = todayISO(0);
      const habit = (state.growth?.habits || []).find((h) => h.id === btn.dataset.id);
      if (habit) {
        if (!Array.isArray(habit.doneDates)) habit.doneDates = [];
        if (!Array.isArray(habit.graceDates)) habit.graceDates = [];
        const hasGrace = habit.graceDates.includes(targetDate);
        if (hasGrace) {
          habit.graceDates = habit.graceDates.filter((d) => d !== targetDate);
          sound.click();
          showToast('Cleared grace day');
        } else {
          habit.graceDates.push(targetDate);
          habit.doneDates = habit.doneDates.filter((d) => d !== targetDate);
          sound.tab();
          showToast('Grace rest day saved — streak protected!');
        }
        persist({ resyncReminders: false });
        renderView();
      }
    } else if (action === 'toggle-habit-day') {
      // 3-state cycle on 7-day pips: Open -> Done (green) -> Grace (blue) -> Open
      const targetDate = btn.dataset.date || todayISO(0);
      const habit = (state.growth?.habits || []).find((h) => h.id === btn.dataset.id);
      if (habit) {
        if (!Array.isArray(habit.doneDates)) habit.doneDates = [];
        if (!Array.isArray(habit.graceDates)) habit.graceDates = [];
        const isDone = habit.doneDates.includes(targetDate);
        const isGrace = habit.graceDates.includes(targetDate);
        if (!isDone && !isGrace) {
          habit.doneDates.push(targetDate);
          sound.stamp();
        } else if (isDone) {
          habit.doneDates = habit.doneDates.filter((d) => d !== targetDate);
          habit.graceDates.push(targetDate);
          sound.tab();
        } else {
          habit.graceDates = habit.graceDates.filter((d) => d !== targetDate);
          sound.click();
        }
        persist({ resyncReminders: false });
        renderView();
      }
    } else if (action === 'open-add-habit') {
      sound.click();
      openModal('habit-sheet', {});
    } else if (action === 'edit-habit') {
      sound.click();
      openModal('habit-sheet', { id: btn.dataset.id });
    } else if (action === 'delete-habit') {
      if (state.growth?.habits) {
        const delId = btn.dataset.id;
        const idx = state.growth.habits.findIndex((h) => h.id === delId);
        const removed = idx >= 0 ? state.growth.habits[idx] : null;
        markDeletedId(state, delId);
        state.growth.habits = state.growth.habits.filter((h) => h.id !== delId);
        closeModal();
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        if (removed) {
          pushUndoDelete(`"${removed.title}"`, () => {
            unmarkDeletedId(state, delId);
            state.growth.habits.splice(Math.min(idx, state.growth.habits.length), 0, removed);
          });
        } else {
          showToast('Goal removed');
        }
      }
    } else if (action === 'open-share-block') {
      sound.click();
      openModal('share-block', {});
    } else if (action === 'copy-schedule-block') {
      const box = modalHostEl.querySelector('#yd-block-code-out');
      const code = box?.value || encodeScheduleBlock(state.academics?.schedule || [], 'Class Block');
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      sound.click();
      showToast('Copied privacy-safe Blockmate Schedule Code!');
    } else if (action === 'download-schedule-block') {
      const payload = {
        v: 1,
        label: 'YUJIN Desk Class Block',
        classes: (state.academics?.schedule || []).map((c) => ({
          code: c.code, title: c.title, day: c.day, start: c.start, end: c.end,
          mode: c.mode, room: c.room, prof: c.prof, color: c.color, note: c.note,
        })),
      };
      downloadTextFile(`yujins-desk-block-${todayISO(0)}.json`, 'application/json', JSON.stringify(payload, null, 2));
      sound.click();
      showToast('Downloaded class schedule template (.json)!');
    } else if (action === 'start-timer') {
      startFocusTimer(Number(btn.dataset.mins || 25), btn.dataset.label || 'Focus Sprint');
    } else if (action === 'focus-toggle') {
      toggleFocusTimer();
    } else if (action === 'focus-add-5') {
      addFocusTimerMins(5);
    } else if (action === 'stop-timer') {
      clearInterval(ui.timerHandle);
      ui.timerRunning = false;
      ui.timerPaused = false;
      updateTimerChip();
      sound.click();
      renderView();
      showToast('Focus sprint stopped');
    } else if (action === 'mute-all-audio') {
      state.settings.ambience = 'off';
      state.settings.noiseColor = 'off';
      configureSound();
      persist({ resyncReminders: false });
      if (ui.tab === 'desk' && ui.deskSub === 'motion') renderView();
      showToast('Paused desk music & color noise');
    } else if (action === 'fin-sub') {
      ui.finSub = btn.dataset.sub;
      sound.tab();
      renderView();
    } else if (action === 'open-add-preset') {
      sound.click();
      openModal('add-preset', {});
    } else if (action === 'tap-expense-preset') {
      const preset = (state.finance?.quickPresets || []).find((p) => p.id === btn.dataset.id);
      if (preset) {
        const txId = uid('tx');
        const cur = state.settings?.currency || '₱';
        state.finance.transactions.unshift({
          id: txId,
          type: 'expense',
          amount: Number(preset.amount || 0),
          category: preset.category || 'Food',
          date: todayISO(0),
          note: preset.label,
        });
        sound.coin();
        persist({ resyncReminders: false });
        renderView();
        showToast(`Logged ${preset.label} (${fmtMoney(preset.amount, cur)})`, {
          actionLabel: 'Undo',
          duration: 5000,
          onAction: () => {
            state.finance.transactions = (state.finance.transactions || []).filter((t) => t.id !== txId);
            sound.click();
            persist({ resyncReminders: false });
            renderView();
          },
        });
      }
    } else if (action === 'delete-preset') {
      state.finance.quickPresets = (state.finance.quickPresets || []).filter((p) => p.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Removed quick preset');
    } else if (action === 'waitlist-skip') {
      const w = (state.finance?.waitlist || []).find((x) => x.id === btn.dataset.id);
      if (w) {
        const cur = state.settings?.currency || '₱';
        w.status = 'skipped';
        w.decidedAt = Date.now();
        sound.celebrate();
        launchPixelConfetti({ reduceMotion: Boolean(state.settings.reduceMotion) });
        persist({ resyncReminders: false });
        renderView();
        showToast(`Nice save! Kept ${fmtMoney(w.price, cur)} in your pocket!`);
      }
    } else if (action === 'waitlist-buy') {
      const w = (state.finance?.waitlist || []).find((x) => x.id === btn.dataset.id);
      if (w) {
        const cur = state.settings?.currency || '₱';
        w.status = 'bought';
        w.decidedAt = Date.now();
        state.finance.transactions.unshift({
          id: uid('tx'),
          type: 'expense',
          amount: Number(w.price || 0),
          category: 'Personal',
          date: todayISO(0),
          note: `${w.item} (after 48h pause)`,
        });
        sound.coin();
        persist({ resyncReminders: false });
        renderView();
        showToast(`Logged ${w.item} (${fmtMoney(w.price, cur)})`);
      }
    } else if (action === 'waitlist-del') {
      state.finance.waitlist = (state.finance.waitlist || []).filter((x) => x.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Removed from waitlist');
    } else if (action === 'edit-inv') {
      sound.click();
      openModal('edit-inv', { id: btn.dataset.id });
    } else if (action === 'delete-inv' || action === 'delete-inv-modal') {
      state.finance.investments = (state.finance.investments || []).filter((i) => i.id !== btn.dataset.id);
      if (action === 'delete-inv-modal') closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Holding removed');
    } else if (action === 'edit-budget') {
      sound.click();
      openModal('edit-budget', { category: btn.dataset.cat, limit: Number(btn.dataset.limit || 1500) });
    } else if (action === 'delete-tx') {
      const delId = btn.dataset.id;
      const idx = (state.finance.transactions || []).findIndex((t) => t.id === delId);
      const removed = idx >= 0 ? state.finance.transactions[idx] : null;
      markDeletedId(state, delId);
      state.finance.transactions = (state.finance.transactions || []).filter((t) => t.id !== delId);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      if (removed) {
        pushUndoDelete(`"${removed.note || removed.category || 'Transaction'}"`, () => {
          unmarkDeletedId(state, delId);
          state.finance.transactions.splice(Math.min(idx, state.finance.transactions.length), 0, removed);
        });
      }
    } else if (action === 'notes-sub') {
      ui.notesSub = btn.dataset.sub;
      sound.tab();
      renderView();
    } else if (action === 'note-tag') {
      ui.noteTag = btn.dataset.tag;
      sound.click();
      renderView();
    } else if (action === 'open-add-note') {
      sound.click();
      openModal('note-sheet', {});
    } else if (action === 'edit-note') {
      sound.click();
      openModal('note-sheet', { id: btn.dataset.id });
    } else if (action === 'delete-note') {
      const delId = btn.dataset.id;
      const idx = (state.notes.items || []).findIndex((n) => n.id === delId);
      const removed = idx >= 0 ? state.notes.items[idx] : null;
      markDeletedId(state, delId);
      state.notes.items = (state.notes.items || []).filter((n) => n.id !== delId);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      if (removed) {
        pushUndoDelete(`"${removed.title || 'Note'}"`, () => {
          unmarkDeletedId(state, delId);
          state.notes.items.splice(Math.min(idx, state.notes.items.length), 0, removed);
        });
      }
    } else if (action === 'export-notes-md') {
      const md = (state.notes.items || [])
        .map((n) => `# ${n.title}\nTags: ${(n.tags || []).map((t) => `#${t}`).join(' ')}\n\n${n.body}\n`)
        .join('\n---\n\n');
      downloadTextFile('yujins-desk-notes.md', 'text/markdown', md);
      sound.click();
      showToast('Exported notes (.md)!');
    } else if (action === 'delete-journal') {
      const delId = btn.dataset.id;
      const idx = (state.notes.journal || []).findIndex((j) => j.id === delId);
      const removed = idx >= 0 ? state.notes.journal[idx] : null;
      markDeletedId(state, delId);
      state.notes.journal = (state.notes.journal || []).filter((j) => j.id !== delId);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      if (removed) {
        pushUndoDelete(`journal (${removed.date || 'entry'})`, () => {
          unmarkDeletedId(state, delId);
          state.notes.journal.splice(Math.min(idx, state.notes.journal.length), 0, removed);
        });
      }
    } else if (action === 'desk-sub') {
      ui.deskSub = btn.dataset.sub;
      sound.tab();
      renderView();
    } else if (action === 'pick-theme') {
      state.theme.id = btn.dataset.id;
      const preset = presets.find((p) => p.id === btn.dataset.id);
      if (preset) {
        state.theme.name = preset.name;
        state.theme.pattern = preset.pattern;
        state.theme.corners = preset.corners;
        state.theme.cardStyle = preset.cardStyle;
        state.theme.glow = preset.glow;
      }
      sound.lamp();
      applyTheme(state.theme);
      persist({ resyncReminders: false });
      renderView();
      showToast(`Room: ${activeTheme.name}`);
    } else if (action === 'theme-opt') {
      state.theme[btn.dataset.field] = btn.dataset.val;
      sound.click();
      applyTheme(state.theme);
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'theme-dice') {
      rollThemeDice();
    } else if (action === 'copy-theme-code') {
      const code = encodeThemeCode(state.theme);
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      sound.click();
      showToast('Copied YJD1 theme code!');
    } else if (action === 'pick-track') {
      state.settings.ambience = btn.dataset.track || 'off';
      configureSound();
      persist({ resyncReminders: false });
      renderView();
      const tr = sound.getTrack();
      showToast(tr.id === 'off' ? 'Desk music paused' : `Now playing: ${tr.label}`);
    } else if (action === 'pick-noise') {
      state.settings.noiseColor = btn.dataset.noise || 'off';
      configureSound();
      persist({ resyncReminders: false });
      renderView();
      const ns = sound.getNoise();
      showToast(ns.id === 'off' ? 'Color noise turned off' : `Color noise: ${ns.label}`);
    } else if (action === 'cycle-ambience') {
      const ids = MUSIC_TRACKS.map((t) => t.id);
      const curIdx = ids.indexOf(state.settings.ambience || 'off');
      const next = ids[(curIdx + 1) % ids.length];
      state.settings.ambience = next;
      configureSound();
      persist({ resyncReminders: false });
      if (ui.tab === 'desk' && ui.deskSub === 'motion') renderView();
      const tr = sound.getTrack();
      showToast(tr.id === 'off' ? 'Desk music paused' : `Now playing: ${tr.label}`);
    } else if (action === 'req-notif-perm') {
      const perm = await requestOutsidePermission();
      sound.bell();
      persist({ resyncReminders: true });
      renderView();
      showToast(perm === 'granted' ? 'Outside notifications enabled!' : `Notification permission: ${perm}`);
    } else if (action === 'test-notification') {
      sound.bell();
      const res = await sendOutsideNotification(
        "YUJIN's Desk Reminder",
        snap?.reminders?.nextSummary || 'Your outside-the-app notifications are active!',
        { onInAppBanner: (t, b) => showToast(`🔔 ${t} — ${b}`, { duration: 4800 }) },
      );
      showToast(`Sent via ${res.channel}`);
    } else if (action === 'delete-custom-rem') {
      markDeletedId(state, btn.dataset.id);
      state.reminders.custom = (state.reminders.custom || []).filter((r) => r.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: true });
      renderView();
    } else if (action === 'google-signin') {
      const clientId = String(state.google?.clientId || '').trim();
      if (!clientId) {
        const inp = viewEl.querySelector('form[data-form="save-google-config"] input[name="clientId"]');
        if (inp) inp.focus();
        showToast('Paste your free Google OAuth Client ID first (open the 2-min guide below, or use 0-setup .ics Import!).', { duration: 4800 });
        return;
      }
      showToast('Opening Google Sign-In...');
      try {
        const sess = await signInWithGoogle(clientId);
        if (!state.google) state.google = {};
        state.google.email = sess.email || '';
        sound.celebrate();
        let pulledCount = 0;
        try {
          const pulled = await pullGoogleCalendarEvents(sess.accessToken, {
            calendarId: state.google.calendarId || 'primary',
          });
          const keptIcs = (state.academics.gcalEvents || []).filter((e) => e.source === 'ics');
          state.academics.gcalEvents = [...keptIcs, ...pulled];
          state.google.lastSynced = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          pulledCount = pulled.length;
        } catch (_) {}
        persist({ resyncReminders: true });
        renderView();
        showToast(
          pulledCount > 0
            ? `Signed in as ${sess.email} · Synced ${pulledCount} Google Calendar events!`
            : `Signed in as ${sess.email}! Google Calendar & Drive Sync ready.`,
          { duration: 4600 },
        );
      } catch (err) {
        showToast(`Google Sign-In: ${err?.message || err}`, { duration: 5200 });
      }
    } else if (action === 'google-signout') {
      clearGoogleSession();
      sound.click();
      renderView();
      showToast('Signed out of Google (cached calendar events kept offline).');
    } else if (action === 'google-pull-cal') {
      const sess = getGoogleSession();
      if (!sess?.accessToken) {
        showToast('Sign in with Google first.');
        return;
      }
      showToast('Pulling Google Calendar events...');
      try {
        const pulled = await pullGoogleCalendarEvents(sess.accessToken, {
          calendarId: state.google?.calendarId || 'primary',
        });
        const keptIcs = (state.academics.gcalEvents || []).filter((e) => e.source === 'ics');
        state.academics.gcalEvents = [...keptIcs, ...pulled];
        if (!state.google) state.google = {};
        state.google.lastSynced = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        sound.stamp();
        persist({ resyncReminders: true });
        renderView();
        showToast(`Pulled ${pulled.length} event${pulled.length === 1 ? '' : 's'} onto your Sectograph!`);
      } catch (err) {
        renderView();
        showToast(`Calendar pull failed: ${err?.message || err}`, { duration: 4800 });
      }
    } else if (action === 'google-push-cal') {
      const sess = getGoogleSession();
      if (!sess?.accessToken) {
        showToast('Sign in with Google first.');
        return;
      }
      showToast('Pushing today\'s schedule to Google Calendar...');
      try {
        const res = await pushDeskToGoogleCalendar(state, sess.accessToken, {
          calendarId: state.google?.calendarId || 'primary',
        });
        if (!state.google) state.google = {};
        state.google.lastSynced = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        sound.celebrate();
        persist({ resyncReminders: false });
        renderView();
        showToast(
          res.created > 0
            ? `Pushed ${res.created} item${res.created === 1 ? '' : 's'} to Google Calendar!`
            : `All of today's classes & blocks are already in Google Calendar (${res.skipped} synced).`,
        );
      } catch (err) {
        showToast(`Calendar push failed: ${err?.message || err}`, { duration: 4800 });
      }
    } else if (action === 'clear-gcal-events') {
      state.academics.gcalEvents = [];
      ui.sectoSelectedId = null;
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Cleared synced Google Calendar events from Sectograph.');
    } else if (action === 'delete-gcal-event') {
      const delId = btn.dataset.id;
      if (delId) {
        const idx = (state.academics.gcalEvents || []).findIndex((ev) => ev.id === delId);
        const removed = idx >= 0 ? state.academics.gcalEvents[idx] : null;
        markDeletedId(state, delId);
        state.academics.gcalEvents = (state.academics.gcalEvents || []).filter((ev) => ev.id !== delId);
        if (ui.sectoSelectedId === delId) ui.sectoSelectedId = null;
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        if (removed) {
          pushUndoDelete(`"${removed.title}"`, () => {
            unmarkDeletedId(state, delId);
            state.academics.gcalEvents.splice(Math.min(idx, state.academics.gcalEvents.length), 0, removed);
          });
        } else {
          showToast('Hidden calendar event from Sectograph');
        }
      }
    } else if (action === 'copy-oauth-origin') {
      const origin = getOAuthEnvironmentInfo().origin || 'http://127.0.0.1:47321';
      try { await navigator.clipboard.writeText(origin); } catch (_) {}
      sound.click();
      showToast(`Copied Origin: ${origin}`);
    } else if (action === 'open-command-palette') {
      ui.cmdQuery = '';
      ui.cmdIdx = 0;
      sound.click();
      openModal('command-palette', {});
    } else if (action === 'toggle-today-card') {
      const cardId = btn.dataset.card;
      if (cardId) {
        const list = Array.isArray(state.settings.todayCollapsed) ? [...state.settings.todayCollapsed] : [];
        const has = list.includes(cardId);
        state.settings.todayCollapsed = has ? list.filter((x) => x !== cardId) : [...list, cardId];
        sound.click();
        persist({ resyncReminders: false });
        renderView();
      }
    } else if (action === 'dismiss-welcome') {
      state.settings.dismissedWelcome = true;
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'start-fresh-desk') {
      sound.click();
      openModal('confirm-action', {
        title: 'Start Fresh Empty Desk?',
        message: 'Clears sample classes, tasks, grades, transactions & notes so you can add your real semester. Your Profile, Theme, Music, Google & Sync settings stay intact!',
        confirmLabel: 'Start Fresh',
        onConfirm: () => {
          state = createFreshEmptyState(state);
          applyTheme(state.theme);
          configureSound();
          persist({ resyncReminders: true });
          navigate('today');
          sound.celebrate();
          showToast('Fresh clean semester ready — welcome to your desk!');
        },
      });
    } else if (action === 'sync-provider') {
      state.sync.provider = btn.dataset.provider || 'gdrive';
      sound.tab();
      persist({ resyncReminders: false, silentSync: false });
      renderView();
    } else if (action === 'sync-pill-click') {
      if (!isSyncConfigured(state)) {
        navigate('desk', 'account');
        showToast('Connect Google Sign-In, GitHub Gist, or Supabase in You → Account & Sync.');
        return;
      }
      if (ui.syncing) return;
      ui.syncing = true;
      updateShellIndicators();
      showToast('Running conflict-free Smart Sync...');
      try {
        const res = await smartSync(state);
        if (res?.state) state = res.state;
        ui.syncDirty = false;
        applyTheme(state.theme);
        saveState(state, { touch: false });
        snap = computeSnapshot(state);
        sound.stamp();
        renderView();
        showToast(state.sync?.lastMergeSummary || `Synced cleanly (${res?.direction || 'ok'})!`, { duration: 4200 });
      } catch (err) {
        showToast(`Sync failed: ${err?.message || err}`, { duration: 4800 });
      } finally {
        ui.syncing = false;
        updateShellIndicators();
      }
    } else if (action === 'sync-now') {
      if (!isSyncConfigured(state)) {
        showToast('Sign in with Google (Drive AppData) or configure GitHub Gist / Supabase first.');
        return;
      }
      ui.syncing = true;
      updateShellIndicators();
      showToast('Running conflict-free Smart Sync...');
      try {
        const res = await smartSync(state);
        if (res?.state) state = res.state;
        ui.syncDirty = false;
        applyTheme(state.theme);
        saveState(state, { touch: false });
        snap = computeSnapshot(state);
        sound.stamp();
        renderView();
        showToast(state.sync?.lastMergeSummary || `Synced cleanly (${res?.direction || 'ok'})!`, { duration: 4200 });
      } catch (err) {
        showToast(`Sync failed: ${err?.message || err}`, { duration: 4800 });
      } finally {
        ui.syncing = false;
        updateShellIndicators();
      }
    } else if (action === 'show-pairing-qr') {
      try {
        const code = createPairingCode(state);
        sound.click();
        openModal('pairing-qr', { code });
      } catch (err) {
        showToast(err?.message || 'Configure Google, GitHub Gist, or Supabase first to show a Pairing QR.');
      }
    } else if (action === 'copy-pairing') {
      try {
        const code = createPairingCode(state);
        try { await navigator.clipboard.writeText(code); } catch (_) {}
        sound.click();
        showToast('Copied 1-Tap Device Pairing Code!');
      } catch (err) {
        showToast(err?.message || 'Configure a sync backend first.');
      }
    } else if (action === 'paste-pairing') {
      sound.click();
      openModal('paste-pairing', {});
    } else if (action === 'copy-transfer-code') {
      try {
        const code = encodeDeskTransferCode(state);
        try { await navigator.clipboard.writeText(code); } catch (_) {}
        sound.click();
        openModal('transfer-code', { code });
        showToast('Desk Transfer Code ready & copied!');
      } catch (err) {
        showToast(`Could not generate transfer code: ${err?.message || err}`);
      }
    } else if (action === 'copy-transfer-modal-btn') {
      const box = modalHostEl.querySelector('#yd-transfer-code-out');
      const code = box?.value || encodeDeskTransferCode(state);
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      sound.click();
      showToast('Copied Desk Transfer Code!');
    } else if (action === 'open-paste-transfer') {
      sound.click();
      openModal('paste-transfer', {});
    } else if (action === 'export-backup') {
      downloadTextFile(`yujins-desk-backup-${todayISO(0)}.json`, 'application/json', JSON.stringify(state, null, 2));
      sound.click();
      showToast('Downloaded JSON backup!');
    } else if (action === 'reset-demo') {
      sound.click();
      openModal('confirm-action', {
        title: 'Reset to Demo Data?',
        message: 'This resets local data on this device back to the starter desk.',
        confirmLabel: 'Reset Desk',
        onConfirm: () => {
          state = createStarterState();
          applyTheme(state.theme);
          configureSound();
          persist();
          renderView();
          showToast('Reset to starter desk!');
        },
      });
    }
  });

  // ---- Input & Change Listeners ----
  rootEl.addEventListener('input', (e) => {
    const el = e.target;
    const action = el.dataset?.action;
    if (action === 'note-search') {
      ui.noteQuery = el.value;
      renderView();
      const nextInp = viewEl.querySelector('[data-action="note-search"]');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
      }
    } else if (action === 'theme-slider') {
      state.theme.id = 'custom';
      state.theme[el.dataset.field] = Number(el.value);
      applyTheme(state.theme);
      paintDeskFrame();
      const lbl = el.closest('.yd-slider-field')?.querySelector('.yd-mono');
      if (lbl) lbl.textContent = el.dataset.field === 'accentHue' ? `${el.value}°` : `${el.value}%`;
      const codeOut = viewEl.querySelector('#yd-share-code-out');
      if (codeOut) codeOut.value = encodeThemeCode(state.theme);
    } else if (action === 'vol-slider') {
      const val = Number(el.value) / 100;
      state.settings[el.dataset.field] = val;
      configureSound();
      const lbl = el.closest('.yd-slider-field')?.querySelector('.yd-mono');
      if (lbl) lbl.textContent = `${el.value}%`;
    }
  });

  rootEl.addEventListener('change', async (e) => {
    const el = e.target;
    const action = el.dataset?.action;
    if (!action) return;

    if (action === 'theme-slider' || action === 'vol-slider') {
      persist({ resyncReminders: false });
    } else if (action === 'toggle-hide-vacant') {
      state.settings.hideVacant = el.checked;
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'app-status') {
      const app = (state.academics.applications || []).find((a) => a.id === el.dataset.id);
      if (app) app.status = el.value;
      sound.click();
      persist();
      renderView();
    } else if (action === 'toggle-app-doc') {
      const app = (state.academics.applications || []).find((a) => a.id === el.dataset.id);
      const doc = app?.docs?.[Number(el.dataset.docIdx)];
      if (doc) doc.done = el.checked;
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'rename-semester-inline') {
      const sem = (state.academics.semesters || []).find((s) => s.id === el.dataset.id);
      const nextName = String(el.value || '').trim();
      if (sem && nextName) {
        sem.name = nextName;
        persist({ resyncReminders: false });
        renderView();
        showToast('Term renamed');
      }
    } else if (action === 'toggle-note-check') {
      const note = (state.notes.items || []).find((n) => n.id === el.dataset.id);
      if (note) {
        const lines = String(note.body || '').split('\n');
        const idx = Number(el.dataset.line);
        if (lines[idx] !== undefined) {
          lines[idx] = el.checked
            ? lines[idx].replace(/^(\s*-\s*)\[ \]/, '$1[x]')
            : lines[idx].replace(/^(\s*-\s*)\[[xX]\]/, '$1[ ]');
          note.body = lines.join('\n');
          sound.click();
          persist({ resyncReminders: false });
          renderView();
        }
      }
    } else if (action === 'rem-toggle') {
      state.reminders[el.dataset.field] = el.checked;
      sound.click();
      persist({ resyncReminders: true });
      renderView();
    } else if (action === 'rem-select') {
      state.reminders[el.dataset.field] = Number(el.value);
      sound.click();
      persist({ resyncReminders: true });
      renderView();
    } else if (action === 'rem-input') {
      state.reminders[el.dataset.field] = el.value;
      persist({ resyncReminders: true });
      renderView();
    } else if (action === 'setting-toggle') {
      state.settings[el.dataset.field] = el.checked;
      configureSound();
      applyTheme(state.theme);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'import-backup') {
      const file = el.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
        localStorage.setItem('yujins_desk_v5', JSON.stringify(parsed));
        state = loadState();
        applyTheme(state.theme);
        configureSound();
        persist();
        renderView();
        showToast('Backup restored cleanly!');
      } catch (err) {
        showToast(`Could not restore backup: ${err?.message || err}`);
      }
    } else if (action === 'import-gcal-ics') {
      const file = el.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseIcsCalendar(text);
        const existingMap = new Map((state.academics.gcalEvents || []).map((ev) => [ev.id, ev]));
        for (const ev of parsed) existingMap.set(ev.id, ev);
        state.academics.gcalEvents = Array.from(existingMap.values());
        if (!state.google) state.google = {};
        state.google.lastSynced = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        el.value = '';
        sound.celebrate();
        persist({ resyncReminders: true });
        renderView();
        showToast(`Imported ${parsed.length} calendar event${parsed.length === 1 ? '' : 's'} onto your Sectograph!`);
      } catch (err) {
        el.value = '';
        showToast(`Calendar .ics import: ${err?.message || err}`, { duration: 4800 });
      }
    }
  });

  // ---- Form Submissions ----
  rootEl.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form;
    const fd = new FormData(form);

    if (kind === 'quick-add-due') {
      const raw = String(fd.get('raw') || '').trim();
      const title = (ui.quickDraft?.title || raw).trim();
      if (!title) return;
      state.academics.tasks.unshift({
        id: uid('t'),
        bucket: String(fd.get('bucket') || 'academic'),
        title,
        context: String(fd.get('context') || ui.quickDraft?.subject || '').trim(),
        kind: String(fd.get('kind') || ui.quickDraft?.kind || 'Assignment'),
        dueDate: String(fd.get('dueDate') || todayISO(1)),
        fixed: fd.get('fixed') === 'on',
        effortMins: 30,
        batchTag: '',
        pinned: false,
        done: false,
      });
      closeModal();
      sound.stamp();
      persist();
      renderView();
      showToast(`Added "${title}"!`);
    } else if (kind === 'save-class') {
      const id = String(fd.get('id') || '').trim();
      const mode = String(fd.get('mode') || 'F2F');
      const entry = {
        id: id || uid('cls'),
        code: String(fd.get('code') || '').trim().toUpperCase(),
        title: String(fd.get('title') || '').trim(),
        day: String(fd.get('day') || 'Mon'),
        start: String(fd.get('start') || ''),
        end: String(fd.get('end') || ''),
        mode,
        room: String(fd.get('room') || '').trim(),
        prof: String(fd.get('prof') || '').trim(),
        color: String(fd.get('color') || SUBJECT_COLORS[0]),
        note: String(fd.get('note') || '').trim(),
        cancelledToday: mode === 'Vacant',
      };
      if (id) {
        const idx = state.academics.schedule.findIndex((c) => c.id === id);
        if (idx >= 0) state.academics.schedule[idx] = entry;
      } else {
        state.academics.schedule.push(entry);
      }
      closeModal();
      sound.click();
      persist();
      renderView();
      showToast(`Saved ${entry.code}`);
    } else if (kind === 'save-block') {
      const id = String(fd.get('id') || '').trim();
      const titleVal = String(fd.get('title') || '').trim();
      const startVal = String(fd.get('start') || '').trim();
      const endVal = String(fd.get('end') || '').trim();
      const sm = sectoParseMins(startVal);
      const em = sectoParseMins(endVal);
      if (!titleVal || sm === null || em === null || em <= sm) {
        showToast('End time must be after start time.');
        return;
      }
      if (!Array.isArray(state.academics.timeBlocks)) state.academics.timeBlocks = [];
      const entry = {
        id: id || uid('tb'),
        day: String(fd.get('day') || 'Daily'),
        title: titleVal,
        start: startVal,
        end: endVal,
        color: String(fd.get('color') || SUBJECT_COLORS[4]),
        tag: String(fd.get('tag') || 'Focus'),
        note: String(fd.get('note') || '').trim(),
      };
      if (id) {
        const idx = state.academics.timeBlocks.findIndex((b) => b.id === id);
        if (idx >= 0) state.academics.timeBlocks[idx] = entry;
      } else {
        state.academics.timeBlocks.push(entry);
      }
      ui.sectoSelectedId = entry.id;
      if (entry.day !== 'Daily') ui.sectoDay = entry.day;
      closeModal();
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast(`${id ? 'Updated' : 'Placed'} "${entry.title}" on your dial!`);
    } else if (kind === 'save-subject') {
      const sem = (state.academics.semesters || []).find((s) => s.id === state.academics.activeSemesterId)
        || state.academics.semesters[0];
      if (!sem) return;
      const isSummer = sem.termType === 'summer' || /summer|midyear|mid-year/i.test(sem.name || '');
      const id = String(fd.get('id') || '').trim();
      const units = Number(fd.get('units') || 3);
      const excluded = fd.get('excluded') === 'on';
      if (isSummer && !excluded) {
        const otherUnits = (sem.subjects || [])
          .filter((x) => x.id !== id && !x.excluded)
          .reduce((a, x) => a + (Number(x.units) || 0), 0);
        if (otherUnits + units > 6) {
          showToast(`Summer/Midyear cap is 6 units max (currently ${otherUnits}u + ${units}u = ${otherUnits + units}u).`);
          return;
        }
      }
      const rawGrade = String(fd.get('grade') || '').trim();
      const numGrade = rawGrade !== '' && Number.isFinite(Number(rawGrade)) ? Number(rawGrade) : rawGrade;
      const entry = {
        id: id || uid('sub'),
        code: String(fd.get('code') || '').trim().toUpperCase(),
        title: String(fd.get('title') || '').trim(),
        units,
        grade: numGrade,
        excluded,
      };
      if (id) {
        const idx = sem.subjects.findIndex((x) => x.id === id);
        if (idx >= 0) sem.subjects[idx] = entry;
      } else {
        sem.subjects.push(entry);
      }
      const prevBest = snap?.grades?.bestGwa;
      closeModal();
      persist({ resyncReminders: false });
      const newBest = snap?.grades?.bestGwa;
      const beatBest = prevBest != null && newBest != null && (state.settings.gradeScale === 'pup' ? newBest < prevBest : newBest > prevBest);
      if (beatBest) {
        sound.celebrate();
        launchPixelConfetti({ reduceMotion: Boolean(state.settings.reduceMotion) });
        showToast(`New Personal Best GPA: ${newBest.toFixed(2)}!`);
      } else {
        sound.stamp();
        showToast(`Saved ${entry.code}`);
      }
      renderView();
    } else if (kind === 'target-gwa') {
      state.academics.targetGwa = Number(fd.get('targetGwa') || 1.45);
      state.academics.programUnits = Number(fd.get('programUnits') || 150);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Updated target GPA & units');
    } else if (kind === 'save-semester') {
      const name = String(fd.get('name') || '').trim();
      const termType = String(fd.get('termType') || 'regular');
      if (!name) return;
      const id = uid('sem');
      state.academics.semesters.push({ id, name, termType, subjects: [] });
      state.academics.activeSemesterId = id;
      closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(termType === 'summer' ? `Added Summer term "${name}" (2–6u guide)` : `Added "${name}"`);
    } else if (kind === 'save-tip') {
      const category = String(fd.get('category') || 'academic') === 'life' ? 'life' : 'academic';
      const title = String(fd.get('title') || '').trim();
      const note = String(fd.get('note') || '').trim();
      const timerMins = Number(fd.get('timerMins') || 0);
      if (!title) return;
      const sameCatCount = (state.academics.tips || []).filter((t) => (t.category || 'academic') === category).length;
      state.academics.tips.unshift({
        id: uid('tip'),
        num: sameCatCount + 1,
        category,
        title,
        note,
        action: timerMins > 0 ? { label: `Start ${timerMins}m Sprint`, timer: timerMins } : null,
        custom: true,
      });
      closeModal();
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Added ${category === 'life' ? 'Life Tip' : 'Academic Tip'}!`);
    } else if (kind === 'save-app') {
      const id = String(fd.get('id') || '').trim();
      const existing = id ? (state.academics.applications || []).find((a) => a.id === id) : null;
      const minGwaRaw = String(fd.get('minGwa') || '').trim();
      const titleVal = String(fd.get('title') || '').trim();
      if (!titleVal) return;

      if (existing) {
        existing.title = titleVal;
        existing.org = String(fd.get('org') || '').trim();
        existing.category = String(fd.get('category') || existing.category || 'Internship');
        existing.status = String(fd.get('status') || existing.status || 'Preparing Docs');
        existing.deadline = String(fd.get('deadline') || existing.deadline || '');
        existing.minGwa = minGwaRaw ? Number(minGwaRaw) : null;
        existing.link = String(fd.get('link') || '').trim();
        existing.notes = String(fd.get('notes') || '').trim();
        closeModal();
        sound.stamp();
        persist();
        renderView();
        showToast('Updated application!');
      } else {
        const docsRaw = String(fd.get('docs') || '').trim();
        const docs = docsRaw
          ? docsRaw.split(',').map((d) => d.trim()).filter(Boolean).map((name) => ({ name, done: false }))
          : [{ name: 'Resume / CV', done: false }, { name: 'Copy of Grades', done: false }];
        state.academics.applications.unshift({
          id: uid('app'),
          title: titleVal,
          org: String(fd.get('org') || '').trim(),
          category: String(fd.get('category') || 'Internship'),
          status: String(fd.get('status') || 'Preparing Docs'),
          deadline: String(fd.get('deadline') || todayISO(14)),
          minGwa: minGwaRaw ? Number(minGwaRaw) : null,
          link: String(fd.get('link') || '').trim(),
          notes: String(fd.get('notes') || '').trim(),
          docs,
        });
        closeModal();
        sound.stamp();
        persist();
        renderView();
        showToast('Added application!');
      }
    } else if (kind === 'save-doc') {
      const appId = String(fd.get('appId') || ui.modal?.payload?.appId || '').trim();
      const rawNames = String(fd.get('name') || '').trim();
      const names = rawNames.split(',').map((s) => s.trim()).filter(Boolean);
      const apps = state.academics.applications || [];
      const app = apps.find((a) => String(a.id) === appId) || (apps.length === 1 ? apps[0] : null);
      if (!names.length) {
        showToast('Enter a document name first.');
        return;
      }
      if (!app) {
        closeModal();
        showToast('Could not find that application — please reopen it.');
        return;
      }
      if (!Array.isArray(app.docs)) app.docs = [];
      for (const n of names) {
        app.docs.push({ name: n, done: false });
      }
      closeModal();
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast(names.length === 1 ? `Added "${names[0]}"` : `Added ${names.length} documents!`);
    } else if (kind === 'save-mood-note') {
      const today = todayISO(0);
      const note = String(fd.get('note') || '').trim();
      if (!state.growth) state.growth = { moods: [], habits: [] };
      const existing = state.growth.moods.find((m) => m.date === today);
      if (existing) {
        existing.note = note;
      } else {
        state.growth.moods.push({ date: today, mood: 'calm', note });
      }
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Saved mood check-in note');
    } else if (kind === 'save-habit') {
      const id = String(fd.get('id') || '').trim();
      const titleVal = String(fd.get('title') || '').trim();
      const whyVal = String(fd.get('why') || '').trim();
      if (!titleVal) return;
      if (!state.growth) state.growth = { moods: [], habits: [] };
      if (!Array.isArray(state.growth.habits)) state.growth.habits = [];
      if (id) {
        const existing = state.growth.habits.find((h) => h.id === id);
        if (existing) {
          existing.title = titleVal;
          existing.why = whyVal;
        }
      } else {
        state.growth.habits.push({
          id: uid('gh'),
          title: titleVal,
          why: whyVal,
          doneDates: [],
          graceDates: [],
          weeklyFocus: false,
        });
      }
      closeModal();
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast(id ? 'Updated personal goal!' : `Added "${titleVal}"!`);
    } else if (kind === 'save-preset') {
      const label = String(fd.get('label') || '').trim();
      const amount = Number(fd.get('amount') || 0);
      const category = String(fd.get('category') || 'Food');
      if (!label || amount <= 0) return;
      if (!Array.isArray(state.finance.quickPresets)) state.finance.quickPresets = [];
      state.finance.quickPresets.push({ id: uid('qp'), label, amount, category });
      closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Added quick preset "${label}"!`);
    } else if (kind === 'add-waitlist') {
      const item = String(fd.get('item') || '').trim();
      const price = Number(fd.get('price') || 0);
      const note = String(fd.get('note') || '').trim();
      if (!item || price <= 0) return;
      if (!Array.isArray(state.finance.waitlist)) state.finance.waitlist = [];
      state.finance.waitlist.unshift({
        id: uid('wl'),
        item,
        price,
        note,
        addedAt: Date.now(),
        status: 'waiting',
      });
      form.reset();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Paused "${item}" for 48 hours!`);
    } else if (kind === 'import-schedule-block') {
      const raw = String(fd.get('raw') || '').trim();
      const replaceMode = fd.get('mode') === 'replace';
      try {
        const decoded = decodeScheduleBlock(raw);
        if (replaceMode) {
          state.academics.schedule = decoded.classes;
        } else {
          state.academics.schedule = [...(state.academics.schedule || []), ...decoded.classes];
        }
        closeModal();
        sound.celebrate();
        launchPixelConfetti({ reduceMotion: Boolean(state.settings.reduceMotion) });
        persist();
        renderView();
        showToast(`${replaceMode ? 'Loaded' : 'Added'} ${decoded.classes.length} classes from "${decoded.label}"!`);
      } catch (err) {
        showToast(err?.message || 'Invalid schedule block code.');
      }
    } else if (kind === 'add-tx') {
      const amount = Number(fd.get('amount') || 0);
      if (amount <= 0) return;
      state.finance.transactions.unshift({
        id: uid('tx'),
        type: String(fd.get('type') || 'expense'),
        amount,
        category: String(fd.get('category') || 'Food'),
        date: String(fd.get('date') || todayISO(0)),
        note: String(fd.get('note') || '').trim(),
      });
      sound.coin();
      persist({ resyncReminders: false });
      renderView();
      showToast('Recorded entry!');
    } else if (kind === 'add-inv') {
      state.finance.investments.push({
        id: uid('inv'),
        name: String(fd.get('name') || '').trim(),
        type: String(fd.get('type') || 'Savings'),
        cost: Number(fd.get('cost') || 0),
        value: Number(fd.get('value') || 0),
        note: String(fd.get('note') || '').trim(),
      });
      sound.coin();
      persist({ resyncReminders: false });
      renderView();
      showToast('Added holding to vault!');
    } else if (kind === 'update-inv') {
      const id = String(fd.get('id') || '');
      const inv = (state.finance.investments || []).find((i) => i.id === id);
      if (inv) {
        inv.name = String(fd.get('name') || inv.name).trim();
        inv.type = String(fd.get('type') || inv.type);
        inv.cost = Number(fd.get('cost') || 0);
        inv.value = Number(fd.get('value') || 0);
        inv.note = String(fd.get('note') || '').trim();
      }
      closeModal();
      sound.coin();
      persist({ resyncReminders: false });
      renderView();
      showToast('Updated holding!');
    } else if (kind === 'update-budget') {
      const cat = String(fd.get('category') || '');
      const limit = Math.max(100, Number(fd.get('limit') || 1500));
      const b = (state.finance.budgets || []).find((x) => x.category === cat);
      if (b) b.limit = limit;
      closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Updated ${cat} budget limit!`);
    } else if (kind === 'save-note') {
      const id = String(fd.get('id') || '').trim();
      const tags = String(fd.get('tags') || '')
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);
      const entry = {
        id: id || uid('n'),
        title: String(fd.get('title') || '').trim(),
        subject: String(fd.get('subject') || '').trim().toUpperCase(),
        tags,
        body: String(fd.get('body') || ''),
        updatedAt: todayISO(0),
      };
      if (id) {
        const idx = state.notes.items.findIndex((n) => n.id === id);
        if (idx >= 0) state.notes.items[idx] = entry;
      } else {
        state.notes.items.unshift(entry);
      }
      closeModal();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast('Note saved!');
    } else if (kind === 'add-journal') {
      state.notes.journal.unshift({
        id: uid('j'),
        date: String(fd.get('date') || todayISO(0)),
        mood: String(fd.get('mood') || 'focused'),
        done: String(fd.get('done') || '').trim(),
        mind: String(fd.get('mind') || '').trim(),
        tomorrow: String(fd.get('tomorrow') || '').trim(),
      });
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast('Saved journal entry!');
    } else if (kind === 'add-custom-rem') {
      state.reminders.custom.unshift({
        id: uid('rem'),
        title: String(fd.get('title') || '').trim(),
        date: String(fd.get('date') || todayISO(0)),
        time: String(fd.get('time') || '19:00'),
        note: String(fd.get('note') || '').trim(),
        done: false,
      });
      sound.bell();
      persist({ resyncReminders: true });
      renderView();
      showToast('Reminder scheduled!');
    } else if (kind === 'import-theme-code') {
      const raw = String(fd.get('code') || '').trim();
      const decoded = decodeThemeCode(raw);
      if (decoded?.error) {
        showToast(`Invalid theme code: ${decoded.error}`);
        return;
      }
      state.theme = { ...state.theme, ...decoded };
      sound.lamp();
      applyTheme(state.theme);
      persist({ resyncReminders: false });
      renderView();
      showToast(`Applied "${decoded.name}"!`);
    } else if (kind === 'save-profile') {
      const nextName = String(fd.get('deskOwner') || 'YUJIN').trim().slice(0, 24) || 'YUJIN';
      state.settings.deskOwner = nextName;
      state.settings.profileCourse = String(fd.get('profileCourse') || '').trim().slice(0, 40);
      state.settings.profileTagline = String(fd.get('profileTagline') || '').trim().slice(0, 80);
      state.settings.currency = String(fd.get('currency') || '₱');
      state.settings.gradeScale = String(fd.get('gradeScale') || 'pup');
      state.settings.commuteBufferMins = Number(fd.get('commuteBufferMins') ?? 45);
      sound.stamp();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Saved profile for ${nextName}!`);
    } else if (kind === 'save-google-config') {
      if (!state.google) state.google = {};
      state.google.clientId = String(fd.get('clientId') || '').trim();
      sound.click();
      persist({ resyncReminders: false });
      renderView();
      showToast(state.google.clientId ? 'Saved Google Client ID — tap Sign in with Google!' : 'Cleared Google Client ID');
    } else if (kind === 'sync-gcal-ics-url') {
      const icsUrl = String(fd.get('icsUrl') || '').trim();
      if (!state.google) state.google = {};
      state.google.icsUrl = icsUrl;
      persist({ resyncReminders: false });
      if (!icsUrl) {
        renderView();
        showToast('Cleared .ics feed URL');
        return;
      }
      showToast('Fetching Google Calendar .ics feed...');
      try {
        const parsed = await fetchIcsFeedUrl(icsUrl);
        const existingMap = new Map((state.academics.gcalEvents || []).map((ev) => [ev.id, ev]));
        for (const ev of parsed) existingMap.set(ev.id, ev);
        state.academics.gcalEvents = Array.from(existingMap.values());
        state.google.lastSynced = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        sound.celebrate();
        persist({ resyncReminders: true });
        renderView();
        showToast(`Synced ${parsed.length} calendar event${parsed.length === 1 ? '' : 's'} onto your Sectograph!`);
      } catch (err) {
        renderView();
        showToast(`Could not fetch URL directly (${err?.message || 'CORS blocked'}) — download the .ics file and tap "Import Calendar (.ics file)"!`, { duration: 5400 });
      }
    } else if (kind === 'merge-transfer-code') {
      const raw = String(fd.get('raw') || '').trim();
      if (!raw) return;
      try {
        const remotePayload = decodeDeskTransferCode(raw);
        state = smartMergeStates(state, remotePayload, Number(remotePayload?.meta?.updatedAt || Date.now()));
        applyTheme(state.theme);
        configureSound();
        closeModal();
        sound.celebrate();
        persist({ resyncReminders: true, silentSync: false });
        renderView();
        showToast(state.sync?.lastMergeSummary || 'Merged device snapshot cleanly!', { duration: 4600 });
      } catch (err) {
        showToast(`Invalid transfer code: ${err?.message || err}`, { duration: 4800 });
      }
    } else if (kind === 'save-pairing') {
      const raw = String(fd.get('raw') || '').trim();
      if (!raw) return;
      try {
        const { _google, ...syncPatch } = parsePairingCode(raw);
        state.sync = { ...state.sync, ...syncPatch };
        if (_google && Object.keys(_google).length) {
          state.google = { ...(state.google || {}), ..._google };
        }
        closeModal();
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        showToast(
          syncPatch.provider === 'gdrive'
            ? 'Pairing code loaded! Tap Sign in with Google & Smart Sync.'
            : 'Pairing code loaded! Tap Smart Sync.',
        );
      } catch (err) {
        showToast(`Invalid pairing code: ${err?.message || err}`);
      }
    } else if (kind === 'save-sync') {
      state.sync.provider = String(fd.get('provider') || 'gdrive');
      state.sync.deviceName = String(fd.get('deviceName') || state.sync.deviceName || 'Desk');
      if (state.sync.provider === 'supabase') {
        state.sync.url = String(fd.get('url') || '').trim();
        state.sync.anonKey = String(fd.get('anonKey') || '').trim();
        state.sync.syncId = String(fd.get('syncId') || '').trim();
      } else if (state.sync.provider === 'github') {
        state.sync.ghToken = String(fd.get('ghToken') || '').trim();
        state.sync.gistId = String(fd.get('gistId') || '').trim();
      }
      persist({ resyncReminders: false, silentSync: false });
      renderView();
      if (isSyncConfigured(state)) {
        try {
          ui.syncing = true;
          updateShellIndicators();
          const res = await smartSync(state);
          if (res?.state) state = res.state;
          ui.syncDirty = false;
          applyTheme(state.theme);
          saveState(state, { touch: false });
          snap = computeSnapshot(state);
          sound.stamp();
          renderView();
          showToast(state.sync?.lastMergeSummary || 'Saved sync config & synced!');
        } catch (err) {
          showToast(`Saved config, sync error: ${err?.message || err}`);
        } finally {
          ui.syncing = false;
          updateShellIndicators();
        }
      } else {
        showToast(
          state.sync.provider === 'gdrive'
            ? 'Saved! Tap "Sign in with Google" above to enable Google Drive Smart Sync.'
            : 'Saved sync settings',
        );
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.modal) closeModal();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ui.cmdQuery = '';
      ui.cmdIdx = 0;
      openModal('command-palette', {});
    }
  });

  // ---- Sectograph 60fps Direct Dial Drag-Scrubber & Live Analog Second Sweep ----
  let sectoDrag = null;
  let suppressNextSectoClick = false;

  function getSectoDayItems(dayName) {
    const cls = (state.academics?.schedule || [])
      .filter((c) => c.day === dayName && !c.cancelledToday)
      .map((c) => ({
        id: c.id,
        label: c.code || c.title || 'Class',
        startMins: sectoParseMins(c.start),
        endMins: sectoParseMins(c.end),
      }))
      .filter((x) => x.startMins !== null && x.endMins !== null && x.endMins > x.startMins);

    const blks = (state.academics?.timeBlocks || [])
      .filter((b) => b.day === dayName || b.day === 'Daily')
      .map((b) => ({
        id: b.id,
        label: b.title || 'Block',
        startMins: sectoParseMins(b.start),
        endMins: sectoParseMins(b.end),
      }))
      .filter((x) => x.startMins !== null && x.endMins !== null && x.endMins > x.startMins);

    const wdList = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const todayIdx = (new Date().getDay() + 6) % 7;
    const activeIdx = wdList.indexOf(dayName);
    const displayedDateISO = todayISO(activeIdx >= 0 ? activeIdx - todayIdx : 0);

    const gcal = (state.academics?.gcalEvents || [])
      .filter((ev) => (ev.date ? ev.date === displayedDateISO : ev.day === dayName))
      .map((ev) => ({
        id: ev.id,
        label: ev.title || 'GCal',
        startMins: sectoParseMins(ev.start),
        endMins: sectoParseMins(ev.end),
      }))
      .filter((x) => x.startMins !== null && x.endMins !== null && x.endMins > x.startMins);

    return [...cls, ...blks, ...gcal].sort((a, b) => a.startMins - b.startMins);
  }

  function applySectographScrubFrame(svg, rawMins, mode, activeDay) {
    const mins = ((Math.round(rawMins) % 1440) + 1440) % 1440;
    const is24 = mode === '24h';
    const hourDeg = is24
      ? (mins / 1440) * 360
      : (((mins % 720) / 720) * 360);
    const minDeg = (mins % 60) * 6;

    const handsGroup = svg.querySelector('#yd-secto-hands');
    if (handsGroup) {
      handsGroup.style.display = '';
      handsGroup.classList.add('is-scrub');
    }
    const hourHand = svg.querySelector('#yd-secto-hand-hour');
    if (hourHand) hourHand.setAttribute('transform', `rotate(${hourDeg.toFixed(2)} 160 160)`);
    const minHand = svg.querySelector('#yd-secto-hand-min');
    if (minHand) {
      minHand.style.display = is24 ? 'none' : '';
      minHand.setAttribute('transform', `rotate(${minDeg.toFixed(2)} 160 160)`);
    }
    const secHand = svg.querySelector('#yd-secto-hand-sec');
    if (secHand) secHand.style.display = 'none';

    const h24 = Math.floor(mins / 60) % 24;
    const mm = mins % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const meridiem = h24 >= 12 ? 'PM' : 'AM';

    const tagEl = svg.querySelector('#yd-secto-hub-tag');
    if (tagEl) {
      tagEl.textContent = 'PREVIEW';
      tagEl.classList.add('is-scrub');
    }
    const timeEl = svg.querySelector('#yd-secto-hub-time');
    if (timeEl) timeEl.textContent = `${h12}:${String(mm).padStart(2, '0')}`;
    const ampmEl = svg.querySelector('#yd-secto-hub-ampm');
    if (ampmEl) ampmEl.style.display = '';
    const secEl = svg.querySelector('#yd-secto-hub-sec');
    if (secEl) secEl.textContent = '';
    const merEl = svg.querySelector('#yd-secto-hub-meridiem');
    if (merEl) merEl.textContent = meridiem;

    const items = getSectoDayItems(activeDay);
    const hitItem = items.find((it) => mins >= it.startMins && mins < it.endMins) || null;
    const nextItem = !hitItem ? (items.find((it) => it.startMins > mins) || null) : null;

    const subEl = svg.querySelector('#yd-secto-hub-sub');
    if (subEl) {
      subEl.textContent = hitItem
        ? `${sectoFmtDur(hitItem.endMins - mins)} LEFT`
        : (nextItem ? `IN ${sectoFmtDur(nextItem.startMins - mins)}` : (items.length ? 'ALL DONE' : 'OPEN DAY'));
    }

    const statusEl = viewEl.querySelector('#yd-secto-status');
    if (statusEl) {
      if (hitItem) {
        statusEl.innerHTML = `Scrubbing <strong>${sectoFmt12(mins)}</strong> · inside <strong>${esc(hitItem.label)}</strong> (${sectoFmtDur(hitItem.endMins - mins)} left)`;
      } else if (nextItem) {
        statusEl.innerHTML = `Scrubbing <strong>${sectoFmt12(mins)}</strong> · free gap (${sectoFmtDur(nextItem.startMins - mins)} until <strong>${esc(nextItem.label)}</strong>)`;
      } else {
        statusEl.innerHTML = `Scrubbing <strong>${sectoFmt12(mins)}</strong> · open dial ahead`;
      }
    }

    for (const slice of svg.querySelectorAll('.yd-secto-slice')) {
      const sm = Number(slice.dataset.startMins);
      const em = Number(slice.dataset.endMins);
      slice.classList.toggle('is-scrub-hit', Number.isFinite(sm) && Number.isFinite(em) && mins >= sm && mins < em);
    }
  }

  function pointerDegFromCenter(clientX, clientY, cx, cy) {
    return (((Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90) % 360 + 360) % 360;
  }

  function sectoDegToClockMins(deg, mode, refMins) {
    if (mode === '24h') return (deg / 360) * 1440;
    if (mode === 'am') return (deg / 360) * 720;
    if (mode === 'pm') return 720 + (deg / 360) * 720;
    const raw12 = (deg / 360) * 720;
    const c1 = raw12;
    const c2 = raw12 + 720;
    const d1 = Math.min(Math.abs(c1 - refMins), 1440 - Math.abs(c1 - refMins));
    const d2 = Math.min(Math.abs(c2 - refMins), 1440 - Math.abs(c2 - refMins));
    return d1 <= d2 ? c1 : c2;
  }

  let subtabSwipe = null;

  viewEl.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;

    // 1. Direct End-Edge Resize Drag on selected Time Block knob!
    const resizeKnob = e.target.closest('#yd-secto-resize-knob');
    if (resizeKnob) {
      const svg = resizeKnob.closest('#yd-secto-svg');
      if (svg) {
        e.stopPropagation();
        const rect = svg.getBoundingClientRect();
        const startMins = Number(resizeKnob.dataset.startMins || 0);
        const endMins = Number(resizeKnob.dataset.endMins || startMins + 60);
        sectoDrag = {
          kind: 'resize',
          svg,
          knob: resizeKnob,
          blockId: resizeKnob.dataset.blockId,
          startMins,
          endMins,
          nextEndMins: endMins,
          knobR: Number(resizeKnob.dataset.r || 95),
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
          mode: svg.dataset.mode || 'live',
          activeDay: svg.dataset.activeDay || 'Mon',
          refMins: endMins,
          moved: true,
          prevDeg: pointerDegFromCenter(e.clientX, e.clientY, rect.left + rect.width / 2, rect.top + rect.height / 2),
          accMins: endMins,
        };
        svg.classList.add('is-dragging');
        try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
    }

    // 2. Sectograph Dial Scrubbing OR Tap Empty Wedge to Paint Block
    const svg = e.target.closest('#yd-secto-svg');
    if (svg) {
      if (e.target.closest('.yd-secto-hub-group')) return;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const normR = Math.hypot(e.clientX - cx, e.clientY - cy) / (rect.width / 2);
      sectoDrag = {
        kind: 'scrub',
        svg,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        cx,
        cy,
        normR,
        hitSlice: Boolean(e.target.closest('.yd-secto-slice')),
        mode: svg.dataset.mode || 'live',
        activeDay: svg.dataset.activeDay || 'Mon',
        refMins: Number(svg.dataset.refMins || 0),
        moved: false,
        prevDeg: 0,
        accMins: Number(svg.dataset.refMins || 0),
      };
      return;
    }

    // 3. Horizontal Subtab Swipe Gesture on mobile/touch
    if (
      e.pointerType === 'touch' &&
      !e.target.closest('input, textarea, select, .yd-week-scroll, .yd-subtabs')
    ) {
      subtabSwipe = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!sectoDrag || e.pointerId !== sectoDrag.pointerId) return;
    const dist = Math.hypot(e.clientX - sectoDrag.startX, e.clientY - sectoDrag.startY);
    const deg = pointerDegFromCenter(e.clientX, e.clientY, sectoDrag.cx, sectoDrag.cy);

    if (sectoDrag.kind === 'resize') {
      let deltaDeg = deg - sectoDrag.prevDeg;
      if (deltaDeg > 180) deltaDeg -= 360;
      if (deltaDeg < -180) deltaDeg += 360;
      sectoDrag.prevDeg = deg;
      const stepScale = sectoDrag.mode === '24h' ? 1440 : 720;
      sectoDrag.accMins = Math.max(
        sectoDrag.startMins + 15,
        Math.min(23 * 60 + 55, sectoDrag.accMins + (deltaDeg / 360) * stepScale),
      );
      const snapped = Math.max(
        sectoDrag.startMins + 15,
        Math.min(23 * 60 + 55, Math.round(sectoDrag.accMins / 15) * 15),
      );
      sectoDrag.nextEndMins = snapped;
      const kDeg = sectoDrag.mode === '24h' ? (snapped / 1440) * 360 : (((snapped % 720) / 720) * 360);
      const rad = ((kDeg - 90) * Math.PI) / 180;
      const kx = 160 + sectoDrag.knobR * Math.cos(rad);
      const ky = 160 + sectoDrag.knobR * Math.sin(rad);
      for (const cEl of sectoDrag.knob.querySelectorAll('circle')) {
        cEl.setAttribute('cx', kx.toFixed(1));
        cEl.setAttribute('cy', ky.toFixed(1));
      }
      const statusEl = viewEl.querySelector('#yd-secto-status');
      if (statusEl) {
        statusEl.innerHTML = `Resizing block → <strong>${sectoFmt12(snapped)}</strong> (${sectoFmtDur(snapped - sectoDrag.startMins)})`;
      }
      return;
    }

    if (!sectoDrag.moved) {
      if (dist < 5) return;
      sectoDrag.moved = true;
      sectoDrag.svg.classList.add('is-dragging');
      try { sectoDrag.svg.setPointerCapture(e.pointerId); } catch (_) {}

      sectoDrag.accMins = sectoDegToClockMins(deg, sectoDrag.mode, sectoDrag.refMins);
      sectoDrag.prevDeg = deg;
      applySectographScrubFrame(sectoDrag.svg, sectoDrag.accMins, sectoDrag.mode, sectoDrag.activeDay);
      return;
    }

    // Continuous shortest-arc angular delta so rotating past 12:00 glides smoothly with zero wall!
    let deltaDeg = deg - sectoDrag.prevDeg;
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;
    sectoDrag.prevDeg = deg;

    if (sectoDrag.mode === '24h') {
      sectoDrag.accMins = (((sectoDrag.accMins + (deltaDeg / 360) * 1440) % 1440) + 1440) % 1440;
    } else if (sectoDrag.mode === 'am') {
      sectoDrag.accMins = (((sectoDrag.accMins + (deltaDeg / 360) * 720) % 720) + 720) % 720;
    } else if (sectoDrag.mode === 'pm') {
      sectoDrag.accMins = 720 + ((((sectoDrag.accMins - 720) + (deltaDeg / 360) * 720) % 720) + 720) % 720;
    } else {
      sectoDrag.accMins = (((sectoDrag.accMins + (deltaDeg / 360) * 720) % 1440) + 1440) % 1440;
    }

    applySectographScrubFrame(sectoDrag.svg, sectoDrag.accMins, sectoDrag.mode, sectoDrag.activeDay);
  });

  function finishSectoDrag(e) {
    // Handle horizontal subtab swipe completion
    if (subtabSwipe && e && e.pointerId === subtabSwipe.pointerId) {
      const dx = e.clientX - subtabSwipe.x0;
      const dy = e.clientY - subtabSwipe.y0;
      subtabSwipe = null;
      if (Math.abs(dx) > 68 && Math.abs(dx) > Math.abs(dy) * 1.8 && !ui.modal) {
        const subMaps = {
          tasks: { key: 'tasksSub', list: ['priority', 'split', 'apps', 'tips'] },
          finance: { key: 'finSub', list: ['cashflow', 'invest'] },
          notes: { key: 'notesSub', list: ['notes', 'journal', 'growth'] },
          desk: { key: 'deskSub', list: ['account', 'themes', 'motion', 'reminders'] },
        };
        const cfg = subMaps[ui.tab];
        if (cfg) {
          const curVal = ui[cfg.key] === 'sync' ? 'account' : ui[cfg.key];
          const curIdx = Math.max(0, cfg.list.indexOf(curVal));
          const nextIdx = dx < 0 ? Math.min(cfg.list.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
          if (nextIdx !== curIdx) {
            ui[cfg.key] = cfg.list[nextIdx];
            sound.tab();
            renderView();
          }
        }
      }
    }

    if (!sectoDrag || (e && e.pointerId !== undefined && e.pointerId !== sectoDrag.pointerId)) return;
    const finished = sectoDrag;
    sectoDrag = null;
    finished.svg.classList.remove('is-dragging');
    try { finished.svg.releasePointerCapture(finished.pointerId); } catch (_) {}

    if (finished.kind === 'resize') {
      suppressNextSectoClick = true;
      setTimeout(() => { suppressNextSectoClick = false; }, 140);
      const blk = (state.academics?.timeBlocks || []).find((b) => b.id === finished.blockId);
      if (blk && finished.nextEndMins !== finished.endMins) {
        blk.end = sectoFmtHHMM(finished.nextEndMins);
        sound.stamp();
        persist({ resyncReminders: false });
        renderView();
        showToast(`Resized "${blk.title}" → ${sectoFmt12(finished.nextEndMins)} (${sectoFmtDur(finished.nextEndMins - finished.startMins)})`);
      } else {
        renderView();
      }
      return;
    }

    if (finished.moved) {
      suppressNextSectoClick = true;
      setTimeout(() => { suppressNextSectoClick = false; }, 120);
      ui.sectoScrubMins = ((Math.round(finished.accMins) % 1440) + 1440) % 1440;
      sound.click();
      renderView();
      return;
    }

    // Tap empty ring gap -> open + Time Block pre-filled with exact surrounding free gap!
    if (
      e && e.type === 'pointerup' &&
      !finished.hitSlice &&
      finished.normR >= 0.36 && finished.normR <= 0.85
    ) {
      const deg = pointerDegFromCenter(finished.startX, finished.startY, finished.cx, finished.cy);
      const rawTapMins = sectoDegToClockMins(deg, finished.mode, finished.refMins);
      const snappedStart = Math.max(0, Math.min(23 * 60 + 30, Math.floor(rawTapMins / 15) * 15));
      const dayItems = getSectoDayItems(finished.activeDay);
      const insideItem = dayItems.find((it) => rawTapMins >= it.startMins && rawTapMins < it.endMins);
      if (!insideItem) {
        const nextItem = dayItems.find((it) => it.startMins > snappedStart);
        const naturalEnd = nextItem
          ? Math.min(nextItem.startMins, snappedStart + 90)
          : Math.min(23 * 60 + 45, snappedStart + 60);
        const finalEnd = Math.max(snappedStart + 30, naturalEnd);
        sound.click();
        openModal('block-sheet', {
          day: finished.activeDay,
          start: sectoFmtHHMM(snappedStart),
          end: sectoFmtHHMM(Math.min(23 * 60 + 45, finalEnd)),
        });
      }
    }
  }

  window.addEventListener('pointerup', finishSectoDrag);
  window.addEventListener('pointercancel', finishSectoDrag);

  viewEl.addEventListener('click', (e) => {
    if (suppressNextSectoClick && e.target.closest('#yd-secto-svg')) {
      e.stopPropagation();
      e.preventDefault();
      suppressNextSectoClick = false;
    }
  }, true);

  function tickSectographHands() {
    if (document.hidden || ui.tab !== 'today' || sectoDrag?.moved) return;
    const svg = viewEl.querySelector('#yd-secto-svg');
    if (!svg || svg.dataset.live !== 'true') return;
    const d = new Date();
    const h24 = d.getHours();
    const m = d.getMinutes();
    const s = d.getSeconds();
    const nowM = h24 * 60 + m + s / 60;
    const mode = svg.dataset.mode || 'live';
    const winStart = Number(svg.dataset.winStart || 0);
    const winEnd = Number(svg.dataset.winEnd || 720);

    const secHand = svg.querySelector('#yd-secto-hand-sec');
    if (secHand) secHand.setAttribute('transform', `rotate(${(s * 6).toFixed(1)} 160 160)`);
    const minHand = svg.querySelector('#yd-secto-hand-min');
    if (minHand) minHand.setAttribute('transform', `rotate(${((m + s / 60) * 6).toFixed(2)} 160 160)`);
    const hourHand = svg.querySelector('#yd-secto-hand-hour');
    if (hourHand) {
      const hDeg = mode === 'live'
        ? ((((nowM / 720) * 360) % 360) + 360) % 360
        : ((nowM - winStart) / Math.max(1, winEnd - winStart)) * 360;
      hourHand.setAttribute('transform', `rotate(${hDeg.toFixed(2)} 160 160)`);
    }
    const timeEl = svg.querySelector('#yd-secto-hub-time');
    if (timeEl) {
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      timeEl.textContent = `${h12}:${String(m).padStart(2, '0')}`;
    }
    const secEl = svg.querySelector('#yd-secto-hub-sec');
    if (secEl) secEl.textContent = `:${String(s).padStart(2, '0')}`;
  }

  setInterval(tickSectographHands, 1000);

  setInterval(() => {
    if (document.hidden || ui.modal || sectoDrag) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    snap = computeSnapshot(state);
    applyTheme(state.theme);
    if (ui.tab === 'today' || ui.tab === 'schedule') renderView();
  }, 30_000);

  applyTheme(state.theme);
  configureSound();
  renderView();
  startDeskLoop();

  syncScheduledReminders(snap?.reminders, snap?.schedule?.hero, state.reminders, {
    onInAppBanner: (t, b) => {
      sound.bell();
      showToast(`🔔 ${t} — ${b}`, { duration: 5500 });
    },
  });

  return {
    getState: () => state,
    getSnapshot: () => snap,
    navigate,
    destroy: () => { if (rafId) cancelAnimationFrame(rafId); },
  };
}
