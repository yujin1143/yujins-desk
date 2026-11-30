/* ==========================================================================
   YUJIN's Desk — Multi-Platform Auto-Sync Engine (Windows ↔ Android ↔ Web)
   Zero dependencies! Supports:
   1. Private GitHub Gist Sync (recommended: free, zero SQL, auto-creates secret Gist)
   2. Free Supabase PostgREST Sync (real-time table snapshot)
   3. Smart Bi-Directional Sync (newest-timestamp wins, auto-push + resume pull)
   4. 1-Tap Device Pairing Code (YUJIN-PAIR:...) so you never type keys on phone!
   ========================================================================== */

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
  if (s.provider === 'supabase') {
    return Boolean(s.url && s.anonKey && s.syncId);
  }
  return Boolean(s.ghToken);
}

function makeSanitizedPayload(state) {
  const safe = structuredClone ? structuredClone(state) : JSON.parse(JSON.stringify(state));
  if (safe.settings) safe.settings.aiApiKey = '';
  if (safe.sync) {
    safe.sync.anonKey = '';
    safe.sync.ghToken = '';
  }
  safe.meta = {
    updatedAt: Number(state.meta?.updatedAt) || Date.now(),
    lastDevice: state.sync?.deviceName || state.meta?.lastDevice || 'Device',
  };
  return safe;
}

function mergeRemoteIntoLocal(localState, remotePayload, remoteUpdatedAtMs = 0) {
  const merged = structuredClone ? structuredClone(remotePayload) : JSON.parse(JSON.stringify(remotePayload));
  const ts = nowTimeLabel();
  const stamp = Math.max(Number(remotePayload?.meta?.updatedAt) || 0, Number(remoteUpdatedAtMs) || 0, Date.now());
  merged.sync = {
    ...localState.sync,
    lastSynced: ts,
    lastSyncedAt: Date.now(),
  };
  if (localState.settings?.aiApiKey) {
    merged.settings = { ...merged.settings, aiApiKey: localState.settings.aiApiKey };
  }
  merged.meta = {
    updatedAt: stamp,
    lastDevice: remotePayload?.meta?.lastDevice || 'Another Device',
  };
  return merged;
}

/* ---------- GitHub Private Gist Backend ---------- */
async function findOrValidateGistId(ghToken, existingGistId) {
  const cleanId = String(existingGistId || '').trim();
  if (cleanId) return cleanId;
  // Look for an existing YUJIN's Desk secret gist before creating a new one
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
  let gistId = await findOrValidateGistId(token, state.sync?.gistId);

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
  if (data?.id && state.sync) {
    state.sync.gistId = data.id;
  }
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
    data?.updated_at ? Date.parse(data.updated_at) || 0 : 0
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
    rows[0].updated_at ? Date.parse(rows[0].updated_at) || 0 : 0
  );
  return { payload, remoteUpdatedAt };
}

/* ---------- Unified Public Sync API ---------- */
export async function pushStateToCloud(state) {
  if (state.sync?.provider === 'supabase') {
    return pushToSupabaseRaw(state);
  }
  return pushToGitHubGist(state);
}

export async function pullStateFromCloud(state) {
  const remote = state.sync?.provider === 'supabase'
    ? await fetchFromSupabaseRaw(state)
    : await fetchFromGitHubGist(state);
  if (!remote || !remote.payload) {
    throw new Error('No cloud snapshot found yet. Push from one device first!');
  }
  return mergeRemoteIntoLocal(state, remote.payload, remote.remoteUpdatedAt);
}

/**
 * Bi-directional smart sync: compares cloud vs. local timestamps so newer edits
 * from either Android or Windows win cleanly without clobbering!
 */
export async function smartSync(state) {
  if (!isSyncConfigured(state)) {
    throw new Error('Configure GitHub Gist or Supabase sync first.');
  }
  const localUpdatedAt = Number(state.meta?.updatedAt) || 0;
  const remote = state.sync?.provider === 'supabase'
    ? await fetchFromSupabaseRaw(state)
    : await fetchFromGitHubGist(state);

  if (!remote || !remote.payload) {
    const time = await pushStateToCloud(state);
    return { action: 'pushed', time, state, fromDevice: state.sync?.deviceName || 'this device' };
  }

  if (remote.remoteUpdatedAt > localUpdatedAt + 1500) {
    const merged = mergeRemoteIntoLocal(state, remote.payload, remote.remoteUpdatedAt);
    return {
      action: 'pulled',
      time: merged.sync.lastSynced,
      state: merged,
      fromDevice: remote.payload?.meta?.lastDevice || 'another device',
    };
  }

  if (localUpdatedAt > remote.remoteUpdatedAt + 1500) {
    const time = await pushStateToCloud(state);
    return { action: 'pushed', time, state, fromDevice: state.sync?.deviceName || 'this device' };
  }

  const ts = nowTimeLabel();
  state.sync.lastSynced = ts;
  state.sync.lastSyncedAt = Date.now();
  return { action: 'noop', time: ts, state, fromDevice: '' };
}

/* ---------- 1-Tap Cross-Device Pairing Code (Windows <-> Android) ---------- */
export function createPairingCode(state) {
  const s = state?.sync || {};
  if (!isSyncConfigured(state)) {
    throw new Error('Set up GitHub Gist or Supabase sync on this device before creating a Pairing Code.');
  }
  const bundle = s.provider === 'supabase'
    ? { p: 'supabase', u: s.url, k: s.anonKey, i: s.syncId, a: s.autoSync !== false }
    : { p: 'github', t: s.ghToken, g: s.gistId || '', a: s.autoSync !== false };
  const json = JSON.stringify(bundle);
  const encoded = typeof btoa === 'function'
    ? btoa(unescape(encodeURIComponent(json)))
    : Buffer.from(json, 'utf8').toString('base64');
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
    json = typeof atob === 'function'
      ? decodeURIComponent(escape(atob(b64)))
      : Buffer.from(b64, 'base64').toString('utf8');
  } catch {
    throw new Error('Invalid pairing code — copy the full code and try again.');
  }
  const data = JSON.parse(json);
  if (data.p === 'supabase' && data.u && data.k && data.i) {
    return {
      provider: 'supabase',
      url: String(data.u),
      anonKey: String(data.k),
      syncId: String(data.i),
      autoSync: data.a !== false,
    };
  }
  if (data.p === 'github' && data.t) {
    return {
      provider: 'github',
      ghToken: String(data.t),
      gistId: String(data.g || ''),
      autoSync: data.a !== false,
    };
  }
  throw new Error('Pairing code is incomplete or unrecognized.');
}

// Backwards-compatible exports
export const pushStateToSupabase = pushStateToCloud;
export const pullStateFromSupabase = pullStateFromCloud;
