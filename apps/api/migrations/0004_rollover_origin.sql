-- Preserve the original day for a completion sent offline before rollover.
ALTER TABLE todos ADD COLUMN rolled_from text;
