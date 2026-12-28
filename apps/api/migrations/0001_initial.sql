-- Dayferry's first schema. Conventions, kept by every later migration:
--   ids are UUIDs as text;
--   moments are ISO 8601 UTC text from Date.toISOString(), so they compare as text;
--   calendar dates are YYYY-MM-DD text;
--   booleans are 0 or 1;
--   rows people make are deleted softly (deleted_at), so a deletion can be undone.

-- The owner. One instance has one, but the sign-in does not depend on that.
CREATE TABLE users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text,
  google_subject text UNIQUE,
  created_at text NOT NULL,
  last_sign_in_at text
) STRICT;

-- Browser sessions. Only a hash of the token is kept; the token itself is in the cookie.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at text NOT NULL,
  expires_at text NOT NULL
) STRICT;
CREATE INDEX sessions_by_expiry ON sessions (expires_at);

-- Groups of undated lists, shown as tabs above them.
CREATE TABLE tabs (
  id text PRIMARY KEY,
  name text NOT NULL,
  position text NOT NULL,
  created_at text NOT NULL,
  updated_at text NOT NULL,
  deleted_at text
) STRICT;

-- Undated lists, such as "Someday" or "Books to read".
CREATE TABLE lists (
  id text PRIMARY KEY,
  tab_id text NOT NULL REFERENCES tabs,
  name text NOT NULL,
  position text NOT NULL,
  created_at text NOT NULL,
  updated_at text NOT NULL,
  deleted_at text
) STRICT;
CREATE INDEX lists_by_tab ON lists (tab_id) WHERE deleted_at IS NULL;

-- A to-do that comes back: every `every` units from start_date, until end_date if there is one.
CREATE TABLE recurring_rules (
  id text PRIMARY KEY,
  text text NOT NULL,
  unit text NOT NULL CHECK (unit IN ('day', 'week', 'month', 'year')),
  every integer NOT NULL CHECK (every >= 1),
  start_date text NOT NULL,
  end_date text,
  created_at text NOT NULL,
  updated_at text NOT NULL,
  deleted_at text,
  CHECK (end_date IS NULL OR end_date >= start_date)
) STRICT;

-- A to-do sits either on a day or in a list, never both and never neither.
CREATE TABLE todos (
  id text PRIMARY KEY,
  text text NOT NULL,
  notes text NOT NULL DEFAULT '',
  done integer NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  done_at text,
  day text,
  list_id text REFERENCES lists,
  -- Fractional index: sorts the to-dos of one day or one list.
  position text NOT NULL,
  -- Set when the to-do is an instance of a recurring rule, with the date it stands for.
  rule_id text REFERENCES recurring_rules,
  occurrence text,
  created_at text NOT NULL,
  updated_at text NOT NULL,
  deleted_at text,
  CHECK ((day IS NULL) <> (list_id IS NULL)),
  CHECK ((rule_id IS NULL) = (occurrence IS NULL)),
  UNIQUE (rule_id, occurrence)
) STRICT;
CREATE INDEX todos_by_day ON todos (day, position) WHERE deleted_at IS NULL;
CREATE INDEX todos_by_list ON todos (list_id, position) WHERE deleted_at IS NULL;

-- The owner's preferences and the server's bookkeeping. Always exactly one row.
CREATE TABLE settings (
  id integer PRIMARY KEY CHECK (id = 1),
  timezone text NOT NULL DEFAULT 'Europe/Warsaw',
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark')),
  columns integer NOT NULL DEFAULT 5 CHECK (columns IN (1, 3, 5, 7)),
  text_size text NOT NULL DEFAULT 'm' CHECK (text_size IN ('s', 'm', 'l')),
  spacing text NOT NULL DEFAULT 'm' CHECK (spacing IN ('s', 'm', 'l')),
  show_completed integer NOT NULL DEFAULT 1 CHECK (show_completed IN (0, 1)),
  ruled_lines integer NOT NULL DEFAULT 1 CHECK (ruled_lines IN (0, 1)),
  start_on text NOT NULL DEFAULT 'today' CHECK (start_on IN ('today', 'yesterday')),
  accent text NOT NULL DEFAULT '',
  lists_collapsed integer NOT NULL DEFAULT 0 CHECK (lists_collapsed IN (0, 1)),
  -- Unfinished to-dos before this date have been moved to it.
  last_rollover text,
  -- Instances of recurring rules exist up to this date.
  generated_until text
) STRICT;
INSERT INTO settings (id) VALUES (1);
