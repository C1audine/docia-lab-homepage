import { useState } from 'react';
import { usePageContent, type GalleryRecord } from '../data/page-content.tsx';
import { recordTarget } from '../data/record-links.ts';
import { S, pick } from '../i18n.ts';
import { mediaUrl } from '../ui.ts';

export function GalleryCard({ item }: { item: GalleryRecord }) {
  const site = usePageContent();
  const L = S();
  const src = mediaUrl(item.photo, site.media?.gallery);
  // 只记住当前失败的地址。快照换图时，新地址仍可重新加载。
  const [failed, setFailed] = useState<string | null>(null);
  const title = pick(item.title) || L.labels.labMoment;
  const date = pick(item.date);
  const caption = pick(item.caption);
  const credit = pick(item.credit);
  const missing = Boolean(src && src === failed);
  return (
    <figure className="gallery-card" id={recordTarget('gallery', item)}>
      <div className={missing ? 'gallery-frame is-missing' : 'gallery-frame'}>
        {src && !missing && <img src={src} alt={pick(item.alt) || title} loading="lazy" decoding="async"
          onError={() => setFailed(src)} />}
      </div>
      <figcaption>
        {date && <p className="gallery-meta">{date}</p>}
        <h3>{title}</h3>
        {caption && <p className="gallery-caption">{caption}</p>}
        {credit && <p className="gallery-credit">{L.labels.photoCredit}{credit}</p>}
      </figcaption>
    </figure>
  );
}
