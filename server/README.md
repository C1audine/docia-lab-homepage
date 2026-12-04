# DOCIA CMS（Payload 3 + PostgreSQL）本地/staging PoC

本目录是动态化迁移的独立 Content API 与中文后台，不参与当前 `docia.org` 静态部署。
它实现了编辑草稿、版本绑定审核、发布/撤回、审计、事务化公开快照、BibTeX 和受控媒体。

> **生产切换未执行。** 本 README 的命令只针对隔离本地数据库与容器。生产域名、数据库、媒体卷、Nginx 和备份策略需要另行授权与评审。中文非技术操作说明见 [../docs/CMS-EDITOR-GUIDE.md](../docs/CMS-EDITOR-GUIDE.md)。

## 1. 技术版本与边界

| 组件 | 版本/约束 |
| --- | --- |
| Node.js | 本地测试可用 26.13.1；Docker 使用 24.22.3 LTS |
| Payload | `3.94.2`（MIT 核心） |
| Next.js | `16.4.5` |
| PostgreSQL | `17.12`，集群启用 data checksums |
| React | `19.2.0` |
| CMS 数据库 | 仅隔离的 `docia_poc`（脚本内强制检查） |
| 公开前端 | 现有原生 JS SPA，通过 `/api/v1/public/site` 读取 |

数据库 schema 由 Payload config 与 `src/migrations/` 唯一管理，`push: false` 已禁用开发时自动推表。

## 2. 快速启动（服务器从零，一键）

全新 Debian/Ubuntu 服务器（只需 root/sudo、GitHub 访问和网络）：

```bash
curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
  -o /tmp/docia-bootstrap.sh
sudo bash /tmp/docia-bootstrap.sh --public-host <服务器IP或域名> --port 8080
```

脚本自动安装缺失的 Docker Engine/Compose、启动 PostgreSQL、执行 migrations、在空库时通过 importer 容器自动安装解析依赖并导入全部真实内容，然后构建 CMS + Nginx 前端并做公开 API 验收。宿主机不需要 Node、npm、PostgreSQL 或 Nginx。

已有仓库时：

```bash
sudo ./tools/deploy-dynamic.sh --public-host <IP或域名> --port 8080
```

- 完整站点/后台/API（同源）：`http://<host>:8080/`、`/admin`、`/api/v1/public/site`
- CMS 直连（仅本机调试）：<http://127.0.0.1:3300/health>
- `--down`：停止容器并保留数据库/媒体卷
- 密码保存在服务器 `infra/.env`（随机生成、权限 600），不会打印到日志

本地 Docker 联调：

```bash
cp infra/.env.example infra/.env
./tools/deploy-dynamic.sh --env-file infra/.env --public-host 127.0.0.1 --bind 127.0.0.1 --port 8080
```

## 3. 手工调试（可选）

一般不需要手工执行。若要单独检查 migration 或 importer：

```bash
cp infra/.env.example infra/.env
sudo docker compose --env-file infra/.env -f infra/compose.poc.yaml up -d postgres
sudo docker compose --env-file infra/.env -f infra/compose.poc.yaml run --rm --no-deps cms npm run migrate
# 首次导入请使用一键脚本，或在可控的隔离库中运行 npm --prefix server run import:legacy
sudo docker compose --env-file infra/.env -f infra/compose.poc.yaml up -d cms web
```

管理员账号来自 `DOCIA_SEED_ADMIN_*`；editor/publisher/admin 测试账号来自 `DOCIA_BOOTSTRAP_*`。真实密码不得提交，示例值仅用于隔离环境。

## 4. 本机开发（不使用 Docker）

```bash
cp .env.example .env
npm ci
npm run migrate
npm run dev
```

`next dev` 已关闭 Next 16 的 server fast refresh（Payload 官方兼容做法）。若运行环境限制导致首个请求挂起，应优先使用 Docker 或正常本地终端，而不是关闭审核/降级 API。

## 5. 内容模型

| 集合/Global | 职责 |
| --- | --- |
| `users` | 账号、`editor`/`publisher`/`admin`、启用状态 |
| `people` | 在组/校友共用稳定 slug；成员转校友不换 ID |
| `publications` | 有序作者、明确成员关系、DOI、原始/导出自包含 BibTeX |
| `research-areas` | 方向文本、注册的 demo key、关联论文 |
| `news` | 事件日期、显示日期、未来日期保护、关联论文 |
| `honors` | 日期、获奖人关系/外部文本、关联论文 |
| `gallery-albums` | 相册、照片稳定 ID、已发布媒体引用 |
| `media` | 持久卷文件、MIME/尺寸、草稿隔离 |
| `site-settings` | 站点身份、联系方式、受控展示配置快照 |
| `home-settings` | 首页区块开关与数量 |
| `recruitment` | 招生/合作草稿；无确认信息不公开 |
| `content-events` | 追加式发布/撤回审计 |
| `public-snapshot` | 唯一公开投影、revision、媒体白名单、BibTeX |

所有公开归属关系通过稳定 ID。作者与成员关系必须显式勾选 `memberConfirmed`；迁移中的姓氏启发式匹配不会写入 CMS。

## 6. 审核与权限

1. 编辑者保存草稿，提交审核时绑定一个具体 `versionId`。
2. 提交后内容若再改变，原审核哈希失效；发布时重新校验。
3. 发布者/管理员只能通过 `/api/workflow/publish` 发布该已提交版本。
4. 发布成功后，内容、公开快照、revision 和审计事件在同一 PostgreSQL 事务中提交。
5. 撤回同样走事务；撤回失败不改变公开快照。
6. 恢复旧版本在 PoC 中禁用；修改已发布记录会产生新草稿，旧公开版本继续对外。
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

## 7. 公开 API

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

`data` 是现有前端使用的兼容 site DTO，包含全部当前顶层字段。公开读取使用**一个已存储快照**，避免从不同发布版本拼接集合。响应为 `Cache-Control: no-cache`，site 与全部 BibTeX 支持 ETag/304。

媒体 URL 只在文件仍被当前公开快照引用时返回；未发布、已撤回或未授权的媒体返回 404/403。CDN 或 Nginx 不得绕过该授权直接暴露私有媒体目录。

## 8. 全量迁移与对账

`npm run import:legacy` 从现有 `content/` 真实数据导入：

- 12 人（6 在组 / 6 校友）
- 34 篇论文
- 3 个研究方向
- 8 条新闻
- 2 条荣誉
- 0 张相册照片
- 1 条招生草稿
- 当前没有内容图片，因此媒体文件导入数为 0；集成测试另行验证上传/授权/备份路径

脚本先生成 `seed/poc-content.json`（`npm run seed:extract`），然后经正常审核流程建记录。由于研究方向与论文互相引用，导入分两阶段：先发布论文，再发布方向，最后以新版本补上论文→方向关系。

输出：

- `seed/migration-report.json`
- 仓库 `docs/poc/migration-report.md`

导入脚本安全性：

- 只接受本地/Compose 主机及 `/docia_poc`；
- 要求 `DOCIA_IMPORT_CONFIRM=docia-phase1-isolated`；
- 拒绝覆盖已有核心记录；
- 不伪造缺失日期、中文名、毕业年份或相册照片；
- `stochastic` 只有第四作者（零基位置 3，J. Lu）写入人工确认关系；其他作者保持外部作者顺序。

## 9. 测试

```bash
npm test                         # 19 个契约/投影/权限/路径单测
npm run typecheck                # TypeScript
npm run test:integration         # 10 组真实 PostgreSQL/HTTP 用例，需 CMS 运行
npm run build                    # Next 生产构建
```

集成测试覆盖：

- 匿名 CMS/草稿读取与公开查询参数拒绝；
- 编辑者不能直接发布、恢复或提升角色；
- 发布者按指定版本发布，旧公开版本不受后来草稿影响；
- 未来新闻拒绝；
- 发布中途失败整笔回滚且 revision 不变；
- 公开 DTO、ETag、BibTeX、审计；
- 真实 PNG 上传、公开授权媒体、私有路由隔离和撤回；
- 撤回后公开列表与 revision 同步。

## 10. 当前限制与未完成的生产条件

- 本轮只在本地 Docker + 隔离 PostgreSQL 验证，未访问或修改生产服务器；
- 未做多实例、限流、MFA、学校 SSO、S3、全文检索和 1000 篇规模压测；
- 招生 Global 已有草稿和审核结构，但当前前端没有 Join Us 页面；
- `content-events` 只记录发布/撤回，不记录普通草稿保存；
- 备份恢复已验证到单机全新 Docker 卷；正式 RPO/RTO、异机加密副本和密钥管理仍需生产评审；
- 迁移报告与 G0/G1 证据见 `docs/poc/`。

生产切换前必须完成独立安全评审、域名/Nginx/TLS 设计、正式备份存储、负责人授权和回滚演练。
