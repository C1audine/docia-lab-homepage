# DOCIA Lab 网站

上海科技大学 DOCIA Lab（决策、优化与控制实验室）官网：<https://docia.org>。

本仓库同时包含两条**互不混合**的交付线路：

- **静态站（当前生产）**：Nginx 提供 `dist/` 静态文件，无后端、无数据库；内容来自 `content/`。
- **动态站（staging，未切换生产）**：Payload CMS + PostgreSQL + Nginx 同源网关，内容来自数据库公开快照。

> **维护先看这两份手册**
>
> - 静态站：[docs/STATIC-SITE.md](docs/STATIC-SITE.md)
> - 动态站（含数据库维护）：[docs/DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md)

## 两条线路

| | 静态站（生产） | 动态站（staging） |
| --- | --- | --- |
| 访问入口 | <https://docia.org> | `http://<host>:8080`（`--tls` 时 `https://<host>:8443`；由部署脚本输出） |
| 内容权威 | `content/` + `config/` + `assets/`（当前） | PostgreSQL 的 `public_snapshot`（切换后） |
| 发布方式 | `npm run build` → 同步 `dist/` → Nginx | 后台审核发布，前端 60 秒内自动更新 |
| 运行时依赖 | 仅 Nginx（静态文件） | web + cms + postgres + 持久卷 |
| 当前状态 | **在线** | 本地/staging 验收通过，**生产切换未授权** |
| 维护手册 | [STATIC-SITE.md](docs/STATIC-SITE.md) | [DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md) |

**核心红线：禁止双写。** 生产切换前，`content/` 是唯一内容权威，动态站只用于隔离验收；切换后数据库快照才是唯一运行时权威，`content/` 退为只读归档。切换必须另行获得负责人授权。

## 当前状态（2026-12-05）

| 项目 | 状态 |
| --- | --- |
| 静态生产站 | 生产入口由静态站提供（Nginx 静态文件）；服务器归属与线上版本以负责人确认为准；推送 GitHub 不等于发布 |
| 静态内容 | 12 人（6 在职 / 6 校友）· 34 论文 · 3 研究方向 · 8 新闻 · 2 荣誉 · 0 相册 |
| 静态校验/测试 | 内容校验 0 错误、11 个已知内容警告；前端/内容测试 70/70 |
| 静态构建 | 29 个文件；`dist/` 随发布提交 |
| 动态站验收 | Phase 1–3 本地验收通过；2026-12-05 又完成“无 `.env` 干净目录 + 复用镜像”的一键部署复验 |
| 动态站测试 | CMS 单元 19/19；真实 PostgreSQL/HTTP 集成 10/10（CI 环境） |
| 动态站生产切换 | **未授权、未执行**；生产域名、TLS、DNS、正式备份、MFA、压测等闸门见 [G0 记录](docs/poc/g0.md) |

## 快速开始

### 静态站：本地预览与构建

需要 Node.js 20+。

```bash
npm ci
npm run validate:content   # 内容校验
npm test                   # 前端/内容测试（70 项）
npm run build              # 生成 dist/（29 个文件）
npm run dev                # 本地预览 http://127.0.0.1:8000
```

发布与回滚、三种部署方式、Nginx 变量和故障排查见 **[STATIC-SITE.md](docs/STATIC-SITE.md)**。

### 动态站：staging 从零一键部署

目标：全新 Debian/Ubuntu 服务器（root/sudo、联网），宿主机无需预装 Docker/Node/PostgreSQL/Nginx。

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器IP或域名> --port 8080
```

脚本会安装缺失的 Docker/Compose、生成随机密钥、执行 migration、空库导入、启动同源站点并完成验收。注意：从零脚本生成的 env 默认把前端绑定到 `0.0.0.0`，请配置防火墙/安全组；只允许本机访问时加 `--bind 127.0.0.1`。详细参数、数据库维护、备份恢复和升级见 **[DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md)**。

### 动态站：把后台开放到公网（含加固）

已有部署默认只在服务器本机可访问（`WEB_BIND=127.0.0.1`）。后台登录使用普通的管理员账号密码（自动生成于 `infra/.env`），公网开放时配 TLS 加密 + fail2ban 即可（详见 **[DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md)** §3.6/§3.7）：

有域名（如 docia.org，推荐——浏览器完全信任、自动续期）：

```bash
sudo ./tools/deploy-dynamic.sh --public-host <域名> --bind 0.0.0.0 --port 80     # 先以 HTTP 形态在线
sudo ./tools/obtain-le-cert.sh --domain <域名> --email <你的邮箱>               # Let's Encrypt 正式证书
sudo ./tools/deploy-dynamic.sh --public-host <域名> --bind 0.0.0.0 --tls --tls-port 443 --port 80
sudo ./tools/install-fail2ban.sh                                                # 自动封禁爆破 IP
ufw allow 443/tcp && ufw allow 80/tcp                                           # 80 用于跳转与证书续期
```

只有 IP（自签证书，浏览器有一次性告警）：

```bash
sudo ./tools/make-selfsigned-cert.sh --ip <服务器公网IP> --dir infra/tls
sudo ./tools/deploy-dynamic.sh --public-host <服务器公网IP> --bind 0.0.0.0 --tls --tls-port 8443
sudo ./tools/install-fail2ban.sh
ufw allow 8443/tcp && ufw allow 8080/tcp
```

网关内置：登录限流（5 次/分钟/IP + 账号 5 次失败锁定）、管理/公开流量分级限流、连接数上限、安全响应头、方法过滤与超时；fail2ban 反复失败即封禁；证书自动续期零停机；CMS 与数据库仍然只绑定回环。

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
| 改成员、论文、新闻、图片（当前静态站） | [USER-GUIDE.md](docs/USER-GUIDE.md) |
| 改样式、页面逻辑、搜索、构建 | [DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md) + `src/` |
| 发布静态站 / 回滚 | [STATIC-SITE.md](docs/STATIC-SITE.md) |
| 部署、升级、下线动态站 | [DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md) |
| 数据库 migration / 备份 / 恢复 | [DYNAMIC-SITE.md §5](docs/DYNAMIC-SITE.md) |
| 在 CMS 后台编辑与审核发布 | [CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md) |
| 改 CMS 数据模型、权限、公开 API | [server/README.md](server/README.md) |
| 看部署目录、Compose、镜像、脚本 | [infra/README.md](infra/README.md) |
| 查验收证据、迁移记录、历史计划 | [docs/poc/](docs/poc/)、[MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md)、[UPDATE-PLAN.md](docs/UPDATE-PLAN.md) |

## 仓库结构

```text
content/            静态站内容（YAML / Markdown / BibTeX），当前生产权威
config/             外观、导航、首屏、SEO 等固定界面配置
assets/             内容图片
src/                静态前端源码；src/data/ 为动态快照与 revision 同步
scripts/            校验、加载、构建、开发服务器、旧前端兼容层
schemas/            内容字段校验规则
templates/          可复制的内容模板
test/               前端/内容/BibTeX/Markdown/兼容数据测试
dist/               静态构建产物（随发布提交，供 Nginx 提供；不要手改）

server/             动态站 CMS（Payload + PostgreSQL）源码、模型、测试
shared/             公开 API 契约与共享纯逻辑
infra/              动态站 Compose、Dockerfile、Nginx 同源配置、备份恢复脚本
tools/              静态站/动态站部署脚本
docs/               维护手册、内容指南、开发者指南、验收与迁移记录
.github/workflows/  内容校验/测试 CI；手动静态发布
```

## 文档地图

**两本主手册（先看这里）**

| 文档 | 适合谁 | 内容 |
| --- | --- | --- |
| [docs/STATIC-SITE.md](docs/STATIC-SITE.md) | 静态站维护/发布负责人 | 构建、内容流程、三种部署方式、回滚、CI、故障与安全 |
| [docs/DYNAMIC-SITE.md](docs/DYNAMIC-SITE.md) | 动态站运维/开发者 | 架构、从零部署、配置密钥、**数据库 migration/导入/备份/恢复/卷/排障**、验收与生产闸门 |

**内容与开发**

| 文档 | 适合谁 | 内容 |
| --- | --- | --- |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | 非技术内容维护者 | GitHub 网页编辑、成员/论文/新闻/图片、常见错误 |
| [docs/CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md) | 后台编辑者/发布者 | 角色、草稿、审核发布、媒体、常见错误 |
| [docs/DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md) | 开发者 | 架构、数据流、校验、构建、兼容层、扩展指引 |
| [server/README.md](server/README.md) | CMS 开发者 | 数据模型、权限、审核事务、公开 API、测试 |
| [infra/README.md](infra/README.md) | 动态站运维 | 部署目录、Compose 服务、脚本入口速查 |
| [content/README.md](content/README.md) | 内容维护者 | 内容目录速查与规则 |

**验收、迁移与历史**

| 文档 | 内容 |
| --- | --- |
| [docs/poc/g0.md](docs/poc/g0.md) | G0 验收结论与生产切换前置条件 |
| [docs/poc/phase-1-3-report.md](docs/poc/phase-1-3-report.md) | Phase 1–3 实施/验证证据（权限、事务、媒体、备份恢复） |
| [docs/poc/baseline.md](docs/poc/baseline.md) | 动态化前的真实基线 |
| [docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md) | 静态内容模块化迁移记录 |
| [docs/UPDATE-PLAN.md](docs/UPDATE-PLAN.md) | 历史差距与后续计划 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | 旧部署文档；静态内容已归并到 [STATIC-SITE.md](docs/STATIC-SITE.md) |

## 环境与依赖

- 静态站：Node.js 20+；`npm ci` 安装依赖。
- 动态站：Docker Engine + Compose v2；服务器部署由脚本安装，宿主机不需要 Node。
- CMS 镜像固定 Node `24.22.3`、Payload `3.94.2`、Next `16.4.5`、PostgreSQL `17.12`。
- 根项目与 CMS 均要求 `npm audit` 为 0；新增依赖需重新审查。

## 安全与生产边界

- 真实 `.env`、`tools/deploy.env`、SSH 私钥、Actions Secrets、数据库/媒体备份都不得提交到仓库。
- 生产发布必须显式执行；CI 只做校验/构建，不会自动部署（手动 `deploy.yml` 除外）。
- 动态站的生产切换需要完成 TLS/域名、同源 cookie/CSRF、加密异机备份、MFA/SSO、限流、压测、切换与回滚演练等闸门，并由负责人签字。**当前未授权。**
- 两套内容/部署路径不得并行写入同一生产站点；切换方案必须单独评审。

## 许可

网站内容与图片版权归 DOCIA Lab 所有；代码部分沿用原仓库约定。