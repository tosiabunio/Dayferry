CREATE TABLE agent_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT UNIQUE,
  scope TEXT NOT NULL CHECK(scope IN ('read','write')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  CHECK ((revoked_at IS NULL) = (token_hash IS NOT NULL))
) STRICT;

CREATE TABLE agent_history (
  id INTEGER PRIMARY KEY,
  token_id TEXT NOT NULL REFERENCES agent_tokens(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  operation TEXT NOT NULL,
  target TEXT,
  status INTEGER NOT NULL
) STRICT;
CREATE INDEX agent_history_by_token ON agent_history(token_id, id DESC);
