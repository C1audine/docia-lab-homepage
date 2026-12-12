import { createContext, useContext, type ReactNode } from 'react';

// 文件数据和 CMS 快照中的文案都可能是单语或双语，组件统一按当前语言取值。
export type Localized<T = string> = T | { en: T; zh?: T };

type RecordId = string | number;

type PageMetadata = { title: Localized; desc: Localized };
type HomeSection = { enabled?: boolean; count?: number };

export type ResearchRecord = {
  id: string;
  icon: string;
  demo?: string;
  title: Localized;
  short?: Localized;
  question?: Localized;
  detail?: Localized;
  paper?: string;
};

export type PublicationRecord = {
  id: string;
  title: string;
  year: number;
  venue: string;
  authors: string;
  authorList?: { name: string; member?: RecordId }[];
  url?: string;
  selected?: boolean;
  kind?: string;
  research?: string[];
  members?: RecordId[];
};

export type DirectoryRecord = {
  id: RecordId;
  name: Localized;
  url?: string;
  urlLabel?: Localized;
  email?: string;
  photo?: string;
};

export type MemberRecord = DirectoryRecord & {
  group?: string;
  role?: Localized;
  affiliation?: Localized;
  description?: Localized;
};

export type AlumniRecord = DirectoryRecord & {
  year?: number;
  degree?: Localized;
  position?: Localized;
  location?: Localized;
  destination?: Localized;
  source?: string;
};

export type GalleryRecord = {
  id: RecordId;
  title?: Localized;
  date?: Localized;
  photo?: string;
  alt?: Localized;
  caption?: Localized;
  credit?: Localized;
};

type NewsRecord = {
  id: RecordId;
  date?: Localized;
  text: Localized;
  url?: string;
};

type HonorRecord = {
  id: RecordId;
  year: number;
  title: Localized;
  recipient?: Localized;
  note?: Localized;
};

type LabContact = {
  name?: string;
  email?: string;
  school?: Localized;
  office?: Localized;
  street?: Localized;
  city?: Localized;
  profile?: string;
  center?: string;
};

// 公开快照只读模型。字段可选性兼顾已发布旧数据与刚初始化的空快照。
export type SiteContent = {
  brand: string;
  name: Localized;
  university: Localized;
  url: string;
  palette: Record<string, string>;
  navigation: { id: string; label: Localized }[];
  pages: Record<string, PageMetadata | undefined>;
  media: { people?: string; alumni?: string; gallery?: string };
  hero: { lines?: Localized<string[]>; description?: Localized };
  research: ResearchRecord[];
  publications: PublicationRecord[];
  people: MemberRecord[];
  alumni: AlumniRecord[];
  gallery: GalleryRecord[];
  news: NewsRecord[];
  honors: HonorRecord[];
  contact: LabContact;
  experiment: Record<string, unknown>;
  home: { research?: HomeSection; selected_publications?: HomeSection; moments?: HomeSection };
};

export type PublicationFilters = {
  year: string;
  person: string;
  research: string;
  kind: string;
};

export type PublicationFacets = {
  years: number[];
  members: Pick<DirectoryRecord, 'id' | 'name'>[];
  authors: string[];
  research: Pick<ResearchRecord, 'id' | 'title'>[];
  kinds: string[];
};

// 组件读取路由已采用的快照。实验运行中收到更新时，原来的参数仍由旧快照提供。
const PageContent = createContext<SiteContent | null>(null);

export function PageContentProvider({ site, children }: { site: SiteContent; children: ReactNode }) {
  return <PageContent.Provider value={site}>{children}</PageContent.Provider>;
}

export function usePageContent(): SiteContent {
  const site = useContext(PageContent);
  if (!site) throw new Error('A public site snapshot is required to render a page.');
  return site;
}
