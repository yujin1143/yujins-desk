/* ==========================================================================
   YUJIN's Desk v5.1 — Grades & Pure Academic Statistics
   - Summer/Midyear PUP University Guide (Min 2u, Max 6u) enforced & surfaced
   - Finance Snapshot moved out to Money/Finance for 100% consistency!
   - Honor Shelf CRT monitor plots your ACTUAL live GPA trend in Rust WASM!
   ========================================================================== */

import { esc } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';

function packTrendForRust(trend, scale = 'pup') {
  const pts = Array.isArray(trend) && trend.length ? trend.slice(-4) : [{ gwa: 1.50 }];
  const vals = [];
  for (let i = 0; i < 4; i++) {
    const src = pts[Math.min(i, pts.length - 1)];
    const g = Number(src?.gwa ?? 1.50);
    // Map to 10..95 where higher = better!
    const score = scale === 'pup'
      ? Math.round(((3.0 - Math.max(1.0, Math.min(3.0, g))) / 2.0) * 80 + 15)
      : Math.round(((Math.max(1.0, Math.min(4.0, g)) - 1.0) / 3.0) * 80 + 15);
    vals.push(Math.max(10, Math.min(95, score)));
  }
  return (((vals[0] & 0xFF) << 24) | ((vals[1] & 0xFF) << 16) | ((vals[2] & 0xFF) << 8) | (vals[3] & 0xFF)) >>> 0;
}

function formatTrendAxisLabel(raw, totalPts) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (low.startsWith('current')) return totalPts >= 5 ? 'Now' : 'Current';
  const maxChars = totalPts >= 5 ? 6 : 7;
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars - 1).trimEnd()}…`;
}

function renderInvertedTrendSvg(trend, scale = 'pup') {
  if (!Array.isArray(trend) || trend.length === 0) {
    return `<div class="yd-caption yd-muted" style="padding:18px 0;">Add grades across terms to plot your GPA trend.</div>`;
  }
  const W = 300;
  const H = 104;
  const padL = 34;
  const padR = 14;
  const padT = 20;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const isPup = scale === 'pup';
  const yMin = isPup ? 1.0 : 4.0;
  const yMax = isPup ? 2.5 : 1.5;

  const yFor = (val) => {
    const t = isPup ? (val - yMin) / (yMax - yMin) : (yMin - val) / (yMin - yMax);
    return Math.round(padT + Math.max(0, Math.min(1, t)) * plotH);
  };

  const xFor = (idx) => {
    if (trend.length === 1) return Math.round(padL + plotW * 0.5);
    return Math.round(padL + (idx / (trend.length - 1)) * plotW);
  };

  const guides = isPup ? [1.0, 1.5, 2.0] : [4.0, 3.5, 3.0];
  const pts = trend.map((pt, i) => ({
    x: xFor(i),
    y: yFor(pt.gwa),
    axisLabel: formatTrendAxisLabel(pt.label, trend.length),
    ...pt,
  }));
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  // Collision-proof x-axis label visibility: compute exact conservative bounding boxes
  // so no two labels can ever touch or overlap regardless of semester count or name length!
  const charW = 5.6;
  const minGap = 8;
  const boxFor = (i) => {
    const p = pts[i];
    const w = Math.max(18, p.axisLabel.length * charW);
    if (i === 0) return { anchor: 'start', left: p.x, right: p.x + w };
    if (i === pts.length - 1) return { anchor: 'end', left: p.x - w, right: p.x };
    return { anchor: 'middle', left: p.x - w / 2, right: p.x + w / 2 };
  };

  const visibleAxis = new Array(pts.length).fill(false);
  if (pts.length > 0) {
    visibleAxis[0] = true;
    const firstBox = boxFor(0);
    const lastIdx = pts.length - 1;
    let lastLeftEdge = Infinity;
    if (lastIdx > 0) {
      const lastBox = boxFor(lastIdx);
      if (lastBox.left >= firstBox.right + minGap) {
        visibleAxis[lastIdx] = true;
        lastLeftEdge = lastBox.left;
      }
    }
    let prevRight = firstBox.right;
    for (let i = 1; i < lastIdx; i++) {
      const b = boxFor(i);
      if (b.left >= prevRight + minGap && b.right + minGap <= lastLeftEdge) {
        visibleAxis[i] = true;
        prevRight = b.right;
      }
    }
  }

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
        const valY = Math.max(11, p.y - 8);
        return `
          <g class="yd-trend-pt ${isLast ? 'is-last' : ''}">
            <rect x="${p.x - 3.5}" y="${p.y - 3.5}" width="7" height="7" class="${isLast ? 'yd-pt-filled' : 'yd-pt-hollow'}"/>
            ${visibleAxis[i] ? `<text x="${p.x}" y="${H - 6}" text-anchor="${anchor}" class="yd-trend-lbl">${esc(p.axisLabel)}</text>` : ''}
            ${(isLast || i === 0) ? `<text x="${valX}" y="${valY}" text-anchor="${anchor}" class="yd-trend-val">${Number(p.gwa).toFixed(2)}</text>` : ''}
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
  const scale = g.scale || 'pup';
  const isSummer = Boolean(g.activeIsSummer);
  const loadStatus = g.loadStatus || 'valid';

  const dist = Array.isArray(g.distribution) ? g.distribution : [];
  const maxDist = Math.max(1, ...dist.map((d) => Number(d.count || 0)));
  const maxSemUnits = Math.max(6, ...semesters.map((s) => Number(s.units || 0)));

  const trophyTier = cur.gwa != null && scale === 'pup'
    ? (cur.gwa <= 1.50 ? 3 : (cur.gwa <= 1.75 ? 2 : 1))
    : 2;

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <div class="yd-label yd-muted">${esc(g.activeSemesterName || 'GRADES')}</div>
          <h1 class="yd-title">Grades & Academic Stats</h1>
        </div>
        <div class="yd-head-actions">
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-subject">
            ${pixelIcon('plus', 14)} Subject
          </button>
        </div>
      </header>

      ${renderDeskBanner('grades', {
        badgeText: cur.standing || 'ACADEMIC RECORD',
        metricPct: Number(g.programProgressPct || 35),
        itemCount: subjects.length,
        accentCount: trophyTier,
        trendPacked: packTrendForRust(g.trend, scale),
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      <!-- Semester switcher pills + Auto-Sort & Self-Arrange -->
      <div class="yd-term-pills">
        ${semesters.map((s, idx) => `
          <button type="button" class="yd-term-pill ${s.id === activeSem?.id ? 'is-active' : ''}" data-action="select-semester" data-id="${esc(s.id)}">
            ${idx === 0 ? 'This term' : esc(s.shortLabel)}${s.isSummer && !/sum|mid/i.test(s.shortLabel) ? ' · Sum' : ''}
          </button>
        `).join('')}
        <button type="button" class="yd-term-pill is-add" data-action="add-semester">+ Add Term</button>
        ${semesters.length > 1 ? `
          <button type="button" class="yd-term-pill is-util" data-action="sort-semesters" title="Automatically sort terms by year & semester ('26, '25...)">↕ Auto-Sort</button>
          <button type="button" class="yd-term-pill is-util" data-action="arrange-semesters" title="Manually reorder or rename academic terms">Arrange</button>
        ` : ''}
      </div>

      ${isSummer ? `
        <div class="yd-summer-banner is-${esc(loadStatus)}">
          <span class="yd-label">PUP SUMMER / MIDYEAR GUIDE (MIN 2U · MAX 6U)</span>
          <span class="yd-caption">${esc(g.loadMessage || '')}</span>
        </div>
      ` : ''}

      <!-- IntPortal-Style GPA Hero + Inverted-Axis Trend Card -->
      <section class="yd-card yd-notch yd-gpa-hero">
        <div class="yd-gpa-hero-left">
          <div class="yd-label yd-muted">${scale === 'pup' ? 'GPA · PUP SCALE' : 'GPA · 4.0 SCALE'}</div>
          <div class="yd-gpa-big yd-accent-text">
            ${renderPixelNum(cur.gwaText || '--', { height: 44 })}
          </div>
          <div class="yd-stamp-row">
            ${g.isPersonalBest && cur.gwa !== null ? `<span class="yd-tilted-stamp is-accent yd-thunk">PERSONAL BEST</span>` : ''}
            ${cur.allPassed ? `<span class="yd-tilted-stamp is-good">ALL PASSED</span>` : ''}
          </div>
          <div class="yd-caption yd-muted" style="margin-top:8px;">
            ${cur.postedCount} of ${cur.totalCount} posted · ${cur.gradedUnits}u${isSummer ? ' (2–6u Summer)' : ''}
          </div>
          <div class="yd-caption" style="margin-top:4px;color:var(--${esc(cur.tone || 'muted')});font-weight:700;">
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
            <div class="yd-label yd-muted">UNITS COMPLETED</div>
            <div class="yd-overall-num">${Math.round(overall.gradedUnits || 0)} <span class="yd-muted" style="font-size:15px;">/ ${Math.round(g.programUnits || 150)}</span></div>
            <div class="yd-progress-track" style="margin-top:6px;width:136px;">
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

      <!-- Subject Grades List -->
      <section class="yd-section">
        <div class="yd-section-head">
          <span class="yd-label yd-muted">SUBJECTS (${subjects.length})</span>
          <div class="yd-row-gap">
            <button type="button" class="yd-link-btn yd-muted" data-action="toggle-grade-scale">Scale: ${scale === 'pup' ? 'PUP 1.0–5.0' : 'US 4.0'}</button>
            ${semesters.length > 1 ? `<button type="button" class="yd-link-btn yd-bad-text" data-action="delete-semester" data-id="${esc(activeSem?.id)}">Delete term</button>` : ''}
          </div>
        </div>

        <div class="yd-subject-list">
          ${subjects.length === 0 ? `
            <div class="yd-card yd-empty-card">
              <div class="yd-hero-title">No subjects in this term yet</div>
              <div class="yd-caption yd-muted">${isSummer ? 'Add 2–6 academic units for Summer / Midyear using + Subject above.' : 'Add subjects using + Subject above.'}</div>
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
                <span class="yd-caption yd-muted yd-mono">${esc(sub.units)}u</span>
                <button type="button" class="yd-grade-stamp is-${tone}" data-action="edit-subject" data-id="${esc(sub.id)}" title="Tap to edit grade">
                  ${esc(gText)}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Pure Academic Statistics (Finance Snapshot moved to Money/Finance!) -->
      <section class="yd-section">
        <div class="yd-section-head">
          <span class="yd-label yd-muted">ACADEMIC STATISTICS</span>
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
            <div class="yd-label yd-muted">UNITS & GPA BY TERM</div>
            <div class="yd-dist-list" style="margin-top:10px;">
              ${semesters.map((s) => `
                <div class="yd-dist-row">
                  <span class="yd-caption yd-ellipsis">${esc(s.shortLabel)}</span>
                  <div class="yd-dist-track">
                    <div class="yd-dist-fill is-accent" style="width:${Math.round((Number(s.units || 0) / maxSemUnits) * 100)}%"></div>
                  </div>
                  <span class="yd-caption yd-mono">${s.gwa != null ? Number(s.gwa).toFixed(2) : '--'}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}
