#!/usr/bin/env bash
# 由 deploy-dynamic.sh 加载。仅支持本项目的单库、单角色、Docker 命名卷布局。
# 不直接在旧库上执行 pg_upgrade，不删除旧卷，也不把历史内容重新导入。
set -euo pipefail

pg_error() {
  echo "PostgreSQL: $*" >&2
  exit 1
}

pg_image() {
  "$DOCKER_BIN" image inspect "$1" >/dev/null 2>&1 || "$DOCKER_BIN" pull "$1"
}

pg_volume_exists() {
  local result
  result=$("$DOCKER_BIN" volume ls --format '{{.Name}}' --filter "name=^$1$") || pg_error "无法枚举数据卷"
  [[ "$result" == "$1" ]]
}

# 检查实际卷，而非仅依赖容器；compose down 后仍可识别旧数据库。
detect_postgres() {
  PG_IMAGE=$("${COMPOSE[@]}" config --images postgres)
  pg_image "$PG_IMAGE"
  PG_CONTAINER=$("${COMPOSE[@]}" ps -aq postgres)
  PG_VOLUME=${DOCIA_PG_VOLUME:-${PROJECT}_postgres-data}
  PG_MAJOR=''
  local saved_volume="$INFRA_DIR/backups/.$PROJECT.active-volume"
  if [[ -f "$saved_volume" && "$(<"$saved_volume")" != "$PG_VOLUME" ]]; then
    pg_error "配置与上次切换记录 $saved_volume 不符，请恢复升级后的 env 文件"
  fi
  if [[ -n "${DOCIA_PG_VOLUME:-}" ]]; then
    [[ "$PG_VOLUME" == "${PROJECT}_postgres18-"* ]] || pg_error "卷名不属于当前项目"
  fi
  if [[ -n "$PG_CONTAINER" ]]; then
    local mounted
    mounted=$("$DOCKER_BIN" inspect -f '{{range .Mounts}}{{if or (eq .Destination "/var/lib/postgresql/data") (eq .Destination "/var/lib/postgresql")}}{{.Name}}{{end}}{{end}}' "$PG_CONTAINER")
    if [[ "$mounted" != "$PG_VOLUME" ]]; then
      # 切换指针后、Compose 重建前中断，可从已校验的新卷继续，但不能覆盖活跃旧库。
      [[ "$mounted" == "${PROJECT}_postgres-data" && -n "${DOCIA_PG_VOLUME:-}" &&
         $("$DOCKER_BIN" inspect -f '{{.State.Running}}' "$PG_CONTAINER") == false ]] ||
        pg_error "当前容器的实际数据卷与配置不符，拒绝切换"
    fi
  fi
  if ! pg_volume_exists "$PG_VOLUME"; then
    if [[ -n "${DOCIA_PG_VOLUME:-}" || -n "$PG_CONTAINER" ]] || pg_volume_exists "${PROJECT}_media-data"; then
      pg_error "找不到现有站点的数据卷 ${PG_VOLUME}，拒绝启动空库"
    fi
    return
  fi
  PG_MAJOR=$("$DOCKER_BIN" run --rm --network none --entrypoint sh \
    --mount "type=volume,src=$PG_VOLUME,dst=/inspect,readonly" "$PG_IMAGE" -ec '
      if [ -s /inspect/PG_VERSION ]; then cat /inspect/PG_VERSION
      elif [ -s /inspect/18/docker/PG_VERSION ]; then cat /inspect/18/docker/PG_VERSION
      elif [ -n "$(ls -A /inspect)" ]; then echo unknown
      fi')
  case "$PG_MAJOR" in
    17|18)
      if [[ -n "${DOCIA_PG_VOLUME:-}" ]] && ! pg_volume_exists "${PROJECT}_media-data"; then
        pg_error "未找到原媒体卷，拒绝创建空卷"
      fi
      ;;
    '') [[ -z "${DOCIA_PG_VOLUME:-}" && -z "$PG_CONTAINER" ]] || pg_error "已配置的数据卷为空" ;;
    *) pg_error "不支持的目录布局或版本 $PG_MAJOR" ;;
  esac
}

# 两个临时数据库均不发布端口，仅通过 docker exec 的本地套接字读写。
pg_sql() {
  "$DOCKER_BIN" exec -i "$1" psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "${@:2}"
}

pg_wait() {
  local attempt
  for attempt in {1..90}; do
    # initdb 的临时进程只开放套接字；等到正式服务监听 TCP 再恢复。
    if "$DOCKER_BIN" exec "$1" pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      return
    fi
    [[ $("$DOCKER_BIN" inspect -f '{{.State.Running}}' "$1") == true ]] || break
    sleep 1
  done
  pg_error "临时数据库启动失败"
}

# 用子 shell 隔离陷阱和临时变量。提交点是最后的 .env 原子替换。
# 在此之前失败会恢复原先运行的容器；提交后不再自动切回可能落后的 17。
upgrade_postgres() (
  umask 077
  local old_image=postgres:17.12-alpine source_id='' target_id='' env_tmp=''
  local old_db old_cms old_web backup target_volume other_dbs
  old_db=$("${COMPOSE[@]}" ps -q postgres)
  old_cms=$("${COMPOSE[@]}" ps -q cms)
  old_web=$("${COMPOSE[@]}" ps -q web)
  if [[ -n "$PG_CONTAINER" ]]; then
    old_image=$("$DOCKER_BIN" inspect -f '{{.Image}}' "$PG_CONTAINER")
  fi
  pg_image "$old_image"
  pg_volume_exists "${PROJECT}_media-data" || pg_error "未找到原媒体卷"
  if [[ -n "$old_cms" ]]; then
    local media
    media=$("$DOCKER_BIN" inspect -f '{{range .Mounts}}{{if eq .Destination "/data/media"}}{{.Name}}{{end}}{{end}}' "$old_cms")
    [[ "$media" == "${PROJECT}_media-data" ]] || pg_error "原媒体挂载不是标准命名卷"
  fi
  [[ -z "${DOCIA_PG_VOLUME:-}" ]] || pg_error "不支持自定义的 17 卷"
  [[ -w "$ENV_FILE" && ! -L "$ENV_FILE" ]] || pg_error "升级需要可写的普通 env 文件"
  mkdir -p "$INFRA_DIR/backups"
  backup=$(mktemp -d "$INFRA_DIR/backups/pg17-$PROJECT.XXXXXX")
  target_volume="${PROJECT}_postgres18-$(random_hex 6)"
  echo "准备从 $PG_VOLUME 迁移到 ${target_volume}，备份目录 $backup"
  printf 'source=%s\ntarget=%s\n' "$PG_VOLUME" "$target_volume" > "$backup/volumes.txt"
  "$DOCKER_BIN" volume create --label "com.docker.compose.project=$PROJECT" \
    --label com.docker.compose.volume=postgres-data "$target_volume" >/dev/null
  pg_rollback() {
    local status=$?
    set +e
    if [[ -n "$target_id" ]]; then "$DOCKER_BIN" stop -t 60 "$target_id" >/dev/null; fi
    if [[ -n "$source_id" ]]; then "$DOCKER_BIN" stop -t 60 "$source_id" >/dev/null; fi
    if [[ -n "$env_tmp" ]]; then rm -f -- "$env_tmp"; fi
    if ! grep -Fxq "DOCIA_PG_VOLUME=$target_volume" "$ENV_FILE"; then
      echo "切换前失败，保留旧卷，尝试恢复原容器。请检查 $backup" >&2
      local writers
      writers=$("$DOCKER_BIN" ps -q --no-trunc --filter "volume=$PG_VOLUME") || exit 1
      if [[ -n "$writers" && "$writers" != "$old_db" ]]; then
        echo "旧卷仍有其他容器在运行，禁止同时启动两个数据库进程" >&2
        exit 1
      fi
      if [[ -n "$old_db" ]]; then
        "$DOCKER_BIN" start "$old_db" >/dev/null || exit 1
        pg_wait "$old_db"
      fi
      if [[ -n "$old_cms" ]]; then "$DOCKER_BIN" start "$old_cms" >/dev/null; fi
      if [[ -n "$old_web" ]]; then "$DOCKER_BIN" start "$old_web" >/dev/null; fi
    fi
    exit "$status"
  }
  trap pg_rollback EXIT
  trap 'exit 130' INT TERM HUP
  # 先初始化新卷，减少对现有站点的停机时间。密码经环境传递，不在命令行展开。
  target_id=$("$DOCKER_BIN" run -d --rm --network none -e POSTGRES_USER -e POSTGRES_PASSWORD -e POSTGRES_DB \
    -e POSTGRES_INITDB_ARGS=--data-checksums -v "$target_volume:/var/lib/postgresql" "$PG_IMAGE")
  pg_wait "$target_id"
  echo "暂停站点写入并导出现有 PostgreSQL 17 数据"
  "${COMPOSE[@]}" stop -t 60 web cms postgres
  local writers
  writers=$("$DOCKER_BIN" ps -q --filter "volume=$PG_VOLUME")
  [[ -z "$writers" ]] || pg_error "仍有其他容器占用旧卷"
  source_id=$("$DOCKER_BIN" run -d --rm --network none -v "$PG_VOLUME:/var/lib/postgresql/data" "$old_image")
  pg_wait "$source_id"
  [[ $(pg_sql "$source_id" -c "SELECT current_setting('server_version_num')::int / 10000") == 17 ]] || pg_error "源库版本不匹配"
  other_dbs=$(pg_sql "$source_id" -c "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname NOT IN ('postgres',current_database())")
  [[ -z "$other_dbs" ]] || pg_error "存在额外数据库，不能按单库部署迁移"
  local roles
  roles=$(pg_sql "$source_id" -c "SELECT rolname FROM pg_roles WHERE rolname !~ '^pg_' AND rolname <> current_user")
  [[ -z "$roles" ]] || pg_error "存在额外 PostgreSQL 角色，请单独迁移"
  [[ $(pg_sql "$source_id" -c "SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('public.payload_migrations') IS NOT NULL") == t ]] ||
    pg_error "未找到预期的 DOCIA 账号表和迁移历史"
  "$DOCKER_BIN" exec "$source_id" pg_dump --format=custom -U "$POSTGRES_USER" -d "$POSTGRES_DB" > "$backup/database.dump"
  pg_sql "$source_id" < "$SCRIPT_DIR/check-database.sql" > "$backup/source.txt"
  [[ -s "$backup/source.txt" ]] || pg_error "旧库没有业务表，拒绝以空库覆盖"
  "$DOCKER_BIN" exec -i "$target_id" pg_restore --exit-on-error --single-transaction \
    -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$backup/database.dump"
  pg_sql "$target_id" < "$SCRIPT_DIR/check-database.sql" > "$backup/target.txt"
  cmp "$backup/source.txt" "$backup/target.txt" || pg_error "表内容或序列不一致"
  echo "所有业务表与序列核对通过，在隔离的新库执行 Payload 迁移"
  DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:5432/$POSTGRES_DB" \
    "$DOCKER_BIN" run --rm --network "container:$target_id" -e DATABASE_URL -e PAYLOAD_SECRET -e PUBLIC_SERVER_URL \
    "${PROJECT}-cms" npm run migrate
  "$DOCKER_BIN" stop -t 60 "$source_id" >/dev/null
  source_id=''
  "$DOCKER_BIN" stop -t 60 "$target_id" >/dev/null
  target_id=''
  # 只写一个卷指针。容器销毁或重启后，Compose 仍指向已验证的新卷。
  env_tmp=$(mktemp "${ENV_FILE}.upgrade.XXXXXX")
  cp -p "$ENV_FILE" "$env_tmp"
  chmod 600 "$env_tmp"
  printf '\nDOCIA_PG_VOLUME=%s\n' "$target_volume" >> "$env_tmp"
  mv "$env_tmp" "$ENV_FILE"
  trap - EXIT INT TERM HUP
  printf '%s\n' "$target_volume" > "$INFRA_DIR/backups/.$PROJECT.active-volume"
  echo "数据库切换完成。保留原卷 $PG_VOLUME 及受限备份 ${backup}。"
)
