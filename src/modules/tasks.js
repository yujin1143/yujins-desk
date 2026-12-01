/* ==========================================================================
   YUJIN's Desk v5 — Tasks (Corkboard & Priority Workbench)
   Subtabs:
     1. Priority Queue (Rust auto-priority markers + Stamp-Alone Done)
     2. Academic vs Work/Org Split (separate buckets + batch filter)
     3. Applications Tracker (Internships, Scholarships, OJTs + Doc checklists)
     4. Academic Tips Bank (All 16 student study tips + Focus Sprint timer)
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

function renderTaskRow(t, ui, { showBucket = true } = {}) {
  const isStamping = ui.stampingTaskId === t.id;
  return `
    <div class="yd-due-row ${isStamping ? 'is-stamping' : ''}" data-due-id="${esc(t.id)}">
      <button class="yd-done-box" data-action="stamp-done" data-id="${esc(t.id)}" aria-label="Mark ${esc(t.title)} done">
        <span class="yd-checkbox ${isStamping ? 'is-checked' : ''}">${isStamping ? pixelIcon('check', 12) : ''}</span>
        <span class="yd-label">Done</span>
      </button>
      <div class="yd-due-body">
        <div class="yd-due-title">${esc(t.title)}</div>
        <div class="yd-due-meta">
          <span class="yd-pill yd-pill-${esc(t.tone || 'muted')}">${esc(t.marker || 'TASK')}</span>
          <span class="yd-tone-${esc(t.tone || 'muted')}">${esc(t.dueWord || '')}</span>
          ${t.context ? ` · <span>${esc(t.context)}</span>` : ''}
          ${showBucket ? ` · <span class="yd-tag-mini">${t.bucket === 'org' ? 'Org/Work' : 'Academic'}</span>` : ''}
          ${t.effortMins ? ` · <span>${t.effortMins}m</span>` : ''}
        </div>
      </div>
      <div class="yd-row-gap">
        <button class="yd-icon-btn" data-action="delete-task" data-id="${esc(t.id)}" title="Delete task" aria-label="Delete task">×</button>
      </div>
      <span class="yd-stamp-inline ${isStamping ? 'is-visible' : ''}">DONE</span>
    </div>
  `;
}

export function renderTasksView(state, snap, ui) {
  const sub = ui.tasksSub || 'priority';
  const deadlines = snap?.deadlines || {};
  const ranked = (deadlines.ranked || []).filter((r) => r.source === 'task');
  const apps = state.academics?.applications || [];
  const tips = state.academics?.tips || [];
  const overallGwa = snap?.grades?.overall?.gwa;
  const batchFilter = ui.batchFilter || 'all';

  let contentHtml = '';

  if (sub === 'priority') {
    contentHtml = `
      <div class="yd-card yd-notch">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-muted">AUTOMATED PRIORITY QUEUE</div>
            <div class="yd-caption yd-muted">Scored in Rust: overdue, fixed deadlines, 14-day exam prep, and quick wins</div>
          </div>
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-quick-add">${pixelIcon('plus', 13)} Add Task</button>
        </div>
        ${ranked.length === 0 ? `
          <div class="yd-empty-inline"><span class="yd-good-dot">${pixelIcon('check', 15)}</span><span>Everything cleared!</span></div>
        ` : `<div class="yd-due-list">${ranked.map((t) => renderTaskRow(t, ui)).join('')}</div>`}
        ${ui.undoTask ? `
          <div class="yd-undo-strip">
            <span>Marked <strong>${esc(ui.undoTask.title)}</strong> done</span>
            <button class="yd-btn yd-btn-accent yd-btn-xs" data-action="undo-done">Undo</button>
          </div>
        ` : ''}
      </div>
    `;
  } else if (sub === 'split') {
    const tags = [...new Set(ranked.map((t) => t.batchTag).filter(Boolean))];
    const filtered = batchFilter === 'all' ? ranked : ranked.filter((t) => t.batchTag === batchFilter);
    const acadList = filtered.filter((t) => t.bucket !== 'org');
    const orgList = filtered.filter((t) => t.bucket === 'org');

    contentHtml = `
      <div class="yd-chip-strip">
        <button class="yd-chip ${batchFilter === 'all' ? 'is-active' : ''}" data-action="batch-filter" data-tag="all">All batches</button>
        ${tags.map((tg) => `
          <button class="yd-chip ${batchFilter === tg ? 'is-active' : ''}" data-action="batch-filter" data-tag="${esc(tg)}">#${esc(tg)}</button>
        `).join('')}
      </div>
      <div class="yd-split-grid">
        <section class="yd-card yd-notch">
          <div class="yd-card-head">
            <span class="yd-label yd-accent-text">ACADEMIC (${acadList.length})</span>
            <button class="yd-link-btn yd-accent-text" data-action="open-quick-add" data-bucket="academic">+ Add</button>
          </div>
          <div class="yd-due-list">
            ${acadList.length ? acadList.map((t) => renderTaskRow(t, ui, { showBucket: false })).join('') : '<div class="yd-caption yd-muted">No open academic tasks.</div>'}
          </div>
        </section>
        <section class="yd-card yd-notch">
          <div class="yd-card-head">
            <span class="yd-label yd-good">WORK & STUDENT ORG (${orgList.length})</span>
            <button class="yd-link-btn yd-good" data-action="open-quick-add" data-bucket="org">+ Add</button>
          </div>
          <div class="yd-due-list">
            ${orgList.length ? orgList.map((t) => renderTaskRow(t, ui, { showBucket: false })).join('') : '<div class="yd-caption yd-muted">No open org/work tasks.</div>'}
          </div>
        </section>
      </div>
    `;
  } else if (sub === 'apps') {
    contentHtml = `
      <div class="yd-toolbar-row">
        <div class="yd-caption yd-muted">Track internships, scholarships, OJTs & document readiness early.</div>
        <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-app">${pixelIcon('plus', 13)} New Application</button>
      </div>
      <div class="yd-apps-grid">
        ${apps.map((app) => {
          const docs = Array.isArray(app.docs) ? app.docs : [];
          const doneDocs = docs.filter((d) => d.done).length;
          const pct = docs.length ? Math.round((doneDocs / docs.length) * 100) : 100;
          const gwaOk = app.minGwa == null || overallGwa == null || overallGwa <= app.minGwa;
          return `
            <article class="yd-card yd-notch yd-app-card">
              <div class="yd-card-head">
                <div>
                  <span class="yd-pill yd-pill-accent">${esc(app.category || 'Application')}</span>
                  <div class="yd-hero-title" style="margin-top:6px;">${esc(app.title)}</div>
                  <div class="yd-caption yd-muted">${esc(app.org || '')} · Due ${esc(app.deadline || 'TBA')}</div>
                </div>
                <select class="yd-select yd-select-sm" data-action="app-status" data-id="${esc(app.id)}" aria-label="Application status">
                  ${['Saved', 'Preparing Docs', 'Applied', 'Interview', 'Accepted', 'Rejected'].map((st) => `
                    <option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>
                  `).join('')}
                </select>
              </div>
              ${app.minGwa ? `
                <div class="yd-caption" style="margin:6px 0;color:var(--${gwaOk ? 'good' : 'warn'});">
                  GWA Req ≤ ${Number(app.minGwa).toFixed(2)} (${gwaOk ? 'Eligible ✓' : 'Check cumulative GPA'})
                </div>
              ` : ''}
              <div class="yd-doc-progress">
                <span class="yd-label yd-muted">DOCS ${doneDocs}/${docs.length} (${pct}%)</span>
                <div class="yd-progress-track"><div class="yd-progress-fill" style="width:${pct}%"></div></div>
              </div>
              <div class="yd-doc-list">
                ${docs.map((doc, dIdx) => `
                  <label class="yd-check-label">
                    <input type="checkbox" class="yd-pix-check" data-action="toggle-app-doc" data-id="${esc(app.id)}" data-doc-idx="${dIdx}" ${doc.done ? 'checked' : ''}/>
                    <span class="${doc.done ? 'yd-strike yd-muted' : ''}">${esc(doc.name)}</span>
                  </label>
                `).join('')}
              </div>
              <div class="yd-card-foot">
                <button class="yd-link-btn yd-muted" data-action="add-app-doc" data-id="${esc(app.id)}">+ Add doc</button>
                <button class="yd-link-btn yd-bad-text" data-action="delete-app" data-id="${esc(app.id)}">Remove</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  } else {
    // 16 Academic Tips Bank + Built-in Focus Sprint Timer
    const timerSecs = ui.timerSecs || 0;
    const mins = Math.floor(timerSecs / 60);
    const secs = timerSecs % 60;
    contentHtml = `
      <div class="yd-card yd-notch yd-timer-card">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-accent-text">FOCUS SPRINT TIMER (PARKINSON'S LAW)</div>
            <div class="yd-caption yd-muted">Give yourself a hard time limit — start small and build momentum.</div>
          </div>
          <div class="yd-timer-readout yd-mono">${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}</div>
        </div>
        <div class="yd-row-gap" style="margin-top:10px;flex-wrap:wrap;">
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="start-timer" data-mins="15">15m Sprint</button>
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="start-timer" data-mins="25">25m Pomodoro</button>
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="start-timer" data-mins="45">45m Deep Block</button>
          ${ui.timerRunning ? `<button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="stop-timer">Stop</button>` : ''}
        </div>
      </div>

      <div class="yd-tips-grid">
        ${tips.map((tip) => `
          <div class="yd-card yd-tip-card">
            <div class="yd-card-head">
              <span class="yd-pill yd-pill-accent">#${tip.num}</span>
              ${tip.action ? (tip.action.timer
                ? `<button class="yd-link-btn yd-accent-text" data-action="start-timer" data-mins="${tip.action.timer}">${esc(tip.action.label)} →</button>`
                : `<button class="yd-link-btn yd-accent-text" data-action="nav" data-tab="${esc(tip.action.tab)}" ${tip.action.sub ? `data-sub="${esc(tip.action.sub)}"` : ''}>${esc(tip.action.label)} →</button>`) : ''}
            </div>
            <div class="yd-hero-title" style="font-size:15px;margin:6px 0 4px;">${esc(tip.title)}</div>
            <div class="yd-caption yd-muted">${esc(tip.note)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div>
          <h1 class="yd-title">Tasks & Workbench</h1>
          <div class="yd-caption yd-muted">${deadlines.acadOpen || 0} academic · ${deadlines.orgOpen || 0} org/work · ${apps.length} applications</div>
        </div>
        <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-quick-add">${pixelIcon('plus', 14)} Quick Add</button>
      </header>

      ${renderDeskBanner('tasks', {
        badgeText: `${deadlines.completionPct || 0}% COMPLETE`,
        metricPct: deadlines.completionPct || 50,
      })}

      <div class="yd-subtabs" role="tablist">
        <button class="yd-subtab ${sub === 'priority' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="priority">Priority Queue</button>
        <button class="yd-subtab ${sub === 'split' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="split">Acad vs Org/Work</button>
        <button class="yd-subtab ${sub === 'apps' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="apps">Applications (${apps.length})</button>
        <button class="yd-subtab ${sub === 'tips' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="tips">16 Study Tips</button>
      </div>

      ${contentHtml}
    </div>
  `;
}
