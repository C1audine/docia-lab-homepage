# infra：动态站部署与运维资产

> 这里是动态站（Payload CMS + PostgreSQL）的 Compose、镜像、Nginx 和运维脚本。
> **完整运维/数据库手册：** [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md)。本文件只做目录与入口速查，不重复部署和数据库细节。

## 目录内容

| 文件/目录 | 作用 |
| --- | --- |
| `compose.poc.yaml` | 动态站 Compose：`postgres`、`cms`、`web`，以及 `tools` profile 的 `importer` |
| `Dockerfile.cms` | CMS 运行时镜像 + one-shot importer 镜像 |
| `Dockerfile.web` | Nginx 前端镜像；把 `dist/` 与 `/api/v1/public` 同源代理到 CMS |
| `nginx-generate.sh` | 一键部署实际使用的 Nginx 配置生成器（容器启动时按 env 生成：限流、安全头、TLS、管理面白名单） |
| `nginx.poc.conf.example` | 主机 Nginx/TLS 反向代理参考样例，仅 staging 预演 |
| `tls/` | `--tls` 使用的证书目录（fullchain/privkey，gitignore；自签用 `../tools/make-selfsigned-cert.sh`，正式证书用 `../tools/obtain-le-cert.sh`） |
| `letsencrypt/` | Let's Encrypt HTTP-01 验证 webroot（挂载进 web 容器，gitignore） |
| `logs/` | 网关访问日志目录（`docia-access.log`，供 fail2ban 分析，gitignore） |
| `fail2ban/` | fail2ban 过滤器定义（由 `../tools/install-fail2ban.sh` 安装到宿主机） |
| `scripts/deploy-dynamic.sh` | 从零部署/升级/停止/公网切换：生成密钥、migration、导入、健康检查、同源与 TLS 验收 |
| `scripts/backup-poc.sh` | 数据库 dump + 媒体卷 tar + manifest + SHA-256 |
| `scripts/restore-poc.sh` | 在独立 project/全新卷恢复并校验 SHA-256 |
| `scripts/preview-poc.mjs` | 本机同源预览代理（前端 + CMS），仅验收用 |
| `.env.example` | 本地隔离联调占位配置；真实 `.env` 不入库 |
| `backups/` | 备份输出目录（内容已 gitignore） |

## 常用入口

```bash
cd /opt/docia-site

# 从零部署 / 重跑 / 停止（保留卷）
sudo ./tools/deploy-dynamic.sh --public-host <host> --port 8080
sudo ./tools/deploy-dynamic.sh
sudo ./tools/deploy-dynamic.sh --down

# 状态与日志
docker compose --env-file infra/.env -f infra/compose.poc.yaml ps
docker compose --env-file infra/.env -f infra/compose.poc.yaml logs --tail=200 cms

# 备份
sudo infra/scripts/backup-poc.sh

# 恢复演练：先按 DYNAMIC-SITE §5.7 准备独立 env/端口/全新卷并启动空 postgres
sudo env DOCIA_ENV_FILE="$PWD/infra/.env.restore" RESTORE_CONFIRM=docia-restore \
  infra/scripts/restore-poc.sh "$PWD/infra/backups/<backup-dir>"
```

## 边界

- 使用独立 Compose project；不要与静态生产 Nginx、`tools/deploy-*` 或其它项目混用。
- 数据库与 CMS 只绑定 `127.0.0.1`；公开流量只经过 `web` 的同源代理。
- 公网开放（`--bind 0.0.0.0`）时建议始终带 `--tls`（有域名用 `../tools/obtain-le-cert.sh` 正式证书 + 自动续期），并用 `../tools/install-fail2ban.sh` 开启爆破封禁；切换步骤与内置防御见 [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md) §3.6/§3.7。
- `docker compose down` 保留数据库/媒体卷；`down -v` 会删除数据。对任何有数据的项目先备份。
- 真实 `.env`、`tls/` 证书、备份、媒体、数据库卷和私钥都不进入 Git。
- 生产切换未授权；闸门见 [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md) 第 8 节。

## 相关文档

- [../docs/DYNAMIC-SITE.md](../docs/DYNAMIC-SITE.md)：**动态站运维与数据库手册（权威）**
- [../docs/CMS-EDITOR-GUIDE.md](../docs/CMS-EDITOR-GUIDE.md)：后台编辑/审核
- [../docs/poc/g0.md](../docs/poc/g0.md)、[../docs/poc/phase-1-3-report.md](../docs/poc/phase-1-3-report.md)：验收证据
