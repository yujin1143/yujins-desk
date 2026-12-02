/* ==========================================================================
   YUJIN's Desk v5.1 — Tasks (Corkboard Workbench + Academic & Life Tips)
   Clean non-redundant badges · Add custom Academic & Life Tips · 7-day momentum
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

function renderTaskRow(t, ui, { showBucket = true } = {}) {
  const isStamping = ui.stampingTaskId === t.id;
  // Avoid redundant label when marker & dueWord say the same thing (e.g. "TOMORROW" + "Tomorrow")
  const showDueWord = t.dueWord && t.dueWord.toUpperCase() !== String(t.marker || '').toUpperCase();
  return `
    <div class="yd-due-row ${isStamping ? 'is-stamping' : ''}" data-due-id="${esc(t.id)}">
      <button type="button" class="yd-done-box" data-action="stamp-done" data-id="${esc(t.id)}" aria-label="Mark ${esc(t.title)} done">
        <span class="yd-checkbox ${isStamping ? 'is-checked' : ''}">${isStamping ? pixelIcon('check', 12) : ''}</span>
        <span class="yd-label">Done</span>
      </button>
      <div class="yd-due-body">
        <div class="yd-due-title">${esc(t.title)}</div>
        <div class="yd-due-meta">
          <span class="yd-pill yd-pill-${esc(t.tone || 'muted')}">${esc(t.marker || 'TASK')}</span>
          ${showDueWord ? `<span class="yd-tone-${esc(t.tone || 'muted')}">${esc(t.dueWord)}</span>` : ''}
          ${t.context ? `<span class="yd-tag-mini">${esc(t.context)}</span>` : ''}
          ${showBucket ? `<span class="yd-tag-mini">${t.bucket === 'org' ? 'Org/Work' : 'Academic'}</span>` : ''}
          ${t.effortMins ? `<span class="yd-caption yd-muted">${t.effortMins}m</span>` : ''}
        </div>
      </div>
      <button type="button" class="yd-icon-btn" data-action="delete-task" data-id="${esc(t.id)}" title="Delete task" aria-label="Delete task">×</button>
      <span class="yd-stamp-inline ${isStamping ? 'is-visible' : ''}">DONE</span>
    </div>
  `;
}

export function renderTasksView(state, snap, ui) {
  const sub = ui.tasksSub || 'priority';
  const deadlines = snap?.deadlines || {};
  const ranked = (deadlines.ranked || []).filter((r) => r.source === 'task');
  const urgentCount = ranked.filter((r) => r.overdue || r.daysLeft <= 1).length;
  const apps = state.academics?.applications || [];
  const allTips = state.academics?.tips || [];
  const tipCat = ui.tipCategory || 'all';
  const overallGwa = snap?.grades?.overall?.gwa;
  const batchFilter = ui.batchFilter || 'all';

  const momentum = Array.isArray(deadlines.momentum7d) ? deadlines.momentum7d : [];
  const maxMom = Math.max(1, ...momentum.map((m) => Number(m.count || 0)));

  let contentHtml = '';

  if (sub === 'priority') {
    contentHtml = `
      <div class="yd-card yd-notch">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-muted">AUTOMATED PRIORITY QUEUE</div>
            <div class="yd-caption yd-muted">Ranked by overdue, fixed deadlines, 14-day exam prep & quick wins</div>
          </div>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-quick-add">${pixelIcon('plus', 13)} Add Task</button>
        </div>
        ${ranked.length === 0 ? `
          <div class="yd-empty-inline"><span class="yd-good-dot">${pixelIcon('check', 15)}</span><span>Everything cleared!</span></div>
        ` : `<div class="yd-due-list">${ranked.map((t) => renderTaskRow(t, ui)).join('')}</div>`}
        ${ui.undoTask ? `
          <div class="yd-undo-strip">
            <span>Marked <strong>${esc(ui.undoTask.title)}</strong> done</span>
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="undo-done">Undo</button>
          </div>
        ` : ''}
      </div>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head" style="margin-bottom:8px;">
          <span class="yd-label yd-muted">7-DAY COMPLETION MOMENTUM</span>
          <span class="yd-pill yd-pill-good">${deadlines.completionPct || 0}% done</span>
        </div>
        <div class="yd-mom-bars">
          ${momentum.map((m) => {
            const h = Math.max(8, Math.round((Number(m.count || 0) / maxMom) * 56));
            return `
              <div class="yd-mom-col">
                <span class="yd-caption yd-mono">${m.count || ''}</span>
                <div class="yd-mom-bar ${m.count > 0 ? 'is-lit' : ''}" style="height:${h}px"></div>
                <span class="yd-label yd-muted">${esc(m.day)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  } else if (sub === 'split') {
    const tags = [...new Set(ranked.map((t) => t.batchTag).filter(Boolean))];
    const filtered = batchFilter === 'all' ? ranked : ranked.filter((t) => t.batchTag === batchFilter);
    const acadList = filtered.filter((t) => t.bucket !== 'org');
    const orgList = filtered.filter((t) => t.bucket === 'org');

    contentHtml = `
      <div class="yd-chip-strip">
        <button type="button" class="yd-chip ${batchFilter === 'all' ? 'is-active' : ''}" data-action="batch-filter" data-tag="all">All batches</button>
        ${tags.map((tg) => `
          <button type="button" class="yd-chip ${batchFilter === tg ? 'is-active' : ''}" data-action="batch-filter" data-tag="${esc(tg)}">#${esc(tg)}</button>
        `).join('')}
      </div>
      <div class="yd-split-grid">
        <section class="yd-card yd-notch">
          <div class="yd-card-head">
            <span class="yd-label yd-accent-text">ACADEMIC (${acadList.length})</span>
            <button type="button" class="yd-link-btn yd-accent-text" data-action="open-quick-add" data-bucket="academic">+ Add</button>
          </div>
          <div class="yd-due-list">
            ${acadList.length ? acadList.map((t) => renderTaskRow(t, ui, { showBucket: false })).join('') : '<div class="yd-caption yd-muted">No open academic tasks.</div>'}
          </div>
        </section>
        <section class="yd-card yd-notch">
          <div class="yd-card-head">
            <span class="yd-label yd-good">WORK & STUDENT ORG (${orgList.length})</span>
            <button type="button" class="yd-link-btn yd-good" data-action="open-quick-add" data-bucket="org">+ Add</button>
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
        <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-app">${pixelIcon('plus', 13)} New Application</button>
      </div>
      <div class="yd-apps-grid">
        ${apps.length === 0 ? `
          <div class="yd-card yd-empty-card">
            <div class="yd-hero-title">No applications tracked yet</div>
            <div class="yd-caption yd-muted">Track scholarships, internships, OJTs, notes, and required docs here.</div>
          </div>
        ` : apps.map((app) => {
          const docs = Array.isArray(app.docs) ? app.docs : [];
          const doneDocs = docs.filter((d) => d.done).length;
          const pct = docs.length ? Math.round((doneDocs / docs.length) * 100) : 100;
          const gwaOk = app.minGwa == null || overallGwa == null || overallGwa <= app.minGwa;
          const safeLink = /^https?:\/\//i.test(String(app.link || '').trim()) ? String(app.link).trim() : '';
          return `
            <article class="yd-card yd-notch yd-app-card">
              <div class="yd-card-head">
                <div class="yd-grow">
                  <span class="yd-pill yd-pill-accent">${esc(app.category || 'Application')}</span>
                  <div class="yd-hero-title" style="margin-top:6px;">${esc(app.title)}</div>
                  <div class="yd-caption yd-muted">${esc(app.org || '')} · Due ${esc(app.deadline || 'TBA')}</div>
                </div>
                <div class="yd-row-gap yd-wrap">
                  <select class="yd-select yd-select-sm" data-action="app-status" data-id="${esc(app.id)}" aria-label="Application status">
                    ${['Saved', 'Preparing Docs', 'Applied', 'Interview', 'Accepted', 'Rejected'].map((st) => `
                      <option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>
                    `).join('')}
                  </select>
                  <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-app" data-id="${esc(app.id)}">Edit</button>
                </div>
              </div>
              ${app.minGwa ? `
                <div class="yd-caption" style="margin:6px 0;color:var(--${gwaOk ? 'good' : 'warn'});">
                  GWA Req ≤ ${Number(app.minGwa).toFixed(2)} (${gwaOk ? 'Eligible ✓' : 'Check cumulative GPA'})
                </div>
              ` : ''}
              ${app.notes || safeLink ? `
                <div class="yd-app-notes">
                  ${app.notes ? `<div class="yd-caption">${esc(app.notes)}</div>` : ''}
                  ${safeLink ? `<a class="yd-link-btn yd-accent-text" href="${esc(safeLink)}" target="_blank" rel="noopener" style="margin-top:4px;display:inline-flex;text-decoration:none;">Open Portal Link ↗</a>` : ''}
                </div>
              ` : ''}
              <div class="yd-doc-progress">
                <span class="yd-label yd-muted">DOCS ${doneDocs}/${docs.length} (${pct}%)</span>
                <div class="yd-progress-track"><div class="yd-progress-fill" style="width:${pct}%"></div></div>
              </div>
              <div class="yd-doc-list">
                ${docs.length === 0 ? `<div class="yd-caption yd-muted" style="padding:4px 0;">No documents listed yet. Tap "+ Add doc" below.</div>` : docs.map((doc, dIdx) => `
                  <div class="yd-doc-row">
                    <label class="yd-check-label yd-grow">
                      <input type="checkbox" class="yd-pix-check" data-action="toggle-app-doc" data-id="${esc(app.id)}" data-doc-idx="${dIdx}" ${doc.done ? 'checked' : ''}/>
                      <span class="${doc.done ? 'yd-strike yd-muted' : ''}">${esc(doc.name)}</span>
                    </label>
                    <button type="button" class="yd-icon-btn yd-icon-btn-sm" data-action="delete-app-doc" data-id="${esc(app.id)}" data-doc-idx="${dIdx}" aria-label="Remove document">×</button>
                  </div>
                `).join('')}
              </div>
              <div class="yd-card-foot">
                <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="add-app-doc" data-id="${esc(app.id)}">${pixelIcon('plus', 12)} Add doc</button>
                <div class="yd-row-gap">
                  <button type="button" class="yd-link-btn yd-muted" data-action="edit-app" data-id="${esc(app.id)}">Notes / Edit</button>
                  <button type="button" class="yd-link-btn yd-bad-text" data-action="delete-app" data-id="${esc(app.id)}">Remove</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  } else {
    // Academic Tips + Life Tips Bank + Focus Sprint Timer
    const timerSecs = ui.timerSecs || 0;
    const mins = Math.floor(timerSecs / 60);
    const secs = timerSecs % 60;
    const acadCount = allTips.filter((t) => (t.category || 'academic') === 'academic').length;
    const lifeCount = allTips.filter((t) => t.category === 'life').length;
    const shownTips = tipCat === 'all'
      ? allTips
      : allTips.filter((t) => (t.category || 'academic') === tipCat);

    contentHtml = `
      <div class="yd-card yd-notch yd-timer-card">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">FOCUS SPRINT TIMER (PARKINSON'S LAW)</div>
            <div class="yd-caption yd-muted">Give yourself a hard time limit — start small and build momentum.</div>
          </div>
          <div class="yd-timer-readout yd-mono">${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}</div>
        </div>
        <div class="yd-row-gap yd-wrap" style="margin-top:10px;">
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="start-timer" data-mins="15">15m Sprint</button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="start-timer" data-mins="25">25m Pomodoro</button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="start-timer" data-mins="45">45m Deep Block</button>
          ${ui.timerRunning ? `<button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="stop-timer">Stop</button>` : ''}
        </div>
      </div>

      <div class="yd-toolbar-row">
        <div class="yd-chip-strip" style="margin-bottom:0;">
          <button type="button" class="yd-chip ${tipCat === 'all' ? 'is-active' : ''}" data-action="tip-cat" data-cat="all">All (${allTips.length})</button>
          <button type="button" class="yd-chip ${tipCat === 'academic' ? 'is-active' : ''}" data-action="tip-cat" data-cat="academic">Academic (${acadCount})</button>
          <button type="button" class="yd-chip ${tipCat === 'life' ? 'is-active' : ''}" data-action="tip-cat" data-cat="life">Life Tips (${lifeCount})</button>
        </div>
        <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-tip">${pixelIcon('plus', 13)} Add Tip</button>
      </div>

      <div class="yd-tips-grid">
        ${shownTips.map((tip) => {
          const isLife = tip.category === 'life';
          return `
            <div class="yd-card yd-tip-card">
              <div class="yd-card-head">
                <div class="yd-row-gap">
                  <span class="yd-pill ${isLife ? 'yd-pill-good' : 'yd-pill-accent'}">${isLife ? 'LIFE' : 'ACAD'} #${tip.num}</span>
                </div>
                <div class="yd-row-gap">
                  ${tip.action ? (tip.action.timer
                    ? `<button type="button" class="yd-link-btn yd-accent-text" data-action="start-timer" data-mins="${tip.action.timer}">${esc(tip.action.label)} →</button>`
                    : `<button type="button" class="yd-link-btn yd-accent-text" data-action="nav" data-tab="${esc(tip.action.tab)}" ${tip.action.sub ? `data-sub="${esc(tip.action.sub)}"` : ''}>${esc(tip.action.label)} →</button>`) : ''}
                  ${tip.custom ? `<button type="button" class="yd-icon-btn" data-action="delete-tip" data-id="${esc(tip.id)}" aria-label="Delete tip">×</button>` : ''}
                </div>
              </div>
              <div class="yd-hero-title" style="font-size:15px;margin:8px 0 4px;">${esc(tip.title)}</div>
              <div class="yd-caption yd-muted">${esc(tip.note)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  const timerDispMins = ui.timerRunning ? Math.max(1, Math.ceil((ui.timerSecs || 0) / 60)) : 25;

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">Tasks & Tips</h1>
          <div class="yd-caption yd-muted">${deadlines.acadOpen || 0} academic · ${deadlines.orgOpen || 0} org/work · ${apps.length} applications</div>
        </div>
        <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-quick-add">${pixelIcon('plus', 14)} Quick Add</button>
      </header>

      ${renderDeskBanner('tasks', {
        badgeText: `${ranked.length} PINNED · ${deadlines.completionPct || 0}%`,
        metricPct: timerDispMins,
        itemCount: ranked.length,
        accentCount: urgentCount,
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      <div class="yd-subtabs" role="tablist">
        <button type="button" class="yd-subtab ${sub === 'priority' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="priority">Priority</button>
        <button type="button" class="yd-subtab ${sub === 'split' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="split">Acad vs Org</button>
        <button type="button" class="yd-subtab ${sub === 'apps' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="apps">Apps (${apps.length})</button>
        <button type="button" class="yd-subtab ${sub === 'tips' ? 'is-active' : ''}" data-action="tasks-sub" data-sub="tips">Tips (${allTips.length})</button>
      </div>

      ${contentHtml}
    </div>
  `;
}
