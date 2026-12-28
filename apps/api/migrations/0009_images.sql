CREATE TABLE task_images (
 id TEXT PRIMARY KEY,
 todo_id TEXT NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
 full BLOB NOT NULL,
 thumb BLOB NOT NULL
) STRICT;
CREATE INDEX task_images_todo ON task_images(todo_id);
CREATE VIEW todos_with_images AS
 SELECT t.*, (SELECT json_group_array(id ORDER BY rowid) FROM task_images WHERE todo_id=t.id) AS image_ids
 FROM todos t;
