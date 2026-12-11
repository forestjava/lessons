CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT '',
    price NUMERIC(12,2) NOT NULL DEFAULT 0,
    assignee VARCHAR(150) DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'Новая',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    key VARCHAR(50),
    project VARCHAR(20),
    stage VARCHAR(100),
    category VARCHAR(200),
    complexity INTEGER,
    priority VARCHAR(20),
    currency VARCHAR(10) NOT NULL DEFAULT 'USDT',
    has_blocker BOOLEAN NOT NULL DEFAULT FALSE,
    blocker_description TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS tasks_key_unique_idx ON tasks (key);
