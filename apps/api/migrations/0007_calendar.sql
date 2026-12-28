ALTER TABLE settings ADD COLUMN polish_holidays INTEGER NOT NULL DEFAULT 1 CHECK(polish_holidays IN (0,1));
ALTER TABLE settings ADD COLUMN swipe_tasks INTEGER NOT NULL DEFAULT 0 CHECK(swipe_tasks IN (0,1));
ALTER TABLE settings ADD COLUMN bullet_style TEXT NOT NULL DEFAULT 'plain' CHECK(bullet_style IN ('plain','circle','square','indent'));
ALTER TABLE settings ADD COLUMN day_labels TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(day_labels));
