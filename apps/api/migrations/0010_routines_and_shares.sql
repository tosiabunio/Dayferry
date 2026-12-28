ALTER TABLE recurring_rules ADD COLUMN reset_checks INTEGER NOT NULL DEFAULT 0 CHECK(reset_checks IN (0,1));
CREATE TABLE list_shares (
 list_id TEXT PRIMARY KEY REFERENCES lists(id) ON DELETE CASCADE,
 token_hash TEXT UNIQUE NOT NULL,
 message TEXT NOT NULL,
 expires_at TEXT
) STRICT;
CREATE TRIGGER revoke_list_share AFTER UPDATE OF deleted_at ON lists
WHEN NEW.deleted_at IS NOT NULL BEGIN DELETE FROM list_shares WHERE list_id=NEW.id; END;
