/* ==========================================================================
   Mingming — Optional Supabase Cloud Sync (Zero Dependencies)
   Keeps localStorage as default offline source of truth.
   When configured, pushes/pulls your JSON snapshot via Supabase PostgREST.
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

function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

export async function pushStateToSupabase(state) {
  const { url, anonKey, syncId } = state.sync || {};
  if (!url || !anonKey || !syncId) {
    throw new Error('Fill in Supabase URL, Anon Key, and your personal Sync ID first.');
  }
  const endpoint = `${cleanUrl(url)}/rest/v1/mingming_sync?on_conflict=sync_id`;
  // Never upload your local API keys or sync credentials in plaintext if you want extra safety
  const safePayload = structuredClone ? structuredClone(state) : JSON.parse(JSON.stringify(state));
  if (safePayload.settings) safePayload.settings.aiApiKey = '';
  if (safePayload.sync) { safePayload.sync.anonKey = ''; }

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
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Push failed (HTTP ${res.status}): ${txt.slice(0, 120)}`);
  }
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export async function pullStateFromSupabase(state) {
  const { url, anonKey, syncId } = state.sync || {};
  if (!url || !anonKey || !syncId) {
    throw new Error('Fill in Supabase URL, Anon Key, and your personal Sync ID first.');
  }
  const endpoint = `${cleanUrl(url)}/rest/v1/mingming_sync?sync_id=eq.${encodeURIComponent(syncId.trim())}&select=payload,updated_at`;
  const res = await fetch(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });
  if (!res.ok) throw new Error(`Pull failed (HTTP ${res.status})`);
  const rows = await res.json();
  if (!rows || !rows.length || !rows[0].payload) {
    throw new Error('No cloud snapshot found for that Sync ID yet. Push from one device first!');
  }
  const remote = rows[0].payload;
  // Preserve local credentials & API key
  remote.sync = { ...state.sync, lastSynced: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  if (state.settings?.aiApiKey) {
    remote.settings = { ...remote.settings, aiApiKey: state.settings.aiApiKey };
  }
  return remote;
}
