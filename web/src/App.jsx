import { useEffect, useMemo, useState } from 'react';
import ContributionGrid from './components/ContributionGrid.jsx';
import * as backend from './lib/backend.js';
import { dayState } from './lib/store.js';
import { hktToday, hktCurrentYear } from './lib/dates.js';
import { unlockAudio, beep, setSource, resetSource } from './lib/beep.js';
import './App.css';

// ── Share view (read-only, no auth) ─────────────────────────────────────
function ShareView({ token }) {
  // All hooks live up here, BEFORE any conditional return. Calling useState
  // after an early `return` breaks React's rules-of-hooks and unmounts the
  // whole tree — that is exactly the "black screen" a share link was showing.
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [selYear, setSelYear] = useState(hktCurrentYear());
  const [yearOpen, setYearOpen] = useState(false);

  useEffect(() => {
    backend.shareData(token).then((d) => {
      setData(d);
      // Land on the newest year that actually has data.
      const yrs = d?.years?.length ? d.years : [hktCurrentYear()];
      setSelYear(yrs[0]);
    }).catch((e) => setErr(e.message));
  }, [token]);

  if (err) return <div className="rf-app"><p style={{ color: 'var(--rf-muted)' }}>Share link not found or expired.</p></div>;
  if (!data) return <div className="rf-app"><p style={{ color: 'var(--rf-muted)' }}>Loading…</p></div>;

  const years = data.years?.length ? data.years : [selYear];
  const runs = data.runs || {};

  return (
    <div className="rf-app">
      <header className="rf-header">
        <div className="rf-logo">Running&nbsp;Fan</div>
        <div className="rf-tagline">Shared by {data.owner?.name || 'a runner'}</div>
      </header>
      <main className="rf-main">
        <section className="rf-graph-panel">
          <div className="rf-graph-head-row">
            <h2 className="rf-section-title">{selYear} running graph</h2>
            {years.length > 1 && (
              <div className="rf-year-wrap">
                <button type="button" className="rf-year-btn"
                  aria-haspopup="true" aria-expanded={yearOpen}
                  onClick={() => setYearOpen((v) => !v)}>
                  {selYear} <span className="rf-year-caret">▾</span>
                </button>
                {yearOpen && (
                  <ul className="rf-year-menu" role="menu">
                    {years.map((y) => (
                      <li key={y}>
                        <button type="button"
                          className={`rf-year-item${y === selYear ? ' rf-year-active' : ''}`}
                          onClick={() => { setSelYear(y); setYearOpen(false); }}>
                          {y}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <ContributionGrid runs={runs} fallbackTarget={data.target ?? 10000} year={selYear} />
          <p style={{ color: 'var(--rf-muted)', fontSize: 13, marginTop: 10 }}>
            Read-only view ·{" "}
            <a href="/" style={{ color: 'var(--rf-accent)' }}>Start your own Running Fan</a>
          </p>
        </section>
      </main>
    </div>
  );
}

// ── Sign-in gate (API mode, not logged in) ──────────────────────────────
function SignInGate() {
  return (
    <div className="rf-app rf-signin">
      <header className="rf-header">
        <div className="rf-logo">Running&nbsp;Fan</div>
        <div className="rf-tagline">Make every step count</div>
      </header>
      <main className="rf-main">
        <div style={{ textAlign: 'center', padding: '40px 20px' }}>
          <p style={{ color: 'var(--rf-muted)', fontSize: 15, marginBottom: 24 }}>
            Sign in to log your runs and keep your habit graph in sync.
          </p>
          <button
            type="button"
            className="rf-tap-btn"
            style={{ maxWidth: 320, margin: '0 auto', padding: '18px 28px', fontSize: 18, display: 'block' }}
            onClick={() => backend.signIn('/')}
          >
            Sign in with Google
          </button>
          <p style={{ color: 'var(--rf-muted)', fontSize: 12, marginTop: 16 }}>
            No account is created — Google auth, no password to store.
          </p>
        </div>
      </main>
    </div>
  );
}

// ── Main authenticated app ───────────────────────────────────────────────
export default function App() {
  // Detect /share/<token> on load (SPA catch-all serves index.html for all paths)
  const pathToken = useMemo(() => {
    const m = window.location.pathname.match(/^\/share\/([a-f0-9]{32})$/i);
    return m ? m[1] : null;
  }, []);

  if (pathToken) return <ShareView token={pathToken} />;

  return <MainApp />;
}

function MainApp() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [record, setRecord] = useState({ dailyTarget: 10000, runs: {}, years: [] });
  const [displayGraph, setDisplayGraph] = useState({ year: hktCurrentYear(), runs: {}, target: 10000 });
  const [targetInput, setTargetInput] = useState(10000);
  const [soundOn, setSoundOn] = useState(false);
  // Tap-sound library: `soundFiles` = uploaded files [{id, filename, mime, size}];
  // `activeSound` = 'default' or a file id (what the tap plays); `activeUrl` =
  // the current Blob URL of the active file (null when the default beep is on).
  const [soundFiles, setSoundFiles] = useState([]);
  const [activeSound, setActiveSound] = useState('default');
  const [activeUrl, setActiveUrl] = useState(null);
  // `pendingSound` = picked File not yet uploaded; `savingSound` = in flight.
  const [pendingSound, setPendingSound] = useState(null);
  const [savingSound, setSavingSound] = useState(false);
  const [soundMsg, setSoundMsg] = useState('');
  const [shareUrl, setShareUrl] = useState(null);
  const [shareCopied, setShareCopied] = useState(false);
  // Mobile-reliable audio: a pre-generated 660 Hz sine WAV (data URI) played
  // via <audio>. WebAudio's AudioContext is often stuck 'suspended' on
  // iOS Safari / Android Chrome even after priming; data-URI <audio>
  // reliably respects the mobile autoplay policy. Unlock on toggle 'on'
  // (a user gesture) via play→pause; each tap just calls beep().
  // NOTE: unlockAudio() must be called directly here — NOT via a helper
  // that checks `soundOn` (stale closure: in onChange, soundOn is still the
  // pre-render value, so `if (soundOn) unlockAudio()` would be a no-op).
  const [locked, setLocked] = useState(false);
  const [flash, setFlash] = useState(false);
  const [selYear, setSelYear] = useState(hktCurrentYear());
  const [yearOpen, setYearOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const today = hktToday();
  const curYear = hktCurrentYear();
  const todayRun = record.runs?.[today] || { steps: 0, target: record.dailyTarget };
  const todaySteps = todayRun.steps ?? 0;
  const todayState = dayState(todayRun, record.dailyTarget);

  useEffect(() => {
    backend.init().then((initState) => {
      setUser(backend.user());
      setRecord({ dailyTarget: initState.dailyTarget, runs: initState.graph.runs, years: initState.years });
      setDisplayGraph(initState.graph);
      setTargetInput(initState.dailyTarget);
      setReady(true);
      // Load the tap-sound library once. The active file is cached as a Blob
      // URL → zero per-tap network. Default = the built-in 660 Hz beep.
      if (backend.mode() === 'api' && backend.user()) {
        backend.listSounds().then(({ active, files }) => {
          setSoundFiles(files);
          applySound(active, files);
        });
      }
    });
  }, []);

  // Point playback at a sound ('default' or a file id) and persist the choice.
  // Never deletes uploads — the built-in beep and every file coexist.
  async function applySound(id, files) {
    const list = files || soundFiles;
    if (id === 'default') {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      setActiveUrl(null);
      resetSource();
      setActiveSound('default');
      if (backend.mode() === 'api') backend.setActiveSound('default').catch(() => {});
      return;
    }
    const f = list.find((x) => String(x.id) === String(id));
    if (!f) return; // id not in library (deleted) → ignore
    const url = await backend.downloadSound(f.id, f.mime);
    if (url) {
      setActiveUrl((old) => { if (old && old !== url) URL.revokeObjectURL(old); return url; });
      setSource(url);
    }
    setActiveSound(id);
    if (backend.mode() === 'api') backend.setActiveSound(id).catch(() => {});
  }

  // --- Upload / switch / delete tap sounds ---------------------------------
  function handlePickSound(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // allow re-picking the same file
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg)$/i.test(file.name)) {
      setSoundMsg('Pick an audio file (mp3/wav/…)');
      setTimeout(() => setSoundMsg(''), 2500);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSoundMsg('Max 5 MB');
      setTimeout(() => setSoundMsg(''), 2500);
      return;
    }
    // Preview locally first — playable before it's uploaded anywhere.
    const localUrl = URL.createObjectURL(file);
    setPendingSound({ file, localUrl });
    setSource(localUrl);
    unlockAudio(); // user gesture (the click) — unlock with the new source
    setSoundMsg('Picked — press Save to keep it');
  }

  async function handleSaveSound() {
    if (!pendingSound || savingSound) return;
    setSavingSound(true);
    setSoundMsg('Saving…');
    try {
      const up = await backend.uploadSound(pendingSound.file);
      // Discard the local preview URL; we'll stream the server copy.
      if (pendingSound.localUrl) URL.revokeObjectURL(pendingSound.localUrl);
      setPendingSound(null);
      // Add to the library list + activate the new file (download its bytes).
      const next = [...soundFiles, { id: up.id, filename: up.filename, mime: up.mime, size: up.size }];
      setSoundFiles(next);
      const url = await backend.downloadSound(up.id, up.mime);
      if (url) {
        setActiveUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
        setSource(url);
      }
      setActiveSound(up.id);
      if (backend.mode() === 'api') backend.setActiveSound(up.id).catch(() => {});
      setSoundMsg('Saved & active ✓');
    } catch (e) {
      setSoundMsg(e.message || 'Save failed');
    } finally {
      setSavingSound(false);
      setTimeout(() => setSoundMsg(''), 2500);
    }
  }

  // Switch to an existing library file (or the built-in default). Non-destructive.
  function handleSelectSound(id) {
    applySound(id);
  }

  // Permanently remove one file. If it was active, fall back to the default.
  async function handleDeleteSound(id) {
    const target = soundFiles.find((f) => String(f.id) === String(id));
    const wasActive = String(activeSound) === String(id);
    setSoundFiles((cur) => cur.filter((f) => String(f.id) !== String(id)));
    if (backend.mode() === 'api') {
      await backend.deleteSound(id).catch(() => {});
      if (wasActive) {
        // Local active URL (if any) still points at the now-deleted file.
        if (activeUrl) { URL.revokeObjectURL(activeUrl); setActiveUrl(null); }
        resetSource();
        setActiveSound('default');
        backend.setActiveSound('default').catch(() => {});
      }
    } else if (wasActive) {
      resetSource(); setActiveSound('default');
    }
    setSoundMsg(`Removed ${target?.filename || 'sound'}`);
    setTimeout(() => setSoundMsg(''), 2500);
  }

  // When year selector changes, load that year's graph
  useEffect(() => {
    if (!ready) return;
    if (selYear === curYear) return; // already loaded
    backend.loadYear(selYear).then((g) => {
      setDisplayGraph(g);
      if (g.years?.length) setRecord((r) => ({ ...r, years: g.years }));
    }).catch(() => {});
  }, [selYear, ready, curYear]);

  async function handleTap() {
    if (busy) return;
    setBusy(true);
    try {
      if (soundOn) beep(); // plays the pre-generated WAV (data URI) — reliable on mobile
      const res = await backend.addSteps(10);
      // Update today's run in record
      setRecord((r) => {
        const runs = { ...r.runs };
        runs[today] = { steps: res.steps, target: res.target, target_met: res.target_met };
        return { ...r, runs };
      });
      // If we're displaying the current year, also update the graph
      if (selYear === curYear) {
        setDisplayGraph((g) => ({ ...g, runs: { ...g.runs, [today]: { steps: res.steps, target: res.target, target_met: res.target_met } } }));
      }
      setFlash(true);
      setTimeout(() => setFlash(false), 160);
    } catch (e) {
      console.error('addSteps failed:', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    try {
      const res = await backend.resetToday();
      setRecord((r) => {
        const runs = { ...r.runs };
        runs[today] = { steps: 0, target: res.target, target_met: 0 };
        return { ...r, runs };
      });
      if (selYear === curYear) {
        setDisplayGraph((g) => ({ ...g, runs: { ...g.runs, [today]: { steps: 0, target: res.target, target_met: 0 } } }));
      }
    } catch (e) { console.error(e.message); }
  }

  async function handleSaveTarget() {
    const t = Math.max(0, Math.floor(Number(targetInput) || 0));
    setTargetInput(t);
    try {
      const res = await backend.setTarget(t);
      setRecord((r) => ({ ...r, dailyTarget: res.daily_target }));
      setDisplayGraph((g) => ({ ...g, target: res.daily_target }));
    } catch (e) { console.error(e.message); }
  }

  async function handleShare() {
    try {
      const res = await backend.createShare();
      setShareUrl(res.share_url);
      await copyText(res.share_url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch (e) { console.error(e.message); }
  }

  // Best-effort clipboard write with a fallback for restricted contexts.
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {}
  }

  async function handleLogout() {
    await backend.logout();
    setUser(null);
    setShareUrl(null);
  }

  const isApi = backend.mode() === 'api';

  if (!ready) return <div className="rf-app"><p style={{ color: 'var(--rf-muted)' }}>Loading…</p></div>;

  // Not logged in + API mode → show sign-in gate
  if (isApi && !user) return <SignInGate />;

  return (
    <div className="rf-app">
      <header className="rf-header">
        <div className="rf-logo">Running&nbsp;Fan</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {isApi && user && (
            <span style={{ fontSize: 13, color: 'var(--rf-muted)' }}>{user.name}</span>
          )}
          {isApi && user && (
            <button type="button" className="rf-ghost-btn" style={{ padding: '6px 12px' }} onClick={handleLogout}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <main className="rf-main">
        <section className="rf-tap-panel">
          <div className="rf-tap-left">
            <span className="rf-kicker">Today · {today}</span>
            <div className="rf-steps">
              <span className="rf-steps-num">{todaySteps.toLocaleString()}</span>
              <span className="rf-steps-goal">/ {record.dailyTarget.toLocaleString()}</span>
            </div>
            <div className={`rf-state-badge rf-state-${todayState}`}>
              {todayState === 'met' && 'Target met 🎉'}
              {todayState === 'started' && `On the way · ${(record.dailyTarget - todaySteps).toLocaleString()} to go`}
              {todayState === 'none' && 'No run yet today'}
            </div>
          </div>

          <button
            type="button"
            className={`rf-tap-btn ${flash ? 'rf-tap-btn-flash' : ''}`}
            onClick={handleTap}
            disabled={busy}
          >
            10 Steps!
          </button>

          <div className="rf-controls">
            <button type="button" className={`rf-ghost-btn${locked ? ' rf-disabled' : ''}`} disabled={locked} onClick={handleReset}>
              Set Zero
            </button>
            <button type="button" className={`rf-lock-btn${locked ? ' rf-locked' : ''}`}
              aria-pressed={locked} title={locked ? 'Unlock Set Zero' : 'Lock Set Zero'}
              onClick={() => setLocked((v) => !v)}>
              {locked ? '🔒' : '🔓'}
            </button>
            <label className="rf-switch">
              <input type="checkbox" checked={soundOn}
                onChange={(e) => {
                  setSoundOn(e.target.checked);
                  if (e.target.checked) unlockAudio(); // prime inside this gesture
                }} />
              <span className="rf-switch-track" aria-hidden="true" />
              Sound
            </label>
            {isApi && user && (
              <div className="rf-sound-panel">
                <div className="rf-sound-row">
                  <input type="file" id="rf-sound-file" accept="audio/*" hidden onChange={handlePickSound} />
                  <button type="button" className="rf-ghost-btn" style={{ padding: '6px 12px' }}
                    onClick={() => document.getElementById('rf-sound-file').click()}>
                    {pendingSound ? 'Re-pick' : 'Upload sound'}
                  </button>
                  {pendingSound && (
                    <button type="button" className="rf-ghost-btn" style={{ padding: '6px 12px' }}
                      disabled={savingSound} onClick={handleSaveSound}>
                      {savingSound ? 'Saving…' : 'Save'}
                    </button>
                  )}
                </div>

                {/* The list: built-in default + every uploaded file. Click a row
                    to make it active (non-destructive); × removes one file. */}
                <div className="rf-sound-list">
                  <div
                    className={`rf-sound-item${activeSound === 'default' ? ' rf-sound-active' : ''}`}
                    onClick={() => handleSelectSound('default')}
                    role="button" tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleSelectSound('default')}
                  >
                    <span className="rf-sound-check">{activeSound === 'default' ? '●' : '○'}</span>
                    <span className="rf-sound-name">Default beep</span>
                  </div>

                  {soundFiles.map((f) => (
                    <div
                      key={f.id}
                      className={`rf-sound-item${String(activeSound) === String(f.id) ? ' rf-sound-active' : ''}`}
                      onClick={() => handleSelectSound(f.id)}
                      role="button" tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && handleSelectSound(f.id)}
                    >
                      <span className="rf-sound-check">{String(activeSound) === String(f.id) ? '●' : '○'}</span>
                      <span className="rf-sound-name" title={f.filename}>{f.filename}</span>
                      <button
                        type="button"
                        className="rf-sound-del" title={`Remove ${f.filename}`}
                        onClick={(e) => { e.stopPropagation(); handleDeleteSound(f.id); }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {soundMsg && (
                  <div className="rf-sound-msg" style={{ fontSize: 12, color: 'var(--rf-muted)' }}>{soundMsg}</div>
                )}
              </div>
            )}
            <div className="rf-target-inline">
              <label htmlFor="rf-target">Target</label>
              <input id="rf-target" type="number" min="0" step="100" value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)} />
              <button type="button" onClick={handleSaveTarget}>Save</button>
            </div>
          </div>
        </section>

        <section className="rf-graph-panel">
          <div className="rf-graph-head-row">
            <h2 className="rf-section-title">{selYear} running graph</h2>
            <div className="rf-year-wrap">
              <button type="button" className="rf-year-btn"
                aria-haspopup="true" aria-expanded={yearOpen}
                title={record.years?.length === 1 ? 'More years will appear as history accumulates' : 'Choose a year'}
                onClick={() => setYearOpen((v) => !v)}>
                {selYear} <span className="rf-year-caret">▾</span>
              </button>
              {yearOpen && (
                <ul className="rf-year-menu" role="menu">
                  {(record.years?.length ? record.years : [curYear]).map((y) => (
                    <li key={y}>
                      <button type="button" className={`rf-year-item${y === selYear ? ' rf-year-active' : ''}`}
                        onClick={() => { setSelYear(y); setYearOpen(false); }}>
                        {y}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <ContributionGrid runs={displayGraph.runs || {}} fallbackTarget={displayGraph.target ?? record.dailyTarget} year={selYear} />
        </section>
      </main>

      {/* Share link */}
      {isApi && user && (
        <div style={{ marginTop: 16, textAlign: 'center', padding: '0 20px' }}>
          <button type="button" className="rf-ghost-btn" onClick={handleShare} style={{ padding: '8px 16px' }}>
            {shareUrl ? (shareCopied ? 'Copied! ✓' : 'Copy share link') : 'Get share link'}
          </button>
          {shareUrl && (
            <div style={{ marginTop: 8 }}>
              <code style={{ fontSize: 12, color: 'var(--rf-muted)', background: 'var(--rf-bg)', padding: '4px 8px', borderRadius: 6 }}>
                {shareUrl}
              </code>
            </div>
          )}
        </div>
      )}

      {user && (
        <footer className="rf-footer">
          Signed in as {user.name} · data syncs via Cloudflare D1
        </footer>
      )}
    </div>
  );
}
