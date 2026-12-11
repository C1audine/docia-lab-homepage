import type {Localized, SiteContent} from '../../data/page-content.tsx';
import {recordHref, routeHref} from '../../data/record-links.ts';
import {S, pick} from '../../i18n.ts';

type SearchType = 'page' | 'people' | 'research' | 'publications' | 'news' | 'alumni' | 'gallery' | 'honors';
export type SearchEntry = {
  type: SearchType; title: string; subtitle: string; body: string; href: string; raw: string[]; search: string;
};

const MAX_RESULTS = 30;
const TYPE_ORDER: SearchType[] = ['people','research','publications','news','alumni','gallery','honors','page'];
export const TYPE_ICON: Record<SearchType, string> = {page:'file',people:'agents',research:'network',publications:'book',news:'news',alumni:'agents',gallery:'camera',honors:'award'};
const normalise = (value: unknown) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();
const escapeRegExp = (value: string) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const flatten = (value: unknown): (string | number)[] => {
  if (value == null) return [];
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === 'object') return Object.values(value).flatMap(flatten);
  return [];
};
function entry({type, title, subtitle = '', body = '', href, extra = []}: {
  type: SearchType; title?: Localized; subtitle?: Localized; body?: Localized; href: string; extra?: unknown[];
}): SearchEntry {
  return {
    type,
    title: pick(title),
    subtitle: pick(subtitle),
    body: pick(body),
    href,
    raw: flatten([body, subtitle, title, extra]).map(value => String(value).trim()).filter(Boolean),
    search: normalise(flatten([title, subtitle, body, extra]).join(' '))
  };
}

export function buildIndex(site: SiteContent): SearchEntry[] {
  const L = S();
  const list: SearchEntry[] = [];
  const page = (id: string, title: Localized, subtitle?: Localized, body = '', extra: unknown[] = []) =>
    list.push(entry({type:'page', title, subtitle, body, href:'#/' + id, extra}));

  for (const item of site.navigation || []) {
    if (item.id === 'home') {
      page('home', item.label, site.hero?.description,
        [pick(site.name), pick(site.university)].join(' · '), ['home', site.hero?.lines]);
      continue;
    }
    const meta = site.pages?.[item.id];
    if (!meta) continue;
    let body = '';
    const extra: unknown[] = [item.id];
    if (item.id === 'contact' && site.contact) {
      const c = site.contact;
      body = [c.name, c.email, pick(c.school), pick(c.office), pick(c.street), pick(c.city)].filter(Boolean).join(' · ');
      extra.push(c.profile, c.center);
    }
    page(item.id, meta.title, meta.desc, body, extra);
  }
  // 实验属于研究方向详情，相关文本统一归入对应的研究方向条目。

  for (const item of site.research || []) {
    const related = (site.publications || []).find(paper => paper.id === item.paper);
    list.push(entry({
      type: 'research',
      title: item.title,
      subtitle: item.short,
      body: item.question,
      href: routeHref('research', item.id),
      extra: [item.id, item.detail, related?.title]
    }));
  }

  for (const paper of site.publications || []) {
    list.push(entry({
      type: 'publications',
      title: paper.title,
      subtitle: [paper.year, paper.venue].filter(Boolean).join(' · '),
      body: paper.authors,
      href: recordHref('publications', 'paper', paper),
      extra: [paper.id]
    }));
  }

  (site.people || []).forEach((person) => {
    list.push(entry({
      type: 'people',
      title: person.name,
      subtitle: [pick(person.role), pick(person.affiliation)].filter(Boolean).join(' · '),
      body: person.description,
      href: recordHref('people', 'person', person),
      extra: [person.email, person.url, person.urlLabel]
    }));
  });

  (site.alumni || []).forEach((person) => {
    const degree = [pick(person.degree), person.year].filter(Boolean).join(' ');
    list.push(entry({
      type: 'alumni',
      title: person.name,
      subtitle: [degree, pick(person.position)].filter(Boolean).join(' · '),
      body: [pick(person.destination), pick(person.location)].filter(Boolean).join(' · '),
      href: recordHref('alumni', 'alumni', person),
      extra: [person.email, person.url, person.source]
    }));
  });

  (site.gallery || []).forEach((item) => {
    list.push(entry({
      type: 'gallery',
      title: item.title || L.labels.labMoment,
      subtitle: item.date,
      body: [pick(item.caption), pick(item.credit)].filter(Boolean).join(' · '),
      href: recordHref('gallery', 'gallery', item),
      extra: [item.alt, item.caption, item.credit]
    }));
  });

  (site.news || []).forEach((item) => {
    list.push(entry({
      type: 'news',
      title: item.text,
      subtitle: item.date,
      href: recordHref('news', 'news', item),
      extra: [item.text, item.url]
    }));
  });

  (site.honors || []).forEach((item) => {
    list.push(entry({
      type: 'honors',
      title: item.title,
      subtitle: [item.year, pick(item.recipient)].filter(Boolean).join(' · '),
      body: item.note,
      href: recordHref('honors', 'honor', item),
      extra: [item.title, item.recipient]
    }));
  });

  return list;
}

export function browseEntries(site: SiteContent): SearchEntry[] {
  return (site.navigation || []).map(item => {
    const meta = site.pages?.[item.id];
    return {
      type: 'page',
      title: pick(item.label),
      subtitle: meta ? pick(meta.desc) : (item.id === 'home' ? pick(site.hero?.description) : ''),
      body: '',
      href: '#/' + item.id,
      raw: [],
      search: ''
    };
  });
}

export function rank(index: SearchEntry[], rawQuery: string) {
  const query = normalise(rawQuery);
  if (!query) return {total: 0, items: []};
  const tokens = query.split(' ').filter(Boolean);
  const ranked: {item: SearchEntry; score: number}[] = [];
  // 先要求每个搜索词都出现，再把标题精确命中、标题前缀和正文命中按旧规则排序。
  // 同分时按记录类型和标题排，保证相同快照下顺序稳定。
  for (const item of index) {
    if (!tokens.every(token => item.search.includes(token))) continue;
    const title = normalise(item.title);
    const subtitle = normalise(item.subtitle);
    const body = normalise(item.body);
    let score = 0;
    for (const token of tokens) {
      if (title === query) score += 220;
      else if (title === token) score += 150;
      else if (title.startsWith(token)) score += 95;
      else if (new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRegExp(token), 'u').test(title)) score += 70;
      else if (title.includes(token)) score += 50;
      else if (subtitle.includes(token)) score += 26;
      else if (body.includes(token)) score += 14;
      else score += 5;
    }
    if (title === query) score += 320;
    ranked.push({item, score});
  }
  ranked.sort((a, b) =>
    b.score - a.score ||
    TYPE_ORDER.indexOf(a.item.type) - TYPE_ORDER.indexOf(b.item.type) ||
    a.item.title.localeCompare(b.item.title));
  return {total: ranked.length, items: ranked.slice(0, MAX_RESULTS).map(hit => hit.item)};
}

export const queryTerms = (query: string) => normalise(query).split(' ').filter(Boolean);

export function splitHighlight(value: string, tokens: string[]) {
  if (!tokens.length) return [value];
  const pattern = tokens.slice().sort((a, b) => b.length - a.length).map(escapeRegExp).join('|');
  return value.split(new RegExp('(' + pattern + ')', 'gi'));
}

export function makeSnippet(item: SearchEntry, tokens: string[]) {
  // 可见语言匹配不到搜索词时，从同一条双语记录取命中原文，保留结果出现的上下文。
  const visible = [item.title, item.subtitle, item.body].join(' ');
  const matchesVisible = tokens.every(token => normalise(visible).includes(token));
  const fallback = matchesVisible ? null : (item.raw || [])
    .filter(value => tokens.every(token => normalise(value).includes(token)))
    .reduce((best, value) => (value.length > best.length ? value : best), '');
  const source = matchesVisible
    ? (item.body || item.subtitle || item.title)
    : (fallback || item.body || item.subtitle || item.title);
  const text = String(source || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const lower = text.toLowerCase();
  let hit = -1;
  for (const token of tokens) {
    const at = lower.indexOf(token);
    if (at >= 0 && (hit < 0 || at < hit)) hit = at;
  }
  const start = hit > 60 ? hit - 50 : 0;
  let slice = text.slice(start, start + 170);
  if (start + 170 < text.length) slice = slice.replace(/[，、；\s]+$/, '') + '…';
  if (start > 0) slice = '…' + slice;
  return slice;
}
