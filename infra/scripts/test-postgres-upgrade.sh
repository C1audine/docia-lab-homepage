#!/usr/bin/env bash
# 仅使用独立项目和随机名称的测试卷。脚本副本的备份、日志、密钥都在临时目录内。
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
project="docia-upgrade-$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"
unset DOCIA_ENV_FILE DOCIA_PG_VOLUME DOCIA_REPORT_DIR COMPOSE_PROJECT_NAME COMPOSE_FILE
cd "$work"
cp -R "$root/infra/scripts" .
sed "s|context: \.\.$|context: '$root'|" "$root/infra/compose.poc.yaml" > compose.poc.yaml
sed -e 's|postgres:18.7-alpine@sha256:.*|postgres:17.12-alpine|' \
    -e 's|postgres-data:/var/lib/postgresql$|postgres-data:/var/lib/postgresql/data|' \
    -e '/    name: .*DOCIA_PG_VOLUME/d' compose.poc.yaml > legacy.yaml
# 端口 0 让 Docker 选择空闲端口。使用外部 HTTPS 来源模拟反向代理配置。
sed -e "s/^COMPOSE_PROJECT_NAME=.*/COMPOSE_PROJECT_NAME=$project/" \
    -e 's/^\([A-Z_]*_PORT\)=.*/\1=0/' \
    -e 's|^PUBLIC_SERVER_URL=.*|PUBLIC_SERVER_URL=https://site.example.org|' \
    "$root/infra/.env.example" > .env
echo 'WEB_TLS_PORT=0' >> .env
cp .env original.env
dc() { docker compose --env-file .env -p "$project" -f "$file" "$@"; }
file=legacy.yaml
cleanup() {
  # 只清理本次创建的测试资源，绝不按照工作区 .env 或当前 Compose 项目删除卷。
  dc down --remove-orphans || true
  docker volume ls -q --filter "label=com.docker.compose.project=$project" |
    while read -r vol; do
      if [[ "$vol" == "${project}_"* ]]; then docker volume rm "$vol"; fi
    done
  docker image rm "$project-cms" "$project-web" "$project-importer" >/dev/null 2>&1 || true
  cd "$root"
  rm -r -- "$work"
}
trap cleanup EXIT
check_data() {
  dc exec -T postgres psql -XqAt -v ON_ERROR_STOP=1 -U docia -d docia_poc < "$root/infra/scripts/check-database.sql" > actual
  cmp expected actual
  dc exec -T cms cat /data/media/probe.txt | cmp - probe.txt
  dc exec -T web wget -qO- http://127.0.0.1/api/v1/public/site | cmp - site.json
}
dc --profile tools build cms web importer
dc up -d --wait postgres
dc run --rm --no-deps cms npm run migrate
dc --profile tools run --rm --no-deps importer
dc up -d --wait cms web
echo "持久化媒体 $project" > probe.txt
dc exec -T cms sh -c 'cat > /data/media/probe.txt' < probe.txt
dc exec -T web wget -qO- http://127.0.0.1/api/v1/public/site > site.json
dc exec -T postgres psql -XqAt -v ON_ERROR_STOP=1 -U docia -d docia_poc < scripts/check-database.sql > expected
grep -q '^public.users|[1-9]' expected
grep -q '^public.content_events|[1-9]' expected

# 人为制造跨版本校验差异，要求回退到原来的服务与原来的数据。
echo "SELECT current_setting('server_version_num');" >> scripts/check-database.sql
if ./scripts/deploy-dynamic.sh > failure.log 2>&1; then exit 1; fi
grep -q '表内容或序列不一致' failure.log || { cat failure.log; exit 1; }
cmp original.env .env
dc up -d --wait --no-recreate cms web
check_data
cp "$root/infra/scripts/check-database.sql" scripts/
# 删除旧容器但保留卷，测试脚本不依赖运行中的容器。旧初始化邮箱不应再次创建。
dc down
echo 'DOCIA_BOOTSTRAP_ADMIN_EMAIL=obsolete@example.org' >> .env
file=compose.poc.yaml
./scripts/deploy-dynamic.sh
dc exec -T postgres postgres -V | grep '18\.7'
dc exec -T cms printenv PUBLIC_SERVER_URL | grep -Fx 'https://site.example.org'
docker volume inspect "${project}_postgres-data" >/dev/null
check_data
cp .env upgraded.env
./scripts/deploy-dynamic.sh --no-build
cmp upgraded.env .env
check_data
echo 'PostgreSQL 17 → 18 migration, rollback and repeat deployment passed.'
