/* ==========================================================================
   Mingming v2 — Main Application Shell & Roaming AI Cat Integration
   Mounts a persistent shell (#mm-view + #mm-roam-host) so app re-renders
   never interrupt the roaming pixel cat or its floating AI chat bubble!
   ========================================================================== */

import { generateScheduleICS, parseICSFile } from './core/calendar.js';
import { CAT_COATS, CAT_HATS, getLevelTitle, getSectionCat, getSectionKey, xpForNextLevel } from './core/cat.js';
import { applyStudyIntegrationToState, extractStudyFile, integrateStudyFile } from './core/file-ai.js';
import {
  PUPSIS_BOOKMARKLET,
  SAMPLE_PUPSIS_GRADES,
  SAMPLE_PUPSIS_MULTI_SEM,
  SAMPLE_PUPSIS_SCHEDULE,
  isNstpSubject,
  parseHashPupsisPayload,
  parsePupsisGrades,
  parsePupsisMultiSemester,
  parsePupsisSchedule,
} from './core/pupsis.js';
import { createRoamingCat } from './core/roaming-cat.js';
import { sound } from './core/sound.js';
import { createBlankState, createStarterState, loadState, saveState, todayISO, uid } from './core/store.js';
import { SUPABASE_SQL_SETUP, pullStateFromSupabase, pushStateToSupabase } from './core/sync.js';
import { esc, pixelIcon } from './core/utils.js';
import { renderAcademics } from './modules/academics.js';
import {
  askRealAI,
  buildLifeContextSnapshot,
  generateStudyFromNotesOffline,
  renderAI,
  runLocalDecision,
} from './modules/ai.js';
import { renderFinance } from './modules/finance.js';
import { detectAndLogNewPRs, generateWorkoutPlan } from './modules/fitness.js';
import { renderHealth } from './modules/health.js';
import { renderHome } from './modules/home.js';
import { renderNotes } from './modules/notes.js';

export function bootMingming(rootEl) {
  let state = loadState();
  sound.configure({ enabled: state.settings.sfxEnabled, volume: state.settings.sfxVolume });

  // Mount persistent wrapper once so roaming cat never flickers on view re-renders
  rootEl.innerHTML = `
    <div id="mm-shell" class="mm-app" data-theme="${esc(state.settings.theme || 'oat')}">
      <div id="mm-view"></div>
      <div id="mm-roam-host"></div>
    </div>
  `;
  const shellEl = rootEl.querySelector('#mm-shell');
  const viewEl = rootEl.querySelector('#mm-view');
  const roamHostEl = rootEl.querySelector('#mm-roam-host');

  const ui = {
    tab: 'home',
    acadSub: 'priority',
    notesSub: 'notes',
    financeSub: 'budget',
    healthSub: 'trainer',
    prioFixedOnly: false,
    taskBatchMode: false,
    appCategory: 'All',
    noteTag: '',
    noteQuery: '',
    editingNoteId: null,
    selectedMood: 'calm',
    fcDeck: 'All',
    fcIdx: 0,
    fcFlipped: false,
    ppIdx: 0,
    ppShowHint: false,
    ppShowSol: false,
    ppScratch: '',
    whatIfTarget: 1.50,
    whatIfUnits: 18,
    simMonthly: 1000,
    simRate: 7,
    simYears: 5,
    aiDecisionMode: 'next',
    aiBuyInputs: {},
    aiDecisionResult: null,
    aiLastQuestion: '',
    aiChatReply: '',
    aiLoading: false,
    fileUploadBusy: false,
    fileUploadStatus: '',
    syncBusy: false,
    syncMsg: '',
    showSettings: false,
    editCatKey: 'home',
    workoutSession: null,
    restTimer: { active: false, remainingSec: 0 },
    dialog: null,
    toast: null,
    timer: { active: false, remainingSec: 0, totalSec: 0, label: '' },
    breathing: { active: false, phase: 'Ready', cls: '', sec: 4, step: 0 },
  };

  let toastTimeout = null;
  let timerInterval = null;
  let restInterval = null;
  let breathInterval = null;
  let deferredInstallPrompt = null;

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });
  }

  function persist() {
    saveState(state);
  }

  function showToast(msg) {
    ui.toast = msg;
    render();
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      ui.toast = null;
      render();
    }, 2800);
  }

  let roamingCat = null;

  function rewardXP(amount, treats = 0, reason = '') {
    state.cat.xp += amount;
    if (treats > 0) state.cat.treats += treats;
    let leveled = false;
    while (state.cat.xp >= xpForNextLevel(state.cat.level)) {
      state.cat.xp -= xpForNextLevel(state.cat.level);
      state.cat.level += 1;
      state.cat.treats += 2;
      leveled = true;
      if (state.cat.level >= 2 && !state.cat.unlockedProps.includes('plant')) state.cat.unlockedProps.push('plant');
      if (state.cat.level >= 3 && !state.cat.unlockedProps.includes('books')) state.cat.unlockedProps.push('books');
    }
    persist();
    roamingCat?.refresh();
    if (leveled) {
      sound.levelUp();
      roamingCat?.celebrate(`LEVEL UP! Lv.${state.cat.level} ${getLevelTitle(state.cat.level)}! +2 🐟`);
      showToast(`🎉 ${state.cat.name} reached Lv.${state.cat.level} (${getLevelTitle(state.cat.level)})!`);
    } else if (reason) {
      showToast(`${reason} (+${amount} XP${treats ? `, +${treats} 🐟` : ''})`);
    }
  }

  function generateStudyForNotes(notesList) {
    if (!notesList.length) {
      sound.error();
      showToast('Add a tagged note first (use "Term: definition" or "Formula = ...").');
      return;
    }
    const existingFronts = new Set(state.academics.flashcards.map((c) => c.front.toLowerCase()));
    const existingQs = new Set(state.academics.practiceProblems.map((p) => p.question.toLowerCase()));
    let addedCards = 0;
    let addedProbs = 0;

    for (const note of notesList) {
      const { flashcards, problems } = generateStudyFromNotesOffline(note);
      for (const fc of flashcards) {
        if (!existingFronts.has(fc.front.toLowerCase())) {
          existingFronts.add(fc.front.toLowerCase());
          state.academics.flashcards.unshift({
            id: uid('fc'),
            deck: fc.deck,
            front: fc.front,
            back: fc.back,
            nextReview: todayISO(0),
            box: 1,
          });
          addedCards += 1;
        }
      }
      for (const pp of problems) {
        if (!existingQs.has(pp.question.toLowerCase())) {
          existingQs.add(pp.question.toLowerCase());
          state.academics.practiceProblems.unshift({
            id: uid('pp'),
            topic: pp.topic,
            question: pp.question,
            hint: pp.hint,
            solution: pp.solution,
            timeMins: pp.timeMins || 5,
            solvedCount: 0,
          });
          addedProbs += 1;
        }
      }
    }

    if (addedCards === 0 && addedProbs === 0) {
      sound.click();
      showToast('Those note cards are already in your Flashcards deck!');
    } else {
      sound.sparkle();
      rewardXP(12, 1, `Created ${addedCards} flashcard${addedCards === 1 ? '' : 's'}${addedProbs ? ` & ${addedProbs} drill` : ''}`);
      roamingCat?.celebrate(`made ${addedCards} new flashcard${addedCards === 1 ? '' : 's'} from your notes! ready to quiz?`);
    }
    persist();
    render();
  }

  function startTimer(mins, label = 'Focus Sprint') {
    clearInterval(timerInterval);
    const total = Math.max(1, Number(mins) || 25) * 60;
    ui.timer = { active: true, remainingSec: total, totalSec: total, label };
    sound.tab();
    roamingCat?.celebrate('timer is rolling. put on study specs — just finish this chunk!');
    render();

    timerInterval = setInterval(() => {
      if (!ui.timer.active) { clearInterval(timerInterval); return; }
      ui.timer.remainingSec -= 1;
      if (ui.timer.remainingSec <= 0) {
        clearInterval(timerInterval);
        ui.timer.active = false;
        sound.timerDone();
        rewardXP(25, 1, 'Time-limit sprint done!');
        roamingCat?.celebrate("time's up! stand up, stretch, and sip some water.");
        render();
      } else {
        const readout = viewEl.querySelector('#mm-timer-readout');
        if (readout) {
          const m = String(Math.floor(ui.timer.remainingSec / 60)).padStart(2, '0');
          const s = String(ui.timer.remainingSec % 60).padStart(2, '0');
          readout.textContent = `${m}:${s}`;
        }
      }
    }, 1000);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    ui.timer.active = false;
    sound.click();
    roamingCat?.refresh();
    render();
  }

  function toggleBreathing() {
    if (ui.breathing.active) {
      clearInterval(breathInterval);
      ui.breathing = { active: false, phase: 'Ready', cls: '', sec: 4, step: 0 };
      sound.click();
      render();
      return;
    }
    const phases = [
      { phase: 'Inhale slowly', cls: 'phase-in' },
      { phase: 'Hold gently',   cls: 'phase-hold' },
      { phase: 'Exhale slowly', cls: 'phase-out' },
      { phase: 'Rest',          cls: 'phase-out' },
    ];
    let step = 0;
    let sec = 4;
    ui.breathing = { active: true, ...phases[0], sec, step };
    sound.tab();
    render();

    breathInterval = setInterval(() => {
      if (!ui.breathing.active) { clearInterval(breathInterval); return; }
      sec -= 1;
      if (sec <= 0) { step = (step + 1) % phases.length; sec = 4; if (step === 0) sound.tab(); }
      ui.breathing = { active: true, ...phases[step], sec, step };
      if (ui.tab === 'health' && ui.healthSub === 'mental') render();
    }, 1000);
  }

  function startRestTimer(sec = 60) {
    clearInterval(restInterval);
    ui.restTimer = { active: true, remainingSec: Math.max(5, Number(sec) || 60) };
    render();
    restInterval = setInterval(() => {
      if (!ui.restTimer.active) { clearInterval(restInterval); return; }
      ui.restTimer.remainingSec -= 1;
      if (ui.restTimer.remainingSec <= 0) {
        clearInterval(restInterval);
        ui.restTimer.active = false;
        sound.timerDone();
        roamingCat?.celebrate('rest over! next set — clean form!');
        render();
      } else {
        const el = viewEl.querySelector('#mm-rest-readout');
        if (el) el.textContent = `Rest: ${ui.restTimer.remainingSec}s`;
      }
    }, 1000);
  }

  function stopRestTimer() {
    clearInterval(restInterval);
    ui.restTimer.active = false;
    render();
  }

  function openRenameDialog(sectionKey = null) {
    const key = sectionKey || getSectionKey(ui.tab);
    const cat = getSectionCat(state, key);
    sound.click();
    ui.dialog = {
      mode: 'prompt',
      title: `Rename ${cat.role} Cat`,
      value: cat.name,
      placeholder: 'e.g. Mingming, Mochi, Oreo, Matcha',
      confirmLabel: 'Rename',
      onConfirm: (v) => {
        if (v.trim()) {
          const clean = v.trim().slice(0, 20);
          state.catSquad[key] = { ...cat, name: clean };
          if (key === 'home') state.cat.name = clean;
          persist();
          sound.check();
          roamingCat?.refresh();
        }
      },
    };
    render();
    viewEl.querySelector('#mm-dialog-input')?.focus();
  }

  // Mount persistent Roaming AI Cat Overlay!
  roamingCat = createRoamingCat({
    hostEl: roamHostEl,
    getState: () => state,
    getActiveTab: () => ui.tab,
    isTimerRunning: () => ui.timer.active,
    onPet: () => {
      sound.pet();
      state.cat.petsToday = (state.cat.petsToday || 0) + 1;
      rewardXP(3, 0);
      render();
    },
    onFeedTreat: () => {
      if (state.cat.treats > 0) {
        state.cat.treats -= 1;
        sound.complete();
        rewardXP(20, 0, `${state.cat.name} caught the fish!`);
        render();
      }
    },
    onRename: openRenameDialog,
    onToggleRoam: () => {
      state.cat.roaming = !state.cat.roaming;
      sound.click();
      persist();
      render();
    },
    onQuickAction: (act) => {
      if (act.timer) startTimer(act.timer, 'Cat Sprint');
      else if (act.genNotes) {
        generateStudyForNotes(state.notes.items.slice(0, 3));
        ui.tab = 'academics';
        ui.acadSub = 'study';
        render();
      } else if (act.nav) {
        sound.tab();
        ui.tab = act.nav;
        if (act.sub) {
          if (act.nav === 'academics') ui.acadSub = act.sub;
          if (act.nav === 'notes') ui.notesSub = act.sub;
          if (act.nav === 'finance') ui.financeSub = act.sub;
          if (act.nav === 'health') ui.healthSub = act.sub;
        }
        render();
      }
    },
  });

  // Auto-import incoming PUPSIS payload from Chrome Extension URL hash (#pupsis-grades=... / #pupsis-sched=...)
  if (typeof window !== 'undefined' && window.location?.hash) {
    const payload = parseHashPupsisPayload(window.location.hash);
    if (payload) {
      if (payload.kind === 'grades') {
        const imported = parsePupsisGrades(payload.raw);
        if (imported.length) {
          const sem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId) || state.academics.semesters[0];
          if (sem) {
            sem.subjects.push(...imported);
            ui.tab = 'academics';
            ui.acadSub = 'gwa';
            persist();
            setTimeout(() => {
              sound.sparkle();
              roamingCat?.celebrate(`imported ${imported.length} PUPSIS subjects from extension!`);
              showToast(`Imported ${imported.length} PUPSIS subjects!`);
            }, 350);
          }
        }
      } else if (payload.kind === 'sched') {
        const imported = parsePupsisSchedule(payload.raw);
        if (imported.length) {
          state.academics.schedule.push(...imported);
          ui.tab = 'academics';
          ui.acadSub = 'schedule';
          persist();
          setTimeout(() => {
            sound.sparkle();
            roamingCat?.celebrate(`imported ${imported.length} PUPSIS class slots!`);
            showToast(`Imported ${imported.length} PUPSIS class slots!`);
          }, 350);
        }
      }
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch {}
    }
  }

  function renderSettingsModal() {
    if (!ui.showSettings) return '';
    const squadKeys = [
      { key: 'home', label: 'Desk' },
      { key: 'academics', label: 'Academics' },
      { key: 'notes', label: 'Notes' },
      { key: 'finance', label: 'Finance' },
      { key: 'health', label: 'Fitness' },
    ];
    const editKey = ui.editCatKey || 'home';
    const editCat = getSectionCat(state, editKey);

    return `
      <div class="mm-modal-backdrop" data-action="close-modal-bg">
        <div class="mm-modal">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Desk, Cat Squad &amp; Sync Settings</h2>
            <button class="mm-btn is-sm is-ghost" data-action="close-settings">Close ✕</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:14px;">
            <!-- Section Cat Squad Selector -->
            <div style="background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:10px;">
              <strong style="font-size:0.85rem;">Customize Your Section Cat Squad (5 Cats)</strong>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin:7px 0 9px;">
                ${squadKeys.map((sk) => {
                  const c = getSectionCat(state, sk.key);
                  return `<button class="mm-btn is-sm ${editKey === sk.key ? 'is-primary' : ''}" data-action="select-edit-cat" data-cat-key="${sk.key}">${esc(sk.label)}: ${esc(c.name)}</button>`;
                }).join('')}
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span style="font-size:0.84rem;"><strong>${esc(editCat.name)}</strong> · <span class="mm-muted">${esc(editCat.role)}</span></span>
                <button class="mm-btn is-sm" data-action="rename-cat" data-cat-key="${editKey}">Rename ${esc(editCat.name)}</button>
              </div>

              <div style="margin-bottom:8px;">
                <span class="mm-label">Coat</span>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">
                  ${Object.entries(CAT_COATS).map(([id, c]) => `
                    <button class="mm-btn is-sm ${editCat.coat === id ? 'is-primary' : ''}" data-action="set-coat" data-coat="${id}">${esc(c.label)}</button>
                  `).join('')}
                </div>
              </div>

              <div>
                <span class="mm-label">Signature Gear / Hat</span>
                <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">
                  ${Object.entries(CAT_HATS).map(([id, h]) => `
                    <button class="mm-btn is-sm ${(editCat.hat || 'none') === id ? 'is-primary' : ''}" data-action="set-hat" data-hat="${id}">${esc(h.label)}</button>
                  `).join('')}
                </div>
              </div>
            </div>

            <!-- Roaming & Sound Controls -->
            <div>
              <strong style="font-size:0.85rem;">Roaming Companion &amp; Sound</strong>
              <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:0.82rem;">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" data-action="toggle-roam-chk" ${state.cat.roaming ? 'checked' : ''} /> Let cats roam around the screen
                </label>
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" data-action="toggle-setting" data-key="pawSfx" ${state.settings.pawSfx ? 'checked' : ''} /> Subtle pawstep ticks
                </label>
              </div>
              <div style="margin-top:8px;">
                <span class="mm-muted" style="font-size:0.8rem;">Game Sound Volume (${Math.round((state.settings.sfxVolume || 0.55) * 100)}%)</span>
                <input type="range" min="0" max="1" step="0.05" value="${state.settings.sfxVolume ?? 0.55}" data-action="set-volume" style="width:100%;margin-top:3px;" />
              </div>
            </div>

            <!-- Theme Picker -->
            <div>
              <strong style="font-size:0.85rem;">Cozy Desk Theme</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                <button class="mm-btn is-sm ${state.settings.theme === 'oat' ? 'is-primary' : ''}" data-action="set-theme" data-theme="oat">Oat &amp; Espresso</button>
                <button class="mm-btn is-sm ${state.settings.theme === 'matcha' ? 'is-primary' : ''}" data-action="set-theme" data-theme="matcha">Matcha Notebook</button>
                <button class="mm-btn is-sm ${state.settings.theme === 'night' ? 'is-primary' : ''}" data-action="set-theme" data-theme="night">Late-Night Cram</button>
              </div>
            </div>

            <!-- Optional Cloud Sync (Supabase REST) -->
            <details style="padding-top:10px;border-top:1.5px dashed var(--line);">
              <summary style="cursor:pointer;font-weight:700;font-size:0.85rem;">Optional Multi-Device Cloud Sync (Free Supabase)</summary>
              <p class="mm-muted" style="font-size:0.78rem;margin:6px 0;">
                Default storage is 100% local in your browser. To sync laptop ↔ phone, paste your free Supabase project details below (your AI API key is never uploaded):
              </p>
              <form data-form="save-sync" style="display:flex;flex-direction:column;gap:7px;margin-bottom:8px;">
                <input class="mm-input" name="url" placeholder="https://xxxx.supabase.co" value="${esc(state.sync?.url || '')}" />
                <input class="mm-input" type="password" name="anonKey" placeholder="Supabase Anon Public Key" value="${esc(state.sync?.anonKey || '')}" />
                <input class="mm-input" name="syncId" placeholder="Personal Sync Passphrase (e.g. mingming-secret-2026)" value="${esc(state.sync?.syncId || '')}" />
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="mm-btn is-sm" type="submit">Save Sync Config</button>
                  <button type="button" class="mm-btn is-sm is-primary" data-action="sync-push" ${ui.syncBusy ? 'disabled' : ''}>Push to Cloud</button>
                  <button type="button" class="mm-btn is-sm is-sage" data-action="sync-pull" ${ui.syncBusy ? 'disabled' : ''}>Pull from Cloud</button>
                </div>
              </form>
              ${ui.syncMsg ? `<p style="margin:0 0 6px;font-size:0.8rem;color:var(--sage);font-weight:700;">${esc(ui.syncMsg)}</p>` : ''}
              ${state.sync?.lastSynced ? `<p class="mm-muted" style="margin:0 0 6px;font-size:0.76rem;">Last synced: ${esc(state.sync.lastSynced)}</p>` : ''}
              <details>
                <summary style="cursor:pointer;font-size:0.76rem;color:var(--ink-soft);">One-time Supabase SQL table setup</summary>
                <pre class="mm-code" style="margin-top:5px;font-size:0.75rem;">${esc(SUPABASE_SQL_SETUP)}</pre>
              </details>
            </details>

            <!-- Data Portability & PWA Install -->
            <div style="padding-top:10px;border-top:1.5px dashed var(--line);">
              <strong style="font-size:0.85rem;">Phone Install (PWA) &amp; Local Backups</strong>
              <p class="mm-muted" style="font-size:0.78rem;margin:4px 0 8px;">When hosted (e.g. GitHub Pages), open on your phone → Add to Home Screen for full offline app mode.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="mm-btn is-sm is-sage" data-action="install-pwa">Install App (PWA)</button>
                <button class="mm-btn is-sm" data-action="export-json">Export JSON</button>
                <label class="mm-btn is-sm" style="cursor:pointer;">
                  Import JSON
                  <input type="file" accept=".json" data-action="import-json" style="display:none;" />
                </label>
                <button class="mm-btn is-sm is-danger" data-action="reset-blank">Start Blank</button>
                <button class="mm-btn is-sm is-ghost" data-action="restore-sample">Load PUP Sample</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    shellEl.dataset.theme = state.settings.theme || 'oat';

    const activeEl = document.activeElement;
    const focusInfo = activeEl && activeEl.dataset && (activeEl.dataset.filter || activeEl.dataset.whatif)
      ? { attr: activeEl.dataset.filter ? 'filter' : 'whatif', val: activeEl.dataset.filter || activeEl.dataset.whatif, pos: activeEl.selectionStart }
      : null;

    const activeCat = getSectionCat(state, ui.tab);
    const homeCat = getSectionCat(state, 'home');
    const openTaskCount = state.academics.tasks.filter((t) => !t.done).length;
    const nextXp = xpForNextLevel(state.cat.level);
    const xpPct = Math.min(100, Math.round((state.cat.xp / nextXp) * 100));

    let pageHtml = '';
    if (ui.tab === 'home') pageHtml = renderHome(state);
    else if (ui.tab === 'academics') pageHtml = renderAcademics(state, ui);
    else if (ui.tab === 'notes') pageHtml = renderNotes(state, ui);
    else if (ui.tab === 'finance') pageHtml = renderFinance(state, ui);
    else if (ui.tab === 'health') pageHtml = renderHealth(state, ui);
    else if (ui.tab === 'ai') pageHtml = renderAI(state, ui);

    const timerM = String(Math.floor(ui.timer.remainingSec / 60)).padStart(2, '0');
    const timerS = String(ui.timer.remainingSec % 60).padStart(2, '0');

    const navItems = [
      { id: 'home',      label: "Today's Desk",    icon: 'home',    badge: '' },
      { id: 'academics', label: 'Academics',       icon: 'acad',    badge: openTaskCount ? String(openTaskCount) : '' },
      { id: 'notes',     label: 'Notes & Diary',   icon: 'notes',   badge: String(state.notes.items.length) },
      { id: 'finance',   label: 'Money & Invest',  icon: 'finance', badge: '' },
      { id: 'health',    label: 'Fitness & Mind',  icon: 'health',  badge: '' },
      { id: 'ai',        label: 'AI Lab & Config', icon: 'ai',      badge: '' },
    ];

    viewEl.innerHTML = `
      <!-- Top Utility Bar -->
      <header class="mm-topbar">
        <div class="mm-brand">
          <span class="mm-brand-title">YUJIN's Desk</span>
          <span class="mm-brand-sub">student life · cozy v4</span>
        </div>

        <div class="mm-top-controls">
          <button class="mm-btn is-sm is-primary" data-action="call-cat" title="Open ${esc(activeCat.name)} (${esc(activeCat.role)}) AI bubble">Ask ${esc(activeCat.name)}</button>
          <button class="mm-btn is-sm is-sage" data-action="toss-treat" title="Toss a fish treat for ${esc(activeCat.name)}!">${pixelIcon('fish')} ${state.cat.treats}</button>
          <select class="mm-select" style="width:auto;padding:4px 8px;font-size:0.78rem;" data-action="set-ambience" title="Study background ambience">
            <option value="off" ${state.settings.ambience === 'off' ? 'selected' : ''}>Ambience: Quiet</option>
            <option value="jazz" ${state.settings.ambience === 'jazz' ? 'selected' : ''}>Late-Night Cafe Jazz</option>
            <option value="rainjazz" ${state.settings.ambience === 'rainjazz' ? 'selected' : ''}>Rainy Cafe Jazz</option>
            <option value="lofi" ${state.settings.ambience === 'lofi' ? 'selected' : ''}>Warm Lo-Fi Chords</option>
            <option value="rain" ${state.settings.ambience === 'rain' ? 'selected' : ''}>Rain on Roof</option>
            <option value="fireplace" ${state.settings.ambience === 'fireplace' ? 'selected' : ''}>Cozy Fireplace</option>
            <option value="brown" ${state.settings.ambience === 'brown' ? 'selected' : ''}>Study Brown Noise</option>
          </select>
          <button class="mm-btn is-sm" data-action="toggle-sfx" title="Toggle game SFX">
            ${pixelIcon(state.settings.sfxEnabled ? 'sound' : 'mute')} ${state.settings.sfxEnabled ? 'SFX' : 'Muted'}
          </button>
          <button class="mm-btn is-sm" data-action="cycle-theme" title="Switch cozy theme">Theme</button>
          <button class="mm-btn is-sm" data-action="open-settings">Squad &amp; Sync</button>
        </div>
      </header>

      <!-- Main Workspace -->
      <div class="mm-layout">
        <aside class="mm-sidebar">
          <nav class="mm-nav" aria-label="Main sections">
            ${navItems.map((item) => `
              <button class="mm-nav-btn ${ui.tab === item.id ? 'is-active' : ''}" data-nav="${item.id}">
                <span class="mm-nav-left">${pixelIcon(item.icon)} <span>${item.label}</span></span>
                ${item.badge ? `<span class="mm-nav-badge">${item.badge}</span>` : ''}
              </button>
            `).join('')}
          </nav>

          <!-- Compact Active Cat Specialist Card -->
          <div class="mm-card" style="padding:11px 12px;display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem;">
              <button class="mm-cat-name-btn" data-action="rename-cat" data-cat-key="${esc(activeCat.key)}">${esc(activeCat.name)}</button>
              <span class="mm-mono mm-muted">Lv.${state.cat.level}</span>
            </div>
            <div class="mm-tag" style="align-self:flex-start;">${esc(activeCat.role)}</div>
            <div class="mm-xp-track" title="${state.cat.xp} / ${nextXp} XP · ${esc(getLevelTitle(state.cat.level))}">
              <div class="mm-xp-fill" style="width:${xpPct}%;"></div>
            </div>
            <div style="font-size:0.75rem;color:var(--ink-soft);">
              Each section has its own specialist cat! Click or drag ${esc(activeCat.name)} below.
            </div>
          </div>
        </aside>

        <main class="mm-main">
          ${ui.timer.active ? `
            <div class="mm-timer-bar">
              <div style="display:flex;align-items:center;gap:8px;">
                ${pixelIcon('clock')}
                <strong>${esc(ui.timer.label)}</strong>
                <span class="mm-muted" style="font-size:0.78rem;">(Parkinson's Law · Tips #7 &amp; #11)</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span id="mm-timer-readout" class="mm-mono" style="font-size:1.15rem;font-weight:800;">${timerM}:${timerS}</span>
                <button class="mm-btn is-sm is-danger" data-action="stop-timer">Stop</button>
              </div>
            </div>
          ` : ''}

          ${pageHtml}
        </main>
      </div>

      ${renderSettingsModal()}
      ${ui.dialog ? `
        <div class="mm-modal-backdrop" data-action="close-dialog-bg">
          <div class="mm-modal" style="max-width:400px;">
            <div class="mm-card-head" style="margin-bottom:8px;">
              <h2 class="mm-card-title">${esc(ui.dialog.title)}</h2>
              <button class="mm-btn is-sm is-ghost" data-action="close-dialog">✕</button>
            </div>
            ${ui.dialog.message ? `<p class="mm-muted" style="margin:0 0 10px;">${esc(ui.dialog.message)}</p>` : ''}
            <form data-form="dialog-submit" style="display:flex;flex-direction:column;gap:10px;">
              ${ui.dialog.mode === 'prompt' ? `
                <input id="mm-dialog-input" class="mm-input" type="${esc(ui.dialog.inputType || 'text')}" step="any" name="value" value="${esc(ui.dialog.value ?? '')}" placeholder="${esc(ui.dialog.placeholder || '')}" required autofocus />
              ` : ''}
              <div style="display:flex;gap:8px;justify-content:flex-end;">
                <button type="button" class="mm-btn is-sm is-ghost" data-action="close-dialog">Cancel</button>
                <button type="submit" class="mm-btn is-sm ${ui.dialog.danger ? 'is-danger' : 'is-primary'}">${esc(ui.dialog.confirmLabel || 'Save')}</button>
              </div>
            </form>
          </div>
        </div>
      ` : ''}
      ${ui.toast ? `<div class="mm-toast">${esc(ui.toast)}</div>` : ''}
    `;

    if (focusInfo) {
      const sel = focusInfo.attr === 'filter'
        ? `[data-filter="${focusInfo.val}"]`
        : `[data-whatif="${focusInfo.val}"]`;
      const el = viewEl.querySelector(sel);
      if (el) {
        el.focus();
        if (typeof focusInfo.pos === 'number' && el.setSelectionRange) {
          try { el.setSelectionRange(focusInfo.pos, focusInfo.pos); } catch {}
        }
      }
    }
  }

  /* ========================================================================
     Unified Event Delegation on #mm-view (never touches #mm-roam-host!)
     ======================================================================== */
  viewEl.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      sound.tab();
      ui.tab = navBtn.dataset.nav;
      if (navBtn.dataset.sub) {
        if (ui.tab === 'academics') ui.acadSub = navBtn.dataset.sub;
        if (ui.tab === 'notes') ui.notesSub = navBtn.dataset.sub;
        if (ui.tab === 'finance') ui.financeSub = navBtn.dataset.sub;
        if (ui.tab === 'health') ui.healthSub = navBtn.dataset.sub;
      }
      render();
      roamingCat?.notifyTabChange(ui.tab);
      return;
    }

    const subBtn = e.target.closest('[data-subtab]');
    if (subBtn) {
      sound.tab();
      ui[subBtn.dataset.subtab] = subBtn.dataset.val;
      render();
      return;
    }

    const actBtn = e.target.closest('[data-action]');
    if (!actBtn) return;
    const action = actBtn.dataset.action;

    if ((action === 'close-modal-bg' || action === 'close-dialog-bg') && e.target !== actBtn) return;

    switch (action) {
      case 'call-cat':
        roamingCat?.callCat();
        break;

      case 'toss-treat':
        roamingCat?.tossTreat();
        break;

      case 'rename-cat':
        openRenameDialog(actBtn.dataset.catKey || null);
        break;

      case 'select-edit-cat':
        ui.editCatKey = actBtn.dataset.catKey || 'home';
        sound.click();
        render();
        break;

      case 'close-dialog':
      case 'close-dialog-bg':
        sound.click();
        ui.dialog = null;
        render();
        break;

      case 'toggle-sfx':
        state.settings.sfxEnabled = !state.settings.sfxEnabled;
        sound.configure({ enabled: state.settings.sfxEnabled });
        if (state.settings.sfxEnabled) sound.check();
        persist();
        render();
        break;

      case 'cycle-theme': {
        const order = ['oat', 'matcha', 'night'];
        state.settings.theme = order[(order.indexOf(state.settings.theme) + 1) % order.length];
        sound.tab();
        persist();
        render();
        break;
      }

      case 'set-theme':
        state.settings.theme = actBtn.dataset.theme;
        sound.tab();
        persist();
        render();
        break;

      case 'set-coat': {
        const key = ui.editCatKey || getSectionKey(ui.tab);
        state.catSquad[key] = { ...getSectionCat(state, key), coat: actBtn.dataset.coat };
        if (key === 'home') state.cat.coat = actBtn.dataset.coat;
        sound.pet();
        persist();
        roamingCat?.celebrate('ooh new coat! looking cozy.');
        render();
        break;
      }

      case 'set-hat': {
        const key = ui.editCatKey || getSectionKey(ui.tab);
        state.catSquad[key] = { ...getSectionCat(state, key), hat: actBtn.dataset.hat };
        if (key === 'home') state.cat.hat = actBtn.dataset.hat;
        sound.check();
        persist();
        roamingCat?.celebrate(actBtn.dataset.hat === 'none' ? 'ears are free!' : `wearing ${CAT_HATS[actBtn.dataset.hat]?.label}!`);
        render();
        break;
      }

      case 'open-settings':
        sound.click();
        ui.editCatKey = getSectionKey(ui.tab);
        ui.showSettings = true;
        ui.syncMsg = '';
        render();
        break;

      /* ---- Personal Trainer / Fitness ---- */
      case 'start-workout': {
        const day = (state.health.fitness?.plan || []).find((d) => d.id === actBtn.dataset.dayId);
        if (day) {
          ui.workoutSession = {
            dayId: day.id,
            title: day.title,
            startedAt: Date.now(),
            exercises: (day.exercises || []).map((ex) => ({
              ...ex,
              setRows: Array.from({ length: Math.max(1, Number(ex.sets) || 3) }).map(() => ({
                done: false,
                weight: ex.weight || 'BW',
                reps: String(ex.reps || '10').replace(/[^\d].*$/, '') || '10',
              })),
            })),
          };
          sound.tab();
          roamingCat?.celebrate(`let’s go! "${day.title}" started — log your weight & reps per set.`);
          render();
        }
        break;
      }

      case 'toggle-workout-set': {
        const exIdx = Number(actBtn.dataset.ex);
        const sIdx = Number(actBtn.dataset.set);
        const row = ui.workoutSession?.exercises?.[exIdx]?.setRows?.[sIdx];
        if (row) {
          row.done = !row.done;
          if (row.done) {
            sound.check();
            startRestTimer(Number(actBtn.dataset.rest) || 60);
          } else {
            sound.uncheck();
            render();
          }
        }
        break;
      }

      case 'start-rest-timer':
        sound.click();
        startRestTimer(Number(actBtn.dataset.sec) || 60);
        break;

      case 'stop-rest-timer':
        sound.click();
        stopRestTimer();
        break;

      case 'finish-workout': {
        if (!ui.workoutSession) break;
        const sess = ui.workoutSession;
        const setsDone = sess.exercises.reduce((s, ex) => s + ex.setRows.filter((r) => r.done).length, 0);
        const totalSets = sess.exercises.reduce((s, ex) => s + ex.setRows.length, 0);
        const mins = Math.max(1, Math.round((Date.now() - sess.startedAt) / 60000));
        const { newPrs, totalVolumeKg } = detectAndLogNewPRs(state, sess);
        const prNote = newPrs.length ? `NEW PR: ${newPrs.map((p) => `${p.exercise} (${p.value} ${p.unit})`).join(', ')}!` : '';
        state.health.fitness.history.push({
          id: uid('fh'),
          date: todayISO(0),
          title: sess.title,
          durationMins: mins,
          setsDone,
          volumeKg: totalVolumeKg,
          rpe: setsDone === totalSets ? 'Full Split ✓' : `${setsDone}/${totalSets} sets`,
          note: prNote || (totalVolumeKg > 0 ? `Moved ${totalVolumeKg} kg total volume!` : (setsDone === totalSets ? 'Hit every set! Try +1 rep next time.' : 'Showed up & moved — consistency wins.')),
        });
        ui.workoutSession = null;
        stopRestTimer();
        if (newPrs.length) {
          sound.levelUp();
          roamingCat?.celebrate(`WHOA!! ${prNote}`);
          rewardXP(35, 3, `Workout + ${newPrs.length} NEW PR!`);
        } else {
          sound.complete();
          roamingCat?.celebrate('SOLID session!! hydrate and stretch — gains incoming.');
          rewardXP(25, 2, 'Workout completed');
        }
        render();
        break;
      }

      case 'cancel-workout':
        ui.workoutSession = null;
        stopRestTimer();
        sound.click();
        render();
        break;

      case 'delete-plan-ex': {
        const day = (state.health.fitness?.plan || []).find((d) => d.id === actBtn.dataset.dayId);
        if (day) {
          day.exercises = (day.exercises || []).filter((ex) => ex.id !== actBtn.dataset.exId);
          sound.click(); persist(); render();
        }
        break;
      }

      case 'delete-pr':
        state.health.fitness.prs = (state.health.fitness?.prs || []).filter((p) => p.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      case 'delete-fit-hist':
        state.health.fitness.history = (state.health.fitness?.history || []).filter((h) => h.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      case 'close-settings':
      case 'close-modal-bg':
        sound.click();
        ui.showSettings = false;
        render();
        break;

      case 'install-pwa':
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          deferredInstallPrompt = null;
        } else {
          showToast('To install on phone: open in Safari/Chrome → Share / Menu → "Add to Home Screen".');
        }
        break;

      case 'sync-push':
        ui.syncBusy = true; ui.syncMsg = 'Pushing to Supabase...'; render();
        try {
          const ts = await pushStateToSupabase(state);
          state.sync.lastSynced = ts;
          persist();
          sound.sparkle();
          ui.syncMsg = `Pushed cleanly at ${ts}!`;
        } catch (err) {
          sound.error();
          ui.syncMsg = err.message;
        } finally {
          ui.syncBusy = false; render();
        }
        break;

      case 'sync-pull':
        ui.syncBusy = true; ui.syncMsg = 'Pulling from Supabase...'; render();
        try {
          const remote = await pullStateFromSupabase(state);
          state = remote;
          persist();
          sound.sparkle();
          roamingCat?.refresh();
          ui.syncMsg = `Pulled latest desk at ${state.sync.lastSynced}!`;
        } catch (err) {
          sound.error();
          ui.syncMsg = err.message;
        } finally {
          ui.syncBusy = false; render();
        }
        break;

      case 'start-timer':
        startTimer(actBtn.dataset.mins, actBtn.dataset.label || 'Time-Limit Sprint');
        break;

      case 'stop-timer':
        stopTimer();
        break;

      case 'quick-water':
        state.health.waterToday.cups = Math.min(state.health.waterToday.goal, (state.health.waterToday.cups || 0) + 1);
        sound.water();
        rewardXP(4, 0, 'Hydrated!');
        render();
        break;

      case 'set-water':
        state.health.waterToday.cups = Number(actBtn.dataset.cups);
        sound.water();
        persist();
        render();
        break;

      case 'toggle-task': {
        const t = state.academics.tasks.find((x) => x.id === actBtn.dataset.id);
        if (t) {
          t.done = !t.done;
          if (t.done) {
            sound.complete();
            roamingCat?.celebrate('nice!! one less thing living rent-free in your head.');
            rewardXP(15, 1, 'Task cleared');
          } else {
            sound.uncheck();
            persist();
          }
          render();
        }
        break;
      }

      case 'pin-task': {
        const t = state.academics.tasks.find((x) => x.id === actBtn.dataset.id);
        if (t) { t.pinned = !t.pinned; sound.click(); persist(); render(); }
        break;
      }

      case 'delete-task':
        state.academics.tasks = state.academics.tasks.filter((x) => x.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      case 'toggle-fixed-only':
        ui.prioFixedOnly = !ui.prioFixedOnly; sound.click(); render();
        break;

      case 'toggle-batch-mode':
        ui.taskBatchMode = !ui.taskBatchMode; sound.tab(); render();
        break;

      /* ---- GWA & PUPSIS ---- */
      case 'select-sem':
        state.academics.activeSemesterId = actBtn.dataset.id; sound.tab(); persist(); render();
        break;

      case 'add-sem':
        sound.click();
        ui.dialog = {
          mode: 'prompt',
          title: 'Add New Semester',
          value: 'AY 2026-2027 · 2nd Sem',
          placeholder: 'e.g. AY 2026-2027 · 2nd Sem',
          confirmLabel: 'Create Semester',
          onConfirm: (name) => {
            if (name.trim()) {
              const id = uid('sem');
              state.academics.semesters.unshift({ id, name: name.trim(), subjects: [] });
              state.academics.activeSemesterId = id;
              sound.check(); persist();
            }
          },
        };
        render();
        viewEl.querySelector('#mm-dialog-input')?.focus();
        break;

      case 'rename-sem': {
        const sem = state.academics.semesters.find((s) => s.id === actBtn.dataset.id);
        if (!sem) break;
        sound.click();
        ui.dialog = {
          mode: 'prompt',
          title: 'Rename Semester',
          value: sem.name,
          placeholder: 'e.g. AY 2024-2025 · 1st Sem',
          confirmLabel: 'Save Name',
          onConfirm: (nextName) => {
            if (nextName.trim()) {
              sem.name = nextName.trim();
              sound.check(); persist();
            }
          },
        };
        render();
        viewEl.querySelector('#mm-dialog-input')?.focus();
        break;
      }

      case 'delete-sem': {
        if (state.academics.semesters.length <= 1) {
          sound.error();
          showToast('Keep at least 1 semester.');
          break;
        }
        const sem = state.academics.semesters.find((s) => s.id === actBtn.dataset.id);
        if (!sem) break;
        sound.click();
        ui.dialog = {
          mode: 'confirm',
          title: `Delete "${sem.name}"?`,
          message: `Removes this semester and its ${(sem.subjects || []).length} subjects from GWA calculations.`,
          confirmLabel: 'Delete Semester',
          danger: true,
          onConfirm: () => {
            state.academics.semesters = state.academics.semesters.filter((s) => s.id !== sem.id);
            if (state.academics.activeSemesterId === sem.id) {
              state.academics.activeSemesterId = state.academics.semesters[0]?.id || '';
            }
            sound.toss(); persist();
            showToast(`Removed ${sem.name}`);
          },
        };
        render();
        break;
      }

      case 'toggle-grade-scale':
        state.settings.gradeScale = state.settings.gradeScale === 'pup' ? 'us4' : 'pup';
        sound.click(); persist(); render();
        break;

      case 'delete-subject': {
        const sem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId);
        if (sem) { sem.subjects = sem.subjects.filter((s) => s.id !== actBtn.dataset.id); sound.click(); persist(); render(); }
        break;
      }

      case 'fill-sample-pupsis-grades': {
        const ta = viewEl.querySelector('#mm-pupsis-grades-input');
        if (ta) ta.value = SAMPLE_PUPSIS_GRADES;
        sound.click();
        break;
      }

      case 'fill-sample-pupsis-multi': {
        const ta = viewEl.querySelector('#mm-pupsis-grades-input');
        if (ta) ta.value = SAMPLE_PUPSIS_MULTI_SEM;
        sound.click();
        break;
      }

      case 'insert-latex': {
        const target = viewEl.querySelector(`#${actBtn.dataset.target}`);
        if (!target) break;
        const rawTex = actBtn.dataset.tex || '';
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        const before = target.value.slice(0, start);
        const after = target.value.slice(end);
        // Count unescaped $ before cursor to see if we're already inside inline math
        const dollarsBefore = (before.match(/(?<!\\)\$/g) || []).length;
        const snippet = (rawTex.includes('$$') || dollarsBefore % 2 === 1) ? rawTex : `$${rawTex}$`;
        target.value = before + snippet + after;
        const nextPos = start + snippet.length;
        target.focus();
        target.setSelectionRange?.(nextPos, nextPos);
        sound.click();
        break;
      }

      case 'copy-bookmarklet':
        navigator.clipboard?.writeText(PUPSIS_BOOKMARKLET)
          .then(() => { sound.check(); showToast('Copied PUPSIS bookmarklet!'); })
          .catch(() => showToast('Select & copy the bookmarklet box manually.'));
        break;

      /* ---- Schedule ---- */
      case 'toggle-class-cancel': {
        const cls = state.academics.schedule.find((c) => c.id === actBtn.dataset.id);
        if (cls) { cls.cancelledToday = !cls.cancelledToday; sound.click(); persist(); render(); }
        break;
      }

      case 'delete-class':
        state.academics.schedule = state.academics.schedule.filter((c) => c.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      case 'fill-sample-pupsis-sched': {
        const ta = viewEl.querySelector('#mm-pupsis-sched-input');
        if (ta) ta.value = SAMPLE_PUPSIS_SCHEDULE;
        sound.click();
        break;
      }

      /* ---- Applications ---- */
      case 'filter-app-cat':
        ui.appCategory = actBtn.dataset.cat; sound.click(); render();
        break;

      case 'delete-app':
        state.academics.applications = state.academics.applications.filter((a) => a.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      /* ---- Flashcards, Practice Problems & Notes Generator ---- */
      case 'gen-note-study': {
        const n = state.notes.items.find((x) => x.id === actBtn.dataset.id);
        if (n) generateStudyForNotes([n]);
        break;
      }

      case 'gen-all-notes-study':
        generateStudyForNotes(state.notes.items);
        break;

      case 'fc-deck':
        ui.fcDeck = actBtn.dataset.deck; ui.fcIdx = 0; ui.fcFlipped = false; sound.click(); render();
        break;

      case 'fc-flip':
        ui.fcFlipped = !ui.fcFlipped; sound.flip(); render();
        break;

      case 'fc-next':
        ui.fcIdx += 1; ui.fcFlipped = false; sound.click(); render();
        break;

      case 'fc-rate': {
        const card = state.academics.flashcards.find((c) => c.id === actBtn.dataset.id);
        if (card) {
          const r = actBtn.dataset.rate;
          if (r === 'again') { card.box = 1; card.nextReview = todayISO(0); sound.uncheck(); }
          else if (r === 'good') { card.box = Math.min(5, (card.box || 1) + 1); card.nextReview = todayISO(3); sound.check(); rewardXP(6, 0); }
          else { card.box = Math.min(5, (card.box || 1) + 2); card.nextReview = todayISO(7); sound.complete(); rewardXP(10, 1, 'Card mastered'); }
          ui.fcFlipped = false; ui.fcIdx += 1; persist(); render();
        }
        break;
      }

      case 'delete-fc':
        state.academics.flashcards = state.academics.flashcards.filter((c) => c.id !== actBtn.dataset.id);
        ui.fcFlipped = false; sound.click(); persist(); render();
        break;

      case 'pp-toggle-hint':
        ui.ppShowHint = !ui.ppShowHint; sound.click(); render();
        break;

      case 'pp-toggle-sol':
        ui.ppShowSol = !ui.ppShowSol; sound.flip(); render();
        break;

      case 'pp-next':
        ui.ppIdx += 1; ui.ppShowHint = false; ui.ppShowSol = false; ui.ppScratch = ''; sound.click(); render();
        break;

      case 'pp-solved': {
        const p = state.academics.practiceProblems.find((x) => x.id === actBtn.dataset.id);
        if (p) {
          p.solvedCount = (p.solvedCount || 0) + 1;
          sound.complete();
          roamingCat?.celebrate('math problem crushed!!');
          rewardXP(15, 1, 'Problem solved');
          ui.ppIdx += 1; ui.ppShowHint = false; ui.ppShowSol = false; ui.ppScratch = '';
          render();
        }
        break;
      }

      case 'delete-pp':
        state.academics.practiceProblems = state.academics.practiceProblems.filter((x) => x.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      case 'pin-tip': {
        const tip = state.academics.tips.find((t) => t.id === actBtn.dataset.id);
        if (tip) { tip.pinned = !tip.pinned; sound.check(); persist(); render(); }
        break;
      }

      /* ---- Notes & Journal ---- */
      case 'filter-note-tag': ui.noteTag = actBtn.dataset.tag; sound.click(); render(); break;
      case 'edit-note': ui.editingNoteId = actBtn.dataset.id; sound.click(); render(); break;
      case 'cancel-edit-note': ui.editingNoteId = null; sound.click(); render(); break;
      case 'delete-note':
        state.notes.items = state.notes.items.filter((n) => n.id !== actBtn.dataset.id);
        if (ui.editingNoteId === actBtn.dataset.id) ui.editingNoteId = null;
        sound.click(); persist(); render();
        break;
      case 'delete-journal':
        state.notes.journal = state.notes.journal.filter((j) => j.id !== actBtn.dataset.id);
        sound.click(); persist(); render();
        break;

      /* ---- Finance & Investments ---- */
      case 'set-currency': state.settings.currency = actBtn.dataset.currency; sound.click(); persist(); render(); break;
      case 'edit-budget':
        sound.click();
        ui.dialog = {
          mode: 'prompt', inputType: 'number', title: 'Set Monthly Budget Cap',
          message: 'Used to compute your Safe Daily Spend.', value: state.finance.monthlyBudget, confirmLabel: 'Update Cap',
          onConfirm: (next) => { const n = Number(next); if (Number.isFinite(n) && n >= 0) { state.finance.monthlyBudget = n; sound.check(); persist(); } },
        };
        render(); viewEl.querySelector('#mm-dialog-input')?.focus();
        break;
      case 'delete-tx': state.finance.transactions = state.finance.transactions.filter((t) => t.id !== actBtn.dataset.id); sound.click(); persist(); render(); break;
      case 'topup-goal': { const g = state.finance.goals.find((x) => x.id === actBtn.dataset.id); if (g) { g.saved = Number(g.saved || 0) + Number(actBtn.dataset.amt || 0); sound.check(); rewardXP(8, 0, 'Savings topped up'); render(); } break; }
      case 'delete-goal': state.finance.goals = state.finance.goals.filter((g) => g.id !== actBtn.dataset.id); sound.click(); persist(); render(); break;
      case 'update-inv-val': {
        const inv = state.finance.investments.find((i) => i.id === actBtn.dataset.id);
        if (inv) {
          sound.click();
          ui.dialog = {
            mode: 'prompt', inputType: 'number', title: `Update Value: ${inv.name}`, value: inv.current, confirmLabel: 'Save Value',
            onConfirm: (next) => { const n = Number(next); if (Number.isFinite(n) && n >= 0) { inv.current = n; sound.check(); persist(); } },
          };
          render(); viewEl.querySelector('#mm-dialog-input')?.focus();
        }
        break;
      }
      case 'delete-inv': state.finance.investments = state.finance.investments.filter((i) => i.id !== actBtn.dataset.id); sound.click(); persist(); render(); break;

      /* ---- Health ---- */
      case 'delete-workout': state.health.workouts = state.health.workouts.filter((w) => w.id !== actBtn.dataset.id); sound.click(); persist(); render(); break;
      case 'pick-mood': ui.selectedMood = actBtn.dataset.mood; sound.click(); render(); break;
      case 'toggle-breath': toggleBreathing(); break;
      case 'dump-to-journal': {
        const box = viewEl.querySelector('#mm-brain-dump'), text = box?.value.trim(); if (!text) return;
        const today = todayISO(0), ex = state.notes.journal.find((j) => j.date === today);
        if (ex) ex.mind = ex.mind ? `${ex.mind}\n${text}` : text;
        else state.notes.journal.push({ id: uid('j'), date: today, mood: ui.selectedMood || 'okay', done: '', mind: text, tomorrow: '' });
        box.value = ''; sound.check(); rewardXP(10, 0, "Saved to Today's Journal"); render();
        break;
      }
      case 'dump-toss': { const box = viewEl.querySelector('#mm-brain-dump'); if (box) box.value = ''; sound.toss(); showToast('Tossed into the void. Breathe easy.'); break; }

      /* ---- AI Lab ---- */
      case 'ai-mode':
        ui.aiDecisionMode = actBtn.dataset.mode;
        ui.aiDecisionResult = runLocalDecision(state, ui.aiDecisionMode, ui.aiBuyInputs);
        sound.tab(); render();
        break;
      case 'copy-ai-prompt':
        navigator.clipboard?.writeText(buildLifeContextSnapshot(state))
          .then(() => { sound.check(); showToast('Copied your life snapshot prompt!'); })
          .catch(() => showToast('Open the inspect box below to copy manually.'));
        break;

      /* ---- Backup / Reset ---- */
      case 'export-ics':
      case 'export-ics-all': {
        const includeTasks = action === 'export-ics-all';
        const ics = generateScheduleICS(state.academics.schedule || [], state.academics.tasks || [], { includeTasks });
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url;
        a.download = includeTasks ? 'yujins-desk-schedule-and-deadlines.ics' : 'yujins-desk-schedule.ics';
        a.click();
        URL.revokeObjectURL(url);
        sound.sparkle();
        showToast(includeTasks ? 'Downloaded Classes + Deadlines .ics for Google Calendar!' : 'Downloaded Weekly Schedule .ics for Google Calendar!');
        break;
      }
      case 'export-json': {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = `yujins-desk-backup-${todayISO(0)}.json`; a.click(); URL.revokeObjectURL(url);
        sound.check(); showToast('Backup JSON exported!');
        break;
      }
      case 'reset-blank':
        sound.click();
        ui.dialog = {
          mode: 'confirm', title: 'Start Fresh with a Clean Desk?',
          message: 'Clears sample items so you can enter your own. Your 16 Academic Tips stay!',
          confirmLabel: 'Yes, Clear Sample Data', danger: true,
          onConfirm: () => { state = createBlankState(); persist(); sound.toss(); ui.showSettings = false; roamingCat?.refresh(); showToast('Clean desk ready!'); },
        };
        render();
        break;
      case 'restore-sample':
        state = createStarterState(); persist(); sound.complete(); ui.showSettings = false; roamingCat?.refresh(); showToast('Loaded sample PUP student desk!'); render();
        break;
    }
  });

  viewEl.addEventListener('change', (e) => {
    const el = e.target, action = el.dataset.action; if (!action) return;
    if (action === 'set-ambience') { state.settings.ambience = el.value; sound.setAmbience(el.value); persist(); showToast(el.value === 'off' ? 'Ambience off' : `Playing cozy ${el.value}...`); }
    else if (action === 'toggle-setting') { state.settings[el.dataset.key] = el.checked; sound.click(); persist(); render(); }
    else if (action === 'toggle-roam-chk') { state.cat.roaming = el.checked; sound.click(); persist(); roamingCat?.refresh(); render(); }
    else if (action === 'change-grade') { const sem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId), sub = sem?.subjects.find((x) => x.id === el.dataset.id); if (sub) { sub.grade = /^\d/.test(el.value) ? Number(el.value) : el.value; sound.click(); persist(); render(); } }
    else if (action === 'toggle-sub-exclude') { const sem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId), sub = sem?.subjects.find((x) => x.id === el.dataset.id); if (sub) { sub.excluded = !el.checked; sound.click(); persist(); render(); } }
    else if (action === 'change-app-status') { const a = state.academics.applications.find((x) => x.id === el.dataset.id); if (a) { a.status = el.value; sound.check(); if (el.value === 'Accepted') rewardXP(40, 3, 'HUGE congrats!!'); persist(); render(); } }
    else if (action === 'toggle-app-doc') { const a = state.academics.applications.find((x) => x.id === el.dataset.id), idx = Number(el.dataset.idx); if (a && a.docs?.[idx]) { a.docs[idx].done = el.checked; if (el.checked) { sound.check(); rewardXP(5, 0); } else sound.uncheck(); persist(); render(); } }
    else if (action === 'import-ics') {
      const f = el.files?.[0]; if (!f) return; const reader = new FileReader();
      reader.onload = () => {
        const imported = parseICSFile(String(reader.result || ''));
        if (!imported.length) { sound.error(); showToast('No timed events found in that .ics file.'); return; }
        state.academics.schedule.push(...imported);
        sound.complete();
        rewardXP(15, 1, `Imported ${imported.length} events from Google Calendar`);
        persist(); render();
      };
      reader.readAsText(f);
    }
    else if (action === 'import-json') {
      const f = el.files?.[0]; if (!f) return; const reader = new FileReader();
      reader.onload = () => {
        try {
          const p = JSON.parse(String(reader.result));
          if (p && p.academics && p.finance) { state = p; persist(); sound.complete(); ui.showSettings = false; roamingCat?.refresh(); showToast('Backup restored!'); render(); }
          else { sound.error(); showToast('Invalid backup file.'); }
        } catch { sound.error(); showToast('Could not read JSON file.'); }
      };
      reader.readAsText(f);
    }
  });

  viewEl.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.setField) {
      const row = ui.workoutSession?.exercises?.[Number(el.dataset.ex)]?.setRows?.[Number(el.dataset.set)];
      if (row) row[el.dataset.setField] = el.value;
    }
    else if (el.dataset.scratch === 'pp') { ui.ppScratch = el.value; }
    else if (el.dataset.filter === 'noteQuery') { ui.noteQuery = el.value; render(); }
    else if (el.dataset.whatif) { ui[el.dataset.whatif] = Number(el.value); render(); }
    else if (el.dataset.sim) {
      ui[el.dataset.sim] = Number(el.value);
      const cur = state.settings.currency || '₱', m = Number(ui.simMonthly), rate = Number(ui.simRate), yrs = Number(ui.simYears);
      const r = rate / 100 / 12, n = yrs * 12, fv = r > 0 ? m * ((Math.pow(1 + r, n) - 1) / r) : m * n, contrib = m * n;
      const fmt = (x) => `${cur}${Math.round(x).toLocaleString('en-US')}`, q = (id) => viewEl.querySelector(id);
      if (q('#mm-sim-monthly-out')) q('#mm-sim-monthly-out').textContent = `${fmt(m)}/mo`;
      if (q('#mm-sim-rate-out')) q('#mm-sim-rate-out').textContent = `${rate}% / yr`;
      if (q('#mm-sim-years-out')) q('#mm-sim-years-out').textContent = `${yrs} years`;
      if (q('#mm-sim-fv-out')) q('#mm-sim-fv-out').textContent = fmt(fv);
      if (q('#mm-sim-contrib-out')) q('#mm-sim-contrib-out').textContent = `You put in ${fmt(contrib)}`;
      if (q('#mm-sim-profit-out')) q('#mm-sim-profit-out').textContent = `+${fmt(fv - contrib)}`;
    } else if (el.dataset.action === 'set-volume') {
      state.settings.sfxVolume = Number(el.value);
      sound.configure({ volume: state.settings.sfxVolume });
      persist();
    }
  });

  viewEl.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]'); if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form, fd = new FormData(form), val = (k) => String(fd.get(k) ?? '').trim();

    switch (kind) {
      case 'dialog-submit': { const d = ui.dialog; ui.dialog = null; if (d?.onConfirm) d.onConfirm(val('value')); render(); break; }
      case 'save-gcal-url':
        state.academics.gcalUrl = val('gcalUrl');
        persist(); sound.check(); showToast(state.academics.gcalUrl ? 'Saved your Google Calendar link!' : 'Cleared Google Calendar link.'); render();
        break;
      case 'save-sync':
        state.sync = { ...state.sync, url: val('url'), anonKey: val('anonKey'), syncId: val('syncId') };
        persist(); sound.check(); ui.syncMsg = 'Sync settings saved locally.'; render();
        break;
      case 'quick-journal': { const t = todayISO(0), ex = state.notes.journal.find((j) => j.date === t); if (ex) ex.done = val('line'); else state.notes.journal.push({ id: uid('j'), date: t, mood: 'okay', done: val('line'), mind: '', tomorrow: '' }); sound.check(); rewardXP(8, 0, 'Journal saved'); render(); break; }
      case 'add-task': state.academics.tasks.push({ id: uid('t'), bucket: val('bucket') || 'academic', title: val('title'), context: val('context'), kind: val('kind') || 'Assignment', dueDate: val('dueDate'), fixed: fd.get('fixed') === 'on', effortMins: Number(val('effortMins')) || 25, batchTag: val('batchTag').replace(/^#/, '') || 'general', pinned: false, done: false }); sound.check(); persist(); render(); break;
      case 'add-prev-sem': {
        const custom = val('customName');
        const name = custom || `${val('ay') || 'AY 2024-2025'} · ${val('term') || '1st Sem'}`;
        const existing = state.academics.semesters.find((s) => s.name.toLowerCase() === name.toLowerCase());
        if (existing) {
          state.academics.activeSemesterId = existing.id;
          sound.tab(); persist(); showToast(`Switched to ${existing.name}`); render();
          break;
        }
        const id = uid('sem');
        state.academics.semesters.push({ id, name, subjects: [] });
        state.academics.activeSemesterId = id;
        sound.check(); persist(); showToast(`Added ${name} — paste or add its grades!`); render();
        break;
      }
      case 'add-subject': { const sem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId); if (sem) { const c = val('code').toUpperCase(), ti = val('title'), g = val('grade').toUpperCase(); sem.subjects.push({ id: uid('sub'), code: c, title: ti, units: Number(val('units')) || 3, grade: /^\d/.test(g) ? Number(g) : g, excluded: isNstpSubject(c, ti) }); sound.check(); persist(); render(); } break; }
      case 'import-pupsis-grades': {
        const raw = val('raw');
        const targetSem = val('targetSem') || 'auto';
        const replace = fd.get('replace') === 'on';

        if (targetSem === 'auto') {
          const groups = parsePupsisMultiSemester(raw);
          if (groups.length > 1 || (groups.length === 1 && groups[0].name !== 'Imported Semester')) {
            let totalSubs = 0;
            let firstId = null;
            for (const grp of groups) {
              let sem = state.academics.semesters.find((s) => s.name.toLowerCase() === grp.name.toLowerCase());
              if (!sem) {
                sem = { id: uid('sem'), name: grp.name, subjects: [] };
                state.academics.semesters.push(sem);
              }
              if (replace) sem.subjects = grp.subjects;
              else sem.subjects.push(...grp.subjects);
              totalSubs += grp.subjects.length;
              if (!firstId) firstId = sem.id;
            }
            if (firstId) state.academics.activeSemesterId = firstId;
            sound.complete();
            rewardXP(20, 1, `Imported ${groups.length} semester${groups.length > 1 ? 's' : ''} (${totalSubs} subjects)!`);
            render();
            break;
          }
        }

        const imp = parsePupsisGrades(raw);
        if (!imp.length) { sound.error(); showToast('No subject rows detected — try "1-Sem Sample" or "Multi-Sem History Sample".'); return; }
        const semId = (targetSem === 'auto' || targetSem === 'active') ? state.academics.activeSemesterId : targetSem;
        const sem = state.academics.semesters.find((s) => s.id === semId) || state.academics.semesters[0];
        if (sem) {
          if (replace) sem.subjects = imp;
          else sem.subjects.push(...imp);
          state.academics.activeSemesterId = sem.id;
          sound.complete();
          rewardXP(15, 1, `Imported ${imp.length} subjects into ${sem.name}`);
          render();
        }
        break;
      }
      case 'upload-study-file': {
        const fileInput = form.querySelector('input[type="file"]');
        const file = fileInput?.files?.[0];
        if (!file) { sound.error(); showToast('Choose a file first.'); return; }
        ui.fileUploadBusy = true;
        ui.fileUploadStatus = `Reading "${file.name}" and integrating study materials...`;
        render();
        try {
          const extracted = await extractStudyFile(file);
          const result = await integrateStudyFile(state, extracted, {
            targetDeck: val('deck'),
            makeNote: fd.get('makeNote') === 'on',
            makeCards: fd.get('makeCards') === 'on',
            makeProblems: fd.get('makeProblems') === 'on',
            extraFocus: val('focus'),
          });
          if (result.warning) {
            sound.error();
            ui.fileUploadStatus = result.warning;
          } else {
            const counts = applyStudyIntegrationToState(state, result);
            const parts = [];
            if (counts.addedNote) parts.push('+1 Note');
            if (counts.addedCards) parts.push(`+${counts.addedCards} Flashcards`);
            if (counts.addedProblems) parts.push(`+${counts.addedProblems} Practice Problems`);
            if (parts.length) {
              sound.sparkle();
              roamingCat?.celebrate(`integrated "${file.name}": ${parts.join(', ')}!`);
              rewardXP(20, 1, `AI integrated ${file.name}`);
              ui.fileUploadStatus = `Integrated "${file.name}" (${String(result.mode || 'offline').toUpperCase()}): ${parts.join(', ')}!`;
            } else {
              sound.click();
              ui.fileUploadStatus = `Read "${file.name}", but all extracted items were already in your deck or no targets were checked.`;
            }
          }
        } catch (err) {
          sound.error();
          ui.fileUploadStatus = `File integration error: ${err.message}`;
        } finally {
          ui.fileUploadBusy = false;
          render();
        }
        break;
      }
      case 'add-class': state.academics.schedule.push({ id: uid('cls'), code: val('code').toUpperCase(), title: val('title'), day: val('day'), start: val('day') === 'TBA' ? '' : val('start'), end: val('day') === 'TBA' ? '' : val('end'), mode: val('day') === 'TBA' ? 'TBA' : val('mode'), room: val('room') || 'TBA', prof: val('prof'), note: val('note'), cancelledToday: false }); sound.check(); persist(); render(); break;
      case 'import-pupsis-sched': { const imp = parsePupsisSchedule(val('raw')); if (!imp.length) { sound.error(); showToast('No classes detected — try "Load Sample Paste".'); return; } state.academics.schedule.push(...imp); sound.complete(); rewardXP(12, 0, `Imported ${imp.length} class slots`); render(); break; }
      case 'add-app': { const docs = val('docs').split(',').map((d) => d.trim()).filter(Boolean).map((name) => ({ name, done: false })); state.academics.applications.unshift({ id: uid('app'), title: val('title'), org: val('org'), category: val('category'), status: 'Preparing Docs', deadline: val('deadline'), minGwa: val('minGwa') ? Number(val('minGwa')) : null, notes: val('notes'), docs }); sound.check(); persist(); render(); break; }
      case 'add-app-doc': { const a = state.academics.applications.find((x) => x.id === form.dataset.id); if (a) { a.docs = a.docs || []; a.docs.push({ name: val('docName'), done: false }); sound.click(); persist(); render(); } break; }
      case 'add-fc': state.academics.flashcards.push({ id: uid('fc'), deck: val('deck').toUpperCase(), front: val('front'), back: val('back'), nextReview: todayISO(0), box: 1 }); sound.check(); persist(); render(); break;
      case 'add-pp': state.academics.practiceProblems.push({ id: uid('pp'), topic: val('topic'), timeMins: Number(val('timeMins')) || 5, question: val('question'), hint: val('hint'), solution: val('solution'), solvedCount: 0 }); sound.check(); persist(); render(); break;
      case 'add-tip': state.academics.tips.push({ id: uid('tip'), num: state.academics.tips.length + 1, title: val('title'), note: val('note') || 'Personal study reminder.', action: null, pinned: false }); sound.check(); persist(); render(); break;
      case 'save-note': { const id = val('id'), tags = val('tags').split(/[,\s]+/).map((t) => t.replace(/^#/, '').trim()).filter(Boolean); if (id) { const n = state.notes.items.find((x) => x.id === id); if (n) { n.title = val('title'); n.tags = tags; n.body = val('body'); n.updatedAt = todayISO(0); } ui.editingNoteId = null; } else state.notes.items.unshift({ id: uid('n'), title: val('title'), tags, body: val('body'), updatedAt: todayISO(0) }); sound.check(); rewardXP(8, 0, 'Note saved'); render(); break; }
      case 'save-journal': { const t = todayISO(0), ex = state.notes.journal.find((j) => j.date === t), en = { id: ex?.id || uid('j'), date: t, mood: val('mood'), done: val('done'), mind: val('mind'), tomorrow: val('tomorrow') }; if (ex) Object.assign(ex, en); else state.notes.journal.push(en); sound.complete(); rewardXP(10, 1, 'Daily journal saved'); render(); break; }
      case 'add-tx': state.finance.transactions.push({ id: uid('tx'), type: val('type'), amount: Number(val('amount')) || 0, date: val('date'), category: val('category'), note: val('note') }); sound.check(); rewardXP(5, 0, 'Logged money entry'); render(); break;
      case 'add-goal': state.finance.goals.push({ id: uid('g'), name: val('name'), target: Number(val('target')) || 1000, saved: Number(val('saved')) || 0 }); sound.check(); persist(); render(); break;
      case 'add-inv': state.finance.investments.push({ id: uid('inv'), name: val('name'), type: val('type'), invested: Number(val('invested')) || 0, current: Number(val('current')) || 0, apy: Number(val('apy')) || 0, note: val('note') }); sound.check(); persist(); render(); break;
      case 'log-sleep': { const d = val('date'), h = Number(val('hours')) || 7, q = val('quality'), ex = state.health.sleepLogs.find((s) => s.date === d); if (ex) { ex.hours = h; ex.quality = q; } else state.health.sleepLogs.push({ date: d, hours: h, quality: q }); state.health.sleepLogs.sort((a, b) => a.date.localeCompare(b.date)); sound.check(); rewardXP(h >= 7 ? 12 : 6, h >= 7 ? 1 : 0, h >= 7 ? 'Great sleep!' : 'Sleep logged'); render(); break; }
      case 'log-workout': state.health.workouts.push({ id: uid('w'), date: todayISO(0), activity: val('activity'), mins: Number(val('mins')) || 15 }); sound.complete(); rewardXP(12, 1, 'Movement logged'); render(); break;
      case 'gen-workout-plan': {
        const profile = { goal: val('goal'), equipment: val('equipment'), daysPerWeek: Number(val('daysPerWeek')) || 3, level: val('level') || 'Beginner' };
        state.health.fitness.profile = profile;
        state.health.fitness.plan = generateWorkoutPlan(profile);
        ui.workoutSession = null;
        sound.sparkle();
        roamingCat?.celebrate(`built your new ${profile.daysPerWeek}-day ${profile.equipment} split!`);
        persist();
        showToast('New personal training split generated!');
        render();
        break;
      }
      case 'add-plan-ex': {
        const day = (state.health.fitness?.plan || []).find((d) => d.id === form.dataset.dayId);
        if (day) {
          day.exercises = day.exercises || [];
          day.exercises.push({ id: uid('ex'), name: val('name'), sets: Number(val('sets')) || 3, reps: val('reps') || '10–12', restSec: 60, weight: val('weight') || 'BW', cue: '' });
          sound.check(); persist(); render();
        }
        break;
      }
      case 'add-pr': {
        const exercise = val('exercise'), value = val('value'), unit = val('unit') || 'reps';
        const existing = (state.health.fitness?.prs || []).find((p) => p.exercise.toLowerCase() === exercise.toLowerCase());
        if (existing) { existing.value = value; existing.unit = unit; existing.date = todayISO(0); }
        else state.health.fitness.prs.unshift({ id: uid('pr'), exercise, value, unit, date: todayISO(0) });
        sound.levelUp();
        roamingCat?.celebrate(`NEW PR!! ${exercise}: ${value} ${unit}!`);
        rewardXP(18, 1, 'New Personal Record!');
        render();
        break;
      }
      case 'log-mood': state.health.moodLogs.push({ id: uid('m'), date: todayISO(0), mood: val('mood'), triggers: val('triggers').split(',').map((s) => s.trim()).filter(Boolean), note: val('note') }); sound.check(); rewardXP(6, 0, 'Check-in logged'); render(); break;
      case 'ai-buy-check': ui.aiBuyInputs = { item: val('item'), price: val('price'), need: val('need') }; ui.aiDecisionMode = 'buy'; ui.aiDecisionResult = runLocalDecision(state, 'buy', ui.aiBuyInputs); sound.tab(); render(); break;
      case 'save-ai-settings': state.settings.aiProvider = val('aiProvider'); state.settings.aiModel = val('aiModel'); state.settings.aiApiKey = val('aiApiKey'); state.settings.aiEndpoint = val('aiEndpoint'); sound.check(); persist(); showToast(`AI provider saved: ${state.settings.aiProvider}`); render(); break;
      case 'ask-ai': {
        const q = val('question'); if (!q) return;
        ui.aiLastQuestion = q; ui.aiLoading = true; ui.aiChatReply = ''; render();
        try { ui.aiChatReply = await askRealAI(state, q); sound.complete(); }
        catch (err) { sound.error(); ui.aiChatReply = `Couldn't reach external AI (${err.message}).\n\nTip: Click "Copy Prompt for Any AI Chat" above, or switch Provider to "Offline Smart Rules"!`; }
        finally { ui.aiLoading = false; render(); }
        break;
      }
    }
  });

  render();
}
