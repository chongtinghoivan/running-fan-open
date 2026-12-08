-- Running Fan v0.2 — Cloudflare D1 schema.
-- Applied via `wrangler d1 migrations apply running-fan-db` (or the dashboard).

-- One row per Google identity.
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub    TEXT NOT NULL UNIQUE,      -- Google `sub` claim (stable)
  display_name  TEXT,
  email         TEXT,
  avatar_url    TEXT,
  daily_target  INTEGER NOT NULL DEFAULT 10000,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per user per HKT calendar day (the running log / graph source).
CREATE TABLE IF NOT EXISTS daily_runs (
  user_id    INTEGER NOT NULL,
  run_date   TEXT NOT NULL,               -- 'YYYY-MM-DD' in Asia/Hong_Kong
  steps      INTEGER NOT NULL DEFAULT 0,
  target     INTEGER NOT NULL,            -- target in force that day
  target_met INTEGER NOT NULL DEFAULT 0,  -- 0/1 denormalised for fast graph reads
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, run_date),
  FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE INDEX IF NOT EXISTS idx_runs_user_date ON daily_runs (user_id, run_date);

-- Read-only share tokens: one user grants an unguessable token; the token
-- maps back to that user for public viewing. revocable.
CREATE TABLE IF NOT EXISTS share_tokens (
  token      TEXT PRIMARY KEY,            -- 32+ random hex
  user_id    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked    INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users (id)
);
