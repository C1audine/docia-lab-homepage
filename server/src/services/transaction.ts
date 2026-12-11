import { sql } from '@payloadcms/db-postgres'
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from 'payload'

/**
 * 将内容变更、公开快照和审计写入同一个数据库事务。由本函数开启的事务
 * 在工作完成后提交，出现错误则回滚。调用方已有事务时沿用它，由外层负责提交。
 */
export async function withPublicationTransaction<T>(
  sourceReq: Partial<PayloadRequest>,
  work: (req: Partial<PayloadRequest>) => Promise<T>,
): Promise<T> {
  if (!sourceReq.payload) throw new Error('Payload instance is required for publication')
  const req = { ...sourceReq, context: { ...(sourceReq.context || {}) } } as Partial<PayloadRequest> & Required<Pick<Partial<PayloadRequest>, 'payload'>>
  const hadTransaction = Boolean(req.transactionID)
  const started = await initTransaction(req)
  if (!started && !hadTransaction) {
    throw new Error('PostgreSQL transaction could not be started; publication aborted')
  }

  try {
    if (!hadTransaction) await lockPublication(req)
    const result = await work(req)
    if (started) await commitTransaction(req)
    return result
  } catch (error) {
    if (started) await killTransaction(req)
    throw error
  }
}

export async function lockPublication(req: Partial<PayloadRequest>): Promise<void> {
  const transactionID = await req.transactionID
  const adapter = req.payload?.db as unknown as {
    sessions?: Record<string, { db?: { execute?: (query: unknown) => Promise<unknown> } }>
  }
  const db = transactionID != null ? adapter?.sessions?.[String(transactionID)]?.db : undefined
  if (typeof db?.execute !== 'function') throw new Error('No active PostgreSQL transaction session; publication aborted')
  // 固定键让同一数据库上的发布和快照迁移依次分配修订号。锁绑定到数据库事务，
  // 即使请求或构建失败，提交或回滚后 PostgreSQL 也会自动释放它。
  await db.execute(sql`select pg_advisory_xact_lock(1847421764)`)
}
