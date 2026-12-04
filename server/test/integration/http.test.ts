import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

const CMS_URL = (process.env.CMS_URL || 'http://127.0.0.1:3300').replace(/\/+$/, '')
const editorCredentials = {
  email: process.env.DOCIA_BOOTSTRAP_EDITOR_EMAIL || 'editor@docia.local',
  password: process.env.DOCIA_BOOTSTRAP_EDITOR_PASSWORD || 'local-editor-only-2026',
}
const publisherCredentials = {
  email: process.env.DOCIA_BOOTSTRAP_PUBLISHER_EMAIL || 'publisher@docia.local',
  password: process.env.DOCIA_BOOTSTRAP_PUBLISHER_PASSWORD || 'local-publisher-only-2026',
}
const adminCredentials = {
  email: process.env.DOCIA_SEED_ADMIN_EMAIL || 'admin@docia.local',
  password: process.env.DOCIA_SEED_ADMIN_PASSWORD || 'local-admin-only-2026',
}

type ApiResult = { status: number; body: any; headers: Headers }

async function api(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<ApiResult> {
  const response = await fetch(`${CMS_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(options.token ? { authorization: `JWT ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(20_000),
  })
  const text = await response.text()
  let body: any = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { status: response.status, body, headers: response.headers }
}

async function login(email: string, password: string): Promise<string> {
  const result = await api('/api/users/login', { method: 'POST', body: { email, password } })
  assert.equal(result.status, 200, `login failed for ${email}: ${JSON.stringify(result.body)}`)
  assert.equal(typeof result.body?.token, 'string')
  return result.body.token
}

async function latestVersionId(token: string, collection: string, id: number | string): Promise<string> {
  const query = new URLSearchParams({
    'where[parent][equals]': String(id),
    limit: '1',
    depth: '0',
    sort: '-updatedAt',
  })
  const result = await api(`/api/${collection}/versions?${query}`, { token })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  const versionId = result.body?.docs?.[0]?.id
  assert.ok(versionId, 'expected a persisted version')
  return String(versionId)
}

async function workflow(
  token: string,
  action: 'submit' | 'publish' | 'withdraw',
  target: Record<string, unknown>,
  versionId: string,
  reason: string,
) {
  return api(`/api/workflow/${action}`, {
    method: 'POST',
    token,
    body: { target, versionId, reason },
  })
}

async function publicRevision(): Promise<number> {
  const result = await api('/api/v1/public/revision')
  assert.equal(result.status, 200)
  return Number(result.body.revision)
}

async function publicSite(): Promise<any> {
  const result = await api('/api/v1/public/site')
  assert.equal(result.status, 200)
  return result.body
}

test('真实 PostgreSQL CMS：权限、版本、草稿隔离、撤回、审计和公开 API', { timeout: 120_000 }, async (t) => {
  const editorToken = await login(editorCredentials.email, editorCredentials.password)
  const publisherToken = await login(publisherCredentials.email, publisherCredentials.password)
  const adminToken = await login(adminCredentials.email, adminCredentials.password)
  const editorMe = await api('/api/users/me', { token: editorToken })
  assert.equal(editorMe.status, 200)
  const editorUserId = editorMe.body.user.id
  const suffix = randomUUID().slice(0, 8)
  const slug = `it-person-${suffix}`
  let personId: number | undefined
  let publishedVersionId = ''

  await t.test('未认证 CMS 内容和草稿查询被拒绝', async () => {
    assert.equal((await api('/api/people')).status, 403)
    assert.equal((await api('/api/users')).status, 403)
    assert.equal((await api('/api/people?draft=true&limit=1')).status, 403)
    assert.equal((await api('/api/v1/public/site?draft=true')).status, 400)
    assert.equal((await api('/api/v1/public/site?depth=5')).status, 400)
  })

  await t.test('编辑者创建草稿，不能直接发布或提升角色', async () => {
    const created = await api('/api/people?draft=true', {
      method: 'POST',
      token: editorToken,
      body: {
        slug,
        name: { en: `Integration Person ${suffix}` },
        role: 'phd',
        membershipStatus: 'current',
        title: { en: 'Integration tester' },
        order: 900,
        _status: 'draft',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    personId = created.body.doc.id
    assert.ok(personId)

    const directPublish = await api(`/api/people/${personId}?draft=true`, {
      method: 'PATCH',
      token: editorToken,
      body: { _status: 'published' },
    })
    assert.equal(directPublish.status, 403)

    const escalation = await api(`/api/users/${editorUserId}`, {
      method: 'PATCH',
      token: editorToken,
      body: { role: 'publisher' },
    })
    assert.ok([200, 403].includes(escalation.status), `unexpected escalation status ${escalation.status}`)
    const me = await api('/api/users/me', { token: editorToken })
    assert.equal(me.status, 200)
    assert.equal(me.body.user.role, 'editor')

    const versionId = await latestVersionId(editorToken, 'people', personId)
    const restore = await api(`/api/people/versions/${versionId}`, {
      method: 'POST',
      token: editorToken,
      body: { id: versionId },
    })
    assert.ok(restore.status >= 400, 'generic version restoration must not be allowed')
  })

  await t.test('编辑者提交后仍不能发布，发布者发布指定版本', async () => {
    assert.ok(personId)
    const versionId = await latestVersionId(editorToken, 'people', personId)
    const submitted = await workflow(
      editorToken,
      'submit',
      { kind: 'collection', slug: 'people', id: String(personId) },
      versionId,
      'integration submit',
    )
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body))
    assert.equal(submitted.body.state, 'inReview')

    const submittedVersionId = await latestVersionId(editorToken, 'people', personId)
    const forbiddenPublish = await workflow(
      editorToken,
      'publish',
      { kind: 'collection', slug: 'people', id: String(personId) },
      submittedVersionId,
      'editor must not publish',
    )
    assert.equal(forbiddenPublish.status, 403)

    const revisionBefore = await publicRevision()
    const published = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'people', id: String(personId) },
      submittedVersionId,
      'integration publish',
    )
    assert.equal(published.status, 200, JSON.stringify(published.body))
    assert.equal(published.body.state, 'published')
    publishedVersionId = String(published.body.versionId)
    const revisionAfter = await publicRevision()
    assert.equal(revisionAfter, revisionBefore + 1)

    const site = await publicSite()
    const record = site.data.people.find((person: any) => person.id === slug)
    assert.ok(record, 'published person must be in the public snapshot')
    assert.equal(record.name.en, `Integration Person ${suffix}`)
  })

  await t.test('已发布记录的后续草稿不改变公开快照或 revision', async () => {
    assert.ok(personId)
    const revision = await publicRevision()
    const draft = await api(`/api/people/${personId}?draft=true`, {
      method: 'PATCH',
      token: editorToken,
      body: { name: { en: `Draft Name ${suffix}` } },
    })
    assert.equal(draft.status, 200, JSON.stringify(draft.body))
    assert.equal(await publicRevision(), revision)
    const site = await publicSite()
    const record = site.data.people.find((person: any) => person.id === slug)
    assert.equal(record.name.en, `Integration Person ${suffix}`)

    const versionId = await latestVersionId(editorToken, 'people', personId)
    assert.equal((await workflow(
      editorToken,
      'submit',
      { kind: 'collection', slug: 'people', id: String(personId) },
      versionId,
      'submit draft update',
    )).status, 200)
    const submittedVersionId = await latestVersionId(editorToken, 'people', personId)
    const published = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'people', id: String(personId) },
      submittedVersionId,
      'publish draft update',
    )
    assert.equal(published.status, 200, JSON.stringify(published.body))
    publishedVersionId = String(published.body.versionId)
    const updated = await publicSite()
    assert.equal(updated.data.people.find((person: any) => person.id === slug).name.en, `Draft Name ${suffix}`)
    assert.equal(Number(updated.revision), revision + 1)
  })

  await t.test('未来新闻和不完整引用被拒绝且不改变 revision', async () => {
    const futureSlug = `it-future-${suffix}`
    const revision = await publicRevision()
    const created = await api('/api/news?draft=true', {
      method: 'POST',
      token: publisherToken,
      body: {
        slug: futureSlug,
        eventDate: '2099-01-01T00:00:00.000Z',
        datePrecision: 'day',
        title: { en: 'Future test news' },
        body: { en: 'Must never become public.' },
        _status: 'draft',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    const newsId = created.body.doc.id
    const versionId = await latestVersionId(publisherToken, 'news', newsId)
    assert.equal((await workflow(
      publisherToken,
      'submit',
      { kind: 'collection', slug: 'news', id: String(newsId) },
      versionId,
      'future submission',
    )).status, 200)
    const submittedVersionId = await latestVersionId(publisherToken, 'news', newsId)
    const rejected = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'news', id: String(newsId) },
      submittedVersionId,
      'future publish',
    )
    assert.equal(rejected.status, 409, JSON.stringify(rejected.body))
    assert.equal(await publicRevision(), revision)
    const site = await publicSite()
    assert.equal(site.data.news.some((item: any) => item.id === futureSlug), false)
  })

  await t.test('发布中途失败会整笔回滚，不产生公开半状态', async () => {
    const key = `it-rollback-${suffix}`
    const revision = await publicRevision()
    const created = await api('/api/publications?draft=true', {
      method: 'POST',
      token: publisherToken,
      body: {
        citationKey: key,
        title: 'Rollback boundary test',
        year: 2026,
        entryType: 'misc',
        authors: [
          { displayName: 'Valid Author', memberConfirmed: false },
          // A newline cannot be represented in self-contained BibTeX. The
          // projection therefore fails after the content update has begun.
          { displayName: 'Invalid\nAuthor', memberConfirmed: false },
        ],
        originalBibtex: '@misc{rollback, title={Rollback boundary test}}',
        resolvedBibtex: '@misc{rollback, title={Rollback boundary test}}',
        academicStatus: 'published',
        _status: 'draft',
      },
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    const id = created.body.doc.id
    const versionId = await latestVersionId(publisherToken, 'publications', id)
    assert.equal((await workflow(
      publisherToken,
      'submit',
      { kind: 'collection', slug: 'publications', id: String(id) },
      versionId,
      'rollback submit',
    )).status, 200)
    const submittedVersionId = await latestVersionId(publisherToken, 'publications', id)
    const failed = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'publications', id: String(id) },
      submittedVersionId,
      'rollback publish',
    )
    assert.equal(failed.status, 500, JSON.stringify(failed.body))
    assert.equal(await publicRevision(), revision)
    const site = await publicSite()
    assert.equal(site.data.publications.some((publication: any) => publication.id === key), false)
    const latest = await api(`/api/publications/versions?${new URLSearchParams({
      'where[parent][equals]': String(id),
      limit: '1',
      depth: '0',
      sort: '-updatedAt',
    })}`, { token: publisherToken })
    assert.equal(latest.status, 200)
    assert.equal(latest.body.docs[0].version._status, 'draft')
    assert.equal(latest.body.docs[0].version.review.state, 'inReview')
  })

  await t.test('公开 BibTeX、ETag、媒体私有和审计日志', async () => {
    const bib = await fetch(`${CMS_URL}/api/v1/public/publications/stochastic/bibtex`, {
      signal: AbortSignal.timeout(20_000),
    })
    assert.equal(bib.status, 200)
    const text = await bib.text()
    assert.match(text, /C\. Qiu and S\. Zhu and Z\. Ou and J\. Lu/)
    assert.match(text, /@article\{stochastic,/)
    assert.equal((await fetch(`${CMS_URL}/api/v1/public/publications.bib`)).status, 200)
    assert.equal((await api('/api/v1/public/media/999999')).status, 404)

    const site = await api('/api/v1/public/site')
    const etag = site.headers.get('etag')
    assert.ok(etag)
    assert.equal(site.headers.get('cache-control'), 'no-cache')
    const conditional = await fetch(`${CMS_URL}/api/v1/public/site`, {
      headers: { 'if-none-match': etag as string },
    })
    assert.equal(conditional.status, 304)

    const audit = await api('/api/content-events?limit=20&depth=0', { token: adminToken })
    assert.equal(audit.status, 200, JSON.stringify(audit.body))
    assert.ok(audit.body.docs.some((event: any) => event.action === 'publish'))
    assert.equal((await api('/api/content-events?limit=20&depth=0')).status, 403)
  })

  await t.test('媒体上传、公开授权访问和私有路由隔离', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z4xoAAAAASUVORK5CYII=',
      'base64',
    )
    const form = new FormData()
    form.set('file', new Blob([png], { type: 'image/png' }), 'integration-probe.png')
    // Payload REST multipart expects document fields in the `_payload` JSON
    // field. Sending `_status` as a sibling field is silently ignored and
    // leaves req.data undefined.
    form.set('_payload', JSON.stringify({ _status: 'draft' }))
    const createdResponse = await fetch(`${CMS_URL}/api/media?draft=true`, {
      method: 'POST',
      headers: { authorization: `JWT ${editorToken}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    })
    const created = await createdResponse.json()
    assert.equal(createdResponse.status, 201, JSON.stringify(created))
    const mediaId = created.doc.id
    const mediaVersion = await latestVersionId(editorToken, 'media', mediaId)
    assert.equal((await workflow(
      editorToken,
      'submit',
      { kind: 'collection', slug: 'media', id: String(mediaId) },
      mediaVersion,
      'media submit',
    )).status, 200)
    const submittedMediaVersion = await latestVersionId(publisherToken, 'media', mediaId)
    const publishedMedia = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'media', id: String(mediaId) },
      submittedMediaVersion,
      'media publish',
    )
    assert.equal(publishedMedia.status, 200, JSON.stringify(publishedMedia.body))

    const mediaSlug = `it-media-${suffix}`
    const person = await api('/api/people?draft=true', {
      method: 'POST',
      token: publisherToken,
      body: {
        slug: mediaSlug,
        name: { en: `Media Probe ${suffix}` },
        role: 'phd',
        membershipStatus: 'current',
        photo: mediaId,
        order: 901,
        _status: 'draft',
      },
    })
    assert.equal(person.status, 201, JSON.stringify(person.body))
    const personId = person.body.doc.id
    const personVersion = await latestVersionId(publisherToken, 'people', personId)
    assert.equal((await workflow(
      publisherToken,
      'submit',
      { kind: 'collection', slug: 'people', id: String(personId) },
      personVersion,
      'media person submit',
    )).status, 200)
    const submittedPersonVersion = await latestVersionId(publisherToken, 'people', personId)
    const publishedPerson = await workflow(
      publisherToken,
      'publish',
      { kind: 'collection', slug: 'people', id: String(personId) },
      submittedPersonVersion,
      'media person publish',
    )
    assert.equal(publishedPerson.status, 200, JSON.stringify(publishedPerson.body))
    const site = await publicSite()
    const projected = site.data.people.find((item: any) => item.id === mediaSlug)
    assert.ok(projected.photo)
    const publicImage = await fetch(`${CMS_URL}${projected.photo}`, { signal: AbortSignal.timeout(20_000) })
    assert.equal(publicImage.status, 200)
    assert.equal(publicImage.headers.get('content-type'), 'image/png')
    assert.equal((await publicImage.arrayBuffer()).byteLength, png.byteLength)
    assert.equal((await api(`/api/media/${mediaId}`)).status, 403)

    await workflow(
      publisherToken,
      'withdraw',
      { kind: 'collection', slug: 'people', id: String(personId) },
      String(publishedPerson.body.versionId),
      'media person withdraw',
    )
    await workflow(
      publisherToken,
      'withdraw',
      { kind: 'collection', slug: 'media', id: String(mediaId) },
      String(publishedMedia.body.versionId),
      'media withdraw',
    )
    const after = await publicSite()
    assert.equal(after.data.people.some((item: any) => item.id === mediaSlug), false)
    assert.equal((await fetch(`${CMS_URL}${projected.photo}`)).status, 404)
  })

  await t.test('发布者撤回后记录和 revision 一致更新', async () => {
    assert.ok(personId)
    assert.ok(publishedVersionId)
    const revision = await publicRevision()
    const withdrawn = await workflow(
      publisherToken,
      'withdraw',
      { kind: 'collection', slug: 'people', id: String(personId) },
      publishedVersionId,
      'integration withdraw',
    )
    assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.body))
    assert.equal(withdrawn.body.state, 'withdrawn')
    assert.equal(await publicRevision(), revision + 1)
    const site = await publicSite()
    assert.equal(site.data.people.some((person: any) => person.id === slug), false)
  })
})
