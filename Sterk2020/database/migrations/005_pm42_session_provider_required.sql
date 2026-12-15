DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM auth_sessions
        WHERE auth_provider IS NULL
    ) THEN
        RAISE EXCEPTION
            'Cannot require auth_provider: auth_sessions contains NULL values. Review legacy sessions before retrying.';
    END IF;
END
$$;

ALTER TABLE auth_sessions
    ALTER COLUMN auth_provider SET NOT NULL;
