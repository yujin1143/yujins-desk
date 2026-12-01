/* ==========================================================================
   YUJIN's Desk v5 — Grades & Fixed IntPortal-Style Statistics
   All GWA, cumulative GPA, target solver ("What do I need?"), and statistics
   are computed directly in our Rust WebAssembly core!
   ========================================================================== */

import { esc, fmtMoney } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

function renderInvertedTrendSvg(trend, scale = 'pup') {
  if (!Array.isArray(trend) || trend.length === 0) {
    return `<div class="yd-caption yd-muted" style="padding:18px 0;">Add grades across semesters to plot your GPA trend.</div>`;
  }
  const W = 260;
  const H = 92;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const isPup = scale === 'pup';
  const yMin = isPup ? 1.0 : 4.0; // top of chart
  const yMax = isPup ? 2.5 : 1.5; // bottom of chart

  const yFor = (val) => {
    const t = isPup
      ? (val - yMin) / (yMax - yMin)
      : (yMin - val) / (yMin - yMax);
    return Math.round(padT + Math.max(0, Math.min(1, t)) * plotH);
  };

  const xFor = (idx) => {
    if (trend.length === 1) return Math.round(padL + plotW * 0.5);
    return Math.round(padL + (idx / (trend.length - 1)) * plotW);
  };

  const guides = isPup ? [1.0, 1.5, 2.0] : [4.0, 3.5, 3.0];
  const pts = trend.map((pt, i) => ({ x: xFor(i), y: yFor(pt.gwa), ...pt }));
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return `
    <svg class="yd-trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="GPA trend across semesters">
      ${guides.map((g) => {
        const gy = yFor(g);
        return `
          <line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="yd-trend-guide"/>
          <text x="${padL - 6}" y="${gy + 3}" text-anchor="end" class="yd-trend-axis">${g.toFixed(1)}</text>
        `;
      }).join('')}
      ${pts.length > 1 ? `<path d="${pathD}" class="yd-trend-path" pathLength="100"/>` : ''}
      ${pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        const anchor = i === 0 ? 'start' : (isLast ? 'end' : 'middle');
        const valX = i === 0 ? p.x + 2 : (isLast ? p.x - 2 : p.x);
        return `
          <g class="yd-trend-pt ${isLast ? 'is-last' : ''}">
            <rect x="${p.x - 3.5}" y="${p.y - 3.5}" width="7" height="7" class="${isLast ? 'yd-pt-filled' : 'yd-pt-hollow'}"/>
            <text x="${p.x}" y="${H - 4}" text-anchor="${anchor}" class="yd-trend-lbl">${esc(p.label)}</text>
            ${(isLast || i === 0) ? `<text x="${valX}" y="${p.y - 8}" text-anchor="${anchor}" class="yd-trend-val">${Number(p.gwa).toFixed(2)}</text>` : ''}
          </g>
        `;
      }).join('')}
    </svg>
  `;
}

function gradeBadgeTone(grade, scale = 'pup') {
  const g = String(grade ?? '').trim().toUpperCase();
  if (!g || g === 'PENDING' || g === '-') return 'muted';
  if (['INC', 'W', 'D', 'DRP', 'F'].includes(g)) return 'bad';
  const n = Number(g);
  if (!Number.isFinite(n)) return 'muted';
  if (scale === 'pup') {
    if (n <= 1.50) return 'good';
    if (n <= 2.00) return 'accent';
    if (n <= 3.00) return 'warn';
    return 'bad';
  }
  return n >= 3.3 ? 'good' : (n >= 2.5 ? 'accent' : 'warn');
}

export function renderGradesView(state, snap) {
  const g = snap?.grades || {};
  const cur = g.current || { gwaText: '--', postedCount: 0, totalCount: 0, gradedUnits: 0 };
  const overall = g.overall || { gwaText: '--', gradedUnits: 0 };
  const semesters = Array.isArray(g.semesters) ? g.semesters : [];
  const activeSem = (state.academics?.semesters || []).find((s) => s.id === state.academics?.activeSemesterId)
    || state.academics?.semesters?.[0];
  const subjects = activeSem?.subjects || [];
  const deadlines = snap?.deadlines || {};
  const finance = snap?.finance || {};
  const currency = state.settings?.currency || '₱';
  const scale = g.scale || 'pup';

  const momentum = Array.isArray(deadlines.momentum7d) ? deadlines.momentum7d : [];
  const maxMom = Math.max(1, ...momentum.map((m) => Number(m.count || 0)));
  const dist = Array.isArray(g.distribution) ? g.distribution : [];
  const maxDist = Math.max(1, ...dist.map((d) => Number(d.count || 0)));

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div>
          <div class="yd-label yd-muted">${esc(g.activeSemesterName || 'GRADES')}</div>
          <h1 class="yd-title">Grades & Stats</h1>
        </div>
        <div class="yd-head-actions">
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="open-pupsis-grades">PUPSIS Paste</button>
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-subject">${pixelIcon('plus', 14)} Subject</button>
        </div>
      </header>

      ${renderDeskBanner('grades', {
        badgeText: cur.standing || 'ACADEMIC RECORD',
        metricPct: Number(g.programProgressPct || 35),
      })}

      <!-- Semester switcher pills -->
      <div class="yd-term-pills">
        ${semesters.map((s, idx) => `
          <button class="yd-term-pill ${s.id === activeSem?.id ? 'is-active' : ''}" data-action="select-semester" data-id="${esc(s.id)}">
            ${idx === 0 ? 'This term' : esc(s.shortLabel)}
          </button>
        `).join('')}
        <button class="yd-term-pill is-add" data-action="add-semester">+ Past term</button>
      </div>

      <!-- IntPortal-Style GPA Hero + Inverted-Axis Trend Card -->
      <section class="yd-card yd-notch yd-gpa-hero">
        <div class="yd-gpa-hero-left">
          <div class="yd-label yd-muted">${scale === 'pup' ? 'GPA · PUP SCALE' : 'GPA · 4.0 SCALE'}</div>
          <div class="yd-gpa-big yd-accent-text" data-count-key="grades-gpa">
            ${renderPixelNum(cur.gwaText || '--', { height: 46 })}
          </div>
          <div class="yd-stamp-row">
            ${g.isPersonalBest && cur.gwa !== null ? `<span class="yd-tilted-stamp is-accent yd-thunk">PERSONAL BEST</span>` : ''}
            ${cur.allPassed ? `<span class="yd-tilted-stamp is-good">ALL PASSED</span>` : ''}
          </div>
          <div class="yd-caption yd-muted" style="margin-top:8px;">
            ${cur.postedCount} of ${cur.totalCount} posted · ${cur.gradedUnits} units
          </div>
          <div class="yd-caption" style="margin-top:4px;color:var(--${esc(cur.tone || 'muted')});font-weight:600;">
            ${esc(cur.standing || '')}
          </div>
        </div>
        <div class="yd-gpa-hero-right">
          ${renderInvertedTrendSvg(g.trend, scale)}
          <div class="yd-caption yd-muted" style="text-align:center;">${esc(g.trendSummary || '')}</div>
        </div>
      </section>

      <div class="yd-caption yd-muted" style="margin:-6px 4px 14px;">
        ${scale === 'pup'
          ? 'Lower is better on PUP’s 1.00–5.00 scale. Weighted by units; NSTP, INC, and DRP are excluded.'
          : 'Higher is better on the 4.00 scale. Weighted by credit units.'}
      </div>

      <!-- Overall Cumulative GPA + Program Units + "What Do I Need?" Solver -->
      <section class="yd-card yd-notch yd-overall-card">
        <div class="yd-overall-top">
          <div>
            <div class="yd-label yd-muted">OVERALL GPA</div>
            <div class="yd-overall-num">${esc(overall.gwaText || '--')}</div>
            ${overall.latin ? `<div class="yd-pill yd-pill-good" style="margin-top:4px;">${esc(overall.latin)}</div>` : ''}
          </div>
          <div>
            <div class="yd-label yd-muted">UNITS DONE</div>
            <div class="yd-overall-num">${Math.round(overall.gradedUnits || 0)} <span class="yd-muted" style="font-size:15px;">/ ${Math.round(g.programUnits || 150)}</span></div>
            <div class="yd-progress-track" style="margin-top:6px;width:128px;">
              <div class="yd-progress-fill" style="width:${Math.min(100, Number(g.programProgressPct || 0))}%"></div>
            </div>
          </div>
        </div>

        <form class="yd-target-form" data-form="target-gwa">
          <label class="yd-field-compact">
            <span class="yd-caption yd-muted">Target GPA</span>
            <input class="yd-input" type="number" step="0.01" min="1.00" max="4.00" name="targetGwa" value="${esc(state.academics?.targetGwa ?? 1.45)}"/>
          </label>
          <label class="yd-field-compact">
            <span class="yd-caption yd-muted">Program units</span>
            <input class="yd-input" type="number" step="1" min="12" max="300" name="programUnits" value="${esc(state.academics?.programUnits ?? 150)}"/>
          </label>
          <button class="yd-btn yd-btn-accent" type="submit">Save</button>
        </form>

        <div class="yd-solver-verdict ${g.programSolver?.reachable ? 'is-good' : 'is-warn'}">
          <strong>What you need:</strong> ${esc(g.programSolver?.message || '')}
        </div>
      </section>

      <!-- Subject Grades List with Tilted Pixel Grade Stamps -->
      <section class="yd-section">
        <div class="yd-section-head">
          <span class="yd-label yd-muted">SUBJECTS (${subjects.length})</span>
          <div class="yd-row-gap">
            <button class="yd-link-btn yd-muted" data-action="toggle-grade-scale">Scale: ${scale === 'pup' ? 'PUP 1.0–5.0' : 'US 4.0'}</button>
            ${semesters.length > 1 ? `<button class="yd-link-btn yd-bad-text" data-action="delete-semester" data-id="${esc(activeSem?.id)}">Delete term</button>` : ''}
          </div>
        </div>

        <div class="yd-subject-list">
          ${subjects.length === 0 ? `
            <div class="yd-card yd-empty-card">
              <div class="yd-hero-title">No subjects in this term yet</div>
              <div class="yd-caption yd-muted">Add manually or paste directly from PUPSIS Grades.</div>
            </div>
          ` : subjects.map((sub, i) => {
            const tone = sub.excluded ? 'muted' : gradeBadgeTone(sub.grade, scale);
            const gText = sub.grade === '' || sub.grade === null || sub.grade === undefined
              ? 'PEND'
              : (Number.isFinite(Number(sub.grade)) ? Number(sub.grade).toFixed(2) : String(sub.grade));
            const colors = ['#6abcf6', '#ecb44a', '#67d494', '#f48eae', '#a48bf4', '#55d2c4'];
            return `
              <div class="yd-subject-row ${sub.excluded ? 'is-excluded' : ''}">
                <div class="yd-class-bar" style="background:${colors[i % colors.length]}"></div>
                <div class="yd-subject-info" data-action="edit-subject" data-id="${esc(sub.id)}" role="button" tabindex="0">
                  <div class="yd-class-code">${esc(sub.code)} ${sub.excluded ? '<span class="yd-tag-mini">Excluded</span>' : ''}</div>
                  <div class="yd-class-title">${esc(sub.title)}</div>
                </div>
                <span class="yd-caption yd-muted">${esc(sub.units)}u</span>
                <button class="yd-grade-stamp is-${tone}" data-action="edit-subject" data-id="${esc(sub.id)}" title="Tap to edit grade">
                  ${esc(gText)}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Fixed Clean Cross-App Statistics (IntPortal-style minimal cards) -->
      <section class="yd-section">
        <div class="yd-section-head">
          <span class="yd-label yd-muted">DESK STATISTICS</span>
          <span class="yd-caption yd-muted">Computed in Rust</span>
        </div>

        <div class="yd-stats-grid">
          <div class="yd-card">
            <div class="yd-label yd-muted">GRADE DISTRIBUTION</div>
            <div class="yd-dist-list" style="margin-top:10px;">
              ${dist.map((row) => `
                <div class="yd-dist-row">
                  <span class="yd-caption">${esc(row.label)}</span>
                  <div class="yd-dist-track">
                    <div class="yd-dist-fill is-${esc(row.tone)}" style="width:${Math.round((Number(row.count || 0) / maxDist) * 100)}%"></div>
                  </div>
                  <span class="yd-caption yd-mono">${row.count}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="yd-card">
            <div class="yd-card-head" style="margin-bottom:8px;">
              <span class="yd-label yd-muted">7-DAY TASK MOMENTUM</span>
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
          </div>

          <div class="yd-card yd-stats-wide">
            <div class="yd-card-head">
              <span class="yd-label yd-muted">FINANCE & SAVINGS SNAPSHOT</span>
              <button class="yd-link-btn yd-accent-text" data-action="nav" data-tab="finance">Open Finance →</button>
            </div>
            <div class="yd-fin-stat-row">
              <div><div class="yd-caption yd-muted">Income</div><div class="yd-stat-val yd-good">${esc(fmtMoney(finance.income || 0, currency))}</div></div>
              <div><div class="yd-caption yd-muted">Spent</div><div class="yd-stat-val yd-bad">${esc(fmtMoney(finance.expense || 0, currency))}</div></div>
              <div><div class="yd-caption yd-muted">Savings Rate</div><div class="yd-stat-val yd-accent-text">${Math.round(finance.savingsRate || 0)}%</div></div>
              <div><div class="yd-caption yd-muted">Net Worth</div><div class="yd-stat-val">${esc(fmtMoney(finance.netWorth || 0, currency))}</div></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}
