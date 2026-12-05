BEGIN;

ALTER TABLE users
    DROP CONSTRAINT users_status_check;

ALTER TABLE users
    ADD CONSTRAINT users_status_check
    CHECK (status IN ('pending_charter', 'active', 'blocked'));

CREATE TABLE auth_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ
);

CREATE INDEX idx_auth_sessions_user
    ON auth_sessions (user_id, expires_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE
    ON auth_sessions TO sterkuser;

GRANT USAGE, SELECT, UPDATE
    ON SEQUENCE auth_sessions_id_seq TO sterkuser;

COMMIT;
