ALTER TABLE todos ADD COLUMN highlight TEXT CHECK (highlight IN ('yellow','orange','pink','purple','blue','green'));
ALTER TABLE recurring_rules ADD COLUMN highlight TEXT CHECK (highlight IN ('yellow','orange','pink','purple','blue','green'));
