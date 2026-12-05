BEGIN;

ALTER TABLE auth_sessions
    ALTER COLUMN auth_provider SET NOT NULL;

COMMIT;
