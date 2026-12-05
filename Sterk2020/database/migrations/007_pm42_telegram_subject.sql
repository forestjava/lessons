BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS telegram_subject TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_subject_unique
    ON users (telegram_subject)
    WHERE telegram_subject IS NOT NULL;

COMMIT;
