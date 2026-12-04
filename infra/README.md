# DOCIA 动态站点部署与运维

这里是 Phase 1–3 的服务器/staging 部署环境，不是 `docia.org` 生产切换配置。独立 Compose project 包含：

- `web`：Nginx 前端 + 同源 `/api`、`/admin`、`/_next` 网关；
- `cms`：Payload 3.94.2 / Next 16.4.5（容器只绑定主机回环端口）；
- `postgres`：PostgreSQL 17.12 Alpine，镜像 digest 已锁定；
- `importer`：首次导入专用一次性镜像（`tools` profile），根内容解析依赖和 CMS 依赖在镜像内自动安装；
- 独立 `postgres-data`、`media-data` 命名卷。

不会触碰其他 Docker Compose 项目、现有静态 `tools/deploy-*` 或生产 Nginx。

## 从零服务器一键部署

目标：全新 Debian 12 / Ubuntu 22.04/24.04，root/sudo，联网。宿主机不需要 Docker、Node、npm、PostgreSQL、Nginx。

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器IP或域名> --port 8080
```

或服务器上已有仓库：

```bash
sudo ./tools/deploy-dynamic.sh --public-host <服务器IP或域名> --port 8080
```

脚本自动完成：

1. 安装 git，克隆/更新仓库到 `/opt/docia-site`；
2. 检查 Docker/Compose，缺失时从 Docker 官方 apt 源安装 Docker Engine、Buildx 与 Compose plugin，并启动服务；
3. 生成 `infra/.env`，随机生成 PostgreSQL 密码、Payload secret、管理员/编辑者/发布者密码，权限 600；
4. 启动 PostgreSQL，执行两个版本化 migration；
5. 空库时构建 `importer` 镜像并导入全部现有内容（Node/解析库在容器内自动安装）；已有数据则跳过；
6. 构建并启动 CMS + Nginx 前端，等待健康检查；
7. 通过同源 `/api/v1/public/revision` 和 `/site` 验收，并输出公开地址、revision 和内容计数。

部署入口：

```text
前端/后台/API 同源：http://<host>:8080/
后台：              http://<host>:8080/admin
公开 API：          http://<host>:8080/api/v1/public/site
```

后台密码只写在服务器的 `infra/.env`。查看账号键名但不要打印到公开日志：

```bash
sudo grep '^DOCIA_.*EMAIL=' infra/.env
sudo grep '^DOCIA_SEED_ADMIN_PASSWORD=' infra/.env   # 仅管理员本地查看
```

常用操作：

```bash
sudo ./tools/deploy-dynamic.sh --help
sudo ./tools/deploy-dynamic.sh --public-host <host> --port 80
sudo ./tools/deploy-dynamic.sh --down        # 保留数据库与媒体卷
sudo ./tools/deploy-dynamic.sh               # 幂等重跑；已有内容不会重复导入
```

一键脚本输出的是 **HTTP staging 服务**。生产 HTTPS 域名、TLS、防火墙、MFA、备份和切换审批仍需单独完成。

## 本地/手工检查

本地 Docker 已运行时也可以用同一脚本，绑定回环地址：

```bash
cp infra/.env.example infra/.env
./tools/deploy-dynamic.sh --env-file infra/.env --public-host 127.0.0.1 --bind 127.0.0.1 --port 8080
```

容器状态、数据库连通性：

```bash
docker compose --env-file infra/.env -f infra/compose.poc.yaml ps
docker compose --env-file infra/.env -f infra/compose.poc.yaml exec -T postgres \
  psql -U docia -d docia_poc -c 'select version()'
```

手工 migration/导入（一般不需要，一键脚本已覆盖；以下需要宿主机 Node 24+）：

```bash
npm --prefix server run migrate
npm --prefix server run import:legacy
```

迁移导入脚本拒绝非隔离 `docia_poc` 数据库。一键部署会在容器内运行导入，报告默认写到 `.deploy/migration-reports/`（已 gitignore），不会弄脏服务器上的 Git 工作树；手工导入则写到 `server/seed/migration-report.json` 与 `docs/poc/migration-report.md`。

## 备份

在 Docker 可用的服务器或开发机执行：

```bash
sudo infra/scripts/backup-poc.sh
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
# 修改 COMPOSE_PROJECT_NAME=docia-restore，WEB_BIND=127.0.0.1，
# WEB_PORT/POSTGRES_PORT/CMS_PORT 使用不同空闲端口
sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" \
  docker compose --env-file "$PWD/infra/.env.restore" \
  -f "$PWD/infra/compose.poc.yaml" up -d postgres

sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" RESTORE_CONFIRM=docia-restore \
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

## Nginx 同源实现

- `nginx.docker.conf`：一键部署实际使用的 Nginx 配置，作为 `web` 容器提供 `dist/` 并代理 `/api/v1/public/`、`/api/`、`/admin`、`/_next/` 到 `cms:3000`；
- `nginx.poc.conf.example`：主机 Nginx/TLS 反向代理的参考样例，仅用于 staging 预演。

正式域名、TLS、cookie/CSRF、缓存头、安全组与服务器资源必须在获得生产切换授权后单独设计与审查。HTTP staging 不应直接作为 `docia.org` 生产 HTTPS 入口。
