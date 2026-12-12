# DOCIA Lab 网站

上海科技大学 DOCIA Lab（决策、优化与控制实验室）网站：<https://docia.org>。

访客端使用 React 和 TypeScript，由 Vite 构建。动态站的管理界面、审核和公开 API 运行在 Next.js 和 Payload CMS 上，PostgreSQL 保存内容和公开快照，Nginx 提供同源访问。
开发和运维入口见 [动态站手册](docs/DYNAMIC-SITE.md)，
日常录入与审核见 [CMS 编辑指南](docs/CMS-EDITOR-GUIDE.md)。

## 动态站部署

站点统一部署为动态站。Nginx 提供访客页面、CMS 后台和公开 API，访客内容取自 PostgreSQL 的 `public_snapshot`。
日常内容经 CMS 审核发布，已打开的可见页面每 60 秒检查更新。
仓库中的 `content/` 用于本地预览和空库首次导入。部署及运维流程见 [动态站手册](docs/DYNAMIC-SITE.md)。

**已有 Docker 站点升级**　保留当前 `infra/.env` 和项目名，执行以下命令。首次从 PostgreSQL 17 升级时会短暂停服。
脚本会在新卷恢复、核对并切换到 18.7，保留旧卷。请勿直接替换镜像或执行 `down -v`。
详见[升级与故障处理](docs/DYNAMIC-SITE.md#62-启停与升级)。

```bash
git pull --ff-only
sudo ./tools/deploy-dynamic.sh
```

## 快速开始

### 访客端：本地预览与构建

本地构建和测试建议使用与 CI 一致的 Node.js 26.15.0 LTS。预览默认使用仓库中的内容，用同源代理连接本地 CMS 的方式见 [开发者指南](docs/DEVELOPER-GUIDE.md)。

使用 nvm 时，在项目根目录运行 `nvm use` 即可选择 `.nvmrc` 指定的版本。首次使用可先运行 `nvm install`。
前后端均使用 npm 12.2.3，可用 `npm install -g npm@12.2.3` 安装。

```bash
npm ci
npm run typecheck          # 访客端 TypeScript 检查
npm run validate:content   # 内容校验
npm test                   # 前端和内容测试
npm run build              # 生成 dist/
npm run dev                # 本地预览 http://127.0.0.1:8000
```

这组命令用于访客端开发。同源预览通过本地 CMS 读取动态数据，容器部署由下文的脚本处理。

### 动态站从零部署

目标：全新 Debian/Ubuntu 服务器（root/sudo、联网），宿主机无需预装 Docker/Node/PostgreSQL/Nginx。

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器IP或域名> --port 8080
```

脚本会安装缺失的 Docker/Compose、生成随机密钥、执行 migration、空库导入、启动同源站点并完成验收。
注意：从零脚本生成的 env 默认把前端绑定到 `0.0.0.0`，请配置防火墙/安全组；只允许本机访问时加 `--bind 127.0.0.1`。
详细参数、数据库维护、备份恢复和升级见 **[DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md)**。

### 动态站：把后台开放到公网（含申请正式证书与加固）

监听地址由 `WEB_BIND` 控制，`127.0.0.1` 只允许本机访问。开放隔离环境前，按 [动态站手册](docs/DYNAMIC-SITE.md) 第 3.6 节和 3.7 节配置 TLS、后台访问范围和账号保护。

#### 路径 A：有域名（如 docia.org，推荐）——Let's Encrypt 正式证书

前置条件：① 域名的 DNS **A 记录指向服务器公网 IP**（且未套 CDN 代理）；② 服务器防火墙/安全组可放行 80 与 443 端口；③ Debian/Ubuntu 服务器、root/sudo。

```bash
cd /opt/docia-site   # 仓库所在目录

# 第 1 步：先以 HTTP 公网形态上线（首次证书签发需要网关在线应答验证）
sudo ./tools/deploy-dynamic.sh --public-host docia.org --bind 0.0.0.0 --port 80

# 第 2 步：申请正式证书（免费、浏览器完全信任、无告警）
#          --email 用于到期通知；脚本会写入 infra/tls/ 并自动安装续期钩子
sudo ./tools/obtain-le-cert.sh --domain docia.org --email you@example.org

# 第 3 步：切换到 https 标准端口（此后 https://docia.org/ 即站点地址）
sudo ./tools/deploy-dynamic.sh --public-host docia.org --bind 0.0.0.0 --tls --tls-port 443 --port 80

# 第 4 步：开启爆破封禁（5 次登录失败/10 分钟 → 封禁该 IP 1 小时）
sudo ./tools/install-fail2ban.sh

# 第 5 步：防火墙放行（80 用于 http→https 跳转与证书续期，必须一起放行）
ufw allow 443/tcp && ufw allow 80/tcp
```

完成后从任何地方访问 `https://docia.org/admin`，地址栏显示锁标、无浏览器告警。
上述配置（绑定/TLS/端口/访问地址）会被脚本**持久化写回 `infra/.env`**，之后的 `docker compose up -d` 与重启都保持同样的公网形态。

**登录凭据**：管理员账号密码在服务器 `infra/.env` 里（首次部署自动生成、随机强密码）：

```bash
sudo grep -E '^DOCIA_SEED_ADMIN_(EMAIL|PASSWORD)=' infra/.env
```

**证书续期**：全自动（certbot 每天两次检查、到期前 30 天续期；验证经网关应答、web 容器原地 reload，**零停机**）。无需人工操作，手动体检命令：

```bash
certbot renew --dry-run && systemctl list-timers certbot
```

**fail2ban 运维**：

```bash
fail2ban-client status docia-login              # 查看封禁统计与被封 IP
fail2ban-client set docia-login unbanip <ip>    # 误封时解封
```

#### 路径 B：只有 IP、还没有域名——自签证书

浏览器会显示一次告警（每个客户端需手动接受一次；加密仍然防嗅探/防篡改）：

```bash
sudo ./tools/make-selfsigned-cert.sh --ip <服务器公网IP> --dir infra/tls
sudo ./tools/deploy-dynamic.sh --public-host <服务器公网IP> --bind 0.0.0.0 --tls --tls-port 8443
sudo ./tools/install-fail2ban.sh
ufw allow 8443/tcp && ufw allow 8080/tcp
```

#### 临时回退（关闭公网，回到仅本机访问）

```bash
sudo ./tools/deploy-dynamic.sh --public-host 127.0.0.1 --bind 127.0.0.1 --no-tls
```

#### 防线清单（公网形态默认全部生效）

登录限流（5 次/分钟/IP + 账号 5 次失败锁定 10 分钟）· 管理/公开流量分级限流 · 每 IP 并发连接上限 · fail2ban 反复失败即封禁
· TLS 加密 + http→https 强制跳转 · 会话 cookie `Secure`/`HttpOnly`/`SameSite` · 安全响应头与点击劫持防护
· 方法过滤与超时防护 · 证书自动续期零停机 · CMS 与数据库仍只绑定回环（3300/55432 不对公网开放）。

### 动态站：本机 Docker 联调

```bash
cp infra/.env.example infra/.env
./tools/deploy-dynamic.sh \
  --env-file infra/.env \
  --public-host 127.0.0.1 \
  --bind 127.0.0.1 \
  --port 8080
```

入口：<http://127.0.0.1:8080/>、`/admin`、`/api/v1/public/site`；CMS 直连仅用于本机调试：<http://127.0.0.1:3300/health>。

## 常见任务 → 看哪里

| 我想…… | 手册/位置 |
| --- | --- |
| 改成员、论文、新闻、图片 | [CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md) |
| 改样式、页面逻辑、搜索、构建 | [DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md) + `src/` |
| 部署、升级、下线动态站 | [DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md) |
| 数据库 migration / 备份 / 恢复 | [DYNAMIC-SITE.md §5](docs/DYNAMIC-SITE.md) |
| 改 CMS 数据模型、权限、公开 API | [server/README.md](server/README.md) |
| 看部署目录、Compose、镜像、脚本 | [infra/README.md](infra/README.md) |
| 查验收证据、迁移记录、历史计划 | [docs/poc/](docs/poc/)、[MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md)、[UPDATE-PLAN.md](docs/UPDATE-PLAN.md) |

## 仓库结构

```text
content/            静态预览与动态站首次导入使用的内容
config/             外观、导航、首屏、SEO 等固定界面配置
assets/             内容图片
src/                访客端 TypeScript / TSX，包含页面、数据层和功能模块
  pages/            首页、研究、论文、成员与其他页面组件
  components/       页面共用的图标、卡片、链接和布局元素
  data/             类型、公开内容快照和版本同步
  features/         搜索、论文筛选与统计、研究实验
scripts/            校验、加载、构建、开发服务器、旧前端兼容层
schemas/            内容字段校验规则
templates/          可复制的内容模板
test/               前端/内容/BibTeX/Markdown/兼容数据测试
dist/               生成的本地构建产物（Git 忽略）

server/             动态站 CMS（Payload + PostgreSQL）源码、模型、测试
shared/             公开 API 契约与共享纯逻辑
infra/              动态站 Compose、Dockerfile、Nginx 同源配置、备份恢复脚本
tools/              动态站部署脚本与归档的旧部署工具
docs/               维护手册、内容指南、开发者指南、验收与迁移记录
.github/workflows/  内容校验和测试，保留旧静态发布工作流
```

## 文档地图

### 部署与运维

| 文档 | 适合谁 | 内容 |
| --- | --- | --- |
| [docs/DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md) | 动态站运维/开发者 | 架构、从零部署、配置密钥、数据库迁移、导入、备份恢复与排障 |

### 内容与开发

| 文档 | 适合谁 | 内容 |
| --- | --- | --- |
| [docs/CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md) | 后台编辑者/发布者 | 角色、草稿、审核发布、媒体、常见错误 |
| [docs/DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md) | 开发者 | 架构、数据流、校验、构建、兼容层、扩展指引 |
| [server/README.md](server/README.md) | CMS 开发者 | 数据模型、权限、审核事务、公开 API、测试 |
| [infra/README.md](infra/README.md) | 动态站运维 | 部署目录、Compose 服务、脚本入口速查 |
| [content/README.md](content/README.md) | 本地预览、空库导入维护者 | 内容目录速查与规则 |

### 验收、迁移与历史

| 文档 | 内容 |
| --- | --- |
| [docs/poc/g0.md](docs/poc/g0.md) | 首次上线前的历史验收记录 |
| [docs/poc/phase-1-3-report.md](docs/poc/phase-1-3-report.md) | Phase 1–3 实施/验证证据（权限、事务、媒体、备份恢复） |
| [docs/poc/baseline.md](docs/poc/baseline.md) | 动态化前的真实基线 |
| [docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md) | 静态内容模块化迁移记录 |
| [docs/UPDATE-PLAN.md](docs/UPDATE-PLAN.md) | 历史差距与后续计划 |
| [docs/STATIC-SITE.md](docs/STATIC-SITE.md) | 历史静态发布流程 |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | 本地预览和导入素材的文件编辑指南 |

## 环境与依赖

- 访客端：React `19.3.1`、TypeScript `7.0.2`、Vite `8.4.2`。
- CMS：Next.js `16.5.1`、Payload `3.96.0`、React `19.3.1`、TypeScript `7.0.2`。数据库镜像为 PostgreSQL `18.7`。
- 前端与 CMS 统一使用 Node.js `26.15.0` 和 npm `12.2.3`。
  CI 与 Docker 固定使用 [Node.js 26.15.0 LTS](https://nodejs.org/en/blog/release/v26.15.0)。
  在根目录和 `server/` 分别运行 `npm ci` 可按各自的锁文件安装依赖。
- 动态站：Docker Engine + Compose v2；服务器部署由脚本安装，宿主机不需要 Node。
- 根项目与 CMS 均要求 `npm audit` 为 0；新增依赖需重新审查。

## 安全与生产边界

- 真实 `.env`、`tools/deploy.env`、SSH 私钥、Actions Secrets、数据库/媒体备份都不得提交到仓库。
- 动态站由发布负责人按运维手册部署。现有数据使用 CMS 更新，升级前按手册备份数据库与媒体。
- 正式环境的更新验收见 [动态站手册第 8 节](docs/DYNAMIC-SITE.md#8-安全与正式环境验收)。

## 许可

网站内容与图片版权归 DOCIA Lab 所有；代码部分沿用原仓库约定。
