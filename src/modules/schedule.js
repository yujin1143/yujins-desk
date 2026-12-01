/* ==========================================================================
   YUJIN's Desk v5.1 — Schedule (Pixel Week + Day View + PUPSIS Sync)
   Live Wall Planner desk scene reflects your actual class count!
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function parseMins(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

function fmt12(mins) {
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suf = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}${suf}` : `${h12}:${String(m).padStart(2, '0')}${suf}`;
}

function fmtGap(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m free`;
  if (h > 0) return `${h}h free`;
  return `${m}m free`;
}

export function renderScheduleView(state, snap, ui) {
  const sched = snap?.schedule || {};
  const heatmap = Array.isArray(sched.heatmap) ? sched.heatmap : [];
  const todayName = sched.todayName || 'Mon';
  const nowMins = Number(sched.nowMins || 0);
  const mode = ui.schedMode || 'day';
  const selectedDay = ui.schedDay || todayName;
  const hideVacant = Boolean(state.settings?.hideVacant);
  const classes = (state.academics?.schedule || []).filter((c) => !hideVacant || (!c.cancelledToday && c.mode !== 'Vacant'));
  const selectedCount = classes.filter((c) => c.day === selectedDay).length;

  const heatmapHtml = `
    <div class="yd-heatmap-wrap" title="Due over the next 4 weeks">
      <div class="yd-label yd-muted" style="text-align:right;margin-bottom:4px;">4-WEEK DUE MAP</div>
      <div class="yd-heatmap-grid">
        ${heatmap.map((cell) => {
          const cls = [
            'yd-hm-cell',
            cell.isToday ? 'is-today' : '',
            cell.isThisWeek ? 'is-week' : '',
            cell.overdue ? 'is-overdue' : (cell.count > 0 ? 'is-due' : ''),
          ].filter(Boolean).join(' ');
          return `<span class="${cls}" title="${esc(cell.iso)}: ${cell.count} due"></span>`;
        }).join('')}
      </div>
    </div>
  `;

  const weekDuePins = {};
  heatmap.slice(0, 7).forEach((cell, i) => {
    if (cell.count > 0) weekDuePins[DAYS[i]] = cell.overdue ? 'bad' : 'accent';
  });

  let bodyHtml = '';
  if (mode === 'day') {
    const dayClasses = classes
      .filter((c) => c.day === selectedDay)
      .map((c) => ({ ...c, st: parseMins(c.start) ?? 480, en: parseMins(c.end) ?? 570 }))
      .sort((a, b) => a.st - b.st);

    const rows = [];
    let prevEnd = null;
    for (const c of dayClasses) {
      if (prevEnd !== null && c.st - prevEnd >= 30) {
        const inNow = selectedDay === todayName && nowMins >= prevEnd && nowMins < c.st;
        rows.push(`
          <div class="yd-gap-band ${inNow ? 'is-now' : ''}">
            <span class="yd-label">${inNow ? `Now · free for ${fmtGap(c.st - nowMins).replace(' free', '')}` : fmtGap(c.st - prevEnd)}</span>
          </div>
        `);
      }
      const isVacant = c.cancelledToday || c.mode === 'Vacant';
      const isNow = !isVacant && selectedDay === todayName && nowMins >= c.st && nowMins < c.en;
      const isDone = !isVacant && selectedDay === todayName && nowMins >= c.en;
      const stateCls = isVacant ? 'vacant' : (isNow ? 'now' : (isDone ? 'done' : 'upcoming'));
      rows.push(`
        <button type="button" class="yd-class-row is-${stateCls}" data-action="open-class-sheet" data-id="${esc(c.id)}">
          <div class="yd-class-times">
            <div class="yd-time-start">${esc(c.start ? fmt12(c.st) : 'TBA')}</div>
            <div class="yd-time-end">${esc(c.end ? fmt12(c.en) : '')}</div>
          </div>
          <div class="yd-class-bar" style="background:${esc(c.color || 'var(--accent)')}"></div>
          <div class="yd-class-info">
            <div class="yd-class-head">
              <span class="yd-class-code">${esc(c.code)}</span>
              ${isVacant ? '<span class="yd-stamp-mini is-vacant">VACANT</span>' : (c.mode && c.mode !== 'F2F' ? `<span class="yd-stamp-mini is-${esc(c.mode.toLowerCase())}">${esc(c.mode.toUpperCase())}</span>` : '')}
              ${isNow ? `<span class="yd-pill yd-pill-accent">${fmtGap(c.en - nowMins).replace(' free', ' left')}</span>` : ''}
            </div>
            <div class="yd-class-title">${esc(c.title)}</div>
            <div class="yd-class-sub">${esc(c.room || c.mode)}${c.prof ? ` · ${esc(c.prof)}` : ''}${c.note ? ` · ${esc(c.note)}` : ''}</div>
          </div>
        </button>
      `);
      if (!isVacant) prevEnd = Math.max(prevEnd ?? c.en, c.en);
    }

    bodyHtml = `
      <div class="yd-day-strip" role="tablist">
        ${DAYS.map((d) => {
          const active = d === selectedDay;
          const cnt = classes.filter((c) => c.day === d).length;
          const pin = weekDuePins[d];
          return `
            <button type="button" class="yd-day-pill ${active ? 'is-active' : ''} ${d === todayName ? 'is-today' : ''}" data-action="sched-day" data-day="${d}">
              <span class="yd-label">${d.toUpperCase()}</span>
              <span class="yd-day-count">${cnt || '·'}</span>
              ${pin ? `<span class="yd-due-pin is-${pin}"></span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
      <div class="yd-timeline yd-slide-panel">
        ${rows.length ? rows.join('') : `
          <div class="yd-card yd-empty-card">
            <div class="yd-hero-title">No classes on ${esc(selectedDay)}</div>
            <div class="yd-caption yd-muted">Rest up, focus on deep work, or add a class above.</div>
          </div>
        `}
      </div>
    `;
  } else {
    const START_H = 7;
    const END_H = 20;
    const TOTAL_MINS = (END_H - START_H) * 60;
    const PX_PER_MIN = 0.72;
    const GRID_H = Math.round(TOTAL_MINS * PX_PER_MIN);
    const activeDays = DAYS.filter((d) => d === todayName || classes.some((c) => c.day === d));
    const displayDays = activeDays.length ? activeDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const nowTop = nowMins >= START_H * 60 && nowMins <= END_H * 60
      ? Math.round((nowMins - START_H * 60) * PX_PER_MIN)
      : null;

    bodyHtml = `
      <div class="yd-week-wrap yd-card yd-notch yd-slide-panel">
        <div class="yd-week-headers" style="grid-template-columns: 44px repeat(${displayDays.length}, minmax(0, 1fr));">
          <div></div>
          ${displayDays.map((d) => `
            <button type="button" class="yd-wk-head ${d === todayName ? 'is-today' : ''}" data-action="sched-day-jump" data-day="${d}">
              <span class="yd-label">${d.toUpperCase()}</span>
              ${weekDuePins[d] ? `<span class="yd-due-pin is-${weekDuePins[d]}"></span>` : ''}
            </button>
          `).join('')}
        </div>
        <div class="yd-week-body" style="grid-template-columns: 44px repeat(${displayDays.length}, minmax(0, 1fr)); height:${GRID_H}px;">
          <div class="yd-hour-rail">
            ${Array.from({ length: END_H - START_H }, (_, i) => {
              const h = START_H + i;
              const top = Math.round(i * 60 * PX_PER_MIN);
              const lbl = h === 12 ? '12P' : (h > 12 ? `${h - 12}P` : `${h}A`);
              return `<span class="yd-hour-tick" style="top:${top}px">${lbl}</span>`;
            }).join('')}
          </div>
          ${displayDays.map((d) => {
            const colClasses = classes.filter((c) => c.day === d);
            return `
              <div class="yd-wk-col ${d === todayName ? 'is-today' : ''}">
                ${Array.from({ length: END_H - START_H }, (_, i) => `<div class="yd-wk-line" style="top:${Math.round(i * 60 * PX_PER_MIN)}px"></div>`).join('')}
                ${d === todayName && nowTop !== null ? `<div class="yd-now-line" style="top:${nowTop}px"></div>` : ''}
                ${colClasses.map((c) => {
                  const st = parseMins(c.start);
                  const en = parseMins(c.end);
                  if (st === null) return '';
                  const top = Math.max(0, Math.round((st - START_H * 60) * PX_PER_MIN));
                  const h = Math.max(32, Math.round(((en ?? st + 90) - st) * PX_PER_MIN) - 2);
                  const isVacant = c.cancelledToday || c.mode === 'Vacant';
                  const isDone = !isVacant && d === todayName && nowMins >= (en ?? st + 90);
                  const isLive = !isVacant && d === todayName && nowMins >= st && nowMins < (en ?? st + 90);
                  return `
                    <button type="button" class="yd-wk-block ${isVacant ? 'is-vacant' : ''} ${isDone ? 'is-done' : ''} ${isLive ? 'is-live' : ''}"
                            style="top:${top}px; height:${h}px; --blk-color:${esc(c.color || 'var(--accent)')};"
                            data-action="open-class-sheet" data-id="${esc(c.id)}">
                      ${isVacant ? '<span class="yd-blk-stamp">VACANT</span>' : (c.mode !== 'F2F' ? `<span class="yd-blk-stamp">${esc(c.mode.toUpperCase())}</span>` : '')}
                      <span class="yd-blk-code">${esc(c.code)}</span>
                      ${h >= 46 ? `<span class="yd-blk-title">${esc(c.title)}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  const tbaClasses = classes.filter((c) => c.day === 'TBA' || !c.start);

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">Schedule</h1>
          <div class="yd-caption yd-muted">${sched.totalWeeklyClasses || 0} weekly classes · Tap any block to edit</div>
        </div>
        ${heatmapHtml}
      </header>

      ${renderDeskBanner('schedule', {
        badgeText: `${selectedDay.toUpperCase()} · ${selectedCount} CLASS${selectedCount === 1 ? '' : 'ES'}`,
        metricPct: 72,
        itemCount: sched.totalWeeklyClasses || 0,
        accentCount: selectedCount,
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      <div class="yd-seg-switch">
        <button type="button" class="yd-seg-btn ${mode === 'day' ? 'is-active' : ''}" data-action="sched-mode" data-mode="day">Day</button>
        <button type="button" class="yd-seg-btn ${mode === 'week' ? 'is-active' : ''}" data-action="sched-mode" data-mode="week">Week</button>
      </div>

      <div class="yd-toolbar-row">
        <label class="yd-check-label">
          <input type="checkbox" class="yd-pix-check" data-action="toggle-hide-vacant" ${hideVacant ? 'checked' : ''}/>
          <span>Hide vacant</span>
        </label>
        <div class="yd-row-gap yd-wrap">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="open-add-class">${pixelIcon('plus', 14)} Add Class</button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="open-pupsis-hub" data-mode="sched">${pixelIcon('sync', 14)} PUPSIS Sync</button>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="export-ics">Export .ics</button>
        </div>
      </div>

      ${bodyHtml}

      ${tbaClasses.length ? `
        <section class="yd-section">
          <div class="yd-label yd-muted" style="margin-bottom:8px;">FLEXIBLE / TBA SCHEDULE</div>
          <div class="yd-timeline">
            ${tbaClasses.map((c) => `
              <button type="button" class="yd-class-row" data-action="open-class-sheet" data-id="${esc(c.id)}">
                <div class="yd-class-times"><div class="yd-time-start">TBA</div></div>
                <div class="yd-class-bar" style="background:${esc(c.color || 'var(--accent)')}"></div>
                <div class="yd-class-info">
                  <div class="yd-class-code">${esc(c.code)}</div>
                  <div class="yd-class-title">${esc(c.title)}</div>
                  <div class="yd-class-sub">${esc(c.room || 'Announced by prof')}${c.note ? ` · ${esc(c.note)}` : ''}</div>
                </div>
              </button>
            `).join('')}
          </div>
        </section>
      ` : ''}
    </div>
  `;
}
