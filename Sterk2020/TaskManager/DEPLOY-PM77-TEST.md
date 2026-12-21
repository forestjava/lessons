# PM-77 isolated test deployment

This stack is separate from the production TaskManager deployment.

- Test URL: https://taskmanager-pm77-test.blizu.club
- Compose project: `taskmanager-pm77-test`
- Containers: `taskmanager-pm77-test-db`, `taskmanager-pm77-test-backend`, `taskmanager-pm77-test-frontend`
- Database volume: `taskmanager_pm77_test_data`
- Production containers, volume and compose project are not referenced.

## One-time VPS preparation

The VPS must already have Docker Compose and the shared Docker network `proxy`.
Do not create or modify the production TaskManager stack. The existing PM-99
sandbox has its own test data and is deliberately left untouched; PM-77 gets a
new database and volume.

For GitHub-only deployment, add these **repository Actions secrets** in your
fork `6er6avi-spec/lessons` → Settings → Secrets and variables → Actions:

- `TASKMANAGER_PM77_SSH_HOST` — VPS hostname/IP.
- `TASKMANAGER_PM77_SSH_USER` — VPS account with Docker access and permission to write under `/opt` (root is the current VPS admin account).
- `TASKMANAGER_PM77_SSH_KEY` — private SSH key for that account.
- `TASKMANAGER_PM77_KNOWN_HOSTS` — the pinned `known_hosts` entry for the VPS; do not disable host-key checking.
- `TASKMANAGER_PM77_TEST_DB_PASSWORD` — unique random password of at least 32 letters and digits (no punctuation).

The workflow stores the database password in
`/opt/taskmanager-pm77-test.env` with mode `600` on first deployment and
preserves that file on later updates. Do not change the password secret after
the first deployment unless the database password is deliberately rotated in
PostgreSQL too. Secrets are not committed into either repository.

## Deploy / update the test stack

The manual workflow is stored in your fork
[`6er6avi-spec/lessons`](https://github.com/6er6avi-spec/lessons), so its
Actions secrets are under your control. Open GitHub Actions there, select
`Deploy TaskManager PM-77 test` on the default branch `master`, and run it.
The workflow connects to the VPS with pinned host-key checking, creates the
private env file once, and runs the guarded deployment script. That script
clones the public upstream repository into `/opt/taskmanager-pm77-test` on
first deployment, fetches only `task-77-testing-workflow`, validates Compose,
and builds/updates only the `taskmanager-pm77-test` project.

The same guarded script can also be run manually on the VPS:

```sh
bash /opt/taskmanager-pm77-test/Sterk2020/TaskManager/deploy/pm77-test-deploy.sh
```

The script refuses to continue if the environment file, Docker network, expected
Git remote, or clean working tree checks fail.

## Proxy route

The proxy route and guarded apply workflow are already merged in
[6er6avi-spec/lessons-proxy PR #2](https://github.com/6er6avi-spec/lessons-proxy/pull/2).
After the PM-77 application stack is deployed, add the same four SSH secrets
(`TASKMANAGER_PM77_SSH_HOST`, `TASKMANAGER_PM77_SSH_USER`,
`TASKMANAGER_PM77_SSH_KEY`, `TASKMANAGER_PM77_KNOWN_HOSTS`) to your fork
`6er6avi-spec/lessons-proxy`. Then run `Apply shared proxy config safely`
from its default branch `main`. It checks the fork remote and clean checkout,
validates the config in a temporary nginx container, and restarts
`proxy-nginx` only after `nginx -t` succeeds. The shared proxy restart causes
a brief interruption (normally about one second) for proxied sites; it does not
restart their application or database containers.

The wildcard DNS/certificate setup already covers `*.blizu.club`; the route
must be applied before the test URL can serve this stack.

## Verify

```sh
curl -sS -I https://taskmanager-pm77-test.blizu.club/
curl -sS https://taskmanager-pm77-test.blizu.club/api/tasks
docker compose --project-name taskmanager-pm77-test \
  --env-file /opt/taskmanager-pm77-test.env \
  -f /opt/taskmanager-pm77-test/Sterk2020/TaskManager/docker-compose.pm77-test.yml ps
```

Use synthetic test tasks only. Do not copy production task data into this database.
