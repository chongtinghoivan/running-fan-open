// Unified backend interface. Auto-detects at startup whether the Cloudflare
// Pages Functions API is live (deployed / `wrangler pages dev`):
//   - API mode   → calls /api/* (Google auth, D1 persistence, share link)
//   - local mode → falls back to localStorage so `npm run dev` still works
// The UI only ever talks to this module, so the swap is invisible to it.

import {
  loadRecord,
  addSteps as localAddSteps,
  resetToday as localResetToday,
  setDailyTarget as localSetTarget,
} from './store.js';
import { hktToday, hktCurrentYear } from './dates.js';

const state = { mode: 'local', user: null };

// Probe the API once. Proper JSON from /api/session means the backend is
// deployed; anything else (Vite returning index.html, no network, CORS)
// means local mode.
export async function init() {
  let session = null;
  try {
    const r = await fetch('/api/session', { headers: { accept: 'application/json' } });
    const ct = r.headers.get('content-type') || '';
    if (r.ok && ct.includes('application/json')) {
      session = await r.json();
      state.mode = 'api';
      state.user = session.user || null;
      // Not signed in → /api/graph would 401. Return an empty state so the
      // app can render the sign-in gate instead of hanging on "Loading…".
      if (!state.user) {
        return {
          dailyTarget: 10000,
          years: [hktCurrentYear()],
          graph: { year: hktCurrentYear(), target: 10000, runs: {}, years: [hktCurrentYear()] },
          todayRun: { steps: 0, target: 10000 },
        };
      }
      return refreshLocalState(); // load graph + today for the current year
    }
  } catch {
    /* fall through to local */
  }
  state.mode = 'local';
  state.user = null;
  return refreshLocalState();
}

// Load the current year's graph + target + today's numbers.
async function refreshLocalState() {
  const today = hktToday();
  const curYear = hktCurrentYear();
  let base = await loadRecord(); // local: from localStorage; api: see below
  if (state.mode === 'api') {
    const g = await getGraphFromApi(curYear);
    base = { dailyTarget: g.target, runs: g.runs };
    return {
      dailyTarget: g.target,
      years: g.years,
      graph: g,
      todayRun: g.runs[today] || { steps: 0, target: g.target },
    };
  }
  return {
    dailyTarget: base.dailyTarget,
    years: [curYear],
    graph: { year: curYear, target: base.dailyTarget, runs: base.runs, years: [curYear] },
    todayRun: base.runs[today] || { steps: 0, target: base.dailyTarget },
  };
}

// Fetch a given year's graph from the API.
async function getGraphFromApi(year) {
  const r = await fetch(`/api/graph?year=${year}`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('graph fetch failed: ' + r.status);
  return r.json();
}

// --- Public operations (mode-aware) -------------------------------------

export async function addSteps(n = 10) {
  if (state.mode === 'api') {
    const r = await fetch('/api/steps', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ steps: n }),
    });
    if (!r.ok) throw new Error('steps failed: ' + r.status);
    const res = await r.json();
    return res; // { date, steps, target, target_met }
  }
  const steps = await localAddSteps(n);
  const rec = await loadRecord();
  return { date: hktToday(), steps, target: rec.dailyTarget, target_met: steps >= rec.dailyTarget };
}

export async function resetToday() {
  if (state.mode === 'api') {
    const r = await fetch('/api/reset', { method: 'POST' });
    if (!r.ok) throw new Error('reset failed: ' + r.status);
    return r.json();
  }
  await localResetToday();
  const rec = await loadRecord();
  return { date: hktToday(), steps: 0, target: rec.dailyTarget, target_met: 0 };
}

export async function setTarget(target) {
  if (state.mode === 'api') {
    const r = await fetch('/api/target', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target }),
    });
    if (!r.ok) throw new Error('target failed: ' + r.status);
    return r.json();
  }
  const t = await localSetTarget(target);
  return { daily_target: t };
}

// Load a specific year's graph (for the year selector).
export async function loadYear(year) {
  if (state.mode === 'api') {
    return getGraphFromApi(year);
  }
  // Local: only the current year has data; older years are empty.
  if (Number(year) === hktCurrentYear()) {
    const rec = await loadRecord();
    return { year: Number(year), target: rec.dailyTarget, runs: rec.runs, years: [hktCurrentYear()] };
  }
  return { year: Number(year), target: 0, runs: {}, years: [hktCurrentYear()] };
}

// Start the Google OAuth flow (full-page redirect).
export function signIn(back) {
  const target = '/api/auth/google' + (back ? `?back=${encodeURIComponent(back)}` : '');
  window.location.assign(target);
}

export async function logout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {
    /* local mode has no session; nothing to clear server-side */
  }
  state.user = null;
}

// Create the read-only share link for the signed-in user.
export async function createShare() {
  const r = await fetch('/api/share', { method: 'POST' });
  if (!r.ok) throw new Error('share failed: ' + r.status);
  return r.json(); // { token, share_url }
}

// Read-only share view (what a friend's browser calls — no auth).
// A share link is ALWAYS for someone else's data, so always fetch from the
// API — not gated on init() having set mode==='api' (ShareView renders
// before init runs). Only fall back to local when no API is deployed at all
// (e.g. `npm run dev`), where a share link has no meaningful target.
export async function shareData(token) {
  try {
    const r = await fetch(`/api/share/${encodeURIComponent(token)}`, {
      headers: { accept: 'application/json' },
    });
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('application/json') && r.status === 404) return null;
    if (ct.includes('application/json') && r.ok) return r.json();
    throw new Error('share endpoint unavailable');
  } catch {
    // No API (local dev) → preview the user's own data as the share view.
    const rec = await loadRecord();
    return {
      owner: { name: '(local preview)' },
      target: rec.dailyTarget,
      today: hktToday(),
      years: [hktCurrentYear()],
      runs: rec.runs,
    };
  }
}

// --- User-uploaded tap sound (alternative to the built-in beep) ----------

// --- Tap-sound library -----------------------------------------------------
// `listSounds` returns the file list + which id is active. `uploadSound` adds
// a file (and auto-activates it). `setActiveSound` switches without deleting.
// `downloadSound` streams one file to a Blob URL for zero-delay playback.

export async function listSounds() {
  if (state.mode !== 'api') return { active: 'default', files: [] };
  try {
    const r = await fetch('/api/sounds');
    if (!r.ok) return { active: 'default', files: [] };
    const j = await r.json();
    return { active: j.active || 'default', files: j.files || [] };
  } catch {
    return { active: 'default', files: [] };
  }
}

export async function uploadSound(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  const data = btoa(bin);
  const r = await fetch('/api/sounds', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ filename: file.name, mime: file.type || 'audio/mpeg', data }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error || 'upload failed: ' + r.status);
  }
  return r.json(); // { ok, id, filename, mime, size }
}

export async function setActiveSound(id) {
  if (state.mode !== 'api') return;
  const r = await fetch('/api/sounds/active', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error || 'switch failed: ' + r.status);
  }
  return r.json(); // { active }
}

// Stream one file to an Object URL the caller can `setSource()` + revoke later.
export async function downloadSound(id, mime) {
  try {
    const r = await fetch(`/api/sounds/${encodeURIComponent(id)}`);
    if (!r.ok) return null;
    const blob = await r.blob();
    return URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: mime || 'audio/mpeg' }));
  } catch {
    return null;
  }
}

// Remove one uploaded file (the server falls back to the built-in beep if it
// was the active one).
export async function deleteSound(id) {
  if (state.mode !== 'api') return;
  await fetch(`/api/sounds/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function mode() {
  return state.mode;
}
export function user() {
  return state.user;
}
