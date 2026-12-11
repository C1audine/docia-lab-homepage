import { useState } from 'react';
import { usePageContent, type AlumniRecord, type DirectoryRecord } from '../data/page-content.tsx';
import { recordTarget } from '../data/record-links.ts';
import { ActionLink, ExternalLink, PageHead } from '../components/PageElements.tsx';
import { ResearchArt } from '../components/ResearchArtwork.tsx';
import { S, fill, pick } from '../i18n.ts';
import { initials, mediaUrl } from '../ui.ts';

function Portrait({ person, small = false }: { person: DirectoryRecord; small?: boolean }) {
  const site = usePageContent();
  const directory = small ? site.media?.alumni || site.media?.people : site.media?.people;
  const src = mediaUrl(person.photo, directory);
  // 只记住当前失败的地址。快照换图时，新地址仍可重新加载。
  const [failed, setFailed] = useState<string | null>(null);
  const hasPhoto = Boolean(src && src !== failed);
  const name = pick(person.name);
  const Element = small ? 'span' : 'div';
  const className = small ? 'avatar-sm' : 'profile-art';
  return (
    <Element className={hasPhoto ? `${className} has-photo` : className}
      aria-hidden={!hasPhoto || undefined}>
      {!small && <ResearchArt type="contour" />}
      <span aria-hidden="true">{initials(name)}</span>
      {hasPhoto && (
        <img src={src} alt={fill(S().labels.portraitAlt, { name })} loading="lazy" decoding="async"
          onError={() => setFailed(src)} />
      )}
    </Element>
  );
}

function RecordLinks({ person }: { person: DirectoryRecord }) {
  if (!person.url && !person.email) return null;
  return (
    <div className="record-links">
      {person.url && <ExternalLink url={person.url}>{pick(person.urlLabel) || S().link.homepage}</ExternalLink>}
      {person.email && <a className="text-link" href={`mailto:${person.email}`}>{person.email}</a>}
    </div>
  );
}

export function PeoplePage() {
  const site = usePageContent();
  const L = S();
  const groups = [['pi', L.heading.principalInvestigators], ['students', L.heading.students]];
  return (
    <>
      <PageHead id="people" />
      <div className="container page-body">
        {groups.map(([group, label]) => {
          const members = site.people.filter(person => (person.group || 'pi') === group);
          return members.length ? (
            <section className="people-group" key={group}>
              <h2>{label}</h2>
              {members.map(person => (
                <article className="person-record" id={recordTarget('person', person)} key={person.id}>
                  <Portrait person={person} />
                  <div>
                    <p className="venue">{pick(person.role)}</p>
                    <h3>{pick(person.name)}</h3>
                    <p>{pick(person.affiliation)} · {pick(site.university)}</p>
                    <p>{pick(person.description)}</p>
                    <RecordLinks person={person} />
                  </div>
                </article>
              ))}
            </section>
          ) : null;
        })}
        <div className="feature-band people-alumni">
          <div><h2>{L.heading.alumni}</h2><p>{L.text.formerMembers}</p></div>
          <ActionLink url="#/alumni" icon="agents" kind="outline">{L.link.alumniDestinations}</ActionLink>
        </div>
      </div>
    </>
  );
}

function AlumniRow({ person }: { person: AlumniRecord }) {
  const L = S();
  const place = [pick(person.position), pick(person.location)].filter(Boolean).join(' · ');
  const degree = person.year ? fill(L.labels.degreeLine, { degree: pick(person.degree) }) : pick(person.degree);
  return (
    <article className="alumni-row" id={recordTarget('alumni', person)}>
      <div className="grad-year">
        {person.year ? <>{person.year}<small>{L.labels.graduation}</small></> : <span className="grad-year-unknown" aria-hidden="true">—</span>}
      </div>
      <div className="alumni-person">
        <Portrait person={person} small />
        <div>
          {degree && <p className="venue">{degree}</p>}
          <h3>{pick(person.name)}</h3>
          <RecordLinks person={person} />
        </div>
      </div>
      <div className="placement">
        {pick(person.destination) && <strong>{pick(person.destination)}</strong>}
        {place && <p>{place}</p>}
        {person.source && <ExternalLink url={person.source}>{L.link.yearbook}</ExternalLink>}
      </div>
    </article>
  );
}

export function AlumniPage() {
  const site = usePageContent();
  return (
    <>
      <PageHead id="alumni" />
      <div className="container page-body">
        <div className="directory-heading"><h2>{S().heading.afterDocia}</h2></div>
        {site.alumni.map(person => <AlumniRow key={person.id} person={person} />)}
      </div>
    </>
  );
}
