-- When the owner last changed each to-do, by the clock of the device the change was made on.
-- A change made offline and sent later is applied only if it is newer than this: the last
-- change wins. Changes the server makes itself (rolling over, renumbering, a repeating to-do's
-- new text) leave it alone, so they never make an owner's change look out of date.
ALTER TABLE todos ADD COLUMN edited_at text;
UPDATE todos SET edited_at = updated_at;
