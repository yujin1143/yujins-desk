/* ==========================================================================
   YUJIN's Desk v5.6 — You (Account, Sign-In, Preferences & Studio):
     1. Account & Sync (Profile, App Configuration, Google Sign-In, Smart Sync, QR & Data)
     2. Themes & Time-of-Day Ambient Lighting
     3. Zero-Crackle 9-Track Music Jukebox + 6-Color Noise Lab + Sound & Motion
     4. Outside-the-App Reminders (Android, Windows Rust, Browser)
   ========================================================================== */

import { esc } from '../core/utils.js';
import { pixelIcon } from '../core/pixel-art.js';
import { MUSIC_TRACKS, NOISE_COLORS } from '../core/sound.js';
import { renderDeskBanner } from './desk-banner.js';
import { detectNotificationPlatform, getPermissionState } from '../core/reminders-client.js';
import { todayISO } from '../core/store.js';
import { getGoogleSession, getOAuthEnvironmentInfo } from '../core/gcal.js';

export function renderDeskView(state, snap, ui, { presets = [], activeTheme = {}, shareCode = '' } = {}) {
  const rawSub = ui.deskSub || 'account';
  const sub = rawSub === 'sync' ? 'account' : rawSub;
  const t = state.theme || {};
  const rem = state.reminders || {};
  const remSnap = snap?.reminders || {};
  const plat = detectNotificationPlatform();
  const perm = getPermissionState();
  const timeOv = state.settings?.timeOverride || 'auto';
  const curTrack = state.settings?.ambience || 'off';
  const curNoise = state.settings?.noiseColor || 'off';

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
          <div class="yd-grow">
            <div class="yd-label yd-muted">TIME-OF-DAY DESK LIGHTING</div>
            <div class="yd-caption yd-muted">Your window sky, sunlight beams, and lamp shift automatically with real time — or pick a mood.</div>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="toggle-lamp">
            ${pixelIcon('today', 14)} Lamp: ${state.settings?.lampOn === false ? 'Off' : (state.settings?.lampOn === true ? 'On' : 'Auto')}
          </button>
        </div>
        <div class="yd-chip-strip" style="margin-top:10px;margin-bottom:0;">
          ${[
            ['auto', 'Auto (Live Clock)'],
            ['morning', 'Morning Sunlight'],
            ['noon', 'Noon Daylight'],
            ['sunset', 'Golden Sunset'],
            ['midnight', 'Midnight'],
          ].map(([id, lbl]) => `
            <button type="button" class="yd-chip ${timeOv === id ? 'is-active' : ''}" data-action="set-tod" data-tod="${id}">${lbl}</button>
          `).join('')}
        </div>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-muted">CURATED DESK ROOMS</div>
            <div class="yd-caption yd-muted">Switch room palettes smoothly with guaranteed readable contrast.</div>
          </div>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="theme-dice">${pixelIcon('dice', 14)} Roll Dice</button>
        </div>
        <div class="yd-theme-grid">
          ${presets.map((p) => `
            <button type="button" class="yd-theme-tile ${t.id === p.id ? 'is-active' : ''}" data-action="pick-theme" data-id="${esc(p.id)}"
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
          <div class="yd-grow">
            <div class="yd-label yd-muted">CUSTOM THEME STUDIO</div>
            <div class="yd-caption yd-muted">Rust Contrast Clamp: Ink ${contrast.ink}:1 · Muted ${contrast.muted}:1 · Accent ${contrast.accent}:1</div>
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
                <button type="button" class="yd-chip ${(t.pattern || 'dots') === pt ? 'is-active' : ''}" data-action="theme-opt" data-field="pattern" data-val="${pt}">${pt}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">CORNERS</div>
            <div class="yd-chip-strip">
              ${[['pixel', 'Stepped Pixel'], ['round', 'Soft Round'], ['sharp', 'Sharp']].map(([val, lbl]) => `
                <button type="button" class="yd-chip ${(t.corners || 'pixel') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="corners" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">CARD STYLE</div>
            <div class="yd-chip-strip">
              ${[['filled', 'Filled'], ['tinted', 'Tinted'], ['outline', 'Outline']].map(([val, lbl]) => `
                <button type="button" class="yd-chip ${(t.cardStyle || 'filled') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="cardStyle" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="yd-label yd-muted" style="margin-bottom:6px;">MOVING AMBIENT GLOW</div>
            <div class="yd-chip-strip">
              ${[['full', 'Full'], ['calm', 'Calm'], ['still', 'Still']].map(([val, lbl]) => `
                <button type="button" class="yd-chip ${(t.glow || 'full') === val ? 'is-active' : ''}" data-action="theme-opt" data-field="glow" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="yd-share-code-box">
          <div class="yd-label yd-muted">SHAREABLE THEME CODE (ENCODED IN RUST)</div>
          <div class="yd-form-row" style="margin-top:6px;">
            <input class="yd-input yd-mono" type="text" readonly value="${esc(shareCode)}" id="yd-share-code-out"/>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="copy-theme-code">Copy Code</button>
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
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">OUTSIDE-THE-APP NOTIFICATIONS</div>
            <div class="yd-caption yd-muted">Channel: <strong>${esc(platLabel)}</strong> · Status: <strong>${esc(perm)}</strong></div>
          </div>
          <div class="yd-row-gap yd-wrap">
            ${perm !== 'granted' ? `<button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="req-notif-perm">${pixelIcon('bell', 14)} Enable Alerts</button>` : ''}
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="test-notification">Send Test Alert</button>
          </div>
        </div>

        <div class="yd-settings-list" style="margin-top:12px;">
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Master Reminders</div><div class="yd-caption yd-muted">Schedule alerts outside the app for classes & deadlines</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="enabled" ${rem.enabled ? 'checked' : ''}/>
          </label>
          <div class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Class Reminders</div><div class="yd-caption yd-muted">Notify before each scheduled class</div></div>
            <div class="yd-row-gap">
              <select class="yd-select yd-select-sm" data-action="rem-select" data-field="classLeadMins">
                ${[5, 10, 15, 30, 45].map((m) => `<option value="${m}" ${Number(rem.classLeadMins || 15) === m ? 'selected' : ''}>${m}m before</option>`).join('')}
              </select>
              <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="classAlerts" ${rem.classAlerts ? 'checked' : ''}/>
            </div>
          </div>
          <div class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Deadline Alerts</div><div class="yd-caption yd-muted">Evening-before nudge + 8 AM due-day alert</div></div>
            <div class="yd-row-gap">
              <input class="yd-input yd-input-sm" type="time" value="${esc(rem.deadlineTime || '20:00')}" data-action="rem-input" data-field="deadlineTime"/>
              <input type="checkbox" class="yd-pix-check" data-action="rem-toggle" data-field="deadlineAlerts" ${rem.deadlineAlerts ? 'checked' : ''}/>
            </div>
          </div>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Live Next-Class Status Bar</div><div class="yd-caption yd-muted">Ongoing countdown in Android status bar</div></div>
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
                  <div class="yd-grow">
                    <div class="yd-due-title">${esc(c.title)}</div>
                    <div class="yd-caption yd-muted">${esc(c.date)} at ${esc(c.time)}</div>
                  </div>
                  <button type="button" class="yd-icon-btn" data-action="delete-custom-rem" data-id="${esc(c.id)}">×</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <section class="yd-card yd-notch">
          <div class="yd-card-head" style="margin-bottom:10px;">
            <span class="yd-label yd-muted">UPCOMING QUEUE (${upcoming.length})</span>
            <span class="yd-caption yd-muted">Compiled in Rust</span>
          </div>
          <div class="yd-tx-list">
            ${upcoming.length === 0 ? '<div class="yd-caption yd-muted">No alerts queued in the next 48 hours.</div>' : upcoming.slice(0, 8).map((u) => `
              <div class="yd-tx-row">
                <div class="yd-grow">
                  <div class="yd-due-title">${esc(u.title)}</div>
                  <div class="yd-caption yd-muted">${esc(u.body)}</div>
                </div>
                <div style="text-align:right;flex-shrink:0;">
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
    const activeNoiseMeta = NOISE_COLORS.find((n) => n.id === curNoise) || NOISE_COLORS[0];
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">DESK MUSIC JUKEBOX · 9 ZERO-CRACKLE TRACKS</div>
            <div class="yd-caption yd-muted">Master-limited offline synth — plays smoothly alone or layered with Color Noise below!</div>
          </div>
          <span class="yd-pill ${curTrack !== 'off' ? 'yd-pill-good' : 'yd-pill-muted'}">${curTrack !== 'off' ? 'PLAYING' : 'PAUSED'}</span>
        </div>

        <div class="yd-track-grid">
          ${MUSIC_TRACKS.map((tr) => `
            <button type="button" class="yd-track-card ${curTrack === tr.id ? 'is-active' : ''}" data-action="pick-track" data-track="${esc(tr.id)}">
              <div class="yd-due-title">${esc(tr.label)}</div>
              <div class="yd-caption yd-muted">${esc(tr.mood)}</div>
            </button>
          `).join('')}
        </div>

        <div class="yd-studio-grid" style="margin-top:14px;margin-bottom:4px;">
          <label class="yd-slider-field">
            <div class="yd-card-head"><span class="yd-caption">Music Volume</span><span class="yd-mono yd-caption">${Math.round((state.settings?.musicVolume ?? 0.55) * 100)}%</span></div>
            <input type="range" min="0" max="100" value="${Math.round((state.settings?.musicVolume ?? 0.55) * 100)}" data-action="vol-slider" data-field="musicVolume" class="yd-range"/>
          </label>
          <label class="yd-slider-field">
            <div class="yd-card-head"><span class="yd-caption">SFX Volume</span><span class="yd-mono yd-caption">${Math.round((state.settings?.sfxVolume ?? 0.52) * 100)}%</span></div>
            <input type="range" min="0" max="100" value="${Math.round((state.settings?.sfxVolume ?? 0.52) * 100)}" data-action="vol-slider" data-field="sfxVolume" class="yd-range"/>
          </label>
        </div>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">COLOR NOISE LAB · 6 CALIBRATED NOISE COLORS</div>
            <div class="yd-caption yd-muted">Seamless crossfaded audio (zero loop clicks) — use solo or softly under any music track.</div>
          </div>
          <span class="yd-pill ${curNoise !== 'off' ? 'yd-pill-good' : 'yd-pill-muted'}">${curNoise !== 'off' ? esc(activeNoiseMeta.short.toUpperCase()) : 'OFF'}</span>
        </div>

        <div class="yd-noise-grid">
          ${NOISE_COLORS.map((nc) => `
            <button type="button" class="yd-noise-card ${curNoise === nc.id ? 'is-active' : ''}" data-action="pick-noise" data-noise="${esc(nc.id)}">
              <div class="yd-row-gap" style="margin-bottom:4px;">
                <span class="yd-noise-dot" style="background:${esc(nc.swatch)};"></span>
                <span class="yd-due-title">${esc(nc.label)}</span>
              </div>
              <div class="yd-caption yd-muted" style="font-weight:600;">${esc(nc.tagline)}</div>
              <div class="yd-caption yd-muted yd-noise-when">${esc(nc.when)}</div>
            </button>
          `).join('')}
        </div>

        <div class="yd-studio-grid" style="margin-top:14px;margin-bottom:4px;">
          <label class="yd-slider-field">
            <div class="yd-card-head"><span class="yd-caption">Color Noise Volume</span><span class="yd-mono yd-caption">${Math.round((state.settings?.noiseVolume ?? 0.32) * 100)}%</span></div>
            <input type="range" min="0" max="100" value="${Math.round((state.settings?.noiseVolume ?? 0.32) * 100)}" data-action="vol-slider" data-field="noiseVolume" class="yd-range"/>
          </label>
          <div class="yd-slider-field" style="display:flex;flex-direction:column;justify-content:center;">
            <div class="yd-caption yd-muted"><strong>Active guide:</strong> ${esc(activeNoiseMeta.when)}</div>
          </div>
        </div>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-label yd-muted" style="margin-bottom:10px;">SOUND & MOTION PREFERENCES</div>
        <div class="yd-settings-list">
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Tactile Pixel Sound Effects</div><div class="yd-caption yd-muted">Clicks, stamp thunks, coin clinks & lamp switch sounds</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="sfxEnabled" ${state.settings?.sfxEnabled ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Reduce Motion</div><div class="yd-caption yd-muted">Disables page slides, confetti, and drifting ground pools</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="reduceMotion" ${state.settings?.reduceMotion ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Compact Rows</div><div class="yd-caption yd-muted">Tighter spacing while keeping buttons easy to tap</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="compactMode" ${state.settings?.compactMode ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Exclude NSTP from GWA</div><div class="yd-caption yd-muted">Follows PUP standard GWA rules (excludes CWTS / ROTC)</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="excludeNstp" ${state.settings?.excludeNstp ? 'checked' : ''}/>
          </label>
        </div>
      </section>
    `;
  } else {
    const sy = state.sync || {};
    const gc = state.google || {};
    const st = state.settings || {};
    const gSess = getGoogleSession();
    const oauthEnv = getOAuthEnvironmentInfo();
    const gcalCount = (state.academics?.gcalEvents || []).length;
    const activeProvider = sy.provider || 'gdrive';
    const ownerName = String(st.deskOwner || 'YUJIN').trim() || 'YUJIN';
    const ownerInitial = ownerName.slice(0, 1).toUpperCase();
    const courseLabel = String(st.profileCourse || 'BSCS · PUP').trim();
    const tagline = String(st.profileTagline || '').trim();
    const curSym = st.currency || '₱';
    const scaleVal = st.gradeScale || 'pup';
    const bufVal = Number(st.commuteBufferMins ?? 45);

    const googleGIcon = `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.9-5H1.1v3.1C3.1 21.3 7.2 24 12 24z"/><path fill="#FBBC05" d="M5.1 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.1C.4 8.3 0 10.1 0 12s.4 3.7 1.1 5.3l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.2 0 3.1 2.7 1.1 6.7l4 3.1c1-2.9 3.7-5 6.9-5z"/></svg>`;

    bodyHtml = `
      <!-- 0. Your Profile & Core App Configuration -->
      <section class="yd-card yd-notch yd-you-hero">
        <div class="yd-you-head">
          <div class="yd-you-avatar ${gSess ? 'is-connected' : ''}" aria-hidden="true">
            <span>${esc(ownerInitial)}</span>
            <i class="yd-you-status-dot"></i>
          </div>
          <div class="yd-grow" style="min-width:0;">
            <div class="yd-row-gap yd-wrap">
              <div class="yd-hero-title">${esc(ownerName)}'s Desk</div>
              <span class="yd-pill ${gSess ? 'yd-pill-good' : 'yd-pill-muted'}">${gSess ? 'GOOGLE CONNECTED' : 'LOCAL DESK'}</span>
            </div>
            <div class="yd-caption yd-muted">${esc(gSess?.email || courseLabel || 'Personal Student Workspace')}${tagline ? ` · ${esc(tagline)}` : ''}</div>
          </div>
        </div>

        <form class="yd-form-stack" data-form="save-profile" style="margin-top:14px;">
          <div class="yd-form-row">
            <label class="yd-field-lbl">
              <span class="yd-label yd-muted">YOUR NAME</span>
              <input class="yd-input yd-input-sm" type="text" name="deskOwner" value="${esc(ownerName)}" maxlength="24" placeholder="e.g. YUJIN" required/>
            </label>
            <label class="yd-field-lbl">
              <span class="yd-label yd-muted">COURSE / YEAR</span>
              <input class="yd-input yd-input-sm" type="text" name="profileCourse" value="${esc(courseLabel)}" maxlength="40" placeholder="e.g. BSCS 2-1 · PUP"/>
            </label>
          </div>
          <label class="yd-field-lbl">
            <span class="yd-label yd-muted">PERSONAL MOTTO / TAGLINE</span>
            <input class="yd-input yd-input-sm" type="text" name="profileTagline" value="${esc(tagline)}" maxlength="80" placeholder="Short calm reminder for yourself"/>
          </label>
          <div class="yd-you-prefs-row">
            <label class="yd-field-lbl">
              <span class="yd-label yd-muted">CURRENCY</span>
              <select class="yd-select yd-select-sm" name="currency">
                ${[['₱', '₱ PHP'], ['$', '$ USD'], ['€', '€ EUR'], ['¥', '¥ JPY']].map(([val, lbl]) => `
                  <option value="${val}" ${curSym === val ? 'selected' : ''}>${lbl}</option>
                `).join('')}
              </select>
            </label>
            <label class="yd-field-lbl">
              <span class="yd-label yd-muted">GRADE SCALE</span>
              <select class="yd-select yd-select-sm" name="gradeScale">
                <option value="pup" ${scaleVal === 'pup' ? 'selected' : ''}>PUP (1.00–5.00)</option>
                <option value="us" ${scaleVal === 'us' ? 'selected' : ''}>US (4.00)</option>
              </select>
            </label>
            <label class="yd-field-lbl">
              <span class="yd-label yd-muted">COMMUTE BUFFER</span>
              <select class="yd-select yd-select-sm" name="commuteBufferMins">
                ${[[0, 'Off'], [15, '15m before'], [30, '30m before'], [45, '45m before'], [60, '60m before']].map(([m, lbl]) => `
                  <option value="${m}" ${bufVal === m ? 'selected' : ''}>${lbl}</option>
                `).join('')}
              </select>
            </label>
          </div>
          <div class="yd-row-gap yd-wrap">
            <button type="submit" class="yd-btn yd-btn-accent yd-btn-sm">Save Profile &amp; Preferences</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="open-command-palette">${pixelIcon('search', 14)} Command Palette (Ctrl+K)</button>
          </div>
        </form>

        <div class="yd-settings-list" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Low-Battery Day Mode</div><div class="yd-caption yd-muted">Calm filter showing only your top 2 essentials on heavy days</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="lowBatteryMode" ${st.lowBatteryMode ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Compact Rows</div><div class="yd-caption yd-muted">Tighter spacing while keeping tap targets easy to hit</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="compactMode" ${st.compactMode ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Reduce Motion</div><div class="yd-caption yd-muted">Disables page transitions, confetti &amp; ambient background motion</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="reduceMotion" ${st.reduceMotion ? 'checked' : ''}/>
          </label>
          <label class="yd-toggle-row">
            <div class="yd-grow"><div class="yd-due-title">Exclude NSTP from GWA</div><div class="yd-caption yd-muted">Follows PUP standard GWA rules (excludes CWTS / ROTC)</div></div>
            <input type="checkbox" class="yd-pix-check" data-action="setting-toggle" data-field="excludeNstp" ${st.excludeNstp ? 'checked' : ''}/>
          </label>
        </div>
      </section>

      <!-- 1. Google Sign-In & 2-Way Google Calendar Sync -->
      <section class="yd-card yd-notch yd-gcal-card" id="yd-you-sync" style="margin-top:14px;">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">GOOGLE SIGN-IN · CALENDAR &amp; DRIVE SYNC</div>
            <div class="yd-caption yd-muted">
              ${gSess
                ? `Signed in as <strong>${esc(gSess.email)}</strong> · ${gcalCount} calendar event${gcalCount === 1 ? '' : 's'} on Sectograph${gc.lastSynced ? ` · Synced ${esc(gc.lastSynced)}` : ''}`
                : (gcalCount
                    ? `${gcalCount} synced calendar event${gcalCount === 1 ? '' : 's'} cached offline on your Sectograph.`
                    : 'Sign in with Google for 2-way Google Calendar ↔ Sectograph sync + private Google Drive backup.')}
            </div>
          </div>
          <span class="yd-pill ${gSess ? 'yd-pill-good' : 'yd-pill-muted'}">${gSess ? 'CONNECTED' : 'OFFLINE'}</span>
        </div>

        <div class="yd-row-gap yd-wrap" style="margin-top:12px;">
          ${gSess ? `
            <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="google-pull-cal">Pull Google Calendar</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="google-push-cal">Push Today → GCal</button>
            <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="google-signout">Sign Out</button>
          ` : `
            <button type="button" class="yd-btn yd-btn-google yd-btn-sm" data-action="google-signin">
              ${googleGIcon} <span>Sign in with Google</span>
            </button>
          `}
          ${gcalCount > 0 ? `<button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="clear-gcal-events">Clear (${gcalCount})</button>` : ''}
        </div>

        <form class="yd-form-stack" data-form="save-google-config" style="margin-top:12px;">
          <div class="yd-form-row-btn">
            <input class="yd-input yd-input-sm yd-mono" type="text" name="clientId" value="${esc(gc.clientId || '')}" placeholder="Google OAuth Web Client ID (xxxx.apps.googleusercontent.com)"/>
            <button type="submit" class="yd-btn yd-btn-ghost yd-btn-sm">Save Client ID</button>
          </div>
        </form>

        <details class="yd-setup-details">
          <summary class="yd-caption yd-accent-text" style="cursor:pointer;font-weight:700;">First-time Google Sign-In setup (free, 2 mins) · Runtime: ${esc(oauthEnv.envLabel)}</summary>
          <div class="yd-setup-body yd-caption yd-muted">
            <div>1. Open <strong>console.cloud.google.com</strong> → Create free project → Enable <strong>Google Calendar API</strong> &amp; <strong>Google Drive API</strong>.</div>
            <div>2. Go to <strong>APIs &amp; Services → Credentials → Create OAuth Client ID (Web application)</strong>.</div>
            <div>3. Add your Authorized JavaScript Origin: <code class="yd-mono">${esc(oauthEnv.origin || 'http://127.0.0.1:47321')}</code>
              ${oauthEnv.origin ? `<button type="button" class="yd-link-btn yd-accent-text" data-action="copy-oauth-origin" style="margin-left:6px;">Copy Origin</button>` : ''}
            </div>
            <div>4. Paste the Client ID above and click <strong>Sign in with Google</strong>!</div>
            ${!oauthEnv.canPopupOAuth ? `<div class="yd-warn" style="margin-top:4px;">${esc(oauthEnv.hint)}</div>` : ''}
          </div>
        </details>

        <div class="yd-gcal-ics-box">
          <div class="yd-label yd-muted" style="margin-bottom:6px;">ZERO-SETUP GOOGLE CALENDAR .ICS SYNC (WORKS ON ANDROID APK &amp; OFFLINE!)</div>
          <div class="yd-caption yd-muted" style="margin-bottom:8px;">In Google Calendar Settings → Export or copy your <em>Secret address in iCal format (.ics)</em> — plots straight onto your Sectograph!</div>
          <div class="yd-row-gap yd-wrap" style="margin-bottom:8px;">
            <label class="yd-btn yd-btn-ghost yd-btn-sm" style="cursor:pointer;">
              Import Calendar (.ics file)
              <input type="file" accept=".ics,text/calendar" data-action="import-gcal-ics" style="display:none;"/>
            </label>
          </div>
          <form class="yd-form-row-btn" data-form="sync-gcal-ics-url">
            <input class="yd-input yd-input-sm" type="url" name="icsUrl" value="${esc(gc.icsUrl || '')}" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"/>
            <button type="submit" class="yd-btn yd-btn-ghost yd-btn-sm">Fetch .ics URL</button>
          </form>
        </div>
      </section>

      <!-- 2. Conflict-Free Multi-Platform Auto-Sync -->
      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">MULTI-PLATFORM SMART SYNC (WINDOWS · ANDROID · WEB)</div>
            <div class="yd-caption yd-muted">
              ${sy.lastSynced
                ? `Last synced: <strong>${esc(sy.lastSynced)}</strong>${sy.lastMergeSummary ? ` · ${esc(sy.lastMergeSummary)}` : ''}`
                : 'Conflict-free record-level merge — edits on phone & PC combine cleanly without overwriting!'}
            </div>
          </div>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="sync-now">${pixelIcon('sync', 14)} Smart Sync</button>
        </div>

        <div class="yd-provider-pills" style="margin-top:12px;">
          <button type="button" class="yd-chip yd-chip-xs ${activeProvider === 'gdrive' ? 'is-active' : ''}" data-action="sync-provider" data-provider="gdrive">Google Drive (Recommended)</button>
          <button type="button" class="yd-chip yd-chip-xs ${activeProvider === 'github' ? 'is-active' : ''}" data-action="sync-provider" data-provider="github">GitHub Private Gist</button>
          <button type="button" class="yd-chip yd-chip-xs ${activeProvider === 'supabase' ? 'is-active' : ''}" data-action="sync-provider" data-provider="supabase">Supabase</button>
        </div>

        <form class="yd-form-stack" data-form="save-sync" style="margin-top:10px;">
          <input type="hidden" name="provider" value="${esc(activeProvider)}"/>
          <input class="yd-input" type="text" name="deviceName" value="${esc(sy.deviceName || '')}" placeholder="Device name (e.g. YUJIN Windows, YUJIN Phone)"/>
          ${activeProvider === 'gdrive' ? `
            <div class="yd-caption yd-muted" style="padding:8px 10px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border);">
              Uses your private hidden <strong>Google Drive AppData folder</strong> (zero clutter in Drive, zero tokens to manage). ${gSess ? '<strong class="yd-good">Ready — tap Smart Sync above!</strong>' : 'Tap <strong>Sign in with Google</strong> above to activate.'}
            </div>
          ` : (activeProvider === 'supabase' ? `
            <input class="yd-input" type="url" name="url" value="${esc(sy.url || '')}" placeholder="Supabase Project URL"/>
            <input class="yd-input" type="password" name="anonKey" value="${esc(sy.anonKey || '')}" placeholder="Supabase Anon Key"/>
            <input class="yd-input" type="text" name="syncId" value="${esc(sy.syncId || '')}" placeholder="Shared Sync ID (e.g. yujin-desk)"/>
          ` : `
            <input class="yd-input" type="password" name="ghToken" value="${esc(sy.ghToken || '')}" placeholder="GitHub Personal Access Token (gist scope)"/>
            <input class="yd-input" type="text" name="gistId" value="${esc(sy.gistId || '')}" placeholder="Gist ID (leave blank to auto-create)"/>
          `)}
          <div class="yd-row-gap yd-wrap">
            <button class="yd-btn yd-btn-accent yd-btn-sm" type="submit">Save &amp; Smart Sync</button>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" type="button" data-action="show-pairing-qr">${pixelIcon('qr', 14)} Pairing QR</button>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" type="button" data-action="copy-pairing">Copy Pairing Code</button>
            <button class="yd-btn yd-btn-ghost yd-btn-sm" type="button" data-action="paste-pairing">Paste Pairing Code</button>
          </div>
        </form>
      </section>

      <!-- 3. Zero-Cloud Instant Cross-Device Transfer (Android <-> Windows <-> Web) -->
      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-label yd-muted">INSTANT ZERO-CLOUD DEVICE TRANSFER (SMART MERGE)</div>
        <div class="yd-caption yd-muted" style="margin:6px 0 10px;">
          Move or merge your whole desk between Android &amp; Windows with zero accounts — copy or scan a compact <code>YJD-DESK1.</code> snapshot code and smart-merge it cleanly!
        </div>
        <div class="yd-row-gap yd-wrap">
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="copy-transfer-code">${pixelIcon('qr', 14)} Transfer Code &amp; QR</button>
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-paste-transfer">Paste &amp; Smart Merge</button>
        </div>
      </section>

      <!-- 4. Local Backup, Fresh Start & Privacy -->
      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-label yd-muted">DATA, FRESH START &amp; PRIVACY</div>
        <div class="yd-caption yd-muted" style="margin:6px 0 12px;">Everything stays locally on your device by default. Clear sample data to begin your own semester, or export a JSON backup anytime.</div>
        <div class="yd-row-gap yd-wrap">
          <button type="button" class="yd-btn yd-btn-accent yd-btn-sm" data-action="start-fresh-desk">Start Fresh Empty Desk</button>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-sm" data-action="export-backup">Download Backup (.json)</button>
          <label class="yd-btn yd-btn-ghost yd-btn-sm" style="cursor:pointer;">
            Restore Backup (.json)
            <input type="file" accept=".json" data-action="import-backup" style="display:none;"/>
          </label>
          <button type="button" class="yd-btn yd-btn-bad yd-btn-sm" data-action="reset-demo">Reset to Demo</button>
        </div>
      </section>
    `;
  }

  const ownerTop = String(state.settings?.deskOwner || 'YUJIN').trim() || 'YUJIN';

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">You</h1>
          <div class="yd-caption yd-muted">${esc(ownerTop)} · Account &amp; Sign-In · Preferences · Themes · Music &amp; Reminders</div>
        </div>
      </header>

      ${renderDeskBanner('desk', {
        badgeText: `${(activeTheme?.name || 'MIDNIGHT DESK').toUpperCase()}`,
        metricPct: Math.round(t.lightness ?? 10),
        timeOverride: timeOv,
      })}

      <div class="yd-subtabs">
        <button type="button" class="yd-subtab ${sub === 'account' ? 'is-active' : ''}" data-action="desk-sub" data-sub="account">Account &amp; Sync</button>
        <button type="button" class="yd-subtab ${sub === 'themes' ? 'is-active' : ''}" data-action="desk-sub" data-sub="themes">Themes</button>
        <button type="button" class="yd-subtab ${sub === 'motion' ? 'is-active' : ''}" data-action="desk-sub" data-sub="motion">Music &amp; FX</button>
        <button type="button" class="yd-subtab ${sub === 'reminders' ? 'is-active' : ''}" data-action="desk-sub" data-sub="reminders">Reminders (${remSnap.count || 0})</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
