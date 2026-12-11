import { useRef, type ChangeEvent } from 'react';
import { usePageContent, type Localized, type PublicationFilters } from '../data/page-content.tsx';
import { ExternalLink, PageHead, Paper } from '../components/PageElements.tsx';
import {
  authorValue, buildPublicationFacets, emptyFilters, filterPublications,
  hasActiveFilters, memberValue
} from '../features/publications/filters.ts';
import { publicationStatsMarkup } from '../features/publications/statistics.ts';
import { S, fill, pick } from '../i18n.ts';

function FilterOptions<T>({ items, valueOf, labelOf }: { items: T[]; valueOf: (item: T) => string; labelOf: (item: T) => string }) {
  return items.map(item => {
    const value = valueOf(item);
    return <option key={value} value={value}>{labelOf(item)}</option>;
  });
}

type FilterProps = { filters: PublicationFilters; onFiltersChange: (next: PublicationFilters) => void };

function PublicationFilterPanel({ filters, onFiltersChange, count }: FilterProps & { count: number }) {
  const site = usePageContent();
  const F = S().filters;
  const typeLabels: Partial<Record<string, Localized>> = F.types;
  const facets = buildPublicationFacets(site.publications, site.people, site.alumni, site.research);
  const firstSelect = useRef<HTMLSelectElement>(null);
  const update = (key: keyof PublicationFilters) => (event: ChangeEvent<HTMLSelectElement>) =>
    onFiltersChange({ ...filters, [key]: event.currentTarget.value });
  // 重置筛选后把焦点归还第一个控件，键盘用户可继续从同一位置操作。
  function reset() {
    onFiltersChange(emptyFilters());
    firstSelect.current?.focus();
  }
  return (
    <div className="publication-filters" role="group" aria-label={F.label}>
      <div className="filter-field">
        <label htmlFor="pub-filter-year">{F.year}</label>
        <select id="pub-filter-year" ref={firstSelect} data-pub-filter="year" value={filters.year} onChange={update('year')}>
          <option value="">{F.allYears}</option>
          <FilterOptions items={facets.years} valueOf={String} labelOf={String} />
        </select>
      </div>
      <div className="filter-field">
        <label htmlFor="pub-filter-person">{F.person}</label>
        <select id="pub-filter-person" data-pub-filter="person" value={filters.person} onChange={update('person')}>
          <option value="">{F.allPeople}</option>
          {facets.members.length > 0 && <optgroup label={F.members}>
            <FilterOptions items={facets.members} valueOf={person => memberValue(person.id)} labelOf={person => pick(person.name)} />
          </optgroup>}
          {facets.authors.length > 0 && <optgroup label={F.coauthors}>
            <FilterOptions items={facets.authors} valueOf={authorValue} labelOf={name => name} />
          </optgroup>}
        </select>
      </div>
      <div className="filter-field">
        <label htmlFor="pub-filter-research">{F.research}</label>
        <select id="pub-filter-research" data-pub-filter="research" value={filters.research} onChange={update('research')}>
          <option value="">{F.allResearch}</option>
          <FilterOptions items={facets.research} valueOf={area => area.id} labelOf={area => pick(area.title)} />
        </select>
      </div>
      <div className="filter-field">
        <label htmlFor="pub-filter-kind">{F.type}</label>
        <select id="pub-filter-kind" data-pub-filter="kind" value={filters.kind} onChange={update('kind')}>
          <option value="">{F.allTypes}</option>
          <FilterOptions items={facets.kinds} valueOf={kind => kind} labelOf={kind => pick(typeLabels[kind]) || kind} />
        </select>
      </div>
      <div className="filter-meta">
        <p className="filter-count" id="publication-count" role="status" aria-live="polite">
          {fill(F.showing, { shown: count, total: site.publications.length })}
        </p>
        <button type="button" className="filter-reset" data-pub-reset="" onClick={reset} hidden={!hasActiveFilters(filters)}>
          {F.reset}
        </button>
      </div>
    </div>
  );
}

export function PublicationsPage({ filters, onFiltersChange }: FilterProps) {
  const site = usePageContent();
  const L = S();
  const items = filterPublications(site.publications, filters);
  return (
    <>
      <PageHead id="publications" />
      <div className="container page-body">
        <div className="source-line source-line-end">
          <ExternalLink url={site.contact.profile}>{L.link.facultyPublications}</ExternalLink>
        </div>
        <figure className="pub-stats" id="publication-stats"
          dangerouslySetInnerHTML={{ __html: publicationStatsMarkup(site.publications) }} />
        <PublicationFilterPanel filters={filters} onFiltersChange={onFiltersChange} count={items.length} />
        <div className="publication-list" id="publication-list">
          {items.map(paper => <Paper key={paper.id} paper={paper} />)}
        </div>
        <div className="empty-state publication-empty" id="publication-empty" hidden={items.length > 0}>
          <h2>{L.filters.emptyTitle}</h2><p>{L.filters.emptyText}</p>
        </div>
      </div>
    </>
  );
}
