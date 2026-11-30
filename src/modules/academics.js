/* ==========================================================================
   Mingming — Academics Module (All 7 Requested Student Features)
   1. GWA / GPA Calculator (PUPSIS smart paste + bookmarklet + manual)
   2. Class Schedule (PUPSIS paste + manual + TBA/inconsistent prof handling)
   3. Priority List + 6. Automated Priority Markers
   4. Separated Academic Tasks vs Work/Student Org Tasks (+ Tip #13 Batching)
   5. Application List (Internships, Scholarships, OJTs, Trainings + Doc Checklist)
   6. Study Tools: Flashcards (Definitions/Formulas) & Practice Problems (Math)
   7. Academic Tips Bank (All 16 user tips + custom tips)
   ========================================================================== */

import { buildGoogleCalendarClassUrl } from '../core/calendar.js';
import { renderFileStudyUploader } from '../core/file-ai.js';
import { renderLatexToolbar, renderMathHTML } from '../core/latex.js';
import { buildPriorityQueue, groupTasksForBatching, scoreApplication, scoreTask } from '../core/priority.js';
import {
  PUP_GRADES,
  PUPSIS_BOOKMARKLET,
  computeCumulativeGWA,
  computeGWA,
} from '../core/pupsis.js';
import { renderAcademicsStatsTab, renderGpaStatsCard } from '../core/stats.js';
import { todayISO } from '../core/store.js';
import { esc, fmtTime12, todayDayShort } from '../core/utils.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function detectScheduleConflicts(schedule) {
  const conflicts = new Set();
  for (const day of DAYS) {
    const list = schedule.filter((c) => c.day === day && c.start && c.end && !c.cancelledToday);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[i].start < list[j].end && list[j].start < list[i].end) {
          conflicts.add(list[i].id);
          conflicts.add(list[j].id);
        }
      }
    }
  }
  return conflicts;
}

export function renderAcademics(state, ui) {
  const sub = ui.acadSub || 'priority';

  const subtabs = [
    { id: 'priority', label: 'Priority List' },
    { id: 'tasks',    label: 'Acad & Org Tasks' },
    { id: 'gwa',      label: 'GWA / PUPSIS' },
    { id: 'schedule', label: 'Class Schedule' },
    { id: 'apps',     label: 'Applications' },
    { id: 'study',    label: 'Flashcards & Practice' },
    { id: 'tips',     label: 'Academic Tips (16)' },
    { id: 'stats',    label: 'Stats & GPA' },
  ];

  let body = '';
  if (sub === 'priority') body = renderPriorityTab(state, ui);
  else if (sub === 'tasks') body = renderTasksTab(state, ui);
  else if (sub === 'gwa') body = renderGwaTab(state, ui);
  else if (sub === 'schedule') body = renderScheduleTab(state, ui);
  else if (sub === 'apps') body = renderAppsTab(state, ui);
  else if (sub === 'study') body = renderStudyTab(state, ui);
  else if (sub === 'tips') body = renderTipsTab(state);
  else if (sub === 'stats') body = renderAcademicsStatsTab(state);

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Academics</h1>
        <p class="mm-page-sub">PUPSIS grades, chaotic class schedules, separated tasks, applications, and active study tools.</p>
      </div>
    </div>

    <div class="mm-subtabs">
      ${subtabs.map((t) => `
        <button class="mm-subtab ${sub === t.id ? 'is-active' : ''}" data-subtab="acadSub" data-val="${t.id}">${t.label}</button>
      `).join('')}
    </div>

    ${body}
  `;
}

/* ---------- 3 & 6. Priority List + Automated Priority Markers ---------- */
function renderPriorityTab(state, ui) {
  const fixedOnly = !!ui.prioFixedOnly;
  const queue = buildPriorityQueue(state, { fixedOnly });

  return `
    <section class="mm-card">
      <div class="mm-card-head">
        <div>
          <h2 class="mm-card-title">Automated Priority List</h2>
          <p class="mm-muted" style="margin:2px 0 0;">Scored automatically by deadline urgency, Fixed status (Tip #14), 14-day exam radar (Tip #6), and missing application docs (Tip #15).</p>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="mm-btn is-sm ${fixedOnly ? 'is-primary' : ''}" data-action="toggle-fixed-only">
            ${fixedOnly ? 'Showing Fixed Only ✓' : 'Tip #14: Fixed Tasks First'}
          </button>
          <button class="mm-btn is-sm" data-nav="academics" data-sub="tasks">+ Add Task</button>
        </div>
      </div>

      ${queue.length === 0 ? `
        <p class="mm-muted">No open items matching this filter. Nice!</p>
      ` : `
        <div class="mm-list">
          ${queue.map((it) => `
            <div class="mm-item">
              ${it.itemType === 'task'
                ? `<button class="mm-check" data-action="toggle-task" data-id="${esc(it.id)}" title="Mark done"></button>`
                : `<span class="mm-tag" style="margin-top:2px;">APP</span>`
              }
              <div class="mm-item-body">
                <div class="mm-item-title">${esc(it.title)}</div>
                <div class="mm-item-meta">
                  <span class="mm-prio p-${it.level}">${esc(it.label)} · ${it.score}</span>
                  <span class="mm-tag" style="${it.source === 'Org / Work' ? 'background:var(--plum-tint);color:var(--plum);' : ''}">${esc(it.source)}</span>
                  ${it.context ? `<span class="mm-tag">${esc(it.context)}</span>` : ''}
                  ${it.reasons.map((r) => `<span class="mm-tag">${esc(r)}</span>`).join('')}
                </div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                ${it.itemType === 'task' ? `
                  <button class="mm-btn is-sm is-ghost" data-action="pin-task" data-id="${esc(it.id)}" title="Pin/bump priority">
                    ${state.academics.tasks.find((t) => t.id === it.id)?.pinned ? '★' : '☆'}
                  </button>
                  <button class="mm-btn is-sm" data-action="start-timer" data-mins="${it.effortMins}" data-label="${esc(it.title)}">⏱ ${it.effortMins}m</button>
                ` : `
                  <button class="mm-btn is-sm" data-nav="academics" data-sub="apps">Fix Docs →</button>
                `}
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </section>
  `;
}

/* ---------- 4. Separate Academic vs Work/Student Org Tasks (+ Batching) ---------- */
function renderTaskRow(t) {
  const s = scoreTask(t);
  return `
    <div class="mm-item ${t.done ? 'is-done' : ''}">
      <button class="mm-check ${t.done ? 'is-checked' : ''}" data-action="toggle-task" data-id="${esc(t.id)}">${t.done ? '✓' : ''}</button>
      <div class="mm-item-body">
        <div class="mm-item-title">${esc(t.title)}</div>
        <div class="mm-item-meta">
          ${!t.done ? `<span class="mm-prio p-${s.level}">${esc(s.label)}</span>` : ''}
          ${t.context ? `<span class="mm-tag">${esc(t.context)}</span>` : ''}
          <span class="mm-tag">${esc(t.kind)}</span>
          ${t.dueDate ? `<span class="mm-tag mm-mono">${esc(t.dueDate)}</span>` : ''}
          ${t.fixed ? `<span class="mm-tag" style="background:var(--honey-tint);color:var(--honey);">Fixed</span>` : ''}
          ${t.batchTag ? `<span class="mm-tag">#${esc(t.batchTag)}</span>` : ''}
          <span class="mm-tag mm-mono">${t.effortMins || 25}m</span>
        </div>
      </div>
      <div style="display:flex;gap:4px;">
        ${!t.done ? `<button class="mm-btn is-sm is-ghost" data-action="start-timer" data-mins="${t.effortMins || 25}" data-label="${esc(t.title)}" title="Time limit">⏱</button>` : ''}
        <button class="mm-btn is-sm is-ghost" data-action="delete-task" data-id="${esc(t.id)}" title="Delete">✕</button>
      </div>
    </div>
  `;
}

function renderTasksTab(state, ui) {
  const batchMode = !!ui.taskBatchMode;
  const acadTasks = state.academics.tasks.filter((t) => t.bucket === 'academic');
  const orgTasks = state.academics.tasks.filter((t) => t.bucket === 'org');

  const sortTasks = (arr) => [...arr].sort((a, b) => Number(a.done) - Number(b.done) || scoreTask(b).score - scoreTask(a).score);

  if (batchMode) {
    const groups = groupTasksForBatching(state.academics.tasks);
    return `
      <section class="mm-card">
        <div class="mm-card-head">
          <div>
            <h2 class="mm-card-title">Tip #13: Batching Mode (Easiest First)</h2>
            <p class="mm-muted" style="margin:2px 0 0;">Similar tasks grouped by #batch tag, sorted shortest-first so you get quick momentum.</p>
          </div>
          <button class="mm-btn is-sm is-primary" data-action="toggle-batch-mode">Back to Acad / Org Split</button>
        </div>
        ${groups.length === 0 ? `<p class="mm-muted">No open tasks to batch!</p>` : `
          <div class="mm-grid-2">
            ${groups.map((g) => `
              <div style="background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong>Batch #${esc(g.tag)}</strong>
                  <span class="mm-pill is-sage">${g.list.length} tasks · ~${g.totalMins}m</span>
                </div>
                <div class="mm-list">
                  ${g.list.map(renderTaskRow).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    `;
  }

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <span class="mm-muted">Academic requirements and Work / Student Org duties stay strictly separated so org busywork never buries an exam.</span>
      <button class="mm-btn is-sm" data-action="toggle-batch-mode">Tip #13: Group by Batch (Easiest First)</button>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Academic Tasks -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Academic Tasks</h2>
          <span class="mm-pill is-accent">${acadTasks.filter((t) => !t.done).length} open</span>
        </div>

        <form data-form="add-task" style="display:flex;flex-direction:column;gap:7px;margin-bottom:12px;padding-bottom:12px;border-bottom:1.5px dashed var(--line);">
          <input type="hidden" name="bucket" value="academic" />
          <input class="mm-input" name="title" placeholder="Add academic task (e.g. Calculus Problem Set 4)..." required />
          <div class="mm-form-row">
            <input class="mm-input" name="context" placeholder="Subject (MATH 014)" />
            <select class="mm-select" name="kind">
              <option>Assignment</option>
              <option>Exam</option>
              <option>Quiz</option>
              <option>Lab</option>
              <option>Project</option>
              <option>Reading</option>
            </select>
            <input class="mm-input" type="date" name="dueDate" value="${todayISO(3)}" />
          </div>
          <div class="mm-form-row">
            <input class="mm-input" name="batchTag" placeholder="Batch tag (math, reading)" />
            <input class="mm-input" type="number" min="5" max="240" name="effortMins" value="25" placeholder="Mins" />
            <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;font-weight:700;cursor:pointer;">
              <input type="checkbox" name="fixed" /> Fixed task
            </label>
            <button class="mm-btn is-sm is-primary" type="submit">Add Acad</button>
          </div>
        </form>

        <div class="mm-list">
          ${sortTasks(acadTasks).map(renderTaskRow).join('') || `<p class="mm-muted">No academic tasks yet.</p>`}
        </div>
      </section>

      <!-- Work / Student Organization Tasks -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Work &amp; Student Org Tasks</h2>
          <span class="mm-pill is-plum">${orgTasks.filter((t) => !t.done).length} open</span>
        </div>

        <form data-form="add-task" style="display:flex;flex-direction:column;gap:7px;margin-bottom:12px;padding-bottom:12px;border-bottom:1.5px dashed var(--line);">
          <input type="hidden" name="bucket" value="org" />
          <input class="mm-input" name="title" placeholder="Add org/work task (e.g. Edit pubmat, send sponsor email)..." required />
          <div class="mm-form-row">
            <input class="mm-input" name="context" placeholder="Org / Role / Client" />
            <select class="mm-select" name="kind">
              <option>Org Deliverable</option>
              <option>Comms</option>
              <option>Work</option>
              <option>Project</option>
            </select>
            <input class="mm-input" type="date" name="dueDate" value="${todayISO(2)}" />
          </div>
          <div class="mm-form-row">
            <input class="mm-input" name="batchTag" placeholder="Batch tag (org-comms, quick)" />
            <input class="mm-input" type="number" min="5" max="240" name="effortMins" value="20" placeholder="Mins" />
            <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;font-weight:700;cursor:pointer;">
              <input type="checkbox" name="fixed" /> Fixed task
            </label>
            <button class="mm-btn is-sm is-sage" type="submit">Add Org/Work</button>
          </div>
        </form>

        <div class="mm-list">
          ${sortTasks(orgTasks).map(renderTaskRow).join('') || `<p class="mm-muted">No work or org tasks yet.</p>`}
        </div>
      </section>
    </div>
  `;
}

/* ---------- 1. GPA / GWA Calculator (PUPSIS + Manual) ---------- */
function renderGwaTab(state, ui) {
  const semesters = state.academics.semesters || [];
  const activeSem = semesters.find((s) => s.id === state.academics.activeSemesterId) || semesters[0];
  const opts = {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale,
  };
  const semRes = computeGWA(activeSem?.subjects || [], opts);
  const cumRes = computeCumulativeGWA(semesters, opts);

  // What-if target solver
  const targetGwa = Number(ui.whatIfTarget ?? 1.50);
  const nextUnits = Number(ui.whatIfUnits ?? 18);
  let neededGradeText = '';
  if (cumRes.gwa !== null && nextUnits > 0) {
    const needed = ((targetGwa * (cumRes.totalUnits + nextUnits)) - (cumRes.gwa * cumRes.totalUnits)) / nextUnits;
    if (opts.scale === 'pup') {
      neededGradeText = needed < 1.0
        ? `Even a 1.00 across ${nextUnits} units lands at ${(((cumRes.gwa * cumRes.totalUnits) + nextUnits) / (cumRes.totalUnits + nextUnits)).toFixed(2)}.`
        : `Average ~${needed.toFixed(2)} across your next ${nextUnits} units to hit ${targetGwa.toFixed(2)} cumulative GWA.`;
    } else {
      neededGradeText = `Average ~${needed.toFixed(2)} across your next ${nextUnits} units to hit ${targetGwa.toFixed(2)}.`;
    }
  }

  return `
    <!-- Summary Strip -->
    <div class="mm-grid-3">
      <div class="mm-stat">
        <div class="mm-stat-label">${esc(activeSem?.name || 'Semester')} ${opts.scale === 'pup' ? 'GWA' : 'GPA'}</div>
        <div class="mm-stat-val">${semRes.gwa !== null ? semRes.gwa.toFixed(4).replace(/00$/, '') : '—'}</div>
        <div class="mm-stat-note"><span class="mm-pill is-${semRes.standingTone === 'muted' ? 'honey' : semRes.standingTone}" style="font-size:0.75rem;padding:2px 7px;">${esc(semRes.standing)}</span></div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Cumulative ${opts.scale === 'pup' ? 'GWA' : 'GPA'} (${semesters.length} sem)</div>
        <div class="mm-stat-val">${cumRes.gwa !== null ? cumRes.gwa.toFixed(4).replace(/00$/, '') : '—'}</div>
        <div class="mm-stat-note">${esc(cumRes.latin || `${cumRes.totalUnits} total graded units`)}</div>
      </div>
      <div class="mm-stat">
        <div class="mm-stat-label">Rules &amp; Scale</div>
        <div style="display:flex;flex-direction:column;gap:4px;margin-top:4px;font-size:0.8rem;">
          <label style="cursor:pointer;"><input type="checkbox" data-action="toggle-setting" data-key="excludeNstp" ${state.settings.excludeNstp ? 'checked' : ''} /> Exclude NSTP/CWTS/ROTC</label>
          <label style="cursor:pointer;"><input type="checkbox" data-action="toggle-setting" data-key="excludePe" ${state.settings.excludePe ? 'checked' : ''} /> Exclude PATHFIT / PE</label>
          <button class="mm-btn is-sm is-ghost" style="align-self:flex-start;margin-top:2px;" data-action="toggle-grade-scale">
            Scale: ${opts.scale === 'pup' ? 'PUP (1.00–5.00)' : 'Standard (4.00)'}
          </button>
        </div>
      </div>
    </div>

    <!-- Semester Switcher + Quick Add Previous Semester -->
    <section class="mm-card" style="padding:12px 14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <strong style="font-size:0.82rem;">Active Semester:</strong>
          ${semesters.map((s) => `
            <button class="mm-btn is-sm ${s.id === activeSem?.id ? 'is-primary' : ''}" data-action="select-sem" data-id="${esc(s.id)}">${esc(s.name)}</button>
          `).join('')}
        </div>
        <button class="mm-btn is-sm is-ghost" data-action="add-sem">+ Custom Sem</button>
      </div>

      <form data-form="add-prev-sem" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding-top:8px;border-top:1.5px dashed var(--line);">
        <strong style="font-size:0.8rem;">+ Add Previous Semester:</strong>
        <select class="mm-select" style="width:auto;padding:5px 8px;font-size:0.8rem;" name="ay">
          <option value="AY 2026-2027">AY 2026-2027</option>
          <option value="AY 2025-2026" selected>AY 2025-2026</option>
          <option value="AY 2024-2025">AY 2024-2025</option>
          <option value="AY 2023-2024">AY 2023-2024</option>
          <option value="AY 2022-2023">AY 2022-2023</option>
          <option value="AY 2021-2022">AY 2021-2022</option>
        </select>
        <select class="mm-select" style="width:auto;padding:5px 8px;font-size:0.8rem;" name="term">
          <option value="1st Sem">1st Sem</option>
          <option value="2nd Sem">2nd Sem</option>
          <option value="Summer / Midyear">Summer / Midyear</option>
        </select>
        <input class="mm-input" style="width:170px;padding:5px 8px;font-size:0.8rem;" name="customName" placeholder="Or custom label..." />
        <button class="mm-btn is-sm is-sage" type="submit">Add Previous Sem</button>
      </form>
    </section>

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Subjects Table + Manual Entry -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">${esc(activeSem?.name || 'Subjects')} (${activeSem?.subjects?.length || 0})</h2>
          <span class="mm-muted mm-mono">${semRes.totalUnits} counted / ${semRes.allUnits} total units</span>
        </div>

        <div class="mm-table-wrap" style="margin-bottom:12px;">
          <table class="mm-table">
            <thead>
              <tr>
                <th>Code &amp; Title</th>
                <th>Units</th>
                <th>Grade</th>
                <th>Count</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${(activeSem?.subjects || []).map((s) => `
                <tr>
                  <td>
                    <strong class="mm-mono">${esc(s.code)}</strong>
                    <div class="mm-muted" style="font-size:0.77rem;">${esc(s.title)}</div>
                  </td>
                  <td class="mm-mono">${s.units}</td>
                  <td>
                    <select class="mm-select mm-mono" style="width:82px;padding:4px 6px;" data-action="change-grade" data-id="${esc(s.id)}">
                      ${opts.scale === 'pup'
                        ? [...PUP_GRADES.map((g) => g.toFixed(2)), 'INC', 'W', 'D'].map((g) => `<option value="${g}" ${String(Number(s.grade).toFixed ? (Number.isFinite(Number(s.grade)) ? Number(s.grade).toFixed(2) : s.grade) : s.grade) === g ? 'selected' : ''}>${g}</option>`).join('')
                        : ['4.00', '3.70', '3.50', '3.30', '3.00', '2.70', '2.50', '2.00', '1.00', '0.00'].map((g) => `<option value="${g}" ${Number(s.grade).toFixed(2) === g ? 'selected' : ''}>${g}</option>`).join('')
                      }
                    </select>
                  </td>
                  <td>
                    <input type="checkbox" data-action="toggle-sub-exclude" data-id="${esc(s.id)}" ${!s.excluded ? 'checked' : ''} title="Include in GWA" />
                  </td>
                  <td>
                    <button class="mm-btn is-sm is-ghost" data-action="delete-subject" data-id="${esc(s.id)}">✕</button>
                  </td>
                </tr>
              `).join('') || `<tr><td colspan="5" class="mm-muted">No subjects in this semester yet. Paste from PUPSIS or add manually below.</td></tr>`}
            </tbody>
          </table>
        </div>

        <form data-form="add-subject" class="mm-form-row">
          <input class="mm-input" name="code" placeholder="Code (MATH 014)" required />
          <input class="mm-input" name="title" placeholder="Subject description" required />
          <input class="mm-input" type="number" step="0.5" min="0" max="12" name="units" value="3" required />
          <input class="mm-input" name="grade" value="${opts.scale === 'pup' ? '1.50' : '3.50'}" placeholder="Grade" required />
          <button class="mm-btn is-sm is-primary" type="submit">+ Add</button>
        </form>
      </section>

      <!-- PUPSIS Import + Bookmarklet + What-If Calculator -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Load Your PUP Data (PUPSIS)</h2>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button class="mm-btn is-sm is-ghost" data-action="fill-sample-pupsis-grades">1-Sem Sample</button>
              <button class="mm-btn is-sm is-ghost" data-action="fill-sample-pupsis-multi">Multi-Sem History Sample</button>
            </div>
          </div>

          <!-- Clear Step-by-Step Guide (3 Easy Ways) -->
          <div style="background:var(--honey-tint);border:1.5px solid var(--honey);border-radius:var(--radius-sm);padding:10px 12px;margin-bottom:10px;font-size:0.8rem;">
            <strong>How to load current &amp; previous semester grades from PUPSIS (0 passwords needed):</strong>
            <ol style="margin:5px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px;">
              <li><strong>Single or Multi-Semester Copy &amp; Paste:</strong> Log in to <code>sisstudents.pup.edu.ph</code> → tap <strong>Grades</strong> → copy either ONE semester OR your entire multi-semester grade history (include headers like <code>School Year 2425 - First Semester</code> to auto-create every past semester in one paste!).</li>
              <li><strong>Auto-Rules:</strong> CWTS/ROTC/NSTP is automatically unchecked from GWA (toggleable above). Pick your target semester or leave on <em>Auto-detect</em> below.</li>
              <li><strong>1-Click Option (Chrome/Edge Extension or Bookmarklet):</strong> Open the dropdown below to install the included <code>pupsis-extension/</code> bridge.</li>
            </ol>
          </div>

          <form data-form="import-pupsis-grades" style="display:flex;flex-direction:column;gap:8px;">
            <textarea id="mm-pupsis-grades-input" class="mm-textarea mm-mono" style="font-size:0.78rem;" name="raw" placeholder="Paste 1 semester OR multiple previous semesters from PUPSIS here..."></textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select class="mm-select" style="width:auto;padding:5px 8px;font-size:0.78rem;" name="targetSem">
                <option value="auto">Auto-detect multiple semesters (or active sem)</option>
                <option value="active">Active: ${esc(activeSem?.name || 'Current')}</option>
                ${semesters.map((s) => `<option value="${esc(s.id)}">Into: ${esc(s.name)}</option>`).join('')}
              </select>
              <button class="mm-btn is-primary is-sm" type="submit">Parse &amp; Import</button>
              <label style="font-size:0.78rem;display:flex;align-items:center;gap:5px;">
                <input type="checkbox" name="replace" /> Replace target rows
              </label>
            </div>
          </form>

          <details style="margin-top:10px;border-top:1.5px dashed var(--line);padding-top:8px;">
            <summary style="cursor:pointer;font-size:0.8rem;font-weight:700;">1-Click PUPSIS Capture (Chrome Extension &amp; Bookmarklet Setup)</summary>
            <ol class="mm-muted" style="font-size:0.77rem;margin:6px 0;padding-left:18px;display:flex;flex-direction:column;gap:3px;">
              <li><strong>Chrome / Edge / Brave Extension:</strong> Go to <code>chrome://extensions</code> → enable <strong>Developer mode</strong> (top right) → click <strong>Load unpacked</strong> → select the <code>pupsis-extension/</code> folder.</li>
              <li>Click the extension icon once to paste your <strong>YUJIN's Desk</strong> URL (e.g. GitHub Pages or <code>http://127.0.0.1:41739</code> for Desktop <code>.exe</code>).</li>
              <li>Open PUPSIS Grades or Schedule and tap the floating <strong>"Send to YUJIN's Desk"</strong> button!</li>
            </ol>
            <p class="mm-muted" style="font-size:0.77rem;margin:6px 0;">
              <strong>Or Bookmarklet (No extension install):</strong> Create a new bookmark, paste this code as its URL, and click it while on PUPSIS:
            </p>
            <div class="mm-code" style="font-size:0.75rem;">${esc(PUPSIS_BOOKMARKLET)}</div>
            <button class="mm-btn is-sm" style="margin-top:6px;" data-action="copy-bookmarklet">Copy Bookmarklet Code</button>
          </details>
        </section>

        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Target GWA "What-If" Check</h2>
          </div>
          <div class="mm-form-row" style="margin-bottom:8px;">
            <div class="mm-field">
              <label class="mm-label">Target Cumulative ${opts.scale === 'pup' ? 'GWA' : 'GPA'}</label>
              <input class="mm-input mm-mono" type="number" step="0.05" value="${targetGwa}" data-whatif="whatIfTarget" />
            </div>
            <div class="mm-field">
              <label class="mm-label">Upcoming Units</label>
              <input class="mm-input mm-mono" type="number" step="1" min="1" value="${nextUnits}" data-whatif="whatIfUnits" />
            </div>
          </div>
          <p style="margin:0;font-size:0.84rem;background:var(--bg-recess);padding:8px 10px;border-radius:var(--radius-sm);">
            ${esc(neededGradeText || 'Add graded subjects to compute your target pace.')}
          </p>
          <p class="mm-muted" style="font-size:0.75rem;margin:6px 0 0;">Honors ranges follow common PUP benchmarks (PL ≤ 1.50, DL ≤ 1.75, no grade &lt; 2.50, ≥ 15 units); always verify with your college handbook.</p>
        </section>
      </div>
    </div>

    <!-- Previous & All Semesters History Overview -->
    <section class="mm-card">
      <div class="mm-card-head">
        <div>
          <h2 class="mm-card-title">All Semesters &amp; Previous Grades History (${semesters.length})</h2>
          <p class="mm-muted" style="margin:2px 0 0;font-size:0.8rem;">Switch, rename, or manage every past semester — your cumulative ${opts.scale === 'pup' ? 'GWA' : 'GPA'} updates live across all of them.</p>
        </div>
        <span class="mm-pill is-${cumRes.standingTone === 'muted' ? 'honey' : cumRes.standingTone}">
          Cumulative: ${cumRes.gwa !== null ? cumRes.gwa.toFixed(4).replace(/00$/, '') : '—'}
        </span>
      </div>
      <div class="mm-table-wrap">
        <table class="mm-table">
          <thead>
            <tr>
              <th>Semester</th>
              <th>Subjects</th>
              <th>Units</th>
              <th>${opts.scale === 'pup' ? 'GWA' : 'GPA'}</th>
              <th>Standing</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${semesters.map((s) => {
              const r = computeGWA(s.subjects || [], opts);
              const isCur = s.id === activeSem?.id;
              return `
                <tr style="${isCur ? 'background:var(--accent-tint);' : ''}">
                  <td><strong>${esc(s.name)}</strong> ${isCur ? '<span class="mm-tag">Viewing</span>' : ''}</td>
                  <td class="mm-mono">${(s.subjects || []).length}</td>
                  <td class="mm-mono">${r.totalUnits} / ${r.allUnits}</td>
                  <td class="mm-mono"><strong>${r.gwa !== null ? r.gwa.toFixed(4).replace(/00$/, '') : '—'}</strong></td>
                  <td><span class="mm-pill is-${r.standingTone === 'muted' ? 'honey' : r.standingTone}" style="font-size:12px;padding:2px 7px;">${esc(r.standing)}</span></td>
                  <td>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      <button class="mm-btn is-sm ${isCur ? 'is-primary' : ''}" data-action="select-sem" data-id="${esc(s.id)}">${isCur ? 'Open ✓' : 'Open'}</button>
                      <button class="mm-btn is-sm is-ghost" data-action="rename-sem" data-id="${esc(s.id)}">Rename</button>
                      ${semesters.length > 1 ? `<button class="mm-btn is-sm is-ghost" data-action="delete-sem" data-id="${esc(s.id)}" title="Delete semester">✕</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <!-- GPA / GWA Statistics & Semester Trend -->
    ${renderGpaStatsCard(state)}
  `;
}

/* ---------- 2. Class Schedule (PUPSIS + Manual + Inconsistent/TBA) ---------- */
function renderScheduleTab(state) {
  const sched = state.academics.schedule || [];
  const conflicts = detectScheduleConflicts(sched);
  const today = todayDayShort();
  const tbaClasses = sched.filter((c) => c.day === 'TBA' || c.mode === 'TBA');
  const gcalUrl = state.academics.gcalUrl || '';

  return `
    ${conflicts.size ? `
      <div class="mm-card" style="background:var(--berry-tint);border-color:var(--berry);padding:10px 14px;">
        <strong style="color:var(--berry);">Heads up:</strong> You have overlapping classes on the same day. Check the highlighted cards below.
      </div>
    ` : ''}

    <!-- Weekly Timetable Grid -->
    <section class="mm-card">
      <div class="mm-card-head">
        <div>
          <h2 class="mm-card-title">Weekly Schedule</h2>
          <p class="mm-muted" style="margin:2px 0 0;">Tap <strong>"No class"</strong> when a prof cancels last-minute, or <strong>"+ GCal"</strong> to push any subject to Google Calendar.</p>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;font-size:0.75rem;">
          <span class="mm-pill is-accent">F2F</span>
          <span class="mm-pill is-sky">Online</span>
          <span class="mm-pill is-sage">Async</span>
          <span class="mm-pill is-honey">TBA</span>
        </div>
      </div>

      <div class="mm-sched-grid">
        ${DAYS.map((day) => {
          const dayClasses = sched
            .filter((c) => c.day === day)
            .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
          return `
            <div class="mm-sched-day ${today === day ? 'is-today' : ''}">
              <div class="mm-sched-day-head">
                <span>${day}</span>
                <span>${today === day ? 'TODAY' : dayClasses.length || ''}</span>
              </div>
              ${dayClasses.map((c) => {
                const gUrl = buildGoogleCalendarClassUrl(c);
                return `
                  <div class="mm-class-block mode-${(c.mode || 'f2f').toLowerCase()} ${c.cancelledToday ? 'is-cancelled' : ''}" style="${conflicts.has(c.id) ? 'outline:2px solid var(--berry);' : ''}">
                    <div style="display:flex;justify-content:space-between;gap:4px;">
                      <strong>${esc(c.code)}</strong>
                      <span class="mm-mono" style="font-size:0.75rem;">${esc(c.mode)}</span>
                    </div>
                    <div style="font-size:0.76rem;">${esc(c.title)}</div>
                    <div class="mm-mono mm-muted" style="font-size:0.75rem;">${esc(fmtTime12(c.start))}–${esc(fmtTime12(c.end))}</div>
                    <div class="mm-muted" style="font-size:0.75rem;">${esc(c.room)}${c.prof ? ` · ${esc(c.prof)}` : ''}</div>
                    ${c.note ? `<div style="font-size:0.75rem;color:var(--accent-deep);">${esc(c.note)}</div>` : ''}
                    <div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap;">
                      <button class="mm-btn is-sm is-ghost" style="padding:2px 5px;font-size:0.75rem;" data-action="toggle-class-cancel" data-id="${esc(c.id)}">
                        ${c.cancelledToday ? 'Restore' : 'No class'}
                      </button>
                      ${gUrl ? `<a class="mm-btn is-sm is-ghost" style="padding:2px 5px;font-size:0.75rem;text-decoration:none;" href="${esc(gUrl)}" target="_blank" rel="noopener" title="Add recurring weekly class to Google Calendar">+ GCal</a>` : ''}
                      <button class="mm-btn is-sm is-ghost" style="padding:2px 5px;font-size:0.75rem;" data-action="delete-class" data-id="${esc(c.id)}">✕</button>
                    </div>
                  </div>
                `;
              }).join('') || `<span class="mm-muted" style="font-size:0.76rem;">Free day</span>`}
            </div>
          `;
        }).join('')}
      </div>

      <!-- Unscheduled / TBA Tray for inconsistent profs -->
      <div style="margin-top:12px;padding-top:10px;border-top:1.5px dashed var(--line);">
        <strong style="font-size:0.86rem;">TBA / Inconsistent Prof Schedule Tray (${tbaClasses.length})</strong>
        <p class="mm-muted" style="margin:2px 0 8px;font-size:0.78rem;">Subjects where the prof announces classes weekly in GC instead of following COR.</p>
        ${tbaClasses.length ? `
          <div class="mm-grid-3">
            ${tbaClasses.map((c) => `
              <div class="mm-class-block mode-tba">
                <div style="display:flex;justify-content:space-between;">
                  <strong>${esc(c.code)} — ${esc(c.title)}</strong>
                  <button class="mm-btn is-sm is-ghost" style="padding:1px 5px;" data-action="delete-class" data-id="${esc(c.id)}">✕</button>
                </div>
                <div class="mm-muted">${esc(c.prof || 'Prof TBA')} · ${esc(c.room || 'Check GC')}</div>
                ${c.note ? `<div style="font-size:0.76rem;">${esc(c.note)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : `<span class="mm-muted" style="font-size:0.8rem;">No TBA classes right now.</span>`}
      </div>
    </section>

    <!-- Google Calendar Integration Card -->
    <section class="mm-card" style="background:var(--sky-tint);border-color:var(--sky);">
      <div class="mm-card-head">
        <div>
          <h2 class="mm-card-title">Google Calendar Sync</h2>
          <p class="mm-muted" style="margin:2px 0 0;font-size:0.8rem;">Export your entire recurring schedule to Google Calendar in one file, or import a Google Calendar <code>.ics</code> file into YUJIN's Desk.</p>
        </div>
        <a class="mm-btn is-sm is-primary" style="text-decoration:none;" href="https://calendar.google.com/calendar/u/0/r/settings/export" target="_blank" rel="noopener">Open Google Calendar Import →</a>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
        <button class="mm-btn is-sm is-primary" data-action="export-ics">Download Classes (.ics)</button>
        <button class="mm-btn is-sm is-sage" data-action="export-ics-all">Download Classes + Deadlines (.ics)</button>
        <label class="mm-btn is-sm" style="cursor:pointer;">
          Import Google Calendar (.ics)
          <input type="file" accept=".ics,text/calendar" data-action="import-ics" style="display:none;" />
        </label>
        ${gcalUrl ? `<a class="mm-btn is-sm is-ghost" style="text-decoration:none;" href="${esc(gcalUrl)}" target="_blank" rel="noopener">Open My Google Calendar ↗</a>` : ''}
      </div>

      <div class="mm-grid-2" style="align-items:start;">
        <div style="background:var(--bg-paper);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:9px 11px;font-size:0.8rem;">
          <strong>3-Step Sync to Google Calendar:</strong>
          <ol style="margin:5px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:3px;">
            <li>Click <strong>Download Classes (.ics)</strong> above (sets weekly recurrence for 16 weeks).</li>
            <li>Click <strong>Open Google Calendar Import →</strong> (or go to Google Calendar → Gear icon → Settings → Import &amp; Export).</li>
            <li>Upload the <code>yujins-desk-schedule.ics</code> file and pick your calendar!</li>
          </ol>
        </div>
        <form data-form="save-gcal-url" style="display:flex;flex-direction:column;gap:6px;background:var(--bg-paper);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:9px 11px;">
          <label class="mm-label">Quick Bookmark: Your Google Calendar Link (optional)</label>
          <div style="display:flex;gap:6px;">
            <input class="mm-input" name="gcalUrl" type="url" placeholder="https://calendar.google.com/calendar/u/0/r" value="${esc(gcalUrl)}" />
            <button class="mm-btn is-sm" type="submit">Save</button>
          </div>
          <span class="mm-muted" style="font-size:0.75rem;">You can also tap <strong>+ GCal</strong> on any individual class block above to add just one subject.</span>
        </form>
      </div>
    </section>

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Manual Add Class -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Manual Add / Adjust Class</h2>
        </div>
        <form data-form="add-class" style="display:flex;flex-direction:column;gap:8px;">
          <div class="mm-form-row">
            <input class="mm-input" name="code" placeholder="Subject Code (MATH 014)" required />
            <input class="mm-input" name="title" placeholder="Title" required />
          </div>
          <div class="mm-form-row">
            <select class="mm-select" name="day">
              ${DAYS.map((d) => `<option value="${d}">${d}</option>`).join('')}
              <option value="TBA">TBA / Inconsistent</option>
            </select>
            <input class="mm-input" type="time" name="start" value="09:00" />
            <input class="mm-input" type="time" name="end" value="10:30" />
          </div>
          <div class="mm-form-row">
            <select class="mm-select" name="mode">
              <option value="F2F">F2F</option>
              <option value="Online">Online</option>
              <option value="Async">Async</option>
              <option value="TBA">TBA</option>
            </select>
            <input class="mm-input" name="room" placeholder="Room / Teams link" />
            <input class="mm-input" name="prof" placeholder="Professor" />
          </div>
          <input class="mm-input" name="note" placeholder="Optional note (e.g. prof meets every other week)" />
          <button class="mm-btn is-primary" type="submit">Add to Schedule</button>
        </form>
      </section>

      <!-- PUPSIS Schedule Paste + Clear Instructions -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Load Class Schedule from PUPSIS</h2>
          <button class="mm-btn is-sm is-ghost" data-action="fill-sample-pupsis-sched">Load Sample Paste</button>
        </div>
        <div style="background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:8px 10px;margin-bottom:8px;font-size:0.79rem;">
          <strong>How to grab your PUPSIS Schedule (10 seconds):</strong>
          <ol style="margin:4px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:2px;">
            <li>Log in to <code>sisstudents.pup.edu.ph</code> → open <strong>Enrollment</strong> or <strong>Schedule / COR</strong>.</li>
            <li>Highlight the subject schedule rows (from Subject Code down to Room/Day/Time) and press <strong>Ctrl+C</strong> (or Copy on phone).</li>
            <li>Paste in the box below &amp; click <strong>Parse &amp; Add Classes</strong> — automatically splits <code>MWF</code>, <code>TTH</code>, <code>M/TH</code>, <code>12:00NN</code>, <code>ONLINE</code>, and puts <code>TBA</code> into the TBA tray!</li>
          </ol>
        </div>
        <form data-form="import-pupsis-sched" style="display:flex;flex-direction:column;gap:8px;">
          <textarea id="mm-pupsis-sched-input" class="mm-textarea mm-mono" style="font-size:0.76rem;" name="raw" placeholder="Paste PUPSIS schedule rows here..."></textarea>
          <button class="mm-btn is-primary is-sm" type="submit">Parse &amp; Add Classes</button>
        </form>
      </section>
    </div>
  `;
}

/* ---------- 5. Application List (Internships, Scholarships, OJTs, Trainings) ---------- */
function renderAppsTab(state, ui) {
  const catFilter = ui.appCategory || 'All';
  const apps = state.academics.applications || [];
  const filtered = catFilter === 'All' ? apps : apps.filter((a) => a.category === catFilter);

  const cumGwa = computeCumulativeGWA(state.academics.semesters, {
    excludeNstp: state.settings.excludeNstp,
    excludePe: state.settings.excludePe,
    scale: state.settings.gradeScale,
  }).gwa;

  const categories = ['All', 'Internship', 'Scholarship', 'OJT', 'Training', 'Other'];
  const statuses = ['Saved', 'Preparing Docs', 'Applied', 'Interview / Exam', 'Accepted', 'Rejected'];

  return `
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        ${categories.map((c) => `
          <button class="mm-btn is-sm ${catFilter === c ? 'is-primary' : 'is-ghost'}" data-action="filter-app-cat" data-cat="${c}">${c}</button>
        `).join('')}
      </div>
      <span class="mm-muted" style="font-size:0.8rem;">Tip #15: Fix your documents early — missing docs boost priority automatically.</span>
    </div>

    <div class="mm-grid-2" style="align-items:start;">
      <!-- Application Cards -->
      <div class="mm-list">
        ${filtered.map((app) => {
          const sc = scoreApplication(app);
          const docs = app.docs || [];
          const doneDocs = docs.filter((d) => d.done).length;
          const pct = docs.length ? Math.round((doneDocs / docs.length) * 100) : 100;
          const gwaOk = app.minGwa && cumGwa !== null
            ? (state.settings.gradeScale === 'pup' ? cumGwa <= app.minGwa : cumGwa >= app.minGwa)
            : null;

          return `
            <article class="mm-card" style="padding:13px;">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                <div>
                  <strong style="font-size:0.95rem;">${esc(app.title)}</strong>
                  <div class="mm-muted" style="font-size:0.8rem;">${esc(app.org)} · <span class="mm-tag">${esc(app.category)}</span></div>
                </div>
                <button class="mm-btn is-sm is-ghost" data-action="delete-app" data-id="${esc(app.id)}">✕</button>
              </div>

              <div class="mm-item-meta" style="margin:8px 0;">
                <span class="mm-prio p-${sc.level}">${esc(sc.label)}</span>
                ${app.deadline ? `<span class="mm-tag mm-mono">Due ${esc(app.deadline)}</span>` : ''}
                ${app.minGwa ? `
                  <span class="mm-pill ${gwaOk === false ? 'is-berry' : 'is-sage'}" style="font-size:0.75rem;padding:2px 7px;">
                    Min GWA ${Number(app.minGwa).toFixed(2)} ${gwaOk === true ? '✓ You qualify' : gwaOk === false ? '· Below cutoff' : ''}
                  </span>
                ` : ''}
              </div>

              <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                <label class="mm-label">Status:</label>
                <select class="mm-select" style="width:auto;padding:4px 8px;font-size:0.8rem;" data-action="change-app-status" data-id="${esc(app.id)}">
                  ${statuses.map((st) => `<option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                </select>
              </div>

              ${app.notes ? `<p style="margin:0 0 8px;font-size:0.82rem;color:var(--ink-soft);">${esc(app.notes)}</p>` : ''}

              <!-- Document Readiness Checklist (Tip #15) -->
              <div style="background:var(--bg-recess);border:1.5px solid var(--line);border-radius:var(--radius-sm);padding:8px 10px;">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:5px;">
                  <strong>Documents Checklist</strong>
                  <span class="mm-mono">${doneDocs}/${docs.length} ready (${pct}%)</span>
                </div>
                <div class="mm-bar-track" style="height:7px;margin-bottom:7px;"><div class="mm-bar-fill" style="width:${pct}%;background:var(--sage);"></div></div>
                <div style="display:flex;flex-direction:column;gap:4px;">
                  ${docs.map((d, idx) => `
                    <label style="display:flex;align-items:center;gap:7px;font-size:0.8rem;cursor:pointer;${d.done ? 'text-decoration:line-through;opacity:0.65;' : ''}">
                      <input type="checkbox" data-action="toggle-app-doc" data-id="${esc(app.id)}" data-idx="${idx}" ${d.done ? 'checked' : ''} />
                      ${esc(d.name)}
                    </label>
                  `).join('')}
                </div>
                <form data-form="add-app-doc" data-id="${esc(app.id)}" style="display:flex;gap:5px;margin-top:7px;">
                  <input class="mm-input" style="padding:4px 7px;font-size:0.78rem;" name="docName" placeholder="+ Add document (e.g. Endorsement Letter)" required />
                  <button class="mm-btn is-sm" type="submit">Add</button>
                </form>
              </div>
            </article>
          `;
        }).join('') || `<div class="mm-card"><p class="mm-muted">No applications in this category yet.</p></div>`}
      </div>

      <!-- Add Application Form -->
      <section class="mm-card">
        <div class="mm-card-head">
          <h2 class="mm-card-title">Track New Application</h2>
        </div>
        <form data-form="add-app" style="display:flex;flex-direction:column;gap:8px;">
          <div class="mm-field">
            <label class="mm-label">Role / Program Title</label>
            <input class="mm-input" name="title" placeholder="e.g. Junior Dev Intern / CHED Scholarship / OJT" required />
          </div>
          <div class="mm-form-row">
            <div class="mm-field">
              <label class="mm-label">Organization / Company</label>
              <input class="mm-input" name="org" placeholder="e.g. DOST, Canva PH, DICT" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Category</label>
              <select class="mm-select" name="category">
                <option>Internship</option>
                <option>Scholarship</option>
                <option>OJT</option>
                <option>Training</option>
                <option>Other</option>
              </select>
            </div>
          </div>
          <div class="mm-form-row">
            <div class="mm-field">
              <label class="mm-label">Deadline</label>
              <input class="mm-input" type="date" name="deadline" value="${todayISO(14)}" />
            </div>
            <div class="mm-field">
              <label class="mm-label">GWA Requirement (optional)</label>
              <input class="mm-input" type="number" step="0.05" name="minGwa" placeholder="e.g. 1.75" />
            </div>
          </div>
          <div class="mm-field">
            <label class="mm-label">Required Docs (comma-separated)</label>
            <input class="mm-input" name="docs" value="Resume / CV, Copy of Grades (COG), School ID" />
          </div>
          <div class="mm-field">
            <label class="mm-label">Notes</label>
            <textarea class="mm-textarea" style="min-height:60px;" name="notes" placeholder="Stipend, referral contact, portal link..."></textarea>
          </div>
          <button class="mm-btn is-primary" type="submit">Add Application</button>
        </form>
      </section>
    </div>
  `;
}

/* ---------- Study Tools: Flashcards (Definitions/Formulas) & Practice Problems (Math) ---------- */
function renderStudyTab(state, ui) {
  const cards = state.academics.flashcards || [];
  const decks = ['All', ...new Set(cards.map((c) => c.deck))];
  const activeDeck = ui.fcDeck || 'All';
  const deckCards = activeDeck === 'All' ? cards : cards.filter((c) => c.deck === activeDeck);
  const dueCards = deckCards.filter((c) => !c.nextReview || c.nextReview <= todayISO(0));
  const pool = dueCards.length ? dueCards : deckCards;
  const cardIdx = (ui.fcIdx || 0) % Math.max(1, pool.length);
  const curCard = pool[cardIdx];
  const flipped = !!ui.fcFlipped;

  const problems = state.academics.practiceProblems || [];
  const probIdx = (ui.ppIdx || 0) % Math.max(1, problems.length);
  const curProb = problems[probIdx];

  return `
    ${renderFileStudyUploader(state, ui, { compact: false, defaultNote: true, defaultCards: true, defaultProblems: true })}

    <div class="mm-grid-2" style="align-items:start;">
      <!-- FLASHCARDS: Definition review & formulas (Active Recall + Spaced Repetition) -->
      <section class="mm-card">
        <div class="mm-card-head">
          <div>
            <h2 class="mm-card-title">FLASHCARDS</h2>
            <p class="mm-muted" style="margin:2px 0 0;">For definition review or memorizing formula — supports LaTeX <code>$...$</code> / <code>$$...$$</code> (Tips #4 &amp; #5).</p>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <button class="mm-btn is-sm is-sage" data-action="gen-all-notes-study" title="Turn your tagged notes into flashcards & math drills">Generate from Notes</button>
            <span class="mm-pill is-honey">${dueCards.length} due today</span>
          </div>
        </div>

        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;">
          ${decks.map((d) => `
            <button class="mm-btn is-sm ${activeDeck === d ? 'is-primary' : 'is-ghost'}" data-action="fc-deck" data-deck="${esc(d)}">${esc(d)}</button>
          `).join('')}
        </div>

        ${curCard ? `
          <div class="mm-flashcard ${flipped ? 'is-flipped' : ''}" data-action="fc-flip">
            <span class="mm-tag" style="margin-bottom:10px;">${esc(curCard.deck)} · ${flipped ? 'ANSWER' : 'QUESTION (click to flip)'}</span>
            <div style="font-size:1.08rem;font-weight:800;white-space:pre-wrap;width:100%;">${renderMathHTML(flipped ? curCard.back : curCard.front)}</div>
            <span class="mm-muted mm-mono" style="margin-top:14px;font-size:0.75rem;">Box ${curCard.box || 1} · Card ${cardIdx + 1}/${pool.length}</span>
          </div>

          <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;justify-content:center;">
            ${flipped ? `
              <button class="mm-btn is-sm is-danger" data-action="fc-rate" data-id="${esc(curCard.id)}" data-rate="again">Again (Today)</button>
              <button class="mm-btn is-sm" data-action="fc-rate" data-id="${esc(curCard.id)}" data-rate="good">Good (+3d)</button>
              <button class="mm-btn is-sm is-sage" data-action="fc-rate" data-id="${esc(curCard.id)}" data-rate="easy">Easy (+7d)</button>
            ` : `
              <button class="mm-btn is-sm is-primary" data-action="fc-flip">Reveal Answer</button>
              <button class="mm-btn is-sm is-ghost" data-action="fc-next">Skip →</button>
            `}
            <button class="mm-btn is-sm is-ghost" data-action="delete-fc" data-id="${esc(curCard.id)}" title="Delete card">✕</button>
          </div>
        ` : `<p class="mm-muted">No flashcards yet. Add your first definition or formula below!</p>`}

        <form data-form="add-fc" style="display:flex;flex-direction:column;gap:7px;margin-top:14px;padding-top:12px;border-top:1.5px dashed var(--line);">
          <strong style="font-size:0.84rem;">+ New Flashcard (LaTeX ready: wrap math in <code>$...$</code>)</strong>
          <input class="mm-input" name="deck" placeholder="Deck / Subject (e.g. MATH 014, ECON 101)" required />
          <input class="mm-input" name="front" placeholder="Front: Term or formula prompt (e.g. Quadratic Formula)" required />
          ${renderLatexToolbar('mm-fc-back')}
          <input id="mm-fc-back" class="mm-input" name="back" placeholder="Back: e.g. $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$" required />
          <button class="mm-btn is-sm is-primary" type="submit">Add Card</button>
        </form>
      </section>

      <!-- PRACTICE PROBLEMS: Computation & Math (Tip #2 Practice Tests) -->
      <section class="mm-card">
        <div class="mm-card-head">
          <div>
            <h2 class="mm-card-title">PRACTICE PROBLEMS (LaTeX Math)</h2>
            <p class="mm-muted" style="margin:2px 0 0;">For computation and math — equations render in textbook LaTeX (Tip #2).</p>
          </div>
          ${curProb ? `<button class="mm-btn is-sm" data-action="start-timer" data-mins="${curProb.timeMins || 5}" data-label="Drill: ${esc(curProb.topic)}">⏱ ${curProb.timeMins || 5}m Drill</button>` : ''}
        </div>

        ${curProb ? `
          <div style="background:var(--bg-recess);border:1.5px solid var(--line-strong);border-radius:var(--radius-sm);padding:12px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span class="mm-tag">${esc(curProb.topic)}</span>
              <span class="mm-mono mm-muted" style="font-size:0.75rem;">Solved ${curProb.solvedCount || 0}× · #${probIdx + 1}/${problems.length}</span>
            </div>
            <div style="font-weight:700;font-size:0.96rem;white-space:pre-wrap;line-height:1.55;">${renderMathHTML(curProb.question)}</div>
          </div>

          <div class="mm-field" style="margin-bottom:8px;">
            <label class="mm-label">Your Scratchpad (work it out first!)</label>
            <textarea class="mm-textarea mm-mono" style="min-height:76px;font-size:0.82rem;" data-scratch="pp" placeholder="Step 1: ...">${esc(ui.ppScratch || '')}</textarea>
          </div>

          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            ${curProb.hint ? `<button class="mm-btn is-sm" data-action="pp-toggle-hint">${ui.ppShowHint ? 'Hide Hint' : 'Show Hint'}</button>` : ''}
            <button class="mm-btn is-sm" data-action="pp-toggle-sol">${ui.ppShowSol ? 'Hide Solution' : 'Reveal Solution'}</button>
            <button class="mm-btn is-sm is-sage" data-action="pp-solved" data-id="${esc(curProb.id)}">Solved It! (+15 XP)</button>
            <button class="mm-btn is-sm is-ghost" data-action="pp-next">Next Problem →</button>
            <button class="mm-btn is-sm is-ghost" data-action="delete-pp" data-id="${esc(curProb.id)}" title="Delete">✕</button>
          </div>

          ${ui.ppShowHint && curProb.hint ? `
            <div style="background:var(--honey-tint);border:1.5px solid var(--honey);border-radius:var(--radius-sm);padding:8px 10px;font-size:0.85rem;margin-bottom:8px;white-space:pre-wrap;">
              <strong>Hint:</strong> ${renderMathHTML(curProb.hint)}
            </div>
          ` : ''}

          ${ui.ppShowSol ? `
            <div style="background:var(--sage-tint);border:1.5px solid var(--sage);border-radius:var(--radius-sm);padding:10px 12px;font-size:0.9rem;white-space:pre-wrap;line-height:1.6;">
              ${renderMathHTML(curProb.solution)}
            </div>
          ` : ''}
        ` : `<p class="mm-muted">No practice problems yet. Add a math or computation problem below!</p>`}

        <form data-form="add-pp" style="display:flex;flex-direction:column;gap:7px;margin-top:14px;padding-top:12px;border-top:1.5px dashed var(--line);">
          <strong style="font-size:0.84rem;">+ Add Computation / Math Problem (LaTeX <code>$...$</code> &amp; <code>$$...$$</code>)</strong>
          <div class="mm-form-row">
            <input class="mm-input" name="topic" placeholder="Topic (e.g. MATH 014 · Integrals)" required />
            <input class="mm-input" type="number" min="1" max="60" name="timeMins" value="5" placeholder="Limit mins" />
          </div>
          ${renderLatexToolbar('mm-pp-question')}
          <textarea id="mm-pp-question" class="mm-textarea" style="min-height:58px;" name="question" placeholder="Problem: e.g. Evaluate $\\int_0^\\pi \\sin(x)\\,dx$." required></textarea>
          <input class="mm-input" name="hint" placeholder="Optional hint (LaTeX supported)" />
          ${renderLatexToolbar('mm-pp-solution')}
          <textarea id="mm-pp-solution" class="mm-textarea" style="min-height:66px;" name="solution" placeholder="Solution: e.g. $$[-\\cos(x)]_0^\\pi = -(-1) - (-1) = 2$$" required></textarea>
          <button class="mm-btn is-sm is-primary" type="submit">Add Problem</button>
        </form>
      </section>
    </div>
  `;
}

/* ---------- 7. Academic Tips Bank (All 16 User Tips + Tools) ---------- */
function renderTipsTab(state) {
  const tips = state.academics.tips || [];

  return `
    <section class="mm-card" style="background:var(--honey-tint);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <strong>Study Rule of Thumb:</strong>
          <div style="font-size:0.86rem;margin-top:3px;">
            <strong>FLASHCARDS</strong> — for definition review or memorizing formula &nbsp;|&nbsp;
            <strong>PRACTICE PROBLEM</strong> — for computation and math
          </div>
        </div>
        <button class="mm-btn is-sm is-primary" data-nav="academics" data-sub="study">Open Both Tools →</button>
      </div>
    </section>

    <div class="mm-grid-2">
      ${tips.map((tip) => `
        <article class="mm-card" style="padding:13px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
          <div>
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
              <strong style="font-size:0.92rem;"><span class="mm-mono" style="color:var(--accent-deep);">${tip.num}.</span> ${esc(tip.title)}</strong>
              <button class="mm-btn is-sm is-ghost" style="padding:2px 6px;" data-action="pin-tip" data-id="${esc(tip.id)}" title="Pin to Home Desk">
                ${tip.pinned ? '★ Pinned' : '☆ Pin'}
              </button>
            </div>
            <p class="mm-muted" style="margin:5px 0 0;font-size:0.82rem;">${esc(tip.note)}</p>
          </div>
          ${tip.action ? `
            <div>
              ${tip.action.timer
                ? `<button class="mm-btn is-sm" data-action="start-timer" data-mins="${tip.action.timer}">${esc(tip.action.label)}</button>`
                : `<button class="mm-btn is-sm" data-nav="${esc(tip.action.tab)}" ${tip.action.sub ? `data-sub="${esc(tip.action.sub)}"` : ''}>${esc(tip.action.label)} →</button>`
              }
            </div>
          ` : ''}
        </article>
      `).join('')}
    </div>

    <section class="mm-card">
      <div class="mm-card-head">
        <h2 class="mm-card-title">Add Your Own Tip to the Bank</h2>
      </div>
      <form data-form="add-tip" class="mm-form-row">
        <input class="mm-input" name="title" placeholder="Tip title (e.g. Teach it out loud to a rubber duck)" required />
        <input class="mm-input" name="note" placeholder="Short note on when to use it" />
        <button class="mm-btn is-primary" type="submit">Add Tip</button>
      </form>
    </section>
  `;
}
