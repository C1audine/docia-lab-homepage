# 静态站维护手册（当前生产：docia.org）

> 适用范围：现在对外提供 `https://docia.org` 的**静态站**。它没有后端、数据库、CMS 或 Node 运行时，Nginx 只提供 `dist/` 里的静态文件。
>
> 动态站（Payload CMS + PostgreSQL + 同源网关）是另一条独立线路，尚未切换生产，见 **[DYNAMIC-SITE.md](DYNAMIC-SITE.md)**。两条线路的内容权威来源不同，**禁止双写**；生产切换前以静态站为准。
>
> 最后更新：2026-12-05。生产服务器归属、实际部署目录和线上版本以发布负责人确认为准；迁移记录中“线上与某提交逐字节一致”的说法未在本轮独立核验。

## 0. 一页速查

| 我想…… | 命令 / 手册 |
| --- | --- |
| 改成员、论文、新闻、图片 | [USER-GUIDE.md](USER-GUIDE.md)（非技术版） |
| 本地预览 | `npm ci && npm run dev` → <http://127.0.0.1:8000> |
| 校验内容 | `npm run validate:content` |
| 跑测试 | `npm test`（70 项） |
| 生成静态站 | `npm run build`（输出 29 个文件到 `dist/`） |
| 发布到服务器 | `./tools/deploy-remote.sh --build`（推荐） |
| 发布前备份远端 | `ssh ... tar -czf ...` |
| 回滚 | 恢复发布前备份，或用上一个提交重建 `dist/` 后重新发布 |
| CI 检查 | `.github/workflows/validate-content.yml`（PR + push `main`） |
| 手动 GitHub 发布 | `.github/workflows/deploy.yml`（`workflow_dispatch`，输入 `deploy`） |

## 1. 系统范围与边界

- 生产站：`https://docia.org`，Nginx 静态站点。
- 仓库：<https://github.com/C1audine/docia-lab-homepage>，发布分支 `main`。
- 产物：`dist/` 已提交到仓库，共 29 个公开文件；服务器提供的就是这份构建产物。
- **推送 GitHub 不会自动更新生产站**；PR 合并也只触发校验/构建 CI，不会发布。发布必须由人显式执行第 6 节的任一方式，或在 Actions 里手动触发。
- 仓库不保存生产凭据。`tools/deploy.env`、SSH 私钥和 Actions Secrets 不得提交。
- 服务器上只需要 Nginx + `rsync`；不需要 Node、PHP、PostgreSQL 或 Docker。**不要在这台服务器上启动动态站的 Compose 项目。**

## 2. 架构与数据流

```text
content/ + config/presentation.yaml + assets/
        │
        ├─ npm run validate:content   字段/引用/日期/图片校验
        ├─ npm test                   内容、BibTeX、Markdown、兼容客户端
        └─ npm run build
                │  临时目录构建，成功后才替换
                ▼
             dist/  (29 个文件，已提交)
                │  rsync -a --delete
                ▼
        Nginx WEBROOT  →  https://docia.org
```

### 2.1 内容权威来源

- 内容的唯一权威是 `content/`（YAML / Markdown / BibTeX）以及 `config/presentation.yaml`、`assets/`。
- `dist/` 是生成目录，**不要手改**；下一次构建会覆盖。`dist/site.config.js` 顶部也会标注自动生成。
- 页面、搜索、双语切换、交互实验和论文统计继续读取旧的兼容数据层；构建负责把 `content/` 投影成兼容数据。
- `dist/runtime-config.js` 默认 `window.__DOCIA_CONTENT_API__ = ''`，明确表示静态模式。只有动态站的 Web 镜像会把它改写为 `/api/v1/public`。

### 2.2 构建确定性

构建不写入时间、随机 ID 或本机路径；相同内容和依赖应生成逐字节相同的 `dist/`。构建在临时目录完成，校验或构建失败时保留上一次可用的 `dist/`。

## 3. 本地环境

### 3.1 前置条件

- Node.js 20 或更新版本（CI 使用 Node 20）。
- 首次或依赖变化后执行 `npm ci`。
- 需要 Git 和常规命令行环境；不需要 Docker。

### 3.2 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm ci` | 按 `package-lock.json` 安装依赖 |
| `npm run validate:content` | 只校验内容，不写文件；有错误时退出码非 0 |
| `npm run build:content` | 校验并只生成 `dist/site.config.js` |
| `npm run build` | 校验并生成完整 `dist/`（29 个文件） |
| `npm run dev` | 构建并启动本地预览，监听变化自动重建 |
| `npm test` | 内容、BibTeX、Markdown、兼容数据与公开客户端测试 |
| `npm run test:poc` | CMS 单元测试（属于动态站，见动态手册） |
| `npm run test:all` | 前端/内容测试 + CMS 单元测试（不含数据库集成测试） |

### 3.3 当前基线（2026-12-05 复核）

| 指标 | 当前值 |
| --- | --- |
| 内容 | 成员 12（6 在职 / 6 校友）· 论文 34 · 研究方向 3 · 新闻 8 · 荣誉 2 · 相册 0 |
| 内容校验 | 0 个错误，11 个警告 |
| 前端/内容测试 | 70/70 通过 |
| CMS 单元测试 | 19/19 通过（动态站，见动态手册） |
| 静态构建 | 29 个文件 |
| 依赖审计 | 根项目与 CMS 均要求 `npm audit` 为 0 |

当前 11 个警告是已知内容缺口：8 位成员缺中文名、3 位校友缺毕业年份。它们不阻塞构建，但需要内容负责人确认真实信息后补齐；不要为了消警告编造数据。

## 4. 内容维护

### 4.1 谁改什么

| 内容 | 位置 | 说明 |
| --- | --- | --- |
| 站点名、学校、联系方式 | `content/site.yaml` | 双语字段 |
| 首页展示区块与条数 | `content/home.yaml` | 不控制具体记录内容 |
| 成员 / 校友 | `content/people/<id>.yaml` | 文件名即稳定 ID，发布后不要改名 |
| 论文题录 | `content/publications/publications.bib` | 题目/作者/年份/期刊/DOI 只写这里 |
| 论文站内信息 | `content/publications/metadata/<key>.yaml` | 精选、关联成员/方向，不重复题录 |
| 研究方向 | `content/research/<id>.md` | Markdown 正文 + 前端字段 |
| 新闻 | `content/news/YYYY-MM-DD-<slug>.md` | 未来日期不会进入构建 |
| 荣誉 | `content/honors/<id>.yaml` | 优先关联成员，外部获奖人写文本 |
| 相册 | `content/gallery/<id>.yaml` | 图片必须先存在并被引用 |
| 导航、配色、首屏、SEO | `config/presentation.yaml` | 固定界面配置 |
| 图片 | `assets/<类型>/` | 构建只复制实际被引用的图片 |

完整操作步骤、字段含义、GitHub 网页编辑方式和常见错误见 **[USER-GUIDE.md](USER-GUIDE.md)**。

### 4.2 内容规则速查

- 英文必填，中文可选；缺中文时回退英文并产生构建警告。
- 短文字写 `{ en: ..., zh: ... }`；长正文用 `## English` / `## 中文` 分隔。
- 文件名（去掉扩展名）是稳定 ID；论文 ID 是 BibTeX 引用键。发布后不要改名。
- 草稿（`draft: true`）和未来日期的新闻不会进入公开构建。
- 不编造成员、论文、荣誉、招生信息；没有确认的内容留空或标 `draft`。
- 图片放在 `assets/` 对应目录；不要引用仓库外路径或未提交的临时文件。

### 4.3 日常流程

1. 在分支上修改内容，提交 PR；
2. PR 会触发内容校验 + 测试 + 完整构建 CI；
3. 内容负责人审阅真实性和隐私（尤其是招生、成员邮箱、照片）；
4. 合并到 `main`；
5. 发布负责人按第 5、6 节重建 `dist/` 并发布；
6. 登记发布记录并验证线上页面。

## 5. 发布前检查清单

在 `main` 的最新提交上执行：

```bash
git pull --ff-only origin main
npm ci                     # package-lock.json 有变化时必做
npm run validate:content   # 期望：0 errors / 11 warnings
npm test                   # 期望：70/70 通过
npm run build              # 期望：dist/ 共 29 个文件
git status --short         # 期望：只有 dist/ 的变更（若内容提交尚未包含构建产物）
```

确认：

- [ ] 内容校验 0 错误；新增警告已解释或确认。
- [ ] 测试全部通过。
- [ ] `dist/` 与当前 `content/` 一致，没有手工改动痕迹。
- [ ] `git diff` 中的 `dist/` 变化只来自本次内容/代码变化。
- [ ] 发布方式、目标服务器、`WEBROOT` 已确认，不是误指向其它站点。
- [ ] 已完成远端站点目录备份（见 7.1）。
- [ ] 发布窗口和负责人已知晓。

> 仓库约定 `dist/` 跟随发布进入 `main`。若只同步了服务器而没提交构建产物，下次发布或从仓库重建时会出现版本不一致。除非紧急止血，发布提交应包含重建后的 `dist/`。

## 6. 部署

### 6.1 共通前置

- 目标服务器：Linux（Debian/Ubuntu 或 Fedora/RHEL 系），需要 Nginx 与 `rsync`。
- 服务器路径统一用 `<WEBROOT>` 表示；不要把真实主机、IP、私钥写进仓库。
- 首次使用先跑 `--dry-run` / `DRY_RUN=1`，确认命令和 Nginx 配置后再正式执行。

### 6.2 方式 A：在服务器上直接部署

把仓库放到服务器（`git clone` 或 `rsync` 均可），进入仓库根目录：

```bash
sudo ./tools/deploy-server.sh                          # 默认 WEBROOT=/var/www/docia
sudo WEBROOT=/srv/www/docia ./tools/deploy-server.sh   # 绝对路径
sudo WEBROOT=site ./tools/deploy-server.sh             # 相对“部署根”（仓库上一级）
sudo WEBROOT=~/docia-site ./tools/deploy-server.sh     # 调用 sudo 的用户 home
DRY_RUN=1 WEBROOT=webroot ./tools/deploy-server.sh     # 只预演，不写系统
./tools/deploy-server.sh --help                        # 全部参数
```

脚本行为：

- 检测并安装 Nginx/rsync（`INSTALL_DEPS=0` 可禁止安装）；
- 创建 `WEBROOT`，用 `rsync -a --delete` 同步 `dist/`；
- 写站点配置并在 `nginx -t` 通过后 reload；失败则恢复旧配置、不 reload；
- 重复执行幂等；拒绝覆盖非本脚本生成的站点配置或非空目录，确认接管时用 `FORCE=1`；
- 在 `<WEBROOT>.deployed` 写入 `commit=` 与 `released_at=`。

关键变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `WEBROOT` | `/var/www/docia` | 站点根目录；绝对路径 / `~/...` / 相对部署根 |
| `DIST_DIR` | `<仓库>/dist` | 要同步的构建目录，必须含 `index.html` |
| `DOMAIN` | `_` | Nginx `server_name`，只填域名，不带协议 |
| `SITE_NAME` | `docia` | Nginx 配置文件名 |
| `HTTP_PORT` | `80` | Nginx 监听端口 |
| `INSTALL_DEPS` | `1` | 缺失依赖时尝试 apt-get/dnf/yum |
| `DISABLE_DEFAULT_SITE` | `1` | 停用发行版默认站点，避免抢占 |
| `FORCE` | `0` | 允许覆盖非脚本生成的配置/非空目录 |
| `DRY_RUN` | `0` | 只预演 |
| `NGINX_CONF_DIR` | `/etc/nginx` | Nginx 配置根目录 |
| `NGINX_LAYOUT` | `auto` | `auto` / `debian` / `confd` |

### 6.3 方式 B：从开发机远程部署（推荐）

```bash
cp tools/deploy.env.example tools/deploy.env   # 填真实主机；该文件已 gitignore
./tools/deploy-remote.sh --dry-run             # 只打印计划，不联网
./tools/deploy-remote.sh --build               # 构建并发布
./tools/deploy-remote.sh --host <服务器IP> --user <用户名> --bootstrap   # 新服务器首次
```

远程脚本流程：

1. `--build` 或 `dist/` 缺失时先执行 `npm run build`；
2. ssh 到远端解析 `~/...` 路径（用远端 `$HOME`，不会误用本机 home）；
3. `rsync -a --delete` 同步 `dist/`；本地 rsync 支持时附带 `--chmod=D755,F644`；
4. `--bootstrap` 时把 `dist/` 和 `tools/deploy-server.sh` 暂存到远端 `~/.docia-deploy`，再通过 sudo 初始化 Nginx；之后日常发布不需要 `--bootstrap`。

关键选项与变量：

| 项 | 说明 |
| --- | --- |
| `--host` / `DEPLOY_HOST` | 必填，服务器地址或域名 |
| `--user` / `DEPLOY_USER` | SSH 用户；默认沿用当前 ssh 配置 |
| `--port` / `DEPLOY_PORT` | SSH 端口，默认 22 |
| `--path` / `DEPLOY_PATH` | 远端站点目录，默认 `~/docia-site` |
| `--domain` / `DEPLOY_DOMAIN` | Nginx `server_name` |
| `--http-port` / `DEPLOY_HTTP_PORT` | Nginx 监听端口，默认 80 |
| `--build` / `--no-build` / `DEPLOY_BUILD` | 强制构建 / 禁止构建；默认只在 `dist/` 缺失时构建 |
| `--bootstrap` / `--no-bootstrap` / `DEPLOY_BOOTSTRAP` | 是否执行首次 sudo 初始化 |
| `--dry-run` / `--verbose` | 只打印计划 / 打印实际 ssh、rsync 命令 |
| `SSH_OPTS` | 追加 ssh 选项 |

> **版本陷阱**：远程脚本默认只在 `dist/` 缺失时构建。内容合并后如果直接 `./tools/deploy-remote.sh`，可能把仓库里旧的 `dist/` 发上线。发布时请显式使用 `--build`，或先本地构建并提交 `dist/` 后再 `--no-build`。
>
> **删除风险**：`rsync -a --delete` 会清空 `WEBROOT` 中多余文件，路径写错会造成事故。首次或换目录必须先 `--dry-run`。

### 6.4 方式 C：GitHub Actions 手动发布

`.github/workflows/deploy.yml` 只能手动触发：

1. GitHub → Actions → **Deploy built site (manual)** → Run workflow；
2. 输入 `deploy` 确认；
3. 工作流拒绝非 `main` ref，依次执行 `npm ci`、内容校验、测试、构建；
4. 写入 `dist/version.json`（commit、ref、released_at），再 rsync 到服务器；
5. 发布后可通过 `https://<域名>/version.json` 核对线上版本。

需要在仓库 Settings → Secrets and variables → Actions 配置：

- `DEPLOY_HOST`
- `DEPLOY_USER`
- `DEPLOY_PATH`
- `SSH_PRIVATE_KEY`
- `DEPLOY_PORT`（可选，默认 22）

未配置 Secrets 时工作流会失败，但不影响 PR 检查。`tools/deploy.env` 只供远程脚本使用，与 Actions Secrets 相互独立。

### 6.5 发布后验证

至少完成：

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://docia.org/
curl -fsS https://docia.org/ | head -5
```

浏览器检查：

- 首页首屏、导航、语言切换、搜索；
- 本次改动的成员/论文/新闻/研究方向/荣誉/相册页面；
- 移动端宽度下菜单与布局；
- 若有 `version.json`，核对其 commit 与发布记录一致；
- 服务器上的 `<WEBROOT>.deployed` 中 `commit`/`released_at` 与预期一致。

### 6.6 发布记录

每次发布都登记；没有登记不算完成上线确认。模板：

| 日期（UTC+8） | commit | 发布人 | 方式 | 验证结果 | 回滚点 |
| --- | --- | --- | --- | --- | --- |
| 待首次登记 | — | — | — | — | — |

> 当前仓库没有实际生产发布记录。上表是模板，不要把计划中的发布填成已完成。

## 7. 回滚

### 7.1 发布前备份

发布前备份远端站点目录和关键配置（路径替换为实际值）：

```bash
ssh <用户>@<服务器> 'tar -czf ~/docia-backup-$(date +%Y%m%d-%H%M).tar.gz -C <WEBROOT父目录> <WEBROOT目录名>'
```

同时确认 `<WEBROOT>.deployed` 和 Nginx 站点配置可恢复。

### 7.2 回滚到上一个可用版本

优先恢复“上一个可用构建”：

```bash
# 方式 1：恢复发布前备份（止血最快）
ssh <用户>@<服务器> 'tar -xzf ~/docia-backup-<时间>.tar.gz -C <WEBROOT父目录>'

# 方式 2：用上一个提交重建并发布
git checkout <上一个可用commit>
npm ci && npm run build
./tools/deploy-remote.sh --no-build
```

回滚后同样要验证页面并登记发布记录（写明恢复到的 commit / 备份文件）。没有演练过的回滚不能称为“已验证”。

### 7.3 紧急止血

- 先恢复备份或上一个 `dist/`，让页面可用，再排查内容或构建问题；
- 不要在生产目录手改 `site.config.js`、`index.html` 等构建产物；
- 若问题来自某条内容，恢复到上一个提交后仍应修正源内容并重新走流程。

## 8. CI

### 8.1 PR / push 校验（`validate-content.yml`）

触发：`pull_request` 和 push 到 `main`。三个并行 job：

1. `validate-content`：Node 20 → `npm ci` → 内容校验 → 测试 → 完整构建 → 上传 `dist/` 预览 artifact；
2. `dynamic-poc-unit-tests`：Node 24.22.3 → CMS 依赖 → CMS 单元测试 → 类型检查；
3. `dynamic-poc-postgres-integration`：启动 PostgreSQL 17.12 服务，执行 migration、全量导入、账号初始化、CMS 构建与集成测试。

### 8.2 手动发布（`deploy.yml`）

见 6.4。只支持 `workflow_dispatch`，输入 `deploy` 才会执行；不因 push/PR 自动发布。

### 8.3 Secrets 原则

- `SSH_PRIVATE_KEY` 只放 Actions Secrets，不进仓库、不进日志；
- 为发布创建专用 SSH key，必要时限制 `authorized_keys` 的 `from=` / `command=`；
- `tools/deploy.env` 含真实主机信息，必须保持 ignored；
- 不把生产凭据写进 README、脚本、示例或提交信息。

## 9. 日常运维与定期检查

| 频率 | 检查 |
| --- | --- |
| 每次内容/代码变更 | PR CI 通过；内容负责人审阅；未确认信息不得上线 |
| 每次发布 | 发布前备份、发布后验证、登记发布记录、保存回滚点 |
| 每月 | CI 是否持续通过；`npm audit` 根项目与 CMS 是否为 0；依赖更新与 Node 版本；证书/域名到期时间 |
| 每季度 | 从当前 `main` 重建 `dist/` 并确认与线上一致；演练一次静态回滚；复核服务器访问权限和 Secrets |
| 半年/重大变更前 | 复核 `docs/UPDATE-PLAN.md`、CI 工作流与部署脚本；更新文档 |

## 10. 故障排查

| 现象 | 排查与处理 |
| --- | --- |
| `npm run build` 失败 | 先看 `validate:content` 的具体文件和字段；失败不会覆盖旧 `dist/`，修复后重试 |
| 内容已合并但线上没变 | 是否执行了发布？是否用旧 `dist/` 直接 rsync？用 `--build` 重发或提交新 `dist/` |
| 线上出现旧内容 | 检查发布方式是否跳过构建；核对 `<WEBROOT>.deployed` / `version.json` 和 `git log` |
| 需要 sudo / 权限不足 | `deploy-server.sh` 需 root/sudo；远端用户需有 sudo 权限（`--bootstrap` 可能通过 `ssh -t` 提示输入密码，不要求免密） |
| `rsync: command not found` | 服务器脚本会尝试安装；离线机器手动安装，或 `INSTALL_DEPS=0` 并预装 nginx/rsync |
| Nginx 配置冲突 | 已有同名站点或 80 端口被占用；确认接管用 `FORCE=1`，否则改 `SITE_NAME`/`HTTP_PORT` |
| macOS 上 rsync 参数报错 | 自带 openrsync 不支持 `--chmod`，脚本会自动回退为远端 `find ... chmod`，属正常 |
| 部署后 403/404 | 核对 `WEBROOT` 与 Nginx `root` 是否一致、目录权限是否 755/644、`index.html` 是否存在 |
| 端口 80 被占用 | `ss -ltnp \| grep ':80'`（或 `netstat`）查占用者；停掉冲突服务或改 `HTTP_PORT` |
| HTTPS/证书问题 | 本脚本只配 HTTP；用 DNS 指向后 `certbot --nginx -d <域名>`，或由现有反向代理终止 TLS |
| 图片不显示 | 图片是否在 `assets/`、是否被内容引用、是否提交；构建只复制被引用图片 |
| 搜索/深链异常 | 确认 `dist/site.config.js` 已重建；不要手改 `dist/`；回归 `npm test` |
| Actions 发布失败 | 检查 Secrets、是否从 `main` 触发、SSH key/known_hosts、远端目录权限 |

## 11. 安全

- `tools/deploy.env` 只存本机，已 gitignore；只提交 `deploy.env.example`。
- 使用专用 SSH key，不把私钥放进仓库、命令行历史或 issue；定期轮换。
- 服务器只开放必要端口（SSH、80/443），用防火墙限制 SSH 来源。
- 远端发布用户遵循最小权限：能写 `WEBROOT`、执行 sudo 部署脚本即可；不要用 root 日常登录。
- 本仓库和脚本不保存生产凭据；Actions Secrets 与本地 `deploy.env` 相互独立。
- 生产目录、Nginx 配置和证书应纳入服务器备份；备份本身不得放进公开 Webroot。

## 12. 相关文档

- 日常内容编辑（非技术）：[USER-GUIDE.md](USER-GUIDE.md)
- 开发者指南（架构、数据流、校验、构建、扩展）：[DEVELOPER-GUIDE.md](DEVELOPER-GUIDE.md)
- 动态站运维（CMS、PostgreSQL、备份恢复）：[DYNAMIC-SITE.md](DYNAMIC-SITE.md)
- 内容目录速查：[../content/README.md](../content/README.md)
- 历史迁移与验收记录：[MIGRATION-REPORT.md](MIGRATION-REPORT.md)、[poc/](poc/)、[UPDATE-PLAN.md](UPDATE-PLAN.md)
- 旧部署文档（已归并到本手册）：[DEPLOYMENT.md](DEPLOYMENT.md)
