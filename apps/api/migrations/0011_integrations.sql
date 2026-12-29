ALTER TABLE settings ADD COLUMN calendars TEXT NOT NULL DEFAULT '[]';

-- Private capabilities never enter settings, agent responses or JSON backups.
CREATE TABLE integrations (
 id INTEGER PRIMARY KEY CHECK(id=1),
 agenda TEXT, feed TEXT, feed_hash TEXT, mailbox_nonce TEXT,
 last_sent TEXT, last_error TEXT
) STRICT;
INSERT INTO integrations(id) VALUES(1);
CREATE TABLE agenda_runs (
 day TEXT PRIMARY KEY, attempts INTEGER NOT NULL, retry_at INTEGER, state TEXT NOT NULL
) STRICT;
CREATE TABLE incoming_mail (
 message_hash TEXT PRIMARY KEY, received_at INTEGER NOT NULL
) STRICT;
