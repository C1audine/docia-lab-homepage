# 本地备份目录（内容默认不提交）

`backup-poc.sh` 会在此生成 `<UTC时间>-<Compose项目>/`：

- `database.dump`
- `media.tar`
- `manifest.txt`
- `SHA256SUMS`

除本 README 与 `.gitkeep` 外，本目录内容均被 Git 忽略。真实备份可能含生产数据和媒体，禁止提交到仓库或放入 Webroot。

当前保留策略需人工管理；脚本不会自动删除旧备份。正式环境应使用加密异机副本并记录保留/恢复演练结果。
