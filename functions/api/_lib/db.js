// D1 helpers. `db` is the bound D1 database (env.DB after binding in
// wrangler.toml `d1_databases`).

// Upsert a user from a verified Google id_token payload.
// payload: { sub, email, name, picture, ... }
export async function upsertGoogleUser(db, payload) {
  const name = payload.name || payload.email || 'Runner';
  const avatar = payload.picture || null;
  const email = payload.email || null;

  const existing = await db
    .prepare('SELECT id, display_name, email, avatar_url, daily_target FROM users WHERE google_sub = ?')
    .bind(payload.sub)
    .first();

  if (existing) {
    await db
      .prepare('UPDATE users SET display_name = ?, email = ?, avatar_url = ? WHERE google_sub = ?')
      .bind(name, email || existing.email, avatar || existing.avatar_url, payload.sub)
      .run();
    return { ...existing, display_name: name, email: email || existing.email };
  }

  await db
    .prepare('INSERT INTO users (google_sub, display_name, email, avatar_url) VALUES (?, ?, ?, ?)')
    .bind(payload.sub, name, email, avatar)
    .run();

  const created = await db
    .prepare('SELECT id, display_name, email, avatar_url, daily_target FROM users WHERE google_sub = ?')
    .bind(payload.sub)
    .first();
  return created;
}

// Fetch a user's current daily target.
export async function getDailyTarget(db, userId) {
  const row = await db.prepare('SELECT daily_target FROM users WHERE id = ?').bind(userId).first();
  return row?.daily_target ?? 10000;
}

export async function setDailyTarget(db, userId, steps) {
  await db.prepare('UPDATE users SET daily_target = ? WHERE id = ?').bind(steps, userId).run();
  return steps;
}

// Add N steps to today's run (HKT date supplied by caller), upserting the
// target for the day and re-deriving target_met. Returns the new total.
export async function addSteps(db, userId, date, n, target) {
  await db
    .prepare(
      `INSERT INTO daily_runs (user_id, run_date, steps, target, target_met)
       VALUES (?, ?, ?, ?, 0)
       ON CONFLICT(user_id, run_date) DO UPDATE SET
         steps = daily_runs.steps + excluded.steps,
         target = excluded.target,
         target_met = CASE WHEN (daily_runs.steps + excluded.steps) >= excluded.target
                           AND excluded.target > 0 THEN 1 ELSE 0 END`
    )
    .bind(userId, date, n, target)
    .run();

  const row = await db
    .prepare('SELECT steps, target, target_met FROM daily_runs WHERE user_id = ? AND run_date = ?')
    .bind(userId, date)
    .first();
  return row;
}

export async function resetToday(db, userId, date, target) {
  await db
    .prepare(
      `INSERT INTO daily_runs (user_id, run_date, steps, target, target_met)
       VALUES (?, ?, 0, ?, 0)
       ON CONFLICT(user_id, run_date) DO UPDATE SET
         steps = 0, target = excluded.target, target_met = 0`
    )
    .bind(userId, date, target)
    .run();
  return { steps: 0, target, target_met: 0 };
}

// Return every run row for a user in a given year (for the graph).
export async function yearGraph(db, userId, year) {
  const rows = await db
    .prepare(
      `SELECT run_date, steps, target, target_met FROM daily_runs
       WHERE user_id = ? AND substr(run_date, 1, 4) = ?
       ORDER BY run_date ASC`
    )
    .bind(userId, String(year))
    .all();
  return rows.results; // [{ run_date, steps, target, target_met }]
}

// Distinct years this user has runs in, newest first.
export async function yearsForUser(db, userId) {
  const rows = await db
    .prepare('SELECT DISTINCT substr(run_date, 1, 4) AS y FROM daily_runs WHERE user_id = ? ORDER BY y DESC')
    .bind(userId)
    .all();
  return rows.results.map((r) => Number(r.y));
}

// --- Share tokens --------------------------------------------------------

export async function createShareToken(db, userId) {
  // Idempotent: return the user's existing active token instead of minting a
  // new one on every click (old tokens would just keep piling up).
  const existing = await db
    .prepare('SELECT token FROM share_tokens WHERE user_id = ? AND revoked = 0 LIMIT 1')
    .bind(userId)
    .first();
  if (existing) return existing.token;

  const token = crypto.randomUUID().replace(/-/g, ''); // 32 hex chars
  await db
    .prepare('INSERT INTO share_tokens (token, user_id) VALUES (?, ?)')
    .bind(token, userId)
    .run();
  return token;
}

// Resolve a share token to the owner's user row (null if unknown/revoked).
export async function resolveShareToken(db, token) {
  if (!token || !/^[a-f0-9]{32}$/i.test(token)) return null;
  return await db
    .prepare(
      `SELECT u.id, u.display_name, u.daily_target
       FROM share_tokens st JOIN users u ON u.id = st.user_id
       WHERE st.token = ? AND st.revoked = 0`
    )
    .bind(token)
    .first();
}
