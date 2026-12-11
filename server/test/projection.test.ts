import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPublicProjection } from '../src/services/projection.ts'

const published = { _status: 'published', review: { state: 'published' } }
const media = {
  id: 10,
  filename: 'portrait.webp',
  mimeType: 'image/webp',
  ...published,
}
const person = {
  id: 1,
  slug: 'jie-lu',
  name: { en: 'Jie Lu', zh: '陆杰' },
  role: 'faculty',
  membershipStatus: 'current',
  title: { en: 'Professor' },
  interests: [{ value: { en: 'Optimization', zh: '优化' } }],
  email: 'private@example.org',
  emailPublic: false,
  photo: media,
  order: 1,
  ...published,
}
const draftPerson = {
  id: 2,
  slug: 'draft-person',
  name: { en: 'Draft Person' },
  role: 'phd',
  membershipStatus: 'current',
  order: 2,
  ...published,
  _status: 'draft',
}
const publication = {
  id: 20,
  citationKey: 'stochastic',
  title: 'Stochastic Proximal Method',
  year: 2023,
  entryType: 'article',
  venue: 'IEEE L-CSS',
  doi: 'https://doi.org/10.1109/LCSYS.2023.3244740',
  authors: [
    { displayName: 'C. Qiu', memberConfirmed: false, member: { id: 9 } },
    { displayName: 'J. Lu', memberConfirmed: true, member: { id: 1 } },
  ],
  relatedMembers: [{ id: 1 }, { id: 2 }],
  relatedResearch: [{ id: 40 }, { id: 41 }, 40],
  selected: true,
  order: 1,
  ...published,
}
const futureNews = {
  id: 30,
  slug: 'future-news',
  eventDate: '2099-01-01',
  datePrecision: 'day',
  title: { en: 'Future' },
  body: { en: 'Not public' },
  order: 1,
  ...published,
}
const currentNews = {
  id: 31,
  slug: 'current-news',
  eventDate: '2023-01-01',
  datePrecision: 'day',
  title: { en: 'Current' },
  body: { en: 'Public news text' },
  relatedPublications: [{ id: 20 }],
  order: 2,
  ...published,
}
const galleryMedia = {
  id: 11,
  filename: 'photo.webp',
  mimeType: 'image/webp',
  ...published,
}
const researchArea = {
  id: 40,
  slug: 'multi-agent-control',
  title: { en: 'Multi-agent coordination' },
  summary: { en: 'Summary' },
  question: { en: 'Question?' },
  body: { en: 'Body text' },
  icon: 'agents',
  demo: 'network',
  relatedPublications: [{ id: 20 }],
  order: 2,
  ...published,
}
const honor = {
  id: 50,
  slug: 'best-paper',
  eventDate: '2024-05-01',
  datePrecision: 'day',
  title: { en: 'Best paper' },
  recipients: [{ id: 1 }],
  description: { en: 'Award note' },
  order: 1,
  ...published,
}
const galleryAlbum = {
  id: 60,
  slug: 'lab-day',
  eventDate: '2024-06-01',
  datePrecision: 'day',
  title: { en: 'Lab day' },
  description: { en: 'A good day' },
  photos: [{
    id: 'row-a',
    stableId: 'photo-a',
    image: galleryMedia,
    alt: { en: 'Group photo' },
    credit: 'DOCIA',
  }],
  order: 1,
  ...published,
}

function projection() {
  return buildPublicProjection({
    siteSettings: {
      labName: 'DOCIA Lab',
      fullName: { en: 'DOCIA Lab' },
      university: { en: 'ShanghaiTech University' },
      url: 'https://docia.org',
      contact: { email: 'public@example.org' },
      presentation: { palette: {}, navigation: [], pages: {}, media: {}, hero: {}, experiment: {} },
    },
    homeSettings: {
      selectedPublicationsCount: 2,
      momentsCount: 0,
    },
    people: [person, draftPerson],
    publications: [publication, { ...publication, id: 21, citationKey: 'draft', _status: 'draft' }],
    researchAreas: [researchArea, { ...researchArea, id: 41, slug: 'draft-research', _status: 'draft' }],
    news: [futureNews, currentNews, { ...currentNews, id: 32, slug: 'draft-news', _status: 'draft' }],
    honors: [honor, { ...honor, id: 51, slug: 'draft-honor', _status: 'draft' }],
    galleryAlbums: [galleryAlbum],
    now: new Date('2026-12-04T12:00:00.000Z'),
  })
}

test('公开投影排除草稿和未来新闻', () => {
  const result = projection()
  assert.deepEqual(result.site.people.map((item: any) => item.id), ['jie-lu'])
  assert.deepEqual(result.site.publications.map((item: any) => item.id), ['stochastic'])
  assert.deepEqual(result.site.news.map((item: any) => item.id), ['current-news'])
})

test('只有已确认作者位置才产生成员关联，外部作者保持顺序', () => {
  const publicationView = projection().site.publications[0]
  assert.deepEqual(publicationView.authorList, [
    { name: 'C. Qiu' },
    { name: 'J. Lu', member: 'jie-lu' },
  ])
  assert.equal(publicationView.authors, 'C. Qiu and J. Lu')
  assert.deepEqual(publicationView.members, ['jie-lu'])
})

test('公开论文关系使用前端筛选所需的稳定 slug，排除未发布的关联', () => {
  const site = projection().site
  assert.deepEqual(site.publications[0].members, [person.slug])
  assert.deepEqual(site.publications[0].research, [researchArea.slug])
})

test('私有邮箱、草稿图片和非公开字段不进入 DTO', () => {
  const result = projection()
  const personView = result.site.people[0] as any
  assert.equal(personView.email, '')
  assert.equal(personView.photo, '/api/v1/public/media/10')
  assert.equal(result.media['10'].filename, 'portrait.webp')
  const serialized = JSON.stringify(result.site)
  assert.equal(serialized.includes('private@example.org'), false)
  assert.equal(serialized.includes('draft-person'), false)
  assert.equal(serialized.includes('Draft Person'), false)
})

test('DOI 归一化且 BibTeX 来自同一作者顺序', () => {
  const result = projection()
  assert.equal((result.site.publications[0] as any).doi, '10.1109/lcsys.2023.3244740')
  assert.match(result.bibtex.stochastic, /author = \{C\. Qiu and J\. Lu\}/)
  assert.match(result.bibtex.stochastic, /journal = \{IEEE L-CSS\}/)
})

test('研究方向、荣誉和相册映射到兼容 DTO', () => {
  const result = projection()
  assert.deepEqual(result.site.research, [{
    id: 'multi-agent-control',
    icon: 'agents',
    demo: 'network',
    title: { en: 'Multi-agent coordination' },
    short: { en: 'Summary' },
    question: { en: 'Question?' },
    detail: { en: 'Body text' },
    paper: 'stochastic',
  }])
  assert.deepEqual(result.site.honors, [{
    id: 'best-paper',
    year: 2024,
    title: { en: 'Best paper' },
    recipient: { en: 'Jie Lu', zh: '陆杰' },
    note: { en: 'Award note' },
  }])
  assert.deepEqual(result.site.gallery, [{
    id: 'lab-day/photo-a',
    photo: '/api/v1/public/media/11',
    date: '2024-06-01',
    title: { en: 'Lab day' },
    caption: { en: 'A good day' },
    credit: 'DOCIA',
    alt: { en: 'Group photo' },
  }])
  assert.equal(JSON.stringify(result.site).includes('draft-research'), false)
  assert.equal(JSON.stringify(result.site).includes('draft-honor'), false)
})
