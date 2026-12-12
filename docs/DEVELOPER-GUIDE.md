# DOCIA 网站开发者指南

访客端入口为 `src/app.tsx`，页面位于 `src/pages/`，共用组件位于 `src/components/`，
共享数据类型与快照客户端位于 `src/data/`。Vite 将 React 应用打包为 `dist/app.js`。
动态 Web 镜像从源码构建应用，访客端读取 Next.js 和 Payload CMS 提供的 PostgreSQL 公开快照。
文件预览使用构建生成的本地内容，`dist/` 已加入 Git 忽略规则。

## 1. 架构

```text
content/ + config/presentation.yaml
        │
        ├─ scripts/lib/content.js        读取、规范化、校验、建立索引
        │    ├─ scripts/loaders/yaml.js
        │    ├─ scripts/loaders/markdown.js
        │    └─ scripts/loaders/bibtex.js
        │
        ├─ scripts/adapters/legacy-config.js   生成旧前端兼容数据
        │
        └─ scripts/lib/builder.js              生成完整 dist/
             ├─ index.html（SEO/JSON-LD/noscript）
             ├─ site.config.js（AUTO-GENERATED）
             ├─ site.webmanifest / robots.txt / sitemap.xml
             ├─ app.js（Vite 打包 React 访客端）
             └─ CSS、运行时配置、前端资源和被引用的内容图片
```

- **内容来源**：静态模式读取 `content/` 与 `assets/`，动态模式读取发布后的数据库快照。
- **唯一前端源码**：`src/`。`dist/` 是生成物，不手改。
- **兼容层**：React 页面、站内搜索和双语模块共用 `site` 数据结构。文件内容适配器和 CMS
  公开快照分别从各自的数据源生成这个结构。
- **筛选与统计**：`src/features/publications/filters.ts` 从公开论文生成年份、作者、研究方向
  和类型选项并执行筛选。同目录的 `statistics.ts` 生成年度堆叠柱状图与无障碍表格。
- **研究实验**：`src/features/experiments/` 下的 `experiment.ts`（网络负载均衡）、
  `experiment-distributed.ts`（分布式梯度下降）和 `experiment-optimizer.ts`（梯度下降、动量和 Nesterov）各自导出
  `render*` 与 `mount*`，由研究方向 Markdown 的 `demo:` 字段选择挂载。三者共用
  `.research-demo` 外壳（`demo-head`、`demo-toolbar`、`demo-visual`、`demo-stats`），
  新实验应复用这些类，避免再出现一套独立样式。
- **表现层配置**：配色、导航、页面标题、首屏、SEO 文案、交互实验默认参数在
  `config/presentation.yaml`。它们不是日常内容，因此不放在 `content/site.yaml`。

## 2. 数据流

`loadContent({ report, today })` 返回：

```js
{
  site, presentation, home,
  people, publications, research, news, honors, gallery, recruitment,
  indexes: {
    publicationsByMember,
    publicationsByResearch,
    honorsByMember
  },
  public: { people, publications, research, news, honors, gallery }
}
```

- `people`/`publications` 等是“全部记录”，包含草稿；`public` 是过滤后的公开记录。
- 公开过滤在索引和适配器之前完成：草稿、未来日期新闻不会进入 `public`，也不会进入
  首页、搜索、`site.config.js` 或媒体复制。
- 论文来自所有 `content/publications/**/*.bib`；metadata 是 `content/publications/metadata/*.yaml`。
- 关联只在 metadata 中声明，反向索引用 Map 建立；研究方向和成员页不重复存论文列表。
- `research.paper` 是适配兼容字段：取该方向关联论文中排序后的第一篇。

### 稳定 ID 与排序

- 成员/研究方向/新闻/荣誉/相册 ID = 文件名（新闻含日期前缀）。
- 论文 ID = BibTeX 引用键，保持原大小写。
- 通用排序：显式 `order` 小的在前；缺省 `order` 排在显式之后；同序按 ID 稳定排序。
- 论文：年份降序 → metadata `order` → 引用键。
- 新闻/荣誉/相册：日期降序 → `order` → ID。
- 成员按 `order` → ID；公开页面再按 `role` 分组（faculty → PI，其余 → Students）。

## 3. 内容格式

字段的机器可读定义在 `schemas/*.schema.json`，面向人的说明在
`docs/USER-GUIDE.md` 和 `templates/`。

- 短文本：`{ en, zh }`；`en` 必填，`zh` 缺失时警告并回退英文。
- 长正文：Markdown 中 `## English` / `## 中文` 两个标题节点；中文缺失回退英文并警告。
- 日期：带引号的 `"YYYY-MM-DD"`；年份是整数。
- 外部链接：`http://` 或 `https://`；不写空链接字段。
- 图片路径：相对 `assets/<type>/`，构建时校验存在性及目录约定。
- 未知字段会报错并给出拼写建议（避免字段名写错被静默忽略）。
- 新闻文件名日期必须等于 front matter `date`。
- `graduation_year` 不得早于 `start_year`。
- 公开记录不能引用草稿记录。

## 4. BibTeX

实现：`scripts/loaders/bibtex.js`，依赖 `@retorquere/bibtex-parser@14.0.8`。

- 在 Node 中必须 `initSync` + 显式 wasm 路径；该包的 `init()` 走 `fetch`，在 Node 会失败。
  解析代码用：

  ```js
  initSync({ module: await readFile(fileURLToPath(import.meta.resolve(
    '@retorquere/bibtex-parser/bibtex_parser_bg.wasm'
  ))) });
  ```

- `fieldMode` 对 `title/journal/booktitle/...` 使用 `literal`：保留题目大小写，同时把
  LaTeX 重音转成 Unicode。`verbatim` 会保留 `{}` 和 LaTeX，不适合直接展示。
- 支持 `@article`、`@inproceedings`、`@misc`、`@techreport`、`@string`、`#` 拼接、多行字段、
  保护大小写、BibTeX 姓名。作者归一化为 Oxford 风格字符串。
- 重复引用键报错；同一 DOI 不同引用键给出警告；不认识的 entry 类型警告但不静默丢弃。
- `unsupported: 'throw'` 让无法处理的 TeX 结构显式失败，而不是悄悄丢失。
- **P0 不提供前端“复制 BibTeX”按钮**（P1）；因此暂不需要展开宏的独立复制逻辑。

## 5. 校验与错误级别

`npm run validate:content` 只读，不写文件；有 Error 时退出码 1 并打印中文报告：
`文件 · 记录 · 字段 · 修复建议`。

- **Error（阻止构建）**：YAML/JSON 语法、必填缺失、类型错误、重复 ID/引用键、枚举非法、
  引用不存在、公开记录引用草稿、显式图片不存在、毕业年份早于入学、新闻日期非法或与
  文件名不一致、未知字段。
- **Warning（不阻止）**：中文缺失回退英文、同 DOI 不同引用键、未来日期新闻暂不展示、
  相册照片缺少 alt、成员照片有多个候选、P1 字段/项目目录被忽略。
- **Normal**：无照片显示默认头像、可选空字段隐藏。

当前诊断实现：YAML 语法/重复 key 会带行号（`scripts/loaders/yaml.js` 的 `lineFromOffset`）；
schema 错误会给出字段路径、问题说明和“修复”建议（`scripts/lib/report.js` 的
`describeSchemaErrors()`）；`validate:content` 结束时会打印错误/警告总数。新增校验时请沿用
同一结构，避免只返回一句无法定位的错误。

## 6. 构建与确定性

`npm run build` 流程：

1. 加载并校验内容；有 Error 直接退出，**不触碰现有 `dist/`**；
2. 在 `.build-tmp/dist` 构建：复制 `src/` 前端资源、复制被引用的图片、生成 HTML/配置/SEO 文件；
3. 原子替换 `dist/`（旧目录先备份，失败时恢复）；
4. 输出统计。

确定性约定：

- 不写入构建时间、随机 ID 或本机路径；
- JSON/YAML/HTML 输出使用固定顺序和固定缩进；
- 同样的内容、依赖和模板应生成逐字节相同的 `dist/`。
- `dist/site.config.js` 带 `AUTO-GENERATED — DO NOT EDIT` 头，指向 `content/`。
- `sitemap.xml` 不写 `lastmod`，避免使用构建时间或伪造内容日期。

## 7. 与旧前端的兼容层

`scripts/adapters/legacy-config.js` 输出旧 `site` 对象，键与原 `dist/site.config.js` 一致，
新增 `site.home` 控制首页区块。当前迁移后兼容数据的主要差异：

- `publications[].selected`：新增字段，首页据此筛选精选论文；
- `publications[].kind` / `research` / `members` / `authorList`：论文筛选用结构化字段。
  `kind` 是 BibTeX 类型，`research` 是研究方向 ID 数组，`members` 是本站成员 ID
  （metadata 显式声明与作者匹配结果的并集），`authorList` 按 BibTeX 顺序给出
  `{name, member?}`；`member` 通过“姓 + 名首字母”与全部人物（含校友）匹配，重名时不猜。
  显式 metadata 优先；这是对需求 §5.4.2 的临时偏差（用户决定保留），补齐 `members` 后可移除。
- `people[].name` / `alumni[].name`：使用 `{en, zh}` 双语对象，由 `src/i18n.ts` 的 `pick()` 读取。

访客端页面行为：

- 姓名在 `initials()` / `escapeHtml()` 之前先 `pick()`；
- 首页根据 `site.home` 的开关/条数渲染：research、selected_publications、moments；
- 交互实验不再由首页控制：`research[].demo` 决定研究方向详情页挂载哪个实验，
  `#/simulation` 旧链接会重定向到 `#/research/multi-agent-control`；
- 研究方向列表每张卡片（`.research-cell`）下方按 `demo` 渲染 `.card-demo-link[data-demo-jump]`，
  点击后先导航到详情页，再由 `pendingDemo` 在渲染完成后的 rAF 中调用同一个 `scrollToDemo()`；
- 研究方向详情页顶部渲染「跳到交互实验」按钮（`data-scroll-to="demo"`），点击后平滑滚动
  到实验区并把焦点移到实验标题；入口只在存在 `demo` 时出现，且不修改 `location.hash`；
- 精选论文在存在 `selected` 字段时只取 `selected: true`；没有该字段时保持旧行为（全部）；
- Publications 顶部先渲染 `renderPublicationStats()` 的年度统计，再渲染筛选条；
  统计始终基于全部论文，不随筛选变化；
- Publications 筛选用 `buildPublicationFacets()` 生成四个下拉框。React 更新列表、结果计数
  和空状态。语言切换保留筛选，打开单篇论文深链接时清空筛选以便定位目标。

`src/features/search/` 通过 `src/data/record-links.ts` 的 `recordHref()` 生成稳定 ID 深链接（如
`#/people/person-jie-lu`）；记录缺少 `id` 会显式失败。旧数组索引链接（`#/people/person-0`）
只在静态旧快照中作为受控兼容别名处理（`allowIndexAlias: true`），动态 API 快照不做位置猜测。

## 8. 生成文件

- `dist/index.html`：`src/index.html` 模板 + 内容生成的 `<head>` SEO/分享卡片/JSON-LD、
  noscript 静态摘要、品牌名/学校名。
- `dist/app.js`：Vite 构建的 React 访客端入口。
- `dist/site.config.js`：静态模式的站点数据。
- `dist/runtime-config.js`：运行时内容来源配置，由动态 Web 镜像设为同源 API。
- `dist/site.webmanifest`：名称、语言、主题色、图标。
- `dist/robots.txt`：sitemap 地址。
- `dist/sitemap.xml`：中英文入口 + hreflang。
- `dist/style.css` 和图片等静态资源从 `src/` 和 `assets/` 复制。

## 9. 命令

本地使用 Node.js 26.15.0 LTS 和 npm 12.2.3。使用 nvm 时，可在仓库根目录运行 `nvm use` 选择 CI 同用的
`.nvmrc` 版本。根目录的 `package-lock.json` 锁定访客端和内容构建依赖，
`server/package-lock.json` 锁定 CMS 依赖。

```bash
npm ci
npm run typecheck
npm run validate:content
npm run build:content   # 只生成 dist/site.config.js
npm run build           # 完整 dist/
npm run dev             # 构建 + 本地预览 + 监听重建
npm test
```

`npm run dev` 使用 Vite 构建，监听源码并重建。使用 Node 内置 HTTP 服务预览，默认
`127.0.0.1:8000`。

要通过同源代理联调本地 CMS，先启动 CMS 并构建访客端，再运行以下命令：

```bash
DOCIA_POC_DYNAMIC=1 CMS_URL=http://127.0.0.1:3000 npm run preview:poc
```

默认访问 `http://127.0.0.1:8088`。代理会将 `/admin` 和 `/api/` 转给
`CMS_URL`，并提供启用同源公开 API 的运行时配置。

### 重新生成首页地形图

实验区的地形图和下降轨迹由 Python 工具生成，图像作为静态素材复制，轨迹由 Vite 打包进访客端：

```bash
python3 -m venv .venv
.venv/bin/pip install numpy pillow contourpy
.venv/bin/python tools/render-landscape.py
npm run build
```

生成文件是 `src/assets/landscape.webp` 和 `src/features/experiments/descent.ts`。

## 10. 扩展指引

- 新内容类型：先加 `schemas/<type>.schema.json`，再在 `content.js` 中加载/校验/排序，
  然后在适配器中决定是否映射到旧前端；不要直接在页面里解析文件。
- 新图片目录：在 `content.js` 校验路径，在 `collectMedia()` 加入复制规则。
- 新首页区块：在 `home.yaml` 增加开关和条数，由首页组件读取 `site.home`，并同步文档。
- 新研究实验：在 `src/features/experiments/` 添加 TypeScript 模块（导出 render/mount），在
  `schemas/research.schema.json` 的 `demo` 枚举与 `src/pages/HomeResearchPages.tsx` 注册类型，
  再在研究方向的 front matter 写 `demo: <name>`。
- 新增字段：更新 schema、模板、用户手册；如果是展示字段，再改适配器。
- 新增论文筛选维度：由静态适配器和 CMS 公开快照输出所需字段，再扩展
  `src/features/publications/filters.ts` 以及论文页面组件，并同步双语文案和测试。
- 界面文案保存在 `src/i18n.ts`，可发布内容分别通过 CMS 或静态内容文件维护。
- **不要**在 `dist/` 手改；下一次构建会覆盖。

## 11. 已知限制（P0 未做）

- 前端仍是单页 hash 路由，未拆成 `src/pages/components/layouts` 组件树（P1）。
- 稳定 ID 搜索深链接已完成；旧数组索引链接仅对静态旧快照兼容，动态快照必须使用稳定 ID。
  右上角关闭按钮的残留样式由搜索模块的关闭流程同步清理。
- 首页不自动展示新闻、不自动选择精选论文（P1）。
- 研究方向详情页最多挂一个交互实验；新增实验需要同时扩展 schema 枚举与 `app.js`。
- 论文列表已支持按年份、作者、研究方向、类型筛选；BibTeX/引用复制仍未做（P1）。
- 荣誉已有 2 条记录、相册为 0 张照片；页面代码保留，添加记录后重新构建即可显示。
- 项目页、Issue 表单、更多 SEO 尚未实施。独立 CMS 的开发方式见 [server/README.md](../server/README.md)。
- 当前发布与回滚见 [动态站运维手册](DYNAMIC-SITE.md)。

## 12. 动态化迁移 Phase 1–3（本地/staging）

本节对应 2026-12-04 的动态网站计划，与上文已经完成的“静态内容模块化 P0”不是同一阶段。
真实基线和 G0 未闭环项见 [poc/baseline.md](poc/baseline.md) 与 [poc/g0.md](poc/g0.md)。

### 12.1 前端内容入口

- `src/data/content-store.ts` 保存当前公开快照。页面、搜索和实验使用同一份数据。
- `src/data/content-client.ts` 在页面初始化前验证 `{schemaVersion, revision, data}`。动态模式使用 Public API 的兼容 DTO。
- 构建生成 `dist/runtime-config.js`。默认留空以读取静态数据，动态 Web 镜像和同源预览代理将值设为 `/api/v1/public`。
- 一旦配置 API，网络错误、HTTP 错误或契约错误都会显示中英文错误和重试按钮，**不会静默回退到 `dist/site.config.js`**。该文件也不允许放数据库凭据、管理员 token 或私密配置。
- 实验模块在 render/mount 时读取当前快照，以便等待异步内容加载。

动态模式已实现 60 秒 revision 轮询、窗口 focus 立即检查、搜索缓存失效、持久 ID 深链接和活动实验的延迟更新提示。内容更新不会触发前端 build；管理员发布后，新请求即读取新 revision。

历史动态化验收范围见 [poc/phase-1-3-report.md](poc/phase-1-3-report.md)。

### 12.2 隔离边界

`server/`、`shared/` 和 `infra/` 分别存放 CMS、公开 API 契约和容器部署配置。
`tools/deploy-dynamic.sh` 会执行数据库迁移，并在数据库为空时导入本地素材。数据库、媒体卷、真实 `.env` 和备份
不得放在 `dist/`、公开 Webroot 或 Git 中。部署、备份与恢复见 [动态站运维手册](DYNAMIC-SITE.md)。
