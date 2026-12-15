ALTER TABLE auth_sessions
    ADD COLUMN IF NOT EXISTS auth_provider TEXT
    CHECK (auth_provider IN ('telegram', 'google'));
