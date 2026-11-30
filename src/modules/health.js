/* ==========================================================================
   Mingming — Physical & Mental Health Module
   Physical: Sleep (Tip #1), Hydration cups, Movement log
   Mental: Mood Check-In, 4-4-4-4 Box Breathing Timer, No-Judgment Brain Dump
   ========================================================================== */

import { renderHealthStatsTab } from '../core/stats.js';
import { todayISO } from '../core/store.js';
import { esc } from '../core/utils.js';
import { renderFitnessTrainer } from './fitness.js';

const MOODS = [
  { id: 'overwhelmed', face: 'x_x', label: 'Overwhelmed' },
  { id: 'tired',       face: '-_-', label: 'Tired' },
  { id: 'okay',        face: '•_•', label: 'Okay' },
  { id: 'calm',        face: '^_^', label: 'Calm' },
  { id: 'energized',   face: '*_*', label: 'Energized' },
];

export function renderHealth(state, ui) {
  const sub = ui.healthSub || 'trainer';
  const water = state.health.waterToday || { date: todayISO(0), cups: 0, goal: 8 };
  const recentSleep = state.health.sleepLogs.slice(-7);
  const avgSleep = recentSleep.length
    ? (recentSleep.reduce((s, x) => s + Number(x.hours || 0), 0) / recentSleep.length)
    : null;

  const latestMood = state.health.moodLogs[state.health.moodLogs.length - 1];
  const breath = ui.breathing || { active: false, phase: 'Ready', cls: '', sec: 4 };

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Body, Mind &amp; Fitness</h1>
        <p class="mm-page-sub">Coach Matcha’s training corner + sleep (Tip #1), hydration, and exam-week calm tools.</p>
      </div>
    </div>

    <div class="mm-subtabs">
      <button class="mm-subtab ${sub === 'trainer' ? 'is-active' : ''}" data-subtab="healthSub" data-val="trainer">Personal Trainer</button>
      <button class="mm-subtab ${sub === 'physical' ? 'is-active' : ''}" data-subtab="healthSub" data-val="physical">Sleep, Water &amp; Activity</button>
      <button class="mm-subtab ${sub === 'mental' ? 'is-active' : ''}" data-subtab="healthSub" data-val="mental">Mental (Mood, Breathe, Dump)</button>
      <button class="mm-subtab ${sub === 'stats' ? 'is-active' : ''}" data-subtab="healthSub" data-val="stats">Stats</button>
    </div>

    ${sub === 'stats' ? renderHealthStatsTab(state) : sub === 'trainer' ? renderFitnessTrainer(state, ui) : sub === 'physical' ? `
      <div class="mm-grid-2" style="align-items:start;">
        <!-- Sleep Tracker (Tip #1) -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Sleep Log 💤 (Tip #1)</h2>
            <span class="mm-pill ${avgSleep && avgSleep >= 7 ? 'is-sage' : 'is-honey'}">Avg: ${avgSleep ? `${avgSleep.toFixed(1)}h` : '—'}</span>
          </div>

          <!-- 7-day Sleep Visual -->
          ${recentSleep.length ? `
            <div style="display:flex;align-items:flex-end;gap:8px;height:110px;padding:10px 8px 4px;background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);margin-bottom:12px;">
              ${recentSleep.map((s) => {
                const pct = Math.min(100, Math.round((Number(s.hours) / 10) * 100));
                const color = s.hours >= 7 ? 'var(--sage)' : s.hours >= 6 ? 'var(--honey)' : 'var(--berry)';
                return `
                  <div style="flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;gap:3px;">
                    <span class="mm-mono" style="font-size:0.75rem;font-weight:700;">${s.hours}h</span>
                    <div style="width:100%;max-width:34px;height:${Math.max(12, pct)}%;background:${color};border:1.5px solid var(--line-strong);border-radius:4px 4px 0 0;"></div>
                    <span class="mm-mono" style="font-size:0.75rem;color:var(--ink-soft);">${esc(s.date.slice(5))}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<p class="mm-muted">No sleep logged yet. Aim for 7–8 hours!</p>`}

          <form data-form="log-sleep" class="mm-form-row">
            <div class="mm-field">
              <label class="mm-label">Date</label>
              <input class="mm-input" type="date" name="date" value="${todayISO(0)}" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Hours slept</label>
              <input class="mm-input" type="number" step="0.5" min="0" max="16" name="hours" value="7.5" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Quality</label>
              <select class="mm-select" name="quality">
                <option>Good</option>
                <option>Okay</option>
                <option>Tired</option>
                <option>Crammed</option>
              </select>
            </div>
            <button class="mm-btn is-primary" type="submit">Log Sleep</button>
          </form>
        </section>

        <!-- Hydration & Movement -->
        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="mm-card">
            <div class="mm-card-head">
              <h2 class="mm-card-title">Water Today</h2>
              <span class="mm-pill is-sky">${water.cups} / ${water.goal} cups</span>
            </div>
            <p class="mm-muted" style="margin:0 0 10px;">Tap a cup to drink (iced coffee doesn’t count, sorry).</p>
            <div class="mm-water-row">
              ${Array.from({ length: water.goal }).map((_, idx) => `
                <button class="mm-cup ${idx < water.cups ? 'is-full' : ''}" data-action="set-water" data-cups="${idx + 1 === water.cups ? idx : idx + 1}" title="Set ${idx + 1} cups">
                  <span class="mm-cup-fill"></span>
                </button>
              `).join('')}
            </div>
          </section>

          <section class="mm-card">
            <div class="mm-card-head">
              <h2 class="mm-card-title">Movement Log</h2>
              <span class="mm-muted">${state.health.workouts.length} logged</span>
            </div>
            <form data-form="log-workout" class="mm-form-row" style="margin-bottom:10px;">
              <div class="mm-field" style="grid-column:span 2;">
                <label class="mm-label">Activity</label>
                <input class="mm-input" name="activity" placeholder="e.g. Walked to LRT, 15m stretch, home workout" required />
              </div>
              <div class="mm-field">
                <label class="mm-label">Mins</label>
                <input class="mm-input" type="number" min="1" max="300" name="mins" value="20" required />
              </div>
              <button class="mm-btn is-sage" type="submit">Add</button>
            </form>
            <div class="mm-list">
              ${state.health.workouts.slice(-5).reverse().map((w) => `
                <div class="mm-item" style="padding:7px 10px;">
                  <div>
                    <div class="mm-item-title" style="font-size:0.85rem;">${esc(w.activity)}</div>
                    <div class="mm-muted mm-mono" style="font-size:0.75rem;">${esc(w.date)} · ${w.mins} mins</div>
                  </div>
                  <button class="mm-btn is-sm is-ghost" data-action="delete-workout" data-id="${esc(w.id)}">✕</button>
                </div>
              `).join('') || `<p class="mm-muted">Even a 10-min stretch counts.</p>`}
            </div>
          </section>
        </div>
      </div>
    ` : `
      <!-- Mental Health Tab -->
      <div class="mm-grid-2" style="align-items:start;">
        <!-- Mood Check-In -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Mood Check-In</h2>
            ${latestMood ? `<span class="mm-tag">Latest: ${esc(latestMood.mood)}</span>` : ''}
          </div>
          <form data-form="log-mood" style="display:flex;flex-direction:column;gap:10px;">
            <div class="mm-mood-row">
              ${MOODS.map((m) => `
                <button type="button" class="mm-mood-btn ${(ui.selectedMood || 'calm') === m.id ? 'is-active' : ''}" data-action="pick-mood" data-mood="${m.id}">
                  <span class="mm-mono" style="font-size:0.95rem;">${m.face}</span>
                  <span>${m.label}</span>
                </button>
              `).join('')}
            </div>
            <input type="hidden" name="mood" value="${esc(ui.selectedMood || 'calm')}" />
            <div class="mm-field">
              <label class="mm-label">What's affecting it? (optional)</label>
              <input class="mm-input" name="triggers" placeholder="acads, sleep, money, org, friends" />
            </div>
            <div class="mm-field">
              <label class="mm-label">Short check-in note</label>
              <input class="mm-input" name="note" placeholder="Just being honest with myself..." />
            </div>
            <button class="mm-btn is-primary" type="submit">Log Check-In</button>
          </form>

          ${state.health.moodLogs.length ? `
            <div class="mm-list" style="margin-top:12px;">
              ${state.health.moodLogs.slice(-4).reverse().map((ml) => `
                <div class="mm-item" style="padding:7px 10px;">
                  <div>
                    <strong>${esc(ml.mood)}</strong> <span class="mm-mono mm-muted">· ${esc(ml.date)}</span>
                    ${ml.note ? `<div style="font-size:0.82rem;">${esc(ml.note)}</div>` : ''}
                  </div>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    ${(ml.triggers || []).map((tg) => `<span class="mm-tag">${esc(tg)}</span>`).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <!-- Cozy Breathing & No-Judgment Brain Dump -->
        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="mm-card" style="text-align:center;">
            <div class="mm-card-head">
              <h2 class="mm-card-title">4-4-4-4 Box Breathing</h2>
              <span class="mm-muted">Exam stress reset</span>
            </div>
            <div class="mm-breath-circle ${breath.cls}">
              <div>${esc(breath.phase)}</div>
              ${breath.active ? `<div class="mm-mono" style="font-size:1.1rem;">${breath.sec}</div>` : ''}
            </div>
            <div style="margin-top:10px;">
              <button class="mm-btn ${breath.active ? 'is-danger' : 'is-sage'}" data-action="toggle-breath">
                ${breath.active ? 'Stop Breathing Guide' : 'Start 1-Min Calm Reset'}
              </button>
            </div>
          </section>

          <section class="mm-card">
            <div class="mm-card-head">
              <h2 class="mm-card-title">No-Judgment Brain Dump</h2>
            </div>
            <p class="mm-muted" style="margin:0 0 8px;">Stressed out? Type everything swirling in your head, then either save it to your journal or toss it away.</p>
            <textarea id="mm-brain-dump" class="mm-textarea" placeholder="Let it out here..."></textarea>
            <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <button class="mm-btn is-sm is-primary" data-action="dump-to-journal">Save to Journal</button>
              <button class="mm-btn is-sm" data-action="dump-toss">Toss &amp; Let Go</button>
            </div>
          </section>
        </div>
      </div>
    `}
  `;
}
