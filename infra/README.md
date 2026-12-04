# DOCIA 动态化隔离环境（PoC）

这里是 Phase 0–3 的本地/staging 开发环境，不是生产部署配置。独立的 Compose project 使用：

- PostgreSQL 17.12 Alpine（镜像 digest 已在 Compose 锁定），仅绑定 `127.0.0.1:55432`；
- Payload CMS/Next，仅绑定 `127.0.0.1:3300`；
- 独立的 `postgres-data` 与 `media-data` 命名卷；
- 本机 Homebrew PostgreSQL 17.12 工具用于 `pg_dump`/`psql` 检查。

不会触碰其他 Docker Compose 项目。现有 `tools/deploy-*`、生产 Nginx 和 `docia.org` 均不在本目录操作范围内。

## 首次准备

```bash
cp infra/.env.example infra/.env
# 仅修改本地占位值；infra/.env 已 gitignore。
export DOCKER_BIN="$HOME/.docker/bin/docker"   # Docker Desktop CLI 不在当前 PATH 时
"$DOCKER_BIN" compose --env-file infra/.env -f infra/compose.poc.yaml up -d postgres
```

容器状态与数据库连通性：

```bash
"$DOCKER_BIN" compose --env-file infra/.env -f infra/compose.poc.yaml ps
"$DOCKER_BIN" compose --env-file infra/.env -f infra/compose.poc.yaml exec -T postgres \
  psql -U docia -d docia_poc -c 'select version()'
```

## 数据库迁移和种子

在已设置的隔离环境变量下运行（数据库 URL 使用 `127.0.0.1:55432`）：

```bash
DATABASE_URL='postgres://docia:docia_local_only@127.0.0.1:55432/docia_poc' \
PAYLOAD_SECRET='local-poc-only-change-me-32-characters-minimum' \
npm --prefix server run migrate

DOCIA_SEED_CONFIRM=docia-phase0-isolated \
DOCIA_SEED_ADMIN_EMAIL=... DOCIA_SEED_ADMIN_PASSWORD=... \
DATABASE_URL='...' PAYLOAD_SECRET='...' \
npm --prefix server run seed
```

种子脚本拒绝非 `docia_poc` 数据库和非本地/Compose 主机，并且不会覆盖已有版本。

## 备份

```bash
DOCKER_BIN="$HOME/.docker/bin/docker" infra/scripts/backup-poc.sh
```

默认写到 `infra/backups/<UTC时间>-docia-poc/`，内容为：

- `database.dump`：`pg_dump -Fc`；
- `media.tar`：持久媒体卷快照；
- `manifest.txt`：应用 commit、公开 revision、Compose project 与镜像信息；
- `SHA256SUMS`：三个文件的校验和。

脚本拒绝把备份写进 `dist/`、`.git/` 或根目录，并设置目录/文件权限。不会自动删除旧备份。

## 恢复演练

必须在**单独的 Compose project 和全新卷**中进行，不得覆盖当前 PoC：

```bash
cp infra/.env.example infra/.env.restore
# 修改 COMPOSE_PROJECT_NAME=docia-restore，POSTGRES_PORT/CMS_PORT 使用不同空闲端口
DOCIA_ENV_FILE=infra/.env.restore "$DOCKER_BIN" compose \
  --env-file infra/.env.restore -f infra/compose.poc.yaml up -d postgres

DOCIA_ENV_FILE=infra/.env.restore RESTORE_CONFIRM=docia-restore \
  DOCKER_BIN="$HOME/.docker/bin/docker" \
  infra/scripts/restore-poc.sh "$(pwd)/infra/backups/<backup-directory>"
```

恢复脚本先校验 `SHA256SUMS`，目标 `public` schema 或媒体卷非空时拒绝执行；不会使用 `--clean` 覆盖数据库。恢复后启动 CMS，核对公开快照、账号、权限、媒体和 BibTeX 导出。

## 本机同源预览

CMS 启动后，自动浏览器验收可用本地代理把前端 `dist/` 与 CMS 放在同一 origin：

```bash
DOCIA_POC_DYNAMIC=1 PREVIEW_PORT=8088 CMS_URL=http://127.0.0.1:3300 \
  node infra/scripts/preview-poc.mjs
```

打开 <http://127.0.0.1:8088/>；`/api`、`/admin`、`/_next` 会代理到 CMS。该代理只用于本地验收，不是生产服务器，也不替代正式 Nginx 配置。

## 验证结果（2026-12-04）

- 最终备份：`20261204T151219Z-docia-poc`，含数据库 dump、真实上传的私有 PNG 媒体、完整 manifest 与 SHA-256；manifest 记录 `app_tree=dirty-uncommitted`、tracked diff 哈希和 CMS 镜像 ID；
- 恢复：独立 project `docia-restore`、全新卷、独立端口；SHA-256 全部通过；
- 恢复后 revision 96，公开数据 6 在职/6 校友/34 论文/3 方向/8 新闻/2 荣誉与源一致；
- 恢复媒体卷包含全部测试 PNG；恢复 CMS 健康检查通过；
- 恢复演练结束后容器已停止，卷保留供检查。

真实 `.env`、备份、数据库卷和媒体内容都不进入 Git。G0/G1/G3 的实测结果记录在 `docs/poc/g0.md` 与 `docs/poc/phase-1-3-report.md`，不能用本 README 代替验收。生产恢复还必须使用加密异机副本并完成负责人签字。

## Nginx 同源样例

`nginx.poc.conf.example` 仅用于本机/隔离 staging 的同源验证，明确将 `/api/v1/public/`、`/api/`、`/admin` 和 `/_next/` 代理到 CMS，其余请求提供前端 `dist/`。正式域名、TLS、cookie/CSRF、缓存头与服务器资源必须在获得生产切换授权后单独设计与审查。
