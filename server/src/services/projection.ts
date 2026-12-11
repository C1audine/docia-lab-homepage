import {
  emptyLegacySite,
  type BilingualText,
  type LegacySite,
  type PublicPublication,
} from '../../../shared/public-contract.ts'
import {
  formatAuthorList,
  normalizeDoi,
  publicationToBibtex,
  relationId,
  type BibtexPublication,
} from '../../../shared/publications.ts'
import { isNewsPublicAt } from '../../../shared/workflow.ts'

type Doc = Record<string, any>

export type StoredMedia = {
  filename: string
  mimeType: string
}

export type PublicProjection = {
  site: LegacySite
  media: Record<string, StoredMedia>
  bibtex: Record<string, string>
}

function bilingual(value: unknown): BilingualText {
  const record = value && typeof value === 'object' ? value as Doc : {}
  const result: BilingualText = { en: String(record.en || '') }
  if (typeof record.zh === 'string' && record.zh) result.zh = record.zh
  return result
}

function dateOnly(value: unknown): string {
  const text = String(value || '')
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : ''
}

function byOrderThenId(a: Doc, b: Doc): number {
  return Number(a.order ?? 100) - Number(b.order ?? 100) || String(a.slug || a.citationKey || '').localeCompare(String(b.slug || b.citationKey || ''))
}

function isPublished(doc: Doc): boolean {
  return doc?._status === 'published' && doc?.review?.state === 'published'
}

/**
 * Payload 的关系字段可能返回记录对象或数据库 ID。先统一取出数据库 ID，
 * 再从已发布记录索引中查出公开 slug，供前端和成员或研究方向条目匹配。
 * 已撤回、尚未发布和缺失的关系会被过滤。去重时保留首次出现的位置。
 */
function publicSlugs(relations: unknown[], publishedById: Map<string, Doc>): string[] {
  const slugs = relations
    .map((relation) => publishedById.get(relationId(relation))?.slug as string | undefined)
    .filter((slug): slug is string => Boolean(slug))
  return [...new Set(slugs)]
}

function safeUrl(value: unknown): string {
  const url = String(value || '')
  return /^https?:\/\//i.test(url) ? url : ''
}

function personUrl(person: Doc): string {
  return safeUrl(person.website) || safeUrl(person.scholarUrl) || safeUrl(person.orcid) || safeUrl(person.githubUrl)
}

function deriveDescription(interests: Doc[] = []): BilingualText | undefined {
  if (!Array.isArray(interests) || !interests.length) return undefined
  const values = interests.map((item) => bilingual(item.value))
  const en = values.map((item) => item.en).filter(Boolean)
  const zh = values.map((item) => item.zh || item.en).filter(Boolean)
  return {
    en: en.length ? `Research interests include ${en.join(', ')}.` : '',
    zh: zh.length ? `研究兴趣包括${zh.join('、')}。` : '',
  }
}

function projectContact(contact: Doc = {}): Record<string, unknown> {
  const address = contact.address || {}
  const postal = String(address.postal_code || '')
  const country = String(address.country || '').toUpperCase()
  const countryEn = country === 'CN' ? 'China' : String(address.country || '')
  const countryZh = country === 'CN' ? '中国' : String(address.country || '')
  const city = bilingual(address.city)
  const enCity = [[city.en, postal].filter(Boolean).join(' '), countryEn].filter(Boolean).join(', ')
  const zhCity = [countryZh, city.zh || city.en, postal].filter(Boolean).join(' ')
  return {
    name: String(contact.name || ''),
    email: String(contact.email || ''),
    school: bilingual(contact.school),
    office: bilingual(contact.office),
    street: bilingual(address.street),
    city: { en: enCity, zh: zhCity },
    profile: safeUrl(contact.profile),
    center: safeUrl(contact.center),
  }
}

function publicMedia(
  value: unknown,
  media: Record<string, StoredMedia>,
): string {
  if (!value || typeof value !== 'object') return ''
  const doc = value as Doc
  if (!isPublished(doc)) return ''
  const id = relationId(doc)
  const filename = String(doc.filename || '')
  const mimeType = String(doc.mimeType || '')
  if (!id || !filename || !mimeType || filename !== doc.filename || filename.includes('/') || filename.includes('\\')) return ''
  media[id] = { filename, mimeType }
  return `/api/v1/public/media/${encodeURIComponent(id)}`
}

/**
 * 把 CMS 中的发布记录投影为公开站点所需的字段，同时生成公开媒体白名单和
 * BibTeX 导出。调用方在发布事务中把三项写入同一份快照。
 */
export function buildPublicProjection(input: {
  siteSettings: Doc
  homeSettings: Doc
  people: Doc[]
  publications: Doc[]
  news: Doc[]
  researchAreas: Doc[]
  honors: Doc[]
  galleryAlbums: Doc[]
  now?: Date
}): PublicProjection {
  const now = input.now || new Date()
  const people = input.people.filter(isPublished).sort(byOrderThenId)
  const researchAreas = input.researchAreas.filter(isPublished).sort(byOrderThenId)
  const publications = input.publications.filter(isPublished).sort((a, b) =>
    Number(b.year || 0) - Number(a.year || 0) || byOrderThenId(a, b))
  // 关系查询使用数据库 ID，生成的公开条目和筛选值使用对应记录的稳定标识。
  const publicationById = new Map(publications.map((publication) => [relationId(publication), publication]))
  const peopleById = new Map(people.map((person) => [relationId(person), person]))
  const researchById = new Map(researchAreas.map((area) => [relationId(area), area]))
  const media: Record<string, StoredMedia> = {}
  const bibtex: Record<string, string> = {}

  const projectedPublications = publications.map((publication): PublicPublication => {
    const authors = ((publication.authors || []) as Doc[]).map((author) => ({
      displayName: String(author.displayName || ''),
      memberConfirmed: author.memberConfirmed === true,
      member: relationId(author.member),
    }))
    // 作者顺序随题录保留。只有显式确认且成员已发布的作者关系才附带成员 slug。
    const authorList = authors.map((author) => {
      const member: string | undefined = author.memberConfirmed ? peopleById.get(author.member)?.slug : undefined
      return { name: author.displayName, ...(member ? { member } : {}) }
    })
    // 论文编辑页还能单独维护关联成员。这些关系用于筛选，作者位置仍由作者列表决定。
    const relatedMembers = publicSlugs(publication.relatedMembers || [], peopleById)
    const doi = publication.doi ? normalizeDoi(publication.doi) : ''
    const exportInput: BibtexPublication = {
      citationKey: String(publication.citationKey),
      entryType: String(publication.entryType),
      title: String(publication.title),
      year: Number(publication.year),
      venue: String(publication.venue || ''),
      doi,
      url: safeUrl(publication.url),
      volume: String(publication.volume || ''),
      number: String(publication.number || ''),
      pages: String(publication.pages || ''),
      publisher: String(publication.publisher || ''),
      note: String(publication.note || ''),
      authors,
    }
    bibtex[String(publication.citationKey)] = publicationToBibtex(exportInput)
    return {
      id: String(publication.citationKey),
      year: Number(publication.year),
      title: String(publication.title),
      authors: formatAuthorList(authors),
      authorList,
      venue: String(publication.venue || ''),
      doi,
      url: safeUrl(publication.url) || (doi ? `https://doi.org/${doi}` : ''),
      selected: publication.selected === true,
      kind: String(publication.entryType),
      research: publicSlugs(publication.relatedResearch || [], researchById),
      members: [...new Set([
        ...relatedMembers,
        ...authorList.flatMap((author) => author.member ? [author.member] : []),
      ])],
      links: (publication.links || []).map((link: Doc) => ({
        label: String(link.label || ''),
        url: safeUrl(link.url),
      })).filter((link: Doc) => link.label && link.url),
    }
  })

  const projectedResearch = researchAreas
    .map((area) => {
      const relatedPublications = (area.relatedPublications || [])
        .map(relationId)
        .filter((id: string) => publicationById.has(id))
      const firstKey = relatedPublications
        .map((id: string) => publicationById.get(id)?.citationKey)
        .find(Boolean)
      return {
        id: String(area.slug),
        icon: String(area.icon || 'network'),
        demo: String(area.demo || ''),
        title: bilingual(area.title),
        short: area.summary ? bilingual(area.summary) : undefined,
        question: area.question ? bilingual(area.question) : { en: '', zh: '' },
        detail: bilingual(area.body),
        paper: String(firstKey || ''),
      }
    })

  const projectedPeople = people.map((person) => ({
    id: String(person.slug),
    name: bilingual(person.name),
    group: person.role === 'faculty' ? 'pi' : 'students',
    role: person.title ? bilingual(person.title) : String(person.role),
    affiliation: person.affiliation ? bilingual(person.affiliation) : bilingual(input.siteSettings.university),
    description: deriveDescription(person.interests),
    url: personUrl(person),
    urlLabel: bilingual(person.websiteLabel || { en: 'Personal website', zh: '个人主页' }),
    email: person.emailPublic === true ? String(person.email || '') : '',
    photo: publicMedia(person.photo, media),
  }))

  const projectedAlumni = people.map((person) => ({
    id: String(person.slug),
    name: bilingual(person.name),
    degree: person.degree ? bilingual(person.degree) : String(person.role),
    year: person.graduationYear ?? undefined,
    position: person.position ? bilingual(person.position) : undefined,
    destination: person.destination ? bilingual(person.destination) : undefined,
    location: person.location ? bilingual(person.location) : undefined,
    source: safeUrl(person.source),
    url: personUrl(person),
    email: person.emailPublic === true ? String(person.email || '') : '',
    photo: publicMedia(person.photo, media),
  }))

  const projectedNews = input.news
    .filter(isPublished)
    .map((item): Doc => ({ ...item, eventDate: dateOnly(item.eventDate) }))
    .filter((item) => isNewsPublicAt(item, now))
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || byOrderThenId(a, b))
    .map((item) => {
      const relatedPublications = (item.relatedPublications || [])
        .map(relationId)
        .filter((id: string) => publicationById.has(id))
      const first = relatedPublications.map((id: string) => publicationById.get(id)).find(Boolean)
      const firstDoi = first?.doi ? normalizeDoi(first.doi) : ''
      const image = publicMedia(item.image, media)
      return {
        id: String(item.slug),
        date: item.displayDate ? bilingual(item.displayDate) : item.eventDate,
        title: bilingual(item.title),
        summary: item.summary ? bilingual(item.summary) : undefined,
        text: bilingual(item.body),
        featured: item.featured === true,
        relatedPublications,
        ...(image ? { image } : {}),
        ...(safeUrl(item.externalUrl) ? { url: safeUrl(item.externalUrl) } : first ? {
          url: safeUrl(first.url) || (firstDoi ? `https://doi.org/${firstDoi}` : ''),
        } : {}),
      }
    })

  const honorsWithDates = input.honors
    .filter(isPublished)
    .filter((honor: Doc) => Boolean(dateOnly(honor.eventDate)))
    .sort((a: Doc, b: Doc) =>
      dateOnly(b.eventDate).localeCompare(dateOnly(a.eventDate)) || byOrderThenId(a, b))
  const projectedHonors = honorsWithDates.map((honor: Doc) => {
    let recipient: BilingualText | undefined
    if (honor.recipientText?.en || honor.recipientText?.zh) {
      recipient = bilingual(honor.recipientText)
    } else {
      const names = (honor.recipients || [])
        .map(relationId)
        .filter((id: string) => peopleById.has(id))
        .map((id: string) => bilingual(peopleById.get(id)?.name))
      if (names.length === 1) recipient = names[0]
      else if (names.length > 1) {
        recipient = {
          en: names.map((name: BilingualText) => name.en).join(', '),
          zh: names.map((name: BilingualText) => name.zh || name.en).join('、'),
        }
      }
    }
    const note = honor.description ? bilingual(honor.description) : honor.organization ? bilingual(honor.organization) : undefined
    return {
      id: String(honor.slug),
      year: Number(dateOnly(honor.eventDate).slice(0, 4)),
      title: bilingual(honor.title),
      ...(recipient ? { recipient } : {}),
      ...(note ? { note } : {}),
    }
  })

  const projectedGallery = input.galleryAlbums
    .filter(isPublished)
    .sort((a, b) => dateOnly(b.eventDate).localeCompare(dateOnly(a.eventDate)) || byOrderThenId(a, b))
    .flatMap((album) => (album.photos || []).flatMap((photo: Doc) => {
      const image = publicMedia(photo.image, media)
      const stableId = String(photo.stableId || '').trim()
      if (!image || !stableId) return []
      return [{
        id: `${String(album.slug)}/${stableId}`,
        photo: image,
        date: album.displayDate ? bilingual(album.displayDate) : dateOnly(album.eventDate) || undefined,
        title: bilingual(album.title),
        caption: album.description ? bilingual(album.description) : undefined,
        credit: String(photo.credit || ''),
        alt: photo.alt ? bilingual(photo.alt) : bilingual(album.title),
      }]
    }))

  const presentation = input.siteSettings.presentation || {}
  const settings = emptyLegacySite()
  const site: LegacySite = {
    ...settings,
    brand: String(input.siteSettings.labName || ''),
    name: bilingual(input.siteSettings.fullName),
    university: bilingual(input.siteSettings.university),
    url: safeUrl(input.siteSettings.url),
    palette: presentation.palette || {},
    navigation: Array.isArray(presentation.navigation) ? presentation.navigation : [],
    pages: presentation.pages || {},
    media: presentation.media || {},
    hero: presentation.hero || {},
    experiment: presentation.experiment || {},
    contact: projectContact(input.siteSettings.contact),
    home: {
      research: { enabled: input.homeSettings.researchEnabled !== false },
      selected_publications: {
        enabled: input.homeSettings.selectedPublicationsEnabled !== false,
        count: Number(input.homeSettings.selectedPublicationsCount ?? 2),
      },
      moments: {
        enabled: input.homeSettings.momentsEnabled !== false,
        count: Number(input.homeSettings.momentsCount ?? 3),
      },
    },
    people: projectedPeople.filter((_, index) => people[index].membershipStatus === 'current'),
    alumni: projectedAlumni.filter((_, index) => people[index].membershipStatus === 'alumni'),
    research: projectedResearch,
    publications: projectedPublications,
    news: projectedNews,
    honors: projectedHonors,
    gallery: projectedGallery,
  }

  return { site, media, bibtex }
}
