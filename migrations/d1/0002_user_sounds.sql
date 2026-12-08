-- 0002_user_sounds: user-uploaded tap sound (alternative to the built-in WAV).
-- One row per user (PRIMARY KEY user_id): latest upload replaces the previous.
-- BLOB holds the raw audio bytes (mp3/wav/etc); mime lets the client play it.
CREATE TABLE IF NOT EXISTS user_sounds (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
