/* ==========================================================================
   YUJIN's Desk v5 — Today (Desk Hub)
   IntPortal-inspired clean daily flow:
     1. Live 60fps Rust Pixel Study Desk Banner
     2. Up Next / In Session Hero with crisp SVG Pixel Numerals
     3. Unified Due Card (Stamp-Alone Done + 5s Undo + Quick +Add Ticket)
     4. Today's Classes with Free-Gap Bands
     5. GPA & Cashflow At-a-Glance Strip
   ========================================================================== */

import { esc, fmtMoney } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

function formatHeaderDate() {
  const d = new Date();
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function renderTodayView(state, snap, ui) {
  const sched = snap?.schedule || {};
  const hero = sched.hero || { status: 'none', heroNum: '--' };
  const timeline = Array.isArray(sched.timeline) ? sched.timeline : [];
  const deadlines = snap?.deadlines || {};
  const ranked = Array.isArray(deadlines.ranked) ? deadlines.ranked : [];
  const grades = snap?.grades || {};
  const finance = snap?.finance || {};
  const reminders = snap?.reminders || {};
  const cur = state.settings?.currency || '₱';

  const dueSoon = ranked.filter((d) => d.overdue || d.daysLeft <= 7).slice(0, 6);
  const doneTodayList = (state.doneHistory || []).slice(0, 4);
  const totalSegmentCount = Math.min(8, dueSoon.length + doneTodayList.length);
  const filledSegments = Math.min(totalSegmentCount, doneTodayList.length);

  const syncLine = state.sync?.lastSynced
    ? `Synced ${state.sync.lastSynced}`
    : (reminders.count > 0 ? `Next alert: ${reminders.nextSummary}` : 'Offline-first · Rust WASM');

  // Build Hero Card (Up Next / In Session)
  let heroHtml = '';
  if (hero.status === 'none') {
    heroHtml = `
      <div class="yd-card yd-notch yd-hero-card">
        <div class="yd-hero-top">
          <div>
            <div class="yd-label yd-muted">DESK STATUS</div>
            <div class="yd-hero-title">All clear on today's schedule</div>
            <div class="yd-caption yd-muted">Add classes in Schedule or import your PUPSIS COR.</div>
          </div>
          <button class="yd-btn yd-btn-accent" data-action="nav" data-tab="schedule">
            ${pixelIcon('schedule', 15)} Open Schedule
          </button>
        </div>
      </div>
    `;
  } else {
    const isLive = hero.status === 'in_session';
    const tagLabel = isLive ? 'IN SESSION NOW' : (hero.status === 'up_next' ? 'UP NEXT' : `NEXT CLASS · ${hero.dayTag || ''}`);
    heroHtml = `
      <div class="yd-card yd-notch yd-hero-card ${isLive ? 'is-live' : ''}">
        <div class="yd-hero-grid">
          <div class="yd-hero-left">
            <div class="yd-label ${isLive ? 'yd-good' : 'yd-muted'}">${esc(tagLabel)}</div>
            <div class="yd-hero-code">${esc(hero.code)}</div>
            <div class="yd-hero-title">${esc(hero.title)}</div>
            <div class="yd-hero-meta">
              ${esc(hero.timeRange || '')}
              ${hero.room ? ` · ${esc(hero.room)}` : ''}
              ${hero.prof ? ` · ${esc(hero.prof)}` : ''}
            </div>
          </div>
          <div class="yd-hero-right">
            <div class="yd-hero-num" data-count-key="today-hero">
              ${renderPixelNum(isLive ? hero.countdownLabel : (hero.heroNum || '--'), { height: 34 })}
            </div>
            <div class="yd-label yd-muted" style="text-align:right;margin-top:4px;">
              ${isLive ? 'LEFT' : esc(hero.dayTag || 'TODAY')}
            </div>
          </div>
        </div>
        ${isLive ? `
          <div class="yd-progress-track" style="margin-top:12px;">
            <div class="yd-progress-fill" style="width:${Math.min(100, Math.max(4, Number(hero.progressPct || 0)))}%"></div>
          </div>
        ` : (hero.status === 'up_next' ? `
          <div class="yd-hero-foot">
            <span class="yd-pill yd-pill-accent">Starts in ${esc(hero.countdownLabel)}</span>
            <span class="yd-caption yd-muted">${esc(hero.mode || 'F2F')}</span>
          </div>
        ` : '')}
      </div>
    `;
  }

  // Build Unified Due Card with Stamp-Alone Done rows
  const segmentsHtml = totalSegmentCount > 1
    ? `<div class="yd-seg-bar" aria-label="${filledSegments} of ${totalSegmentCount} done">${
        Array.from({ length: totalSegmentCount }, (_, i) => `<span class="yd-seg ${i < filledSegments ? 'is-filled' : ''}"></span>`).join('')
      }</div>`
    : '';

  const dueRowsHtml = dueSoon.length === 0
    ? `<div class="yd-empty-inline">
         <span class="yd-good-dot">${pixelIcon('check', 15)}</span>
         <span>All clear this week. Nice pace!</span>
       </div>`
    : dueSoon.map((item) => {
        const isStamping = ui.stampingTaskId === item.id;
        const isApp = item.source === 'app';
        return `
          <div class="yd-due-row ${isStamping ? 'is-stamping' : ''}" data-due-id="${esc(item.id)}">
            ${isApp
              ? `<button class="yd-done-box" data-action="nav" data-tab="tasks" data-sub="apps" aria-label="Open application">
                   <span class="yd-checkbox"></span>
                   <span class="yd-label">App</span>
                 </button>`
              : `<button class="yd-done-box" data-action="stamp-done" data-id="${esc(item.id)}" aria-label="Mark ${esc(item.title)} done">
                   <span class="yd-checkbox ${isStamping ? 'is-checked' : ''}">${isStamping ? pixelIcon('check', 12) : ''}</span>
                   <span class="yd-label">Done</span>
                 </button>`
            }
            <div class="yd-due-body">
              <div class="yd-due-title">${esc(item.title)}</div>
              <div class="yd-due-meta">
                <span class="yd-tone-${esc(item.tone)}">${esc(item.dueWord)}</span>
                ${item.context ? ` · <span>${esc(item.context)}</span>` : ''}
                ${item.bucket === 'org' ? ' · <span class="yd-tag-mini">Org/Work</span>' : ''}
              </div>
            </div>
            <span class="yd-stamp-inline ${isStamping ? 'is-visible' : ''}">DONE</span>
          </div>
        `;
      }).join('');

  // Build Today's Classes + Free Gap Bands
  const timelineHtml = timeline.length === 0
    ? `<div class="yd-card yd-muted yd-caption" style="padding:16px;">No classes scheduled for ${esc(sched.todayName || 'today')}. ${
        sched.tomorrowFirst
          ? `Tomorrow starts with <strong>${esc(sched.tomorrowFirst.code)}</strong> at ${esc(sched.tomorrowFirst.timeLabel)}.`
          : ''
      }</div>`
    : timeline.map((row) => {
        if (row.kind === 'gap') {
          return `
            <div class="yd-gap-band ${row.inNow ? 'is-now' : ''}">
              <span class="yd-label">${esc(row.label)}</span>
            </div>
          `;
        }
        return `
          <button class="yd-class-row is-${esc(row.state)}" data-action="open-class-sheet" data-id="${esc(row.id)}">
            <div class="yd-class-times">
              <div class="yd-time-start">${esc(row.startLabel)}</div>
              <div class="yd-time-end">${esc(row.endLabel)}</div>
            </div>
            <div class="yd-class-bar" style="background:${esc(row.color || 'var(--accent)')}"></div>
            <div class="yd-class-info">
              <div class="yd-class-head">
                <span class="yd-class-code">${esc(row.code)}</span>
                ${row.mode && row.mode !== 'F2F' ? `<span class="yd-stamp-mini is-${esc(row.mode.toLowerCase())}">${esc(row.mode.toUpperCase())}</span>` : ''}
                ${row.leftLabel ? `<span class="yd-pill yd-pill-accent">${esc(row.leftLabel)}</span>` : ''}
              </div>
              <div class="yd-class-title">${esc(row.title)}</div>
              <div class="yd-class-sub">${esc(row.room || row.mode)}${row.prof ? ` · ${esc(row.prof)}` : ''}</div>
            </div>
          </button>
        `;
      }).join('');

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div>
          <h1 class="yd-title">${esc(formatHeaderDate())}</h1>
          <div class="yd-caption yd-muted">${esc(syncLine)}</div>
        </div>
        <div class="yd-head-actions">
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="open-quick-add">
            ${pixelIcon('plus', 14)} Quick Due
          </button>
        </div>
      </header>

      ${renderDeskBanner('today', {
        badgeText: `${deadlines.activeCount || 0} DUE · GPA ${grades.current?.gwaText || '--'}`,
        metricPct: deadlines.completionPct || 50,
      })}

      ${heroHtml}

      <section class="yd-card yd-notch yd-due-card">
        <div class="yd-card-head">
          <div class="yd-label yd-muted">DUE</div>
          <div class="yd-row-gap">
            <button class="yd-link-btn yd-accent-text" data-action="open-quick-add">
              ${pixelIcon('plus', 13)} Add
            </button>
            <button class="yd-link-btn yd-muted" data-action="nav" data-tab="tasks">All tasks →</button>
          </div>
        </div>
        ${segmentsHtml}
        <div class="yd-due-list">${dueRowsHtml}</div>
        ${ui.undoTask ? `
          <div class="yd-undo-strip">
            <span>Marked <strong>${esc(ui.undoTask.title)}</strong> done</span>
            <button class="yd-btn yd-btn-accent yd-btn-xs" data-action="undo-done">Undo</button>
          </div>
        ` : (doneTodayList.length > 0 ? `
          <div class="yd-done-week-foot">
            <span class="yd-label yd-muted">DONE THIS WEEK · ${doneTodayList.length}</span>
            <span class="yd-caption yd-muted">${esc(doneTodayList[0].title)}</span>
          </div>
        ` : '')}
      </section>

      <section class="yd-section">
        <div class="yd-section-head">
          <span class="yd-label yd-muted">TODAY'S CLASSES</span>
          <button class="yd-link-btn yd-muted" data-action="nav" data-tab="schedule">Week view →</button>
        </div>
        <div class="yd-timeline">${timelineHtml}</div>
      </section>

      <section class="yd-glance-grid">
        <button class="yd-card yd-glance-tile" data-action="nav" data-tab="grades">
          <div class="yd-label yd-muted">THIS TERM GPA</div>
          <div class="yd-glance-val yd-accent-text">${renderPixelNum(grades.current?.gwaText || '--', { height: 28 })}</div>
          <div class="yd-caption yd-muted">${esc(grades.current?.standing || 'Add grades')}</div>
        </button>
        <button class="yd-card yd-glance-tile" data-action="nav" data-tab="finance">
          <div class="yd-label yd-muted">MONTHLY NET</div>
          <div class="yd-glance-val yd-good">${esc(fmtMoney(finance.netCashflow || 0, cur))}</div>
          <div class="yd-caption yd-muted">${Math.round(finance.savingsRate || 0)}% savings rate · Net worth ${esc(fmtMoney(finance.netWorth || 0, cur))}</div>
        </button>
      </section>
    </div>
  `;
}
