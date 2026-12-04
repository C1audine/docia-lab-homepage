export type PublicationAuthor = {
  displayName: string
  memberConfirmed?: boolean
  member?: string | { id?: string | number } | null
}

export type BibtexPublication = {
  citationKey: string
  entryType: string
  title: string
  year: number
  venue?: string
  doi?: string
  url?: string
  volume?: string
  number?: string
  pages?: string
  publisher?: string
  note?: string
  authors: PublicationAuthor[]
}

const DOI_PREFIX = /^(?:doi\s*:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i

export function normalizeDoi(value: unknown): string {
  if (value == null) return ''
  const normalized = String(value).trim().replace(DOI_PREFIX, '').trim().toLowerCase()
  if (!normalized) return ''
  if (!/^10\.\d{4,9}\/\S+$/i.test(normalized)) {
    throw new Error('Invalid DOI; expected 10.<registrant>/<suffix>')
  }
  return normalized
}

export function relationId(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'object' && 'id' in value) return String(value.id ?? '')
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  return ''
}

export function formatAuthorList(authors: PublicationAuthor[]): string {
  const names = authors.map((author) => author.displayName.trim()).filter(Boolean)
  const hasOthers = names.some((name) => /^others$/i.test(name))
  const people = names.filter((name) => !/^others$/i.test(name))
  if (!people.length) return ''
  let result: string
  if (people.length === 1) result = people[0]
  else if (people.length === 2) result = `${people[0]} and ${people[1]}`
  else result = `${people.slice(0, -1).join(', ')}, and ${people.at(-1)}`
  return hasOthers ? `${result} et al.` : result
}

function bibtexText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
}

function bibtexField(name: string, value: unknown): string {
  const text = bibtexText(value)
  if (!text) return ''
  if (/[\r\n]/.test(text)) throw new Error(`BibTeX field ${name} must be single-line`)
  return `  ${name} = {${text}},\n`
}

/**
 * Canonical, self-contained export for the simple entry types used by the PoC.
 * The original source remains separately stored for provenance; this export is
 * generated from the same approved structured fields and never re-links names.
 */
export function publicationToBibtex(publication: BibtexPublication): string {
  const key = bibtexText(publication.citationKey)
  const type = bibtexText(publication.entryType).toLowerCase()
  if (!key || /[\s{},()\\]/.test(key)) throw new Error('Invalid BibTeX citation key')
  if (!/^[a-z][a-z0-9]*$/i.test(type)) throw new Error('Invalid BibTeX entry type')
  if (!publication.authors.length) throw new Error('BibTeX export requires authors')

  const author = publication.authors.map((author) => bibtexText(author.displayName)).join(' and ')
  let output = `@${type}{${key},\n`
  output += bibtexField('author', author)
  output += bibtexField('title', publication.title)
  if (type === 'article') output += bibtexField('journal', publication.venue)
  else if (type === 'inproceedings') output += bibtexField('booktitle', publication.venue)
  else if (type === 'techreport') output += bibtexField('institution', publication.venue)
  else output += bibtexField('howpublished', publication.venue)
  output += bibtexField('year', publication.year)
  output += bibtexField('volume', publication.volume)
  output += bibtexField('number', publication.number)
  output += bibtexField('pages', publication.pages)
  output += bibtexField('publisher', publication.publisher)
  output += bibtexField('note', publication.note)
  const doi = publication.doi ? normalizeDoi(publication.doi) : ''
  output += bibtexField('doi', doi)
  output += bibtexField('url', publication.url || (doi ? `https://doi.org/${doi}` : ''))
  return `${output.replace(/,\n$/, '\n')}}\n`
}

export function exportBibtex(publications: BibtexPublication[]): string {
  return publications.map(publicationToBibtex).join('\n')
}
