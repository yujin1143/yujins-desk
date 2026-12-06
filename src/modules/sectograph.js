/* ==========================================================================
   YUJIN's Desk v5.3 — Sectograph Radial Day Clock + Commute/Prep Buffers
   Inspired by Sectograph: turns your day's classes & reminders into a live
   circular clock face with colored pie sectors, hatched commute/prep wedges,
   sweeping now-hand & interactive class legend.
   ========================================================================== */

import { esc } from '../core/utils.js';
import { todayISO } from '../core/store.js';

const SECTO_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function sectoParseMins(hhmm) {
  const parts = String(hhmm || '').split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function sectoFmt12(mins) {
  const safe = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function sectoFmtDur(mins) {
  if (mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function polarPt(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function sectorPath(cx, cy, rInner, rOuter, startDeg, endDeg) {
  const span = Math.max(2, Math.min(359.5, endDeg - startDeg));
  const eDeg = startDeg + span;
  const large = span > 180 ? 1 : 0;
  const p1 = polarPt(cx, cy, rOuter, startDeg);
  const p2 = polarPt(cx, cy, rOuter, eDeg);
  const p3 = polarPt(cx, cy, rInner, eDeg);
  const p4 = polarPt(cx, cy, rInner, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function renderSectographCard(state, snap, ui) {
  const nowDate = new Date();
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const todayIdx = (nowDate.getDay() + 6) % 7;
  const todayName = SECTO_DAYS[todayIdx];
  const activeDay = ui.sectoDay || todayName;
  const isToday = activeDay === todayName;

  const defaultDial = nowMins < 720 ? 'am' : 'pm';
  const dialMode = ui.sectoMode || defaultDial; // 'am' | 'pm' | '24h'
  const winStart = dialMode === 'pm' ? 720 : 0;
  const winEnd = dialMode === 'am' ? 720 : 1440;
  const winSpan = winEnd - winStart;
  const bufferMins = Math.max(0, Number(state.settings?.commuteBufferMins ?? 45));

  const allClasses = (state.academics?.schedule || [])
    .filter((c) => c.day === activeDay)
    .map((c) => {
      const s = sectoParseMins(c.start);
      const e = sectoParseMins(c.end);
      return { ...c, startMins: s, endMins: e };
    })
    .filter((c) => c.startMins !== null && c.endMins !== null && c.endMins > c.startMins)
    .sort((a, b) => a.startMins - b.startMins);

  // Compute hatched commute/prep buffer wedges right before each active class!
  const bufferWedges = [];
  if (bufferMins > 0) {
    let prevEnd = 0;
    for (const c of allClasses) {
      if (c.cancelledToday) continue;
      const isOnline = c.mode === 'Online' || c.mode === 'Async';
      const lead = isOnline ? Math.min(15, bufferMins) : bufferMins;
      const bs = Math.max(prevEnd, c.startMins - lead);
      const be = c.startMins;
      prevEnd = Math.max(prevEnd, c.endMins);
      if (be - bs < 5) continue;
      const cs = Math.max(winStart, bs);
      const ce = Math.min(winEnd, be);
      if (ce <= cs) continue;
      bufferWedges.push({
        code: c.code,
        isOnline,
        leaveMins: bs,
        leadMins: be - bs,
        startDeg: ((cs - winStart) / winSpan) * 360,
        endDeg: ((ce - winStart) / winSpan) * 360,
        color: c.color || 'var(--accent)',
      });
    }
  }

  const visibleSectors = allClasses
    .map((c) => {
      const cs = Math.max(winStart, c.startMins);
      const ce = Math.min(winEnd, c.endMins);
      if (ce <= cs) return null;
      const startDeg = ((cs - winStart) / winSpan) * 360;
      const endDeg = ((ce - winStart) / winSpan) * 360;
      const isNow = isToday && !c.cancelledToday && nowMins >= c.startMins && nowMins < c.endMins;
      const isPast = isToday && nowMins >= c.endMins;
      return { ...c, startDeg, endDeg, spanDeg: endDeg - startDeg, isNow, isPast };
    })
    .filter(Boolean);

  const todayStr = todayISO(0);
  const remMarkers = isToday
    ? (state.reminders?.custom || [])
        .filter((r) => !r.done && r.date === todayStr && r.time)
        .map((r) => {
          const m = sectoParseMins(r.time);
          if (m === null || m < winStart || m >= winEnd) return null;
          const deg = ((m - winStart) / winSpan) * 360;
          return { ...r, mins: m, deg };
        })
        .filter(Boolean)
    : [];

  const totalBusyMins = allClasses
    .filter((c) => !c.cancelledToday)
    .reduce((acc, c) => acc + (c.endMins - c.startMins), 0);
  const activeNowClass = isToday
    ? allClasses.find((c) => !c.cancelledToday && nowMins >= c.startMins && nowMins < c.endMins)
    : null;
  const nextUpClass = isToday
    ? allClasses.find((c) => !c.cancelledToday && c.startMins > nowMins)
    : null;

  const cx = 120;
  const cy = 120;
  const rInner = 37;
  const rOuter = 90;

  const hourCount = dialMode === '24h' ? 24 : 12;
  const ticksSvg = Array.from({ length: hourCount }, (_, i) => {
    const deg = (i / hourCount) * 360;
    const isMajor = dialMode === '24h' ? i % 3 === 0 : true;
    const p1 = polarPt(cx, cy, isMajor ? rOuter + 1 : rOuter + 2, deg);
    const p2 = polarPt(cx, cy, rOuter + 6, deg);
    const lblPt = polarPt(cx, cy, 108, deg);
    const label = dialMode === '24h'
      ? (i % 3 === 0 ? String(i).padStart(2, '0') : '')
      : (i === 0 ? '12' : String(i));
    return `
      <line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}"
            class="${isMajor ? 'yd-secto-tick-major' : 'yd-secto-tick'}"/>
      ${label ? `<text x="${lblPt.x.toFixed(1)}" y="${(lblPt.y + 3.2).toFixed(1)}" text-anchor="middle" class="yd-secto-hour">${label}</text>` : ''}
    `;
  }).join('');

  // Hatched commute / prep buffer arcs rendered neatly behind class sectors
  const buffersSvg = bufferWedges.map((b) => {
    const d = sectorPath(cx, cy, rInner + 8, rOuter - 2, b.startDeg + 0.4, b.endDeg - 0.2);
    return `
      <g class="yd-secto-buffer">
        <title>${b.isOnline ? 'Prep buffer' : 'Leave / commute buffer'} (${b.leadMins}m before ${esc(b.code)} — start at ${sectoFmt12(b.leaveMins)})</title>
        <path d="${d}" fill="url(#yd-secto-hatch)" stroke="${esc(b.color)}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2 2"/>
      </g>
    `;
  }).join('');

  const sectorsSvg = visibleSectors.map((s) => {
    const d = sectorPath(cx, cy, rInner + 2, rOuter - 1, s.startDeg + 0.6, s.endDeg - 0.6);
    const midDeg = (s.startDeg + s.endDeg) / 2;
    const lblPt = polarPt(cx, cy, (rInner + rOuter) / 2, midDeg);
    const shortCode = String(s.code || '').split(' ')[0].slice(0, 6);
    const showLbl = s.spanDeg >= 24 && shortCode.length > 0;
    const opacity = s.cancelledToday ? 0.22 : (s.isPast ? 0.36 : (s.isNow ? 0.94 : 0.78));
    return `
      <g class="yd-secto-slice ${s.isNow ? 'is-now' : ''}" data-action="open-class-sheet" data-id="${esc(s.id)}" role="button" tabindex="0">
        <title>${esc(s.code)} — ${esc(s.title)} (${sectoFmt12(s.startMins)}–${sectoFmt12(s.endMins)})</title>
        <path d="${d}" fill="${esc(s.color || 'var(--accent)')}" fill-opacity="${opacity}"
              stroke="${s.isNow ? 'var(--ink)' : 'var(--surface)'}"
              stroke-width="${s.isNow ? 1.8 : 1.4}"
              ${s.cancelledToday ? 'stroke-dasharray="3 2"' : ''}/>
        ${showLbl ? `
          <text x="${lblPt.x.toFixed(1)}" y="${(lblPt.y + 3).toFixed(1)}" text-anchor="middle" class="yd-secto-slice-lbl">${esc(shortCode)}</text>
        ` : ''}
      </g>
    `;
  }).join('');

  const remsSvg = remMarkers.map((r) => {
    const pt = polarPt(cx, cy, rOuter + 3, r.deg);
    return `
      <g>
        <title>Reminder ${esc(r.time)}: ${esc(r.title)}</title>
        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.6" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.4"/>
      </g>
    `;
  }).join('');

  const showHand = isToday && nowMins >= winStart && nowMins < winEnd;
  let handSvg = '';
  if (showHand) {
    const handDeg = ((nowMins - winStart) / winSpan) * 360;
    const tip = polarPt(cx, cy, rOuter + 1, handDeg);
    const tail = polarPt(cx, cy, rInner - 2, handDeg);
    handSvg = `
      <line x1="${tail.x.toFixed(1)}" y1="${tail.y.toFixed(1)}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" class="yd-secto-hand"/>
      <circle cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="3.2" class="yd-secto-hand-dot"/>
    `;
  }

  const centerMain = isToday ? sectoFmt12(nowMins).replace(/\s*(AM|PM)/, '') : activeDay.toUpperCase();
  const centerSub = isToday
    ? (activeNowClass ? 'IN CLASS' : (dialMode === '24h' ? '24H DAY' : (nowMins < 720 ? 'AM' : 'PM')))
    : `${allClasses.length} ${allClasses.length === 1 ? 'CLASS' : 'CLASSES'}`;

  const amCount = allClasses.filter((c) => c.startMins < 720).length;
  const pmCount = allClasses.filter((c) => c.endMins > 720).length;

  return `
    <section class="yd-card yd-notch yd-secto-card">
      <div class="yd-card-head">
        <div class="yd-grow">
          <div class="yd-label yd-accent-text">SECTOGRAPH · RADIAL DAY CLOCK</div>
          <div class="yd-caption yd-muted">
            ${activeNowClass
              ? `In <strong>${esc(activeNowClass.code)}</strong> · ${sectoFmtDur(activeNowClass.endMins - nowMins)} left`
              : (nextUpClass
                  ? `Next: <strong>${esc(nextUpClass.code)}</strong> in ${sectoFmtDur(nextUpClass.startMins - nowMins)}${bufferMins > 0 ? ` · ${nextUpClass.mode === 'Online' ? 'Prep' : 'Leave'} ${sectoFmt12(nextUpClass.startMins - (nextUpClass.mode === 'Online' ? Math.min(15, bufferMins) : bufferMins))}` : ''}`
                  : (allClasses.length ? `${allClasses.length} classes · ${sectoFmtDur(totalBusyMins)} total` : `Open day on ${esc(activeDay)}`))}
          </div>
        </div>
        <div class="yd-secto-modes">
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === 'am' ? 'is-active' : ''}" data-action="secto-mode" data-mode="am">AM${amCount ? ` (${amCount})` : ''}</button>
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === 'pm' ? 'is-active' : ''}" data-action="secto-mode" data-mode="pm">PM${pmCount ? ` (${pmCount})` : ''}</button>
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === '24h' ? 'is-active' : ''}" data-action="secto-mode" data-mode="24h">24h</button>
          <button type="button" class="yd-chip yd-chip-xs ${bufferMins > 0 ? 'is-active' : ''}" data-action="cycle-commute-buffer" title="Commute / prep buffer before classes (F2F / Online)">
            ${bufferMins > 0 ? `Buffer ${bufferMins}m` : 'Buffer Off'}
          </button>
        </div>
      </div>

      <div class="yd-secto-layout">
        <div class="yd-secto-dial-wrap">
          <svg class="yd-secto-svg" viewBox="0 0 240 240" role="img" aria-label="Sectograph circular schedule clock for ${esc(activeDay)}">
            <defs>
              <pattern id="yd-secto-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--accent)" stroke-width="2" stroke-opacity="0.34"/>
              </pattern>
            </defs>
            <circle cx="${cx}" cy="${cy}" r="${rOuter}" class="yd-secto-ring-bg"/>
            <circle cx="${cx}" cy="${cy}" r="${(rInner + rOuter) / 2}" class="yd-secto-ring-mid"/>
            ${ticksSvg}
            ${buffersSvg}
            ${sectorsSvg}
            ${remsSvg}
            ${handSvg}
            <circle cx="${cx}" cy="${cy}" r="${rInner}" class="yd-secto-hub"/>
            <text x="${cx}" y="${cy - 1}" text-anchor="middle" class="yd-secto-hub-time">${esc(centerMain)}</text>
            <text x="${cx}" y="${cy + 13}" text-anchor="middle" class="yd-secto-hub-sub">${esc(centerSub)}</text>
          </svg>
        </div>

        <div class="yd-secto-side">
          <div class="yd-secto-days">
            ${SECTO_DAYS.map((d) => `
              <button type="button" class="yd-secto-day ${activeDay === d ? 'is-active' : ''} ${d === todayName ? 'is-today' : ''}"
                      data-action="secto-day" data-day="${d}">${d.slice(0, 2)}</button>
            `).join('')}
          </div>

          <div class="yd-secto-legend">
            ${allClasses.length === 0 ? `
              <div class="yd-caption yd-muted" style="padding:8px 2px;">
                No timed blocks on ${esc(activeDay)}. Enjoy your open dial or add a class!
              </div>
            ` : allClasses.map((c) => {
              const isNow = isToday && !c.cancelledToday && nowMins >= c.startMins && nowMins < c.endMins;
              const isPast = isToday && nowMins >= c.endMins;
              const lead = bufferMins > 0 ? (c.mode === 'Online' || c.mode === 'Async' ? Math.min(15, bufferMins) : bufferMins) : 0;
              return `
                <button type="button" class="yd-secto-row ${isNow ? 'is-now' : ''} ${isPast ? 'is-past' : ''}"
                        data-action="open-class-sheet" data-id="${esc(c.id)}">
                  <span class="yd-secto-swatch" style="background:${esc(c.color || 'var(--accent)')}"></span>
                  <div class="yd-grow" style="text-align:left;">
                    <div class="yd-secto-row-title">${esc(c.code)} <span class="yd-muted" style="font-weight:500;">· ${esc(c.room || c.mode)}</span></div>
                    <div class="yd-caption yd-muted yd-mono">
                      ${sectoFmt12(c.startMins)} – ${sectoFmt12(c.endMins)}${lead > 0 && !c.cancelledToday ? ` · ${c.mode === 'Online' ? 'Prep' : 'Leave'} ${sectoFmt12(c.startMins - lead)}` : ''}
                    </div>
                  </div>
                  ${isNow ? '<span class="yd-pill yd-pill-good">NOW</span>' : (c.cancelledToday ? '<span class="yd-tag-mini">VACANT</span>' : '')}
                </button>
              `;
            }).join('')}
          </div>

          <div class="yd-row-gap yd-wrap" style="margin-top:8px;">
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-add-class">+ Class</button>
            <button type="button" class="yd-link-btn yd-muted" data-action="nav" data-tab="schedule">Full Schedule →</button>
          </div>
        </div>
      </div>
    </section>
  `;
}
