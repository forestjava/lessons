BEGIN;

GRANT SELECT, INSERT, DELETE
ON auth_login_states TO sterkuser;

GRANT USAGE, SELECT
ON SEQUENCE auth_login_states_id_seq TO sterkuser;

COMMIT;
