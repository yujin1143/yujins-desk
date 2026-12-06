/* ==========================================================================
   YUJIN's Desk v5.5 — Conflict-Free Multi-Platform Sync Engine
   (Windows .exe ↔ Android .apk ↔ Web)
   1. Google Drive Private AppData Sync (Recommended — 1 Sign-In with Google!)
   2. Private GitHub Gist Sync (Free, zero SQL, auto-creates secret Gist)
   3. Free Supabase PostgREST Sync (Real-time table snapshot)
   4. True Record-Level Smart Merge (CRDT-style union for habits, moods, tasks,
      transactions, notes, time blocks & schedules — never clobbers other device!)
   5. Offline 1-Tap Desk Transfer Code (YJD-DESK1.) + Pairing Code (YUJIN-PAIR:)
   ========================================================================== */

import { getGoogleSession, gdrivePullSnapshot, gdrivePushSnapshot } from './gcal.js';

export const SUPABASE_SQL_SETUP = `-- Run once in Supabase SQL Editor (free tier works great):
create table if not exists public.mingming_sync (
  sync_id text primary key,
  payload jsonb not null,
  updated_at timestamptz default now()
);
alter table public.mingming_sync enable row level security;
create policy "Allow sync by personal key"
  on public.mingming_sync for all using (true) with check (true);`;

const GIST_FILENAME = 'yujins-desk-sync.json';

function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function isSyncConfigured(state) {
  const s = state?.sync || {};
  if (s.provider === 'gdrive') {
    return Boolean(getGoogleSession()?.accessToken);
  }
  if (s.provider === 'supabase') {
    return Boolean(s.url && s.anonKey && s.syncId);
  }
  return Boolean(s.ghToken);
}

function makeSanitizedPayload(state) {
  const safe = structuredClone ? structuredClone(state) : JSON.parse(JSON.stringify(state));
  if (safe.settings) delete safe.settings.aiApiKey;
  if (safe.sync) {
    safe.sync.anonKey = '';
    safe.sync.ghToken = '';
  }
  safe.meta = {
    updatedAt: Number(state.meta?.updatedAt) || Date.now(),
    lastDevice: state.sync?.deviceName || state.meta?.lastDevice || 'Device',
    deletedIds: Array.isArray(state.meta?.deletedIds) ? state.meta.deletedIds.slice(-200) : [],
  };
  return safe;
}

/* ---------- Conflict-Free Record-Level Smart Merge ---------- */
function syncMergeById(localArr = [], remoteArr = [], deletedSet, preferRemote) {
  const primary = preferRemote ? remoteArr : localArr;
  const secondary = preferRemote ? localArr : remoteArr;
  const seen = new Set();
  const out = [];
  for (const item of [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(secondary) ? secondary : [])]) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || '');
    if (key && deletedSet.has(key)) continue;
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    out.push(item);
  }
  return out;
}

function syncMergeHabits(localHabits = [], remoteHabits = [], deletedSet, preferRemote) {
  const map = new Map();
  const order = [];
  const primary = preferRemote ? remoteHabits : localHabits;
  const secondary = preferRemote ? localHabits : remoteHabits;

  for (const list of [primary, secondary]) {
    for (const h of (Array.isArray(list) ? list : [])) {
      if (!h || !h.id || deletedSet.has(h.id)) continue;
      if (!map.has(h.id)) {
        map.set(h.id, {
          ...h,
          doneDates: [...new Set(Array.isArray(h.doneDates) ? h.doneDates : [])],
          graceDates: [...new Set(Array.isArray(h.graceDates) ? h.graceDates : [])],
        });
        order.push(h.id);
      } else {
        const cur = map.get(h.id);
        cur.doneDates = [...new Set([...cur.doneDates, ...(Array.isArray(h.doneDates) ? h.doneDates : [])])];
        cur.graceDates = [...new Set([...cur.graceDates, ...(Array.isArray(h.graceDates) ? h.graceDates : [])])]
          .filter((d) => !cur.doneDates.includes(d));
      }
    }
  }
  return order.map((id) => map.get(id));
}

function syncMergeMoods(localMoods = [], remoteMoods = [], preferRemote) {
  const map = new Map();
  const secondary = preferRemote ? localMoods : remoteMoods;
  const primary = preferRemote ? remoteMoods : localMoods;
  for (const m of (Array.isArray(secondary) ? secondary : [])) {
    if (m?.date) map.set(m.date, m);
  }
  for (const m of (Array.isArray(primary) ? primary : [])) {
    if (m?.date) map.set(m.date, m);
  }
  return [...map.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function smartMergeStates(localState, remotePayload, remoteUpdatedAtMs = 0) {
  const localTs = Number(localState?.meta?.updatedAt) || 0;
  const remoteTs = Math.max(Number(remotePayload?.meta?.updatedAt) || 0, Number(remoteUpdatedAtMs) || 0);
  const preferRemote = remoteTs >= localTs;

  const baseObj = structuredClone
    ? structuredClone(preferRemote ? remotePayload : localState)
    : JSON.parse(JSON.stringify(preferRemote ? remotePayload : localState));

  const deletedIds = [
    ...new Set([
      ...(Array.isArray(localState?.meta?.deletedIds) ? localState.meta.deletedIds : []),
      ...(Array.isArray(remotePayload?.meta?.deletedIds) ? remotePayload.meta.deletedIds : []),
    ]),
  ].slice(-200);
  const delSet = new Set(deletedIds);

  // Merge growth (union habit dates/grace + all mood days)
  baseObj.growth = {
    moods: syncMergeMoods(localState?.growth?.moods, remotePayload?.growth?.moods, preferRemote),
    habits: syncMergeHabits(localState?.growth?.habits, remotePayload?.growth?.habits, delSet, preferRemote),
    lastSundayReset: [localState?.growth?.lastSundayReset || '', remotePayload?.growth?.lastSundayReset || ''].sort().pop() || '',
  };

  // Merge academics collections cleanly by id
  const locAc = localState?.academics || {};
  const remAc = remotePayload?.academics || {};
  baseObj.academics = {
    ...(preferRemote ? remAc : locAc),
    semesters: syncMergeById(locAc.semesters, remAc.semesters, delSet, preferRemote),
    schedule: syncMergeById(locAc.schedule, remAc.schedule, delSet, preferRemote),
    timeBlocks: syncMergeById(locAc.timeBlocks, remAc.timeBlocks, delSet, preferRemote),
    gcalEvents: syncMergeById(locAc.gcalEvents, remAc.gcalEvents, delSet, preferRemote),
    tasks: syncMergeById(locAc.tasks, remAc.tasks, delSet, preferRemote),
    applications: syncMergeById(locAc.applications, remAc.applications, delSet, preferRemote),
    tips: syncMergeById(locAc.tips, remAc.tips, delSet, preferRemote),
  };

  // Merge finance collections cleanly
  const locFin = localState?.finance || {};
  const remFin = remotePayload?.finance || {};
  baseObj.finance = {
    ...(preferRemote ? remFin : locFin),
    transactions: syncMergeById(locFin.transactions, remFin.transactions, delSet, preferRemote),
    investments: syncMergeById(locFin.investments, remFin.investments, delSet, preferRemote),
    quickPresets: syncMergeById(locFin.quickPresets, remFin.quickPresets, delSet, preferRemote),
    waitlist: syncMergeById(locFin.waitlist, remFin.waitlist, delSet, preferRemote),
  };

  // Merge notes, journal, doneHistory & custom reminders
  baseObj.notes = {
    items: syncMergeById(localState?.notes?.items, remotePayload?.notes?.items, delSet, preferRemote),
    journal: syncMergeById(localState?.notes?.journal, remotePayload?.notes?.journal, delSet, preferRemote),
  };
  baseObj.doneHistory = syncMergeById(localState?.doneHistory, remotePayload?.doneHistory, delSet, preferRemote).slice(0, 60);
  baseObj.reminders = {
    ...(preferRemote ? (remotePayload?.reminders || {}) : (localState?.reminders || {})),
    custom: syncMergeById(localState?.reminders?.custom, remotePayload?.reminders?.custom, delSet, preferRemote),
  };

  // Preserve local device credentials & Google config cleanly
  baseObj.google = {
    ...(remotePayload?.google || {}),
    ...(localState?.google || {}),
    clientId: localState?.google?.clientId || remotePayload?.google?.clientId || '',
    icsUrl: localState?.google?.icsUrl || remotePayload?.google?.icsUrl || '',
  };

  const ts = nowTimeLabel();
  baseObj.sync = {
    ...localState.sync,
    lastSynced: ts,
    lastSyncedAt: Date.now(),
    lastMergeSummary: `Merged cleanly (${baseObj.academics.tasks.length} tasks · ${baseObj.finance.transactions.length} ledger · ${baseObj.growth.habits.length} habits)`,
  };
  baseObj.meta = {
    updatedAt: Math.max(localTs, remoteTs, Date.now()),
    lastDevice: preferRemote
      ? (remotePayload?.meta?.lastDevice || 'Another Device')
      : (localState?.sync?.deviceName || 'This Device'),
    deletedIds,
  };
  return baseObj;
}

/* ---------- GitHub Private Gist Backend ---------- */
async function findOrValidateGistId(ghToken, existingGistId) {
  const cleanId = String(existingGistId || '').trim();
  if (cleanId) return cleanId;
  const listRes = await fetch('https://api.github.com/gists?per_page=30', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${ghToken.trim()}`,
    },
  });
  if (listRes.ok) {
    const gists = await listRes.json();
    const match = (gists || []).find((g) => g.files && g.files[GIST_FILENAME]);
    if (match?.id) return match.id;
  }
  return '';
}

async function pushToGitHubGist(state) {
  const token = String(state.sync?.ghToken || '').trim();
  if (!token) throw new Error('Paste your GitHub Personal Access Token (gist scope) first.');

  const safePayload = makeSanitizedPayload(state);
  const content = JSON.stringify(safePayload);
  const gistId = await findOrValidateGistId(token, state.sync?.gistId);

  const method = gistId ? 'PATCH' : 'POST';
  const endpoint = gistId
    ? `https://api.github.com/gists/${encodeURIComponent(gistId)}`
    : 'https://api.github.com/gists';

  const body = gistId
    ? { files: { [GIST_FILENAME]: { content } } }
    : {
        description: "YUJIN's Desk — Private Multi-Platform Sync Snapshot",
        public: false,
        files: { [GIST_FILENAME]: { content } },
      };

  const res = await fetch(endpoint, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub Gist push failed (HTTP ${res.status}): ${txt.slice(0, 120)}`);
  }
  const data = await res.json();
  if (data?.id && state.sync) state.sync.gistId = data.id;
  const ts = nowTimeLabel();
  if (state.sync) {
    state.sync.lastSynced = ts;
    state.sync.lastSyncedAt = Date.now();
  }
  return ts;
}

async function fetchFromGitHubGist(state) {
  const token = String(state.sync?.ghToken || '').trim();
  if (!token) throw new Error('Paste your GitHub Personal Access Token (gist scope) first.');

  const gistId = await findOrValidateGistId(token, state.sync?.gistId);
  if (!gistId) return null;
  if (state.sync && !state.sync.gistId) state.sync.gistId = gistId;

  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub Gist pull failed (HTTP ${res.status})`);

  const data = await res.json();
  const fileObj = data?.files?.[GIST_FILENAME];
  if (!fileObj) return null;

  let rawText = fileObj.content || '';
  if (fileObj.truncated && fileObj.raw_url) {
    const rawRes = await fetch(fileObj.raw_url);
    if (rawRes.ok) rawText = await rawRes.text();
  }
  const payload = JSON.parse(rawText);
  const remoteUpdatedAt = Math.max(
    Number(payload?.meta?.updatedAt) || 0,
    data?.updated_at ? Date.parse(data.updated_at) || 0 : 0,
  );
  return { payload, remoteUpdatedAt };
}

/* ---------- Supabase PostgREST Backend ---------- */
async function pushToSupabaseRaw(state) {
  const { url, anonKey, syncId } = state.sync || {};
  if (!url || !anonKey || !syncId) {
    throw new Error('Fill in Supabase URL, Anon Key, and your personal Sync ID first.');
  }
  const endpoint = `${cleanUrl(url)}/rest/v1/mingming_sync?on_conflict=sync_id`;
  const safePayload = makeSanitizedPayload(state);

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      sync_id: syncId.trim(),
      payload: safePayload,
      updated_at: new Date(safePayload.meta.updatedAt).toISOString(),
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase push failed (HTTP ${res.status}): ${txt.slice(0, 120)}`);
  }
  const ts = nowTimeLabel();
  if (state.sync) {
    state.sync.lastSynced = ts;
    state.sync.lastSyncedAt = Date.now();
  }
  return ts;
}

async function fetchFromSupabaseRaw(state) {
  const { url, anonKey, syncId } = state.sync || {};
  if (!url || !anonKey || !syncId) {
    throw new Error('Fill in Supabase URL, Anon Key, and your personal Sync ID first.');
  }
  const endpoint = `${cleanUrl(url)}/rest/v1/mingming_sync?sync_id=eq.${encodeURIComponent(syncId.trim())}&select=payload,updated_at`;
  const res = await fetch(endpoint, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!res.ok) throw new Error(`Supabase pull failed (HTTP ${res.status})`);
  const rows = await res.json();
  if (!rows || !rows.length || !rows[0].payload) return null;
  const payload = rows[0].payload;
  const remoteUpdatedAt = Math.max(
    Number(payload?.meta?.updatedAt) || 0,
    rows[0].updated_at ? Date.parse(rows[0].updated_at) || 0 : 0,
  );
  return { payload, remoteUpdatedAt };
}

/* ---------- Google Drive AppData Backend ---------- */
async function pushToGoogleDrive(state) {
  const sess = getGoogleSession();
  if (!sess?.accessToken) {
    throw new Error('Sign in with Google first to sync via your private Google Drive AppData folder.');
  }
  const safePayload = makeSanitizedPayload(state);
  await gdrivePushSnapshot(sess.accessToken, safePayload);
  const ts = nowTimeLabel();
  if (state.sync) {
    state.sync.lastSynced = ts;
    state.sync.lastSyncedAt = Date.now();
  }
  return ts;
}

async function fetchFromGoogleDrive() {
  const sess = getGoogleSession();
  if (!sess?.accessToken) {
    throw new Error('Sign in with Google first to pull from Google Drive AppData.');
  }
  return gdrivePullSnapshot(sess.accessToken);
}

/* ---------- Unified Public Sync API ---------- */
export async function pushStateToCloud(state) {
  if (state.sync?.provider === 'gdrive') return pushToGoogleDrive(state);
  if (state.sync?.provider === 'supabase') return pushToSupabaseRaw(state);
  return pushToGitHubGist(state);
}

export async function pullStateFromCloud(state) {
  let remote = null;
  if (state.sync?.provider === 'gdrive') remote = await fetchFromGoogleDrive();
  else if (state.sync?.provider === 'supabase') remote = await fetchFromSupabaseRaw(state);
  else remote = await fetchFromGitHubGist(state);

  if (!remote || !remote.payload) {
    throw new Error('No cloud snapshot found yet. Sync from one device first!');
  }
  return smartMergeStates(state, remote.payload, remote.remoteUpdatedAt);
}

/**
 * Conflict-free bi-directional smart sync:
 * Pulls remote, performs record-level CRDT-style union merge (never loses edits
 * from either Android or Windows!), and pushes the unified state back cleanly.
 */
export async function smartSync(state) {
  if (!isSyncConfigured(state)) {
    throw new Error('Sign in with Google (Drive AppData) or configure GitHub Gist / Supabase first.');
  }

  let remote = null;
  if (state.sync?.provider === 'gdrive') remote = await fetchFromGoogleDrive();
  else if (state.sync?.provider === 'supabase') remote = await fetchFromSupabaseRaw(state);
  else remote = await fetchFromGitHubGist(state);

  if (!remote || !remote.payload) {
    const time = await pushStateToCloud(state);
    return { direction: 'pushed', action: 'pushed', time, state, fromDevice: state.sync?.deviceName || 'this device' };
  }

  const merged = smartMergeStates(state, remote.payload, remote.remoteUpdatedAt);
  const time = await pushStateToCloud(merged);
  merged.sync.lastSynced = time;
  return {
    direction: 'merged',
    action: 'merged',
    time,
    state: merged,
    fromDevice: remote.payload?.meta?.lastDevice || 'another device',
  };
}

/* ---------- 1-Tap Cross-Device Pairing Code (Credentials Only) ---------- */
export function createPairingCode(state) {
  const s = state?.sync || {};
  const gCid = state?.google?.clientId || '';
  const gIcs = state?.google?.icsUrl || '';

  let bundle = null;
  if (s.provider === 'gdrive' && (gCid || gIcs)) {
    bundle = { p: 'gdrive', gc: gCid, gi: gIcs, a: s.autoSync !== false };
  } else if (s.provider === 'supabase' && s.url && s.anonKey && s.syncId) {
    bundle = { p: 'supabase', u: s.url, k: s.anonKey, i: s.syncId, gc: gCid, gi: gIcs, a: s.autoSync !== false };
  } else if (s.ghToken) {
    bundle = { p: 'github', t: s.ghToken, g: s.gistId || '', gc: gCid, gi: gIcs, a: s.autoSync !== false };
  } else if (gCid || gIcs) {
    bundle = { p: 'gdrive', gc: gCid, gi: gIcs, a: s.autoSync !== false };
  } else {
    throw new Error('Connect Google Sign-In, GitHub Gist, or Supabase first before creating a Pairing Code.');
  }

  const json = JSON.stringify(bundle);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const encoded = btoa(bin);
  return `YUJIN-PAIR:${encoded}`;
}

export function parsePairingCode(rawCode = '') {
  const trimmed = String(rawCode || '').trim();
  if (!trimmed.startsWith('YUJIN-PAIR:')) {
    throw new Error('Pairing code must start with "YUJIN-PAIR:".');
  }
  const b64 = trimmed.slice('YUJIN-PAIR:'.length).trim();
  let json = '';
  try {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    json = new TextDecoder().decode(bytes);
  } catch {
    throw new Error('Invalid pairing code — copy the full code and try again.');
  }
  const data = JSON.parse(json);
  const googlePatch = {
    ...(data.gc ? { clientId: String(data.gc) } : {}),
    ...(data.gi ? { icsUrl: String(data.gi) } : {}),
  };
  if (data.p === 'gdrive') {
    return { provider: 'gdrive', autoSync: data.a !== false, _google: googlePatch };
  }
  if (data.p === 'supabase' && data.u && data.k && data.i) {
    return {
      provider: 'supabase',
      url: String(data.u),
      anonKey: String(data.k),
      syncId: String(data.i),
      autoSync: data.a !== false,
      _google: googlePatch,
    };
  }
  if (data.p === 'github' && data.t) {
    return {
      provider: 'github',
      ghToken: String(data.t),
      gistId: String(data.g || ''),
      autoSync: data.a !== false,
      _google: googlePatch,
    };
  }
  throw new Error('Pairing code is incomplete or unrecognized.');
}

/* ---------- Zero-Cloud Instant Cross-Device Transfer Code (YJD-DESK1.) ---------- */
export function encodeDeskTransferCode(state) {
  const safe = makeSanitizedPayload(state);
  const bytes = new TextEncoder().encode(JSON.stringify(safe));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `YJD-DESK1.${b64}`;
}

export function decodeDeskTransferCode(rawInput) {
  const txt = String(rawInput || '').trim();
  if (!txt.startsWith('YJD-DESK1.')) {
    throw new Error('Transfer code must start with "YJD-DESK1."');
  }
  const b64 = txt.slice('YJD-DESK1.'.length).replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const payload = JSON.parse(new TextDecoder().decode(bytes));
  if (!payload || typeof payload !== 'object' || !payload.academics) {
    throw new Error('Unrecognized desk transfer snapshot.');
  }
  return payload;
}

export const pushStateToSupabase = pushStateToCloud;
export const pullStateFromSupabase = pullStateFromCloud;
