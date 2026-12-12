# Phase 1–3 本地/staging 实施与验证报告

- 日期：2026-12-04
- 源 HEAD：`0f3cd5648f656d6d6dc927c80ba4bb6ce782b6bb`
- 数据库：PostgreSQL 17.12（Docker，独立 project `docia-poc`）
- CMS：Payload 3.94.2 / Next 16.4.5 / Docker Node 24.22.3
- 生产切换：**未执行**
- 生产域名、服务器、DNS、Nginx 和正式备份存储：**未改动**

## 1. 已完成范围

### Phase 1：完整数据模型与导入

新增并启用：

- `research-areas`、`honors`、`gallery-albums`；
- `recruitment` 单例；
- 论文与研究方向、荣誉与成员/论文、相册照片与媒体的关系；
- 照片 `stableId`；
- 两阶段论文↔研究方向发布；
- `scripts/import-legacy.ts` 全量导入与对账。

真实导入结果：

| 类型 | 数量 |
| --- | --- |
| 人员 | 12（6 在组 + 6 校友） |
| 论文 | 34（113 个有序作者记录） |
| 研究方向 | 3 |
| 新闻 | 8 |
| 荣誉 | 2 |
| 相册照片 | 0 |
| 内容媒体文件 | 0（源内容没有照片） |
| 招生草稿 | 1 |

迁移报告：`server/seed/migration-report.json`、[migration-report.md](migration-report.md)。
数量、作者顺序、研究方向主论文和新闻/荣誉稳定 ID 对账为 **0 错误**。公开 revision 65 时报告状态 `passed`。

作者关系只对 `stochastic` 第四作者（零基位置 3，J. Lu）写入人工确认的 `jie-lu` 关联。其他三作者保持外部作者，未持久化旧适配器的姓名启发式。

### Phase 2：动态前端

前端在显式配置 Public API 时：

- 初次加载先验证 `{schemaVersion, revision, data}`，失败显示双语错误，不回退静态内容；
- 可见页面每 60 秒检查 revision，窗口 focus 立即检查；
- revision 变化时重新获取完整聚合快照，保留当前路由、语言、论文筛选和滚动；
- 活动中的研究方向实验不重启，显示双语更新提示，用户确认后才应用；
- 搜索缓存随公开快照失效；
- people/alumni/news/honors/gallery 深链为持久 ID；论文保留 citation key；
- 静态旧数组位置链接仅在确定性静态快照中兼容，API 快照不猜测位置。

浏览器实测：

- 从动态 API 加载 6/6 人员、34 论文、3 方向、8 新闻、2 荣誉、0 照片；
- 发布新新闻后 revision 68→69，在不刷新浏览器的情况下 news DOM 8→9，路由保持 `#/news`；
- 活动实验页面收到 revision 70→71 时实验节点未重建、轮次继续，显示更新提示；点击“应用更新”后才按当前路由重绘；
- 后台发布后无须 build 前端即可公开。

### Phase 3：中文审核后台与媒体

- Payload 后台导航、字段与集合中文化；
- 自定义“审核发布”面板替换默认直接发布按钮；
- 编辑者：保存草稿、提交审核；不能直接发布/撤回/改角色；
- 发布者/管理员：按绑定 `versionId` 发布、撤回；
- 审核绑定提交版本与内容哈希；新草稿不改变旧公开修订；
- 发布/撤回、内容更新、公开快照、revision、审计事件在同一 PostgreSQL 事务；
- 真实浏览器完成“草稿→提交审核→审核并发布”，后台状态从 Draft→Published，公开 API revision 70，人员 6→7；随后撤回恢复公开 6 人。

媒体实测使用真实 1×1 PNG：

1. 上传为草稿并发布；
2. 关联到临时成员并发布；
3. 公开 DTO 仅返回 `/api/v1/public/media/:id`，该 URL 返回 `image/png`；
4. 未登录 CMS 通用媒体接口返回 403；
5. 撤回成员和媒体后公开 URL 返回 404；
6. 68 字节文件被备份进 `media.tar`，在全新恢复卷中重新出现。

## 2. 自动化测试证据

| 测试层 | 结果 |
| --- | --- |
| 根目录前端/内容测试 | 70/70 通过 |
| CMS 纯领域测试（Node 24 与 26 均验证） | 19/19 通过 |
| 真实 PostgreSQL/HTTP 集成测试 | 10/10 通过 |
| CMS TypeScript | 通过 |
| Next 生产构建（Docker Node 24.22.3） | 通过 |
| 静态前端构建 | 通过，29 个文件 |
| Docker Compose 容器健康检查 | 通过 |
| `npm audit`（根项目与 CMS） | 0 vulnerabilities |
| 容器资源（空闲快照） | CMS 7.02% CPU / 123.5MiB；PG 0.05% CPU / 46.8MiB |

依赖安全修复：`ajv` 升级到 8.20.0，`sharp` 升级到 0.35.6，`dompurify` 覆盖到 3.5.1，`esbuild` 覆盖到 0.28.2；
移除不再需要的 `tsx`，脚本改用 Node 24+ 原生 TypeScript。升级后 unit、typecheck、Docker build 和 10 组集成测试全部重跑通过。

集成测试使用的真实数据库操作包括强制发布中途失败：投影 BibTeX 对含换行作者名抛错后，整个事务回滚，公开 revision 不变，最新版本仍为 `draft/inReview`。

## 3. 备份与恢复演练

- 备份：`pg_dump -Fc` + 媒体卷 tar + manifest + SHA-256；
- 恢复目标：独立 project `docia-restore`、全新 PostgreSQL/媒体卷、不同端口；
- 恢复脚本校验所有 SHA-256；
- 恢复前拒绝非空 schema/媒体卷；
- 最终备份源公开 revision 96，目录 `infra/backups/20261204T151219Z-docia-poc`
  （manifest 明确记录 `app_tree=dirty-uncommitted` 与 CMS 镜像 ID）；
- 恢复后公开 revision 96，6 在职/6 校友/34 论文/3 方向/8 新闻/2 荣誉完全一致；
- 恢复媒体卷包含集成测试上传的私有 PNG（68 bytes 各）；
- 恢复项目 CMS 健康，管理后台和公开 API 可用；
- manifest 记录 PostgreSQL 镜像 digest `sha256:f9cf3e1f…d07d73`。

实测耗时（本机）：数据库+媒体恢复到全新卷约 14 秒，恢复 CMS 健康约 20 秒，远小于计划的 RTO 4 小时。该数字只代表本机演练，不是生产 SLA。

## 4. 仍需生产评审的事项

- 正式域名/Nginx/TLS/同源 cookie/CSRF 生产配置；
- 生产服务器、数据库、媒体卷的实际资源和监控；
- 加密异机备份、保留策略和密钥管理；
- MFA/学校 SSO、限流、登录审计；
- 1000 篇论文/200 人/1000 新闻、20 并发的 p95 ≤ 500ms 压测；
- 负责人批准的切换与回滚演练；
- 正式许可签署与依赖安全公告持续监控（当前 audit 为 0）；
- 60 秒刷新之外是否需要 SSR/SEO 独立详情页。

以上未完成项不影响本地/staging 功能验证，但阻止生产切换。
