BEGIN;

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS original_assignee VARCHAR(150),
  ADD COLUMN IF NOT EXISTS tester VARCHAR(150) NOT NULL DEFAULT '';

UPDATE tasks
SET original_assignee = NULLIF(assignee, '')
WHERE original_assignee IS NULL AND COALESCE(assignee, '') <> '';

CREATE TABLE IF NOT EXISTS task_status_history (
  id BIGSERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  from_status VARCHAR(50),
  to_status VARCHAR(50) NOT NULL,
  tester VARCHAR(150) NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT '',
  assignee VARCHAR(150) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS task_status_history_task_idx
  ON task_status_history (task_id, created_at, id);

COMMIT;
