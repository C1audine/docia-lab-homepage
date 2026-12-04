import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Payload, PayloadRequest } from 'payload'
import { publicationToBibtex } from '../../shared/publications.ts'
// These modules are migration-only source dependencies. Production runtime
// images omit the legacy parser tree, so hide declarations during Next build.
// @ts-ignore migration-only source dependency outside the server image
import { loadContent } from '../../scripts/lib/content.js'
// @ts-ignore migration-only source dependency outside the server image
import { formatAuthorName } from '../../scripts/loaders/bibtex.js'
import { getCms } from '../src/services/payload.ts'
import { readPublicSnapshot } from '../src/services/snapshot.ts'
import { executeWorkflow, type WorkflowTarget } from '../src/services/workflow.ts'

// Phase 1 migration is intentionally allowed only against a disposable local
// database. Production imports require a separately reviewed runbook.
if (process.env.DOCIA_IMPORT_CONFIRM !== 'docia-phase1-isolated') {
  throw new Error('Set DOCIA_IMPORT_CONFIRM=docia-phase1-isolated for a disposable database')
}
const database = new URL(process.env.DATABASE_URL || '')
if (!['localhost', '127.0.0.1', 'postgres', 'db'].includes(database.hostname) || database.pathname !== '/docia_poc') {
  throw new Error('Import safety guard allows only the isolated docia_poc database')
}
const adminEmail = process.env.DOCIA_SEED_ADMIN_EMAIL
const adminPassword = process.env.DOCIA_SEED_ADMIN_PASSWORD
if (!adminEmail || !adminPassword || adminPassword.length < 16) {
  throw new Error('DOCIA_SEED_ADMIN_EMAIL and a 16+ character DOCIA_SEED_ADMIN_PASSWORD are required')
}

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repositoryRoot = path.resolve(serverDir, '..')
const startedAt = new Date().toISOString()
const sourceHead = process.env.DOCIA_SOURCE_HEAD?.trim() || (() => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
})()
const report: Record<string, any> = {
  format: 'docia-legacy-import-v1',
  startedAt,
  sourceHead,
  status: 'running',
  warnings: [],
  errors: [],
  counts: {},
  ids: {},
  relationships: {},
}

const model: any = await loadContent({ today: new Date() })
for (const warning of model.public ? [] : []) report.warnings.push(warning)
const payload = await getCms()
let req: Partial<PayloadRequest>

try {
  await assertEmptyDatabase(payload)
  const admin = await ensureAdmin(payload, adminEmail, adminPassword)
  req = { payload, user: { ...admin, collection: 'users' } }

  const rawBibtex = await readAllBibtex(model.publications)
  await seedSettings()

  const personIds = await importPeople()
  const publicationIds = await importPublications()
  const researchIds = await importResearch()
  await attachPublicationResearch()
  await importNews()
  await importHonors()
  const recruitment = await importRecruitmentDraft()

  const snapshot = await readPublicSnapshot(payload)
  const checks = verifySnapshot(snapshot, model)
  if (checks.errors.length) throw new Error(`Migration reconciliation failed: ${checks.errors.join('; ')}`)

  report.status = 'passed'
  report.counts = {
    people: model.people.length,
    currentPeople: model.public.people.filter((person: any) => person.status === 'current').length,
    alumni: model.public.people.filter((person: any) => person.status === 'alumni').length,
    publications: model.publications.length,
    researchAreas: model.public.research.length,
    news: model.public.news.length,
    honors: model.public.honors.length,
    galleryPhotos: model.public.gallery.reduce((count: number, album: any) => count + (album.photos?.length || 0), 0),
    mediaFilesImported: 0,
    recruitmentDrafts: recruitment ? 1 : 0,
  }
  report.checks = checks
  report.ids = {
    people: Object.fromEntries(personIds),
    publications: Object.fromEntries(publicationIds),
    researchAreas: Object.fromEntries(researchIds),
    news: report.ids.news,
    honors: report.ids.honors,
  }
  report.publicRevision = snapshot.revision
  report.finishedAt = new Date().toISOString()
  await writeReports()
  console.log(`Legacy import passed at public revision ${snapshot.revision}`)
} catch (error) {
  report.status = 'failed'
  report.errors.push(error instanceof Error ? error.message : String(error))
  report.finishedAt = new Date().toISOString()
  await writeReports().catch(() => {})
  throw error
} finally {
  await payload.db.destroy?.()
}

async function assertEmptyDatabase(cms: Payload) {
  const collections = ['people', 'publications', 'research-areas', 'news', 'honors', 'gallery-albums'] as const
  for (const collection of collections) {
    const found = await cms.find({
      collection,
      limit: 1,
      depth: 0,
      draft: true,
      overrideAccess: true,
      user: null,
    })
    if (found.totalDocs) throw new Error(`Import requires an empty database; ${collection} already has records`)
  }
}

async function ensureAdmin(cms: Payload, email: string, password: string) {
  const found = await cms.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    user: null,
  })
  if (found.totalDocs) {
    const user = found.docs[0]
    if (user.role !== 'admin' || user.active === false) throw new Error('Migration account is not an active admin')
    return user
  }
  return cms.create({
    collection: 'users',
    data: { email, password, displayName: 'Migration admin', role: 'admin', active: true },
    overrideAccess: true,
    user: null,
  })
}

async function seedSettings() {
  await publishGlobal('site-settings', {
    labName: model.site.name,
    fullName: model.site.full_name,
    university: model.site.university,
    url: model.site.url,
    defaultLanguage: model.site.default_language,
    contact: model.site.contact,
    social: model.site.social || {},
    presentation: model.presentation,
  })
  await publishGlobal('home-settings', {
    researchEnabled: model.home.research.enabled !== false,
    selectedPublicationsEnabled: model.home.selected_publications.enabled !== false,
    selectedPublicationsCount: model.home.selected_publications.count,
    momentsEnabled: model.home.moments.enabled !== false,
    momentsCount: model.home.moments.count,
  })
}

async function importPeople() {
  const ids = new Map<string, number | string>()
  for (const person of model.public.people) {
    const data = clean({
      slug: person.id,
      name: person.name,
      role: person.role,
      membershipStatus: person.status,
      title: person.title,
      affiliation: person.affiliation,
      startYear: person.start_year,
      graduationYear: person.graduation_year,
      degree: person.degree,
      position: person.position,
      destination: person.destination,
      location: person.location,
      source: person.source,
      interests: (person.interests || []).map((value: any) => ({ value })),
      email: person.email,
      emailPublic: Boolean(person.email),
      website: person.website,
      websiteLabel: person.website_label,
      scholarUrl: person.google_scholar,
      orcid: person.orcid,
      githubUrl: person.github,
      order: person.order,
    })
    const doc = await createAndPublish('people', data)
    ids.set(person.id, doc.id)
  }
  report.ids.people = Object.fromEntries(ids)
  return ids
}

async function importPublications() {
  const ids = new Map<string, number | string>()
  const raw = await readAllBibtex(model.publications)
  for (const publication of model.publications) {
    const originalBibtex = raw.get(publication.key)
    if (!originalBibtex) throw new Error(`Missing raw BibTeX for ${publication.key}`)
    const authors = publication.authorNames.map((name: any, index: number) => {
      const isConfirmed = publication.key === 'stochastic' && index === 3
      return {
        displayName: formatAuthorName(name),
        parsedName: name,
        member: isConfirmed ? null : null,
        memberConfirmed: false,
        // The jie-lu ID is filled after the person map exists; using a marker
        // keeps the migration report explicit instead of guessing by name.
        ...(isConfirmed ? { migrationConfirmedPersonSlug: 'jie-lu' } : {}),
      }
    })
    const relatedMembers = (publication.members || [])
      .map((slug: string) => findPersonId(slug))
      .filter(Boolean)
    const resolvedBibtex = publicationToBibtex({
      citationKey: publication.key,
      entryType: publication.type,
      title: publication.title,
      year: publication.year,
      venue: publication.venue,
      doi: publication.doi,
      url: publication.url,
      volume: publication.volume,
      number: publication.number,
      pages: publication.pages,
      publisher: publication.publisher,
      note: publication.note,
      authors: authors.map((author: any) => ({
        displayName: author.displayName,
      })),
    })
    // Replace the explicit marker with the actual relation only after adding
    // the author later in the two-phase relation pass.
    const data = clean({
      citationKey: publication.key,
      title: publication.title,
      year: publication.year,
      entryType: publication.type,
      venue: publication.venue,
      doi: publication.doi,
      authors: authors.map(({ migrationConfirmedPersonSlug: _marker, ...author }: any) => author),
      relatedMembers,
      originalBibtex,
      resolvedBibtex,
      url: publication.url,
      volume: publication.volume,
      number: publication.number,
      pages: publication.pages,
      publisher: publication.publisher,
      note: publication.note,
      academicStatus: 'published',
      selected: publication.selected === true,
      order: publication.order,
    })
    const doc = await createAndPublish('publications', data)
    ids.set(publication.key, doc.id)
    if (publication.key === 'stochastic') {
      await attachConfirmedAuthor(doc.id)
    }
  }
  report.ids.publications = Object.fromEntries(ids)
  return ids
}

async function attachConfirmedAuthor(publicationId: number | string) {
  const personId = findPersonId('jie-lu')
  if (!personId) throw new Error('jie-lu must be imported before publication author relations')
  const doc: any = await payload.findByID({
    collection: 'publications', id: publicationId, depth: 0, draft: false, overrideAccess: false, req,
  })
  const authors = (doc.authors || []).map((author: any, index: number) => (
    index === 3
      ? { ...author, member: personId, memberConfirmed: true }
      : { ...author, member: null, memberConfirmed: false }
  ))
  await updateAndPublish('publications', publicationId, { authors })
  report.relationships.confirmedAuthor = { publication: 'stochastic', position: 3, person: 'jie-lu' }
}

async function importResearch() {
  const ids = new Map<string, number | string>()
  const publicationIds = report.ids.publications
  for (const area of model.public.research) {
    const relatedPublications = model.publications
      .filter((publication: any) => (publication.researchIds || []).includes(area.id))
      .map((publication: any) => publicationIds[publication.key])
      .filter(Boolean)
    const data = clean({
      slug: area.id,
      title: area.title,
      summary: area.summary,
      question: area.question,
      body: area.detail,
      icon: area.icon || 'network',
      demo: area.demo || '',
      relatedPublications,
      order: area.order,
    })
    const doc = await createAndPublish('research-areas', data)
    ids.set(area.id, doc.id)
  }
  report.ids.researchAreas = Object.fromEntries(ids)
  return ids
}

async function attachPublicationResearch() {
  const researchIds = report.ids.researchAreas
  const publicationIds = report.ids.publications
  for (const publication of model.publications) {
    const relatedResearch = (publication.researchIds || []).map((slug: string) => researchIds[slug]).filter(Boolean)
    if (!relatedResearch.length) continue
    await updateAndPublish('publications', publicationIds[publication.key], { relatedResearch })
  }
  report.relationships.publicationResearch = model.publications
    .filter((publication: any) => publication.researchIds?.length)
    .map((publication: any) => ({ publicationKey: publication.key, research: publication.researchIds }))
}

async function importNews() {
  const noticeIds: Record<string, number | string> = {}
  for (const news of model.public.news) {
    const data = clean({
      slug: news.id,
      eventDate: news.date,
      datePrecision: 'day',
      displayDate: news.display_date,
      title: news.title,
      summary: news.summary,
      body: news.text,
      featured: news.featured === true,
      externalUrl: news.url,
      publishAt: null,
      order: news.order,
      relatedPublications: (news.related_publications || [])
        .map((key: string) => report.ids.publications[key])
        .filter(Boolean),
    })
    const doc = await createAndPublish('news', data)
    noticeIds[news.id] = doc.id
  }
  report.ids.news = noticeIds
}

async function importHonors() {
  const honorIds: Record<string, number | string> = {}
  for (const honor of model.public.honors) {
    const data = clean({
      slug: honor.id,
      eventDate: honor.date,
      datePrecision: 'day',
      displayDate: honor.display_date,
      title: honor.title,
      description: honor.description,
      recipients: (honor.recipients || []).map((slug: string) => findPersonId(slug)).filter(Boolean),
      recipientText: honor.recipient_text,
      organization: honor.organization,
      relatedPublication: honor.related_publication
        ? report.ids.publications[honor.related_publication]
        : undefined,
      link: honor.link,
      order: honor.order,
    })
    const doc = await createAndPublish('honors', data)
    honorIds[honor.id] = doc.id
  }
  report.ids.honors = honorIds
}

async function importRecruitmentDraft() {
  const recruitment = model.recruitment
  if (!recruitment) return null
  await payload.updateGlobal({
    slug: 'recruitment',
    data: {
      title: recruitment.title,
      body: recruitment.body,
      lastConfirmedAt: recruitment.updated,
      contact: '',
      _status: 'draft',
    },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
  return { state: 'draft', sourceId: recruitment.id, lastConfirmedAt: recruitment.updated }
}

async function createAndPublish(collection: any, data: Record<string, unknown>) {
  const created = await payload.create({
    collection,
    data: { ...data, _status: 'draft' },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
  await publishLatest({ kind: 'collection', slug: collection, id: String(created.id) }, 'Phase 1 legacy import')
  const published = await payload.findByID({
    collection, id: created.id, depth: 0, draft: false, overrideAccess: false, req,
  })
  if (published._status !== 'published' || published.review?.state !== 'published') {
    throw new Error(`Record ${collection}:${created.id} did not publish`)
  }
  return published
}

async function updateAndPublish(collection: any, id: number | string, data: Record<string, unknown>) {
  await payload.update({
    collection,
    id,
    data: { ...data, _status: 'draft' },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
  await publishLatest({ kind: 'collection', slug: collection, id: String(id) }, 'Phase 1 relation import')
}

async function publishGlobal(slug: 'site-settings' | 'home-settings' | 'recruitment', data: Record<string, unknown>) {
  await payload.updateGlobal({
    slug,
    data: { ...data, _status: 'draft' },
    draft: true,
    depth: 0,
    overrideAccess: false,
    req,
  })
  await publishLatest({ kind: 'global', slug }, 'Phase 1 legacy import')
}

async function publishLatest(target: WorkflowTarget, reason: string) {
  const latest = target.kind === 'collection'
    ? await payload.findVersions({
      collection: target.slug,
      where: { and: [{ parent: { equals: target.id } }, { latest: { equals: true } }] },
      limit: 1, depth: 0, overrideAccess: false, req,
    })
    : await payload.findGlobalVersions({
      slug: target.slug,
      where: { latest: { equals: true } },
      limit: 1, depth: 0, overrideAccess: false, req,
    })
  if (!latest.docs[0]) throw new Error(`No draft version for ${target.kind === 'collection' ? target.slug : target.slug}`)
  const submitted = await executeWorkflow({
    req,
    target,
    action: 'submit',
    versionId: String(latest.docs[0].id),
    reason,
  })
  await executeWorkflow({ req, target, action: 'publish', versionId: submitted.versionId, reason })
}

function findPersonId(slug: string): number | string | undefined {
  return report.ids.people?.[slug]
}

async function readAllBibtex(publications: any[]): Promise<Map<string, string>> {
  const files = [...new Set(publications.map((publication) => publication.file))]
  const map = new Map<string, string>()
  for (const relative of files) {
    const source = await readFile(path.resolve(repositoryRoot, relative), 'utf8')
    extractBibtexEntries(source).forEach((value, key) => map.set(key, value))
  }
  return map
}

function extractBibtexEntries(source: string): Map<string, string> {
  const result = new Map<string, string>()
  const pattern = /@([a-zA-Z]+)\s*[{(]\s*([^,\s]+)\s*,/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(source))) {
    if (['string', 'comment', 'preamble'].includes(match[1].toLowerCase())) continue
    const start = match.index
    const open = source.indexOf('{', start)
    let depth = 0
    for (let index = open; index < source.length; index += 1) {
      if (source[index] === '\\') {
        index += 1
        continue
      }
      if (source[index] === '{') depth += 1
      if (source[index] === '}') depth -= 1
      if (depth === 0) {
        result.set(match[2], `${source.slice(start, index + 1)}\n`)
        pattern.lastIndex = index + 1
        break
      }
    }
  }
  return result
}

function verifySnapshot(snapshot: any, source: any) {
  const expected = {
    people: source.public.people.length,
    publications: source.publications.length,
    research: source.public.research.length,
    news: source.public.news.length,
    honors: source.public.honors.length,
    gallery: source.public.gallery.reduce((count: number, album: any) => count + (album.photos?.length || 0), 0),
  }
  const actual = {
    people: snapshot.site.people.length + snapshot.site.alumni.length,
    publications: snapshot.site.publications.length,
    research: snapshot.site.research.length,
    news: snapshot.site.news.length,
    honors: snapshot.site.honors.length,
    gallery: snapshot.site.gallery.length,
  }
  const errors: string[] = []
  for (const key of Object.keys(expected) as Array<keyof typeof expected>) {
    if (expected[key] !== actual[key]) errors.push(`${key}: expected ${expected[key]}, got ${actual[key]}`)
  }
  for (const publication of source.publications) {
    const imported = snapshot.site.publications.find((item: any) => item.id === publication.key)
    if (!imported) {
      errors.push(`missing publication ${publication.key}`)
      continue
    }
    if (imported.authorList.length !== publication.authorNames.length) {
      errors.push(`author count mismatch ${publication.key}`)
    }
    const expectedNames = publication.authorNames.map((name: any) => formatAuthorName(name))
    const actualNames = imported.authorList.map((author: any) => author.name)
    if (JSON.stringify(expectedNames) !== JSON.stringify(actualNames)) {
      errors.push(`author order mismatch ${publication.key}`)
    }
  }
  for (const area of source.public.research) {
    const imported = snapshot.site.research.find((item: any) => item.id === area.id)
    if (!imported) errors.push(`missing research ${area.id}`)
    else if (imported.paper !== area.paper) errors.push(`research paper mismatch ${area.id}`)
  }
  for (const news of source.public.news) {
    if (!snapshot.site.news.some((item: any) => item.id === news.id)) errors.push(`missing news ${news.id}`)
  }
  for (const honor of source.public.honors) {
    if (!snapshot.site.honors.some((item: any) => item.id === honor.id)) errors.push(`missing honor ${honor.id}`)
  }
  return { expected, actual, errors }
}

async function writeReports() {
  const reportPath = path.join(serverDir, 'seed', 'migration-report.json')
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  const markdown = [
    '# DOCIA Legacy 内容迁移报告',
    '',
    `- 状态：**${report.status}**`,
    `- 开始：${report.startedAt}`,
    `- 结束：${report.finishedAt || '未完成'}`,
    `- 源 HEAD：\`${report.sourceHead}\``,
    `- 公开 revision：${report.publicRevision || '未生成'}`,
    '',
    '## 数量对账',
    '',
    '```json',
    JSON.stringify(report.counts, null, 2),
    '```',
    '',
    '## 检查',
    '',
    '```json',
    JSON.stringify(report.checks || {}, null, 2),
    '```',
    '',
    '## 关系',
    '',
    '- `metadata.members` 仅导入为 relatedMembers，不自动成为作者位置关系。',
    '- `stochastic` 第四作者（零基位置 3，J. Lu）是唯一人工确认的作者—成员关系。',
    '- 论文与研究方向的关联先导入论文，再发布研究方向，最后通过新版本补上论文→方向关系。',
    '- 当前仓库没有相册照片，因此 galleryPhotos=0；没有伪造记录。',
    '- 招生源仍为草稿，只导入草稿，不公开。',
    '',
    '## 错误',
    '',
    report.errors.length ? report.errors.map((error: string) => `- ${error}`).join('\n') : '无',
    '',
  ].join('\n')
  await writeFile(path.join(repositoryRoot, 'docs', 'poc', 'migration-report.md'), markdown, 'utf8')
  console.log(`Migration report: ${reportPath}`)
}

function clean(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined))
}
