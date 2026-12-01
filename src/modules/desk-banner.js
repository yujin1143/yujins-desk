/* ==========================================================================
   YUJIN's Desk v5.1 — Live 60fps Interactive Rust Pixel-Art Desk Stage
   Each desk visually reflects your live data and real Time-of-Day lighting!
   ========================================================================== */

import { esc } from '../core/utils.js';
import { DESK_SECTIONS, pixelIcon } from '../core/pixel-art.js';

export const TIME_PHASES = [
  { id: 'morning',  idx: 0, label: 'Morning Sunlight', icon: 'sun' },
  { id: 'noon',     idx: 1, label: 'Noon Daylight',    icon: 'sun' },
  { id: 'sunset',   idx: 2, label: 'Golden Sunset',    icon: 'sun' },
  { id: 'midnight', idx: 3, label: 'Midnight',         icon: 'moon' },
];

export function resolveTimePhase(override = 'auto', hour = new Date().getHours()) {
  if (override && override !== 'auto') {
    const found = TIME_PHASES.find((p) => p.id === override);
    if (found) return found;
  }
  if (hour >= 5 && hour <= 10) return TIME_PHASES[0];
  if (hour >= 11 && hour <= 15) return TIME_PHASES[1];
  if (hour >= 16 && hour <= 18) return TIME_PHASES[2];
  return TIME_PHASES[3];
}

export function renderDeskBanner(
  sectionId,
  {
    badgeText = '',
    metricPct = 55,
    itemCount = 3,
    accentCount = 1,
    trendPacked = 0x3C4B5A64,
    timeOverride = 'auto',
  } = {},
) {
  const sec = DESK_SECTIONS.find((s) => s.id === sectionId) || DESK_SECTIONS[0];
  const tod = resolveTimePhase(timeOverride);
  return `
    <div class="yd-desk-stage yd-notch"
         data-scene-id="${sec.sceneId}"
         data-section="${esc(sec.id)}"
         data-metric-pct="${Math.round(metricPct)}"
         data-item-count="${Math.round(itemCount)}"
         data-accent-count="${Math.round(accentCount)}"
         data-trend-packed="${trendPacked >>> 0}"
         title="${esc(sec.tapHint)}">
      <canvas id="yd-desk-canvas" class="yd-desk-canvas" width="224" height="68" aria-label="${esc(sec.placeName)} interactive pixel desk"></canvas>
      <div class="yd-desk-bar">
        <div class="yd-desk-bar-left">
          <span class="yd-accent-text">${pixelIcon(sec.icon, 14)}</span>
          <span class="yd-label yd-desk-place-name">${esc(sec.placeName)}</span>
        </div>
        <div class="yd-desk-bar-right">
          ${badgeText ? `<span class="yd-label yd-accent-text yd-desk-badge">${esc(badgeText)}</span>` : ''}
          <button type="button" class="yd-tod-chip" data-action="cycle-tod" title="Click to switch desk time lighting">
            ${pixelIcon(tod.icon, 12)}
            <span>${esc(tod.label)}</span>
          </button>
        </div>
      </div>
      <div class="yd-desk-tip-line yd-caption yd-muted">${esc(sec.tapHint)}</div>
    </div>
  `;
}
