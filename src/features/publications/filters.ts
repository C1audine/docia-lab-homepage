// 论文筛选只处理公开数据。页面负责读取选项并渲染列表，筛选计算可以单独执行和测试。

import type {
  DirectoryRecord, PublicationFacets, PublicationFilters, PublicationRecord, ResearchRecord
} from '../../data/page-content.tsx';

export const MEMBER_PREFIX = "member:";
export const AUTHOR_PREFIX = "author:";

// 成员使用稳定 ID，关联之外的作者使用署名文本。前缀让两类作者共用一个下拉框。
export const memberValue = (id?: DirectoryRecord['id'] | null) => MEMBER_PREFIX + String(id ?? "");
export const authorValue = (name?: string | null) => AUTHOR_PREFIX + String(name ?? "");

export const emptyFilters = (): PublicationFilters => ({ year: "", person: "", research: "", kind: "" });

export function hasActiveFilters(filters?: Partial<PublicationFilters> | null) {
  return Object.values(filters || {}).some(Boolean);
}

// 从已发布论文提取实际可用的选项，成员和研究方向按站点编辑顺序排列。
export function buildPublicationFacets(
  publications: readonly PublicationRecord[] | null | undefined,
  people: readonly DirectoryRecord[] = [],
  alumni: readonly DirectoryRecord[] = [],
  research: readonly ResearchRecord[] = []
): PublicationFacets {
  const papers: readonly PublicationRecord[] = Array.isArray(publications) ? publications : [];
  const allPeople = [...people, ...alumni];
  const years = new Set<number>();
  const memberIds = new Set<DirectoryRecord['id']>();
  const authorNames = new Set<string>();
  const researchIds = new Set<ResearchRecord['id']>();
  const kinds = new Set<string>();

  for (const paper of papers) {
    if (paper.year != null) years.add(paper.year);
    for (const id of paper.members || []) memberIds.add(id);
    for (const author of paper.authorList || []) {
      if (author?.name && !author.member) authorNames.add(author.name);
    }
    for (const id of paper.research || []) researchIds.add(id);
    if (paper.kind) kinds.add(paper.kind);
  }

  const members = allPeople
    .filter((person) => memberIds.has(person.id))
    .map((person) => ({ id: person.id, name: person.name }));

  const authors = [...authorNames].sort((a, b) => a.localeCompare(b, "en"));

  const researchAreas = research
    .filter((item) => researchIds.has(item.id))
    .map((item) => ({ id: item.id, title: item.title }));

  const knownKinds = ["article", "inproceedings"].filter((kind) => kinds.has(kind));
  const otherKinds = [...kinds].filter((kind) => !knownKinds.includes(kind)).sort();
  const orderedKinds = [...knownKinds, ...otherKinds];

  return {
    years: [...years].sort((a, b) => Number(b) - Number(a)),
    members,
    authors,
    research: researchAreas,
    kinds: orderedKinds
  };
}

export function filterPublications(
  publications: readonly PublicationRecord[] | null | undefined,
  filters: Partial<PublicationFilters> | null = {}
): PublicationRecord[] {
  // 空字段代表“全部”。选择多个条件时，每篇论文需要同时满足这些条件。
  const { year = "", person = "", research = "", kind = "" } = filters || {};

  const papers: readonly PublicationRecord[] = Array.isArray(publications) ? publications : [];
  return papers.filter(paper => {
    if (year && String(paper.year) !== String(year)) return false;
    if (kind && paper.kind !== kind) return false;
    if (research && !(paper.research || []).includes(research)) return false;

    if (person.startsWith(MEMBER_PREFIX)) {
      return (paper.members || []).includes(person.slice(MEMBER_PREFIX.length));
    }
    if (person.startsWith(AUTHOR_PREFIX)) {
      const name = person.slice(AUTHOR_PREFIX.length);
      return (paper.authorList || []).some((author) => author?.name === name);
    }
    if (person) return false;

    return true;
  });
}
