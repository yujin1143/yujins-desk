/* ==========================================================================
   YUJIN's Desk v5 — Shared Formatting & Escaping Helpers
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
