#!/usr/bin/env bash
set -Eeuo pipefail
umask 022

APP_DIR="/opt/taskmanager-pm77-test"
ENV_FILE="/opt/taskmanager-pm77-test.env"
REPO_URL="https://github.com/6er6avi-spec/lessons.git"
BRANCH="task-77-testing-workflow"
COMPOSE_FILE="Sterk2020/TaskManager/docker-compose.pm77-test.yml"

if [[ ! -s "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Create it through the GitHub deployment workflow." >&2
  exit 1
fi
if ! grep -Eq '^TASKMANAGER_PM77_TEST_DB_PASSWORD=[A-Za-z0-9]{20,}$' "$ENV_FILE"; then
  echo "TASKMANAGER_PM77_TEST_DB_PASSWORD must contain at least 20 letters or digits." >&2
  exit 1
fi

if [[ ! -d "$APP_DIR/.git" ]]; then
  if [[ -e "$APP_DIR" ]]; then
    echo "$APP_DIR exists but is not a Git repository; refusing to overwrite it." >&2
    exit 1
  fi
  git clone --branch "$BRANCH" --single-branch "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"
CURRENT_ORIGIN="$(git remote get-url origin)"
if [[ "$CURRENT_ORIGIN" == "https://github.com/forestjava/lessons.git" ]]; then
  git remote set-url origin "$REPO_URL"
elif [[ "$CURRENT_ORIGIN" != "$REPO_URL" ]]; then
  echo "Unexpected origin URL; refusing to deploy from this directory." >&2
  exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is not clean; refusing to overwrite local changes." >&2
  exit 1
fi

git fetch --prune origin "$BRANCH"
git checkout -B "$BRANCH" FETCH_HEAD

docker network inspect proxy >/dev/null 2>&1 || {
  echo "Docker network 'proxy' does not exist. Create/check the shared proxy network first." >&2
  exit 1
}

docker compose --project-name taskmanager-pm77-test \
  --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet

docker compose --project-name taskmanager-pm77-test \
  --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build db backend frontend

for attempt in $(seq 1 30); do
  db_health="$(docker inspect --format '{{.State.Health.Status}}' taskmanager-pm77-test-db 2>/dev/null || true)"
  [[ "$db_health" == "healthy" ]] && break
  sleep 2
done
if [[ "$db_health" != "healthy" ]]; then
  echo "PM-77 test database did not become healthy." >&2
  docker compose --project-name taskmanager-pm77-test --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs --tail=100 db backend
  exit 1
fi

for attempt in $(seq 1 30); do
  backend_health="$(docker inspect --format '{{.State.Health.Status}}' taskmanager-pm77-test-backend 2>/dev/null || true)"
  [[ "$backend_health" == "healthy" ]] && break
  [[ "$backend_health" == "unhealthy" ]] && break
  sleep 2
done
if [[ "$backend_health" != "healthy" ]]; then
  echo "PM-77 test backend did not become healthy." >&2
  docker compose --project-name taskmanager-pm77-test --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs --tail=100 db backend
  exit 1
fi

docker compose --project-name taskmanager-pm77-test \
  --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps
echo "PM-77 isolated test deployment updated. Production services were not targeted."
