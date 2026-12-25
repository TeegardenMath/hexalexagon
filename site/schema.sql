-- Hexalexagon's own site: the whole database. Safe to run again.
-- No email address is ever stored: email_key is a keyed hash, only good for recognising the same address again.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, google_sub TEXT UNIQUE, email_key TEXT UNIQUE, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, exp INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS saves (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, v INTEGER NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL);
-- word suggestions ('words') and reports ('report'). who is '' for signed-out players, whose notes are only counted
CREATE TABLE IF NOT EXISTS notes (field TEXT NOT NULL, w TEXT NOT NULL, who TEXT NOT NULL, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, n INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (field, w, who));
CREATE INDEX IF NOT EXISTS notes_user ON notes(user_id);
CREATE TABLE IF NOT EXISTS links (hash TEXT PRIMARY KEY, email_key TEXT NOT NULL, exp INTEGER NOT NULL);
-- rate limits: k is a keyed hash, rows are cleared daily
CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS hits_k ON hits(k, t);
