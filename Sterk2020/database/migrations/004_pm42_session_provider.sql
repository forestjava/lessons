BEGIN;

ALTER TABLE auth_sessions
    ADD COLUMN auth_provider TEXT
    CHECK (auth_provider IN ('telegram', 'google'));

COMMIT;
