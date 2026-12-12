# 动态站运维手册（Payload CMS + PostgreSQL）

> **旧库升级**　保留原 `infra/.env`，使用 `./tools/deploy-dynamic.sh` 自动迁移 PostgreSQL 17 至 18.7。
> 首次升级需短暂停写和额外磁盘空间，详见第 6.2 节。直接运行 Compose 不会执行跨版本迁移。
>
> 适用范围：本仓库的动态站点——Nginx 同源前端 + Payload 3 CMS + PostgreSQL 18 + 首次导入镜像 + 持久卷。
>
> 动态站是当前发布方式。下文端口和域名为示例，正式环境的配置与发布版本以负责人的记录为准。更新验收见第 8 节。
>
> 最后更新：2026-12-12。动态站组件版本见第 2 节。

## 0. 一页速查

| 我想…… | 命令 / 章节 |
| --- | --- |
| 从零部署 | `sudo tools/bootstrap-dynamic-server.sh --public-host <host> --port 8080`（§3） |
| 启动/停止/查看状态 | `deploy-dynamic.sh`、`docker compose ps`（§6） |
| 登录后台 | `http://<host>:8080/admin`（§6.3） |
| 编辑/发布内容 | [CMS-EDITOR-GUIDE.md](CMS-EDITOR-GUIDE.md)；运维操作见本手册 §6.3 |
| 查看数据库 | `dc exec -T postgres psql ...`（§5.2） |
| 执行 migration | `dc run --rm --no-deps cms npm run migrate`（§5.4） |
| 备份数据库 + 媒体 | `sudo infra/scripts/backup-poc.sh`（§5.6） |
| 恢复演练 | 独立 project + 全新卷 + `restore-poc.sh`（§5.7） |
| 验收/健康检查 | `curl .../api/v1/public/revision`（§7） |
| 故障排查 | §9 |

本文命令在仓库根目录执行。`dc` 代表当前部署所用的 Compose 项目。

```bash
cd /opt/docia-site
dc() { docker compose --env-file infra/.env -f infra/compose.poc.yaml "$@"; }
```

> 如果使用的是自定义 env 文件（例如恢复演练的 `infra/.env.restore`），所有命令里的 `infra/.env` 和 `dc` 都要换成对应文件与 project，见 §5.7。

## 1. 内容来源与运行边界

- **演练隔离**：演练使用独立域名或端口，正式 DNS 和网关由对应发布流程管理。
- 仓库的 Docker Compose 定义一个 PostgreSQL、一个 CMS 和一个 Nginx 服务。多实例与高可用需要独立部署设计。
- 正式内容在 CMS 中维护，访客读取 PostgreSQL 生成的公开快照。仓库的 `content/` 用于本地预览和空库首次导入。
- 真实 `.env`、数据库卷、媒体文件、备份和 SSH 私钥都不进入 Git、`dist/` 或公开 Webroot。

## 2. 架构与组件

### 2.1 组件

| 组件 | 镜像/版本 | 作用 | 主机绑定 |
| --- | --- | --- | --- |
| `web` | Nginx 1.30.9 Alpine（`infra/Dockerfile.web`） | 提供 React `19.3.1`、TypeScript `7.0.2` 和 Vite `8.4.2` 的访客端；把 `/api/v1/public/`、`/api/`、`/admin`、`/_next/` 代理到 CMS，实现同源 | `WEB_BIND:WEB_PORT`（Compose 缺省 `127.0.0.1:8080`；从零脚本生成的 env 默认 `0.0.0.0:8080`） |
| `cms` | Payload `3.96.0`、Next.js `16.5.1`、React `19.3.1`，Node `26.15.0` | 中文后台、审核工作流、公开 API、媒体、BibTeX | `CMS_PORT`（默认 `127.0.0.1:3300`） |
| `postgres` | PostgreSQL `18.7` Alpine（digest 锁定） | 内容、版本、审计、公开快照、账号、Payload 元数据 | `POSTGRES_PORT`（默认 `127.0.0.1:55432`） |
| `importer` | 同 CMS 仓库的 one-shot 镜像（`tools` profile） | 空库时全量导入 `content/` 并生成对账报告 | 无端口，运行后退出 |
| 卷 | `<project>_postgres-data`、`<project>_media-data` | 数据库与媒体持久化 | — |

### 2.2 请求链路与内容发布

```text
浏览器
  │  http://<host>:8080/
  ▼
web (Nginx)
  ├─ /                 → dist/ 静态前端
  ├─ /api/v1/public/*  → cms:3000  公开聚合快照 / revision / BibTeX / 媒体
  ├─ /api/* /admin     → cms:3000  Payload 后台与工作流
  └─ /_next/*          → cms:3000  CMS 前端资源

CMS 编辑/审核 ──► PostgreSQL
                    ├─ 各集合与版本表
                    ├─ content_events（追加式审计）
                    └─ public_snapshot（唯一公开投影 + revision）
                          │
                          └─► /api/v1/public/site（一次返回完整兼容 DTO）

前端每 60 秒轮询 /api/v1/public/revision；revision 变化时重新拉取 /site，
不刷新页面、不需要重新构建前端。
```

关键性质：

- 公开读取永远读**一个已存储快照**，不会把不同发布版本的集合拼接在一起。
- 发布、公开快照、revision 和审计事件在**同一个 PostgreSQL 事务**里提交；失败不会改变公开快照。
- 公开 API 拒绝任意查询参数（包括 `draft`、`depth`），`site` 与全量 BibTeX 支持 ETag/304。
- 媒体 URL 只在文件仍被当前公开快照引用时返回；私有/未发布媒体不可绕过授权访问。

### 2.3 端口与入口

```text
公开站点 / 后台 / API（同源）：http://<host>:8080/          （--tls 时 https://<host>:8443/，http 仅 301 跳转）
后台登录：                     http://<host>:8080/admin       （--tls 时 https://<host>:8443/admin）
公开聚合：                     http://<host>:8080/api/v1/public/site
revision：                     http://<host>:8080/api/v1/public/revision
本机调试 CMS 直连：            http://127.0.0.1:3300/health
PostgreSQL（仅回环）：         127.0.0.1:55432
```

`PUBLIC_SERVER_URL` 必须填写用户浏览器实际访问的 origin（协议 + 主机 + 端口），否则后台 CSRF/回调和同源判断会出错。
`--tls` 启用后它自动变为 `https://<host>:<tls-port>`，会话 cookie 随之带 `Secure` 标志。公网开放步骤见 §3.6，网关内置防御见 §3.7。

## 3. 从零部署动态站

### 3.1 目标环境

- 全新 Debian 12 / Ubuntu 22.04 / 24.04；root 或 sudo；可访问 GitHub 与 Docker 官方源。
- 宿主机**不需要**预装 Docker、Node、npm、PostgreSQL、Nginx；脚本会安装 Docker Engine + Compose plugin，Node/CMS/解析依赖都在镜像内。
- 默认监听 HTTP，启用 `--tls` 时由网关使用配置的证书提供 HTTPS 和 HTTP 重定向。
- 从零脚本生成的 env 默认 `WEB_BIND=0.0.0.0`，前端会监听所有网卡；只允许本机访问时显式传 `--bind 127.0.0.1`。CMS 与 PostgreSQL 始终只绑定回环地址。

### 3.2 方式 A：服务器从零（推荐）

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器IP或域名> --port 8080
```

`bootstrap-dynamic-server.sh` 只负责：

1. 安装 git；
2. 克隆/更新仓库到 `/opt/docia-site`（可用 `DOCIA_INSTALL_DIR` 修改）；
3. 调用 `tools/deploy-dynamic.sh` 完成其余步骤。

`deploy-dynamic.sh` 随后：

1. 检查/安装 Docker Engine + Compose plugin，启动 daemon；
2. 没有 env 文件时自动生成 `infra/.env`（随机密钥、权限 600）；
3. 检查已有容器的数据库主版本，启动 PostgreSQL 并构建 CMS 和 Web 镜像；
4. 仅首次导入前预先建表并构建或复用 importer 镜像，导入全部内容并复制迁移报告到 `.deploy/migration-reports/`；
5. 启动 CMS 和 Nginx，等待健康检查。日常更新由 CMS 启动时执行迁移，不再单独创建迁移容器；
6. 通过同源网关验证公开 API，输出地址、revision 和内容计数。

### 3.3 方式 B：已有仓库/本机联调

```bash
cd /opt/docia-site
sudo ./tools/deploy-dynamic.sh --public-host <host> --port 8080
```

本机 Docker 联调（只绑定回环）：

```bash
cp infra/.env.example infra/.env        # 使用示例占位值；仅本地
./tools/deploy-dynamic.sh \
  --env-file infra/.env \
  --public-host 127.0.0.1 \
  --bind 127.0.0.1 \
  --port 8080
```

### 3.4 参数

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `--env-file PATH` | `infra/.env` | 隔离 env 文件；存在则直接使用，不存在则生成 |
| `--public-host HOST` | 自动探测 | 写入 `PUBLIC_SERVER_URL` 的浏览器 origin；服务器部署建议显式指定 |
| `--bind ADDRESS` | `0.0.0.0` | 前端绑定地址；只允许同机访问用 `127.0.0.1` |
| `--port PORT` | `8080` | 前端公开 HTTP 端口 |
| `--tls` / `--no-tls` | 关闭 | 网关启用/关闭 TLS（https + http→https 重定向），详见 §3.6 |
| `--tls-port PORT` | `8443` | 公开 https 端口（443 时 URL 不带端口） |
| `--tls-dir DIR` | `infra/tls` | 证书目录（`fullchain.pem`/`privkey.pem`，gitignored） |
| `--admin-allow LIST` | 不限制 | 逗号分隔 IP/CIDR 白名单，只允许这些地址访问 `/admin`、`/_next` 与 `/api`（公开 API 除外），其余 403 |
| `--no-build` | 关闭 | 复用已有 `cms`/`web`/`importer` 镜像，不触发构建 |
| `--skip-import` | 关闭 | 空库也不导入内容 |
| `--build-frontend` | 关闭 | 同时在宿主机生成供本地预览的 `dist/`（建议使用与 CI 一致的 Node.js 26.15.0 和 npm） |
| `--down` | — | 停止/移除本项目容器，**保留**数据库与媒体卷 |
| `--help` | — | 帮助 |

`--no-build` 的语义：复用已有镜像。使用前必须确认 `cms`、`web`、`importer` 三张镜像都已存在
（脚本会显式校验 importer；cms/web 缺失时 Compose 仍可能尝试构建）。首次部署或代码/Dockerfile 变化后，不要使用 `--no-build`。

Web 镜像使用仓库源码和 `package-lock.json` 在 Node 构建阶段生成前端，再复制到最终 Nginx 镜像。干净检出即可构建，宿主机的 `dist/` 在 Git 和 Docker 构建上下文中均被忽略。

幂等性：重复执行不会重复导入。仅在没有业务表的库首次导入，导入中断时保留重试标记。跨版本迁移保留数据库导出，完整备份见 §5.6。

### 3.5 部署产物与位置

| 内容 | 位置 |
| --- | --- |
| 代码 | `/opt/docia-site`（`DOCIA_INSTALL_DIR`） |
| 密钥与运行配置 | `/opt/docia-site/infra/.env`（600） |
| 迁移报告 | `/opt/docia-site/.deploy/migration-reports/`（gitignore） |
| 数据库/媒体卷 | 默认卷 `<project>_postgres-data`、`<project>_media-data`，升级后的数据库卷见 `DOCIA_PG_VOLUME` |
| 容器/网络 | Compose project（自动生成的 env 默认 `docia-dynamic`；`.env.example` 本地示例为 `docia-poc`；脚本拒绝 `production`/`docia-production`） |
| TLS 证书（启用 `--tls` 时） | `/opt/docia-site/infra/tls/`（gitignore，权限 600） |

### 3.6 把现有回环部署切换为公网可访问（含加固）

适用场景：部署已经存在，`infra/.env` 里 `WEB_BIND=127.0.0.1`、`PUBLIC_SERVER_URL=http://127.0.0.1:8080`，
后台只能从服务器本机访问；现在需要从公网访问后台并加固。CMS 与 PostgreSQL 始终保持只绑定回环，公开流量只经过 `web` 同源网关。

**第 1 步：获取 TLS 证书（强烈建议；无加密的公网 HTTP 后台会明文传输账号密码与会话 cookie）。**

路径 A —— 有域名（如 docia.org，推荐）：Let's Encrypt 正式证书，浏览器完全信任、无告警、自动续期。

```bash
cd /opt/docia-site
# 1) 先以 HTTP 公网形态启动网关（首次签发需要它在线应答验证）：
sudo ./tools/deploy-dynamic.sh --public-host <域名> --bind 0.0.0.0 --port 80
# 2) 申请证书（写入 infra/tls/ 并安装自动续期钩子；域名 A 记录须指向本机、无 CDN）：
sudo ./tools/obtain-le-cert.sh --domain <域名> --email <你的邮箱>
# 3) 切换到 https 标准端口：
sudo ./tools/deploy-dynamic.sh --public-host <域名> --bind 0.0.0.0 --tls --tls-port 443 --port 80
```

续期全自动：certbot.timer 每天两次检查、到期前 30 天续期；验证请求经网关的 `/.well-known/acme-challenge/` 应答，
证书更新后 web 容器原地 reload，**无停机**。手动检查：`certbot renew --dry-run`。

路径 B —— 只有 IP、还没有域名：自签证书（浏览器会显示一次告警，需每个客户端手动接受一次；加密仍然防嗅探/防篡改）。

```bash
sudo ./tools/make-selfsigned-cert.sh --ip <服务器公网IP> --dir infra/tls
```

**第 2 步：一次性切换为公网 + TLS。**

```bash
# 有域名（路径 A 第 3 步）：
sudo ./tools/deploy-dynamic.sh --public-host <域名> --bind 0.0.0.0 --tls --tls-port 443 --port 80
# 只有 IP（路径 B）：
sudo ./tools/deploy-dynamic.sh --public-host <服务器公网IP> --bind 0.0.0.0 --tls --tls-port 8443
```

后台登录就是普通的账号密码（管理员账号密码在 `infra/.env` 里自动生成、随机强密码）；如需叠加 IP 白名单可用 `--admin-allow <CIDR 列表>`（可选，不传即对全网开放、靠账号密码把关）。

脚本会：把 `WEB_BIND`、`WEB_PORT`、`WEB_TLS`、`WEB_TLS_PORT`、`DOCIA_ADMIN_ALLOW`、`PUBLIC_SERVER_URL`
**写回 `infra/.env` 持久化**（之后的 `docker compose up -d` 与再执行脚本都保持同样的公网形态）；
校验证书存在与有效期；重建 `cms`/`web` 容器；从宿主机通过真实公网 origin 验证 API 与 301 重定向。

**第 3 步：防火墙/安全组放行 + fail2ban（可选）。**

```bash
# 有域名（443 https；80 是 301 跳转 + ACME 续期验证，两者都要放行）：
ufw allow 443/tcp && ufw allow 80/tcp
# 只有 IP 的自签模式：
ufw allow 8443/tcp        # https（公网后台与站点）
ufw allow 8080/tcp        # http，仅做 301 跳转
# 3300（CMS）与 55432（PostgreSQL）保持不放行——它们只绑定回环。
```

fail2ban（公网形态建议开启；详见 §3.7）：自动封禁反复登录失败的 IP。

```bash
sudo ./tools/install-fail2ban.sh     # 安装 + 配置 + 启动（Debian/Ubuntu）
fail2ban-client status docia-login  # 查看封禁状态与被封 IP
```

**关闭公网、回到本机访问：**

```bash
sudo ./tools/deploy-dynamic.sh --public-host 127.0.0.1 --bind 127.0.0.1 --no-tls
```

不带 `--tls` 的公网 HTTP 形态仍然可用（`WEB_TLS=0`）：Payload 会话 cookie 不带 `Secure` 标志（由 `PUBLIC_SERVER_URL` 协议决定），登录可用，但**所有流量明文**，脚本会显式告警；仅建议在受控网络临时使用。

### 3.7 网关内置防御（公网形态）

`web` 容器（nginx）在每次启动时由 `infra/nginx-generate.sh` 按环境变量生成配置，公网形态默认包含：

| 防御 | 参数（默认） | 说明 |
| --- | --- | --- |
| 登录限流 | `DOCIA_LIMIT_LOGIN_RPM=5` | `/api/users/login` 每 IP 5 次/分钟（burst 3）；配合 Payload 自身的 5 次失败锁定 10 分钟 |
| 管理/API 限流 | `DOCIA_LIMIT_ADMIN_RPS=10`（burst 30） | `/admin`、`/_next`、`/api`（公开 API 除外） |
| 公开流量限流 | `DOCIA_LIMIT_PUBLIC_RPS=30`（burst 90） | 静态站与 `/api/v1/public` |
| 并发连接上限 | `DOCIA_LIMIT_CONN=20` | 每 IP 20 条并发连接 |
| 管理面 CIDR 白名单 | `DOCIA_ADMIN_ALLOW`（空=开放） | 只放行列表内地址访问后台，其余 403；公开 API/静态不受影响（用户已选择不启用，保留给特殊场景） |
| fail2ban 自动封禁 | `tools/install-fail2ban.sh` | 5 次登录失败/10 分钟 → 封禁 1 小时（DOCKER-USER 链，覆盖发布端口）；基于网关访问日志 `infra/logs/docia-access.log` |
| 正式证书 + 自动续期 | `tools/obtain-le-cert.sh` | Let's Encrypt（有域名）；ACME 验证走网关 `/.well-known/acme-challenge/`，续期零停机 |
| TLS | `WEB_TLS=1` | https + http→https 301；cookie 自动 `Secure`（随 `PUBLIC_SERVER_URL` 协议） |
| 响应头/方法 | — | `X-Frame-Options`、`nosniff`、`Referrer-Policy`、`Permissions-Policy`；隐藏版本号；非常规方法 405 |
| 超时 | — | header/body 10s、send 15s（slowloris 防护） |

调整示例（办公室多人共享出口 IP 时放宽管理面限流）：在 `infra/.env` 设置 `DOCIA_LIMIT_ADMIN_RPS=30`、
`DOCIA_LIMIT_ADMIN_BURST=90` 后重跑 `deploy-dynamic.sh` 或 `docker compose up -d --force-recreate web`。

## 4. 配置与密钥

### 4.1 `infra/.env`

首次部署自动生成，权限 600；本地联调可从 `infra/.env.example` 复制。字段：

| 键 | 示例/来源 | 说明 |
| --- | --- | --- |
| `COMPOSE_PROJECT_NAME` | `docia-dynamic`（自动生成）/ `docia-poc`（示例） | Compose project；脚本拒绝 `production`/`docia-production` |
| `POSTGRES_DB` | `docia_poc` | 数据库名；导入/种子脚本要求该名称 |
| `POSTGRES_USER` | `docia` | 数据库角色 |
| `POSTGRES_PASSWORD` | 随机 48 位 hex | 首次初始化卷时设置角色密码 |
| `POSTGRES_PORT` | `55432` | 仅绑定 `127.0.0.1` |
| `CMS_PORT` | `3300` | CMS 仅绑定 `127.0.0.1`；备份脚本也用它访问 revision |
| `WEB_BIND` / `WEB_PORT` | Compose 缺省 `127.0.0.1`；从零脚本生成 `0.0.0.0` / `8080` | 前端绑定与公开端口；`0.0.0.0` 表示监听所有网卡，必须配合防火墙/TLS 评审；`deploy-dynamic.sh --bind/--port` 会持久化写回 |
| `WEB_TLS` / `WEB_TLS_PORT` | `0` / `8443` | 网关 TLS 开关与公开 https 端口（`--tls/--tls-port` 持久化写回）；启用后 http 仅 301 跳转，cookie 自动 `Secure` |
| `DOCIA_TLS_DIR` | `./tls`（即 `infra/tls/`） | 证书目录（`fullchain.pem`/`privkey.pem`，gitignore） |
| `DOCIA_ADMIN_ALLOW` | 空（开放） | 管理 CIDR 白名单；只影响 `/admin`、`/_next`、`/api`（公开 API 除外） |
| `DOCIA_LIMIT_*` | `5`/`10`/`30` 等 | 网关分级限流（登录 RPM/管理 RPS+burst/公开 RPS+burst/并发连接数），见 §3.7 |
| `PUBLIC_SERVER_URL` | `http://<host>:8080`；`--tls` 时 `https://<host>:<port>` | 浏览器/CSRF 使用的 origin，必须与实际访问一致；决定 cookie `Secure` 标志 |
| `PAYLOAD_SECRET` | 随机 64 位 hex | Payload 会话/签名密钥 |
| `DOCIA_SEED_ADMIN_EMAIL` / `_PASSWORD` | 默认邮箱 / 随机 32 位 hex | 首次导入使用的管理员；密码至少 16 位 |
| `DOCIA_SEED_CONFIRM` | `docia-phase0-isolated` | seed 脚本安全确认 |
| `DOCIA_IMPORT_CONFIRM` | `docia-phase1-isolated` | 导入脚本安全确认 |
| `DOCIA_BOOTSTRAP_EDITOR_*` | 默认邮箱 / 随机密码 | 启动时补齐编辑者账号 |
| `DOCIA_BOOTSTRAP_PUBLISHER_*` | 默认邮箱 / 随机密码 | 启动时补齐发布者账号 |
| `DOCIA_BOOTSTRAP_ADMIN_*` | 默认邮箱 / 随机密码 | 启动时补齐管理员测试账号 |

脚本还支持 `DOCIA_SOURCE_HEAD`（写入迁移报告）、`DOCIA_REPORT_DIR`（报告目录）和 `DOCIA_ENV_FILE`（备份/恢复脚本的 env 路径）。

### 4.2 密钥管理规则

- `.env` 权限保持 600；不要 `cat` 到终端日志、工单或聊天记录。查看账号只打印键名：

  ```bash
  sudo grep '^DOCIA_.*EMAIL=' infra/.env
  sudo grep '^DOCIA_SEED_ADMIN_PASSWORD=' infra/.env   # 仅管理员本机查看
  ```

- `.env` 不提交、不进 `dist/`、不进备份包；如需恢复主机，应通过独立密码管理器/密钥管理系统取得。
- 备份文件本身包含数据库全量与媒体，属于敏感数据，必须加密并异机保存。
- 怀疑泄漏时的轮换见 §5.8。

### 4.3 `.env.example` 的定位

`infra/.env.example` 和 `server/.env.example` 只用于本地隔离联调，值全部是公开占位符；真实部署必须由脚本生成随机值或改用生产级密钥管理。

## 5. 数据库手册（重点）

### 5.1 权威来源与 schema 归属

- 动态站的访客内容来自 PostgreSQL 的 `public_snapshot`。现有数据库的内容由 CMS 维护，仓库的 `content/` 用于本地预览和空库导入。
- schema 只由 `server/src/collections/`、`server/src/globals/` 的 Payload 配置与 `server/src/migrations/` 管理；`push: false` 禁止开发时自动推表。
- 任何手工 `ALTER TABLE`、手改 `public_snapshot`、手删迁移记录都可能破坏审核事务与公开快照。诊断性只读 SQL 可以，写操作必须走 CMS 或正式的 migration/恢复流程。

### 5.2 连接与只读检查

```bash
cd /opt/docia-site
set -a; . infra/.env; set +a
dc exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

常用只读查询：

```sql
-- 表清单
\dt

-- 内容计数（与公开计数口径一致）
select 'people_total' as metric, count(*) from people
union all select 'published_current', count(*) from people where _status='published' and membership_status='current'
union all select 'published_alumni', count(*) from people where _status='published' and membership_status='alumni'
union all select 'publications', count(*) from publications where _status='published'
union all select 'research', count(*) from research_areas where _status='published'
union all select 'news', count(*) from news where _status='published'
union all select 'honors', count(*) from honors where _status='published';

-- 公开快照/revision（单行）
select revision, schema_version, updated_at from public_snapshot;

-- 已应用 migration
select id, name from payload_migrations order by id;

-- 账号（不查密码哈希）
select id, email, role, active from users order by id;

-- 最近发布/撤回审计
select id, action, entity_type, entity_id, from_revision, to_revision, time
from content_events order by id desc limit 20;

-- 数据库/表大小
select pg_size_pretty(pg_database_size(current_database())) as database_size;
select relname, pg_size_pretty(pg_total_relation_size(relid)) as total
from pg_catalog.pg_statio_user_tables
order by pg_total_relation_size(relid) desc limit 10;
```

### 5.3 schema 与表地图

| 类别 | 主要表 | 说明 |
| --- | --- | --- |
| 内容集合 | `people`、`publications`、`research_areas`、`news`、`honors`、`gallery_albums`、`media` | 业务数据；关系表如 `publications_authors`、`*_rels`、`people_interests` |
| Global | `site_settings`、`home_settings`、`recruitment` | 单例配置/草稿 |
| 发布与审计 | `public_snapshot`、`content_events` | `public_snapshot` 只有一行；`content_events` 追加式，不可改删 |
| 草稿版本 | `_people_v`、`_publications_v`、`_news_v`、`_media_v`、`_site_settings_v` 等 | Payload 版本表，由 CMS 维护，不要手改 |
| Payload 内部 | `payload_migrations`、`payload_kv`、`payload_locked_documents`、`payload_preferences`、`users_sessions` | 迁移、锁、会话等；不要手工改 |

`public_snapshot` 包含 `schema_version`、`revision`、`site`（JSONB 兼容 DTO）、`media`（JSONB 白名单）、`bibtex`（JSONB）。

### 5.4 migration

原则：**先备份，再 migration；先在 staging 演练；失败就停手，不要删卷。**

查看状态/应用：

```bash
cd /opt/docia-site
dc run --rm --no-deps cms npm run migrate:status
dc run --rm --no-deps cms npm run migrate
```

宿主机 Node.js 26.15.0 环境（仅开发或隔离库）：

```bash
cd /opt/docia-site
set -a; . infra/.env; set +a
DATABASE_URL="postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:$POSTGRES_PORT/$POSTGRES_DB" \
PAYLOAD_SECRET="$PAYLOAD_SECRET" \
  npm --prefix server run migrate
```

修改 schema 的流程：

1. 在 `server/src/` 修改 Payload 配置；
2. 对**一次性开发库**运行 `npm --prefix server run migrate:create`；
3. 人工审查生成的 `server/src/migrations/<时间戳>_*.ts` 与 `.json`，提交到 Git；
4. 先在 staging 备份 → 应用 → 跑测试/验收；
5. 做一次备份/恢复演练；
6. 再进入发布流程。

`20261212_020000_refresh_public_snapshot.ts` 是已有数据库的数据迁移。它从当前已发布记录重建公开快照，
将论文成员和研究方向映射成访客端使用的公开 ID。新 revision 会触发现有客户端刷新，编辑记录、
草稿、权限和历史发布事件由原表保存。空库在首次导入时生成快照。

注意：

- migration 是 schema 的唯一变更渠道；不要用 `payload push` 或手工 DDL。
- 已应用的 migration 不会自动回滚；生产升级回滚通常依赖“升级前备份 + 恢复”，而不是 `down`。
- 对已有表但没有 `payload_migrations` 记录的数据库直接跑 migration 会失败（表已存在）。不要在生产库上试；用干净卷或恢复流程。
- 数据库非空/已有业务数据时，先确认 migration 的兼容性，并保留可恢复备份。

### 5.5 首次导入（空库）

正常由 `deploy-dynamic.sh` 自动检测空库并执行；安全边界：

- 只接受 `localhost` / `127.0.0.1` / `postgres` / `db` 主机，且 pathname 必须是 `/docia_poc`；
- 必须显式设置 `DOCIA_IMPORT_CONFIRM=docia-phase1-isolated`；
- 必须提供 `DOCIA_SEED_ADMIN_EMAIL` 和至少 16 位的 `DOCIA_SEED_ADMIN_PASSWORD`；
- 拒绝覆盖已有核心记录；不会伪造缺失日期/中文名/毕业年份/相册照片。

基线导入结果（2026-12-04）：

| 类型 | 数量 |
| --- | --- |
| 人员 | 12（6 在职 / 6 校友） |
| 论文 | 34 |
| 研究方向 | 3 |
| 新闻 | 8 |
| 荣誉 | 2 |
| 相册照片 | 0 |
| 媒体文件 | 0（源内容没有照片；上传路径由集成测试另行验证） |
| 招生草稿 | 1 |

首次导入后公开 `revision=65`。报告默认在 `.deploy/migration-reports/`；手工执行写入 `server/seed/migration-report.json` 与 `docs/poc/migration-report.md`。

如果已经有内容，`deploy-dynamic.sh` 会跳过导入（`--skip-import` 可强制空库也不导）。**不要重复导入已有数据的库**；需要重建时用备份恢复或全新卷。

### 5.6 备份（数据库 + 媒体）

使用 `infra/scripts/backup-poc.sh`。需要 Docker 可用、目标 Compose 容器正在运行，以及指向该项目的 `infra/.env`。

```bash
cd /opt/docia-site
sudo infra/scripts/backup-poc.sh
# 或指定备份根目录：
sudo infra/scripts/backup-poc.sh /srv/backups/docia
```

输出目录 `<UTC时间>-<project>/`，内容：

- `database.dump`：`pg_dump -Fc` 全库；
- `media.tar`：`/data/media` 媒体卷快照；
- `manifest.txt`：应用 commit、工作树状态、tracked diff SHA-256、PostgreSQL 镜像 digest、CMS 镜像 ID、公开 revision、Compose project；
- `SHA256SUMS`：上述三个文件的校验和。

安全行为：目录/文件权限收紧（目录 700，敏感文件 600）；拒绝写入 `/`、`dist/`、`.git/`；不会自动删除旧备份。

检查与保存：

```bash
ls -l <backup-dir>
(cd <backup-dir> && sha256sum -c SHA256SUMS)   # macOS 用 shasum -a 256 -c
```

运维要求：

- 备份脚本顺序执行 `pg_dump` 与媒体 tar 抓取，不是数据库一致性快照；写入期间两者可能有少量时间偏移。对一致性要求高的备份应先短暂停止写入。
- 备份不能只留本机；必须复制到**加密的异机/对象存储**，并执行保留策略（脚本不自动轮转）。
- 按环境的 RPO/RTO 确定备份与恢复演练频率，两者都应有可核对的记录。加密密钥与备份副本分别管理。
- 备份包含全量内容与媒体，按敏感数据管理；不要把备份放进 Webroot、Git 或公开 bucket。

Cron 示例（根据是否使用 docker 组/root 调整）：

```cron
15 3 * * * cd /opt/docia-site && ./infra/scripts/backup-poc.sh >> /var/log/docia-backup.log 2>&1
```

### 5.7 恢复演练

**只能在独立 Compose project 和全新卷中进行，不得覆盖当前库。**

准备独立 env：

```bash
cd /opt/docia-site
cp infra/.env.example infra/.env.restore
# 修改：
#   COMPOSE_PROJECT_NAME=docia-restore
#   POSTGRES_PORT=55433        CMS_PORT=3301        WEB_PORT=8081
#   WEB_BIND=127.0.0.1         PUBLIC_SERVER_URL=http://127.0.0.1:8081
```

启动全新 PostgreSQL（会创建全新空卷），执行恢复：

```bash
cd /opt/docia-site
sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" \
  docker compose --env-file "$PWD/infra/.env.restore" \
  -f "$PWD/infra/compose.poc.yaml" up -d postgres

sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" RESTORE_CONFIRM=docia-restore \
  infra/scripts/restore-poc.sh "$PWD/infra/backups/<backup-directory>"
```

恢复脚本的行为：

1. 校验 `SHA256SUMS`；
2. 构建/复用 `cms` 镜像（首次可能耗时）；
3. 检查目标 `public` schema 表数必须为 0；
4. 检查目标媒体卷必须为空；
5. 用 `pg_restore --no-owner --no-privileges` 导入；
6. 解包 `media.tar`；
7. 输出恢复完成提示。

第 3、4 步都在写库/写媒体之前完成，因此目标非空时不会留下半恢复的数据库。

启动恢复环境的 CMS 并验证：

```bash
cd /opt/docia-site
sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" \
  docker compose --env-file "$PWD/infra/.env.restore" \
  -f "$PWD/infra/compose.poc.yaml" up -d cms web
```

验证项：

- `curl -fsS http://127.0.0.1:3301/api/v1/public/revision` 与 manifest 记录一致；
- `/api/v1/public/site` 中的在职/校友/论文/方向/新闻/荣誉计数与备份时一致；
- 媒体文件与备份目录的 `media.tar` 一致（`tar -tf <backup>/media.tar | wc -l`；manifest 不记录媒体计数，注意 tar 的 `./` 条目）；
- 账号可登录、审核/发布工作流可用、BibTeX 可导出；
- 恢复后不要对恢复库写业务数据；演练结束用同一 env 文件执行 `docker compose ... down`（保留或删除演练卷，按清理策略）。

2026-12-04 演练结果：独立 project `docia-restore`、全新卷、独立端口，SHA-256 校验通过；
恢复后公开 `revision=96`，6 在职/6 校友/34 论文/3 方向/8 新闻/2 荣誉完全一致，
媒体卷包含测试 PNG，CMS 健康检查通过。该数字只代表本机演练，不是生产 RTO/SLA。

### 5.8 卷、容量与密钥轮换

卷：

```bash
docker volume ls | grep -E 'docia-'
docker volume inspect "${DOCIA_PG_VOLUME:-${COMPOSE_PROJECT_NAME}_postgres-data}"
dc exec -T postgres du -sh /var/lib/postgresql/18/docker
dc exec -T cms du -sh /data/media
df -h /var/lib/docker        # 路径按 Docker 安装方式调整
docker system df
```

红线：

- `docker compose down` **保留**卷，`docker compose down -v` **删除**数据库和媒体卷。对任何有数据的项目，先备份再谈删除。
- 一次性验收/恢复演练的卷可以删除，但删除前确认 project 名不是当前数据项目。
- 迁移到新主机/新磁盘用“备份 + 恢复”，不要直接拷贝运行中的数据库文件。

轮换：

| 目标 | 做法 | 注意 |
| --- | --- | --- |
| 后台账号密码 | 管理员在 CMS 账号界面修改，或按组织流程重建账号 | 已有账号不会被启动脚本覆盖密码 |
| `PAYLOAD_SECRET` | 更新 `.env` 后重启/重建 `cms` | 会让现有登录会话失效，需通知使用者重新登录 |
| `POSTGRES_PASSWORD` | 先在库内改密码，再更新 `.env`，重建 `cms`（命令见下表下方） | **只改 `.env` 不会改已初始化卷里的角色密码**；顺序错了会导致 CMS 认证失败 |
| 备份加密密钥 | 按组织密钥管理流程轮换 | 旧备份仍需可解密；不要把密钥和备份放一起 |

数据库密码轮换顺序（先改库，再改 `.env`）：

```bash
cd /opt/docia-site
set -a; . infra/.env; set +a
dc exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "ALTER ROLE \"$POSTGRES_USER\" WITH PASSWORD '<新密码>';"
# 然后更新 infra/.env 中的 POSTGRES_PASSWORD，并重建 cms
dc up -d --force-recreate cms
```

### 5.9 数据库故障排查

| 现象 | 原因/处理 |
| --- | --- |
| `password authentication failed` | `.env` 密码与卷内角色密码不一致（常见于只改 `.env`、换了 env 但沿用旧卷）；改回或 `ALTER ROLE` |
| `postgres` 一直 unhealthy | 看 `dc logs postgres`；确认卷权限/磁盘空间；不要直接删卷 |
| migration 失败 | 看 CMS/migration 日志；保留当前卷，先恢复备份或修复 migration，再重试 |
| 表已存在（fresh 库跑 migrate） | 该库不是空库或迁移记录缺失；换全新卷/按恢复流程处理 |
| 恢复拒绝 non-empty schema/volume | 目标必须全新；换 project/卷，不要清空现有数据 |
| 恢复后 revision/计数不一致 | 校验 `SHA256SUMS`、manifest 与备份来源；重新用干净卷恢复 |
| 后台提示版本冲突/旧版本 | 刷新版本、重新编辑提交；不要直接改 `public_snapshot` 或版本表 |
| 媒体 403/404 | 未发布、已撤回或不在当前公开快照中；先发布媒体与引用记录 |
| 磁盘满 | 清理无用镜像/构建缓存（`docker system prune` 谨慎）、扩容卷；备份移到异机 |
| 查询变慢 | 检查表大小、索引、`pg_stat_activity`；生产规模需单独做查询计划与压测，不能靠本机 PoC 结论 |

## 6. 日常运维

### 6.1 状态、日志与重启

```bash
cd /opt/docia-site
set -a; . infra/.env; set +a
dc ps
dc logs --tail=200 cms
dc logs -f --tail=100 web
dc restart cms
dc up -d --force-recreate cms    # 改了 env/配置后
```

健康检查：

```bash
curl -fsS http://127.0.0.1:8080/healthz
curl -fsS http://127.0.0.1:8080/api/v1/public/revision
dc exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

### 6.2 启停与升级

```bash
# 停止并保留卷（推荐日常停服）
sudo ./tools/deploy-dynamic.sh --down

# 重新拉起
sudo ./tools/deploy-dynamic.sh

# 升级代码（先备份！）
cd /opt/docia-site
sudo infra/scripts/backup-poc.sh
git pull --ff-only origin main
sudo ./tools/deploy-dynamic.sh
```

**PostgreSQL 17 → 18.7**　原项目名、密码、媒体卷和外部反代地址应保持不变。
使用原部署的 env 文件。非默认路径需带上 `--env-file`。先确认磁盘能同时容纳旧卷、新卷、数据库导出和新镜像。

1. 脚本检查实际数据卷的 `PG_VERSION` 并预构建新镜像。旧容器已停止或移除时也可识别原卷。
   首次跨版本升级不能使用 `--no-build`。仅支持本项目标准单库、单数据库角色、命名卷布局。
2. 在独立卷初始化 18.7，暂停 Web、CMS 和原数据库。临时数据库没有外部端口。
   `pg_dump` 输出在 `infra/backups/pg17-<项目>.<随机串>/database.dump`。
3. 在新卷中用单事务恢复。逐表核对行数、内容摘要及序列状态，再执行 Payload 迁移。
   切换前失败时保留原卷，尝试重启原来运行的容器。核对结果见同目录的 `source.txt` 和 `target.txt`。
4. 通过后原子更新 env 文件的 `DOCIA_PG_VOLUME`。18 的卷挂载到 `/var/lib/postgresql`。
   保留原 17 卷和新旧卷名记录 `volumes.txt`。不重新导入账号和内容，不更换媒体卷。
5. 切换后若启动或验收失败，保留新卷和更新后的 env，检查日志并重跑脚本。
   此时新库可能已经有写入，禁止直接改回旧卷。同步保存新版 env 和媒体备份。

若提示部署锁冲突，先确认没有部署进程、临时数据库容器或卷写入，再处理
`infra/backups/.<项目>.deploy-lock`。保留同目录的 `.<项目>.active-volume` 以识别过期的 env。
在开发机可运行 `./infra/scripts/test-postgres-upgrade.sh` 演练失败回退、跨版本升级和重复部署。

回滚：

1. **先恢复数据库**：若升级包含不可逆 migration，用升级前备份恢复到独立/目标卷；
2. 代码回滚：`git checkout <上一个可用commit>` 后重新执行 `deploy-dynamic.sh`（默认会构建对应镜像）；
3. 验证 revision/计数/后台；
4. 记录回滚 commit、备份目录和验证结果。

当前镜像使用 Compose 默认 tag，重新构建会覆盖同名 tag；生产化前应改为按 commit 打 tag 并保留旧镜像，便于快速回滚。

### 6.3 后台与发布

- 后台：`http://<host>:8080/admin`；账号来自 `.env` 里的 seed/bootstrap 配置，首次启动后立即妥善保存。
- 发布流程：编辑者保存草稿 → 提交审核 → 发布者按版本 ID + 内容哈希审核发布/撤回；内容更新、快照、revision、审计在同一事务。
- 普通编辑不要直接发布，也不要绕过自定义审核面板；操作细节和错误处理见 [CMS-EDITOR-GUIDE.md](CMS-EDITOR-GUIDE.md)。
- 发布后前端最多 60 秒内自动刷新（窗口 focus 会立即检查），不需要重建前端。

### 6.4 媒体

- 媒体存储在 `<project>_media-data` 卷；公开 URL 仅在当前快照引用时可用。
- 允许 JPEG/PNG/WebP 和经审核 PDF；不要上传 SVG、可执行文件、超大原图或含不必要隐私 EXIF 的照片。
- 上传/发布顺序：媒体库上传 → 保存草稿 → 提交审核 → 发布 → 在内容记录中引用 → 发布内容记录。
- 备份必须同时包含数据库与媒体卷；脚本在**同一次任务**中顺序抓取 `pg_dump` 与媒体 tar，不是原子快照。写入频繁时应在备份前短暂停写，或明确接受两者的少量偏移（见 §5.6）。

### 6.5 监控与例行检查

| 频率 | 检查 |
| --- | --- |
| 每日 | `dc ps` 三个服务 healthy；`/healthz` 与 `/api/v1/public/revision` 可访问；备份任务成功 |
| 每周 | 备份可校验（`SHA256SUMS`）；磁盘/卷增长；CMS 日志无持续错误；后台可登录 |
| 每月 | 恢复演练（独立卷）；依赖审计 `npm audit`（根项目 + CMS）；镜像更新评估；备份保留策略 |
| 每季度 | 完整验收（§7）；账号/密钥轮换；生产闸门复核 |

生产（未授权）还需要：外部 uptime/黑盒监控、指标与告警、日志集中、数据库连接数与慢查询、备份失败告警、证书到期提醒。

## 7. 验收与测试

### 7.1 同源验收（每次部署/升级后）

```bash
base=http://127.0.0.1:8080
curl -fsS -o /dev/null -w 'home %{http_code}\n' "$base/"
curl -fsS "$base/api/v1/public/revision"; echo
curl -fsS "$base/api/v1/public/site" | wc -c
curl -fsS -o /dev/null -w 'admin %{http_code}\n' "$base/admin"
curl -fsS -o /dev/null -w 'healthz %{http_code}\n' "$base/healthz"
```

期望：

- `/` 200，返回构建后的前端页面；
- `revision` 200，`{"schemaVersion":1,"revision":"<数字>"}`；
- `site` 200，JSON 包含 `schemaVersion`、`revision`、`data`；
- `/admin` 200 并渲染登录页；
- `/healthz` 200。

浏览器复核：前端运行时配置 `window.__DOCIA_CONTENT_API__` 应等于 `/api/v1/public`；首页/论文/成员/新闻应从同源 API 读取；`/admin` 的 `/_next` 资源通过同源加载；控制台无错误。

### 7.2 自动化测试

```bash
cd /opt/docia-site

# 静态前端/内容（70 项）
npm ci
npm test

# CMS 单元测试 + 类型检查（19 项）
npm --prefix server ci
npm --prefix server test
npm --prefix server run typecheck
npm --prefix server run build

# 真实 PostgreSQL/HTTP 集成测试（10 组；需要 CMS 正在运行）
# 先加载 infra/.env，使测试使用实际的 seed/bootstrap 账号密码
set -a; . infra/.env; set +a
CMS_URL=http://127.0.0.1:3300 npm --prefix server run test:integration
```

集成测试覆盖匿名访问拒绝、草稿隔离、直接发布/提权/恢复、版本发布、事务回滚、未来新闻、ETag、BibTeX、审计、真实 PNG 上传/公开媒体/撤回。
CI 在 `.github/workflows/validate-content.yml` 中还会用独立 PostgreSQL 服务跑一套 migration + 导入 + 集成测试。

### 7.3 已完成的验收证据

- Phase 1–3 本地/staging 验收：70 前端测试、19 CMS 单元、10 集成、中文后台、审核工作流、动态前端、媒体、备份恢复（revision 96）——见 [poc/phase-1-3-report.md](poc/phase-1-3-report.md)、[poc/g0.md](poc/g0.md)、[poc/baseline.md](poc/baseline.md)。
- 2026-12-05 从零一键部署验收：无 `.env` 干净目录自动生成随机密钥、执行两版 migration、空库导入（revision 65，12/6/6/34/3/8/2）、
  同源 API/后台验收通过；复用既有镜像，零重建。
  该次验收的本地证据目录为 `.deploy/clean-acceptance-20261205T000504/`（gitignore，未提交）。
- 以上记录来自本机和演练环境。正式环境的发布版本与实际验收结果以运维记录为准。

## 8. 安全与正式环境验收

### 8.1 当前安全边界

- PostgreSQL 与 CMS 只绑定 `127.0.0.1`；公开流量只能经过 `web` 的同源代理。公网开放后这条边界不变（§3.6）。
- 从零脚本默认把 `web` 绑定到 `0.0.0.0:8080`；这会把 HTTP 端口暴露到所有网卡，必须由防火墙/安全组限制，并在生产评审中改为受控绑定或 TLS 反向代理。
- 公网形态的网关防御（2026-12 起，详见 §3.7）：登录/管理/公开三级限流与连接数上限；
  fail2ban 自动封禁反复登录失败的 IP（`tools/install-fail2ban.sh`）；
  `--tls` 提供 https + 301 重定向，会话 cookie 随 `PUBLIC_SERVER_URL` 协议自动 `Secure`；
  Payload 侧账号 5 次失败锁定 10 分钟。
  有域名时用 `tools/obtain-le-cert.sh` 换 Let's Encrypt 正式证书（自动续期）。
- 后台与公开站点同源，依赖 `PUBLIC_SERVER_URL`、cookie/CSRF 和 Nginx 头设置；生产必须单独评审。
- 仍然没有 MFA/SSO、WAF、入侵检测与集中日志告警；单个数据库角色、无行级隔离；`content_events` 追加式但数据库管理员仍可直接改数据。公网暴露的自签 TLS 只防嗅探/篡改，不防浏览器告警误放行（钓鱼类风险），有域名后应尽快换正式证书。
- 媒体卷不是对象存储；没有 CDN、防盗链、病毒扫描或图片处理流水线。
- 公网部署必须保持：`infra/.env` 600 权限不入 Git；证书目录不入 Git；管理账号密码使用脚本生成的随机值并定期轮换（§5.8）；升级前先备份。

### 8.2 正式环境更新

现有动态站按第 6.2 节发布，升级前备份数据库和媒体。
发布后按第 7 节核对访客页面、公开 API revision、后台登录和发布流程，记录实际版本与回滚入口。
首次上线阶段的评审问题与当时状态保留在 [G0 历史记录](poc/g0.md)。

## 9. 故障排查（运行层）

| 现象 | 排查与处理 |
| --- | --- |
| `docker: command not found` 或 daemon 不可用 | 服务器重跑 `deploy-dynamic.sh` 自动安装/启动；本机确认 Docker Engine 已启动 |
| 502/503/空 API | `dc ps` 看 postgres/cms health；`dc logs cms`；确认 `DATABASE_URL`、`PAYLOAD_SECRET`、端口 |
| 页面 200 但 API 报错 | 看 Nginx 到 CMS 的代理、`PUBLIC_SERVER_URL`、CMS health；确认 `web` 镜像里的 `runtime-config.js` 指向 `/api/v1/public` |
| 后台登录后跳回登录/CSRF 失败 | `PUBLIC_SERVER_URL` 与浏览器地址不一致（协议/主机/端口）；改 env 后 `up -d --force-recreate cms`。启用 `--tls` 后必须用 https 地址访问 |
| 登录接口大量 429 | 触发网关登录限流（默认 5 次/分钟/IP）；确认不是暴力破解，必要时调 `DOCIA_LIMIT_LOGIN_RPM`。账号也会在 5 次失败后锁定 10 分钟 |
| 后台 403 且无法登录 | 配置了 `DOCIA_ADMIN_ALLOW` 白名单，当前客户端 IP 不在列表内；改白名单或清空后 `up -d --force-recreate web` |
| `--tls` 后 503/起不来 | 证书文件缺失或为空（`infra/tls/fullchain.pem`/`privkey.pem`）；重新生成证书后 `up -d --force-recreate web`；`docker compose logs web` 看生成器报错 |
| https 打不开（8443/443 无响应） | 容器内 443 未发布或 `WEB_TLS` 未持久化：确认 `infra/.env` 有 `WEB_TLS=1`、`WEB_TLS_PORT`；安全组放行对应端口；`docker compose ps` 看端口映射 |
| 正式证书签发失败（obtain-le-cert.sh） | 域名 A 记录是否指向本机、有无 CDN 代理；80 端口是否可达（`curl http://<域名>/healthz`）；网关是否已按 §3.6 路径 A 第 1 步以 HTTP 形态运行 |
| 证书未自动续期 | `systemctl list-timers certbot`；`certbot renew --dry-run` 看错误；确认网关在跑且 80 端口开放；`/etc/letsencrypt/renewal-hooks/deploy/docia-gateway.sh` 存在 |
| fail2ban 封了正常用户 | `fail2ban-client status docia-login` 看被封 IP；`fail2ban-client set docia-login unbanip <ip>` 解封；误封多因共享出口 IP 反复输错密码 |
| fail2ban 未生效 | `fail2ban-client status docia-login` 确认 jail 活跃；`infra/logs/docia-access.log` 有新行（容器在写）；封禁规则在 DOCKER-USER 链：`iptables -L DOCKER-USER -n` |
| `Address already in use` | 改 `WEB_PORT`/`CMS_PORT`/`POSTGRES_PORT`，或停止冲突容器/服务 |
| `--no-build` 复用失败/镜像缺失 | 先用默认方式构建三张镜像（`deploy-dynamic.sh` 不带 `--no-build`） |
| migration 报错/超时 | 停止升级，保留卷，恢复备份；修复 migration 后在干净 staging 重试 |
| 备份脚本失败 | 容器是否运行、env 是否存在、磁盘空间；脚本会拒绝写入 `dist/`、`.git/`、`/` |
| 恢复被拒绝 | 目标 schema/媒体卷非空，或 `RESTORE_CONFIRM` 不匹配；换全新 project/卷 |
| `next dev` 首请求挂起 | 受限终端环境导致；优先用 Docker 生产镜像，不要因此关闭审核/降级 API |
| 磁盘/卷增长 | `docker system df`、`du` 查卷；清理无用构建缓存；备份移出本机 |
| 依赖安全告警 | 根项目与 CMS 均要求 `npm audit` 为 0；升级后重跑单元/集成/构建 |

## 10. 命令速查

```bash
cd /opt/docia-site
dc() { docker compose --env-file infra/.env -f infra/compose.poc.yaml "$@"; }
set -a; . infra/.env; set +a

# 部署/升级
sudo ./tools/deploy-dynamic.sh --public-host <host> --port 8080
sudo ./tools/deploy-dynamic.sh --no-build
sudo ./tools/deploy-dynamic.sh --down

# 状态/日志
dc ps
dc logs --tail=200 cms
dc restart cms

# 数据库
dc run --rm --no-deps cms npm run migrate:status
dc run --rm --no-deps cms npm run migrate
dc exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
dc exec -T postgres pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB" > /tmp/docia.dump

# 备份/恢复
sudo infra/scripts/backup-poc.sh
sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" RESTORE_CONFIRM=docia-restore \
  infra/scripts/restore-poc.sh "$PWD/infra/backups/<backup-dir>"

# 验收
curl -fsS http://127.0.0.1:8080/api/v1/public/revision; echo
curl -fsS http://127.0.0.1:8080/api/v1/public/site | wc -c
```

## 11. 相关文档

- 静态模式维护：[STATIC-SITE.md](STATIC-SITE.md)
- 后台编辑/审核操作：[CMS-EDITOR-GUIDE.md](CMS-EDITOR-GUIDE.md)
- CMS 数据模型、权限、公开 API、开发与测试：[../server/README.md](../server/README.md)
- 部署目录与脚本清单：[../infra/README.md](../infra/README.md)
- 验收与迁移记录：[poc/g0.md](poc/g0.md)、[poc/phase-1-3-report.md](poc/phase-1-3-report.md)、[poc/baseline.md](poc/baseline.md)、[MIGRATION-REPORT.md](MIGRATION-REPORT.md)
- 历史计划：[UPDATE-PLAN.md](UPDATE-PLAN.md)
- 旧部署文档（静态内容已归并到 STATIC-SITE.md）：[DEPLOYMENT.md](DEPLOYMENT.md)
