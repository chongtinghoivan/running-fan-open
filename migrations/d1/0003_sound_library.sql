-- 0003_sound_library: replace the single-upload table (0002) with a per-user
-- library of tap-sound files + a pointer to which one is active.
-- 'default' = the built-in 660 Hz beep; otherwise a user_sound_files.id.

CREATE TABLE IF NOT EXISTS user_sound_files (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  filename   TEXT NOT NULL,
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sound_files_user ON user_sound_files (user_id);

-- Which sound plays: 'default' or the TEXT of a user_sound_files.id.
ALTER TABLE users ADD COLUMN active_sound TEXT NOT NULL DEFAULT 'default';

-- Migrate the 0002 single-upload table into the library (one file each).
INSERT INTO user_sound_files (user_id, filename, mime, data)
  SELECT user_id, 'Uploaded sound', mime, data FROM user_sounds;

-- Point each migrated user at their file.
UPDATE users
   SET active_sound = (SELECT CAST(sf.id AS TEXT)
                         FROM user_sound_files sf
                        WHERE sf.user_id = users.id
                        ORDER BY sf.id DESC
                        LIMIT 1)
 WHERE EXISTS (SELECT 1 FROM user_sounds us WHERE us.user_id = users.id);

DROP TABLE IF EXISTS user_sounds;
