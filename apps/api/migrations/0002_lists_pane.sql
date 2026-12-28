-- The height of the lists pane under the days, in pixels, on a PC.
ALTER TABLE settings ADD COLUMN lists_height integer NOT NULL DEFAULT 260
  CHECK (lists_height BETWEEN 80 AND 2000);
