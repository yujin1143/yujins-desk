/* ==========================================================================
   Mingming — Shared Helpers & Crisp 14x14 Pixel UI Icons
   ========================================================================== */

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtMoney(amount, currency = '₱') {
  const n = Number(amount) || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}${currency}${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function fmtTime12(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return 'TBA';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${mStr} ${suffix}`;
}

export function todayDayShort() {
  const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[new Date().getDay()];
}

export function pixelIcon(name) {
  const shapes = {
    home: `<rect x="6" y="1" width="2" height="1"/><rect x="4" y="2" width="6" height="1"/><rect x="2" y="3" width="10" height="2"/><rect x="3" y="5" width="8" height="7"/><rect x="6" y="8" width="2" height="4" fill="var(--bg-paper)"/>`,
    acad: `<rect x="2" y="3" width="10" height="2"/><rect x="1" y="4" width="12" height="1"/><rect x="4" y="5" width="6" height="4"/><rect x="11" y="5" width="1" height="5"/><rect x="3" y="10" width="8" height="1"/>`,
    notes: `<rect x="3" y="1" width="8" height="12"/><rect x="5" y="4" width="4" height="1" fill="var(--bg-paper)"/><rect x="5" y="6" width="4" height="1" fill="var(--bg-paper)"/><rect x="5" y="8" width="3" height="1" fill="var(--bg-paper)"/>`,
    finance: `<rect x="4" y="2" width="6" height="10"/><rect x="2" y="4" width="10" height="6"/><rect x="6" y="4" width="2" height="6" fill="var(--bg-paper)"/>`,
    health: `<rect x="3" y="3" width="3" height="2"/><rect x="8" y="3" width="3" height="2"/><rect x="2" y="5" width="10" height="3"/><rect x="3" y="8" width="8" height="2"/><rect x="5" y="10" width="4" height="2"/><rect x="6" y="12" width="2" height="1"/>`,
    ai: `<rect x="6" y="1" width="2" height="3"/><rect x="6" y="10" width="2" height="3"/><rect x="1" y="6" width="3" height="2"/><rect x="10" y="6" width="3" height="2"/><rect x="4" y="4" width="6" height="6"/><rect x="6" y="6" width="2" height="2" fill="var(--bg-paper)"/>`,
    sound: `<rect x="2" y="5" width="3" height="4"/><rect x="5" y="3" width="2" height="8"/><rect x="9" y="4" width="1" height="6"/><rect x="11" y="2" width="1" height="10"/>`,
    mute: `<rect x="2" y="5" width="3" height="4"/><rect x="5" y="3" width="2" height="8"/><rect x="9" y="5" width="4" height="1"/><rect x="9" y="8" width="4" height="1"/>`,
    fish: `<rect x="4" y="5" width="6" height="4"/><rect x="3" y="6" width="8" height="2"/><rect x="10" y="4" width="2" height="6"/><rect x="5" y="6" width="1" height="1" fill="var(--bg-paper)"/>`,
    clock: `<rect x="4" y="2" width="6" height="10"/><rect x="2" y="4" width="10" height="6"/><rect x="4" y="4" width="6" height="6" fill="var(--bg-paper)"/><rect x="6" y="4" width="1" height="3"/><rect x="6" y="7" width="3" height="1"/>`,
    cloud: `<rect x="5" y="3" width="4" height="2"/><rect x="3" y="5" width="8" height="2"/><rect x="2" y="6" width="10" height="4"/><rect x="4" y="10" width="6" height="1"/>`,
    gear: `<rect x="6" y="1" width="2" height="2"/><rect x="6" y="11" width="2" height="2"/><rect x="1" y="6" width="2" height="2"/><rect x="11" y="6" width="2" height="2"/><rect x="3" y="3" width="2" height="2"/><rect x="9" y="3" width="2" height="2"/><rect x="3" y="9" width="2" height="2"/><rect x="9" y="9" width="2" height="2"/><rect x="4" y="4" width="6" height="6"/><rect x="6" y="6" width="2" height="2" fill="var(--bg-paper)"/>`,
  };
  return `<svg width="15" height="15" viewBox="0 0 14 14" shape-rendering="crispEdges" fill="currentColor" style="flex-shrink:0" aria-hidden="true">${shapes[name] || shapes.home}</svg>`;
}
