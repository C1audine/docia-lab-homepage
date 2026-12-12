import type { MigrateUpArgs } from '@payloadcms/db-postgres'
import { refreshPublishedSnapshotForMigration } from '../services/snapshot.ts'

/**
 * 把升级前已经写入的快照按当前的公开字段规则重建，修复现有记录的论文筛选。
 * Payload 在迁移事务中记录执行结果，后续启动只运行尚未登记的迁移。
 * 这里改动的是派生的公开快照。发布审计仍由内容发布或撤回操作生成。
 */
export async function up({ req }: MigrateUpArgs): Promise<void> {
  await refreshPublishedSnapshotForMigration(req)
}

export async function down(): Promise<void> {
  // 新旧部署都能读取契约版本 1 的快照。保留已分配的修订号，
  // 使浏览器在服务回滚后也能继续按修订号检查内容更新。
}
