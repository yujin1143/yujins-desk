/* ==========================================================================
   YUJIN's Desk v5 — Live 60fps Rust/WASM Pixel-Art Desk Stage Banner
   Every section renders its own distinct interactive pixel-art desk/place!
   ========================================================================== */

import { esc } from '../core/utils.js';
import { DESK_SECTIONS, pixelIcon } from '../core/pixel-art.js';

export function renderDeskBanner(sectionId, { badgeText = '', metricPct = 55 } = {}) {
  const sec = DESK_SECTIONS.find((s) => s.id === sectionId) || DESK_SECTIONS[0];
  return `
    <div class="yd-desk-stage yd-notch" data-scene-id="${sec.sceneId}" data-metric-pct="${Math.round(metricPct)}" title="Tap your desk to interact">
      <canvas id="yd-desk-canvas" class="yd-desk-canvas" width="224" height="68" aria-label="${esc(sec.placeName)} pixel scene"></canvas>
      <div class="yd-desk-overlay">
        <div class="yd-desk-place-chip">
          ${pixelIcon(sec.icon, 14)}
          <span class="yd-label">${esc(sec.placeName)}</span>
        </div>
        ${badgeText ? `<span class="yd-desk-metric-chip yd-label">${esc(badgeText)}</span>` : `<span class="yd-desk-hint-chip yd-label">${esc(sec.placeHint)}</span>`}
      </div>
    </div>
  `;
}
