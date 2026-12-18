-- Same tables as the Node server (server.mjs, src/accounts.mjs), plus avatars, login attempts and a write guard.
-- Users and workspaces are filled on the first request from src/seed.mjs (see ensureReady in src/accounts.ts).

CREATE TABLE account_users (
  id INTEGER PRIMARY KEY CHECK (id IN (1, 2)),
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  salt TEXT,
  hash TEXT              -- 'pbkdf2-sha256$<iterations>$<hex>', see src/password.ts
);

CREATE TABLE user_workspaces (
  user_id INTEGER PRIMARY KEY REFERENCES account_users(id),
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL  -- JSON state, checked by validateState in public/core.js
);

CREATE TABLE account_invites (
  user_id INTEGER PRIMARY KEY CHECK (user_id = 2),
  token_hash TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL,
  user_id INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE rating_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  score_delta INTEGER NOT NULL,
  details TEXT NOT NULL
);
CREATE INDEX rating_events_user_day ON rating_events(user_id, day);

CREATE TABLE shared_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  note TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- Profile photos live in D1 (no file system on Workers). A D1 row holds at most 2 MB.
CREATE TABLE avatars (
  user_id INTEGER PRIMARY KEY CHECK (user_id IN (1, 2)),
  type TEXT NOT NULL,
  data BLOB NOT NULL,
  version INTEGER NOT NULL
);

-- Login rate limit by IP: 10 tries per 10 minutes (the Node server keeps this in memory).
CREATE TABLE login_attempts (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  until INTEGER NOT NULL
);

-- D1 has no BEGIN/COMMIT. A batch is one transaction, and a failing statement undoes it.
-- After an UPDATE that must change a row we insert changes() here: 0 breaks the CHECK. See src/db.ts.
CREATE TABLE write_guard (changed INTEGER NOT NULL CHECK (changed > 0));
