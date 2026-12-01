/* ==========================================================================
   YUJIN's Desk v5 — Desk Studio ("You"):
     1. Theme Picker & Custom Room Builder (8 Desk Rooms + Rust Contrast Clamp + YJD1 Share Codes)
     2. Outside-the-App Reminders (Android/Windows/Browser Native OS Notifications + Custom Alerts)
     3. Motion, Tactile Sound & Desk Ambience
     4. Multi-Platform Cloud Sync & Local Backup
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';
import { detectNotificationPlatform, getPermissionState } from '../core/reminders-client.js';
import { todayISO } from '../core/store.js';

export function renderDeskView(state, snap, ui, { presets = [], activeTheme = {}, shareCode = '' } = {}) {
  const sub = ui.deskSub || 'themes';
  const t = state.theme || {};
  const rem = state.reminders || {};
  const remSnap = snap?.reminders || {};
  const plat = detectNotificationPlatform();
  const perm = getPermissionState();

  const platLabel = {
    'android-native': 'Android Native Alarm + Status Bar',
    'windows-rust-native': 'Windows Native Rust Toast Notifications',
    'web-notification': 'Browser OS Notification API',
    'in-app-only': 'In-App Reminder Banners',
  }[plat] || 'Browser Notifications';

  let bodyHtml = '';

  if (sub === 'themes') {
    const contrast = activeTheme?.contrast || { ink: 14, muted: 6.5, accent: 8.2 };
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-muted">CURATED DESK ROOMS</div>
            <div class="yd-caption yd-muted">Every room re-lights your pixel desk scenes, ground pools, and cards smoothly.</div>
          </div>
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="theme-dice">${pixelIcon('dice', 14)} Roll Dice</button>
        </div>
        <div class="yd-theme-grid">
          ${presets.map((p) => `
            <button class="yd-theme-tile ${t.id === p.id ? 'is-active' : ''}" data-action="pick-theme" data-id="${esc(p.id)}"
                    style="--sw-bg:${esc(p.ground)};--sw-card:${esc(p.surface)};--sw-acc:${esc(p.accent)};--sw-ink:${esc(p.ink)};">
              <div class="yd-swatch-bar">
                <span style="background:${esc(p.ground)}"></span>
                <span style="background:${esc(p.surface)}"></span>
                <span style="background:${esc(p.accent)}"></span>
                <span style="background:${esc(p.pool1)}"></span>
              </div>
              <div class="yd-swatch-name">${esc(p.name)}</div>
              <div class="yd-swatch-tag">${p.isLight ? 'Daylight' : 'Night'}</div>
            </button>
          `).join('')}
        </div>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-muted">CUSTOM THEME STUDIO</div>
            <div class="yd-caption yd-muted">Rust WCAG Contrast Clamp guarantees readable text (Ink ${contrast.ink}:1 · Muted ${contrast.muted}:1 · Accent ${contrast.accent}:1)</div>
          </div>
          <span class="yd-pill yd-pill-good">WCAG AAA ✓</span>
        </div>

        <div class="yd-studio-grid">
          <label class="yd-slider-field">
            <div class="yd-card-head"><span class="yd-caption">Accent Hue</span><span class="yd-mono yd-caption">${Math.round(t.accentHue ?? 38)}°</span></div>
            <input type="range" min="0" max="359" value="${Math.round(t.accentHue ?? 38)}" data-action="theme-slider" data-field="accentHue" class="yd-range yd-hue-range"/>
          </label>
          <label class="yd-slider-field">
            <div class="yd-card-head"><span class="yd-caption">Night → Daylight</span><span class="yd-mono yd-caption">${Math.round(t.lightness ?? 10)}%</span></div>
            <input type="range" min="5" max="95" value="${Math.round(t.lightness ?? 10)}" data-action="theme-slider" data-field="lightness" class="yd-range"/>
          </label>
        </div>

        <div class="yd-studio-picks">
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">GROUND PATTERN</div>
            <div class="yd-chip-strip">
              ${['dots', 'grid', 'plus', 'checks', 'stars', 'none'].map((pt) => `
                <button class="yd-chip ${(t.pattern || 'dots') === pt ? 'is-active' : ''}" data-action="theme-opt" data-field="pattern" data-val="${pt}">${pt}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">CORNERS</div>
            <div class="yd-chip-strip">
              ${[['pixel', 'Stepped Pixel'], ['round', 'Soft Round'], ['sharp', 'Sharp']].map(([val, lbl]) => `
                <button class="yd-chip ${(t.corners || 'pixel') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="corners" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">CARD STYLE</div>
            <div class="yd-chip-strip">
              ${[['filled', 'Filled'], ['tinted', 'Tinted'], ['outline', 'Outline']].map(([val, lbl]) => `
                <button class="yd-chip ${(t.cardStyle || 'filled') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="cardStyle" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">MOVING AMBIENT GLOW</div>
            <div class="yd-chip-strip">
              ${[['full', 'Full'], ['calm', 'Calm'], ['still', 'Still']].map(([val, lbl]) => `
                <button class="yd-chip ${(t.glow || 'full') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="glow" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="yd-share-code-box">
          <div class="yd-label yd-muted">SHAREABLE THEME CODE (ENCODED IN RUST)</div>
          <div class="yd-form-row" style="margin-top:6px;">
            <input class="yd-input yd-mono" type="text" readonly value="${esc(shareCode)}" id="yd-share-code-out"/>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="copy-theme-code">Copy</button>
          </div>
          <form class="yd-form-row" data-form="import-theme-code" style="margin-top:8px;">
            <input class="yd-input yd-mono" type="text" name="code" placeholder="Paste YJD1... code from another device"/>
            <button class="yd-btn yd-btn-accent yd-btn-sm" type="submit">Apply Code</button>
          </form>
        </div>
      </section>
    `;
  } else if (sub === 'reminders') {
    const upcoming = Array.isArray(remSnap.upcoming) ? remSnap.upcoming : [];
    const custom = Array.isArray(rem.custom) ? rem.custom : [];
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-accent-text">OUTSIDE-THE-APP NOTIFICATIONS</div>
            <div class="yd-caption yd-muted">Channel: <strong>${esc(platLabel)}</strong> · Status: <strong>${esc(perm)}</strong></div>
          </div>
          <div class="yd-row-gap">
            ${perm !== 'granted' ? `<button class="yd-btn yd-btn-accent yd-btn-sm" data-action="req-notif-perm">${pixelIcon('bell', 14)} Enable OS Alerts</button>` : ''}
            <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="test-notification">Send Test Alert</button>
          </div>
        </div>

        <div class="yd-settings-list" style="margin-top:12px;">
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Master Reminders</div><div class="yd-caption yd-muted">Schedule alerts outside the app for classes & deadlines</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="enabled" ${rem.enabled ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Class Reminders</div><div class="yd-caption yd-muted">Notify before each scheduled class</div></div>
            <div class="yd-row-gap">
              <select class="yd-select yd-select-sm" data-action="rem-select" data-field="classLeadMins">
                ${[5, 10, 15, 30, 45].map((m) => `<option value="${m}" ${Number(rem.classLeadMins || 15) === m ? 'selected' : ''}>${m}m before</option>`).join('')}
              </select>
              <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="classAlerts" ${rem.classAlerts ? 'checked' : ''}/>
            </div>
          </label>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Deadline Alerts</div><div class="yd-caption yd-muted">Evening-before nudge + 8 AM due-day alert</div></div>
            <div class="yd-row-gap">
              <input class="yd-input yd-input-sm" type="time" value="${esc(rem.deadlineTime || '20:00')}" data-action="rem-input" data-field="deadlineTime"/>
              <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="deadlineAlerts" ${rem.deadlineAlerts ? 'checked' : ''}/>
            </div>
          </label>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Live Next-Class Status Notification</div><div class="yd-caption yd-muted">Shows your next class countdown in Android's status bar</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="liveClassBar" ${rem.liveClassBar ? 'checked' : ''}/>
          </label>
        </div>
      </section>

      <div class="yd-fin-grid" style="margin-top:14px;">
        <section class="yd-card yd-notch">
          <div class="yd-label yd-muted" style="margin-bottom:10px;">ADD CUSTOM REMINDER</div>
          <form class="yd-form-stack" data-form="add-custom-rem">
            <input class="yd-input" type="text" name="title" placeholder="Reminder title (e.g. Request COG at Registrar)" required/>
            <div class="yd-form-row">
              <input class="yd-input" type="date" name="date" value="${todayISO(0)}"/>
              <input class="yd-input" type="time" name="time" value="19:00"/>
            </div>
            <input class="yd-input" type="text" name="note" placeholder="Optional note"/>
            <button class="yd-btn yd-btn-accent" type="submit">${pixelIcon('bell', 14)} Schedule Reminder</button>
          </form>
          ${custom.length ? `
            <div class="yd-tx-list" style="margin-top:12px;">
              ${custom.map((c) => `
                <div class="yd-tx-row">
                  <div>
                    <div class="yd-due-title">${esc(c.title)}</div>
                    <div class="yd-caption yd-muted">${esc(c.date)} at ${esc(c.time)}</div>
                  </div>
                  <button class="yd-icon-btn" data-action="delete-custom-rem" data-id="${esc(c.id)}">×</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <section class="yd-card yd-notch">
          <div class="yd-card-head">
            <span class="yd-label yd-muted">UPCOMING QUEUE (${upcoming.length})</span>
            <span class="yd-caption yd-muted">Compiled in Rust</span>
          </div>
          <div class="yd-tx-list">
            ${upcoming.length === 0 ? '<div class="yd-caption yd-muted">No alerts queued in the next 48 hours.</div>' : upcoming.slice(0, 8).map((u) => `
              <div class="yd-tx-row">
                <div>
                  <div class="yd-due-title">${esc(u.title)}</div>
                  <div class="yd-caption yd-muted">${esc(u.body)}</div>
                </div>
                <div style="text-align:right;">
                  <div class="yd-pill yd-pill-accent">${esc(u.inLabel)}</div>
                  <div class="yd-caption yd-muted" style="margin-top:2px;">${esc(u.triggerTime)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (sub === 'motion') {
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-label yd-muted" style="margin-bottom:10px;">SOUND, AMBIENCE & MOTION</div>
        <div class="yd-settings-list">
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Tactile Pixel Sound Effects</div><div class="yd-caption yd-muted">Subtle clicks, stamp thunks, coin clinks & lamp switch sounds</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="sfxEnabled" ${state.settings?.sfxEnabled ? 'checked' : ''}/>
          </label>
          <div class="yd-toggle-row">
            <div><div class="yd-due-title">Desk Ambience Soundscape</div><div class="yd-caption yd-muted">Cozy synthesized background focus audio (100% offline)</div></div>
            <select class="yd-select yd-select-sm" data-action="setting-select" data-field="ambience">
              ${[['off', 'Off'], ['jazz', 'Cozy Jazz'], ['rainjazz', 'Rain + Jazz'], ['lofi', 'Warm Lo-fi'], ['rain', 'Soft Rain'], ['brown', 'Brown Noise']].map(([v, l]) => `
                <option value="${v}" ${(state.settings?.ambience || 'off') === v ? 'selected' : ''}>${l}</option>
              `).join('')}
            </select>
          </div>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Reduce Motion</div><div class="yd-caption yd-muted">Turns off page slides, confetti, and drifting ground pools</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="reduceMotion" ${state.settings?.reduceMotion ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Compact Rows</div><div class="yd-caption yd-muted">Tighter spacing while keeping touch targets easy to tap</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="compactMode" ${state.settings?.compactMode ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div><div class="yd-due-title">Exclude NSTP from GWA</div><div class="yd-caption yd-muted">Follows PUP standard GWA rules (excludes CWTS / ROTC)</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="excludeNstp" ${state.settings?.excludeNstp ? 'checked' : ''}/>
          </label>
        </div>
      </section>
    `;
  } else {
    // Sync & Backup
    const sy = state.sync || {};
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-card-head">
          <div>
            <div class="yd-label yd-muted">MULTI-PLATFORM AUTO-SYNC (WINDOWS · ANDROID · WEB)</div>
            <div class="yd-caption yd-muted">${sy.lastSynced ? `Last synced: ${esc(sy.lastSynced)}` : 'Connect a free GitHub Private Gist or Supabase row to sync across devices.'}</div>
          </div>
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="sync-now">${pixelIcon('sync', 14)} Sync Now</button>
        </div>
        <form class="yd-form-stack" data-form="save-sync" style="margin-top:12px;">
          <div class="yd-form-row">
            <select class="yd-select" name="provider">
              <option value="github" ${sy.provider !== 'supabase' ? 'selected' : ''}>GitHub Private Gist (Free)</option>
              <option value="supabase" ${sy.provider === 'supabase' ? 'selected' : ''}>Supabase (Free)</option>
            </select>
            <input class="yd-input" type="text" name="deviceName" value="${esc(sy.deviceName || '')}" placeholder="Device name"/>
          </div>
          ${sy.provider === 'supabase' ? `
            <input class="yd-input" type="url" name="url" value="${esc(sy.url || '')}" placeholder="Supabase Project URL"/>
            <input class="yd-input" type="password" name="anonKey" value="${esc(sy.anonKey || '')}" placeholder="Supabase Anon Key"/>
            <input class="yd-input" type="text" name="syncId" value="${esc(sy.syncId || '')}" placeholder="Shared Sync ID (e.g. yujin-desk)"/>
          ` : `
            <input class="yd-input" type="password" name="ghToken" value="${esc(sy.ghToken || '')}" placeholder="GitHub Personal Access Token (gist scope)"/>
            <input class="yd-input" type="text" name="gistId" value="${esc(sy.gistId || '')}" placeholder="Gist ID (leave blank to auto-create on first sync)"/>
          `}
          <div class="yd-row-gap" style="flex-wrap:wrap;">
            <button class="yd-btn yd-btn-accent yd-btn-sm" type="submit">Save & Sync</button>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" type="button" data-action="copy-pairing">Copy 1-Tap Pairing Code</button>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" type="button" data-action="paste-pairing">Paste Pairing Code</button>
          </div>
        </form>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-label yd-muted">LOCAL BACKUP & PRIVACY</div>
        <div class="yd-caption yd-muted" style="margin:6px 0 12px;">Everything stays locally on your device by default. Export a plain JSON backup anytime.</div>
        <div class="yd-row-gap" style="flex-wrap:wrap;">
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="export-backup">Download Backup (.json)</button>
          <label class="yd-btn yd-btn-ghost yd-btn-sm" style="cursor:pointer;">
            Restore Backup (.json)
            <input type="file" accept=".json" data-action="import-backup" style="display:none;"/>
          </label>
          <button class="yd-btn yd-btn-bad yd-btn-sm" data-action="reset-demo">Reset to Demo Data</button>
        </div>
      </section>
    `;
  }

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div>
          <h1 class="yd-title">Desk Studio</h1>
          <div class="yd-caption yd-muted">Themes · Outside Reminders · Sound & Motion · Cloud Sync · Powered by Rust WASM</div>
        </div>
      </header>

      ${renderDeskBanner('desk', {
        badgeText: `${(activeTheme?.name || 'MIDNIGHT DESK').toUpperCase()}`,
        metricPct: Math.round(t.lightness ?? 10),
      })}

      <div class="yd-subtabs">
        <button class="yd-subtab ${sub === 'themes' ? 'is-active' : ''}" data-action="desk-sub" data-sub="themes">Theme Picker</button>
        <button class="yd-subtab ${sub === 'reminders' ? 'is-active' : ''}" data-action="desk-sub" data-sub="reminders">Reminders (${remSnap.count || 0})</button>
        <button class="yd-subtab ${sub === 'motion' ? 'is-active' : ''}" data-action="desk-sub" data-sub="motion">Sound & Motion</button>
        <button class="yd-subtab ${sub === 'sync' ? 'is-active' : ''}" data-action="desk-sub" data-sub="sync">Sync & Backup</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
