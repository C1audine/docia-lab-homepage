#!/usr/bin/env bash
# From-zero deployment for the complete dynamic site on a Linux server.
# Docker, Compose, Node/CMS dependencies and the content importer are installed
# or built automatically. The script does not use Docker Desktop.
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
INFRA_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
REPO_DIR=$(cd -- "$INFRA_DIR/.." && pwd)
ENV_FILE=${DOCIA_ENV_FILE:-$INFRA_DIR/.env}
DO_BUILD=1
DO_IMPORT=1
DO_FRONTEND_BUILD=0
ACTION=deploy
CLI_PUBLIC_HOST=''
CLI_WEB_BIND=''
CLI_WEB_PORT=''

usage() {
  cat <<'EOF'
Usage: ./tools/deploy-dynamic.sh [options]

Options:
  --env-file PATH      Use a specific isolated env file (default: infra/.env)
  --public-host HOST   Public IP/domain used in browser/CSRF URLs (auto-detected if omitted)
  --bind ADDRESS       Host bind address for the frontend (default: 0.0.0.0)
  --port PORT          Public HTTP port for the frontend (default: 8080)
  --no-build           Reuse existing cms/web/importer images
  --skip-import        Do not import content even when the database is empty
  --build-frontend     Rebuild dist/ with npm before building the web image
  --down               Stop/remove this project's containers (volumes retained)
  --help               Show this help

From-zero server flow:
  1. install Docker Engine + Compose plugin if absent (Debian/Ubuntu)
  2. start the Docker daemon and create a secret-bearing env file
  3. start PostgreSQL and apply migrations
  4. build the importer image and import all current content on an empty DB
  5. build/start CMS and the Nginx same-origin frontend
  6. verify the public API through the frontend gateway and print URLs

Node, CMS, content-loader and frontend libraries are installed inside Docker
images. Host requirements: Linux, Bash, root/sudo, a source checkout and network
access for the first install. No Docker Desktop, host Node.js or host npm needed.
The default deployment is HTTP on port 8080; add a reviewed TLS reverse proxy for
production. Database and CMS ports remain loopback-only.
EOF
}

random_hex() {
  od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) ENV_FILE=${2:?--env-file needs a path}; shift 2 ;;
    --public-host) CLI_PUBLIC_HOST=${2:?--public-host needs a value}; shift 2 ;;
    --bind) CLI_WEB_BIND=${2:?--bind needs a value}; shift 2 ;;
    --port) CLI_WEB_PORT=${2:?--port needs a value}; shift 2 ;;
    --no-build) DO_BUILD=0; shift ;;
    --skip-import) DO_IMPORT=0; shift ;;
    --build-frontend) DO_FRONTEND_BUILD=1; shift ;;
    --down) ACTION=down; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

ensure_docker() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    DOCKER_BIN=$(command -v docker)
    return 0
  fi
  if [[ "$(uname -s)" != "Linux" ]]; then
    echo "Automatic Docker installation is supported on Linux Debian/Ubuntu servers only." >&2
    echo "Install Docker Engine + Compose plugin, then rerun this script." >&2
    exit 1
  fi
  if [[ $EUID -ne 0 ]]; then
    echo "Docker is missing; re-running with sudo to install server dependencies."
    exec sudo -E bash "$0" "$@"
  fi
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "Docker is missing and apt-get is unavailable. Install Docker Engine + Compose plugin manually." >&2
    exit 1
  fi
  echo "Installing Docker Engine and Compose plugin..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg git
  install -m 0755 -d /etc/apt/keyrings
  # shellcheck disable=SC1091
  . /etc/os-release
  case "${ID:-}" in
    ubuntu|debian) ;;
    *) echo "Unsupported apt distribution: ${ID:-unknown}. Install Docker manually." >&2; exit 1 ;;
  esac
  curl -fsSL "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  ARCH=$(dpkg --print-architecture)
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/%s %s stable\n' \
    "$ARCH" "$ID" "${VERSION_CODENAME}" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
  DOCKER_BIN=$(command -v docker)
}

wait_docker() {
  for _ in $(seq 1 60); do
    "$DOCKER_BIN" info >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

ensure_docker
export PATH="$(dirname -- "$DOCKER_BIN"):$PATH"
if ! "$DOCKER_BIN" info >/dev/null 2>&1; then
  if [[ "$(uname -s)" == "Linux" && $EUID -ne 0 ]] && command -v sudo >/dev/null 2>&1; then
    echo "Docker access requires root; re-running with sudo."
    exec sudo -E bash "$0" "$@"
  fi
  if [[ "$(uname -s)" == "Linux" && $EUID -eq 0 ]] && command -v systemctl >/dev/null 2>&1; then
    systemctl enable --now docker >/dev/null 2>&1 || true
  fi
  if ! wait_docker; then
    echo "Docker daemon is unavailable. Start Docker Engine and retry." >&2
    exit 1
  fi
fi
if ! "$DOCKER_BIN" compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 plugin is required. Install docker-compose-plugin." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  if [[ "$ACTION" == down ]]; then
    echo "Env file not found: $ENV_FILE" >&2
    exit 2
  fi
  WEB_BIND=${CLI_WEB_BIND:-${WEB_BIND:-0.0.0.0}}
  WEB_PORT=${CLI_WEB_PORT:-${WEB_PORT:-8080}}
  PUBLIC_HOST=${CLI_PUBLIC_HOST:-${PUBLIC_HOST:-}}
  if [[ -z "$PUBLIC_HOST" ]]; then
    PUBLIC_HOST=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
  fi
  if [[ -z "$PUBLIC_HOST" ]]; then
    PUBLIC_HOST=$(hostname -I 2>/dev/null | awk '{print $1}')
  fi
  if [[ -z "$PUBLIC_HOST" ]]; then
    echo "Cannot detect the server public address. Re-run with --public-host <IP-or-domain>." >&2
    exit 2
  fi
  if [[ "$WEB_PORT" == "80" ]]; then
    PUBLIC_SERVER_URL="http://${PUBLIC_HOST}"
  else
    PUBLIC_SERVER_URL="http://${PUBLIC_HOST}:${WEB_PORT}"
  fi
  mkdir -p -- "$(dirname -- "$ENV_FILE")"
  umask 077
  cat > "$ENV_FILE" <<EOF
COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-docia-dynamic}
POSTGRES_DB=${POSTGRES_DB:-docia_poc}
POSTGRES_USER=${POSTGRES_USER:-docia}
POSTGRES_PASSWORD=$(random_hex 24)
POSTGRES_PORT=${POSTGRES_PORT:-55432}
CMS_PORT=${CMS_PORT:-3300}
WEB_BIND=${WEB_BIND}
WEB_PORT=${WEB_PORT}
PUBLIC_SERVER_URL=${PUBLIC_SERVER_URL}
PAYLOAD_SECRET=$(random_hex 32)
DOCIA_SEED_ADMIN_EMAIL=${DOCIA_SEED_ADMIN_EMAIL:-admin@docia.local}
DOCIA_SEED_ADMIN_PASSWORD=$(random_hex 16)
DOCIA_SEED_CONFIRM=docia-phase0-isolated
DOCIA_IMPORT_CONFIRM=docia-phase1-isolated
DOCIA_BOOTSTRAP_EDITOR_EMAIL=${DOCIA_BOOTSTRAP_EDITOR_EMAIL:-editor@docia.local}
DOCIA_BOOTSTRAP_EDITOR_PASSWORD=$(random_hex 16)
DOCIA_BOOTSTRAP_PUBLISHER_EMAIL=${DOCIA_BOOTSTRAP_PUBLISHER_EMAIL:-publisher@docia.local}
DOCIA_BOOTSTRAP_PUBLISHER_PASSWORD=$(random_hex 16)
DOCIA_BOOTSTRAP_ADMIN_EMAIL=${DOCIA_BOOTSTRAP_ADMIN_EMAIL:-bootstrap-admin@docia.local}
DOCIA_BOOTSTRAP_ADMIN_PASSWORD=$(random_hex 16)
EOF
  chmod 600 "$ENV_FILE"
  echo "Created secret env file: $ENV_FILE"
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
: "${POSTGRES_DB:?POSTGRES_DB missing}"
: "${POSTGRES_USER:?POSTGRES_USER missing}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD missing}"
: "${PAYLOAD_SECRET:?PAYLOAD_SECRET missing}"
POSTGRES_PORT=${POSTGRES_PORT:-55432}
CMS_PORT=${CMS_PORT:-3300}
WEB_PORT=${CLI_WEB_PORT:-${WEB_PORT:-8080}}
WEB_BIND=${CLI_WEB_BIND:-${WEB_BIND:-127.0.0.1}}
if [[ -n "$CLI_PUBLIC_HOST" ]]; then
  if [[ "$WEB_PORT" == "80" ]]; then
    PUBLIC_SERVER_URL="http://${CLI_PUBLIC_HOST}"
  else
    PUBLIC_SERVER_URL="http://${CLI_PUBLIC_HOST}:${WEB_PORT}"
  fi
elif [[ -n "$CLI_WEB_PORT" && -n "${PUBLIC_SERVER_URL:-}" ]]; then
  EXISTING_ORIGIN=${PUBLIC_SERVER_URL%/}
  PROTOCOL=${EXISTING_ORIGIN%%://*}
  HOSTPORT=${EXISTING_ORIGIN#*://}
  HOSTPART=${HOSTPORT%%/*}
  HOSTONLY=${HOSTPART%%:*}
  if [[ "$WEB_PORT" == "80" ]]; then
    PUBLIC_SERVER_URL="$PROTOCOL://$HOSTONLY"
  else
    PUBLIC_SERVER_URL="$PROTOCOL://$HOSTONLY:$WEB_PORT"
  fi
fi
PUBLIC_SERVER_URL=${PUBLIC_SERVER_URL:-http://127.0.0.1:$WEB_PORT}
DOCIA_SOURCE_HEAD=${DOCIA_SOURCE_HEAD:-$(git -C "$REPO_DIR" rev-parse HEAD 2>/dev/null || echo unknown)}
export POSTGRES_PORT CMS_PORT WEB_PORT WEB_BIND PUBLIC_SERVER_URL DOCIA_SOURCE_HEAD
PROJECT=${COMPOSE_PROJECT_NAME:-docia-dynamic}
if [[ "$PROJECT" == "production" || "$PROJECT" == "docia-production" ]]; then
  echo "Refusing production-like compose project name: $PROJECT" >&2
  exit 2
fi
COMPOSE=("$DOCKER_BIN" compose --project-name "$PROJECT" --env-file "$ENV_FILE" -f "$INFRA_DIR/compose.poc.yaml")

if [[ "$ACTION" == down ]]; then
  "${COMPOSE[@]}" down
  echo "Stopped project $PROJECT (database and media volumes retained)."
  exit 0
fi

if [[ ! -f "$REPO_DIR/dist/index.html" ]]; then
  echo "Missing dist/index.html. Run 'npm run build' before deployment." >&2
  exit 1
fi

if [[ "$DO_FRONTEND_BUILD" == 1 ]]; then
  if command -v npm >/dev/null 2>&1; then
    if [[ ! -d "$REPO_DIR/node_modules" ]]; then
      echo "Installing host frontend dependencies for --build-frontend..."
      (cd "$REPO_DIR" && npm ci --omit=dev --no-audit --no-fund)
    fi
    (cd "$REPO_DIR" && npm run build)
  else
    echo "Cannot build frontend: npm is unavailable. Using checked-in dist/." >&2
  fi
fi

wait_healthy() {
  local service=$1 attempts=$2 status=missing id
  for _ in $(seq 1 "$attempts"); do
    id=$("${COMPOSE[@]}" ps -q "$service" 2>/dev/null | tr -d '[:space:]')
    if [[ -n "$id" ]]; then
      status=$("$DOCKER_BIN" inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo missing)
      [[ "$status" == healthy ]] && return 0
      [[ "$status" == exited || "$status" == dead ]] && break
    fi
    sleep 2
  done
  echo "Service $service did not become healthy (last status: $status)." >&2
  "${COMPOSE[@]}" logs --tail=120 "$service" >&2 || true
  exit 1
}

echo "[1/6] Starting isolated PostgreSQL"
"${COMPOSE[@]}" up -d postgres
wait_healthy postgres 90

echo "[2/6] Preparing Docker images"
if [[ "$DO_BUILD" == 1 ]]; then
  echo "Installing Node/CMS/frontend libraries inside Docker images..."
  "${COMPOSE[@]}" build cms web >&2
fi

echo "[3/6] Applying migrations"
"${COMPOSE[@]}" run --rm --no-deps cms npm run migrate

PEOPLE_COUNT=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc 'select count(*) from people')
if [[ "$PEOPLE_COUNT" == "0" && "$DO_IMPORT" == 1 ]]; then
  : "${DOCIA_SEED_ADMIN_EMAIL:?DOCIA_SEED_ADMIN_EMAIL missing for first import}"
  : "${DOCIA_SEED_ADMIN_PASSWORD:?DOCIA_SEED_ADMIN_PASSWORD missing for first import}"
  if [[ "$DO_BUILD" == 1 ]]; then
    echo "[4/6] Empty database: building importer and importing current content"
    echo "      (root parser and CMS libraries are installed inside this image)"
    "${COMPOSE[@]}" --profile tools build importer >&2
  else
    echo "[4/6] Empty database: reusing existing importer image and importing current content"
    if ! "$DOCKER_BIN" image inspect "${PROJECT}-importer" >/dev/null 2>&1; then
      echo "No importer image ${PROJECT}-importer found; rerun without --no-build to build it." >&2
      exit 1
    fi
  fi
  REPORT_DIR=${DOCIA_REPORT_DIR:-$REPO_DIR/.deploy/migration-reports}
  mkdir -p "$REPORT_DIR/server-seed" "$REPORT_DIR/docs-poc"
  IMPORT_CONTAINER="docia-import-${PROJECT//[^a-zA-Z0-9_.-]/_}-$(date +%s)"
  "${COMPOSE[@]}" --profile tools run --name "$IMPORT_CONTAINER" --no-deps importer
  "$DOCKER_BIN" cp "$IMPORT_CONTAINER:/app/server/seed/migration-report.json" "$REPORT_DIR/server-seed/"
  "$DOCKER_BIN" cp "$IMPORT_CONTAINER:/app/docs/poc/migration-report.md" "$REPORT_DIR/docs-poc/"
  "$DOCKER_BIN" rm -f "$IMPORT_CONTAINER" >/dev/null
  echo "Migration reports: $REPORT_DIR"
else
  echo "[4/6] Existing content detected (${PEOPLE_COUNT} people); skipping legacy import"
fi

echo "[5/6] Starting CMS and public frontend"
"${COMPOSE[@]}" up -d cms web
wait_healthy cms 120
wait_healthy web 45

echo "[6/6] Verifying public site through the same-origin gateway"
REVISION=$("${COMPOSE[@]}" exec -T web wget -qO- http://127.0.0.1/api/v1/public/revision)
SITE_BYTES=$("${COMPOSE[@]}" exec -T web wget -qO- http://127.0.0.1/api/v1/public/site | wc -c)
[[ "$REVISION" == *'"schemaVersion":1'* && "$SITE_BYTES" -gt 100 ]] || {
  echo "Public API verification failed." >&2
  exit 1
}
CURRENT_PEOPLE=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from people where _status='published' and membership_status='current'")
ALUMNI=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from people where _status='published' and membership_status='alumni'")
PUBLICATIONS=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from publications where _status='published'")
RESEARCH=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from research_areas where _status='published'")
NEWS=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from news where _status='published'")
HONORS=$("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from honors where _status='published'")
printf 'Content     : current=%s alumni=%s publications=%s research=%s news=%s honors=%s\n' \
  "$CURRENT_PEOPLE" "$ALUMNI" "$PUBLICATIONS" "$RESEARCH" "$NEWS" "$HONORS"
printf 'Public site : %s/\n' "${PUBLIC_SERVER_URL%/}"
printf 'CMS admin   : %s/admin\n' "${PUBLIC_SERVER_URL%/}"
printf 'Public API  : %s/api/v1/public/site\n' "${PUBLIC_SERVER_URL%/}"
printf 'Revision    : %s\n' "$REVISION"
printf 'Credentials : %s (chmod 600, never commit)\n' "$ENV_FILE"
printf 'Project     : %s\n' "$PROJECT"
if [[ "$WEB_BIND" == "0.0.0.0" ]]; then
  echo "Public HTTP is bound on port ${WEB_PORT}; open it in the server firewall/security group."
  echo "Production still requires a reviewed TLS reverse proxy for docia.org."
fi
if [[ $EUID -eq 0 ]] && command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  echo "UFW is active. To expose this staging port: ufw allow ${WEB_PORT}/tcp"
fi
echo "Dynamic deployment ready (HTTP; configure reviewed TLS for production)."
