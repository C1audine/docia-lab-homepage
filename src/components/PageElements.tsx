import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import { recordTarget } from '../data/record-links.ts';
import { usePageContent, type PublicationRecord } from '../data/page-content.tsx';
import { S, pick } from '../i18n.ts';

type LinkProps = { url?: string; children: ReactNode };

export function ExternalLink({ url, children, className = 'text-link' }: LinkProps & { className?: string }) {
  return <a className={className} href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export function ActionLink({ url, children, icon, kind = 'primary' }: LinkProps & { icon: string; kind?: 'primary' | 'outline' }) {
  return <a className={`btn ${kind}`} href={url}><Icon name={icon} size={17} />{children}</a>;
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="container page-body"><div className="empty-state"><h2>{title}</h2><p>{text}</p></div></div>;
}

export function PageHead({ id }: { id: string }) {
  const site = usePageContent();
  const page = site.pages[id];
  return <div className="subhead"><div className="container"><h1>{pick(page?.title)}</h1><p>{pick(page?.desc)}</p></div></div>;
}

export function Paper({ paper }: { paper: PublicationRecord }) {
  return (
    <article className="paper-row" id={recordTarget('paper', paper)}>
      <span className="paper-year">{paper.year}</span>
      <div>
        <p className="venue">{paper.venue}</p>
        <h3><ExternalLink url={paper.url} className="paper-title">{paper.title}</ExternalLink></h3>
        <p className="authors">{paper.authors}</p>
      </div>
      <ExternalLink url={paper.url} className="paper-link">{S().link.viewPaper}</ExternalLink>
    </article>
  );
}
