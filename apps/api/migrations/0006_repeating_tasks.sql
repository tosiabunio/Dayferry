ALTER TABLE recurring_rules ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE recurring_rules ADD COLUMN weekdays TEXT NOT NULL DEFAULT '[]';
ALTER TABLE recurring_rules ADD COLUMN anchor_day INTEGER CHECK(anchor_day BETWEEN 1 AND 31);
ALTER TABLE recurring_rules ADD COLUMN split_from TEXT;
