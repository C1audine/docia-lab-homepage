import {RECORD_KINDS, decodeRouteSegment, resolveRecordTarget, routeHref} from './data/record-links.ts';
import {pick, type Language} from './i18n.ts';
import type {SiteContent} from './data/page-content.tsx';

const pages = ['research', 'publications', 'people', 'alumni', 'gallery', 'news', 'honors', 'contact'] as const;
type Page = typeof pages[number];
export type PageLocation = {id: Page | 'home'; detail: string};

export function isRecordPage(id: PageLocation['id']): id is keyof typeof RECORD_KINDS {
  return Object.hasOwn(RECORD_KINDS, id);
}

export function readRoute(site: SiteContent, source: 'api' | 'static'): PageLocation {
  let [part, encodedDetail] = location.hash.replace(/^#\/?/, '').split('/');
  let detail = decodeRouteSegment(encodedDetail);
  // 保留旧版实验的收藏地址，统一转到研究方向详情页。
  if (part === 'simulation' && !detail) {
    history.replaceState(null, '', '#/research/multi-agent-control');
    part = 'research';
    detail = 'multi-agent-control';
  }
  const id = pages.find(page => page === part && Object.hasOwn(site.pages, page)) ?? 'home';
  if (detail && isRecordPage(id)) {
    const resolved = resolveRecordTarget(site[id], RECORD_KINDS[id], detail, {allowIndexAlias: source === 'static'});
    if (resolved && resolved !== detail) {
      history.replaceState(null, '', routeHref(id, resolved));
      detail = resolved;
    }
  }
  return {id, detail};
}

export function revealTarget(detail: string) {
  const target = document.getElementById(detail);
  if (!target) return;
  target.tabIndex = -1;
  target.classList.remove('is-search-target');
  void target.offsetWidth;
  target.classList.add('is-search-target');
  target.focus({preventScroll: true});
  target.scrollIntoView({block: 'start', behavior: 'instant'});
  return window.setTimeout(() => target.classList.remove('is-search-target'), 2600);
}

export function scrollToDemo() {
  const target = document.getElementById('demo');
  if (!target) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({behavior: reducedMotion ? 'auto' : 'smooth', block: 'start'});
  const heading = target.querySelector('h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
  }
}

function setMeta(selector: string, value: string) {
  document.querySelector(selector)?.setAttribute('content', value);
}

// 各个 hash 路由共用可索引的首页地址。显式选择中文时使用带语言参数的规范链接，
// 随浏览器语言自动显示中文时仍保留原始 URL 对应的规范链接。
export function updatePageMetadata({id, detail, language, site}: PageLocation & {language: Language; site: SiteContent}) {
  const research = id === 'research' ? site.research.find(item => item.id === detail) : null;
  const meta = research || site.pages[id];
  document.title = id === 'home'
    ? (language === 'zh' ? 'DOCIA Lab - 分布式优化与控制 | 上海科技大学' : 'DOCIA Lab - Distributed Optimization & Control | ShanghaiTech')
    : `${pick(meta?.title, language)} - ${site.brand} - ${pick(site.university, language)}`;
  const description = pick(id === 'home' ? site.hero.description : research ? research.short : site.pages[id]?.desc, language);
  setMeta('meta[name="description"]', description);

  const base = (site.url || '').replace(/\/+$/, '');
  const canonical = document.querySelector<HTMLLinkElement>('#canonical');
  if (!base || !canonical) return;
  const home = base + '/';
  const explicitChinese = new URLSearchParams(location.search).get('lang') === 'zh';
  const url = explicitChinese ? home + '?lang=zh' : home;
  canonical.href = url;
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')) {
    link.href = link.hreflang === 'zh' ? home + '?lang=zh' : home;
  }
  const image = home + 'assets/og-docia.jpg';
  const isChinese = language === 'zh';
  setMeta('meta[property="og:url"]', url);
  setMeta('meta[property="og:title"]', document.title);
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[property="og:locale"]', isChinese ? 'zh_CN' : 'en_US');
  setMeta('meta[property="og:locale:alternate"]', isChinese ? 'en_US' : 'zh_CN');
  setMeta('meta[property="og:image"]', image);
  setMeta('meta[property="og:image:secure_url"]', image);
  setMeta('meta[name="twitter:title"]', document.title);
  setMeta('meta[name="twitter:description"]', description);
  setMeta('meta[name="twitter:image"]', image);
}
