import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// The existing repository intentionally remains plain JavaScript. Import-only
// reuse keeps the migration tied to the same parser and validation rules.
// These modules are not present in the runtime Docker image; this script is
// migration tooling executed from a source checkout, so production builds only
// need to ignore their declarations.
// @ts-ignore migration-only source dependency outside the server image
import { loadContent } from '../../scripts/lib/content.js'
// @ts-ignore migration-only source dependency outside the server image
import { formatAuthorName } from '../../scripts/loaders/bibtex.js'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repository = path.resolve(serverDir, '..')
const model: any = await loadContent({ today: new Date('2026-12-04T12:00:00+08:00') })
const person = model.public.people.find((item: any) => item.id === 'jie-lu')
const publication = model.public.publications.find((item: any) => item.key === 'stochastic')
const news = model.public.news.find((item: any) => item.id === '2023-01-01-stochastic-paper')
if (!person || !publication || !news) throw new Error('Required real PoC source records were not publicly available')

const bibPath = path.resolve(repository, publication.file)
const bibSource = await readFile(bibPath, 'utf8')
const originalBibtex = extractSingleEntry(bibSource, publication.key)
const extraction = {
  source: {
    repositoryHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim(),
    person: person.file,
    publication: publication.file,
    publicationLine: publication.line,
    publicationMetadata: publication.metadataFile,
    news: news.file,
    note: 'metadata.members is preserved as relatedMembers; it does not prove an author-position relation.',
    // Explicitly reviewed against the real author string. This is deliberately
    // not derived from the legacy first-initial/last-name heuristic.
    confirmedAuthorRelation: {
      authorPosition: 3,
      person: 'jie-lu',
      reviewNote: 'Maintainer-confirmed zero-based author position 3 (J. Lu) maps to the jie-lu profile.',
    },
  },
  siteSettings: {
    labName: model.site.name,
    fullName: model.site.full_name,
    university: model.site.university,
    url: model.site.url,
    defaultLanguage: model.site.default_language,
    contact: model.site.contact,
    social: model.site.social || {},
    presentation: model.presentation,
  },
  homeSettings: {
    researchEnabled: model.home.research.enabled !== false,
    selectedPublicationsEnabled: model.home.selected_publications.enabled !== false,
    selectedPublicationsCount: model.home.selected_publications.count,
    momentsEnabled: model.home.moments.enabled !== false,
    momentsCount: model.home.moments.count,
  },
  person: {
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
  },
  publication: {
    citationKey: publication.key,
    title: publication.title,
    year: publication.year,
    entryType: publication.type,
    venue: publication.venue,
    doi: publication.doi,
    authors: publication.authorNames.map((name: any) => ({
      displayName: formatAuthorName(name),
      parsedName: name,
      member: null,
      memberConfirmed: false,
    })),
    relatedMemberSlugs: publication.members,
    originalBibtex,
    resolvedBibtex: originalBibtex,
    url: publication.url,
    volume: publication.volume,
    number: publication.number,
    pages: publication.pages,
    publisher: publication.publisher,
    note: publication.note,
    academicStatus: 'published',
    selected: publication.selected,
    order: publication.order,
  },
  news: {
    slug: news.id,
    eventDate: news.date,
    datePrecision: 'day',
    displayDate: news.display_date,
    title: news.title,
    summary: news.summary,
    body: news.text,
    featured: news.featured === true,
    externalUrl: news.url,
    relatedCitationKeys: news.related_publications,
    publishAt: null,
    order: news.order,
  },
}

await writeFile(
  path.join(serverDir, 'seed', 'poc-content.json'),
  `${JSON.stringify(extraction, null, 2)}\n`,
  'utf8',
)
console.log('Extracted real PoC content: jie-lu / stochastic / 2023-01-01-stochastic-paper')

function extractSingleEntry(source: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`@[a-zA-Z]+\\s*[{(]\\s*${escaped}\\s*,`).exec(source)
  if (!match || match.index == null) throw new Error(`Cannot locate raw BibTeX entry ${key}`)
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
    if (depth === 0) return `${source.slice(start, index + 1)}\n`
  }
  throw new Error(`Unclosed BibTeX entry ${key}`)
}
