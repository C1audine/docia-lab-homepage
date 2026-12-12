export const PUBLIC_SCHEMA_VERSION = 1 as const

export type BilingualText = {
  en: string
  zh?: string
}

/**
 * 公开 API 的论文结构。id 使用 citation key，成员和研究方向使用与公开条目一致的
 * slug。前端根据这些值生成筛选项，并在快照刷新后继续使用相同的筛选条件。
 */
export type PublicPublication = {
  id: string
  year: number
  title: string
  authors: string
  authorList: Array<{ name: string; member?: string }>
  venue: string
  doi: string
  url: string
  selected: boolean
  kind: string
  research: string[]
  members: string[]
  links: Array<{ label: string; url: string }>
}

export type LegacySite = {
  brand: string
  name: BilingualText
  university: BilingualText
  url: string
  palette: unknown
  navigation: unknown[]
  pages: Record<string, unknown>
  media: Record<string, unknown>
  hero: Record<string, unknown>
  research: unknown[]
  publications: PublicPublication[]
  people: unknown[]
  alumni: unknown[]
  gallery: unknown[]
  news: unknown[]
  honors: unknown[]
  contact: Record<string, unknown>
  experiment: Record<string, unknown>
  home: Record<string, unknown>
}

export type PublicSiteEnvelope = {
  schemaVersion: typeof PUBLIC_SCHEMA_VERSION
  revision: string
  data: LegacySite
}

export type PublicRevision = {
  schemaVersion: typeof PUBLIC_SCHEMA_VERSION
  revision: string
}

export function publicRevision(value: number | string): string {
  const revision = String(value)
  if (!/^(0|[1-9]\d*)$/.test(revision)) {
    throw new Error('Public revision must be a non-negative integer string')
  }
  return revision
}

export function createSiteEnvelope(
  revision: number | string,
  data: LegacySite,
): PublicSiteEnvelope {
  return {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    revision: publicRevision(revision),
    data,
  }
}

export function createRevisionDto(revision: number | string): PublicRevision {
  return {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    revision: publicRevision(revision),
  }
}

export function nextRevision(current: number): number {
  if (!Number.isSafeInteger(current) || current < 0 || current === Number.MAX_SAFE_INTEGER) {
    throw new Error('Invalid or exhausted public revision')
  }
  return current + 1
}

export function emptyLegacySite(): LegacySite {
  return {
    brand: 'DOCIA Lab',
    name: { en: 'DOCIA Lab' },
    university: { en: '' },
    url: '',
    palette: {},
    navigation: [],
    pages: {},
    media: {},
    hero: {},
    research: [],
    publications: [],
    people: [],
    alumni: [],
    gallery: [],
    news: [],
    honors: [],
    contact: {},
    experiment: {},
    home: {},
  }
}
