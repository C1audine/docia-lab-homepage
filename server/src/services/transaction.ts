import { sql } from '@payloadcms/db-postgres'
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from 'payload'

/**
 * The only module coupled to Payload transaction internals. G0 must verify the
 * advisory lock, commit and rollback against PostgreSQL 17; unit tests use mocks.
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

async function lockPublication(req: Partial<PayloadRequest>): Promise<void> {
  const transactionID = await req.transactionID
  const adapter = req.payload?.db as unknown as {
    sessions?: Record<string, { db?: { execute?: (query: unknown) => Promise<unknown> } }>
  }
  const db = transactionID != null ? adapter?.sessions?.[String(transactionID)]?.db : undefined
  if (typeof db?.execute !== 'function') throw new Error('No active PostgreSQL transaction session; publication aborted')
  // Fixed DOCIA-specific key serializes snapshot revision allocation per database.
  await db.execute(sql`select pg_advisory_xact_lock(1847421764)`)
}
