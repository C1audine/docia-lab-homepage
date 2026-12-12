# 动态网站迁移 Phase 0：真实基线

- 审计日期：2026-12-04
- 仓库：`C1audine/docia-lab-homepage`
- 分支：`main`（`git pull --ff-only origin main` 返回 `Already up to date`）
- 实际 HEAD：`0f3cd5648f656d6d6dc927c80ba4bb6ce782b6bb`
- 提交标题：`Unify Latin typography across the two language versions`
- 实施边界：依据本轮用户要求只开始计划书 Phase 0 的隔离 PoC；不执行生产部署、全量导入或数据库切换。

## 1. 仓库与运行环境

| 项目 | 实测结果 |
| --- | --- |
| 跟踪文件 | 149 个（`git ls-files`）；README 中的 148 已过时 |
| 已跟踪 `dist/` 文件 | 24 个 |
| 分支 | 本地/远端 `main`、本地/远端 `modularization-p0` |
| Node | v26.13.1 |
| npm | 11.20.0 |
| Docker / Compose | 未安装 |
| `psql` / `pg_dump` | 未安装 |
| 生产服务器、资源、实际部署版本 | 本轮未访问，仍未知 |
| 生产数据库、媒体卷、备份状态 | 尚无动态化生产实例；服务器侧情况未核实 |

本机 npm 默认缓存目录存在权限问题， registry 查询使用 `npm_config_cache=/tmp/docia-npm-cache`，没有使用 `sudo` 或修改用户目录权限。

## 2. 修改前验证命令与结果

以下命令先在干净 HEAD 上执行：

```bash
npm test
npm run validate:content
npm run build
```

| 检查 | 结果 |
| --- | --- |
| Node 测试 | 55/55 通过，0 失败 |
| 内容校验 | 0 错误，11 个既有警告 |
| 完整构建 | 成功，生成 24 个文件 |
| 构建后 Git 状态 | 无变更，说明生成结果与该提交中的 `dist/` 一致 |
| 数据库/API/权限/备份测试 | 修改前不存在 |
| 浏览器自动化测试 | 修改前不存在独立 E2E 套件 |

公开内容计数：成员 12（6 在组、6 校友）、论文 34、研究方向 3、新闻 8、荣誉 2、相册照片 0。招生内容仍为草稿，不进入公开数据。

11 个警告不静默修复：8 位成员缺中文名，3 位校友缺毕业年份。它们需要内容负责人确认，不能由程序编造。

## 3. 修改前架构事实

1. `scripts/lib/content.js` 从 YAML、Markdown、BibTeX 和 `config/presentation.yaml` 建立内容模型，执行校验、公开过滤、排序和反向索引。
2. `scripts/adapters/legacy-config.js` 的 `toLegacySite()` 生成旧前端兼容对象，`scripts/lib/builder.js` 将其序列化为 `dist/site.config.js`。
3. 修改前的 `src/app.js`、`src/search.js`、`src/experiment.js` 都直接导入 `site.config.js`，因此公开内容是构建期数据，而非运行时数据库数据。
4. 搜索、论文筛选和年度统计在浏览器中基于同一 `site` 对象运行；三个交互实验由研究方向挂载，算法不属于内容数据。
5. 当前根 `package.json` 没有 CMS、数据库或后端依赖；现有部署脚本只发布静态 `dist/`。
6. 旧适配器仍保留“名首字母 + 姓”的作者匹配。静态兼容测试覆盖该行为，但数据库 PoC 只能保存明确审核的作者—成员关系，不能把启发式候选当成事实。
7. 搜索仍使用数组位置深链接，且搜索索引只按语言缓存。稳定 ID 深链接与在线刷新时的缓存失效属于 Phase 2，不在本轮假装完成。

## 4. PoC 选择的三条真实记录

最小闭环使用现有内容，而不是虚构学术数据：

- 成员：`content/people/jie-lu.yaml`（稳定 ID `jie-lu`）
- 论文：BibTeX citation key `stochastic` 及 `content/publications/metadata/stochastic.yaml`
- 新闻：`content/news/2023-01-01-stochastic-paper.md`

`stochastic` 的作者顺序为 C. Qiu、S. Zhu、Z. Ou、J. Lu。PoC 只把第四作者明确关联到 `jie-lu`，其余作者保留为有序外部作者；不持久化旧适配器对其他成员的启发式猜测。

## 5. 前端 Phase 0 改造验证（真实 CMS 联调前）

新增运行时内容客户端后，当时的根测试为 62/62 通过，构建成功并生成 27 个文件（完成 Phase 1–3 后根测试为 70/70、构建为 29 个文件）。临时静态服务器上的浏览器检查通过：

- 首页、导航和既有公开内容正常；
- 搜索 `Stochastic` 能返回对应论文；
- `#/research/multi-agent-control` 的网络实验正常挂载；
- 将 `runtime-config.js` 指向不可用的 `/api/v1/public` 后，页面显示中英文加载错误和重试按钮，且没有显示静态论文作为回退；
- 恢复空 API 配置后，原静态首页恢复。

另用只读的本地 HTTP 夹具提供真实 `toLegacySite()` 聚合数据（不是 CMS/数据库）：浏览器从 `/api/v1/public/site` 成功安装 revision `poc-fixture-1`，
读取到 6 位在组成员、34 篇论文和 8 条新闻；同一快照上的 `Stochastic` 搜索和 8 节点网络实验均通过。
夹具服务已在验证后停止。

上述只证明兼容启动、DTO 消费和失败语义，不证明数据库、权限或真实发布闭环。G0 状态见 [g0.md](g0.md)。
