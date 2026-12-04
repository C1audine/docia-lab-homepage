import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'
import { getCms } from '../src/services/payload.ts'
import { readPublicSnapshot } from '../src/services/snapshot.ts'
import { executeWorkflow, type WorkflowTarget } from '../src/services/workflow.ts'

if (process.env.DOCIA_SEED_CONFIRM !== 'docia-phase0-isolated') {
  throw new Error('Set DOCIA_SEED_CONFIRM=docia-phase0-isolated for a disposable PoC database')
}
const database = new URL(process.env.DATABASE_URL || '')
if (!['localhost', '127.0.0.1', 'postgres', 'db'].includes(database.hostname) || database.pathname !== '/docia_poc') {
  throw new Error('Seed safety guard allows only the docia_poc database on an isolated local/compose host')
}
const email = process.env.DOCIA_SEED_ADMIN_EMAIL
const password = process.env.DOCIA_SEED_ADMIN_PASSWORD
if (!email || !password || password.length < 16) {
  throw new Error('DOCIA_SEED_ADMIN_EMAIL and a 16+ character DOCIA_SEED_ADMIN_PASSWORD are required')
}

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = JSON.parse(await readFile(path.join(serverDir, 'seed', 'poc-content.json'), 'utf8'))
const payload = await getCms()

try {
  const admin = await ensureSeedAdmin(payload, email, password)
  const req: Partial<PayloadRequest> = { payload, user: { ...admin, collection: 'users' } }

  await seedGlobal(req, 'home-settings', source.homeSettings)
  await seedGlobal(req, 'site-settings', source.siteSettings)
  const relation = source.source.confirmedAuthorRelation
  if (!relation || relation.person !== source.person.slug || !Number.isInteger(relation.authorPosition)) {
    throw new Error('Seed requires an explicit reviewed author-position relation for the selected person')
  }
  const person = await createDraft(req, 'people', source.person)
  await submitAndPublish(req, { kind: 'collection', slug: 'people', id: String(person.id) })

  const authors = (source.publication.authors as Record<string, unknown>[]).map((author, index) => (
    index === relation.authorPosition
      ? { ...author, member: person.id, memberConfirmed: true }
      : { ...author, member: null, memberConfirmed: false }
  ))
  const publication = await createDraft(req, 'publications', {
    ...source.publication,
    authors,
    relatedMembers: [person.id],
  })
  await submitAndPublish(req, { kind: 'collection', slug: 'publications', id: String(publication.id) })

  const news = await createDraft(req, 'news', {
    ...source.news,
    relatedPublications: [publication.id],
  })
  await submitAndPublish(req, { kind: 'collection', slug: 'news', id: String(news.id) })

  const snapshot = await readPublicSnapshot(payload)
  if (
    snapshot.site.people.length !== 1 ||
    snapshot.site.publications.length !== 1 ||
    snapshot.site.news.length !== 1
  ) {
    throw new Error('Seed verification did not find exactly one public person, publication, and news item')
  }
  console.log(`PoC seed complete at public revision ${snapshot.revision}`)
} finally {
  await payload.db.destroy?.()
}

async function ensureSeedAdmin(payload: Payload, email: string, password: string) {
  // Explicit one-time bootstrap override. All subsequent content calls use the
  // actual admin identity with overrideAccess:false and the normal workflow.
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    user: null,
  })
  if (existing.totalDocs) {
    const user = existing.docs[0]
    if (user.role !== 'admin' || user.active === false) throw new Error('Existing seed account is not an active admin')
    return user
  }
  return payload.create({
    collection: 'users',
    data: { email, password, displayName: 'Phase 0 seed admin', role: 'admin', active: true },
    overrideAccess: true,
    user: null,
  })
}

async function seedGlobal(
  req: Partial<PayloadRequest>,
  slug: 'home-settings' | 'site-settings',
  data: Record<string, unknown>,
): Promise<void> {
  const existing = await req.payload!.findGlobalVersions({
    slug,
    where: { latest: { equals: true } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  })
  if (existing.docs.length) throw new Error(`${slug} already has a version; seed refuses to overwrite it`)
  await req.payload!.updateGlobal({
    slug,
    data: { ...data, _status: 'draft' },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
  await submitAndPublish(req, { kind: 'global', slug })
}

async function createDraft(
  req: Partial<PayloadRequest>,
  collection: 'people' | 'publications' | 'news',
  data: Record<string, unknown>,
) {
  const uniqueField = collection === 'publications' ? 'citationKey' : 'slug'
  const uniqueValue = data[uniqueField]
  const existing = await req.payload!.find({
    collection,
    where: { [uniqueField]: { equals: uniqueValue } },
    draft: true,
    limit: 1,
    depth: 0,
    overrideAccess: false,
    req,
  })
  if (existing.docs.length) throw new Error(`${collection}:${uniqueValue} already exists; seed refuses to overwrite it`)
  return req.payload!.create({
    collection,
    data: { ...data, _status: 'draft' },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
}

async function submitAndPublish(req: Partial<PayloadRequest>, target: WorkflowTarget): Promise<void> {
  const latest = target.kind === 'collection'
    ? await req.payload!.findVersions({
      collection: target.slug,
      where: { and: [{ parent: { equals: target.id } }, { latest: { equals: true } }] },
      limit: 1,
      depth: 0,
      overrideAccess: false,
      req,
    })
    : await req.payload!.findGlobalVersions({
      slug: target.slug,
      where: { latest: { equals: true } },
      limit: 1,
      depth: 0,
      overrideAccess: false,
      req,
    })
  if (!latest.docs[0]) throw new Error('No draft version found for seed target')
  const submitted = await executeWorkflow({
    req,
    target,
    action: 'submit',
    versionId: String(latest.docs[0].id),
    reason: 'Phase 0 real-content seed',
  })
  await executeWorkflow({
    req,
    target,
    action: 'publish',
    versionId: submitted.versionId,
    reason: `Source: ${source.source.repositoryHead}`,
  })
}
