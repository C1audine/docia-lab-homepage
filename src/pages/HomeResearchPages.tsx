import { useLayoutEffect, useRef } from 'react';
import { usePageContent, type ResearchRecord } from '../data/page-content.tsx';
import { routeHref } from '../data/record-links.ts';
import { Icon } from '../components/Icon.tsx';
import { GalleryCard } from '../components/GalleryCard.tsx';
import { ActionLink, PageHead, Paper } from '../components/PageElements.tsx';
import { ResearchArt } from '../components/ResearchArtwork.tsx';
import { experiment, mountExperiment } from '../features/experiments/experiment.ts';
import { renderDistributedDemo, mountDistributedDemo } from '../features/experiments/experiment-distributed.ts';
import { renderOptimizerDemo, mountOptimizerDemo } from '../features/experiments/experiment-optimizer.ts';
import { terrainMarkup, trackDescent } from '../features/experiments/terrain.ts';
import { S, pick } from '../i18n.ts';

type Demo = {
  render: (settings: Record<string, unknown>) => string;
  mount: (root: HTMLElement, settings: Record<string, unknown>) => () => void;
};

// 用固定的演示清单把每个研究方向绑定到原有算法，空白或未知配置只显示研究介绍。
const researchDemos: Record<string, Demo | undefined> = {
  network: { render: experiment, mount: mountExperiment },
  distributed: { render: renderDistributedDemo, mount: mountDistributedDemo },
  optimizer: { render: renderOptimizerDemo, mount: mountOptimizerDemo }
};

function demoFor(item: ResearchRecord) {
  return item.demo && Object.hasOwn(researchDemos, item.demo) ? researchDemos[item.demo] : undefined;
}

function ResearchCards({ withDemos = false }: { withDemos?: boolean }) {
  const site = usePageContent();
  const demoLabel = S().researchDemo.cardJump;
  return (
    <div className="research-grid">
      {site.research.map(item => {
        const href = routeHref('research', item.id);
        const title = pick(item.title);
        const description = pick(item.short);
        return (
          <div className="research-cell" key={item.id}>
            <a href={href} className="research-card">
              <ResearchArt type={item.icon} />
              <div><h3>{title}</h3>{description && <p>{description}</p>}</div>
            </a>
            {withDemos && demoFor(item) && (
              <a className="card-demo-link" href={href} data-demo-jump={item.id} aria-label={`${demoLabel}: ${title}`}>
                <Icon name="play" size={12} />{demoLabel}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

// 科研绘图保留原 SVG 结构。组件提交到 DOM 后挂接滚动监听，卸载时由 effect 清理。
function Terrain() {
  const ref = useRef<HTMLElement>(null);
  const markup = terrainMarkup();
  useLayoutEffect(() => {
    if (ref.current) return trackDescent(ref.current);
  }, [markup]);
  return <figure ref={ref} className="terrain" aria-label={S().terrain.figureAria}
    dangerouslySetInnerHTML={{ __html: markup }} />;
}

function HomeMoments() {
  const site = usePageContent();
  const L = S();
  const options = site.home?.moments;
  const items = site.gallery.slice(0, options?.count ?? 3);
  if (!items.length || options?.enabled === false) return null;
  return (
    <section className="container home-moments">
      <div className="section-head">
        <div><h2>{L.heading.lifeAtDocia}</h2></div>
        <a href="#/gallery" className="text-link">{L.link.viewAllMoments}</a>
      </div>
      <div className="gallery-grid">{items.map(item => <GalleryCard key={item.id} item={item} />)}</div>
    </section>
  );
}

export function HomePage() {
  const site = usePageContent();
  const L = S();
  // 新建数据库的公开快照可能尚无首页文案，此时保留页面外壳并按空标题行处理。
  const heroLines = pick(site.hero.lines);
  const lines: string[] = Array.isArray(heroLines) ? heroLines : [];
  const options = site.home;
  const publications = site.publications;
  const selected = publications.some(paper => 'selected' in paper) ?
    publications.filter(paper => paper.selected === true) : publications;
  const papers = selected.slice(0, options?.selected_publications?.count ?? 2);
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <h1>{lines.map((line, i) => i === lines.length - 1 ? <em key={i}>{line}</em> : <span key={i}>{line}</span>)}</h1>
            <p>{pick(site.hero.description)}</p>
            <div className="hero-actions">
              <ActionLink url="#/research/multi-agent-control" icon="network" kind="outline">{L.link.trySimulation}</ActionLink>
              <ActionLink url="#/research" icon="book">{L.link.exploreResearch}</ActionLink>
            </div>
          </div>
          <Terrain />
        </div>
      </section>
      {options?.research?.enabled !== false && (
        <section className="research-section">
          <div className="container">
            <div className="section-head">
              <div><h2>{L.heading.whatWeStudy}</h2></div>
              <a href="#/research" className="text-link">{L.link.exploreAll}</a>
            </div>
            <ResearchCards />
          </div>
        </section>
      )}
      {options?.selected_publications?.enabled !== false && papers.length > 0 && (
        <section className="container home-pubs">
          <div className="section-head">
            <div><h2>{L.heading.selectedPublications}</h2></div>
            <a href="#/publications" className="text-link">{L.link.allPublications}</a>
          </div>
          {papers.map(paper => <Paper key={paper.id} paper={paper} />)}
        </section>
      )}
      <HomeMoments />
    </>
  );
}

// React 管理演示容器；原绘图器只操作容器内部，使计时器和手动图表更新互不冲突。
// 切换页面或实际应用新快照后，清理旧演示并用新配置重新挂载。
function ResearchDemo({ demo }: { demo: Demo }) {
  const ref = useRef<HTMLDivElement>(null);
  const { experiment: settings } = usePageContent();
  const markup = demo.render(settings);
  useLayoutEffect(() => {
    if (ref.current) return demo.mount(ref.current, settings);
  }, [demo, markup, settings]);
  return <div ref={ref} className="research-demo-band" id="demo" dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function ResearchPage({ detail, onScrollToDemo }: { detail: string; onScrollToDemo: () => void }) {
  const site = usePageContent();
  const L = S();
  const item = site.research.find(item => item.id === detail);
  if (!item) return <><PageHead id="research" /><div className="container page-body"><ResearchCards withDemos /></div></>;
  const demo = demoFor(item);
  return (
    <>
      <div className="subhead"><div className="container subhead-inner">
        <div><h1>{pick(item.title)}</h1>{pick(item.short) && <p>{pick(item.short)}</p>}</div>
        {demo && (
          <button type="button" className="jump-link" data-scroll-to="demo" onClick={onScrollToDemo}>
            {L.researchDemo.jump}<Icon name="arrow" size={14} />
          </button>
        )}
      </div></div>
      <div className="container page-body">
        <div className="reading">
          <a href="#/research" className="text-link">{L.link.allDirections}</a>
          <div className="reading-art"><ResearchArt type={item.icon} /></div>
          <h2>{pick(item.question)}</h2>
          <p>{pick(item.detail)}</p>
          <h3 className="minor-title">{L.heading.relatedPublication}</h3>
          {site.publications.filter(paper => paper.id === item.paper).map(paper => <Paper key={paper.id} paper={paper} />)}
        </div>
        {demo && <ResearchDemo demo={demo} />}
      </div>
    </>
  );
}
