# DOCIA 网站更新计划（v2.2 执行版）

> 依据：`DOCIA_Website_Modularization_Requirements` v1.0
> 代码基线：`main` @ `2a6cdfb`（复核时与 `origin/main` 一致）
> 修订日期：2026-11-29
> 文档状态：本轮执行记录 + 后续建议
> 范围调整：按用户 2026-11-29 决定，**M1 数据契约/关联整体暂不执行**，首页新增开关保持关闭，
> 只做代码与文档可完成项；同日追加：删除姓名启发式与站内 PDF 占位（v2.1），随后又按用户
> 决定**恢复姓名启发式运行**（v2.2，metadata 显式优先），站内 PDF 占位保持删除（见 §3.7）。

---

## 0. 一页结论

**本轮已经把“不依赖实验室素材/服务器权限”的 P0 收尾项做完；P0 仍不能按 DoD 签收。**

| 判断项 | 本轮结果 |
| --- | --- |
| 搜索关闭缺陷（P0-13） | 已修：`closeSearch()` 内同步清理；浏览器实测 X/Esc/背景三条路径均清 body class、滚动锁、`aria-expanded`，焦点回搜索按钮 |
| 错误诊断（P0-03） | 已改：YAML 语法/重复 key 带行号；schema 错误带字段、说明、修复建议；校验 CLI 输出总数 |
| `research.summary` 可选（P0-04） | 已改：schema/loader/模板/页面回退一致 |
| 文档真相（P0-05/06/07） | 已刷新 README、USER-GUIDE、MIGRATION-REPORT、DEVELOPER-GUIDE、DEPLOYMENT；USER-GUIDE 补齐 8 类场景（文字版，截图仍缺） |
| 模板与 schema（P0-08） | 已补 person/alumni/honor/gallery/publication-metadata 的可选字段 |
| 发布可追溯（P0-09 代码侧） | 已加 `main` 限制、`npm test`、`dist/version.json`、部署标记写 commit/时间；**未实际发布** |
| 测试与构建 | `npm test` 55 项通过；`validate:content` 0 error / 11 warning；`build` 生成 24 文件 |
| 姓名启发式（v2.1 删 → v2.2 恢复） | **恢复运行**：metadata 显式优先、重名不猜；论文筛选“成员”选项为全部 12 人。为对需求 §5.4.2 的临时偏差，补齐 metadata 后移除 |
| 站内 PDF 占位（v2.1 删，保持） | **已删除**：`assets/documents/` 占位目录移除；`links.pdf` 仍仅接受外部 URL |
| P0 是否可宣布完成 | **否**。按 §12.4 DoD 仍为 2 满足 / 3 部分 / 2 未满足；缺发布/回滚演练、真实相册、非技术维护者演练 |
| 本轮取消/暂缓 | M1 关联/索引/首页新展示区不做；11 条 warning 待内容确认 |
| 下一步 | 实验室确认内容与发布权限后，执行“未闭环 P0”清单；P1/P2 另行立项 |

---

## 1. 范围与决定

### 1.1 用户决定（2026-11-29）

第一轮决定（收尾范围）：

> “那按照你说的先收尾，然后数据契约与关联就先不用执行，开关也先关闭，PDF 跟名字启发式关联也可以取消。”

随后确认：

1. 名字启发式当时选择保留现状、取消改造；
2. **本轮范围：代码 + 文档可完成项**（不做全量 P0；内容确认、真实素材、生产发布/回滚演练留待实验室）。

第二轮追加决定（同日晚，删除改造）：

> “你把站内 PDF 的模块和姓名启发式的模块给删除吧，这两个改造感觉暂时也没有用，
> 然后完成后再用 computer use 检查一下，如果检查通过的话，提交到 GitHub 仓库中”

第三轮追加决定（同日晚，恢复启发式）——用户发现删除后论文筛选“成员”选项只剩 Jie Lu：

> “这个意思是 publication 中的成员如果没有的话，那按照筛选项也没有了吗？
> 如果没有的话，按照之前的版本，先把所有可能的人，都作为可筛选的对象”

执行：删除姓名启发式并提交后，按第三轮决定将其恢复运行（站内 PDF 占位保持删除），
浏览器检查通过后再次提交推送。

### 1.2 本轮做 / 不做

| 事项 | 状态 |
| --- | --- |
| P0-13 搜索关闭修复 + 浏览器复测 | 已做 |
| P0-03 错误诊断（行号/字段/修复建议） | 已做 |
| P0-04 `research.summary` 可选 | 已做 |
| P0-05 README 与实现一致 | 已做 |
| P0-06 MIGRATION-REPORT 刷新 | 已做（历史段落保留，顶部加复测更新） |
| P0-07 USER-GUIDE 8 场景 | 已做文字版；截图未补 |
| P0-08 模板与 schema 对齐 | 已做 |
| P0-09 发布版本标识/ref 限制 | 代码侧已做；未实操发布 |
| P0-10 仓库卫生 | 部分：文档/链接/旧分支说明；LICENSE、tag、PR 模板未做 |
| P0-01 姓名启发式成员关联 | **恢复运行（v2.2）**：metadata 显式优先、重名不猜；筛选成员选项恢复为全部 12 人 |
| P0-02 站内 PDF 占位 | **已删除（v2.1，保持）**：`assets/documents/` 移除；`links.pdf` 仅外部 URL |
| P0-11 11 条 warning | 暂缓，需内容负责人确认 8 个中文名、3 个毕业年份 |
| P0-12 真实荣誉/相册 + 全量回归 | 暂缓，需素材与权限 |
| M1 数据契约与关联（索引、首页、新闻标题、角色分组） | **整体不执行** |
| M2/M3 P1 交互与前端拆分 | 不执行，留作下一轮建议 |
| 生产发布、回滚演练、GitHub PR 演练 | 不执行，需 GitHub/服务器权限 |

---

## 2. 现状基线（2026-11-29 复核）

| 指标 | 值 |
| --- | --- |
| 分支/提交 | `main` @ `2a6cdfb`；`modularization-p0` 已落后 8 个提交 |
| 跟踪文件 | 148 个 |
| `dist/` | 24 个文件；被 git 跟踪，供 Nginx 直接提供 |
| 测试 | `npm test`：55 项通过（本轮新增 4 项诊断测试） |
| 校验 | `npm run validate:content`：0 错误 / 11 警告 |
| 内容 | 成员 12（6 在职 / 6 校友）· 论文 34 · 研究方向 3 · 新闻 8 · 荣誉 2 · 相册照片 0 |
| 论文 metadata | 仅 3 篇（`constraints.yaml`、`proximal.yaml`、`stochastic.yaml`） |
| 构建 | `npm run build`：24 个文件；连续构建逐字节一致 |
| 工作区 | 本轮修改未提交；`docs/UPDATE-PLAN.md`、`test/diagnostics.test.js` 为新增未跟踪文件 |

11 条警告：

- `name.zh` 缺失（8 人）：`chenyang-qiu`、`dandan-wang`、`daokuan-zhu`、`he-wang`、`tianqi-xu`、`zhicheng-deng`、`zhihai-qu`、`zixuan-liu`；
- 校友缺 `graduation_year`（3 人）：`chenyang-qiu`、`he-wang`、`zhihai-qu`。

> 这些是内容确认项，不是代码错误；补齐前中文页英文回退、校友年份为空，属于已记录的例外。

---

## 3. 本轮已完成

### 3.1 P0-13 搜索关闭后状态残留（已修并浏览器复测）

**缺陷**：原清理只挂在 `<dialog>` 的 `close` 事件（`src/search.js` 约 331-337 行）。Chromium 158
中 `dialog.close()` 不派发 `close` 事件，点右上角 X 后 `body.search-open`、`overflow:hidden`、
`#search-toggle[aria-expanded=true]` 残留，焦点落在页面主体。

**修复**：

- `closeSearch()` 内先调用 `dialog.close()`，再同步调用 `syncClosedState()`；
- `syncClosedState()` 幂等清除 `body.search-open`、重置 `aria-expanded=false`，并把焦点恢复到
  打开前的元素；若打开时焦点在 `body`，回退到搜索按钮；
- `dialog` 的 `close` 事件也绑定 `syncClosedState` 作为兜底；
- X、Esc、点击背景、点击搜索结果、⌘K 五条路径都经过 `closeSearch()`。

**验证**（本地 `npm run dev`，Chromium）：

| 路径 | `dialog.open` | body class | overflow | aria-expanded | 焦点 |
| --- | --- | --- | --- | --- | --- |
| X 关闭 | false | 空 | visible | false | `#search-toggle` |
| Esc（键盘事件） | false | 空 | visible | false | `#search-toggle` |
| 点击背景 | false | 空 | visible | false | `#search-toggle` |

> 尚未加入 Playwright 自动化（F-08/F-09 仍属 P1 测试缺口）；本次是手工浏览器复测。

### 3.2 P0-03 错误诊断

- `scripts/loaders/yaml.js`：新增 `lineFromOffset(text, offset)`；YAML 语法错误和重复 key
  现在使用 `error.linePos`，缺失时按 `error.pos` 计算行号；
- `scripts/lib/report.js`：`describeSchemaErrors()` 返回 `{field, message, fix}`，按
  required / additionalProperties / enum / pattern / type / minimum 生成中文修复建议；
- `scripts/lib/content.js`：三个 schema 校验循环传入 `field`/`fix`；
- `scripts/validate-content.js`：结束时输出 `✓ 内容校验通过 / ✗ 内容校验未通过` 及错误/警告总数；
- 新增 `test/diagnostics.test.js` 4 项：YAML 语法行号、重复 key 行号、`research.summary`
  可省略、`links.pdf` 字段与修复提示。

### 3.3 P0-04 `research.summary` 可选

- `schemas/research.schema.json` 的 `required` 改为仅 `["title"]`；
- `scripts/lib/content.js` 对 `summary` 使用 `checkBilingual(..., { optional: true })`；
- `templates/research.md` 把 summary 标为可选；
- `src/app.js` 研究卡片/详情仅在摘要非空时输出 `<p>`，避免空段落。

### 3.4 文档刷新

- **README.md**：新增“当前版本状态（2026-11 复核）”和“我想做什么 → 改哪里”表；修正分支、
  55 项测试、24 个 dist 文件、12/34/3/8/2/0、三种部署方式与 P1 状态；
- **docs/USER-GUIDE.md**：新增 §0.1 接受邀请/登录/仓库入口、§6.1 招生 join-us、§9.1 首页
  展示区块与条数、§10.1 查看 PR 检查结果；发布流程补“上线确认并告知负责人”；修正荣誉 2 条、
  相册 0 张；
- **docs/MIGRATION-REPORT.md**：顶部加 2026-11-29 复测更新；历史段落标注“迁移完成时”；
  测试 15→55；P1 状态改“部分”；Jie Lu 中文名补“陆疌”；搜索缺陷记“已改，待回归复测”；
- **docs/DEVELOPER-GUIDE.md**：补充诊断实现说明；修正“荣誉/相册无数据”；记录搜索修复；
- **docs/DEPLOYMENT.md**：把“线上逐字节一致”改为“迁移记录称、未独立验证”；新增 §5.1
  发布记录与版本标识；Actions 说明 main-only 与 `version.json`；回滚后登记；删除重复章节。

### 3.5 P0-08 模板与 schema 对齐

- `templates/person.yaml`：补可选 `degree`、`source`、`draft`；
- `templates/person-alumni.yaml`：补可选 `draft`、`degree`；
- `templates/honor.yaml`、`templates/gallery.yaml`：补可选 `draft`；
- `templates/publication-metadata.yaml`：标注 `status` 枚举（preprint | accepted | published），
  补 `projects` 可选字段；
- `templates/research.md`：summary 标为可选。

### 3.6 P0-09 发布可追溯（仅代码侧）

- `.github/workflows/deploy.yml`：
  - 新增 **Require main branch**：`GITHUB_REF` 必须是 `refs/heads/main`，否则失败；
  - 构建前新增 `npm test`；
  - 构建后写入 `dist/version.json`（commit、ref、released_at）；
  - Record release 输出 commit/ref 与 version.json 地址；
- `tools/deploy-server.sh`：
  - 真实执行时计算 `RELEASE_COMMIT`（`git -C "$ROOT" rev-parse --short HEAD`）和
    `RELEASE_AT`；
  - `<WEBROOT>.deployed` 从空 `touch` 改为写入 `commit=...` / `released_at=...`；
- `tools/deploy-remote.sh`：计算本地 commit/时间，通过 `ASSIGNS` 传给远端脚本。

**已验证**：`bash -n` 两个部署脚本通过；`deploy-server.sh --help` 通过；
`DRY_RUN=1 WEBROOT=site ./tools/deploy-server.sh` 通过；`deploy-remote.sh --dry-run`
在没有 `--host` 时按预期报错。

> 未做：真实生产发布、GitHub Actions 运行、回滚演练；因此 AC-15/AC-16 不能算通过。

### 3.7 姓名启发式删除又恢复 + 站内 PDF 占位删除（v2.1/v2.2）

按用户两次追加决定执行，最终状态以 v2.2 为准：

#### 姓名启发式（迁移期临时实现）——最终状态：恢复运行

- v2.1 曾删除 `scripts/adapters/legacy-config.js` 的 `buildMemberIndex` / `matchMember` /
  `personNameKey` / `authorNameKey` / `normalizeNameTokens` 五个函数，`members` 只输出
  metadata 显式列表；v2.2 按用户决定整体恢复（`git restore` 自 4878db1）；
- 恢复后行为（即迁移期一贯行为）：`members` = metadata 显式声明 ∪ 作者姓名匹配
  （“姓 + 名首字母”，覆盖全部公开成员含校友，重名不猜、显式优先）；论文筛选“成员”
  选项恢复为全部 12 人，“合作者”选项为未匹配到成员的作者名；
- `test/content.test.js` 两处测试随代码一并恢复（“覆盖全部 12 人”与“同名歧义不猜”）；
- 与需求 §5.4.2“不得仅按姓名自动认定”的偏差为用户明知的临时决定，已记录在
  DEVELOPER-GUIDE/MIGRATION-REPORT；补齐 34 篇论文的 metadata `members` 后可移除启发式。

#### 站内 PDF 占位——保持删除

- 删除 `assets/documents/`（仅 `.gitkeep`，无真实文件、构建不引用）；
- `assets/README.md` 移除对应目录行；
- `links.pdf` 字段与 schema `^(https?://)` 约束保留：论文 PDF 一律外链（出版社/预印本）。

---

## 4. 明确取消或暂缓

| 项 | 处置 | 说明 |
| --- | --- | --- |
| P0-01 姓名启发式成员关联 | **恢复运行** | v2.2 追加决定；显式 metadata 优先、重名不猜；论文筛选成员选项为全部 12 人；补齐 metadata 后可移除 |
| P0-02 站内 PDF 占位 | **已删除** | v2.1 决定并保持；`assets/documents/` 移除；`links.pdf` 仍只接受 http(s)；论文 PDF 一律外链 |
| M1-01 反向索引 | 暂缓 | `content.js` 已生成 indexes，但适配器不输出；研究详情仍只显示第一篇 |
| M1-02 首页 latest_news/people/join_us | 暂缓 | `home.yaml`/schema 不接受新键；开关保持现状，不新增 |
| M1-03 关联数据补全 | 暂缓 | 论文 research 关联仍 3 篇；新闻/荣誉关联不展示 |
| M1-05 新闻标题/成员角色分组 | 暂缓 | 新闻页只显示正文；postdoc/staff/visitor 仍归入 Students |
| M2/M3 P1 | 暂缓 | BibTeX 复制、稳定深链接、关联展示、前端拆分均未做 |
| P0-11 11 条 warning | 暂缓 | 需 8 个中文名、3 个毕业年份确认 |
| P0-12 真实相册/荣誉 | 暂缓 | 需素材授权；当前荣誉 2 条、相册 0 张 |
| 生产发布/回滚/GitHub 演练 | 暂缓 | 需 GitHub 与服务器权限；不能写成“已自动发布” |

---

## 5. 仍未闭环的 P0 / 外部依赖

| 项 | 现状 | 需要谁/什么 | 验收 |
| --- | --- | --- | --- |
| 11 条 warning | 8 个中文名 + 3 个毕业年份缺失 | 内容负责人确认 | 补齐或逐条写例外，warning 下降/有理由 |
| 真实荣誉与相册（AC-08） | 荣誉 2 条、相册 0 张 | 实验室素材与授权 | 至少 1 条荣誉 + 1 张相册通过网页 PR 上线并可在搜索找到 |
| 发布版本可核对（AC-15） | `version.json`/marker 代码已加，未发布 | GitHub Secrets、生产 SSH 权限 | 发布后 `https://<域名>/version.json` 可访问，commit 与发布记录一致 |
| 回滚演练（AC-16） | 文档有两条路径，未演练 | 测试环境/备份目录 | 模拟错误版本后恢复上一成功 `dist/`，页面恢复 |
| 非技术维护者演练（AC-13） | 手册已补文字，无截图/无真人演练 | 1 名非技术维护者 + GitHub 写权限 | 只用 GitHub 网页完成一次新闻/成员更新并通过检查 |
| 全量回归（P0-12） | 本轮只做搜索手工复测 | 浏览器/移动端/视觉基线 | §12.2 的 16 个模块通过或差异批准 |
| 仓库治理 | 旧分支、无 tag、无 LICENSE/PR 模板 | 管理员 | 归档旧分支、打 tag、补 LICENSE/PR 模板 |

---

## 6. AC-01～AC-18 状态

| AC | 状态 | 证据/缺口 |
| --- | --- | --- |
| AC-01 新增成员自动分类 | 已具备，待演练 | 内容层/分类逻辑在；本轮未新增真实成员 |
| AC-02 修改成员同步引用 | 已具备 | 成员 ID 为文件名，引用按 ID；未做全页面人工核对 |
| AC-03 毕业移入 Alumni | 已具备 | `status: alumni` + `graduation_year`；3 位校友年份待补 |
| AC-04 普通论文导入 | 已具备 | `.bib` 为权威源；34 篇自动显示 |
| AC-05 论文 metadata | 已具备 | 精选 2 篇、成员/方向关联只覆盖 3 个 metadata 文件 |
| AC-06 复杂 BibTeX | 部分 | 已有 @string/#/重音/大小写测试；缺嵌套括号等极端 fixture，不支持时明确报错 |
| AC-07 新增新闻 | 已具备 | 双语 Markdown、日期排序；新闻标题当前不进页面/搜索 |
| AC-08 新增荣誉/相册 | 部分 | 荣誉 2 条可用；相册 0 张，未用真实数据验收 |
| AC-09 内容错误可定位 | 部分达到 | 行号/字段/修复建议已补；缺全类别（图片、重复 key、YAML）端到端演练 |
| AC-10 可选字段/语言回退 | 已具备 | 缺照片/主页隐藏；`name.zh` 缺失英文回退（11 warning） |
| AC-11 草稿/未来新闻不发布 | 已具备 | schema/loader/搜索过滤；未来日期 warning |
| AC-12 干净检出构建 | 已具备 | `git archive` + `npm ci` + validate + build 可复现 |
| AC-13 非技术维护者网页更新 | 未演练 | 手册已补 8 场景；无截图/无真人走通 |
| AC-14 失败发布不覆盖线上 | 部分 | 构建失败不覆盖 dist；发布流程未实操 |
| AC-15 正常发布可核对版本 | 部分 | main guard、`version.json`、marker 已加；未发布 |
| AC-16 回滚 | 未验证 | 文档有恢复备份/revert 两条；无演练记录 |
| AC-17 权威数据源 | 基本满足 | 内容在 `content/`；`config/presentation.yaml` 仍是导航/配色/SEO 文案的例外 |
| AC-18 迁移完整性 | 部分 | 迁移报告已刷新；相册/荣誉/合作者等例外仍需负责人确认 |

### 6.1 DoD 7 条

| DoD | 状态 | 说明 |
| --- | --- | --- |
| ① 内容与手工 JS 配置分离 | 满足 | `content/` → 构建 → 兼容 `site.config.js` |
| ② 真实内容完成迁移并确认 | 部分 | 旧站数据保留；11 warning、荣誉/相册/作者映射待确认 |
| ③ 非技术维护者可依手册编辑 | 部分 | 手册已补 8 场景；缺截图与真人演练 |
| ④ 解析/校验/生成/构建可重复 | 满足 | 55 tests、0 error/11 warning、24 文件可复现 |
| ⑤ PR 检查/审核/发布/回滚可用 | 未满足 | PR 检查可用；发布/回滚未演练，版本标识仅代码侧 |
| ⑥ 现有页面/交互/部署未退化 | 部分 | 搜索修复已复测；全量回归未做 |
| ⑦ README/开发指南/部署指南一致 | 基本满足 | 已刷新；仍缺 LICENSE/PR 模板等仓库卫生 |

**结论：2 满足 / 3 部分 / 2 未满足，P0 不能签收。**

### 6.2 §13 交付清单

| 交付 | 状态 |
| --- | --- |
| 内容目录、媒体目录 | 已有 |
| 模板 | 已有，本轮补齐可选字段 |
| 字段规范 | 已有（schema + 开发指南），本轮补诊断说明 |
| 解析/构建脚本 | 已有 |
| 校验脚本 | 已有，本轮改进行号/字段/修复建议 |
| CI + 部署流程 | CI 可用；部署流程有手动入口与 main 限制，未实操 |
| 中文维护手册 | 已有，本轮补 8 场景文字；截图缺失 |
| 开发指南 | 已有，本轮补诊断/搜索修复 |
| 部署指南 | 已有，本轮补版本/发布记录；回滚未演练 |
| 迁移报告 | 已有，本轮加复测更新 |

---

## 7. 发布与回滚（代码侧已改，未实操）

### 7.1 当前可用路径

1. **手动服务器脚本**：`sudo ./tools/deploy-server.sh`（或开发机 `./tools/deploy-remote.sh --build`）；
2. **GitHub Actions 手动入口**：`deploy.yml`，输入 `deploy`，仅 `main` 可运行；
3. 回滚：恢复上一成功 `dist/` 备份，或 revert 后重新构建部署。

### 7.2 发布前检查

- `npm ci && npm run validate:content && npm test && npm run build`；
- 确认 `main` 最新提交、PR 已审核、检查通过；
- 记录当前线上版本（若已知 commit）与备份位置；
- 发布后访问 `/version.json`，确认 commit 与发布记录一致；
- 在 `docs/DEPLOYMENT.md` 的发布记录表登记；回滚后同样登记。

### 7.3 本轮明确未做

- 未配置/执行 GitHub Actions 发布；
- 未在生产或测试环境跑 `deploy-server.sh` 真实写入；
- 未执行回滚演练；
- 未验证 `version.json` 在 Nginx 下的可访问性。

> 因此不能对外称“已自动发布”或“回滚已验证”。

---

## 8. 下一轮建议（不属本轮范围）

按优先级排列，供实验室决定是否立项：

| 优先级 | 事项 | 估算 | 依赖 |
| --- | --- | ---: | --- |
| 1 | 内容确认：8 个中文名、3 个毕业年份、论文作者映射 | 1 人日 | 内容负责人 |
| 1 | 真实荣誉/相册素材 + AC-08 验收 | 2 人日 | 素材授权 |
| 1 | 生产发布 + 回滚演练 + 发布记录 | 2–3 人日 | GitHub/服务器权限 |
| 2 | 非技术维护者 GitHub 网页演练 + 手册截图 | 1.5 人日 | 写权限 + 真人 |
| 2 | P1 稳定深链接（5 类实体） | 3 人日 | 无 |
| 2 | P1 BibTeX 复制 | 1.5–2 人日 | 无 |
| 2 | P1 关联展示（索引暴露、research 多篇、成员/新闻/荣誉关联） | 4–5 人日 | 内容关联确认 |
| 3 | P1 首页 latest_news/people/join_us + 新闻标题/成员角色分组 | 4–5 人日 | 视觉确认 |
| 3 | e2e/视觉基线（Playwright） | 2–3 人日 | 无 |
| 3 | 前端拆分（i18n/utils → 组件 → 页面 → CSS） | 15–18 人日 | 视觉回归基线 |
| 4 | P2：DOI/外链检查、项目页、CMS、SEO、供应链 | 20–30 人日 | 另行评估 |

> 若只做“最低可签收”，顺序是：内容确认 → 发布/回滚演练 → 真人维护演练 → 全量回归；
> P1 不影响 P0 签收。

---

## 9. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 搜索修复只手工复测，无自动化 | 后续改动可能回归 | 下一轮加 Playwright；本次保留浏览器证据 |
| 发布代码未实际运行 | `version.json`/marker 可能有环境差异 | 先在测试目录 dry-run/预发，再正式发布 |
| 11 条 warning 长期存在 | 中文页回退、校友年份空 | 列入内容确认清单；不阻塞构建 |
| 姓名启发式恢复运行 | 作者同名/缩写可能误关联（显式 metadata 优先、重名不猜可减轻） | 用户决定的临时偏差；补齐 metadata `members` 后移除 |
| dist 被跟踪 | 发布可能用旧 dist | 发布前必须重新构建；CI 已校验/构建；后续可评估漂移检查 |
| `config/presentation.yaml` 仍是配置例外 | 导航/配色/SEO 未纳入 content 契约 | 在开发指南标注为例外；P2 再评估 |
| 首页/新闻标题未展示 | 内容字段被适配器丢弃 | 属 M1，本轮不做；文档已记录 |

---

## 10. 需要实验室确认

1. 8 位成员中文名、3 位校友毕业年份；
2. 34 篇论文的作者-成员显式映射是否要补（当前筛选靠姓名启发式覆盖全部成员；补齐 metadata 后可移除启发式、消除 §5.4.2 偏差）；
3. 荣誉 2 条是否准确，相册是否提供素材；
4. 新闻真实日期是否替换占位日期（当前多为 `YYYY-01-01`）；
5. join-us 是否上线、招生文案是否确认；
6. 生产发布负责人、服务器/GitHub 权限、备份目录；
7. 是否接受 `dist/` 继续被跟踪；
8. P1/P2 是否立项及优先级。

---

## 11. 本轮改动清单与验证

### 11.1 改动文件

- 代码：`src/search.js`、`src/app.js`、`scripts/adapters/legacy-config.js`
  （v2.1 删除启发式五个函数、v2.2 整体恢复）、
  `scripts/loaders/yaml.js`、`scripts/lib/report.js`、`scripts/lib/content.js`、
  `scripts/validate-content.js`、`schemas/research.schema.json`；
- 测试：`test/diagnostics.test.js`（新增）、`test/content.test.js`
  （v2.1 改写两处启发式断言、v2.2 随代码恢复）；
- 模板：`templates/person.yaml`、`templates/person-alumni.yaml`、`templates/honor.yaml`、
  `templates/gallery.yaml`、`templates/publication-metadata.yaml`、`templates/research.md`；
- 文档：`README.md`、`docs/USER-GUIDE.md`、`docs/MIGRATION-REPORT.md`、
  `docs/DEVELOPER-GUIDE.md`、`docs/DEPLOYMENT.md`、本文件；
- 资产：删除 `assets/documents/`（仅 `.gitkeep`）、`assets/README.md` 移除该目录行；
- 发布：`.github/workflows/deploy.yml`、`tools/deploy-server.sh`、`tools/deploy-remote.sh`；
- 构建产物：`dist/app.js`、`dist/search.js`、`dist/site.config.js`
  （v2.1 曾因启发式删除变化、v2.2 恢复后与迁移期一致，均由 `npm run build` 重新生成）。

### 11.2 验证命令与结果

```bash
npm test
# 55 tests, 55 pass, 0 fail

npm run validate:content
# ✓ 内容校验通过：0 个错误，11 个警告

npm run build
# ✓ 已生成 dist/（24 个文件）
# 成员 12 · 论文 34 · 研究方向 3 · 新闻 8 · 荣誉 2 · 相册照片 0
```

浏览器（本地 `npm run dev`，Chromium）：搜索 X / 键盘事件 Esc / 背景关闭后 body class、overflow、
`aria-expanded` 均正常，焦点回到 `#search-toggle`。

### 11.3 尚未验证

- `npm test` 之外的 GitHub Actions 真实运行；
- 部署脚本真实执行（仅 dry-run/bash -n）；
- 移动端/视觉全量回归；
- 非技术维护者真人操作；
- 生产发布与回滚。

---

## 12. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-11-29 | v1 | 基于需求文档与三份审计报告的首版计划（M0–M4） |
| 2026-11-29 | v2 | 按用户决定缩小范围：取消 P0-01/P0-02、暂缓 M1；记录本轮代码/文档收尾、测试与构建结果；保留未闭环项与下一轮建议 |
| 2026-11-29 | v2.1 | 按用户追加决定：删除姓名启发式（legacy-config.js 及相关测试、文档）与 `assets/documents/` 站内 PDF 占位；记录行为变化与提交 |
| 2026-11-29 | v2.2 | 按用户追加决定恢复姓名启发式运行（删除后成员筛选项只剩 Jie Lu）；站内 PDF 占位保持删除；记录两次决定的完整过程 |

---

## 附录：相关证据

- 内容审计：`plan-evidence/content-audit.md`
- 前端审计：`plan-evidence/frontend-audit.md`
- 文档/CI/部署审计：`plan-evidence/docs-ops-audit.md`
- 迁移与回归证据：仓库外 `migration-evidence/`（历史截图与对比；不在本仓库内）
- 需求文档：`DOCIA_Website_Modularization_Requirements (1).md`（工作区根目录）
