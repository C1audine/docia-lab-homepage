#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
INFRA_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
REPO_DIR=$(cd -- "$INFRA_DIR/.." && pwd)
ENV_FILE=${DOCIA_ENV_FILE:-$INFRA_DIR/.env}
BACKUP_ROOT=${1:-$INFRA_DIR/backups}
DOCKER_BIN=${DOCKER_BIN:-$(command -v docker || true)}
if [[ -z "$DOCKER_BIN" && -x "$HOME/.docker/bin/docker" ]]; then
  DOCKER_BIN="$HOME/.docker/bin/docker"
fi
if [[ -z "$DOCKER_BIN" ]]; then
  echo "Docker CLI not found. Set DOCKER_BIN." >&2
  exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
  SHA256_CMD=(sha256sum)
else
  SHA256_CMD=(shasum -a 256)
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing isolated env file: $ENV_FILE" >&2
  exit 2
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
PROJECT=${COMPOSE_PROJECT_NAME:-docia-poc}
COMPOSE=("$DOCKER_BIN" compose --project-name "$PROJECT" --env-file "$ENV_FILE" -f "$INFRA_DIR/compose.poc.yaml")

if ! "$DOCKER_BIN" info >/dev/null 2>&1; then
  echo "Docker engine is unavailable" >&2
  exit 1
fi
mkdir -p -- "$BACKUP_ROOT"
BACKUP_ROOT=$(cd -- "$BACKUP_ROOT" && pwd)
case "$BACKUP_ROOT" in
  /|"$REPO_DIR/dist"|"$REPO_DIR/dist/"*|"$REPO_DIR/.git"|"$REPO_DIR/.git/"*)
    echo "Refusing backup location inside a public build or Git directory: $BACKUP_ROOT" >&2
    exit 2
    ;;
esac

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
FINAL="$BACKUP_ROOT/$STAMP-$PROJECT"
if [[ -e "$FINAL" ]]; then
  echo "Backup already exists: $FINAL" >&2
  exit 2
fi
TMP=$(mktemp -d "$BACKUP_ROOT/.tmp-$PROJECT.XXXXXX")
chmod 700 "$TMP"
cleanup() {
  if [[ -n "${TMP:-}" && -d "$TMP" && "$TMP" == "$BACKUP_ROOT/.tmp-$PROJECT."* ]]; then
    rm -rf -- "$TMP"
  fi
}
trap cleanup EXIT

"${COMPOSE[@]}" exec -T postgres pg_dump -Fc -U "${POSTGRES_USER:-docia}" -d "${POSTGRES_DB:-docia_poc}" > "$TMP/database.dump"
"${COMPOSE[@]}" exec -T cms tar -C /data/media -cf - . > "$TMP/media.tar"
test -s "$TMP/database.dump"
test -s "$TMP/media.tar"

REVISION=$(${DOCIA_CURL_BIN:-curl} -fsS --max-time 5 "http://127.0.0.1:${CMS_PORT:-3300}/api/v1/public/revision" 2>/dev/null || true)
POSTGRES_CONTAINER=$("${COMPOSE[@]}" ps -q postgres 2>/dev/null | tr -d '[:space:]')
POSTGRES_IMAGE=$("$DOCKER_BIN" inspect --format '{{.Image}}' "$POSTGRES_CONTAINER" 2>/dev/null || true)
IMAGE_ID=$("$DOCKER_BIN" image inspect "$POSTGRES_IMAGE" --format '{{index .RepoDigests 0}}' 2>/dev/null || true)
if [[ -z "$IMAGE_ID" ]]; then IMAGE_ID="postgres:17.12-alpine@${POSTGRES_IMAGE:-unknown}"; fi
CMS_CONTAINER=$("${COMPOSE[@]}" ps -q cms 2>/dev/null | tr -d '[:space:]')
CMS_IMAGE=$("$DOCKER_BIN" inspect --format '{{.Image}}' "$CMS_CONTAINER" 2>/dev/null || true)
if git -C "$REPO_DIR" diff --quiet HEAD --; then TREE_STATE=clean; else TREE_STATE=dirty-uncommitted; fi
CHANGES_HASH=$(git -C "$REPO_DIR" diff HEAD --binary | "${SHA256_CMD[@]}" | awk '{print $1}')
{
  printf 'format=docia-poc-backup-v1\n'
  printf 'created_at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf 'compose_project=%s\n' "$PROJECT"
  printf 'app_commit=%s\n' "$(git -C "$REPO_DIR" rev-parse HEAD)"
  printf 'app_tree=%s\n' "$TREE_STATE"
  printf 'tracked_changes_sha256=%s\n' "$CHANGES_HASH"
  printf 'postgres_image=%s\n' "$IMAGE_ID"
  printf 'cms_image_id=%s\n' "${CMS_IMAGE:-unknown}"
  printf 'public_revision=%s\n' "$REVISION"
} > "$TMP/manifest.txt"
chmod 600 "$TMP/database.dump" "$TMP/media.tar" "$TMP/manifest.txt"
(
  cd "$TMP"
  "${SHA256_CMD[@]}" database.dump media.tar manifest.txt > SHA256SUMS
)
chmod 600 "$TMP/SHA256SUMS"

mv -- "$TMP" "$FINAL"
trap - EXIT
printf 'Backup completed: %s\n' "$FINAL"
