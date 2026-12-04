# DOCIA Lab 网站

上海科技大学 DOCIA Lab（决策、优化与控制实验室）的网站：<https://docia.org>。

当前生产站无后端、无数据库，可直接静态托管；支持中英双语、站内搜索、研究方向交互实验与论文年度统计。
现有内容已与程序分离：**动态化切换前，日常维护只改 `content/`，构建命令负责校验并生成 `dist/`。** 隔离的动态化 PoC 见下文，尚未切换生产。

> 日常改内容 → [docs/USER-GUIDE.md](docs/USER-GUIDE.md)
> 改代码/构建 → [docs/DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md)
> 部署与回滚 → [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
> 迁移记录 → [docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md)
> 动态 CMS 编辑指南 → [docs/CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md)（本地/staging）

## 当前静态版本状态（2026-12 复核）

当前默认分支是 `main`，实际复核 HEAD 为 `0f3cd564`。`modularization-p0` 分支已落后 `main`，
不再作为开发/发布分支。

| 指标 | 当前值 |
| --- | --- |
| 跟踪文件 | 提交前基线 149 个；本轮动态化新增约 110 个源码/配置/文档文件 |
| `dist/` 公开文件 | 29 个（构建生成并提交，供当前静态 Nginx 提供） |
| 前端测试 | `npm test` 共 70 项通过 |
| CMS 测试 | 19 项纯领域测试 + 10 组真实 PostgreSQL/HTTP 集成测试通过 |
| 内容 | 成员 12（6 在职 / 6 校友）· 论文 34 · 研究方向 3 · 新闻 8 · 荣誉 2 · 相册照片 0 |
| 校验 | `npm run validate:content`：0 错误 / 11 警告（8 位成员缺中文名、3 位校友缺毕业年份，待内容负责人确认） |
| 构建 | `npm run build` 生成 29 个文件；现有静态站默认行为不变 |

P0 的内容拆分、BibTeX、校验、兼容构建、模板、文档、CI 已落地，但按需求文档 §12.4 的 DoD
仍不能宣布“P0 完成”：发布版本标识、生产发布/回滚演练、真实荣誉相册数据、非技术维护者
GitHub 网页演练尚未闭环。P1 仅论文筛选/统计已完成；BibTeX 复制、跨页关联、首页新展示区、
前端拆分仍未做。详细差距、任务与排期见 [docs/UPDATE-PLAN.md](docs/UPDATE-PLAN.md)。

## 动态化迁移 Phase 1–3（2026-12-04）

动态网站计划已在**本地 Docker + PostgreSQL 17.12** 完成 Phase 1–3 的实施和验收，但 **`docia.org` 生产站仍是静态站，尚未切换**。源 HEAD 为 `0f3cd564`。

- `server/`：独立 Payload 3.94.2 + PostgreSQL CMS，含中文后台、草稿版本、角色审核、事务化公开快照、媒体和 BibTeX；
- `shared/`：公开 API 契约、DOI/BibTeX 与审核状态纯逻辑；
- `infra/`：独立 Compose、媒体/数据库卷、Docker 镜像、备份恢复脚本、Nginx 样例和同源预览；
- `src/data/`：运行时公开快照、revision 轮询、稳定 ID 路由与启动客户端；
- `src/runtime-config.js`：默认空值，保持原静态站；仅在隔离联调时设为同源 `/api/v1/public`。

已实测：全量迁移 12 人 / 34 论文 / 3 方向 / 8 新闻 / 2 荣誉、0 照片；编辑者不能直接发布；发布者按版本发布/撤回；草稿不影响旧公开版本；事务中途失败整笔回滚；中文后台完成“提交审核→发布”；活动实验不被内容刷新重启；DB+媒体备份在全新隔离卷恢复一致。

配置 API 后，加载失败会显示双语错误与重试，不会静默使用旧静态数据。生产切换仍需域名/Nginx/TLS、正式备份、MFA、压测和负责人授权。
详见 [实施与验证报告](docs/poc/phase-1-3-report.md)、[G0 验收记录](docs/poc/g0.md)、[真实基线](docs/poc/baseline.md) 和 [CMS 说明](server/README.md)。

### 服务器一键部署（从零，推荐）

目标环境：**全新 Debian 12 / Ubuntu 22.04 / 24.04 服务器**，具备 root 或 sudo、联网和源码仓库。宿主机**不需要**预装 Docker、Node.js、npm、PostgreSQL、Nginx；脚本会安装 Docker Engine/Compose，所有 Node/CMS/内容解析依赖都在 Docker 镜像构建时自动安装。

从完全干净的服务器执行：

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器公网IP或域名> --port 8080
```

脚本会：

1. 检查 root/sudo，安装 git，并把 GitHub 仓库部署到 `/opt/docia-site`（可通过 `DOCIA_INSTALL_DIR` 改）；
2. 缺失 Docker/Compose 时自动安装 Docker Engine 与 Compose plugin，启动 Docker 服务；
3. 生成 `infra/.env` 随机数据库密码、Payload secret 和后台账号密码，权限 600；
4. 启动独立 PostgreSQL、执行两版 migration；
5. 空库时构建 importer 镜像，在容器内自动安装内容解析依赖并导入全部现有内容；已有数据时跳过；
6. 构建 CMS 与 Nginx 前端，等待健康检查，并通过同源 `/api/v1/public` 验收；
7. 输出站点、后台、API 地址与 revision；密码只保存在服务器 `.env`。

部署完成地址：

```text
http://<服务器IP或域名>:8080/
http://<服务器IP或域名>:8080/admin
http://<服务器IP或域名>:8080/api/v1/public/site
```

已有仓库时也可以直接运行：

```bash
cd /opt/docia-site
sudo ./tools/deploy-dynamic.sh --public-host <IP或域名> --port 8080
```

常用参数：

| 参数 | 作用 |
| --- | --- |
| `--public-host HOST` | 写入浏览器/CSRF 使用的公网地址；不填时自动探测 |
| `--port PORT` | 前端 HTTP 端口，默认 8080；可用 80 |
| `--bind ADDRESS` | 前端绑定地址，默认 0.0.0.0 |
| `--build-frontend` | 部署前重新构建 `dist/`（需要宿主机 npm；默认使用仓库已提交构建） |
| `--no-build` | 复用已有 Docker 镜像 |
| `--skip-import` | 即使空库也不导入内容 |
| `--down` | 停止本项目的容器，保留数据库/媒体卷 |
| `--help` | 完整帮助 |

停止服务（不删除数据库和媒体）：

```bash
cd /opt/docia-site
sudo ./tools/deploy-dynamic.sh --down
```

> 一键脚本默认交付 **HTTP staging 服务**，不是已批准的 `docia.org` 生产切换。正式上线仍需域名/TLS 反向代理、防火墙/安全组、备份异机副本、MFA、压测与负责人签字。Cloudflare/云厂商安全组需放行所配置端口；本机 UFW 若启用需执行 `ufw allow <端口>/tcp`。

### 两条并行数据路径

```mermaid
flowchart LR
  subgraph 当前生产：静态
    C[content/ YAML·Markdown·BibTeX] --> B[npm run build] --> D[dist/] --> N[docia.org / Nginx]
  end
  subgraph 本地 staging：动态
    A[中文 CMS 后台] --> P[(PostgreSQL 17)]
    M[媒体持久卷] --- A
    P --> T[事务化公开快照 + revision]
    T --> API[/api/v1/public/site]
    API --> F[现有 JavaScript 前端]
  end
```

当前 `docia.org` 仍使用上方静态路径；下方动态路径只在隔离 Docker 环境验证。切换后数据库快照是唯一运行时内容权威，`content/` 只读归档，禁止静态文件和后台双写。

### 本地/手工联调（可选）

本地也使用同一个自动化脚本；只要 Docker Engine 已运行即可。它同样会自动执行 migration、空库导入和完整前端启动，不需要宿主机 Node/npm。

```bash
cp infra/.env.example infra/.env
./tools/deploy-dynamic.sh \
  --env-file infra/.env \
  --public-host 127.0.0.1 \
  --bind 127.0.0.1 \
  --port 8080
```

入口：

| 用途 | 地址 |
| --- | --- |
| 完整站点（前端 + API + 后台同源） | <http://127.0.0.1:8080/> |
| 中文后台 | <http://127.0.0.1:8080/admin> |
| 公开聚合数据 | <http://127.0.0.1:8080/api/v1/public/site> |
| CMS 直连（仅本机调试） | <http://127.0.0.1:3300/health> |

`.env.example` 中的账号密码仅用于本地隔离联调；服务器从零部署会自动生成随机密码。真实 `.env` 永不提交。需要单独调试前端时仍可使用 `npm run dev` 或 `npm run preview:poc`。

### 角色与审核流程

```text
草稿 Draft
  │ 编辑者填写内容并保存
  ├─ 编辑者点击“提交审核” ──► 待审核 InReview
  │                              │ 发布者检查
  │                              ├─ 发布 ──► 已发布 Published
  │                              └─ 退回 ──► 草稿
  └─ 已发布记录再次编辑：新草稿不覆盖旧公开版本

已发布 ── 发布者撤回 ──► 已撤回 Withdrawn
```

- 编辑者只能保存草稿和提交审核；不能直接发布、撤回、改角色或恢复旧版本。
- 发布者/管理员通过版本 ID + 内容哈希审核；提交后内容改变，原审核失效。
- 内容更新、公开快照、revision 和发布审计在同一 PostgreSQL 事务中提交。
- 后台默认 Payload 发布按钮已替换为自定义“审核发布”面板；入口不在终端，也不需要 GitHub。
- 普通维护者操作手册见 [docs/CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md)。

### 公开 API

| 方法/路径 | 说明 |
| --- | --- |
| `GET /api/v1/public/site` | 唯一聚合快照，含当前 `revision` 与完整兼容 DTO |
| `GET /api/v1/public/revision` | 轻量 revision 检查（60 秒轮询/focus 使用） |
| `GET /api/v1/public/publications/:key/bibtex` | 单篇已发布论文 BibTeX |
| `GET /api/v1/public/publications.bib` | 全部已发布论文 BibTeX |
| `GET /api/v1/public/media/:id` | 仅当前公开快照引用的媒体 |

```json
{
  "schemaVersion": 1,
  "revision": "96",
  "data": {
    "brand": "DOCIA Lab",
    "people": [],
    "publications": [],
    "research": [],
    "news": [],
    "honors": [],
    "gallery": []
  }
}
```

- `data` 是现有前端的兼容 DTO；不会返回 Payload 用户、草稿、版本内部字段、存储路径或私有 BibTeX。
- 公开 GET 不接受到任意查询参数，`draft`/`depth` 等一律 400。
- site 与全量 BibTeX 使用 `Cache-Control: no-cache` 和 ETag/304。
- 发布/撤回/恢复失败不会改变公开快照；旧页面可短暂保留最后成功快照并提示更新失败。

### 验证与测试

```bash
npm test                    # 前端/内容/客户端：70 项
npm --prefix server test    # CMS 契约/投影/权限/路径：19 项
npm --prefix server run typecheck
npm run test:poc:integration   # 需已启动 CMS：10 组
npm run build               # 当前静态前端构建
npm --prefix server run build                  # CMS Next 生产构建
npm run validate:content
```

真实 PostgreSQL 集成测试覆盖：匿名访问拒绝、草稿泄露、直接发布/提权/恢复、指定版本发布、旧公开版本隔离、未来新闻、事务中途失败回滚、ETag、BibTeX、审计、真实 PNG 上传/公开媒体/撤回。

本轮验证结果和备份恢复记录见 [docs/poc/phase-1-3-report.md](docs/poc/phase-1-3-report.md) 与 [docs/poc/g0.md](docs/poc/g0.md)。最终数据库/媒体备份 manifest 还记录 `app_commit`、`app_tree`、tracked diff SHA-256、PostgreSQL digest 和 CMS 镜像 ID。

### 故障排查

| 现象 | 处理 |
| --- | --- |
| `docker: command not found` / Docker 未运行 | 服务器直接重跑一键脚本（会自动安装/启动）；本机确认 Docker Engine 已启动 |
| `/api` 返回 503/空响应 | 确认 PostgreSQL health、CMS health 和 `DATABASE_URL` |
| `Address already in use` | 用 `infra/.env` 改 `CMS_PORT`/`POSTGRES_PORT`，或停止旧容器 |
| migration 报非空数据库 | 不要在生产执行；本地重建仅用隔离卷并确认数据已备份 |
| 后台提示版本冲突 | 刷新版本、重新编辑并重新提交，不要直接改数据库 |
| 未登录媒体 403/公开媒体 404 | 正常权限；公开 URL 只在当前快照引用时为 200 |
| 备份恢复拒绝 | 目标 schema/媒体卷非空，必须换全新隔离卷 |
| Next 在当前受限终端首请求挂起 | 优先使用 Docker 生产镜像；正常本地终端或 Docker 不受此限制，不要因此放宽权限 |
| 依赖审计 | 根项目与 CMS 均要求 `npm audit` 为 0；新增依赖须重新审查 |

### 生产切换前置条件

当前**尚未授权、也未执行**生产切换。至少需要：域名/Nginx/TLS/同源 cookie 评审、正式服务器资源和监控、加密异机备份与保留策略、MFA/学校 SSO、登录限流、1000 篇论文/200 人/1000 新闻的 p95 ≤ 500ms 压测、负责人签字的切换与回滚演练。完整清单见 [G0 验收记录](docs/poc/g0.md)。

## 我想做什么 → 改哪里

| 我想…… | 先看 | 改这里 |
| --- | --- | --- |
| 加/改成员、毕业、照片 | [USER-GUIDE §2–§4](docs/USER-GUIDE.md) | `content/people/<id>.yaml`、`assets/people/` |
| 导入论文、改精选/成员/方向 | [USER-GUIDE §5](docs/USER-GUIDE.md) | `content/publications/publications.bib`、`metadata/<引用键>.yaml` |
| 加新闻、荣誉、相册 | [USER-GUIDE §6–§7](docs/USER-GUIDE.md) | `content/news/`、`content/honors/`、`content/gallery/` |
| 加研究方向/交互实验 | [USER-GUIDE §7](docs/USER-GUIDE.md) | `content/research/<id>.md` |
| 改站点名/联系方式 | [USER-GUIDE §9](docs/USER-GUIDE.md) | `content/site.yaml` |
| 改首页展示区块/条数 | [USER-GUIDE §9.1](docs/USER-GUIDE.md) | `content/home.yaml` |
| 改导航/配色/首屏 | [DEVELOPER-GUIDE](docs/DEVELOPER-GUIDE.md) | `config/presentation.yaml` |
| 改页面/样式/搜索逻辑 | [DEVELOPER-GUIDE](docs/DEVELOPER-GUIDE.md) | `src/`；不要改 `dist/` |
| 发布上线/回滚 | [DEPLOYMENT](docs/DEPLOYMENT.md) | 手动构建后同步 `dist/`；仓库没有自动发布 |

## 目录结构

```text
content/            可编辑内容（YAML / Markdown / BibTeX）
config/             外观与固定界面配置（配色、导航、页面标题、首屏、实验参数、SEO 文案）
assets/             内容图片（成员、研究方向、新闻、荣誉、相册、项目、文档）
src/                前端源码与静态视觉资源（HTML 模板、JS、CSS、图标与分享图）
src/data/           运行时公开快照、revision 同步与稳定 ID 路由（Phase 2）
server/             隔离的 Payload CMS PoC（不参与当前静态部署）
shared/             Public API 契约与共享纯逻辑
infra/              隔离 Compose、持久卷配置与备份恢复工具
scripts/            校验、加载器、构建、开发服务器与旧前端兼容适配器
schemas/            内容字段校验规则（JSON Schema）
templates/          可复制的内容模板（不会被网站读取）
docs/               中文维护手册、开发者指南、部署说明、迁移报告
test/               Node 内置测试（内容、BibTeX、Markdown、兼容数据）
.github/workflows/  内容校验 CI 与手动部署工作流
tools/              服务器/远程部署脚本与地形图生成脚本
dist/               构建产物（已提交，用于现有静态部署；不要手改）
```

`dist/` 是生成目录。它仍然被提交进仓库，是因为当前静态服务器直接提供这些文件；
但**内容的唯一权威来源是 `content/`**，`dist/site.config.js` 顶部会标明自动生成。

## 本地开发

现有前端需要 Node.js 20 或更新版本；`server/` 的 Payload/Next CMS 支持 Node.js `24.22.3` LTS 或 `26.13.1+`，Docker 镜像固定使用 24.22.3。

```bash
npm ci                 # 首次或依赖变化后
npm run validate:content
npm run build          # 生成完整 dist/
npm run dev            # 本地预览 http://127.0.0.1:8000
```

| 命令 | 作用 |
| --- | --- |
| `npm run validate:content` | 只校验内容；不写文件，有错误时退出码非 0 |
| `npm run build:content` | 校验并只生成 `dist/site.config.js` |
| `npm run build` | 校验并生成完整 `dist/`（失败不会覆盖上一次可用版本） |
| `npm run dev` | 构建并启动本地预览，监听内容/源码变化自动重建 |
| `npm test` | 运行内容、BibTeX、Markdown、兼容数据与公开客户端测试 |
| `npm run test:poc` | 运行 CMS 契约、投影、权限与工作流单元测试 |
| `npm run test:poc:integration` | 对运行中的隔离 CMS 跑真实 PostgreSQL/HTTP 集成测试（10 组） |
| `npm run test:all` | 依次运行原站与 CMS 单元测试；不包含数据库集成测试 |
| `npm run migrate:poc` | 对隔离数据库执行版本化 Payload migration |
| `npm run import:poc` | 从现有 `content/` 全量导入并生成对账报告（仅限空隔离库） |
| `npm run dev:poc` | 启动隔离 CMS 开发服务；环境准备见 server/README.md |
| `npm run preview:poc` | 打开前端与 CMS 的本地同源预览，供浏览器验收 |

## 内容维护

日常更新只改 `content/`；外观和固定界面文案在 `config/presentation.yaml`。

| 类型 | 放什么 | 文件 |
| --- | --- | --- |
| YAML 记录 | 站点资料、首页区块、成员/校友、荣誉、相册、论文站内信息 | `content/site.yaml`、`content/home.yaml`、`content/people/<id>.yaml`、`content/honors/<id>.yaml`、`content/gallery/<id>.yaml`、`content/publications/metadata/<引用键>.yaml` |
| Markdown 正文 | 研究方向、新闻、招生页 | `content/research/<id>.md`、`content/news/YYYY-MM-DD-<slug>.md`、`content/join-us/index.md` |
| BibTeX 题录 | 论文题目、作者、年份、期刊、DOI | `content/publications/publications.bib` |
| 图片 | 成员、研究方向、新闻、荣誉、相册等实际被引用的图片 | `assets/<类型>/` |

从 `templates/` 复制对应模板到 `content/` 并改名即可（文件名即稳定 ID）；完整字段和
常见错误见 [docs/USER-GUIDE.md](docs/USER-GUIDE.md)。论文题录只写在 `.bib`，
`metadata/<引用键>.yaml` 只写站内信息（精选、关联成员/方向等，不重复题目/作者/年份）。

## 内容规则（摘要）

- 英文必填，中文可选；中文缺失时回退英文并给出构建警告。
- 短文字写成 `{ en: ..., zh: ... }`；长正文用 Markdown 的 `## English` / `## 中文` 分隔。
- 文件名（YAML/Markdown 去掉扩展名）是稳定 ID；论文 ID 是 BibTeX 引用键。发布后不要改名。
- 论文题目、作者、年份、期刊、DOI 只写在 `.bib`；`metadata/<key>.yaml` 只写站内信息。
- 草稿（`draft: true`）和未来日期的新闻不会进入构建结果。
- 图片放在 `assets/` 对应目录；构建只复制实际被引用的图片。
- 不编造成员、论文、荣誉、招生信息。没有确认的内容请留空或标记 `draft`。

## 构建与兼容层

1. 读取并校验 `content/` 与 `config/presentation.yaml`（字段、引用、日期、图片、ID）；
2. 建立论文 ↔ 成员/研究方向、荣誉 ↔ 成员的反向索引，并把新闻关联到对应论文；
3. 生成旧的兼容数据文件 `dist/site.config.js`，让现有页面、搜索、双语切换、交互实验继续工作；
4. 生成 `index.html` 的 SEO / JSON-LD / noscript 内容，以及 manifest、robots、sitemap；
5. 复制 `src/` 前端资源和内容实际引用的图片；
6. 在临时目录完成构建后再替换 `dist/`；校验或构建失败时保留上一次成功版本。

构建不写入时间、随机 ID 或本机路径：同样的内容与依赖应生成逐字节相同的 `dist/`。
页面路由、CSS、搜索和交互实验算法没有重写；`src/model.js` / `src/terrain.js` 的算法和
`src/style.css` 的整体风格与配色保持原实现，仅做细节精修（吸底页脚、顶栏滚动阴影、
交互实验面板自适应填充、悬停/焦点状态、移动端菜单与语言切换对齐等）。

## 部署（当前静态生产站）

> 动态网站的服务器从零一键部署见上文 [服务器一键部署](#服务器一键部署从零推荐)。以下命令仅用于**当前仍在上线的静态站**；不要把 `dist/` 静态回退当成动态数据库的内容源。

站点是 `https://docia.org` 的静态 Nginx 站点，只需要静态文件服务器。
**推送 GitHub 不会自动更新生产站点；每次上线都要手动构建并发布。**（发布前先确认 `main` 已合并、校验通过。）

### 方式一：在服务器上部署

在服务器上的仓库根目录执行（Linux，需 sudo）：

```bash
sudo ./tools/deploy-server.sh                         # 默认 WEBROOT=/var/www/docia
sudo WEBROOT=/srv/www/docia ./tools/deploy-server.sh  # 绝对路径
sudo WEBROOT=site ./tools/deploy-server.sh            # 相对“部署根”（仓库或暂存目录的上一级）
sudo WEBROOT=~/docia-site ./tools/deploy-server.sh    # sudo 用户的 home
DRY_RUN=1 WEBROOT=webroot ./tools/deploy-server.sh    # 只预演，不写系统
./tools/deploy-server.sh --help                       # 全部参数与变量
```

脚本会按需安装 Nginx/rsync、写站点配置、把 `dist/` 同步到 WEBROOT，并在 `nginx -t`
通过后 reload；重复执行是幂等的。另有 `DIST_DIR`、`DOMAIN`、`SITE_NAME`、`HTTP_PORT`、
`INSTALL_DEPS`、`FORCE`、`NGINX_CONF_DIR`、`NGINX_LAYOUT` 等变量。部署前先 `npm run build`；
生产静态目录和主机必须由负责人确认。回滚与故障排查见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

### 方式二：从开发机远程部署（推荐）

```bash
cp tools/deploy.env.example tools/deploy.env   # 填主机/用户/目录；该文件已被 gitignore
./tools/deploy-remote.sh --dry-run             # 只打印计划，不联网
./tools/deploy-remote.sh --build               # 构建后发布到默认远端 ~/docia-site
./tools/deploy-remote.sh --host <服务器IP> --user <用户名> --bootstrap   # 新服务器首次
```

- 配置优先级：命令行 > 环境变量（`DEPLOY_HOST` 等）> `tools/deploy.env` > 默认值。
- `--path` 默认远端 `~/docia-site`，在远端解析 `$HOME`；`--bootstrap` 会把 `dist/` 和
  服务器脚本暂存到远端 `~/.docia-deploy`，再用 sudo 初始化 Nginx，之后无需重复。
- 常用参数：`--host --user --port --path --domain --http-port --build/--no-build`
  `--bootstrap/--no-bootstrap --dry-run --verbose --help`；也可用 `npm run deploy:remote`。
- `rsync -a --delete` 会删除远端站点目录中的多余文件，首次使用先跑 `--dry-run`。

### 方式三：GitHub Actions 手动部署

`.github/workflows/deploy.yml` 仅支持手动触发（`workflow_dispatch`，输入 `deploy` 确认），
不会在 push 或 PR 时自动部署。使用前在仓库 Secrets 配置 `DEPLOY_HOST`、`DEPLOY_USER`、
`DEPLOY_PATH`、`SSH_PRIVATE_KEY`，可选 `DEPLOY_PORT`（默认 22）。未配置 Secrets 时
工作流会失败，不影响 PR 检查。`tools/deploy.env` 只供远程脚本使用，与 Actions Secrets
相互独立；二者都不要提交。

> 现有 `docia.org` 生产站点仍是 Nginx 静态站，发布检查、回滚与安全建议以
> [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) 为准。

## 迁移状态

P0（内容层拆分、BibTeX、校验、兼容构建、模板、文档、CI）主体已落地，但 DoD 未闭环；
P1 仅论文列表筛选（年份、作者、研究方向、类型，选项由内容自动生成）与统计已完成。
P1/P2 其余项（BibTeX 引用复制、跨页关联展示、前端组件拆分、首页自动复用新闻、CMS、
项目页、更多 SEO）尚未实施。对照验收标准、差距与后续任务见
[docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md) 与 [docs/UPDATE-PLAN.md](docs/UPDATE-PLAN.md)。

## 文档索引

| 文档 | 适合谁 | 内容 |
| --- | --- | --- |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | 日常维护人员 | GitHub 网页改内容、成员/论文/新闻/图片、常见错误 |
| [docs/DEVELOPER-GUIDE.md](docs/DEVELOPER-GUIDE.md) | 开发者 | 架构、数据流、校验、构建、兼容层、扩展指引 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | 发布负责人 | 生产环境、三种部署方式、回滚、Actions Secrets |
| [docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md) | 迁移评审 | P0 验收对照、验证记录、遗留差异 |
| [docs/UPDATE-PLAN.md](docs/UPDATE-PLAN.md) | 计划/评审 | 本轮范围、已完成项、未闭环 P0 与下一轮建议 |
| [docs/poc/baseline.md](docs/poc/baseline.md)、[docs/poc/g0.md](docs/poc/g0.md) | 动态化评审 | 最新真实基线、PoC 边界、G0 验收与生产前置条件 |
| [docs/poc/phase-1-3-report.md](docs/poc/phase-1-3-report.md)、[migration-report.md](docs/poc/migration-report.md) | 迁移验收 | 全量导入对账、权限/事务/媒体/动态前端/备份恢复实测证据 |
| [server/README.md](server/README.md) | PoC 开发/运维 | Payload、PostgreSQL、权限、公开 API 与隔离运行命令 |
| [docs/CMS-EDITOR-GUIDE.md](docs/CMS-EDITOR-GUIDE.md) | 内容维护/审核 | 中文后台的角色、草稿、审核发布、媒体和常见错误 |
| [content/README.md](content/README.md)、[templates/](templates/) | 内容维护 | 内容目录速查、三条通用规则与可复制模板 |

## 许可

网站内容与图片版权归 DOCIA Lab 所有；代码部分沿用原仓库约定。
