BEGIN;

ALTER TABLE users
    ALTER COLUMN name DROP NOT NULL,
    ALTER COLUMN city DROP NOT NULL,
    ALTER COLUMN contact DROP NOT NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS telegram_id BIGINT,
    ADD COLUMN IF NOT EXISTS google_sub TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id_unique
    ON users (telegram_id)
    WHERE telegram_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub_unique
    ON users (google_sub)
    WHERE google_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS charter_acceptances (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    charter_version TEXT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acceptance_method TEXT NOT NULL
        CHECK (acceptance_method IN ('telegram', 'google'))
);

CREATE INDEX IF NOT EXISTS idx_charter_acceptances_user
    ON charter_acceptances (user_id, accepted_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE
    ON charter_acceptances TO sterkuser;

GRANT USAGE, SELECT, UPDATE
    ON SEQUENCE charter_acceptances_id_seq TO sterkuser;

COMMIT;
