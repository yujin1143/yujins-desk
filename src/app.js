/* ==========================================================================
   YUJIN's Desk v5.1 — Application Controller (Rust WebAssembly Powered)
   - Interactive live pixel-art desk scenes reflecting your actual section data
   - Dynamic Time-of-Day lighting (Morning Sunlight, Noon, Sunset, Midnight)
   - Lively 6-track Web Audio Desk Jukebox with topbar Now-Playing control
   - Full PUPSIS Integration (Smart Paste Live Preview, Bookmarklet, Hash Bridge)
   - Summer/Midyear 2-6u rules · Academic & Life Tips · Edit Money Holdings
   - Zero LaTeX · Zero Cats · Zero native prompt/confirm · Zero click blockers
   ========================================================================== */

import { loadState, saveState, createStarterState, uid, todayISO, SUBJECT_COLORS } from './core/store.js';
import {
  initRustEngine,
  computeSnapshot,
  parseQuickDeadline,
  parsePupsisGrades,
  parsePupsisSchedule,
  exportIcs,
  resolveTheme,
  listThemePresets,
  encodeThemeCode,
  decodeThemeCode,
  renderDeskSceneToCanvas,
  currentClockInfo,
} from './core/wasm-bridge.js';
import { DESK_SECTIONS, pixelIcon } from './core/pixel-art.js';
import { sound, MUSIC_TRACKS } from './core/sound.js';
import { launchPixelConfetti } from './core/confetti.js';
import {
  probeDesktopBridge,
  requestOutsidePermission,
  sendOutsideNotification,
  syncScheduledReminders,
} from './core/reminders-client.js';
import { smartSync, createPairingCode, parsePairingCode, isSyncConfigured } from './core/sync.js';
import { esc } from './core/utils.js';

import { resolveTimePhase } from './modules/desk-banner.js';
import { renderTodayView } from './modules/today.js';
import { renderScheduleView } from './modules/schedule.js';
import { renderGradesView } from './modules/grades.js';
import { renderTasksView } from './modules/tasks.js';
import { renderFinanceView } from './modules/finance.js';
import { renderNotesView } from './modules/notes.js';
import { renderDeskView } from './modules/desk.js';

const TAB_ORDER = DESK_SECTIONS.map((s) => s.id);

const PUPSIS_BOOKMARKLET =
  "javascript:(function(){var rows=[];document.querySelectorAll('table tr').forEach(function(tr){var c=[].slice.call(tr.querySelectorAll('td,th')).map(function(e){return e.innerText.replace(/\\s+/g,' ').trim();}).filter(Boolean);if(c.length>=2)rows.push(c.join('\\t'));});if(!rows.length){alert('Open your PUPSIS Grades or Schedule page first!');return;}var tsv=rows.join('\\n');if(navigator.clipboard)navigator.clipboard.writeText(tsv).catch(function(){});prompt('Copied '+rows.length+' PUPSIS rows! Press Ctrl+C if needed, then paste into YUJIN\\'s Desk:',tsv);})();";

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
    tasksSub: 'priority',
    tipCategory: 'all',
    batchFilter: 'all',
    finSub: 'cashflow',
    notesSub: 'notes',
    noteQuery: '',
    noteTag: 'all',
    deskSub: 'themes',
    stampingTaskId: null,
    undoTask: null,
    undoTimer: null,
    timerSecs: 25 * 60,
    timerRunning: false,
    timerHandle: null,
    modal: null,
    quickDraft: null,
    syncing: false,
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
            <div class="yd-brand-name">YUJIN's Desk</div>
            <div class="yd-brand-sub yd-label">RUST DESK v5.1</div>
          </div>
        </div>
        <nav class="yd-side-nav" id="yd-side-nav"></nav>
        <div class="yd-side-foot">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="nav" data-tab="desk" data-sub="motion">
            ${pixelIcon('sound', 14)} Desk Music
          </button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="nav" data-tab="desk" data-sub="reminders">
            ${pixelIcon('bell', 14)} Reminders
          </button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm yd-w-full" data-action="nav" data-tab="desk" data-sub="themes">
            ${pixelIcon('desk', 14)} Theme Picker
          </button>
        </div>
      </aside>

      <div class="yd-main-wrap">
        <header class="yd-topbar">
          <div class="yd-top-brand" data-action="nav" data-tab="today" role="button" tabindex="0">
            <span class="yd-accent-text">${pixelIcon('today', 18)}</span>
            <span class="yd-top-title">YUJIN's Desk</span>
          </div>
          <div class="yd-top-actions">
            <span id="yd-timer-chip" class="yd-timer-chip" style="display:none;" data-action="nav" data-tab="tasks" data-sub="tips"></span>
            <button type="button" class="yd-music-pill" id="yd-music-pill" data-action="cycle-ambience" title="Click to switch lively desk music">
              ${pixelIcon('sound', 14)}
              <span id="yd-music-lbl">Music</span>
              <span class="yd-eq-bars" id="yd-eq-bars"><i></i><i></i><i></i></span>
            </button>
            <button type="button" class="yd-top-btn" data-action="nav" data-tab="desk" data-sub="reminders" title="Outside Reminders" aria-label="Reminders">
              ${pixelIcon('bell', 16)}
            </button>
            <button type="button" class="yd-top-btn" data-action="nav" data-tab="desk" data-sub="themes" title="Themes & Desk Studio" aria-label="Themes">
              ${pixelIcon('desk', 16)}
            </button>
          </div>
        </header>

        <main class="yd-view" id="yd-view" tabindex="-1"></main>
      </div>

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
  const timerChipEl = rootEl.querySelector('#yd-timer-chip');
  const musicPillEl = rootEl.querySelector('#yd-music-pill');
  const musicLblEl = rootEl.querySelector('#yd-music-lbl');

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

  function updateMusicPill() {
    const tr = MUSIC_TRACKS.find((x) => x.id === (state.settings?.ambience || 'off')) || MUSIC_TRACKS[0];
    const playing = tr.id !== 'off';
    musicLblEl.textContent = playing ? tr.short : 'Music';
    musicPillEl.classList.toggle('is-playing', playing);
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
    });
    updateMusicPill();
  }

  function persist({ resyncReminders = true, silentSync = true } = {}) {
    saveState(state);
    snap = computeSnapshot(state);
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
      try {
        const res = await smartSync(state);
        if (res?.state) state = res.state;
        saveState(state, { touch: false });
      } catch (_) {}
      ui.syncing = false;
    }, 2200);
  }

  function renderNavs() {
    const dueCount = snap?.deadlines?.activeCount || 0;
    sideNavEl.innerHTML = DESK_SECTIONS.map((s) => `
      <button type="button" class="yd-nav-item ${ui.tab === s.id ? 'is-active' : ''}" data-action="nav" data-tab="${s.id}">
        <span class="yd-nav-ico">${pixelIcon(s.icon, 18)}</span>
        <span class="yd-nav-txt">${esc(s.label)}</span>
        ${s.id === 'tasks' && dueCount > 0 ? `<span class="yd-nav-badge">${dueCount}</span>` : ''}
      </button>
    `).join('');

    const dockTabs = DESK_SECTIONS.slice(0, 6);
    dockEl.innerHTML = dockTabs.map((s) => `
      <button type="button" class="yd-dock-btn ${ui.tab === s.id ? 'is-active' : ''}" data-action="nav" data-tab="${s.id}">
        <span class="yd-dock-ico">${pixelIcon(s.icon, 19)}</span>
        <span class="yd-dock-lbl">${esc(s.shortLabel)}</span>
      </button>
    `).join('');
  }

  function updateTimerChip() {
    if (!ui.timerRunning) {
      timerChipEl.style.display = 'none';
      return;
    }
    const m = Math.floor(ui.timerSecs / 60);
    const s = ui.timerSecs % 60;
    timerChipEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    timerChipEl.style.display = 'inline-flex';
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
        openModal('pupsis-hub', { mode: 'sched' });
      } else if (px < 126) {
        ui.schedMode = ui.schedMode === 'day' ? 'week' : 'day';
        sound.tab();
        renderView();
      } else {
        sound.click();
        openModal('class-sheet', {});
      }
    } else if (ui.tab === 'grades') {
      if (px < 58) {
        sound.click();
        openModal('subject-sheet', {});
      } else if (px < 158) {
        sound.click();
        openModal('pupsis-hub', { mode: 'grades' });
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
    } else if (type === 'pupsis-hub') {
      const mode = payload.mode === 'sched' ? 'sched' : 'grades';
      title = 'PUPSIS Integration Hub';
      body = `
        <div class="yd-form-stack">
          <div class="yd-seg-switch" style="margin-bottom:2px;">
            <button type="button" class="yd-seg-btn ${mode === 'grades' ? 'is-active' : ''}" data-action="pupsis-mode" data-mode="grades">Import Grades</button>
            <button type="button" class="yd-seg-btn ${mode === 'sched' ? 'is-active' : ''}" data-action="pupsis-mode" data-mode="sched">Import Class Schedule</button>
          </div>
          <div class="yd-caption yd-muted">
            <strong>100% Private (zero PUP password stored):</strong> Open <code>sisstudents.pup.edu.ph</code> → select & copy your ${mode === 'grades' ? 'Grades table' : 'Class Schedule / COR rows'} → paste below. Rust previews every row live before importing!
          </div>
          <form class="yd-form-stack" data-form="${mode === 'grades' ? 'pupsis-grades' : 'pupsis-sched'}">
            <textarea class="yd-textarea yd-mono" name="raw" id="yd-pupsis-raw" rows="5" placeholder="${mode === 'grades' ? 'COMP 20073\tData Structures and Algorithms\t3.0\t1.25\nMATH 014\tDifferential Calculus\t3.0\t1.50' : 'COMP 006 | Data Structures | MWF 10:30AM-12:00PM | Lab 302\nMATH 014 | Differential Calculus | TTH 7:30AM-9:00AM | S404'}" required></textarea>
            <div id="yd-pupsis-preview" class="yd-pupsis-preview yd-caption yd-muted">Paste PUPSIS rows above to see live Rust parse preview...</div>
            <div class="yd-modal-foot">
              <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="yd-btn yd-btn-accent">Import ${mode === 'grades' ? 'Grades' : 'Schedule'}</button>
            </div>
          </form>
          <div class="yd-share-code-box">
            <div class="yd-label yd-muted">1-CLICK PUPSIS BOOKMARKLET & EXTENSION</div>
            <div class="yd-caption yd-muted" style="margin:4px 0 8px;">Copy this safe bookmarklet into Chrome/Edge bookmarks, click it while viewing PUPSIS, then paste here — or load the included <code>pupsis-extension/</code> folder for automatic 1-click import!</div>
            <div class="yd-row-gap yd-wrap">
              <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="copy-bookmarklet">Copy PUPSIS Bookmarklet</button>
              <a class="yd-btn yd-btn-ghost yd-btn-sm" href="https://sisstudents.pup.edu.ph/" target="_blank" rel="noopener" style="text-decoration:none;">Open PUPSIS ↗</a>
            </div>
          </div>
        </div>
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
    } else if (type === 'add-app') {
      title = 'New Application';
      body = `
        <form class="yd-form-stack" data-form="save-app">
          <input class="yd-input" type="text" name="title" placeholder="Opportunity title (e.g. DOST Scholarship / OJT)" required/>
          <div class="yd-form-row">
            <input class="yd-input" type="text" name="org" placeholder="Organization / Company" required/>
            <select class="yd-select" name="category">
              ${['Internship', 'Scholarship', 'OJT', 'Training', 'Competition'].map((c) => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div class="yd-form-row">
            <input class="yd-input" type="date" name="deadline" value="${todayISO(14)}"/>
            <input class="yd-input" type="number" step="0.05" name="minGwa" placeholder="Max GWA req (optional, e.g. 2.00)"/>
          </div>
          <input class="yd-input" type="text" name="docs" placeholder="Required docs (comma-separated: Resume, COR, COG)"/>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Save Application</button>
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
      title = 'Add Required Document';
      body = `
        <form class="yd-form-stack" data-form="save-doc">
          <input type="hidden" name="appId" value="${esc(payload.appId || '')}"/>
          <input class="yd-input" type="text" name="name" placeholder="e.g. Certified True Copy of Grades (COG)" required/>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Add Document</button>
          </div>
        </form>
      `;
    } else if (type === 'paste-pairing') {
      title = 'Paste 1-Tap Device Pairing Code';
      body = `
        <form class="yd-form-stack" data-form="save-pairing">
          <div class="yd-caption yd-muted">Paste the pairing code copied from your other Windows PC or Android phone.</div>
          <textarea class="yd-textarea yd-mono" name="raw" rows="4" placeholder="YUJIN-PAIR-..." required></textarea>
          <div class="yd-modal-foot">
            <button type="button" class="yd-btn yd-btn-ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="yd-btn yd-btn-accent">Load Pairing Code</button>
          </div>
        </form>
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
        <div class="yd-sheet yd-notch" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="yd-sheet-grab"></div>
          <div class="yd-card-head" style="margin-bottom:12px;">
            <h2 class="yd-hero-title">${esc(title)}</h2>
            <button type="button" class="yd-icon-btn" data-action="close-modal" aria-label="Close">×</button>
          </div>
          ${body}
        </div>
      </div>
    `;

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

    // Wire live Rust PUPSIS preview inside PUPSIS Hub modal!
    if (type === 'pupsis-hub') {
      const mode = payload.mode === 'sched' ? 'sched' : 'grades';
      const ta = modalHostEl.querySelector('#yd-pupsis-raw');
      const prev = modalHostEl.querySelector('#yd-pupsis-preview');
      ta?.focus();
      ta?.addEventListener('input', () => {
        const rows = mode === 'grades' ? parsePupsisGrades(ta.value) : parsePupsisSchedule(ta.value);
        if (!rows.length) {
          prev.textContent = ta.value.trim()
            ? 'No PUPSIS rows detected yet — try copying full table rows from PUPSIS.'
            : 'Paste PUPSIS rows above to see live Rust parse preview...';
          return;
        }
        prev.innerHTML = `<strong class="yd-good">Detected ${rows.length} ${mode === 'grades' ? 'subject(s)' : 'class slot(s)'}:</strong> `
          + rows.slice(0, 4).map((r) => mode === 'grades'
            ? `${esc(r.code)} (${esc(r.units)}u · ${esc(r.grade)})`
            : `${esc(r.code)} (${esc(r.day)} ${esc(r.start || 'TBA')})`).join(' · ')
          + (rows.length > 4 ? ` +${rows.length - 4} more` : '');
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

  function startFocusTimer(mins) {
    clearInterval(ui.timerHandle);
    ui.timerSecs = mins * 60;
    ui.timerRunning = true;
    sound.lamp();
    updateTimerChip();
    showToast(`Focus sprint started: ${mins}m!`);
    ui.timerHandle = setInterval(() => {
      ui.timerSecs -= 1;
      if (ui.timerSecs <= 0) {
        clearInterval(ui.timerHandle);
        ui.timerRunning = false;
        ui.timerSecs = 0;
        updateTimerChip();
        sound.celebrate();
        sendOutsideNotification("Sprint Complete!", "Your YUJIN's Desk focus timer finished.", {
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
    if (ui.tab === 'tasks') renderView();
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
      state.academics.tasks = (state.academics.tasks || []).filter((t) => t.id !== btn.dataset.id);
      sound.click();
      persist();
      renderView();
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
      state.academics.schedule = (state.academics.schedule || []).filter((c) => c.id !== btn.dataset.id);
      closeModal();
      sound.click();
      persist();
      renderView();
      showToast('Class removed');
    } else if (action === 'open-pupsis-hub') {
      sound.click();
      openModal('pupsis-hub', { mode: btn.dataset.mode || 'grades' });
    } else if (action === 'pupsis-mode') {
      sound.click();
      openModal('pupsis-hub', { mode: btn.dataset.mode || 'grades' });
    } else if (action === 'copy-bookmarklet') {
      try { await navigator.clipboard.writeText(PUPSIS_BOOKMARKLET); } catch (_) {}
      sound.click();
      showToast('Copied PUPSIS Bookmarklet! Paste as a bookmark URL in Chrome/Edge.');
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
      openModal('add-app', {});
    } else if (action === 'add-app-doc') {
      sound.click();
      openModal('add-doc', { appId: btn.dataset.id });
    } else if (action === 'delete-app') {
      state.academics.applications = (state.academics.applications || []).filter((a) => a.id !== btn.dataset.id);
      sound.click();
      persist();
      renderView();
    } else if (action === 'start-timer') {
      startFocusTimer(Number(btn.dataset.mins || 25));
    } else if (action === 'stop-timer') {
      clearInterval(ui.timerHandle);
      ui.timerRunning = false;
      updateTimerChip();
      sound.click();
      renderView();
    } else if (action === 'fin-sub') {
      ui.finSub = btn.dataset.sub;
      sound.tab();
      renderView();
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
      state.finance.transactions = (state.finance.transactions || []).filter((t) => t.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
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
      state.notes.items = (state.notes.items || []).filter((n) => n.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
    } else if (action === 'export-notes-md') {
      const md = (state.notes.items || [])
        .map((n) => `# ${n.title}\nTags: ${(n.tags || []).map((t) => `#${t}`).join(' ')}\n\n${n.body}\n`)
        .join('\n---\n\n');
      downloadTextFile('yujins-desk-notes.md', 'text/markdown', md);
      sound.click();
      showToast('Exported notes (.md)!');
    } else if (action === 'delete-journal') {
      state.notes.journal = (state.notes.journal || []).filter((j) => j.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: false });
      renderView();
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
      state.reminders.custom = (state.reminders.custom || []).filter((r) => r.id !== btn.dataset.id);
      sound.click();
      persist({ resyncReminders: true });
      renderView();
    } else if (action === 'sync-now') {
      if (!isSyncConfigured(state)) {
        showToast('Enter a GitHub token or Supabase keys first.');
        return;
      }
      showToast('Syncing desk across devices...');
      try {
        const res = await smartSync(state);
        if (res?.state) state = res.state;
        applyTheme(state.theme);
        saveState(state, { touch: false });
        snap = computeSnapshot(state);
        sound.stamp();
        renderView();
        showToast(`Synced cleanly (${res?.direction || 'ok'})!`);
      } catch (err) {
        showToast(`Sync failed: ${err?.message || err}`);
      }
    } else if (action === 'copy-pairing') {
      const code = createPairingCode(state);
      try { await navigator.clipboard.writeText(code); } catch (_) {}
      sound.click();
      showToast('Copied 1-Tap Device Pairing Code!');
    } else if (action === 'paste-pairing') {
      sound.click();
      openModal('paste-pairing', {});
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
    } else if (kind === 'pupsis-grades') {
      const parsed = parsePupsisGrades(String(fd.get('raw') || ''));
      const sem = (state.academics.semesters || []).find((s) => s.id === state.academics.activeSemesterId)
        || state.academics.semesters[0];
      if (!parsed.length) {
        showToast('Could not detect grade rows. Copy full PUPSIS rows.');
        return;
      }
      for (const s of parsed) sem.subjects.push({ id: uid('sub'), ...s });
      closeModal();
      sound.celebrate();
      persist({ resyncReminders: false });
      renderView();
      showToast(`Imported ${parsed.length} PUPSIS subjects!`);
    } else if (kind === 'pupsis-sched') {
      const parsed = parsePupsisSchedule(String(fd.get('raw') || ''));
      if (!parsed.length) {
        showToast('Could not detect class rows. Copy full PUPSIS schedule rows.');
        return;
      }
      parsed.forEach((c, idx) => {
        state.academics.schedule.push({
          id: uid('cls'),
          ...c,
          color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
          cancelledToday: false,
        });
      });
      closeModal();
      sound.celebrate();
      persist();
      renderView();
      showToast(`Imported ${parsed.length} PUPSIS class slots!`);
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
      const docsRaw = String(fd.get('docs') || '').trim();
      const docs = docsRaw
        ? docsRaw.split(',').map((d) => d.trim()).filter(Boolean).map((name) => ({ name, done: false }))
        : [{ name: 'Resume / CV', done: false }, { name: 'Copy of Grades', done: false }];
      const minGwaRaw = String(fd.get('minGwa') || '').trim();
      state.academics.applications.unshift({
        id: uid('app'),
        title: String(fd.get('title') || '').trim(),
        org: String(fd.get('org') || '').trim(),
        category: String(fd.get('category') || 'Internship'),
        status: 'Preparing Docs',
        deadline: String(fd.get('deadline') || todayISO(14)),
        minGwa: minGwaRaw ? Number(minGwaRaw) : null,
        docs,
      });
      closeModal();
      sound.stamp();
      persist();
      renderView();
      showToast('Added application!');
    } else if (kind === 'save-doc') {
      const appId = String(fd.get('appId') || '');
      const name = String(fd.get('name') || '').trim();
      const app = (state.academics.applications || []).find((a) => a.id === appId);
      if (app && name) {
        app.docs = [...(app.docs || []), { name, done: false }];
        closeModal();
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        showToast(`Added document "${name}"`);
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
    } else if (kind === 'save-pairing') {
      const raw = String(fd.get('raw') || '').trim();
      if (!raw) return;
      try {
        const decoded = parsePairingCode(raw);
        state.sync = { ...state.sync, ...decoded };
        closeModal();
        sound.click();
        persist({ resyncReminders: false });
        renderView();
        showToast('Pairing code loaded! Tap Sync Now.');
      } catch (err) {
        showToast(`Invalid pairing code: ${err?.message || err}`);
      }
    } else if (kind === 'save-sync') {
      state.sync.provider = String(fd.get('provider') || 'github');
      state.sync.deviceName = String(fd.get('deviceName') || state.sync.deviceName || 'Desk');
      if (state.sync.provider === 'supabase') {
        state.sync.url = String(fd.get('url') || '').trim();
        state.sync.anonKey = String(fd.get('anonKey') || '').trim();
        state.sync.syncId = String(fd.get('syncId') || '').trim();
      } else {
        state.sync.ghToken = String(fd.get('ghToken') || '').trim();
        state.sync.gistId = String(fd.get('gistId') || '').trim();
      }
      persist({ resyncReminders: false, silentSync: false });
      renderView();
      if (isSyncConfigured(state)) {
        try {
          const res = await smartSync(state);
          if (res?.state) state = res.state;
          saveState(state, { touch: false });
          snap = computeSnapshot(state);
          renderView();
          showToast('Saved sync config & synced!');
        } catch (err) {
          showToast(`Saved config, sync error: ${err?.message || err}`);
        }
      } else {
        showToast('Saved sync settings');
      }
    }
  });

  // Auto-import payload sent from our PUPSIS Chrome/Edge Extension via URL hash!
  function checkPupsisHashImport() {
    const hash = window.location?.hash || '';
    if (hash.startsWith('#pupsis-grades=')) {
      const raw = decodeURIComponent(hash.slice('#pupsis-grades='.length));
      const parsed = parsePupsisGrades(raw);
      if (parsed.length) {
        const sem = state.academics.semesters[0];
        for (const s of parsed) sem.subjects.push({ id: uid('sub'), ...s });
        persist({ resyncReminders: false });
        ui.tab = 'grades';
        showToast(`Auto-imported ${parsed.length} PUPSIS grades!`);
      }
      history.replaceState(null, '', window.location.pathname + window.location.search);
    } else if (hash.startsWith('#pupsis-sched=')) {
      const raw = decodeURIComponent(hash.slice('#pupsis-sched='.length));
      const parsed = parsePupsisSchedule(raw);
      if (parsed.length) {
        parsed.forEach((c, idx) => {
          state.academics.schedule.push({ id: uid('cls'), ...c, color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length], cancelledToday: false });
        });
        persist();
        ui.tab = 'schedule';
        showToast(`Auto-imported ${parsed.length} PUPSIS classes!`);
      }
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.modal) closeModal();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openModal('quick-add', {});
    }
  });

  setInterval(() => {
    if (document.hidden || ui.modal) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    snap = computeSnapshot(state);
    applyTheme(state.theme);
    if (ui.tab === 'today' || ui.tab === 'schedule') renderView();
  }, 30_000);

  checkPupsisHashImport();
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
