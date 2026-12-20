BEGIN;

CREATE TABLE IF NOT EXISTS task_relations (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    related_task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT task_relations_pair_check CHECK (task_id < related_task_id),
    PRIMARY KEY (task_id, related_task_id)
);

CREATE INDEX IF NOT EXISTS task_relations_related_task_idx
    ON task_relations (related_task_id);

COMMIT;
