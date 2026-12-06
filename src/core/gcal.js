/* ==========================================================================
   YUJIN's Desk v5.5 — Google Sign-In, Google Calendar 2-Way Sync,
   Google Drive Private AppData Sync & RFC-5545 .ics Calendar Parser
   - Zero external npm dependencies (100% pure browser + Rust desktop safe)
   - Never stores access tokens inside localStorage or cloud sync snapshots
   ========================================================================== */

const GCAL_SESS_KEY = 'yujin_google_sess_v1';

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.appdata',
].join(' ');

const GCAL_COLOR_MAP = {
  '1': '#7986cb',  // Lavender
  '2': '#67d494',  // Sage
  '3': '#a48bf4',  // Grape
  '4': '#f48eae',  // Flamingo
  '5': '#ecb44a',  // Banana
  '6': '#e58f48',  // Tangerine
  '7': '#55d2c4',  // Peacock
  '8': '#94a3b8',  // Graphite
  '9': '#6abcf6',  // Blueberry
  '10': '#34d399', // Basil
  '11': '#f87171', // Tomato
};

const GCAL_WD_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GCAL_BYDAY_MAP = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' };

let gcalMemSession = null;

export function getGoogleSession() {
  if (!gcalMemSession) {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(GCAL_SESS_KEY) : null;
      if (raw) gcalMemSession = JSON.parse(raw);
    } catch (_) {}
  }
  if (gcalMemSession && Number(gcalMemSession.expiresAt || 0) <= Date.now() + 30_000) {
    gcalMemSession = null;
    try { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(GCAL_SESS_KEY); } catch (_) {}
  }
  return gcalMemSession;
}

export function setGoogleSession(sess) {
  gcalMemSession = sess || null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (sess) sessionStorage.setItem(GCAL_SESS_KEY, JSON.stringify(sess));
      else sessionStorage.removeItem(GCAL_SESS_KEY);
    }
  } catch (_) {}
}

export function clearGoogleSession() {
  setGoogleSession(null);
}

export function isGoogleSignedIn() {
  return Boolean(getGoogleSession()?.accessToken);
}

export function getOAuthEnvironmentInfo() {
  if (typeof window === 'undefined' || !window.location) {
    return { canPopupOAuth: false, origin: '', redirectUri: '', envLabel: 'Offline Runtime', hint: 'Use .ics import or transfer code.' };
  }
  const proto = window.location.protocol;
  const origin = window.location.origin || '';
  const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  const isHttps = proto === 'https:';
  const canPopupOAuth = isHttps || isLoopback;
  const redirectUri = isLoopback ? `${origin}/oauth/callback` : `${origin}${window.location.pathname || '/'}`;
  const envLabel = isLoopback
    ? `Desktop Loopback (${origin})`
    : (isHttps ? `Secure Web (${origin})` : 'Offline File / Android WebView');
  const hint = canPopupOAuth
    ? `Add "${origin}" as an Authorized JavaScript Origin (and "${redirectUri}" as Authorized Redirect URI) in Google Cloud Console.`
    : 'Android WebView & local file:// block Google OAuth popups directly — use the 0-setup Google Calendar .ics Import + Encrypted Sync below, or sign in via your Desktop/Web browser!';
  return { canPopupOAuth, origin, redirectUri, envLabel, hint };
}

function gcalLoadGisScript() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      reject(new Error('No browser document available'));
      return;
    }
    if (window.google?.accounts?.oauth2?.initTokenClient) {
      resolve(window.google.accounts.oauth2);
      return;
    }
    const existing = document.querySelector('script[data-yujin-gis="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.accounts?.oauth2), { once: true });
      existing.addEventListener('error', () => reject(new Error('GIS script failed to load')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.dataset.yujinGis = '1';
    const timer = setTimeout(() => reject(new Error('Google Sign-In script timed out (check internet)')), 8000);
    s.onload = () => {
      clearTimeout(timer);
      if (window.google?.accounts?.oauth2?.initTokenClient) resolve(window.google.accounts.oauth2);
      else reject(new Error('Google Identity Services unavailable'));
    };
    s.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Could not reach accounts.google.com (offline?)'));
    };
    document.head.appendChild(s);
  });
}

function gcalPopupOAuthFallback(clientId, redirectUri) {
  return new Promise((resolve, reject) => {
    const stateTok = `yd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'token',
      scope: GOOGLE_SCOPES,
      include_granted_scopes: 'true',
      prompt: 'select_account',
      state: stateTok,
    });
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    const popup = window.open(authUrl, 'yujin_google_oauth', 'width=500,height=640,noopener=no');
    if (!popup) {
      reject(new Error('Popup was blocked by browser — allow popups for this app and retry.'));
      return;
    }

    let settled = false;
    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMsg);
      clearInterval(poll);
      try { if (!popup.closed) popup.close(); } catch (_) {}
      if (err) reject(err);
      else resolve(val);
    };

    const onMsg = (ev) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type !== 'yujin-google-oauth') return;
      const hashParams = new URLSearchParams(String(ev.data.hash || '').replace(/^#/, ''));
      const err = hashParams.get('error');
      if (err) {
        finish(new Error(`Google Sign-In cancelled or denied (${err}).`));
        return;
      }
      const token = hashParams.get('access_token');
      const expiresIn = Number(hashParams.get('expires_in') || 3500);
      if (token) finish(null, { access_token: token, expires_in: expiresIn });
      else finish(new Error('No access token returned by Google.'));
    };

    window.addEventListener('message', onMsg);
    const poll = setInterval(() => {
      if (popup.closed) finish(new Error('Sign-in window was closed before completing.'));
    }, 500);
  });
}

export async function signInWithGoogle(clientId) {
  const cleanId = String(clientId || '').trim();
  if (!cleanId) {
    throw new Error('Paste your Google OAuth Client ID first (see the 2-minute setup guide below).');
  }
  const env = getOAuthEnvironmentInfo();
  if (!env.canPopupOAuth) {
    throw new Error(env.hint);
  }

  let tokResp = null;
  try {
    const oauth2 = await gcalLoadGisScript();
    tokResp = await new Promise((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: cleanId,
        scope: GOOGLE_SCOPES,
        callback: (resp) => {
          if (resp?.error) reject(new Error(`Google Sign-In error: ${resp.error_description || resp.error}`));
          else if (resp?.access_token) resolve(resp);
          else reject(new Error('Google did not return an access token.'));
        },
        error_callback: (err) => reject(new Error(err?.message || 'Google Sign-In popup closed.')),
      });
      client.requestAccessToken({ prompt: 'select_account' });
    });
  } catch (gisErr) {
    // Fallback to standard OAuth 2.0 loopback popup when GIS cannot initialize
    if (/accounts\.google\.com|unavailable|timed out/i.test(String(gisErr?.message || ''))) {
      tokResp = await gcalPopupOAuthFallback(cleanId, env.redirectUri);
    } else {
      throw gisErr;
    }
  }

  const accessToken = tokResp.access_token;
  const expiresAt = Date.now() + Math.max(600, Number(tokResp.expires_in || 3500)) * 1000;

  let profile = { email: 'Signed-in Google Account', name: 'Google User', picture: '' };
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      const u = await res.json();
      profile = {
        email: String(u.email || profile.email),
        name: String(u.name || profile.name),
        picture: String(u.picture || ''),
      };
    }
  } catch (_) {}

  const session = { accessToken, expiresAt, ...profile };
  setGoogleSession(session);
  return session;
}

function gcalPad2(n) {
  return String(n).padStart(2, '0');
}

function gcalLocalDateISO(d) {
  return `${d.getFullYear()}-${gcalPad2(d.getMonth() + 1)}-${gcalPad2(d.getDate())}`;
}

function gcalLocalHHMM(d) {
  return `${gcalPad2(d.getHours())}:${gcalPad2(d.getMinutes())}`;
}

export async function pullGoogleCalendarEvents(accessToken, { calendarId = 'primary', daysAhead = 14 } = {}) {
  if (!accessToken) throw new Error('Sign in with Google first.');
  const now = new Date();
  const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 0, 0, 0).toISOString();
  const timeMax = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, 23, 59, 59).toISOString();
  const qs = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin,
    timeMax,
    maxResults: '120',
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${qs.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (res.status === 401) {
    clearGoogleSession();
    throw new Error('Google session expired — tap Sign in with Google again.');
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Google Calendar fetch failed (HTTP ${res.status}): ${txt.slice(0, 120)}`);
  }
  const data = await res.json();
  const items = Array.isArray(data?.items) ? data.items : [];
  const normalized = [];

  for (const ev of items) {
    if (!ev || ev.status === 'cancelled') continue;
    const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
    if (isAllDay) continue; // Sectograph plots timed sectors
    const sDate = new Date(ev.start?.dateTime);
    const eDate = new Date(ev.end?.dateTime || (sDate.getTime() + 60 * 60 * 1000));
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())) continue;
    const dateIso = gcalLocalDateISO(sDate);
    const startHHMM = gcalLocalHHMM(sDate);
    let endHHMM = gcalLocalHHMM(eDate);
    if (gcalLocalDateISO(eDate) !== dateIso || endHHMM <= startHHMM) {
      endHHMM = '23:55';
    }
    normalized.push({
      id: `gc_${String(ev.id || '').slice(0, 32)}`,
      gcalId: String(ev.id || ''),
      title: String(ev.summary || 'Google Calendar Event').trim(),
      date: dateIso,
      day: GCAL_WD_NAMES[sDate.getDay()],
      start: startHHMM,
      end: endHHMM,
      location: String(ev.location || '').trim(),
      note: String(ev.description || '').replace(/<[^>]+>/g, '').trim().slice(0, 140),
      color: GCAL_COLOR_MAP[String(ev.colorId || '')] || '#6abcf6',
      source: 'google',
    });
  }
  return normalized;
}

export async function pushDeskToGoogleCalendar(state, accessToken, { calendarId = 'primary' } = {}) {
  if (!accessToken) throw new Error('Sign in with Google first.');
  const now = new Date();
  const todayStr = gcalLocalDateISO(now);
  const todayWd = GCAL_WD_NAMES[now.getDay()];

  // Fetch existing Google events tagged with yujinDeskId today to avoid duplicates
  const existingIds = new Set();
  try {
    const qs = new URLSearchParams({
      singleEvents: 'true',
      timeMin: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).toISOString(),
      timeMax: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59).toISOString(),
    });
    const listRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${qs.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (listRes.ok) {
      const data = await listRes.json();
      for (const ev of (data.items || [])) {
        const tag = ev?.extendedProperties?.private?.yujinDeskId;
        if (tag) existingIds.add(tag);
      }
    }
  } catch (_) {}

  const tzOffsetMins = -now.getTimezoneOffset();
  const sign = tzOffsetMins >= 0 ? '+' : '-';
  const absOff = Math.abs(tzOffsetMins);
  const tzStr = `${sign}${gcalPad2(Math.floor(absOff / 60))}:${gcalPad2(absOff % 60)}`;

  const toPush = [];
  for (const c of (state.academics?.schedule || [])) {
    if (c.day !== todayWd || c.cancelledToday || !c.start || !c.end) continue;
    const key = `${c.id}_${todayStr}`;
    if (existingIds.has(key)) continue;
    toPush.push({
      key,
      summary: `${c.code} — ${c.title || c.code}`,
      location: c.room || c.mode || '',
      description: [c.prof, c.note, "Synced from YUJIN's Desk"].filter(Boolean).join(' · '),
      start: `${todayStr}T${c.start}:00${tzStr}`,
      end: `${todayStr}T${c.end}:00${tzStr}`,
    });
  }
  for (const b of (state.academics?.timeBlocks || [])) {
    if ((b.day !== todayWd && b.day !== 'Daily') || !b.start || !b.end) continue;
    const key = `${b.id}_${todayStr}`;
    if (existingIds.has(key)) continue;
    toPush.push({
      key,
      summary: b.title,
      location: b.tag || 'Time Block',
      description: [b.note, "Synced from YUJIN's Desk"].filter(Boolean).join(' · '),
      start: `${todayStr}T${b.start}:00${tzStr}`,
      end: `${todayStr}T${b.end}:00${tzStr}`,
    });
  }

  let created = 0;
  for (const item of toPush) {
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: item.summary,
          location: item.location,
          description: item.description,
          start: { dateTime: item.start },
          end: { dateTime: item.end },
          extendedProperties: { private: { yujinDeskId: item.key } },
        }),
      },
    );
    if (res.ok) created++;
  }
  return { created, skipped: existingIds.size };
}

/* ---------- RFC-5545 .ics Calendar Parser (0-Setup Offline & Android Friendly!) ---------- */
function gcalParseIcsTimestamp(rawVal) {
  const clean = String(rawVal || '').trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, da, hr, mi, sc = '00', isUtc] = m;
  const d = isUtc
    ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(da), Number(hr), Number(mi), Number(sc)))
    : new Date(Number(y), Number(mo) - 1, Number(da), Number(hr), Number(mi), Number(sc));
  if (Number.isNaN(d.getTime())) return null;
  return {
    date: gcalLocalDateISO(d),
    day: GCAL_WD_NAMES[d.getDay()],
    hhmm: gcalLocalHHMM(d),
    ms: d.getTime(),
  };
}

function gcalUnescapeIcs(str) {
  return String(str || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseIcsCalendar(icsText) {
  const raw = String(icsText || '');
  if (!/BEGIN:VEVENT/i.test(raw)) {
    throw new Error('No calendar events (VEVENT) found in that .ics file.');
  }
  // Unfold folded RFC-5545 lines (CRLF + space/tab)
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const nowMs = Date.now();
  const minMs = nowMs - 3 * 86400_000;
  const maxMs = nowMs + 21 * 86400_000;
  const events = [];

  blocks.forEach((blk, idx) => {
    const body = blk.split(/END:VEVENT/i)[0] || '';
    const lines = body.split(/\r?\n/).filter(Boolean);
    let summary = '';
    let location = '';
    let desc = '';
    let uidVal = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let rrule = '';

    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const keyFull = line.slice(0, colon).toUpperCase();
      const key = keyFull.split(';')[0];
      const val = line.slice(colon + 1);
      if (key === 'SUMMARY') summary = gcalUnescapeIcs(val);
      else if (key === 'LOCATION') location = gcalUnescapeIcs(val);
      else if (key === 'DESCRIPTION') desc = gcalUnescapeIcs(val).slice(0, 140);
      else if (key === 'UID') uidVal = val.trim();
      else if (key === 'DTSTART') dtStartRaw = val.trim();
      else if (key === 'DTEND') dtEndRaw = val.trim();
      else if (key === 'RRULE') rrule = val.trim().toUpperCase();
    }

    const sParsed = gcalParseIcsTimestamp(dtStartRaw);
    if (!sParsed || !summary) return;
    const eParsed = gcalParseIcsTimestamp(dtEndRaw) || {
      date: sParsed.date,
      day: sParsed.day,
      hhmm: gcalLocalHHMM(new Date(sParsed.ms + 60 * 60 * 1000)),
      ms: sParsed.ms + 60 * 60 * 1000,
    };
    const endHHMM = eParsed.hhmm > sParsed.hhmm ? eParsed.hhmm : '23:55';

    // Handle recurring weekly events cleanly (maps onto recurring days on Sectograph!)
    if (rrule.includes('FREQ=WEEKLY')) {
      const byMatch = rrule.match(/BYDAY=([A-Z,]+)/);
      const days = byMatch
        ? byMatch[1].split(',').map((d) => GCAL_BYDAY_MAP[d.slice(-2)]).filter(Boolean)
        : [sParsed.day];
      for (const dName of days) {
        events.push({
          id: `ics_${(uidVal || idx).toString().slice(0, 20)}_${dName}`,
          title: summary,
          date: '',
          day: dName,
          start: sParsed.hhmm,
          end: endHHMM,
          location,
          note: desc,
          color: '#6abcf6',
          source: 'ics',
        });
      }
      return;
    }

    // One-off timed event within window (-3d .. +21d)
    if (sParsed.ms >= minMs && sParsed.ms <= maxMs) {
      events.push({
        id: `ics_${(uidVal || idx).toString().slice(0, 24)}`,
        title: summary,
        date: sParsed.date,
        day: sParsed.day,
        start: sParsed.hhmm,
        end: endHHMM,
        location,
        note: desc,
        color: '#6abcf6',
        source: 'ics',
      });
    }
  });

  if (!events.length) {
    throw new Error('Parsed .ics cleanly, but found no timed events in the next 3 weeks or weekly recurring rules.');
  }
  return events;
}

export async function fetchIcsFeedUrl(url) {
  const clean = String(url || '').trim();
  if (!/^https?:\/\//i.test(clean)) throw new Error('Enter a valid https:// Google Calendar Secret .ics URL.');
  const res = await fetch(clean);
  if (!res.ok) throw new Error(`Could not fetch .ics feed (HTTP ${res.status}).`);
  const txt = await res.text();
  return parseIcsCalendar(txt);
}

export function buildGoogleCalendarTemplateUrl({ title, date, start, end, location = '', details = '' }) {
  const dStr = (date || gcalLocalDateISO(new Date())).replace(/-/g, '');
  const sStr = String(start || '09:00').replace(':', '') + '00';
  const eStr = String(end || '10:00').replace(':', '') + '00';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: String(title || "YUJIN's Desk Event"),
    dates: `${dStr}T${sStr}/${dStr}T${eStr}`,
    location: String(location || ''),
    details: String(details || "Added from YUJIN's Desk"),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/* ---------- Google Drive Private AppData Folder Backend (For Multi-Platform Sync!) ---------- */
const GDRIVE_SYNC_FILENAME = 'yujins-desk-sync.json';

async function gdriveFindAppDataFileId(accessToken) {
  const qs = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${GDRIVE_SYNC_FILENAME}' and trashed=false`,
    fields: 'files(id, modifiedTime)',
    pageSize: '5',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    clearGoogleSession();
    throw new Error('Google session expired — tap Sign in with Google again.');
  }
  if (!res.ok) throw new Error(`Google Drive lookup failed (HTTP ${res.status})`);
  const data = await res.json();
  return data?.files?.[0] || null;
}

export async function gdrivePullSnapshot(accessToken) {
  const fileMeta = await gdriveFindAppDataFileId(accessToken);
  if (!fileMeta?.id) return null;
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileMeta.id)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google Drive pull failed (HTTP ${res.status})`);
  const payload = await res.json();
  const remoteUpdatedAt = Math.max(
    Number(payload?.meta?.updatedAt) || 0,
    fileMeta.modifiedTime ? Date.parse(fileMeta.modifiedTime) || 0 : 0,
  );
  return { payload, remoteUpdatedAt, fileId: fileMeta.id };
}

export async function gdrivePushSnapshot(accessToken, safePayload) {
  const existing = await gdriveFindAppDataFileId(accessToken);
  const bodyJson = JSON.stringify(safePayload);

  if (existing?.id) {
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: bodyJson,
      },
    );
    if (!res.ok) throw new Error(`Google Drive update failed (HTTP ${res.status})`);
    return existing.id;
  }

  // Create new hidden file inside private appDataFolder using multipart/related
  const boundary = `yujin_desk_${Date.now()}`;
  const metadata = JSON.stringify({ name: GDRIVE_SYNC_FILENAME, parents: ['appDataFolder'] });
  const multipart = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    bodyJson,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipart,
  });
  if (!res.ok) throw new Error(`Google Drive create failed (HTTP ${res.status})`);
  const created = await res.json();
  return created?.id || '';
}
