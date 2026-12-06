/* ==========================================================================
   YUJIN's Desk v5.3 — Today (Human-Centric Daily Hub)
   - Energy-Aware "Low-Battery Day" Mode (1-tap gentle essentials filter)
   - 5-Minute "Sunday Reset" Guided Ritual launcher
   - Sectograph Radial Day Clock with Commute/Prep buffers
   - Exam & Milestone Countdown with Quiet Pace Indicator
   - Mood Tracker + Compassionate Grace Days on "Trying To Be Better"
   - Weekly "Small Wins" Snapshot
   ========================================================================== */

import { esc, fmtMoney } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { todayISO, MOOD_OPTIONS } from '../core/store.js';
import { renderDeskBanner } from './desk-banner.js';
import { renderSectographCard } from './sectograph.js';

function formatHeaderDate() {
  const d = new Date();
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function calcCompassionateStreak(habit) {
  const doneSet = new Set(habit?.doneDates || []);
  const graceSet = new Set(habit?.graceDates || []);
  let streak = 0;
  let graceUsed = 0;
  for (let offset = 0; offset < 60; offset++) {
    const iso = todayISO(-offset);
    if (doneSet.has(iso)) {
      streak++;
    } else if (graceSet.has(iso)) {
      streak++;
      graceUsed++;
    } else if (offset === 0) {
      // Allow today not yet checked without breaking yesterday's streak!
      continue;
    } else {
      break;
    }
  }
  return { streak, graceUsed };
}

function renderExamPaceStrip(ranked, isCollapsed = false) {
  const milestones = (Array.isArray(ranked) ? ranked : [])
    .filter((d) => !d.overdue && d.daysLeft >= 0 && d.daysLeft <= 21)
    .filter((d) => /exam|midterm|final|project|thesis|lab|defense/i.test(`${d.kind || ''} ${d.title || ''}`) || d.source === 'app')
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 3);

  if (!milestones.length) return '';

  if (isCollapsed) {
    const first = milestones[0];
    return `
      <section class="yd-card yd-notch yd-ribbon-card">
        <div class="yd-card-head">
          <div class="yd-row-gap yd-grow" style="min-width:0;">
            <span class="yd-label yd-muted">UPCOMING MILESTONES</span>
            <span class="yd-caption yd-ellipsis"><strong>${esc(first.title)}</strong> (${first.daysLeft === 0 ? 'Today' : `${first.daysLeft}d left`})${milestones.length > 1 ? ` +${milestones.length - 1} more` : ''}</span>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="toggle-today-card" data-card="milestones">Expand ▾</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="yd-card yd-notch yd-pace-card">
      <div class="yd-card-head" style="margin-bottom:8px;">
        <div class="yd-label yd-muted">UPCOMING MILESTONES · QUIET PACE</div>
        <div class="yd-row-gap">
          <button type="button" class="yd-link-btn yd-accent-text" data-action="start-timer" data-mins="15" data-label="Milestone Easy Start">15m Easy Start →</button>
          <button type="button" class="yd-collapse-btn" data-action="toggle-today-card" data-card="milestones" title="Collapse card" aria-label="Collapse Milestones">▴</button>
        </div>
      </div>
      <div class="yd-pace-list">
        ${milestones.map((m) => {
          const d = Number(m.daysLeft || 0);
          let cue = 'Early runway — 15 mins/day keeps you comfortably ahead.';
          let tone = 'good';
          if (d === 0) {
            cue = 'Today — focus on calm execution & finish clean.';
            tone = 'warn';
          } else if (d <= 2) {
            cue = 'Final stretch — do 1 timed drill and protect your sleep tonight.';
            tone = 'accent';
          } else if (d <= 6) {
            cue = 'Steady pace — 20–25 mins/day avoids any last-minute cramming.';
            tone = 'good';
          }
          const pct = Math.max(8, Math.min(100, Math.round(((21 - Math.min(21, d)) / 21) * 100)));
          return `
            <div class="yd-pace-item">
              <div class="yd-card-head">
                <div class="yd-due-title">${esc(m.title)}</div>
                <span class="yd-pill yd-pill-${tone}">${d === 0 ? 'TODAY' : `${d}d left`}</span>
              </div>
              <div class="yd-progress-track" style="margin:6px 0 4px;">
                <div class="yd-progress-fill is-${tone}" style="width:${pct}%"></div>
              </div>
              <div class="yd-caption yd-muted">${cue}</div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderSmallWinsCard(state, finance, cur, isCollapsed = false) {
  const last7Set = new Set(Array.from({ length: 7 }, (_, i) => todayISO(-i)));
  const doneCount = (state.doneHistory || []).filter((d) => last7Set.has(d.doneDate)).length;
  const habits = Array.isArray(state.growth?.habits) ? state.growth.habits : [];
  let habitHits = 0;
  let graceHits = 0;
  for (const h of habits) {
    for (const d of (h.doneDates || [])) if (last7Set.has(d)) habitHits++;
    for (const d of (h.graceDates || [])) if (last7Set.has(d)) graceHits++;
  }
  const skippedSaved = (state.finance?.waitlist || [])
    .filter((w) => w.status === 'skipped')
    .reduce((sum, w) => sum + Number(w.price || 0), 0);

  const weekMoods = (state.growth?.moods || []).filter((m) => last7Set.has(m.date));
  let topMoodLabel = 'Check in';
  if (weekMoods.length) {
    const freq = {};
    for (const m of weekMoods) freq[m.mood] = (freq[m.mood] || 0) + 1;
    const bestId = Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
    topMoodLabel = MOOD_OPTIONS.find((x) => x.id === bestId)?.label || bestId;
  }

  if (isCollapsed) {
    return `
      <section class="yd-card yd-notch yd-ribbon-card">
        <div class="yd-card-head">
          <div class="yd-row-gap yd-grow" style="min-width:0;">
            <span class="yd-label yd-good">SMALL WINS</span>
            <span class="yd-caption yd-muted yd-ellipsis">${doneCount} done · ${habitHits} check-ins · ${esc(topMoodLabel)} · ${Math.round(finance.savingsRate || 0)}% saved</span>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="toggle-today-card" data-card="wins">Expand ▾</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="yd-card yd-notch yd-wins-card">
      <div class="yd-card-head" style="margin-bottom:10px;">
        <div class="yd-grow">
          <div class="yd-label yd-good">THIS WEEK'S SMALL WINS</div>
          <div class="yd-caption yd-muted">Quiet proof that you're showing up — even on heavy weeks.</div>
        </div>
        <div class="yd-row-gap">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-sunday-reset">Sunday Reset</button>
          <button type="button" class="yd-collapse-btn" data-action="toggle-today-card" data-card="wins" title="Collapse card" aria-label="Collapse Small Wins">▴</button>
        </div>
      </div>
      <div class="yd-wins-grid">
        <div class="yd-win-tile">
          <div class="yd-label yd-muted">TASKS DONE</div>
          <div class="yd-win-val yd-accent-text">${doneCount}</div>
          <div class="yd-caption yd-muted">last 7 days</div>
        </div>
        <div class="yd-win-tile">
          <div class="yd-label yd-muted">BETTER ME</div>
          <div class="yd-win-val yd-good">${habitHits}</div>
          <div class="yd-caption yd-muted">${graceHits ? `+ ${graceHits} grace rest` : 'check-ins'}</div>
        </div>
        <div class="yd-win-tile">
          <div class="yd-label yd-muted">MOOD VIBE</div>
          <div class="yd-win-val">${esc(topMoodLabel)}</div>
          <div class="yd-caption yd-muted">${weekMoods.length} logged</div>
        </div>
        <div class="yd-win-tile">
          <div class="yd-label yd-muted">SAVED PACE</div>
          <div class="yd-win-val yd-money ${(finance.savingsRate || 0) >= 0 ? 'yd-good' : 'yd-bad'}">${Math.round(finance.savingsRate || 0)}%</div>
          <div class="yd-caption yd-muted yd-money">${skippedSaved > 0 ? `${esc(fmtMoney(skippedSaved, cur))} pause saved` : 'monthly savings'}</div>
        </div>
      </div>
    </section>
  `;
}

function renderTodayGrowthCard(state, isCollapsed = false) {
  const today = todayISO(0);
  const moods = Array.isArray(state.growth?.moods) ? state.growth.moods : [];
  const habits = Array.isArray(state.growth?.habits) ? state.growth.habits : [];
  const todayMoodEntry = moods.find((m) => m.date === today) || null;
  const activeMoodId = todayMoodEntry?.mood || '';
  const activeMoodObj = MOOD_OPTIONS.find((m) => m.id === activeMoodId) || null;
  const lowBat = Boolean(state.settings?.lowBatteryMode);
  const drainedMood = activeMoodId === 'tired' || activeMoodId === 'stressed';

  const last7 = Array.from({ length: 7 }, (_, i) => todayISO(i - 6));
  const doneHabitsToday = habits.filter((h) => (h.doneDates || []).includes(today)).length;
  const graceHabitsToday = habits.filter((h) => (h.graceDates || []).includes(today)).length;

  if (isCollapsed) {
    return `
      <section class="yd-card yd-notch yd-ribbon-card">
        <div class="yd-card-head">
          <div class="yd-row-gap yd-grow" style="min-width:0;">
            <span class="yd-label yd-accent-text">MOOD &amp; BETTER ME</span>
            <span class="yd-caption yd-muted yd-ellipsis">${activeMoodObj ? `${esc(activeMoodObj.label)} · ` : ''}${doneHabitsToday}/${habits.length} done${graceHabitsToday ? ` · ${graceHabitsToday} grace` : ''}</span>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="toggle-today-card" data-card="growth">Expand ▾</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="yd-card yd-notch yd-growth-card">
      <div class="yd-card-head">
        <div class="yd-grow">
          <div class="yd-label yd-accent-text">MOOD &amp; TRYING TO BE BETTER</div>
          <div class="yd-caption yd-muted">
            ${activeMoodObj ? `Today: <strong>${esc(activeMoodObj.label)}</strong> — ${esc(activeMoodObj.desc)}` : 'Quick gentle check-in — how are you feeling today?'}
          </div>
        </div>
        <div class="yd-row-gap">
          <button type="button" class="yd-link-btn yd-muted" data-action="nav" data-tab="notes" data-sub="growth">Full tracker →</button>
          <button type="button" class="yd-collapse-btn" data-action="toggle-today-card" data-card="growth" title="Collapse card" aria-label="Collapse Mood & Better Me">▴</button>
        </div>
      </div>

      <div class="yd-mood-pills">
        ${MOOD_OPTIONS.map((m) => `
          <button type="button"
                  class="yd-mood-pill ${activeMoodId === m.id ? 'is-active' : ''}"
                  style="--mood-c:${m.color};"
                  data-action="log-mood"
                  data-mood="${esc(m.id)}">
            <span class="yd-mood-dot" style="background:${m.color};"></span>
            <span>${esc(m.label)}</span>
          </button>
        `).join('')}
      </div>

      ${drainedMood && !lowBat ? `
        <div class="yd-gentle-nudge">
          <span class="yd-caption">Low energy today? Switch to <strong>Low-Battery Mode</strong> to focus on just 2 essentials.</span>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="toggle-low-battery">Enable Low-Battery</button>
        </div>
      ` : ''}

      <form class="yd-mood-note-form" data-form="save-mood-note">
        <input class="yd-input yd-input-sm" type="text" name="note" value="${esc(todayMoodEntry?.note || '')}" placeholder="Optional 1-line check-in note (e.g. slept late, feeling proud after quiz)..."/>
        <button type="submit" class="yd-btn yd-btn-ghost yd-btn-xs">Save note</button>
      </form>

      <div class="yd-mood-strip" aria-label="Last 7 days mood rhythm">
        <span class="yd-label yd-muted">7-DAY RHYTHM</span>
        <div class="yd-mood-dots-row">
          ${last7.map((d) => {
            const entry = moods.find((m) => m.date === d);
            const meta = entry ? MOOD_OPTIONS.find((x) => x.id === entry.mood) : null;
            return `<span class="yd-day-mood-pip" title="${esc(d)}: ${esc(meta ? meta.label : 'No log')}" style="background:${meta ? meta.color : 'var(--surface-2)'};border-color:${meta ? meta.color : 'var(--border)'};"></span>`;
          }).join('')}
        </div>
      </div>

      <div class="yd-better-block">
        <div class="yd-card-head" style="margin-bottom:8px;">
          <div class="yd-grow">
            <div class="yd-label yd-muted">
              TRYING TO BE BETTER · ${doneHabitsToday}/${habits.length} DONE${graceHabitsToday ? ` · ${graceHabitsToday} GRACE` : ''}
            </div>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-add-habit">
            ${pixelIcon('plus', 12)} Add Goal
          </button>
        </div>

        <div class="yd-habit-list">
          ${habits.length === 0 ? `
            <div class="yd-caption yd-muted">Add small daily intentions you want to work on — 100% customizable to your life.</div>
          ` : habits.map((h) => {
            const done = (h.doneDates || []).includes(today);
            const isGrace = !done && (h.graceDates || []).includes(today);
            const { streak, graceUsed } = calcCompassionateStreak(h);
            return `
              <div class="yd-habit-row ${done ? 'is-done' : ''} ${isGrace ? 'is-grace' : ''}">
                <button type="button" class="yd-habit-check" data-action="toggle-habit" data-id="${esc(h.id)}" aria-label="Toggle ${esc(h.title)}">
                  <span class="yd-checkbox ${done ? 'is-checked' : ''} ${isGrace ? 'is-grace' : ''}">${done ? pixelIcon('check', 12) : (isGrace ? '✦' : '')}</span>
                  <div class="yd-grow" style="text-align:left;">
                    <div class="yd-habit-title ${done ? 'yd-strike yd-muted' : ''}">
                      ${h.weeklyFocus ? '<span class="yd-accent-text" title="Weekly focus goal">★</span> ' : ''}${esc(h.title)}
                    </div>
                    ${h.why ? `<div class="yd-caption yd-muted">${esc(h.why)}</div>` : ''}
                  </div>
                </button>
                <div class="yd-habit-right">
                  ${streak > 0 ? `<span class="yd-tag-mini" title="Compassionate streak (${graceUsed} grace days)">${streak}d</span>` : ''}
                  <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs ${isGrace ? 'is-grace-btn' : ''}" data-action="toggle-habit-grace" data-id="${esc(h.id)}" title="Mark today as a compassionate Rest / Grace day (keeps your streak intact)">
                    ${isGrace ? 'Grace ✓' : 'Grace'}
                  </button>
                  <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-habit" data-id="${esc(h.id)}">Edit</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>
  `;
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
  const lowBat = Boolean(state.settings?.lowBatteryMode);
  const isSunday = new Date().getDay() === 0;

  const allDueSoon = ranked.filter((d) => d.overdue || d.daysLeft <= 7);
  const dueSoon = lowBat ? allDueSoon.slice(0, 2) : allDueSoon.slice(0, 6);
  const hiddenByLowBat = lowBat ? Math.max(0, allDueSoon.length - dueSoon.length) : 0;

  const doneTodayList = (state.doneHistory || []).slice(0, 4);
  const totalSegmentCount = Math.min(8, dueSoon.length + doneTodayList.length);
  const filledSegments = Math.min(totalSegmentCount, doneTodayList.length);
  const urgentCount = ranked.filter((d) => d.overdue || d.daysLeft <= 1).length;

  const syncLine = state.sync?.lastSynced
    ? `Synced ${state.sync.lastSynced}`
    : (reminders.count > 0 ? `Next alert: ${reminders.nextSummary}` : 'Offline-first · Rust WASM');

  let heroHtml = '';
  if (hero.status === 'none') {
    heroHtml = `
      <div class="yd-card yd-notch yd-hero-card">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-muted">DESK STATUS</div>
            <div class="yd-hero-title">All clear on today's schedule</div>
            <div class="yd-caption yd-muted">Add classes in Schedule to see your live countdown and radial clock.</div>
          </div>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="nav" data-tab="schedule">
            ${pixelIcon('schedule', 14)} Schedule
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
              ${esc(hero.timeRange || '')}${hero.room ? ` · ${esc(hero.room)}` : ''}${hero.prof ? ` · ${esc(hero.prof)}` : ''}
            </div>
          </div>
          <div class="yd-hero-right">
            <div class="yd-hero-num">
              ${renderPixelNum(isLive ? hero.countdownLabel : (hero.heroNum || '--'), { height: 32 })}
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
              ? `<button type="button" class="yd-done-box" data-action="nav" data-tab="tasks" data-sub="apps" aria-label="Open application">
                   <span class="yd-checkbox"></span>
                   <span class="yd-label">App</span>
                 </button>`
              : `<button type="button" class="yd-done-box" data-action="stamp-done" data-id="${esc(item.id)}" aria-label="Mark ${esc(item.title)} done">
                   <span class="yd-checkbox ${isStamping ? 'is-checked' : ''}">${isStamping ? pixelIcon('check', 12) : ''}</span>
                   <span class="yd-label">Done</span>
                 </button>`
            }
            <div class="yd-due-body">
              <div class="yd-due-title">${esc(item.title)}</div>
              <div class="yd-due-meta">
                <span class="yd-pill yd-pill-${esc(item.tone || 'muted')}">${esc(item.dueWord)}</span>
                ${item.context ? `<span class="yd-tag-mini">${esc(item.context)}</span>` : ''}
                ${item.bucket === 'org' ? '<span class="yd-tag-mini">Org/Work</span>' : ''}
              </div>
            </div>
            <span class="yd-stamp-inline ${isStamping ? 'is-visible' : ''}">DONE</span>
          </div>
        `;
      }).join('');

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
          <button type="button" class="yd-class-row is-${esc(row.state)}" data-action="open-class-sheet" data-id="${esc(row.id)}">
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

  const collapsedSet = new Set(Array.isArray(state.settings?.todayCollapsed) ? state.settings.todayCollapsed : []);
  const showWelcomeStrip = Boolean(state.settings?.isDemoData && !state.settings?.dismissedWelcome);
  const classesCollapsed = collapsedSet.has('classes');
  const classCountToday = timeline.filter((r) => r.kind !== 'gap').length;

  return `
    <div class="yd-page ${lowBat ? 'is-low-battery' : ''}">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">${esc(formatHeaderDate())}</h1>
          <div class="yd-caption yd-muted">${esc(syncLine)}</div>
        </div>
        <div class="yd-head-actions">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm ${lowBat ? 'is-lowbat-active' : ''}" data-action="toggle-low-battery" title="Focus on just 1–2 essentials when tired or stressed">
            ${lowBat ? 'Low-Battery ON' : 'Low-Battery'}
          </button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm ${isSunday ? 'is-sunday-hi' : ''}" data-action="open-sunday-reset">
            Sunday Reset
          </button>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-quick-add">
            ${pixelIcon('plus', 14)} Quick Due
          </button>
        </div>
      </header>

      ${showWelcomeStrip ? `
        <div class="yd-welcome-strip yd-notch">
          <div class="yd-grow" style="min-width:min(210px,100%);">
            <div class="yd-label yd-accent-text">WELCOME · SAMPLE SEMESTER LOADED</div>
            <div class="yd-caption yd-muted">Explore the demo schedule, or start fresh with your own classes, grades &amp; profile in 1 tap.</div>
          </div>
          <div class="yd-row-gap yd-wrap">
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="start-fresh-desk">Clear Sample Data</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="nav" data-tab="desk" data-sub="account">Personalize in You</button>
            <button type="button" class="yd-icon-btn yd-icon-btn-sm" data-action="dismiss-welcome" title="Keep exploring sample data" aria-label="Dismiss welcome banner">×</button>
          </div>
        </div>
      ` : ''}

      ${lowBat ? `
        <div class="yd-lowbat-banner">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">LOW-BATTERY DAY MODE · GENTLE PACE</div>
            <div class="yd-caption yd-muted">Breathe easy — showing only today's top ${dueSoon.length} essentials. Even one 15-minute step is enough today.</div>
          </div>
          <div class="yd-row-gap yd-wrap">
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="start-timer" data-mins="15" data-label="Easy 15m Step">15m Easy Step</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="toggle-low-battery">Show Full Desk</button>
          </div>
        </div>
      ` : ''}

      ${renderDeskBanner('today', {
        badgeText: lowBat ? 'LOW-BATTERY · GENTLE PACE' : `${deadlines.activeCount || 0} DUE · GPA ${grades.current?.gwaText || '--'}`,
        metricPct: deadlines.completionPct || 50,
        itemCount: deadlines.activeCount || 0,
        accentCount: urgentCount,
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      ${heroHtml}

      <!-- Sectograph Radial Day Clock with Commute & Prep Buffers -->
      ${renderSectographCard(state, snap, ui)}

      <section class="yd-card yd-notch yd-due-card">
        <div class="yd-card-head">
          <div class="yd-label yd-muted">${lowBat ? 'TODAY\'S ESSENTIALS (TOP 2)' : 'DUE SOON'}</div>
          <div class="yd-row-gap">
            <button type="button" class="yd-link-btn yd-accent-text" data-action="open-quick-add">
              ${pixelIcon('plus', 13)} Add
            </button>
            <button type="button" class="yd-link-btn yd-muted" data-action="nav" data-tab="tasks">All tasks →</button>
          </div>
        </div>
        ${segmentsHtml}
        <div class="yd-due-list">${dueRowsHtml}</div>
        ${hiddenByLowBat > 0 ? `
          <div class="yd-done-week-foot">
            <span class="yd-caption yd-muted">${hiddenByLowBat} other task${hiddenByLowBat === 1 ? '' : 's'} tucked away for Low-Battery Day</span>
            <button type="button" class="yd-link-btn yd-accent-text" data-action="toggle-low-battery">Show all</button>
          </div>
        ` : ''}
        ${ui.undoTask ? `
          <div class="yd-undo-strip">
            <span>Marked <strong>${esc(ui.undoTask.title)}</strong> done</span>
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="undo-done">Undo</button>
          </div>
        ` : (doneTodayList.length > 0 && !hiddenByLowBat ? `
          <div class="yd-done-week-foot">
            <span class="yd-label yd-muted">DONE RECENTLY · ${doneTodayList.length}</span>
            <span class="yd-caption yd-muted yd-ellipsis">${esc(doneTodayList[0].title)}</span>
          </div>
        ` : '')}
      </section>

      <!-- Exam / Milestone Countdown & Quiet Pace Bar -->
      ${lowBat ? '' : renderExamPaceStrip(ranked, collapsedSet.has('milestones'))}

      <!-- Mood Tracker & Editable "Trying To Be Better" with Compassionate Grace Days -->
      ${renderTodayGrowthCard(state, collapsedSet.has('growth'))}

      <!-- Weekly "Small Wins" Snapshot -->
      ${renderSmallWinsCard(state, finance, cur, collapsedSet.has('wins'))}

      ${classesCollapsed ? `
        <section class="yd-card yd-notch yd-ribbon-card">
          <div class="yd-card-head">
            <div class="yd-row-gap yd-grow" style="min-width:0;">
              <span class="yd-label yd-muted">TODAY'S CLASSES</span>
              <span class="yd-caption yd-muted">${classCountToday} class${classCountToday === 1 ? '' : 'es'} scheduled</span>
            </div>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="toggle-today-card" data-card="classes">Expand ▾</button>
          </div>
        </section>
      ` : `
        <section class="yd-section">
          <div class="yd-section-head">
            <span class="yd-label yd-muted">TODAY'S CLASSES</span>
            <div class="yd-row-gap">
              <button type="button" class="yd-link-btn yd-muted" data-action="nav" data-tab="schedule">Week view →</button>
              <button type="button" class="yd-collapse-btn" data-action="toggle-today-card" data-card="classes" title="Collapse section" aria-label="Collapse Today's Classes">▴</button>
            </div>
          </div>
          <div class="yd-timeline">${timelineHtml}</div>
        </section>
      `}

      <section class="yd-glance-grid">
        <button type="button" class="yd-card yd-glance-tile" data-action="nav" data-tab="grades">
          <div class="yd-label yd-muted">THIS TERM GPA</div>
          <div class="yd-glance-val yd-accent-text">${renderPixelNum(grades.current?.gwaText || '--', { height: 28 })}</div>
          <div class="yd-caption yd-muted">${esc(grades.current?.standing || 'Add grades')}</div>
        </button>
        <button type="button" class="yd-card yd-glance-tile" data-action="nav" data-tab="finance">
          <div class="yd-label yd-muted">MONTHLY NET</div>
          <div class="yd-glance-val ${(finance.netCashflow || 0) >= 0 ? 'yd-good' : 'yd-bad'} yd-money">${esc(fmtMoney(finance.netCashflow || 0, cur))}</div>
          <div class="yd-caption yd-muted">${Math.round(finance.savingsRate || 0)}% savings · Net worth ${esc(fmtMoney(finance.netWorth || 0, cur))}</div>
        </button>
      </section>
    </div>
  `;
}
