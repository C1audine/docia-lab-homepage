import type { Payload, PayloadRequest } from 'payload'
import { emptyLegacySite, nextRevision, PUBLIC_SCHEMA_VERSION, publicRevision } from '../../../shared/public-contract.ts'
import { requestWithContext } from './context.ts'
import { buildPublicProjection, type PublicProjection, type StoredMedia } from './projection.ts'
import { lockPublication } from './transaction.ts'

export type StoredSnapshot = {
  schemaVersion: 1
  revision: string
  site: PublicProjection['site']
  media: Record<string, StoredMedia>
  bibtex: Record<string, string>
}

export function emptySnapshot(): StoredSnapshot {
  return {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    revision: '0',
    site: emptyLegacySite(),
    media: {},
    bibtex: {},
  }
}

/**
 * 访客端的站点数据、媒体授权和 BibTeX 接口从数据库读取同一份已发布快照。
 * 空库以修订号 0 表示初始化前的状态。已经写入的快照须包含完整的三个部分。
 */
export async function readPublicSnapshot(payload: Payload): Promise<StoredSnapshot> {
  const req = requestWithContext({ payload, user: null }, { dociaSnapshot: 'read' })
  const snapshot = await payload.findGlobal({
    slug: 'public-snapshot',
    depth: 0,
    overrideAccess: false,
    req,
  }) as Record<string, any>
  if (snapshot?.site == null && Number(snapshot?.revision || 0) === 0) return emptySnapshot()
  if (
    snapshot?.schemaVersion !== PUBLIC_SCHEMA_VERSION ||
    snapshot?.site == null ||
    typeof snapshot.site !== 'object' ||
    snapshot.media == null ||
    snapshot.bibtex == null
  ) {
    throw new Error('Stored public snapshot is invalid')
  }
  return {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    revision: publicRevision(snapshot.revision),
    site: snapshot.site,
    media: snapshot.media,
    bibtex: snapshot.bibtex,
  }
}

/**
 * 前端轮询只需要判断公开修订号是否变化。通过 Payload 的 select 只读取
 * 契约版本和修订号，省去加载站点、媒体白名单及 BibTeX 这些 JSON 字段。
 * 发布事务可以传入当前请求，以便在同一数据库连接上读取修订号。
 */
export async function readPublicSnapshotRevision(
  payload: Payload,
  req: Partial<PayloadRequest> = { payload, user: null },
): Promise<string> {
  const snapshot = await payload.findGlobal({
    slug: 'public-snapshot',
    depth: 0,
    select: { schemaVersion: true, revision: true },
    overrideAccess: false,
    req: requestWithContext(req, { dociaSnapshot: 'read' }),
  })
  if (snapshot.schemaVersion == null && snapshot.revision == null) return '0'
  if (snapshot.schemaVersion !== PUBLIC_SCHEMA_VERSION) throw new Error('Stored public snapshot schema is invalid')
  return publicRevision(snapshot.revision)
}

/**
 * 发布或撤回已经在事务内变更了内容状态。沿用当前操作人的权限重新生成快照，
 * 并把前后的修订号返回给工作流，供它在同一事务里追加审计事件。
 */
export async function rebuildPublicSnapshot(req: Partial<PayloadRequest>) {
  if (!req.payload) throw new Error('Publishing requires Payload request context')
  const fromRevision = Number(await readPublicSnapshotRevision(req.payload, req))
  return writePublicSnapshot(req.payload, req, fromRevision, false)
}

/**
 * Payload 迁移事务没有后台登录用户，内部重建入口按已发布状态读取记录。
 * 先取得和后台发布相同的锁，再读取并递增现有快照修订号。
 * 修订号为 0 时留给首次导入流程初始化。迁移历史由 Payload 记录。
 */
export async function refreshPublishedSnapshotForMigration(req: PayloadRequest): Promise<void> {
  await lockPublication(req)
  const fromRevision = Number(await readPublicSnapshotRevision(req.payload, req))
  if (fromRevision > 0) await writePublicSnapshot(req.payload, req, fromRevision, true)
}

async function writePublicSnapshot(
  payload: Payload,
  req: Partial<PayloadRequest>,
  fromRevision: number,
  overrideAccess: boolean,
): Promise<{ fromRevision: number; toRevision: number; projection: PublicProjection }> {
  // 一个发布事务只使用一条 PostgreSQL 连接。逐条等待查询完成，
  // 这样某条查询失败时，连接上能直接回滚事务。
  const siteSettings = await payload.findGlobal({ slug: 'site-settings', draft: false, depth: 0, overrideAccess, req })
  const homeSettings = await payload.findGlobal({ slug: 'home-settings', draft: false, depth: 0, overrideAccess, req })
  const people = await findPublished('people')
  const publications = await findPublished('publications')
  const researchAreas = await findPublished('research-areas')
  const news = await findPublished('news')
  const honors = await findPublished('honors')
  const galleryAlbums = await findPublished('gallery-albums')

  // 两份全局设置共同构成公开页面的基础配置。两者都发布后才能写入站点内容。
  const settingsReady = siteSettings?._status === 'published' && homeSettings?._status === 'published'
  const hasPublishedContent = people.docs.length + publications.docs.length + researchAreas.docs.length +
    news.docs.length + honors.docs.length + galleryAlbums.docs.length > 0
  if (!settingsReady && hasPublishedContent) {
    throw new Error('Published site and home settings are required before publishing content')
  }
  // 首次导入会分别发布站点和首页设置。业务内容为空时允许先生成空快照，
  // 让两份配置可以依次发布。全部就绪后再构建有内容的快照。
  const projection = settingsReady ? buildPublicProjection({
    siteSettings,
    homeSettings,
    people: people.docs,
    publications: publications.docs,
    researchAreas: researchAreas.docs,
    news: news.docs,
    honors: honors.docs,
    galleryAlbums: galleryAlbums.docs,
  }) : { site: emptyLegacySite(), media: {}, bibtex: {} }
  // 每次成功写入都分配更大的修订号。访客端据此刷新数据和相应的缓存。
  const toRevision = nextRevision(fromRevision)
  await payload.updateGlobal({
    slug: 'public-snapshot',
    data: {
      schemaVersion: PUBLIC_SCHEMA_VERSION,
      revision: toRevision,
      site: projection.site,
      media: projection.media,
      bibtex: projection.bibtex,
    },
    overrideAccess,
    req: requestWithContext(req, { dociaSnapshot: 'write' }),
  })
  return { fromRevision, toRevision, projection }

  function findPublished(collection: 'people' | 'publications' | 'research-areas' | 'news' | 'honors' | 'gallery-albums') {
    return payload.find({
      collection,
      where: { _status: { equals: 'published' } },
      draft: false,
      depth: 1,
      limit: 0,
      pagination: false,
      overrideAccess,
      req,
    })
  }
}
