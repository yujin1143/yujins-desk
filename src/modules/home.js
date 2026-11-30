/* ==========================================================================
   Mingming — Home ("Today's Desk") Module
   Calm, single-glance student desk: Top Auto-Priorities, Today's Classes,
   Quick Life Pulse (GWA, Safe Spend, Water/Sleep), Tip of the Day, Quick Journal.
   ========================================================================== */

import { buildPriorityQueue } from '../core/priority.js';
import { computeGWA } from '../core/pupsis.js';
import { renderOverallProgressStrip } from '../core/stats.js';
import { todayISO } from '../core/store.js';
import { esc, fmtMoney, fmtTime12, todayDayShort } from '../core/utils.js';

export function renderHome(state) {
  const queue = buildPriorityQueue(state);
  const topItems = queue.slice(0, 4);

  const curSem = state.academics.semesters.find((s) => s.id === state.academics.activeSemesterId) || state.academics.semesters[0];
  const gwaRes = computeGWA(curSem?.subjects || [], {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale,
  });

  // Safe daily spend calculation
  const curMonth = todayISO(0).slice(0, 7);
  const monthExp = state.finance.transactions
    .filter((t) => t.type === 'expense' && (t.date || '').startsWith(curMonth))
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const remainingBudget = Math.max(0, (state.finance.monthlyBudget || 0) - monthExp);
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const safeDaily = remainingBudget / daysLeft;

  const dayName = todayDayShort();
  const todaysClasses = state.academics.schedule
    .filter((c) => c.day === dayName)
    .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const tbaCount = state.academics.schedule.filter((c) => c.day === 'TBA' || c.mode === 'TBA').length;

  const water = state.health.waterToday || { cups: 0, goal: 8 };
  const lastSleep = state.health.sleepLogs[state.health.sleepLogs.length - 1];
  const pinnedTips = state.academics.tips.filter((t) => t.pinned);
  const tipOfDay = pinnedTips[new Date().getDate() % Math.max(1, pinnedTips.length)] || state.academics.tips[0];

  const todayJournal = state.notes.journal.find((j) => j.date === todayISO(0));
  const dueCards = state.academics.flashcards.filter((c) => !c.nextReview || c.nextReview <= todayISO(0)).length;

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Today's Desk</h1>
        <p class="mm-page-sub">${esc(new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }))} · one steady chunk at a time.</p>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="mm-btn is-sm" data-action="start-timer" data-mins="15">⏱ 15m Sprint</button>
        <button class="mm-btn is-sm is-primary" data-nav="ai">Ask Decision Helper</button>
      </div>
    </div>

    <!-- Life Pulse Strip -->
    <div class="mm-grid-4">
      <div class="mm-stat">
        <div class="mm-stat-label">Current ${state.settings.gradeScale === 'pup' ? 'GWA' : 'GPA'}</div>
        <div class="mm-stat-val">${gwaRes.gwa !== null ? gwaRes.gwa.toFixed(2) : '—'}</div>
        <div class="mm-stat-note">${esc(gwaRes.totalUnits)} graded units</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Safe Daily Spend</div>
        <div class="mm-stat-val">${esc(fmtMoney(Math.floor(safeDaily), state.settings.currency))}</div>
        <div class="mm-stat-note">${esc(fmtMoney(remainingBudget, state.settings.currency))} left · ${daysLeft}d</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Sleep &amp; Water</div>
        <div class="mm-stat-val">${lastSleep ? `${lastSleep.hours}h` : '—'} · ${water.cups}/${water.goal}</div>
        <div class="mm-stat-note">
          <button class="mm-btn is-sm is-ghost" style="padding:1px 6px;margin-top:2px" data-action="quick-water">+1 cup</button>
        </div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Study Review</div>
        <div class="mm-stat-val">${dueCards} cards</div>
        <div class="mm-stat-note">
          <button class="mm-btn is-sm is-ghost" style="padding:1px 6px;margin-top:2px" data-nav="academics" data-sub="study">Review now</button>
        </div>
      </div>
    </div>

    <div class="mm-grid-2">
      <!-- Auto-Prioritized Next Up -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Next Up (Auto-Marked)</h2>
          <button class="mm-btn is-sm is-ghost" data-nav="academics" data-sub="priority">Full list (${queue.length}) →</button>
        </div>
        ${topItems.length === 0 ? `
          <p class="mm-muted">Nothing urgent right now. Add tasks in Academics or take a breather.</p>
        ` : `
          <div class="mm-list">
            ${topItems.map((it) => `
              <div class="mm-item">
                ${it.itemType === 'task'
                  ? `<button class="mm-check" data-action="toggle-task" data-id="${esc(it.id)}" title="Mark done"></button>`
                  : `<span class="mm-tag" style="margin-top:2px">APP</span>`
                }
                <div class="mm-item-body">
                  <div class="mm-item-title">${esc(it.title)}</div>
                  <div class="mm-item-meta">
                    <span class="mm-prio p-${it.level}">${esc(it.label)} · ${it.score}</span>
                    <span class="mm-tag">${esc(it.source)}</span>
                    ${it.reasons.slice(0, 2).map((r) => `<span class="mm-tag">${esc(r)}</span>`).join('')}
                  </div>
                </div>
                ${it.itemType === 'task' ? `<button class="mm-btn is-sm is-ghost" data-action="start-timer" data-mins="${it.effortMins}" data-label="${esc(it.title)}" title="Time-limit sprint">${it.effortMins}m</button>` : ''}
              </div>
            `).join('')}
          </div>
        `}
      </section>

      <!-- Today's Class Schedule + Tip of the Day -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Classes (${esc(dayName)})</h2>
            <button class="mm-btn is-sm is-ghost" data-nav="academics" data-sub="schedule">Weekly grid →</button>
          </div>
          ${todaysClasses.length === 0 ? `
            <p class="mm-muted">No fixed classes scheduled for ${esc(dayName)}.${tbaCount ? ` (${tbaCount} TBA/unscheduled subject${tbaCount > 1 ? 's' : ''} — check GC!)` : ''}</p>
          ` : `
            <div class="mm-list">
              ${todaysClasses.map((c) => `
                <div class="mm-class-block mode-${c.mode.toLowerCase()} ${c.cancelledToday ? 'is-cancelled' : ''}">
                  <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">
                    <strong>${esc(c.code)} — ${esc(c.title)}</strong>
                    <span class="mm-tag">${esc(c.mode)}</span>
                  </div>
                  <div class="mm-muted mm-mono">${esc(fmtTime12(c.start))}–${esc(fmtTime12(c.end))} · ${esc(c.room)}</div>
                </div>
              `).join('')}
            </div>
          `}
          ${tbaCount ? `<div class="mm-muted" style="margin-top:8px;font-size:0.78rem;">Note: ${tbaCount} TBA/inconsistent class${tbaCount > 1 ? 'es' : ''} sitting in your TBA tray.</div>` : ''}
        </section>

        ${tipOfDay ? `
          <section class="mm-card" style="background:var(--honey-tint);">
            <div class="mm-card-head" style="margin-bottom:6px;">
              <h2 class="mm-card-title">Tip #${tipOfDay.num}: ${esc(tipOfDay.title)}</h2>
              <button class="mm-btn is-sm is-ghost" data-nav="academics" data-sub="tips">All 16</button>
            </div>
            <p style="margin:0 0 8px;font-size:0.84rem;">${esc(tipOfDay.note)}</p>
            ${tipOfDay.action ? (
              tipOfDay.action.timer
                ? `<button class="mm-btn is-sm" data-action="start-timer" data-mins="${tipOfDay.action.timer}">${esc(tipOfDay.action.label)}</button>`
                : `<button class="mm-btn is-sm" data-nav="${esc(tipOfDay.action.tab)}" ${tipOfDay.action.sub ? `data-sub="${esc(tipOfDay.action.sub)}"` : ''}>${esc(tipOfDay.action.label)}</button>`
            ) : ''}
          </section>
        ` : ''}
      </div>
    </div>

    <!-- Overall Progress Across All Sections -->
    ${renderOverallProgressStrip(state)}

    <!-- Quick 1-Line Daily Journal (Tip #16) -->
    <section class="mm-card">
      <div class="mm-card-head" style="margin-bottom:8px;">
        <h2 class="mm-card-title">Quick Daily Journal (Tip #16)</h2>
        <button class="mm-btn is-sm is-ghost" data-nav="notes" data-sub="journal">Journal archive →</button>
      </div>
      <form data-form="quick-journal" class="mm-form-row" style="grid-template-columns:1fr auto;">
        <input class="mm-input" name="line" placeholder="One honest line about today (what got done, or what's on your mind)..." value="${esc(todayJournal?.done || '')}" required />
        <button class="mm-btn is-primary" type="submit">${todayJournal ? 'Update Today' : 'Save Entry'}</button>
      </form>
    </section>
  `;
}
