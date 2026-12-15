ALTER TABLE auth_sessions
    ADD COLUMN IF NOT EXISTS auth_provider TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'auth_sessions_auth_provider_check'
          AND conrelid = 'auth_sessions'::regclass
    ) THEN
        ALTER TABLE auth_sessions
            ADD CONSTRAINT auth_sessions_auth_provider_check
            CHECK (auth_provider IN ('telegram', 'google'));
    END IF;
END
$$;
