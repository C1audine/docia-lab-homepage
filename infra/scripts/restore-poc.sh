#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: DOCIA_ENV_FILE=/path/to/isolated-restore.env $0 /absolute/path/to/backup" >&2
  exit 2
fi
BACKUP_DIR=$1
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
INFRA_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
ENV_FILE=${DOCIA_ENV_FILE:-$INFRA_DIR/.env}
DOCKER_BIN=${DOCKER_BIN:-$(command -v docker || true)}
if [[ -z "$DOCKER_BIN" && -x "$HOME/.docker/bin/docker" ]]; then
  DOCKER_BIN="$HOME/.docker/bin/docker"
fi
if [[ -z "$DOCKER_BIN" ]]; then
  echo "Docker CLI not found. Set DOCKER_BIN." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" || ! -d "$BACKUP_DIR" ]]; then
  echo "An isolated env file and a backup directory are required" >&2
  exit 2
fi
BACKUP_DIR=$(cd -- "$BACKUP_DIR" && pwd)
for file in database.dump media.tar manifest.txt SHA256SUMS; do
  if [[ ! -f "$BACKUP_DIR/$file" ]]; then
    echo "Incomplete backup; missing $file" >&2
    exit 2
  fi
done
(
  cd "$BACKUP_DIR"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c SHA256SUMS
  else
    shasum -a 256 -c SHA256SUMS
  fi
)

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
PROJECT=${COMPOSE_PROJECT_NAME:-}
if [[ -z "$PROJECT" || "$PROJECT" == "production" || "$PROJECT" == "docia-production" ]]; then
  echo "An explicit non-production COMPOSE_PROJECT_NAME is required" >&2
  exit 2
fi
if [[ "${RESTORE_CONFIRM:-}" != "$PROJECT" ]]; then
  echo "Refusing restore. Set RESTORE_CONFIRM=$PROJECT after verifying the isolated target." >&2
  exit 2
fi
COMPOSE=("$DOCKER_BIN" compose --project-name "$PROJECT" --env-file "$ENV_FILE" -f "$INFRA_DIR/compose.poc.yaml")

# Build before any command substitution: Compose writes first-build progress to
# stdout, which would otherwise contaminate the media-volume emptiness check.
"${COMPOSE[@]}" build cms >&2

TABLE_COUNT=$("${COMPOSE[@]}" exec -T postgres psql -U "${POSTGRES_USER:-docia}" -d "${POSTGRES_DB:-docia_poc}" -Atc "select count(*) from pg_tables where schemaname='public'")
if [[ "$TABLE_COUNT" != "0" ]]; then
  echo "Refusing to restore into a non-empty public schema ($TABLE_COUNT tables). Use a fresh isolated volume." >&2
  exit 2
fi

# Check both target volumes before writing anything, so a non-empty media volume
# cannot leave the database half-restored.
MEDIA_ENTRIES=$("${COMPOSE[@]}" run --rm --no-deps --entrypoint sh cms -c 'ls -A /data/media 2>/dev/null | wc -l' | tr -d '[:space:]')
if [[ "$MEDIA_ENTRIES" != "0" ]]; then
  echo "Refusing to restore into a non-empty media volume. Use a fresh isolated volume." >&2
  exit 2
fi

"${COMPOSE[@]}" exec -T postgres pg_restore --no-owner --no-privileges -U "${POSTGRES_USER:-docia}" -d "${POSTGRES_DB:-docia_poc}" < "$BACKUP_DIR/database.dump"
"${COMPOSE[@]}" run --rm --no-deps --entrypoint tar cms -C /data/media -xf - < "$BACKUP_DIR/media.tar"

printf 'Database and media restored into isolated project %s. Start cms and run verification before enabling writes.\n' "$PROJECT"
