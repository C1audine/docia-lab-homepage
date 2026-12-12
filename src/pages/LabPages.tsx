import { Fragment } from 'react';
import { usePageContent } from '../data/page-content.tsx';
import { recordTarget } from '../data/record-links.ts';
import { GalleryCard } from '../components/GalleryCard.tsx';
import { Icon } from '../components/Icon.tsx';
import { EmptyState, ExternalLink, PageHead } from '../components/PageElements.tsx';
import { S, pick } from '../i18n.ts';

export function GalleryPage() {
  const site = usePageContent();
  const L = S();
  return (
    <>
      <PageHead id="gallery" />
      {site.gallery.length ? (
        <div className="container page-body"><div className="gallery-grid">
          {site.gallery.map(item => <GalleryCard key={item.id} item={item} />)}
        </div></div>
      ) : <EmptyState title={L.empty.photosTitle} text={L.empty.photosText} />}
    </>
  );
}

export function NewsPage() {
  const site = usePageContent();
  const L = S();
  return (
    <>
      <PageHead id="news" />
      {site.news.length ? (
        <div className="container page-body"><ol className="news-list">
          {site.news.map(item => (
            <li className="news-item" id={recordTarget('news', item)} key={item.id}>
              <span className="news-date">{pick(item.date)}</span>
              <p className="news-text">
                {item.url ? <ExternalLink url={item.url} className="news-link">{pick(item.text)} ↗</ExternalLink> : pick(item.text)}
              </p>
            </li>
          ))}
        </ol></div>
      ) : <EmptyState title={L.empty.newsTitle} text={L.empty.newsText} />}
    </>
  );
}

export function HonorsPage() {
  const site = usePageContent();
  const L = S();
  return (
    <>
      <PageHead id="honors" />
      {site.honors.length ? (
        <div className="container page-body"><ol className="honors-list">
          {site.honors.map(item => (
            <li className="honor-item" id={recordTarget('honor', item)} key={item.id}>
              <span className="honor-year">{item.year}</span>
              <div className="honor-body">
                <h3>{pick(item.title)}</h3>
                {pick(item.recipient) && <p>{pick(item.recipient)}</p>}
                {pick(item.note) && <p className="honor-note">{pick(item.note)}</p>}
              </div>
            </li>
          ))}
        </ol></div>
      ) : <EmptyState title={L.empty.honorsTitle} text={L.empty.honorsText} />}
    </>
  );
}

export function ContactPage() {
  const site = usePageContent();
  const c = site.contact;
  const L = S();
  const address = [c.school, site.university, c.office, c.street, c.city];
  return (
    <>
      <PageHead id="contact" />
      <div className="container page-body contact-grid">
        <article>
          <span className="contact-icon"><Icon name="mail" size={23} /></span>
          <h2>{L.heading.writeToLab}</h2><p>{c.name} · {L.labels.labDirector}</p>
          <a className="contact-mail" href={`mailto:${c.email}`}>{c.email}</a>
          <p><ExternalLink url={c.profile}>{L.link.facultyHomepage}</ExternalLink></p>
        </article>
        <article>
          <span className="contact-icon"><Icon name="location" size={23} /></span>
          <h2>{L.heading.findUs}</h2>
          <address>{address.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{pick(line)}</Fragment>)}</address>
          <ExternalLink url={c.center}>{L.link.starCenter}</ExternalLink>
        </article>
      </div>
    </>
  );
}
