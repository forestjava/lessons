BEGIN;
CREATE TABLE IF NOT EXISTS task_messages (
  id BIGSERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_name VARCHAR(150) NOT NULL,
  author_role VARCHAR(20) NOT NULL CHECK (author_role IN ('Разработчик', 'Тестировщик')),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS task_messages_task_idx ON task_messages (task_id, created_at, id);
COMMIT;
