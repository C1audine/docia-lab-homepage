import type { Payload, PayloadRequest } from 'payload'
import { emptyLegacySite, nextRevision, PUBLIC_SCHEMA_VERSION, publicRevision } from '../../../shared/public-contract.ts'
import { requestWithContext } from './context.ts'
import { buildPublicProjection, type PublicProjection, type StoredMedia } from './projection.ts'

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

export async function rebuildPublicSnapshot(
  req: Partial<PayloadRequest>,
): Promise<{ fromRevision: number; toRevision: number; projection: PublicProjection }> {
  const payload = req.payload
  if (!payload) throw new Error('Publishing requires Payload request context')
  const current = await readPublicSnapshotInTransaction(payload, req)
  const [siteSettings, homeSettings, people, publications, researchAreas, news, honors, galleryAlbums] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings', draft: false, depth: 0, overrideAccess: false, req }),
    payload.findGlobal({ slug: 'home-settings', draft: false, depth: 0, overrideAccess: false, req }),
    findPublished(req, 'people'),
    findPublished(req, 'publications'),
    findPublished(req, 'research-areas'),
    findPublished(req, 'news'),
    findPublished(req, 'honors'),
    findPublished(req, 'gallery-albums'),
  ]) as [Record<string, any>, Record<string, any>, { docs: Record<string, any>[] }, { docs: Record<string, any>[] }, { docs: Record<string, any>[] }, { docs: Record<string, any>[] }, { docs: Record<string, any>[] }, { docs: Record<string, any>[] }]

  const settingsReady = siteSettings?._status === 'published' && homeSettings?._status === 'published'
  const hasPublishedContent = people.docs.length + publications.docs.length + researchAreas.docs.length +
    news.docs.length + honors.docs.length + galleryAlbums.docs.length > 0
  if (!settingsReady && hasPublishedContent) {
    throw new Error('Published site and home settings are required before publishing content')
  }
  // Bootstrap permits one empty, audited snapshot while the two required globals
  // are being published. It never combines a partial global state with content.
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
  const fromRevision = Number(current.revision)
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
    overrideAccess: false,
    req: requestWithContext(req, { dociaSnapshot: 'write' }),
  })
  return { fromRevision, toRevision, projection }
}

async function readPublicSnapshotInTransaction(
  payload: Payload,
  req: Partial<PayloadRequest>,
): Promise<StoredSnapshot> {
  const snapshot = await payload.findGlobal({
    slug: 'public-snapshot',
    depth: 0,
    overrideAccess: false,
    req: requestWithContext(req, { dociaSnapshot: 'read' }),
  }) as Record<string, any>
  if (snapshot?.site == null && Number(snapshot?.revision || 0) === 0) return emptySnapshot()
  return {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    revision: publicRevision(snapshot.revision),
    site: snapshot.site,
    media: snapshot.media || {},
    bibtex: snapshot.bibtex || {},
  }
}

function findPublished(
  req: Partial<PayloadRequest>,
  collection: 'people' | 'publications' | 'research-areas' | 'news' | 'honors' | 'gallery-albums',
) {
  return req.payload!.find({
    collection,
    where: { _status: { equals: 'published' } },
    draft: false,
    depth: 1,
    limit: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
}
