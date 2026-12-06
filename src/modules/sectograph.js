/* ==========================================================================
   YUJIN's Desk v5.4 — Horological Sectograph Radial Day Planner
   Inspired by Sectograph (prox.lab.calclock):
   - 4 Dial Modes: Rolling 12h Live (1h past + 11h ahead), AM, PM & 24h Ring
   - Rounded-corner / Crisp pie sectors with concentric overlap lanes
   - Elapsed-vs-Remaining live progress split on the active ongoing block
   - Hatched Commute / Prep buffer wedges + exact Leave/Prep times
   - Outer 60-tick chronograph bezel + Day/Night ambient horizon arc
   - Dual analog Hour + Minute hands + live sweeping Second hand
   - Free-time countdown arc ("in 28m" down to "in 1m")
   - Interactive Hour-Hand Time Scrubber (drag dial OR -1h/-15m/Now/+15m/+1h)
   - In-place Sector Inspector + Daily Time Blocks with live -15m/+15m sizing
   ========================================================================== */

import { esc } from '../core/utils.js';
import { todayISO } from '../core/store.js';
import { buildGoogleCalendarTemplateUrl } from '../core/gcal.js';

const SECTO_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function sectoParseMins(hhmm) {
  const parts = String(hhmm || '').split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function sectoFmtHHMM(mins) {
  const safe = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sectoFmt12(mins) {
  const safe = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function sectoFmtShortClock(mins) {
  const safe = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(safe / 60) % 24;
  const m = safe % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

export function sectoFmtDur(mins) {
  const r = Math.max(0, Math.round(mins));
  if (r <= 0) return '0m';
  const h = Math.floor(r / 60);
  const m = r % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function sectoNormDeg(deg) {
  return ((deg % 360) + 360) % 360;
}

function sectoPolarPt(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function sectoArcPath(cx, cy, r, startDeg, endDeg) {
  const span = Math.max(0.5, Math.min(359.5, endDeg - startDeg));
  const eDeg = startDeg + span;
  const large = span > 180 ? 1 : 0;
  const p1 = sectoPolarPt(cx, cy, r, startDeg);
  const p2 = sectoPolarPt(cx, cy, r, eDeg);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function sectoCrispSectorPath(cx, cy, rIn, rOut, startDeg, endDeg) {
  const span = Math.max(1.2, Math.min(359.4, endDeg - startDeg));
  const eDeg = startDeg + span;
  const large = span > 180 ? 1 : 0;
  const p1 = sectoPolarPt(cx, cy, rOut, startDeg);
  const p2 = sectoPolarPt(cx, cy, rOut, eDeg);
  const p3 = sectoPolarPt(cx, cy, rIn, eDeg);
  const p4 = sectoPolarPt(cx, cy, rIn, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function sectoRoundedPath(cx, cy, rIn, rOut, startDeg, endDeg, cornerR = 6) {
  const span = Math.max(1.2, Math.min(359.4, endDeg - startDeg));
  const eDeg = startDeg + span;
  if (cornerR <= 0.5 || span < 5 || rOut - rIn < 10) {
    return sectoCrispSectorPath(cx, cy, rIn, rOut, startDeg, eDeg);
  }
  const maxC = Math.min(
    cornerR,
    (rOut - rIn) * 0.36,
    ((span * Math.PI) / 180) * rIn * 0.32,
  );
  if (maxC < 1.2) {
    return sectoCrispSectorPath(cx, cy, rIn, rOut, startDeg, eDeg);
  }
  const dOut = (maxC / rOut) * (180 / Math.PI);
  const dIn = (maxC / rIn) * (180 / Math.PI);
  const outerSpan = Math.max(0.2, span - 2 * dOut);
  const innerSpan = Math.max(0.2, span - 2 * dIn);
  const largeOut = outerSpan > 180 ? 1 : 0;
  const largeIn = innerSpan > 180 ? 1 : 0;

  const sOutEdge = sectoPolarPt(cx, cy, rOut - maxC, startDeg);
  const c1 = sectoPolarPt(cx, cy, rOut, startDeg);
  const sOutArc = sectoPolarPt(cx, cy, rOut, startDeg + dOut);

  const eOutArc = sectoPolarPt(cx, cy, rOut, eDeg - dOut);
  const c2 = sectoPolarPt(cx, cy, rOut, eDeg);
  const eOutEdge = sectoPolarPt(cx, cy, rOut - maxC, eDeg);

  const eInEdge = sectoPolarPt(cx, cy, rIn + maxC, eDeg);
  const c3 = sectoPolarPt(cx, cy, rIn, eDeg);
  const eInArc = sectoPolarPt(cx, cy, rIn, eDeg - dIn);

  const sInArc = sectoPolarPt(cx, cy, rIn, startDeg + dIn);
  const c4 = sectoPolarPt(cx, cy, rIn, startDeg);
  const sInEdge = sectoPolarPt(cx, cy, rIn + maxC, startDeg);

  return [
    `M ${sOutEdge.x.toFixed(2)} ${sOutEdge.y.toFixed(2)}`,
    `Q ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${sOutArc.x.toFixed(2)} ${sOutArc.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${largeOut} 1 ${eOutArc.x.toFixed(2)} ${eOutArc.y.toFixed(2)}`,
    `Q ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${eOutEdge.x.toFixed(2)} ${eOutEdge.y.toFixed(2)}`,
    `L ${eInEdge.x.toFixed(2)} ${eInEdge.y.toFixed(2)}`,
    `Q ${c3.x.toFixed(2)} ${c3.y.toFixed(2)} ${eInArc.x.toFixed(2)} ${eInArc.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${largeIn} 0 ${sInArc.x.toFixed(2)} ${sInArc.y.toFixed(2)}`,
    `Q ${c4.x.toFixed(2)} ${c4.y.toFixed(2)} ${sInEdge.x.toFixed(2)} ${sInEdge.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function sectoMapToArc(startMins, endMins, dialMode, winStart, winEnd) {
  const cs = Math.max(winStart, startMins);
  const ce = Math.min(winEnd, endMins);
  if (ce <= cs) return null;

  if (dialMode === 'live') {
    const spanDeg = ((ce - cs) / 720) * 360;
    const sDeg = sectoNormDeg((cs / 720) * 360);
    return { startDeg: sDeg, endDeg: sDeg + spanDeg, spanDeg, cs, ce };
  }
  const winSpan = winEnd - winStart;
  const sDeg = ((cs - winStart) / winSpan) * 360;
  const eDeg = ((ce - winStart) / winSpan) * 360;
  return { startDeg: sDeg, endDeg: eDeg, spanDeg: eDeg - sDeg, cs, ce };
}

function sectoAssignLanes(items) {
  // Pack overlapping events into concentric radial lanes (0 = outer, 1 = inner)
  const laneEnds = [];
  return items.map((item) => {
    let lane = 0;
    while (lane < laneEnds.length && laneEnds[lane] > item.startMins + 1) {
      lane++;
    }
    laneEnds[lane] = item.endMins;
    return { ...item, lane };
  });
}

export function renderSectographCard(state, snap, ui) {
  const nowDate = new Date();
  const realNowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const realSecs = nowDate.getSeconds();
  const todayIdx = (nowDate.getDay() + 6) % 7;
  const todayName = SECTO_DAYS[todayIdx];
  const activeDay = ui.sectoDay || todayName;
  const isToday = activeDay === todayName;

  const isScrubbing = Number.isFinite(ui.sectoScrubMins);
  const refMins = isScrubbing ? ((Math.round(ui.sectoScrubMins) % 1440) + 1440) % 1440 : realNowMins;
  const showRefHand = isToday || isScrubbing;

  // Mode resolution: 'live' (rolling 12h) | 'am' | 'pm' | '24h'
  let dialMode = ui.sectoMode || (isToday ? 'live' : '24h');
  if (dialMode === 'live' && !isToday && !isScrubbing) {
    dialMode = 'am';
  }

  let winStart = 0;
  let winEnd = 720;
  if (dialMode === 'live') {
    winStart = Math.max(0, refMins - 60);
    winEnd = Math.min(1440, refMins + 660);
  } else if (dialMode === 'am') {
    winStart = 0;
    winEnd = 720;
  } else if (dialMode === 'pm') {
    winStart = 720;
    winEnd = 1440;
  } else {
    winStart = 0;
    winEnd = 1440;
  }

  const bufferMins = Math.max(0, Number(state.settings?.commuteBufferMins ?? 45));
  const cornerStyle = state.settings?.sectoStyle === 'crisp' ? 'crisp' : 'rounded';
  const cornerR = cornerStyle === 'rounded' ? 6.5 : 0;

  // Collect classes + daily/day-specific time blocks into unified chronological blocks
  const dayClasses = (state.academics?.schedule || [])
    .filter((c) => c.day === activeDay)
    .map((c) => {
      const s = sectoParseMins(c.start);
      const e = sectoParseMins(c.end);
      return {
        ...c,
        kind: 'class',
        shortLabel: String(c.code || '').split(' ')[0].slice(0, 7),
        displayTitle: c.title || c.code,
        tagLabel: c.mode || 'F2F',
        startMins: s,
        endMins: e,
      };
    })
    .filter((c) => c.startMins !== null && c.endMins !== null && c.endMins > c.startMins);

  const dayBlocks = (state.academics?.timeBlocks || [])
    .filter((b) => b.day === activeDay || b.day === 'Daily')
    .map((b) => {
      const s = sectoParseMins(b.start);
      const e = sectoParseMins(b.end);
      const words = String(b.title || '').trim().split(/[\s·&]+/).filter(Boolean);
      const compactLbl = words.length && words[0].length >= 4
        ? words[0].slice(0, 8)
        : String(b.title || '').trim().slice(0, 8);
      return {
        ...b,
        kind: 'block',
        code: b.tag || 'Block',
        shortLabel: compactLbl,
        displayTitle: b.title,
        tagLabel: b.tag || 'Focus',
        room: b.day === 'Daily' ? 'Daily Routine' : (b.tag || 'Time Block'),
        cancelledToday: false,
        startMins: s,
        endMins: e,
      };
    })
    .filter((b) => b.startMins !== null && b.endMins !== null && b.endMins > b.startMins);

  // Map displayed weekday to this week's date ISO so date-specific Google Calendar events match cleanly
  const activeDayIdx = SECTO_DAYS.indexOf(activeDay);
  const dayOffsetFromToday = activeDayIdx >= 0 ? activeDayIdx - todayIdx : 0;
  const displayedDateISO = todayISO(dayOffsetFromToday);

  const dayGcal = (state.academics?.gcalEvents || [])
    .filter((ev) => (ev.date ? ev.date === displayedDateISO : ev.day === activeDay))
    .map((ev) => {
      const s = sectoParseMins(ev.start);
      const e = sectoParseMins(ev.end);
      const words = String(ev.title || '').trim().split(/[\s·&]+/).filter(Boolean);
      const compactLbl = words.length && words[0].length >= 4
        ? words[0].slice(0, 8)
        : String(ev.title || '').trim().slice(0, 8);
      return {
        ...ev,
        kind: 'gcal',
        code: 'GCal',
        shortLabel: compactLbl,
        displayTitle: ev.title,
        tagLabel: ev.source === 'ics' ? 'iCal' : 'GCal',
        room: ev.location || 'Google Calendar',
        cancelledToday: false,
        startMins: s,
        endMins: e,
      };
    })
    .filter((ev) => ev.startMins !== null && ev.endMins !== null && ev.endMins > ev.startMins);

  const allItems = [...dayClasses, ...dayBlocks, ...dayGcal].sort(
    (a, b) => a.startMins - b.startMins || (b.endMins - b.startMins) - (a.endMins - a.startMins),
  );
  const lanedItems = sectoAssignLanes(allItems);
  const hasOverlap = lanedItems.some((x) => x.lane > 0);

  // Commute / prep buffer wedges before active classes
  const bufferWedges = [];
  if (bufferMins > 0) {
    let prevClassEnd = 0;
    const sortedClasses = [...dayClasses].sort((a, b) => a.startMins - b.startMins);
    for (const c of sortedClasses) {
      if (c.cancelledToday) continue;
      const isOnline = c.mode === 'Online' || c.mode === 'Async';
      const lead = isOnline ? Math.min(15, bufferMins) : bufferMins;
      const bs = Math.max(prevClassEnd, c.startMins - lead);
      const be = c.startMins;
      prevClassEnd = Math.max(prevClassEnd, c.endMins);
      if (be - bs < 5) continue;
      const arc = sectoMapToArc(bs, be, dialMode, winStart, winEnd);
      if (!arc) continue;
      bufferWedges.push({
        code: c.code,
        isOnline,
        leaveMins: bs,
        leadMins: be - bs,
        startDeg: arc.startDeg,
        endDeg: arc.endDeg,
        color: c.color || 'var(--accent)',
      });
    }
  }

  // Visible dial sectors with live elapsed/remaining awareness
  const visibleSectors = lanedItems
    .map((item) => {
      const arc = sectoMapToArc(item.startMins, item.endMins, dialMode, winStart, winEnd);
      if (!arc) return null;
      const isNow = showRefHand && !item.cancelledToday && refMins >= item.startMins && refMins < item.endMins;
      const isPast = showRefHand && refMins >= item.endMins;
      const isSelected = ui.sectoSelectedId === item.id;
      return {
        ...item,
        startDeg: arc.startDeg,
        endDeg: arc.endDeg,
        spanDeg: arc.spanDeg,
        cs: arc.cs,
        ce: arc.ce,
        isNow,
        isPast,
        isSelected,
      };
    })
    .filter(Boolean);

  // Timed reminder markers for Today
  const todayStr = todayISO(0);
  const remMarkers = isToday
    ? (state.reminders?.custom || [])
        .filter((r) => !r.done && r.date === todayStr && r.time)
        .map((r) => {
          const m = sectoParseMins(r.time);
          if (m === null || m < winStart || m >= winEnd) return null;
          const deg = dialMode === 'live'
            ? sectoNormDeg((m / 720) * 360)
            : ((m - winStart) / (winEnd - winStart)) * 360;
          return { ...r, mins: m, deg };
        })
        .filter(Boolean)
    : [];

  // Summary metrics
  const activeItems = allItems.filter((c) => !c.cancelledToday);
  const totalBusyMins = (() => {
    // Union of scheduled intervals so overlapping blocks aren't double-counted
    const sorted = [...activeItems].sort((a, b) => a.startMins - b.startMins);
    let sum = 0;
    let curS = -1;
    let curE = -1;
    for (const it of sorted) {
      if (it.startMins > curE) {
        if (curE > curS) sum += curE - curS;
        curS = it.startMins;
        curE = it.endMins;
      } else {
        curE = Math.max(curE, it.endMins);
      }
    }
    if (curE > curS) sum += curE - curS;
    return sum;
  })();
  const wakingFreeMins = Math.max(0, 16 * 60 - totalBusyMins);

  const activeNowItem = showRefHand
    ? activeItems.find((c) => refMins >= c.startMins && refMins < c.endMins)
    : null;
  const nextUpItem = showRefHand
    ? activeItems.find((c) => c.startMins > refMins)
    : null;

  // Selected inspector target (manual click on dial slice, OR auto-active/next when scrubbing)
  const selectedItem = ui.sectoSelectedId
    ? allItems.find((x) => x.id === ui.sectoSelectedId) || null
    : null;

  // ---- High-Detail Horological SVG Dial Geometry (320x320) ----
  const cx = 160;
  const cy = 160;
  const rHub = 45;
  const rInner = 52;
  const rOuter = 114;
  const rTickIn = 119;
  const rTickOut = 125;
  const rNum = 138;
  const rBezel = 152;

  // Day/Night horizon rim arcs
  let horizonArcSvg = '';
  if (dialMode === '24h') {
    const segs = [
      [0, 330, '#6366f1', 0.42],      // Midnight -> 5:30 AM
      [330, 480, '#f59e0b', 0.58],    // Dawn 5:30 -> 8:00 AM
      [480, 1020, '#fbbf24', 0.65],   // Daylight 8:00 -> 5:00 PM
      [1020, 1170, '#f97316', 0.60],  // Sunset 5:00 -> 7:30 PM
      [1170, 1440, '#6366f1', 0.42],  // Night 7:30 -> Midnight
    ];
    horizonArcSvg = segs.map(([s, e, col, op]) => `
      <path d="${sectoArcPath(cx, cy, rBezel, (s / 1440) * 360, (e / 1440) * 360)}"
            fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="3.2" stroke-linecap="butt"/>
    `).join('');
  } else {
    horizonArcSvg = `<circle cx="${cx}" cy="${cy}" r="${rBezel}" fill="none" stroke="var(--border)" stroke-width="1.4" stroke-opacity="0.75"/>`;
  }

  // Outer 60-tick chronograph markings + bold hour numerals
  const is24 = dialMode === '24h';
  const tickCount = is24 ? 48 : 60;
  let ticksSvg = '';
  for (let i = 0; i < tickCount; i++) {
    const deg = (i / tickCount) * 360;
    const isMajor = is24 ? (i % 2 === 0) : (i % 5 === 0);
    const isCardinal = is24 ? (i % 6 === 0) : (i % 15 === 0);
    const p1 = sectoPolarPt(cx, cy, isCardinal ? rTickIn - 2 : (isMajor ? rTickIn : rTickIn + 2.2), deg);
    const p2 = sectoPolarPt(cx, cy, isCardinal ? rTickOut + 1.5 : rTickOut, deg);
    ticksSvg += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" class="${isCardinal ? 'yd-secto-tick-cardinal' : (isMajor ? 'yd-secto-tick-major' : 'yd-secto-tick')}"/>`;

    if (isMajor) {
      const hourIdx = is24 ? i / 2 : i / 5;
      const showNum = is24 ? (hourIdx % 2 === 0) : true;
      if (showNum) {
        const lblPt = sectoPolarPt(cx, cy, rNum, deg);
        const label = is24
          ? String(hourIdx).padStart(2, '0')
          : (hourIdx === 0 ? '12' : String(hourIdx));
        ticksSvg += `<text x="${lblPt.x.toFixed(1)}" y="${(lblPt.y + 3.6).toFixed(1)}" text-anchor="middle" class="yd-secto-hour ${isCardinal ? 'is-cardinal' : ''}">${label}</text>`;
      }
    }
  }

  // Rolling 12h "past hour" faded trail wedge + horizon seam
  let livePastTrailSvg = '';
  if (dialMode === 'live' && showRefHand) {
    const pastStartDeg = sectoNormDeg((winStart / 720) * 360);
    const pastSpan = Math.max(0, ((refMins - winStart) / 720) * 360);
    if (pastSpan >= 2) {
      const dPast = sectoCrispSectorPath(cx, cy, rInner, rOuter + 1, pastStartDeg, pastStartDeg + pastSpan);
      const seamIn = sectoPolarPt(cx, cy, rInner - 2, pastStartDeg);
      const seamOut = sectoPolarPt(cx, cy, rOuter + 5, pastStartDeg);
      livePastTrailSvg = `
        <path d="${dPast}" fill="var(--ground)" fill-opacity="0.34" pointer-events="none"/>
        <line x1="${seamIn.x.toFixed(1)}" y1="${seamIn.y.toFixed(1)}" x2="${seamOut.x.toFixed(1)}" y2="${seamOut.y.toFixed(1)}"
              stroke="var(--muted)" stroke-width="1" stroke-dasharray="2.5 2.5" stroke-opacity="0.55" pointer-events="none"/>
      `;
    }
  }

  // Hatched commute / prep buffer arcs rendered neatly behind class sectors
  const buffersSvg = bufferWedges.map((b) => {
    const d = sectoRoundedPath(cx, cy, rInner + 10, rOuter - 2, b.startDeg + 0.4, b.endDeg - 0.3, Math.min(4, cornerR));
    return `
      <g class="yd-secto-buffer">
        <title>${b.isOnline ? 'Prep buffer' : 'Leave / commute buffer'} (${b.leadMins}m before ${esc(b.code)} — start at ${sectoFmt12(b.leaveMins)})</title>
        <path d="${d}" fill="url(#yd-secto-hatch)" stroke="${esc(b.color)}" stroke-opacity="0.55" stroke-width="1.1" stroke-dasharray="2.5 2"/>
      </g>
    `;
  }).join('');

  // Free-Time Countdown Arc from NOW -> Next Event (when not currently inside a block)
  let nextGapArcSvg = '';
  if (showRefHand && !activeNowItem && nextUpItem) {
    const gapMins = nextUpItem.startMins - refMins;
    const gapArc = sectoMapToArc(refMins, nextUpItem.startMins, dialMode, winStart, winEnd);
    if (gapArc && gapArc.spanDeg >= 4 && gapMins >= 1) {
      const rGap = rInner + 6;
      const midGapDeg = gapArc.startDeg + gapArc.spanDeg / 2;
      const badgePt = sectoPolarPt(cx, cy, rInner + 20, midGapDeg);
      const gapTxt = `in ${sectoFmtDur(gapMins)}`;
      nextGapArcSvg = `
        <g class="yd-secto-gap-arc" pointer-events="none">
          <path d="${sectoArcPath(cx, cy, rGap, gapArc.startDeg + 1, gapArc.endDeg - 1)}"
                fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-dasharray="3 3" stroke-opacity="0.72" stroke-linecap="round"/>
          ${gapArc.spanDeg >= 20 ? `
            <rect x="${(badgePt.x - 22).toFixed(1)}" y="${(badgePt.y - 8).toFixed(1)}" width="44" height="15" rx="7.5"
                  fill="var(--surface)" stroke="var(--accent)" stroke-opacity="0.6" stroke-width="1"/>
            <text x="${badgePt.x.toFixed(1)}" y="${(badgePt.y + 2.8).toFixed(1)}" text-anchor="middle" class="yd-secto-gap-lbl">${esc(gapTxt)}</text>
          ` : ''}
        </g>
      `;
    }
  }

  // Polished Sectors with rounded corners, elapsed-vs-remaining split, upright radial labels & collision-safe edge times
  const usedEdgeDegs = [];
  const sectorsSvg = visibleSectors.map((s) => {
    const rSIn = hasOverlap ? (s.lane === 0 ? rInner + 26 : rInner + 1) : (rInner + 2);
    const rSOut = hasOverlap ? (s.lane === 0 ? rOuter : rInner + 24) : (rOuter - 1);
    const padDeg = Math.min(0.75, s.spanDeg * 0.08);
    const sd = s.startDeg + padDeg;
    const ed = s.endDeg - padDeg;
    const fullPath = sectoRoundedPath(cx, cy, rSIn, rSOut, sd, ed, cornerR);

    const durMins = s.endMins - s.startMins;
    const baseOpacity = s.cancelledToday ? 0.20 : (s.isPast ? 0.34 : (s.isNow ? 0.92 : (s.kind === 'block' ? 0.80 : 0.86)));

    // Active ongoing block: split Elapsed (dimmed) vs Remaining (vivid + outer accent rim)!
    let activeSplitSvg = '';
    if (s.isNow && refMins > s.cs && refMins < s.ce) {
      const elapsedArc = sectoMapToArc(s.cs, refMins, dialMode, winStart, winEnd);
      const remainArc = sectoMapToArc(refMins, s.ce, dialMode, winStart, winEnd);
      if (elapsedArc && remainArc) {
        const dEl = sectoRoundedPath(cx, cy, rSIn, rSOut, elapsedArc.startDeg + padDeg, elapsedArc.endDeg, Math.min(3.5, cornerR));
        const dRem = sectoRoundedPath(cx, cy, rSIn, rSOut, remainArc.startDeg, remainArc.endDeg - padDeg, cornerR);
        const remRim = sectoArcPath(cx, cy, rSOut + 2.5, remainArc.startDeg, remainArc.endDeg - padDeg);
        activeSplitSvg = `
          <path d="${dEl}" fill="${esc(s.color || 'var(--accent)')}" fill-opacity="0.30" stroke="var(--surface)" stroke-width="1"/>
          <path d="${dEl}" fill="url(#yd-secto-elapsed)" pointer-events="none"/>
          <path d="${dRem}" fill="${esc(s.color || 'var(--accent)')}" fill-opacity="0.93"
                stroke="${s.isSelected ? 'var(--ink)' : 'var(--surface)'}" stroke-width="${s.isSelected ? 2 : 1.3}"/>
          <path d="${remRim}" fill="none" stroke="${esc(s.color || 'var(--accent)')}" stroke-width="2.6" stroke-linecap="round"/>
        `;
      }
    }

    const baseFillSvg = activeSplitSvg || `
      <path d="${fullPath}" fill="${esc(s.color || 'var(--accent)')}" fill-opacity="${baseOpacity}"
            stroke="${s.isSelected ? 'var(--ink)' : (s.isNow ? 'var(--ink)' : 'var(--surface)')}"
            stroke-width="${s.isSelected ? 2.2 : (s.isNow ? 1.8 : 1.4)}"
            ${s.cancelledToday ? 'stroke-dasharray="3 2"' : ''}/>
      <path d="${fullPath}" fill="url(#yd-secto-sheen)" pointer-events="none"/>
    `;

    // Upright radial text centered inside the sector!
    const midDeg = (sd + ed) / 2;
    const midNorm = sectoNormDeg(midDeg);
    const rLabel = (rSIn + rSOut) / 2;
    const lblPt = sectoPolarPt(cx, cy, rLabel, midDeg);
    const radialRot = midNorm >= 180 ? (midNorm + 90) : (midNorm - 90);
    const showTitle = s.spanDeg >= 16 && (rSOut - rSIn) >= 20;
    const showSubDur = s.spanDeg >= 30 && (rSOut - rSIn) >= 42;
    const shortTxt = s.kind === 'class' ? s.shortLabel : s.shortLabel.slice(0, 10);

    // Subtle start-time edge tick label if enough angular clearance
    let edgeLblSvg = '';
    const sNorm = sectoNormDeg(s.startDeg);
    const tooClose = usedEdgeDegs.some((d) => {
      const diff = Math.abs(d - sNorm);
      return Math.min(diff, 360 - diff) < 20;
    });
    if (!tooClose && s.spanDeg >= 18 && s.lane === 0 && !s.cancelledToday) {
      usedEdgeDegs.push(sNorm);
      const edgePt = sectoPolarPt(cx, cy, rOuter + 4, s.startDeg);
      edgeLblSvg = `<circle cx="${edgePt.x.toFixed(1)}" cy="${edgePt.y.toFixed(1)}" r="2.2" fill="${esc(s.color || 'var(--accent)')}" stroke="var(--surface)" stroke-width="0.9" pointer-events="none"/>`;
    }

    const resizeKnobSvg = (s.isSelected && s.kind === 'block') ? (() => {
      const kPt = sectoPolarPt(cx, cy, (rSIn + rSOut) / 2, ed);
      return `
        <g id="yd-secto-resize-knob" class="yd-secto-resize-knob"
           data-block-id="${esc(s.id)}"
           data-start-mins="${s.startMins}"
           data-end-mins="${s.endMins}"
           data-r="${((rSIn + rSOut) / 2).toFixed(1)}"
           role="slider" aria-label="Drag to resize ${esc(s.displayTitle)} end time">
          <title>Drag to resize end time (snaps every 15m)</title>
          <circle cx="${kPt.x.toFixed(1)}" cy="${kPt.y.toFixed(1)}" r="12" fill="transparent"/>
          <circle cx="${kPt.x.toFixed(1)}" cy="${kPt.y.toFixed(1)}" r="6.8" fill="var(--surface)" stroke="${esc(s.color || 'var(--accent)')}" stroke-width="2.4"/>
          <circle cx="${kPt.x.toFixed(1)}" cy="${kPt.y.toFixed(1)}" r="2.6" fill="${esc(s.color || 'var(--accent)')}"/>
        </g>
      `;
    })() : '';

    return `
      <g class="yd-secto-slice ${s.isNow ? 'is-now' : ''} ${s.isSelected ? 'is-selected' : ''}"
         data-action="secto-select" data-kind="${esc(s.kind)}" data-id="${esc(s.id)}"
         data-start-mins="${s.startMins}" data-end-mins="${s.endMins}" role="button" tabindex="0">
        <title>${esc(s.kind === 'class' ? `${s.code} — ${s.displayTitle}` : s.displayTitle)} (${sectoFmt12(s.startMins)}–${sectoFmt12(s.endMins)}, ${sectoFmtDur(durMins)})</title>
        ${baseFillSvg}
        ${edgeLblSvg}
        ${showTitle ? `
          <g transform="translate(${lblPt.x.toFixed(1)},${lblPt.y.toFixed(1)}) rotate(${radialRot.toFixed(1)})" pointer-events="none">
            <text x="0" y="${showSubDur ? '-1.5' : '3'}" text-anchor="middle" class="yd-secto-slice-lbl">${esc(shortTxt)}</text>
            ${showSubDur ? `<text x="0" y="9" text-anchor="middle" class="yd-secto-slice-dur">${esc(sectoFmtDur(durMins))}</text>` : ''}
          </g>
        ` : ''}
        ${resizeKnobSvg}
      </g>
    `;
  }).join('');

  // Timed reminder diamond pins around the outer ring
  const remsSvg = remMarkers.map((r) => {
    const pt = sectoPolarPt(cx, cy, rOuter + 5.5, r.deg);
    return `
      <g>
        <title>Reminder ${esc(r.time)}: ${esc(r.title)}</title>
        <rect x="${(pt.x - 3.6).toFixed(1)}" y="${(pt.y - 3.6).toFixed(1)}" width="7.2" height="7.2" rx="1.5"
              transform="rotate(45 ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})"
              fill="var(--accent)" stroke="var(--surface)" stroke-width="1.3"/>
      </g>
    `;
  }).join('');

  // Dual Watch Hands (ALWAYS mounted so 60fps drag-scrubbing appears instantly on any day!)
  const handVisible = showRefHand && (dialMode === 'live' || (refMins >= winStart && refMins < winEnd));
  const hourDeg = dialMode === 'live'
    ? sectoNormDeg((refMins / 720) * 360)
    : ((refMins - winStart) / Math.max(1, winEnd - winStart)) * 360;
  const minDeg = (refMins % 60) * 6;
  const secDeg = realSecs * 6;

  const handsSvg = `
    <g id="yd-secto-hands" class="yd-secto-hands ${isScrubbing ? 'is-scrub' : ''}" style="${handVisible ? '' : 'display:none;'}" pointer-events="none">
      <g id="yd-secto-hand-min" transform="rotate(${minDeg.toFixed(2)} ${cx} ${cy})" style="${is24 ? 'display:none;' : ''}">
        <line x1="${cx}" y1="${cy - rHub + 3}" x2="${cx}" y2="${cy - rTickIn + 1}" class="yd-secto-min-hand"/>
      </g>
      <g id="yd-secto-hand-hour" transform="rotate(${hourDeg.toFixed(2)} ${cx} ${cy})">
        <polygon points="${cx - 2.6},${cy - rHub + 3} ${cx + 2.6},${cy - rHub + 3} ${cx + 1.1},${cy - rOuter - 2} ${cx - 1.1},${cy - rOuter - 2}"
                 class="yd-secto-hour-hand"/>
        <circle cx="${cx}" cy="${cy - rOuter - 2}" r="7.5" class="yd-secto-hand-halo"/>
        <circle cx="${cx}" cy="${cy - rOuter - 2}" r="3.8" class="yd-secto-hand-dot"/>
      </g>
      <g id="yd-secto-hand-sec" transform="rotate(${secDeg.toFixed(1)} ${cx} ${cy})" style="${!isScrubbing && isToday ? '' : 'display:none;'}">
        <line x1="${cx}" y1="${cy - rHub + 2}" x2="${cx}" y2="${cy - rTickOut + 2}" class="yd-secto-sec-hand"/>
      </g>
    </g>
  `;

  // Center Hub Live Progress Ring + Digital Readout
  let hubProgressPct = 0;
  let hubRingTone = 'var(--border)';
  if (activeNowItem) {
    const total = Math.max(1, activeNowItem.endMins - activeNowItem.startMins);
    hubProgressPct = Math.max(2, Math.min(100, ((refMins - activeNowItem.startMins) / total) * 100));
    hubRingTone = activeNowItem.color || 'var(--accent)';
  } else if (nextUpItem && showRefHand) {
    const gap = nextUpItem.startMins - refMins;
    hubProgressPct = gap <= 120 ? Math.max(6, Math.min(100, ((120 - gap) / 120) * 100)) : 0;
    hubRingTone = 'var(--accent)';
  }
  const hubCirc = 2 * Math.PI * (rHub - 2.5);
  const hubDashOffset = hubCirc * (1 - hubProgressPct / 100);

  const hubTopTag = isScrubbing
    ? 'PREVIEW'
    : (isToday ? (activeNowItem ? 'IN BLOCK' : 'LIVE') : 'DAY VIEW');
  const hubTimeStr = showRefHand ? sectoFmtShortClock(refMins) : activeDay.toUpperCase();
  const hubAmPm = showRefHand ? (refMins < 720 ? 'AM' : 'PM') : '';
  const hubSecStr = (!isScrubbing && isToday) ? `:${String(realSecs).padStart(2, '0')}` : '';
  const hubSubStr = showRefHand
    ? (activeNowItem
        ? `${sectoFmtDur(activeNowItem.endMins - refMins)} LEFT`
        : (nextUpItem
            ? `IN ${sectoFmtDur(nextUpItem.startMins - refMins)}`
            : (activeItems.length ? 'ALL DONE' : 'OPEN DAY')))
    : `${activeItems.length} ${activeItems.length === 1 ? 'BLOCK' : 'BLOCKS'}`;

  // Counts for mode chips
  const amCount = activeItems.filter((c) => c.startMins < 720).length;
  const pmCount = activeItems.filter((c) => c.endMins > 720).length;

  // Subtitle summary line
  let statusLine = '';
  if (isScrubbing) {
    if (activeNowItem) {
      statusLine = `Scrubbed to <strong>${sectoFmt12(refMins)}</strong> · inside <strong>${esc(activeNowItem.kind === 'class' ? activeNowItem.code : activeNowItem.displayTitle)}</strong> (${sectoFmtDur(activeNowItem.endMins - refMins)} left)`;
    } else if (nextUpItem) {
      statusLine = `Scrubbed to <strong>${sectoFmt12(refMins)}</strong> · free gap (${sectoFmtDur(nextUpItem.startMins - refMins)} until <strong>${esc(nextUpItem.kind === 'class' ? nextUpItem.code : nextUpItem.displayTitle)}</strong>)`;
    } else {
      statusLine = `Scrubbed to <strong>${sectoFmt12(refMins)}</strong> · open evening ahead`;
    }
  } else if (activeNowItem) {
    const pctDone = Math.round(((refMins - activeNowItem.startMins) / Math.max(1, activeNowItem.endMins - activeNowItem.startMins)) * 100);
    statusLine = `Now in <strong>${esc(activeNowItem.kind === 'class' ? activeNowItem.code : activeNowItem.displayTitle)}</strong> · ${sectoFmtDur(activeNowItem.endMins - refMins)} left (${pctDone}%)`;
  } else if (nextUpItem) {
    const isClass = nextUpItem.kind === 'class';
    const lead = isClass && bufferMins > 0
      ? (nextUpItem.mode === 'Online' || nextUpItem.mode === 'Async' ? Math.min(15, bufferMins) : bufferMins)
      : 0;
    statusLine = `Next: <strong>${esc(isClass ? nextUpItem.code : nextUpItem.displayTitle)}</strong> in ${sectoFmtDur(nextUpItem.startMins - refMins)}${lead > 0 ? ` · ${nextUpItem.mode === 'Online' ? 'Prep' : 'Leave'} ${sectoFmt12(nextUpItem.startMins - lead)}` : ''}`;
  } else {
    statusLine = activeItems.length
      ? `${activeItems.length} scheduled blocks · ${sectoFmtDur(totalBusyMins)} busy on ${esc(activeDay)}`
      : `Open canvas on ${esc(activeDay)} — add a study or routine block!`;
  }

  // In-place Selected Sector Inspector HTML
  let inspectorHtml = '';
  if (selectedItem) {
    const dur = selectedItem.endMins - selectedItem.startMins;
    const isClass = selectedItem.kind === 'class';
    const isNow = showRefHand && !selectedItem.cancelledToday && refMins >= selectedItem.startMins && refMins < selectedItem.endMins;
    const isFuture = showRefHand && selectedItem.startMins > refMins;
    const lead = isClass && bufferMins > 0 && !selectedItem.cancelledToday
      ? (selectedItem.mode === 'Online' || selectedItem.mode === 'Async' ? Math.min(15, bufferMins) : bufferMins)
      : 0;
    const pct = isNow
      ? Math.round(((refMins - selectedItem.startMins) / Math.max(1, dur)) * 100)
      : (showRefHand && refMins >= selectedItem.endMins ? 100 : 0);

    inspectorHtml = `
      <div class="yd-secto-inspector" style="--insp-c:${esc(selectedItem.color || 'var(--accent)')};">
        <div class="yd-card-head" style="margin-bottom:4px;">
          <div class="yd-row-gap" style="min-width:0;">
            <span class="yd-mood-dot" style="background:${esc(selectedItem.color || 'var(--accent)')};width:10px;height:10px;"></span>
            <span class="yd-label yd-accent-text">${esc(isClass ? selectedItem.code : selectedItem.tagLabel.toUpperCase())}</span>
            <span class="yd-tag-mini">${sectoFmtDur(dur)}</span>
          </div>
          <button type="button" class="yd-icon-btn yd-icon-btn-sm" data-action="secto-clear-select" aria-label="Close sector inspector">×</button>
        </div>
        <div class="yd-due-title">${esc(selectedItem.displayTitle)}</div>
        <div class="yd-caption yd-muted yd-mono" style="margin-top:2px;">
          ${sectoFmt12(selectedItem.startMins)} – ${sectoFmt12(selectedItem.endMins)}${lead > 0 ? ` · ${selectedItem.mode === 'Online' ? 'Prep' : 'Leave'} ${sectoFmt12(selectedItem.startMins - lead)}` : ''}
        </div>
        ${selectedItem.room || selectedItem.prof || selectedItem.note ? `
          <div class="yd-caption yd-muted" style="margin-top:3px;">
            ${esc([selectedItem.room, selectedItem.prof, selectedItem.note].filter(Boolean).join(' · '))}
          </div>
        ` : ''}
        ${isNow ? `
          <div class="yd-progress-track" style="margin:6px 0 4px;">
            <div class="yd-progress-fill" style="width:${pct}%;background:${esc(selectedItem.color || 'var(--accent)')};"></div>
          </div>
          <div class="yd-caption yd-good">${sectoFmtDur(selectedItem.endMins - refMins)} remaining (${pct}% elapsed)</div>
        ` : (isFuture ? `<div class="yd-caption yd-accent-text" style="margin-top:3px;">Starts in ${sectoFmtDur(selectedItem.startMins - refMins)}</div>` : '')}
        <div class="yd-row-gap yd-wrap" style="margin-top:8px;">
          ${selectedItem.kind === 'block' ? `
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="nudge-block" data-id="${esc(selectedItem.id)}" data-delta="-15" title="Shorten by 15 mins">−15m</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="nudge-block" data-id="${esc(selectedItem.id)}" data-delta="15" title="Extend by 15 mins">+15m</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-block" data-id="${esc(selectedItem.id)}">Edit</button>
            <button type="button" class="yd-btn yd-btn-bad yd-btn-xs" data-action="delete-block" data-id="${esc(selectedItem.id)}">Delete</button>
          ` : (isClass ? `
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-class-sheet" data-id="${esc(selectedItem.id)}">Edit Class</button>
          ` : `
            <button type="button" class="yd-btn yd-btn-bad yd-btn-xs" data-action="delete-gcal-event" data-id="${esc(selectedItem.id)}">Hide Event</button>
          `)}
          ${selectedItem.kind !== 'gcal' ? `
            <a class="yd-btn yd-btn-ghost yd-btn-xs"
               href="${esc(buildGoogleCalendarTemplateUrl({
                 title: isClass ? `${selectedItem.code} — ${selectedItem.displayTitle}` : selectedItem.displayTitle,
                 date: displayedDateISO,
                 start: selectedItem.start,
                 end: selectedItem.end,
                 location: selectedItem.room || '',
                 details: selectedItem.note || '',
               }))}"
               target="_blank" rel="noopener">+ GCal ↗</a>
          ` : ''}
          <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="start-timer" data-mins="${Math.max(5, Math.min(90, dur))}" data-label="${esc(isClass ? selectedItem.code : selectedItem.displayTitle)}">Focus ${Math.min(90, dur)}m</button>
        </div>
      </div>
    `;
  }

  // Chronological side timeline with free-gap rows
  const timelineRowsHtml = [];
  let prevEnd = null;
  for (const item of allItems) {
    if (prevEnd !== null && item.startMins - prevEnd >= 15) {
      const gapLen = item.startMins - prevEnd;
      timelineRowsHtml.push(`
        <div class="yd-secto-gap-row">
          <span class="yd-caption yd-muted yd-mono">${sectoFmtDur(gapLen)} free gap (${sectoFmt12(prevEnd)}–${sectoFmt12(item.startMins)})</span>
          <button type="button" class="yd-link-btn yd-accent-text" data-action="open-add-block" data-day="${esc(activeDay)}" data-start="${sectoFmtHHMM(prevEnd)}" data-end="${sectoFmtHHMM(item.startMins)}">+ Fill</button>
        </div>
      `);
    }
    const isNow = showRefHand && !item.cancelledToday && refMins >= item.startMins && refMins < item.endMins;
    const isPast = showRefHand && refMins >= item.endMins;
    const isClass = item.kind === 'class';
    const isGcal = item.kind === 'gcal';
    const lead = isClass && bufferMins > 0 && !item.cancelledToday
      ? (item.mode === 'Online' || item.mode === 'Async' ? Math.min(15, bufferMins) : bufferMins)
      : 0;
    const rowAction = isClass ? 'open-class-sheet' : (isGcal ? 'secto-select' : 'edit-block');

    timelineRowsHtml.push(`
      <button type="button"
              class="yd-secto-row ${isNow ? 'is-now' : ''} ${isPast ? 'is-past' : ''} ${ui.sectoSelectedId === item.id ? 'is-selected' : ''}"
              data-action="${rowAction}" data-id="${esc(item.id)}">
        <span class="yd-secto-swatch" style="background:${esc(item.color || 'var(--accent)')}"></span>
        <div class="yd-grow" style="text-align:left;min-width:0;">
          <div class="yd-secto-row-title yd-ellipsis">
            ${esc(isClass ? item.code : item.displayTitle)}
            <span class="yd-muted" style="font-weight:500;">· ${esc(isClass ? (item.room || item.mode) : item.tagLabel)}</span>
          </div>
          <div class="yd-caption yd-muted yd-mono">
            ${sectoFmt12(item.startMins)} – ${sectoFmt12(item.endMins)} (${sectoFmtDur(item.endMins - item.startMins)})${lead > 0 ? ` · ${item.mode === 'Online' ? 'Prep' : 'Leave'} ${sectoFmt12(item.startMins - lead)}` : ''}
          </div>
        </div>
        ${isNow
          ? '<span class="yd-pill yd-pill-good">NOW</span>'
          : (item.cancelledToday
              ? '<span class="yd-tag-mini">VACANT</span>'
              : (isGcal
                  ? '<span class="yd-tag-mini is-gcal">GCAL</span>'
                  : (!isClass ? '<span class="yd-tag-mini">BLOCK</span>' : '')))}
      </button>
    `);
    if (!item.cancelledToday) prevEnd = Math.max(prevEnd ?? item.endMins, item.endMins);
  }

  const nextBlockStartDefault = isScrubbing
    ? sectoFmtHHMM(Math.floor(refMins / 15) * 15)
    : sectoFmtHHMM(Math.ceil((realNowMins + 15) / 15) * 15);
  const busyPct = Math.min(100, Math.round((totalBusyMins / (16 * 60)) * 100));
  const totalGcalCount = (state.academics?.gcalEvents || []).length;

  return `
    <section class="yd-card yd-notch yd-secto-card">
      <div class="yd-secto-head">
        <div class="yd-secto-head-info">
          <div class="yd-label yd-accent-text">SECTOGRAPH · CHRONOGRAPH DAY PLANNER</div>
          <div class="yd-caption yd-muted" id="yd-secto-status">${statusLine}</div>
        </div>
        <div class="yd-secto-modes">
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === 'live' ? 'is-active' : ''}" data-action="secto-mode" data-mode="live" title="Rolling 12-hour analog clock (1h past + 11h ahead)">12h Live</button>
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === 'am' ? 'is-active' : ''}" data-action="secto-mode" data-mode="am">AM${amCount ? ` (${amCount})` : ''}</button>
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === 'pm' ? 'is-active' : ''}" data-action="secto-mode" data-mode="pm">PM${pmCount ? ` (${pmCount})` : ''}</button>
          <button type="button" class="yd-chip yd-chip-xs ${dialMode === '24h' ? 'is-active' : ''}" data-action="secto-mode" data-mode="24h">24h</button>
          <button type="button" class="yd-chip yd-chip-xs ${bufferMins > 0 ? 'is-active' : ''}" data-action="cycle-commute-buffer" title="Commute / prep buffer before classes (F2F / Online)">
            ${bufferMins > 0 ? `Buffer ${bufferMins}m` : 'Buffer Off'}
          </button>
          <button type="button" class="yd-chip yd-chip-xs" data-action="secto-style" title="Switch sector corner style (Rounded vs Crisp)">
            ${cornerStyle === 'rounded' ? 'Rounded' : 'Crisp'}
          </button>
        </div>
      </div>

      <div class="yd-secto-layout">
        <div class="yd-secto-dial-col">
          <div class="yd-secto-dial-wrap">
            <svg class="yd-secto-svg"
                 id="yd-secto-svg"
                 viewBox="0 0 320 320"
                 data-mode="${esc(dialMode)}"
                 data-active-day="${esc(activeDay)}"
                 data-win-start="${winStart}"
                 data-win-end="${winEnd}"
                 data-ref-mins="${refMins}"
                 data-live="${isToday && !isScrubbing ? 'true' : 'false'}"
                 role="img"
                 aria-label="Sectograph circular schedule clock for ${esc(activeDay)}">
              <defs>
                <radialGradient id="yd-secto-face-grad" cx="50%" cy="45%" r="55%">
                  <stop offset="0%" stop-color="var(--surface)"/>
                  <stop offset="100%" stop-color="var(--surface-2)"/>
                </radialGradient>
                <linearGradient id="yd-secto-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/>
                  <stop offset="55%" stop-color="#ffffff" stop-opacity="0.0"/>
                  <stop offset="100%" stop-color="#000000" stop-opacity="0.14"/>
                </linearGradient>
                <pattern id="yd-secto-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="6" stroke="var(--accent)" stroke-width="2" stroke-opacity="0.38"/>
                </pattern>
                <pattern id="yd-secto-elapsed" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <line x1="0" y1="0" x2="0" y2="5" stroke="#000000" stroke-width="1.6" stroke-opacity="0.22"/>
                </pattern>
              </defs>

              <!-- Outer Machined Bezel & Ambient Day/Night Horizon -->
              <circle cx="${cx}" cy="${cy}" r="${rBezel + 4}" class="yd-secto-bezel-bg"/>
              ${horizonArcSvg}

              <!-- Main Clock Face & Subtle Concentric Guide Tracks -->
              <circle cx="${cx}" cy="${cy}" r="${rOuter + 2}" fill="url(#yd-secto-face-grad)" stroke="var(--border)" stroke-width="1.3"/>
              <circle cx="${cx}" cy="${cy}" r="${rInner + 20}" class="yd-secto-ring-mid"/>
              <circle cx="${cx}" cy="${cy}" r="${rInner + 42}" class="yd-secto-ring-mid"/>

              <!-- 60 Precision Chronograph Ticks & Hour Numerals -->
              ${ticksSvg}

              <!-- Rolling 12h Past-Hour Trail, Commute Buffers, Free-Gap Countdown, Sectors & Reminder Pins -->
              ${livePastTrailSvg}
              ${buffersSvg}
              ${nextGapArcSvg}
              ${sectorsSvg}
              ${remsSvg}

              <!-- Authentic Analog Hour, Minute & Live Sweeping Second Hands -->
              ${handsSvg}

              <!-- Center Watch Hub with Live Event Progress Ring (Click to Snap Back to Live Now) -->
              <g class="yd-secto-hub-group" data-action="secto-scrub" data-delta="0" role="button" tabindex="0">
                <title>${isScrubbing ? 'Click to return to live time' : 'Drag anywhere on the clock face to preview any time of day'}</title>
                <circle cx="${cx}" cy="${cy}" r="${rHub}" class="yd-secto-hub"/>
                <circle cx="${cx}" cy="${cy}" r="${rHub - 2.5}" fill="none" stroke="var(--border)" stroke-width="2.6" stroke-opacity="0.5"/>
                ${hubProgressPct > 0 ? `
                  <circle cx="${cx}" cy="${cy}" r="${rHub - 2.5}" fill="none"
                          stroke="${esc(hubRingTone)}" stroke-width="2.8" stroke-linecap="round"
                          stroke-dasharray="${hubCirc.toFixed(1)}" stroke-dashoffset="${hubDashOffset.toFixed(1)}"
                          transform="rotate(-90 ${cx} ${cy})"/>
                ` : ''}
                <text x="${cx}" y="${cy - 17}" text-anchor="middle" id="yd-secto-hub-tag" class="yd-secto-hub-tag ${isScrubbing ? 'is-scrub' : ''}">${esc(hubTopTag)}</text>
                <text x="${cx}" y="${cy + 3}" text-anchor="middle" class="yd-secto-hub-time" id="yd-secto-hub-time">${esc(hubTimeStr)}</text>
                <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="yd-secto-hub-ampm" id="yd-secto-hub-ampm" style="${showRefHand ? '' : 'display:none;'}">
                  <tspan id="yd-secto-hub-sec">${esc(hubSecStr)}</tspan><tspan id="yd-secto-hub-meridiem">${hubSecStr ? ' ' : ''}${esc(hubAmPm)}</tspan>
                </text>
                <text x="${cx}" y="${cy + 27}" text-anchor="middle" id="yd-secto-hub-sub" class="yd-secto-hub-sub">${esc(hubSubStr)}</text>
              </g>
            </svg>
          </div>

          <!-- Interactive Hour-Hand Time Scrubber -->
          <div class="yd-secto-scrub-bar" aria-label="Time-travel hour hand controls">
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="secto-scrub" data-delta="-60" title="Step back 1 hour">−1h</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="secto-scrub" data-delta="-15" title="Step back 15 mins">−15m</button>
            <button type="button" class="yd-btn ${isScrubbing ? 'yd-btn-accent' : 'yd-btn-ghost'} yd-btn-xs" data-action="secto-scrub" data-delta="0" title="Return to live current time">
              ${isScrubbing ? '↺ Now' : '● Live'}
            </button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="secto-scrub" data-delta="15" title="Preview 15 mins ahead">+15m</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="secto-scrub" data-delta="60" title="Preview 1 hour ahead">+1h</button>
          </div>
          <div class="yd-caption yd-muted" style="text-align:center;font-size:11px;">
            Tap any slice to inspect · drag dial to scrub time
          </div>
        </div>

        <div class="yd-secto-side">
          <div class="yd-secto-days">
            ${SECTO_DAYS.map((d) => {
              const cnt = (state.academics?.schedule || []).filter((c) => c.day === d).length
                + (state.academics?.timeBlocks || []).filter((b) => b.day === d || b.day === 'Daily').length;
              return `
                <button type="button" class="yd-secto-day ${activeDay === d ? 'is-active' : ''} ${d === todayName ? 'is-today' : ''}"
                        data-action="secto-day" data-day="${d}">
                  <span>${d.slice(0, 2)}</span>
                  <span class="yd-secto-day-dot ${cnt > 0 ? 'has-items' : ''}"></span>
                </button>
              `;
            }).join('')}
          </div>

          ${inspectorHtml}

          <div class="yd-secto-legend">
            ${timelineRowsHtml.length === 0 ? `
              <div class="yd-caption yd-muted" style="padding:10px 4px;">
                No blocks on ${esc(activeDay)}. Tap <strong>+ Time Block</strong> or <strong>+ Class</strong> to paint your dial!
              </div>
            ` : timelineRowsHtml.join('')}
          </div>

          <div class="yd-secto-balance">
            <div class="yd-card-head" style="margin-bottom:4px;">
              <span class="yd-label yd-muted">DAY BALANCE</span>
              <span class="yd-caption yd-mono yd-muted">${sectoFmtDur(totalBusyMins)} busy · ${sectoFmtDur(wakingFreeMins)} free</span>
            </div>
            <div class="yd-progress-track">
              <div class="yd-progress-fill ${busyPct > 75 ? 'is-warn' : 'is-good'}" style="width:${Math.max(4, busyPct)}%"></div>
            </div>
          </div>

          <div class="yd-row-gap yd-wrap" style="margin-top:4px;">
            <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="open-add-block" data-day="${esc(activeDay)}" data-start="${esc(nextBlockStartDefault)}">
              + Time Block${isScrubbing ? ` (${sectoFmtShortClock(refMins)})` : ''}
            </button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-add-class">+ Class</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="nav" data-tab="desk" data-sub="account">
              ${totalGcalCount ? `Cal (${totalGcalCount})` : 'Calendar .ics'}
            </button>
            <button type="button" class="yd-link-btn yd-muted" data-action="nav" data-tab="schedule">Full Schedule →</button>
          </div>
        </div>
      </div>
    </section>
  `;
}
