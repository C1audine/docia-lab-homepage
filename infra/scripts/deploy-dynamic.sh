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
CLI_WEB_TLS=''
CLI_WEB_TLS_PORT=''
CLI_TLS_DIR=''
CLI_ADMIN_ALLOW=''
CLI_ADMIN_ALLOW_SET=''

usage() {
  cat <<'EOF'
Usage: ./tools/deploy-dynamic.sh [options]

Options:
  --env-file PATH      Use a specific isolated env file (default: infra/.env)
  --public-host HOST   Public IP/domain used in browser/CSRF URLs (auto-detected if omitted)
  --bind ADDRESS       Host bind address for the frontend (default: 0.0.0.0)
  --port PORT          Public HTTP port for the frontend (default: 8080)
  --tls                Enable TLS on the web gateway (https + http->https redirect)
  --tls-port PORT      Public HTTPS port (default: 8443; 443 when accessible without a
                       host port rewrite) - also used to build PUBLIC_SERVER_URL
  --tls-dir DIR        Directory holding fullchain.pem/privkey.pem (default: infra/tls;
                       generate with tools/make-selfsigned-cert.sh or provide real certs)
  --admin-allow LIST   Optional comma/space separated IPs/CIDRs allowed to reach
                       /admin, /_next and /api (public API excluded). Default: open.
  --no-build           Reuse existing cms/web/importer images
  --skip-import        Do not import content even when the database is empty
  --build-frontend     Also generate a local preview in dist/ with host npm
  --down               Stop/remove this project's containers (volumes retained)
  --help               Show this help

From-zero server flow:
  1. install Docker Engine + Compose plugin if absent (Debian/Ubuntu)
  2. start the Docker daemon and create a secret-bearing env file
  3. start PostgreSQL and prepare CMS and web images
  4. build the importer image and import all current content on an empty DB
  5. start CMS and the Nginx same-origin frontend
  6. verify the public API through the frontend gateway and print URLs

Node, CMS, content-loader and frontend libraries are installed inside Docker
images. Host requirements: Linux, Bash, root/sudo, a source checkout and network
access for the first install. No Docker Desktop, host Node.js or host npm needed.
The default deployment is HTTP on port 8080; for public (internet-facing) access
use --tls so admin sessions are encrypted, and restrict the admin surface with
--admin-allow when possible. Production behind a reviewed TLS reverse proxy stays
the recommended end state. Database and CMS ports remain loopback-only.

Public exposure hardening (see docs/DYNAMIC-SITE.md §3.6-§3.7):
  - login endpoint rate limited (5/min per IP) + Payload lockout after 5 failures
  - admin/api and public traffic rate limited; per-IP connection cap
  - optional CIDR allowlist for the admin surface (--admin-allow)
  - TLS termination with http->https redirect (--tls)
  - real certificates: tools/obtain-le-cert.sh (Let's Encrypt, auto-renewal)
  - brute-force bans: tools/install-fail2ban.sh (watch infra/logs/docia-access.log)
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
    --tls) CLI_WEB_TLS=1; shift ;;
    --no-tls) CLI_WEB_TLS=0; shift ;;
    --tls-port) CLI_WEB_TLS_PORT=${2:?--tls-port needs a value}; shift 2 ;;
    --tls-dir) CLI_TLS_DIR=${2:?--tls-dir needs a path}; shift 2 ;;
    --admin-allow) CLI_ADMIN_ALLOW=${2:?--admin-allow needs a CIDR list or 'none'}; CLI_ADMIN_ALLOW_SET=1; shift 2 ;;
    --no-build) DO_BUILD=0; shift ;;
    --skip-import) DO_IMPORT=0; shift ;;
    --build-frontend) DO_FRONTEND_BUILD=1; shift ;;
    --down) ACTION=down; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done
# 'none' clears the admin CIDR guard
if [[ "$CLI_ADMIN_ALLOW" == "none" ]]; then CLI_ADMIN_ALLOW=''; fi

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
  # 配置遗失时不能替换已有数据库的密码、站点密钥或项目名称。
  existing_volumes=$("$DOCKER_BIN" volume ls -q --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME:-docia-dynamic}")
  if [[ -n "$existing_volumes" ]]; then
    echo "检测到已有项目卷，请先恢复原来的 $ENV_FILE" >&2
    exit 1
  fi
  WEB_BIND=${CLI_WEB_BIND:-${WEB_BIND:-0.0.0.0}}
  WEB_PORT=${CLI_WEB_PORT:-${WEB_PORT:-8080}}
  WEB_TLS=${CLI_WEB_TLS:-${WEB_TLS:-0}}
  WEB_TLS_PORT=${CLI_WEB_TLS_PORT:-${WEB_TLS_PORT:-8443}}
  DOCIA_ADMIN_ALLOW=${CLI_ADMIN_ALLOW:-${DOCIA_ADMIN_ALLOW:-}}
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
  if [[ "$WEB_TLS" == "1" ]]; then
    if [[ "$WEB_TLS_PORT" == "443" ]]; then
      PUBLIC_SERVER_URL="https://${PUBLIC_HOST}"
    else
      PUBLIC_SERVER_URL="https://${PUBLIC_HOST}:${WEB_TLS_PORT}"
    fi
  elif [[ "$WEB_PORT" == "80" ]]; then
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
WEB_TLS=${WEB_TLS}
WEB_TLS_PORT=${WEB_TLS_PORT}
DOCIA_ADMIN_ALLOW=${DOCIA_ADMIN_ALLOW}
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

unset DOCIA_PG_VOLUME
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
WEB_TLS=${CLI_WEB_TLS:-${WEB_TLS:-0}}
WEB_TLS_PORT=${CLI_WEB_TLS_PORT:-${WEB_TLS_PORT:-8443}}
if [[ "$CLI_ADMIN_ALLOW_SET" == "1" ]]; then
  DOCIA_ADMIN_ALLOW=$CLI_ADMIN_ALLOW
else
  DOCIA_ADMIN_ALLOW=${DOCIA_ADMIN_ALLOW:-}
fi
DOCIA_TLS_DIR=${CLI_TLS_DIR:-${DOCIA_TLS_DIR:-}}

# Resolve the browser origin (PUBLIC_SERVER_URL) from --public-host, the existing
# env value, or the auto-detected address, honouring TLS and ports.
if [[ -n "$CLI_PUBLIC_HOST" ]]; then
  PUBLIC_HOST=$CLI_PUBLIC_HOST
elif [[ -n "${PUBLIC_SERVER_URL:-}" ]]; then
  ORIGIN_HOSTPART=${PUBLIC_SERVER_URL#*://}
  PUBLIC_HOST=${ORIGIN_HOSTPART%%/*}
  PUBLIC_HOST=${PUBLIC_HOST%%:*}
else
  PUBLIC_HOST=''
fi
# 已有站点可能由宿主机终止 TLS，不能根据容器 HTTP 端口改写外部 HTTPS 地址。
if [[ -n "$PUBLIC_HOST" && ( -z "${PUBLIC_SERVER_URL:-}" || -n "$CLI_PUBLIC_HOST$CLI_WEB_PORT$CLI_WEB_TLS$CLI_WEB_TLS_PORT" ) ]]; then
  if [[ "$WEB_TLS" == "1" ]]; then
    if [[ "$WEB_TLS_PORT" == "443" ]]; then
      PUBLIC_SERVER_URL="https://${PUBLIC_HOST}"
    else
      PUBLIC_SERVER_URL="https://${PUBLIC_HOST}:${WEB_TLS_PORT}"
    fi
  elif [[ "$WEB_PORT" == "80" ]]; then
    PUBLIC_SERVER_URL="http://${PUBLIC_HOST}"
  else
    PUBLIC_SERVER_URL="http://${PUBLIC_HOST}:${WEB_PORT}"
  fi
fi
PUBLIC_SERVER_URL=${PUBLIC_SERVER_URL:-http://127.0.0.1:$WEB_PORT}
DOCIA_SOURCE_HEAD=${DOCIA_SOURCE_HEAD:-$(git -C "$REPO_DIR" rev-parse HEAD 2>/dev/null || echo unknown)}

# Persist operator-provided overrides into the env file so later runs - and plain
# 'docker compose --env-file infra/.env up -d' - keep the same public configuration
# instead of silently falling back to the previously stored loopback binding.
persist_env_key() {
  local key=$1 value=$2
  [[ -f "$ENV_FILE" ]] || return 0
  if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    sed -i.bak "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
    rm -f "${ENV_FILE}.bak"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
  chmod 600 "$ENV_FILE"
}
if [[ -n "$CLI_WEB_BIND" ]]; then persist_env_key WEB_BIND "$WEB_BIND"; fi
if [[ -n "$CLI_WEB_PORT" ]]; then persist_env_key WEB_PORT "$WEB_PORT"; fi
if [[ -n "$CLI_WEB_TLS" ]]; then persist_env_key WEB_TLS "$WEB_TLS"; fi
if [[ -n "$CLI_WEB_TLS_PORT" ]]; then persist_env_key WEB_TLS_PORT "$WEB_TLS_PORT"; fi
if [[ "$CLI_ADMIN_ALLOW_SET" == "1" ]]; then persist_env_key DOCIA_ADMIN_ALLOW "$DOCIA_ADMIN_ALLOW"; fi
if [[ -n "$CLI_TLS_DIR" ]]; then persist_env_key DOCIA_TLS_DIR "$DOCIA_TLS_DIR"; fi
if [[ -n "$CLI_PUBLIC_HOST" || -n "$CLI_WEB_PORT" || -n "$CLI_WEB_TLS" || -n "$CLI_WEB_TLS_PORT" ]]; then
  persist_env_key PUBLIC_SERVER_URL "$PUBLIC_SERVER_URL"
fi

# TLS prerequisite check: certificates must exist before compose recreates web.
if [[ "$WEB_TLS" == "1" ]]; then
  TLS_DIR_RESOLVED=${DOCIA_TLS_DIR:-$INFRA_DIR/tls}
  for CERT in "$TLS_DIR_RESOLVED/fullchain.pem" "$TLS_DIR_RESOLVED/privkey.pem"; do
    if [[ ! -s "$CERT" ]]; then
      echo "TLS is enabled but $CERT is missing." >&2
      echo "Generate a staging certificate first:" >&2
      echo "  sudo ./tools/make-selfsigned-cert.sh --ip <public-ip> --dir infra/tls" >&2
      echo "or copy real certificates (fullchain.pem/privkey.pem) into $TLS_DIR_RESOLVED." >&2
      exit 2
    fi
  done
  if command -v openssl >/dev/null 2>&1; then
    if ! openssl x509 -in "$TLS_DIR_RESOLVED/fullchain.pem" -noout -checkend 604800 >/dev/null 2>&1; then
      echo "WARNING: the TLS certificate in $TLS_DIR_RESOLVED expires within 7 days." >&2
    fi
  fi
fi

export POSTGRES_PORT CMS_PORT WEB_PORT WEB_BIND WEB_TLS WEB_TLS_PORT DOCIA_ADMIN_ALLOW PUBLIC_SERVER_URL DOCIA_SOURCE_HEAD
[[ -n "$DOCIA_TLS_DIR" ]] && export DOCIA_TLS_DIR
PROJECT=${COMPOSE_PROJECT_NAME:-docia-dynamic}
if [[ "$PROJECT" == "production" || "$PROJECT" == "docia-production" ]]; then
  echo "Refusing production-like compose project name: $PROJECT" >&2
  exit 2
fi
COMPOSE=("$DOCKER_BIN" compose --project-name "$PROJECT" --env-file "$ENV_FILE" -f "$INFRA_DIR/compose.poc.yaml")

# 同一项目只允许一个部署进程，避免两个迁移进程同时切换数据卷。
LOCK_DIR="$INFRA_DIR/backups/.$PROJECT.deploy-lock"
mkdir -p "$INFRA_DIR/backups"
mkdir "$LOCK_DIR" || { echo "已有部署正在执行，请检查 $LOCK_DIR" >&2; exit 1; }
trap 'rmdir "$LOCK_DIR"' EXIT

if [[ "$ACTION" == down ]]; then
  "${COMPOSE[@]}" down
  echo "Stopped project $PROJECT (database and media volumes retained)."
  exit 0
fi

# 按需另外生成宿主机预览文件。动态 Web 镜像有自己的源码构建阶段。
if [[ "$DO_FRONTEND_BUILD" == 1 ]]; then
  if command -v npm >/dev/null 2>&1; then
    if [[ ! -f "$REPO_DIR/node_modules/vite/package.json" || ! -f "$REPO_DIR/node_modules/@vitejs/plugin-react/package.json" ]]; then
      echo "Installing host frontend dependencies for --build-frontend..."
      (cd "$REPO_DIR" && npm ci --include=dev --no-audit --no-fund)
    fi
    (cd "$REPO_DIR" && npm run build)
  else
    echo "Skipping the optional host frontend build: npm is unavailable. The web image builds the frontend from source." >&2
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

# shellcheck source=upgrade-postgres.sh
source "$SCRIPT_DIR/upgrade-postgres.sh"
echo "[1/6] Inspecting PostgreSQL storage"
detect_postgres

# 大镜像在旧站仍可服务时构建，构建失败不会停库。
echo "[2/6] Preparing Docker images"
if [[ "$PG_MAJOR" == 17 && "$DO_BUILD" != 1 ]]; then
  pg_error "跨主版本升级必须构建本次代码，请去掉 --no-build"
fi
if [[ "$DO_BUILD" == 1 ]]; then
  echo "Installing Node/CMS/frontend libraries inside Docker images..."
  "${COMPOSE[@]}" build cms web >&2
fi

echo "[3/6] Preparing PostgreSQL"
if [[ "$PG_MAJOR" == 17 ]]; then
  upgrade_postgres
  # 只读取脚本原子落盘的卷名，不重复执行 env 文件中的其他设置。
  DOCIA_PG_VOLUME=$(sed -n 's/^DOCIA_PG_VOLUME=//p' "$ENV_FILE" | tail -1)
  export DOCIA_PG_VOLUME
  [[ -n "$DOCIA_PG_VOLUME" ]] || pg_error "无法读取新卷名"
fi
"${COMPOSE[@]}" up -d postgres
wait_healthy postgres 90
db_query() {
  "${COMPOSE[@]}" exec -T postgres psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "$1"
}

# 没有任何业务表时才初始化；人员表为空也可能是已有站点的合法状态。
empty_schema=$(db_query "SELECT NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public')")
if [[ "$empty_schema" == t && -n "${DOCIA_PG_VOLUME:-}" ]]; then
  pg_error "迁移后的库为空，拒绝导入或启动 CMS"
fi
# 首次导入中断时保留标记。导入器自身会拒绝向已有内容的库追加数据。
import_pending="$INFRA_DIR/backups/.$PROJECT.import-pending"
if [[ "$DO_IMPORT" == 1 && -z "${DOCIA_PG_VOLUME:-}" && ( "$empty_schema" == t || -f "$import_pending" ) ]]; then
  touch "$import_pending"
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
  "${COMPOSE[@]}" run --rm --no-deps cms npm run migrate
  REPORT_DIR=${DOCIA_REPORT_DIR:-$REPO_DIR/.deploy/migration-reports}
  mkdir -p "$REPORT_DIR/server-seed" "$REPORT_DIR/docs-poc"
  IMPORT_CONTAINER="docia-import-${PROJECT//[^a-zA-Z0-9_.-]/_}-$(date +%s)"
  "${COMPOSE[@]}" --profile tools run --name "$IMPORT_CONTAINER" --no-deps importer
  rm -- "$import_pending"
  "$DOCKER_BIN" cp "$IMPORT_CONTAINER:/app/server/seed/migration-report.json" "$REPORT_DIR/server-seed/"
  "$DOCKER_BIN" cp "$IMPORT_CONTAINER:/app/docs/poc/migration-report.md" "$REPORT_DIR/docs-poc/"
  "$DOCKER_BIN" rm -f "$IMPORT_CONTAINER" >/dev/null
  echo "Migration reports: $REPORT_DIR"
else
  echo "[4/6] Skipping legacy import"
fi

echo "[5/6] Starting CMS and public frontend"
"${COMPOSE[@]}" up -d cms web
wait_healthy cms 120
wait_healthy web 45
# CMS 容器可能已经更换 IP，重新解析网关上游。
"${COMPOSE[@]}" exec -T web nginx -s reload

echo "[6/6] Verifying public site through the same-origin gateway"
if [[ "$WEB_TLS" == "1" ]]; then
  # TLS mode: port 80 only redirects, so verify the real public origin (https)
  # from the host, including the http->https redirect.
  if ! command -v curl >/dev/null 2>&1; then
    echo "curl is required on the host to verify a TLS deployment." >&2
    exit 1
  fi
  ORIGIN=${PUBLIC_SERVER_URL%/}
  REVISION=$(curl -k -fsS --max-time 30 "$ORIGIN/api/v1/public/revision" 2>/dev/null || true)
  SITE_BYTES=$(curl -k -fsS --max-time 30 "$ORIGIN/api/v1/public/site" 2>/dev/null | wc -c || true)
  # 只绑定特定网卡时，使用它的地址验证重定向。通配监听可通过对应的回环地址验证。
  HTTP_PROBE_HOST=$WEB_BIND
  case "$WEB_BIND" in
    0.0.0.0) HTTP_PROBE_HOST=127.0.0.1 ;;
    ::|'[::]') HTTP_PROBE_HOST='[::1]' ;;
  esac
  HTTP_PROBE_URL="http://${HTTP_PROBE_HOST}:${WEB_PORT}/"
  REDIRECT_CODE=$(curl --noproxy '*' -s -o /dev/null -w '%{http_code}' --max-time 15 "$HTTP_PROBE_URL" 2>/dev/null || true)
  [[ "$REVISION" == *'"schemaVersion":1'* && "$SITE_BYTES" -gt 100 ]] || {
    echo "Public API verification through $ORIGIN failed." >&2
    exit 1
  }
  [[ "$REDIRECT_CODE" == "301" ]] || {
    echo "$HTTP_PROBE_URL did not answer with the expected 301 redirect (got: ${REDIRECT_CODE:-none})." >&2
    exit 1
  }
else
  REVISION=$("${COMPOSE[@]}" exec -T web wget -qO- http://127.0.0.1/api/v1/public/revision)
  SITE_BYTES=$("${COMPOSE[@]}" exec -T web wget -qO- http://127.0.0.1/api/v1/public/site | wc -c)
  [[ "$REVISION" == *'"schemaVersion":1'* && "$SITE_BYTES" -gt 100 ]] || {
    echo "Public API verification failed." >&2
    exit 1
  }
fi
# 单次连接读回六项统计，避免为每个数字单独创建 docker exec 和 psql 进程。
counts=$(db_query "SELECT
  count(*) FILTER (WHERE membership_status='current'),
  count(*) FILTER (WHERE membership_status='alumni'),
  (SELECT count(*) FROM publications WHERE _status='published'),
  (SELECT count(*) FROM research_areas WHERE _status='published'),
  (SELECT count(*) FROM news WHERE _status='published'),
  (SELECT count(*) FROM honors WHERE _status='published')
  FROM people WHERE _status='published'")
IFS='|' read -r CURRENT_PEOPLE ALUMNI PUBLICATIONS RESEARCH NEWS HONORS <<< "$counts"
printf 'Content     : current=%s alumni=%s publications=%s research=%s news=%s honors=%s\n' \
  "$CURRENT_PEOPLE" "$ALUMNI" "$PUBLICATIONS" "$RESEARCH" "$NEWS" "$HONORS"
printf 'Public site : %s/\n' "${PUBLIC_SERVER_URL%/}"
printf 'CMS admin   : %s/admin\n' "${PUBLIC_SERVER_URL%/}"
printf 'Public API  : %s/api/v1/public/site\n' "${PUBLIC_SERVER_URL%/}"
printf 'Revision    : %s\n' "$REVISION"
printf 'Credentials : %s (chmod 600, never commit)\n' "$ENV_FILE"
printf 'Project     : %s\n' "$PROJECT"
if [[ "$WEB_TLS" == "1" ]]; then
  echo "TLS         : enabled on port ${WEB_TLS_PORT} (http:${WEB_PORT} redirects to https)."
  if [[ -n "$DOCIA_ADMIN_ALLOW" ]]; then
    echo "Admin guard : /admin and /api are limited to ${DOCIA_ADMIN_ALLOW}; other IPs get 403."
  else
    echo "Admin guard : open to all IPs; restrict with --admin-allow <cidrs> if feasible."
  fi
else
  if [[ "$WEB_BIND" != "127.0.0.1" ]]; then
    echo "WARNING     : WEB_TLS=0 - admin credentials and session cookies travel in cleartext"
    echo "              HTTP when reachable from untrusted networks. Re-run with --tls."
  fi
fi
if [[ "$WEB_BIND" == "0.0.0.0" ]]; then
  if [[ "$WEB_TLS" == "1" ]]; then
    echo "Firewall    : open ${WEB_TLS_PORT}/tcp (and ${WEB_PORT}/tcp for the redirect) in the"
    echo "              server firewall/security group; keep 3300/55432 closed."
  else
    echo "Public HTTP is bound on port ${WEB_PORT}; open it in the server firewall/security group."
    echo "Production still requires a reviewed TLS reverse proxy for docia.org."
  fi
fi
if [[ $EUID -eq 0 ]] && command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  if [[ "$WEB_TLS" == "1" ]]; then
    echo "UFW is active. To expose this staging deployment: ufw allow ${WEB_TLS_PORT}/tcp && ufw allow ${WEB_PORT}/tcp"
  else
    echo "UFW is active. To expose this staging port: ufw allow ${WEB_PORT}/tcp"
  fi
fi
if [[ "$WEB_TLS" == "1" ]]; then
  echo "Dynamic deployment ready (TLS staging; reviewed reverse proxy still required for production)."
else
  echo "Dynamic deployment ready (HTTP; configure reviewed TLS for production)."
fi
