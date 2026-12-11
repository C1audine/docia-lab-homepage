# DOCIA CMS 开发参考（Payload 3 + PostgreSQL）

本目录实现动态站的中文后台、草稿和版本、角色审核、事务化公开快照、媒体、BibTeX 和公开 API。正式域名的部署版本以发布记录为准。

- 部署、数据库、备份恢复、升级与生产闸门：[../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md)
- 后台编辑/审核操作：[../docs/CMS-EDITOR-GUIDE.md](../docs/CMS-EDITOR-GUIDE.md)
- 旧版 PoC 验收证据：[../docs/poc/phase-1-3-report.md](../docs/poc/phase-1-3-report.md)、[../docs/poc/g0.md](../docs/poc/g0.md)

## 1. 技术栈与边界

| 组件 | 版本/约束 |
| --- | --- |
| Node.js（Docker） | `26.15.0` LTS，与 CI 一致 |
| Payload | `3.96.0`（MIT 核心） |
| Next.js | `16.5.1` |
| React | `19.3.1` |
| TypeScript | `7.0.2` |
| PostgreSQL | `17.12`，data checksums |
| CMS 数据库 | 导入/seed/账号脚本强制只允许隔离的 `docia_poc`；CMS 运行时本身由部署 env 的 `DATABASE_URL` 控制 |
| 公开前端 | React + TypeScript，由 Vite 构建并读取 `/api/v1/public/site` |

数据库 schema 只由本目录的 Payload 配置（`src/collections/`、`src/globals/`）与 `src/migrations/` 管理；`push: false` 已禁用开发时自动推表。**不要手工改表结构，也不要在生产库上运行本地开发命令。**

## 2. 本地开发（不使用 Docker）

前置：建议使用 Node.js `26.15.0` LTS，兼容范围见 `package.json` 的 `engines`；可用的 PostgreSQL 17（或先用 Docker 起依赖，见动态站手册）。

```bash
cd server
cp .env.example .env     # server/.env 已 gitignore，绝不提交
npm ci
npm run migrate
npm run bootstrap:users   # 按 .env 补齐 editor/publisher/admin 测试账号
npm run dev               # 默认 http://127.0.0.1:3000（Docker Compose 的 cms 映射到本机 3300）
```

`.env.example` 按本机 `npm run dev` 的默认 3000 端口设置 `PUBLIC_SERVER_URL`。
如果改用其它端口，必须同步修改 `.env` 中的 `PUBLIC_SERVER_URL`，否则后台 URL/CSRF 会不一致。

常用脚本：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Next 开发服务器（关闭 server fast refresh 以兼容 Payload） |
| `npm run start` | 以生产构建启动 |
| `npm run migrate` | 应用 `src/migrations/` |
| `npm run migrate:status` | 查看已应用/待应用 migration |
| `npm run migrate:create` | 根据 Payload 配置生成新 migration（仅一次性开发库） |
| `npm run bootstrap:users` | 创建缺失的 editor/publisher/admin 账号 |
| `npm run import:legacy` | 从仓库 `content/` 全量导入（仅空隔离库，安全边界见动态站手册） |
| `npm run seed:extract` | 从旧内容生成中间 seed 数据 |
| `npm test` | 单元测试 |
| `npm run test:integration` | 真实 PostgreSQL/HTTP 集成测试（需 CMS 运行） |
| `npm run typecheck` | TypeScript 检查 |
| `npm run build` | Next 生产构建 |

> `next dev` 在受限终端里首请求可能挂起；优先使用 Docker/正常本地终端，而不是关闭审核或降级安全逻辑。

## 3. 数据模型

| 集合/Global | 职责 |
| --- | --- |
| `users` | 账号、`editor`/`publisher`/`admin`、启用状态、可选关联成员 |
| `people` | 在组/校友共用稳定 slug；成员转校友不换 ID |
| `publications` | 有序作者、显式成员关系、DOI、原始/导出自包含 BibTeX |
| `research-areas` | 方向文本、注册的 demo key、关联论文 |
| `news` | 事件日期、显示日期、未来日期保护、关联论文 |
| `honors` | 日期、获奖人关系/外部文本、关联论文 |
| `gallery-albums` | 相册、照片稳定 ID、已发布媒体引用 |
| `media` | 持久卷文件、MIME/尺寸、草稿隔离 |
| `site-settings` | 站点身份、联系方式、受控展示配置快照 |
| `home-settings` | 首页区块开关与数量 |
| `recruitment` | 招生/合作草稿；无确认信息不公开 |
| `content-events` | 追加式发布/撤回审计（不可改删） |
| `public-snapshot` | 唯一公开投影、revision、媒体白名单、BibTeX（只能由发布事务写入） |

所有公开归属关系使用稳定 ID。作者与成员关系必须显式勾选 `memberConfirmed`；迁移中的姓氏启发式匹配不会写入 CMS。

## 4. 审核与权限

1. 编辑者保存草稿；提交审核时绑定一个具体 `versionId`。
2. 提交后内容若再改变，原审核哈希失效；发布时重新校验。
3. 发布者/管理员只能通过 `/api/workflow/publish` 发布该已提交版本。
4. 发布成功后，内容、公开快照、revision 与审计事件在同一 PostgreSQL 事务中提交；失败整笔回滚。
5. 撤回同样走事务；撤回失败不改变公开快照。
6. PoC 中禁用恢复旧版本；修改已发布记录会形成新草稿，旧公开版本继续对外。
7. 后台编辑页使用自定义“审核发布”面板，并隐藏 Payload 默认直接发布按钮。

工作流入口：

```text
POST /api/workflow/submit
POST /api/workflow/publish
POST /api/workflow/withdraw

body: {target, versionId, reason}
collection target: {kind:"collection", slug:"people", id:"1"}
global target:     {kind:"global", slug:"site-settings"}
```

关键限制：`content-events` 不可修改/删除；`public-snapshot` 只能由发布事务写入；通用 REST 的 `draft=true` 对访客无效；公开 API 拒绝任何查询参数（包括 `draft`/`depth`）。

## 5. 公开 API

```text
GET /api/v1/public/site
GET /api/v1/public/revision
GET /api/v1/public/publications/:key/bibtex
GET /api/v1/public/publications.bib
GET /api/v1/public/media/:id
```

`site` 返回：

```json
{"schemaVersion":1,"revision":"82","data":{"brand":"DOCIA Lab","people":[],"publications":[],"...":"..."}}
```

- 公开读取使用一个已存储快照，避免从不同发布版本拼接集合。
- `Cache-Control: no-cache`；`site` 与全量 BibTeX 支持 ETag/304。
- 媒体 URL 只在文件仍被当前公开快照引用时返回；未发布、已撤回或未授权媒体返回 403/404。
- 生产 Nginx/CDN 不得绕过授权直接暴露私有媒体目录。

## 6. Schema 变更与导入

- 改模型：修改 `src/collections/` 或 `src/globals/` 后，对**一次性开发库**运行 `npm run migrate:create`，
  人工审查生成的 `src/migrations/<时间戳>_*.ts` 与 `.json`，随代码提交。
- 论文筛选修复包含 `20261212_020000_refresh_public_snapshot` 数据迁移，从已发布记录重建现有公开快照。空库由首次导入生成快照。
- 应用：staging 先备份，再用 `npm run migrate`（或动态站手册中的容器命令）；失败就停手，按备份恢复。
- 不要使用 `payload push`、手工 DDL 或直接编辑 `payload_migrations`。
- 全量导入 `npm run import:legacy` 只允许空的隔离 `docia_poc` 库，且要求 `DOCIA_IMPORT_CONFIRM=docia-phase1-isolated`；
  细节、检查项和报告位置见 [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md) §5.5。
- 备份、恢复、卷生命周期和数据库排障见 [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md) §5。

## 7. 测试

```bash
npm test                         # 19 个契约/投影/权限/路径单测
npm run typecheck                # TypeScript
npm run build                    # Next 生产构建
npm run test:integration         # 10 组真实 PostgreSQL/HTTP 用例，需 CMS 运行
```

集成测试默认请求 `CMS_URL=http://127.0.0.1:3300`；覆盖匿名单/草稿读取、发布/提权/恢复拒绝、指定版本发布、
旧公开版本隔离、未来新闻、事务回滚、ETag、BibTeX、审计、真实 PNG 上传/公开媒体/撤回。
CI 配置见 `.github/workflows/validate-content.yml`。

## 8. 当前限制与验收

- 仓库验收记录来自本地 Docker 和隔离 PostgreSQL。正式环境的部署版本以发布记录为准。
- 未做多实例、限流、MFA、学校 SSO、S3、全文检索和 1000 篇规模压测。
- 招生 Global 已有草稿和审核结构，但前端还没有 Join Us 页面。
- `content-events` 只记录发布/撤回，不记录普通草稿保存。
- 备份恢复已验证到单机全新 Docker 卷；正式 RPO/RTO、异机加密副本和密钥管理仍需生产评审。
- 正式环境更新与验收见 [动态站手册](../docs/DYNAMIC-SITE.md#8-安全与正式环境验收)。

## 9. 相关文档

- [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md)：动态站部署、配置、数据库、备份恢复、运维（权威）
- [../docs/CMS-EDITOR-GUIDE.md](../docs/CMS-EDITOR-GUIDE.md)：后台编辑与审核
- [../docs/DEVELOPER-GUIDE.md](../docs/DEVELOPER-GUIDE.md)：整个仓库的前端/构建架构
- [../docs/poc/phase-1-3-report.md](../docs/poc/phase-1-3-report.md)、[../docs/poc/g0.md](../docs/poc/g0.md)：验收证据与生产闸门
