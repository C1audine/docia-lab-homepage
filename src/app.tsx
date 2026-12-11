import {memo, useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {bootstrapContent} from './data/content-client.ts';
import {createContentSync} from './data/content-sync.ts';
import {contentRevision, site} from './data/content-store.ts';
import {currentLang, initialLang, LABEL, LANGS, pick, rememberLang, S, useLang, type Language} from './i18n.ts';
import {isRecordPage, readRoute, revealTarget, scrollToDemo, updatePageMetadata, type PageLocation} from './navigation.ts';
import {PageContentProvider, type PublicationFilters, type SiteContent} from './data/page-content.tsx';
import {
  AlumniPage,
  ContactPage,
  GalleryPage,
  HomePage,
  HonorsPage,
  Icon,
  NewsPage,
  PeoplePage,
  PublicationsPage,
  ResearchPage
} from './pages/SitePages.tsx';
import {emptyFilters} from './features/publications/filters.ts';
import {Search} from './features/search/Search.tsx';

const pageComponents = {
  home: HomePage,
  people: PeoplePage,
  alumni: AlumniPage,
  gallery: GalleryPage,
  news: NewsPage,
  honors: HonorsPage,
  contact: ContactPage
};

const appElement = document.getElementById('site-root');
if (!appElement) throw new Error('The DOCIA site root is missing.');
// 首次请求 CMS 时，先沿用 HTML 模板生成的品牌信息，让页眉在内容就绪前也能显示。
const initialBrand = appElement.querySelector('#brandname')?.textContent ?? '';
const initialSchool = appElement.querySelector('#brandschool')?.textContent ?? '';
useLang(initialLang());

type Route = PageLocation & {language: Language; site: SiteContent; key: string};
type Navigation = {
  route: Route;
  focusMain: boolean;
  scrollPosition: [number, number] | null;
  jumpToDemo: boolean;
};
type Notice = 'error' | 'update';
type LanguageProps = {language?: Language; onLanguageChange: (language: Language) => void};

function LanguageSwitch({extraClass, language, onLanguageChange}: LanguageProps & {extraClass: string}) {
  const labels = S();
  return <span className={'lang-switch ' + extraClass} role="group" aria-label={labels.language}>
    {LANGS.map(code => <button key={code} type="button" data-lang={code}
      aria-pressed={code === language} aria-label={code === 'en' ? labels.english : labels.chinese}
      onClick={() => onLanguageChange(code)}>{LABEL[code]}</button>)}
  </span>;
}

function SiteHeader({route, onLanguageChange, open, setOpen}: {
  route?: Route;
  onLanguageChange: LanguageProps['onLanguageChange'];
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const labels = S();
  const brand = route?.site.brand ?? initialBrand;
  const school = route ? pick(route.site.university, route.language) : initialSchool;
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateShadow = () => header.current?.classList.toggle('is-scrolled', window.scrollY > 4);
    updateShadow();
    window.addEventListener('scroll', updateShadow, {passive: true});
    return () => window.removeEventListener('scroll', updateShadow);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      // React 可能在事件冒泡期间替换按钮内的 SVG。用原始事件路径判断点击范围，
      // 避免把打开菜单的那次点击误判为点击了菜单外部。
      const path = event.composedPath();
      if (!path.some(node => node === menu.current || node === navigation.current)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      menu.current?.focus();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  const langProps = {language: route?.language, onLanguageChange};
  return <header className="topbar" ref={header}><div className="container header-inner">
    <a className="brand" href="#/home" aria-label={brand + ' · ' + school}>
      <img src="./assets/mark.svg" alt="" />
      <span className="brand-text"><span id="brandname">{brand}</span><span className="brand-school" id="brandschool">{school}</span></span>
    </a>
    <nav ref={navigation} id="navigation" aria-label={route ? labels.navLabel : 'Main navigation'} className={open ? 'open' : undefined}>
      {route?.site.navigation.map(item => <a key={item.id} className={item.id === 'contact' ? 'nav-contact' : ''}
        href={'#/' + item.id} aria-current={route.id === item.id ? 'page' : undefined}>
        {item.id === 'contact' && <Icon name="mail" size={16} />}{pick(item.label, route.language)}
      </a>)}
      {route && <LanguageSwitch extraClass="nav-lang" {...langProps} />}
    </nav>
    <div className="header-tools">
      <span className="header-lang" id="header-lang">{route && <LanguageSwitch extraClass="header-lang-switch" {...langProps} />}</span>
      <Search site={route?.site} language={route?.language} />
      <button ref={menu} id="menu-toggle" className="menu-button"
        aria-label={route ? (open ? labels.closeNav : labels.openNav) : 'Open navigation'}
        aria-controls="navigation" aria-expanded={open} onClick={() => route && setOpen(!open)}>
        {route ? <Icon name={open ? 'close' : 'menu'} size={23} /> : 'Menu'}
      </button>
    </div>
  </div></header>;
}

function SiteFooter({route}: {route?: Route}) {
  if (!route) return <footer id="footer" />;
  const labels = S().footer;
  const {site: displayedSite, language} = route;
  return <footer id="footer"><div className="container footer-content">
    <div className="footer-brand"><img alt="" src="./assets/mark.svg" /><strong>{displayedSite.brand}</strong></div>
    <p>{pick(displayedSite.name, language)}<br />{pick(displayedSite.university, language)}</p>
    <div><a href="#/people">{labels.people}</a><a href="#/alumni">{labels.alumni}</a><a href="#/gallery">{labels.moments}</a><a href="#/contact">{labels.contact}</a></div>
  </div></footer>;
}

function ContentStatus({failed}: {failed: boolean}) {
  return <div className="container page-body"><div className="empty-state" role={failed ? 'alert' : 'status'}>
    {failed ? <>
      <h2>Unable to load published content</h2>
      <p>暂时无法加载已发布内容，请稍后重试。</p>
      <p>Please check your connection and try again.</p>
      <button className="btn primary" id="content-retry" type="button" onClick={() => location.reload()}>Retry / 重试</button>
    </> : <><h2>Loading published content</h2><p>正在加载已发布内容…</p></>}
  </div></div>;
}

function ContentNotice({notice, onApply, onRetry, onDismiss}: {
  notice: Notice | null;
  onApply: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  const updated = notice === 'update';
  return <div className="content-sync-notice" role="status">
    <p><strong>{updated ? '已发布新内容 · New content published' : '无法检查更新 · Update check failed'}</strong>
      <span>{updated ? '交互实验不会被重启；应用更新会刷新当前页面。' : '当前显示的是最后一次成功公开快照。'}</span></p>
    <button type="button" className="content-sync-action" onClick={updated ? onApply : onRetry}>
      {updated ? '应用更新 / Apply update' : '重试 / Retry'}
    </button>
    <button type="button" className="content-sync-dismiss" aria-label="关闭 / Dismiss" onClick={onDismiss}>×</button>
  </div>;
}

// 页面以路由、语言和公开版本为挂载边界。只切换菜单或通知时，保留当前实验的 DOM 和定时器。
const VisitorPage = memo(function VisitorPage({route, filters, onFiltersChange}: {
  route: Route;
  filters: PublicationFilters;
  onFiltersChange: (filters: PublicationFilters) => void;
}) {
  let page;
  if (route.id === 'publications') {
    page = <PublicationsPage filters={filters} onFiltersChange={onFiltersChange} />;
  } else if (route.id === 'research') {
    page = <ResearchPage detail={route.detail} onScrollToDemo={scrollToDemo} />;
  } else {
    const Page = pageComponents[route.id];
    page = <Page />;
  }
  return <PageContentProvider key={route.key} site={route.site}>{page}</PageContentProvider>;
});

function App() {
  const [navigation, setNavigation] = useState<Navigation | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filters, setFilters] = useState<PublicationFilters>(emptyFilters);
  const main = useRef<HTMLElement>(null);
  const previousRoute = useRef<Route | null>(null);
  const source = useRef<'static' | 'api' | null>(null);
  const pendingDemo = useRef('');
  const sync = useRef<ReturnType<typeof createContentSync> | null>(null);
  const route = navigation?.route;

  const navigate = useCallback(({contentUpdate = false} = {}) => {
    const nextSite = site;
    if (!source.current || !nextSite) return;
    const {id, detail} = readRoute(nextSite, source.current);
    const language = currentLang();
    const key = JSON.stringify([id, detail, language, contentRevision]);
    const previous = previousRoute.current;
    const next = previous?.key === key ? previous : {id, detail, language, site: nextSite, key};
    // 从搜索打开某篇论文时，清除可能隐藏该条目的旧筛选。换语言时保留现有选择。
    if (detail && id === 'publications' && (previous?.detail !== detail || previous.id !== id)) {
      setFilters(emptyFilters());
    }
    if (next !== previous && next.site !== previous?.site) {
      setNotice(null);
    }
    const scrollPosition: Navigation['scrollPosition'] = contentUpdate ? [window.scrollX, window.scrollY] : null;
    const jumpToDemo = id === 'research' && !!detail && pendingDemo.current === detail;
    if (jumpToDemo) pendingDemo.current = '';
    setNavigation({route: next, focusMain: !!previous && next !== previous && !contentUpdate, scrollPosition, jumpToDemo});
    previousRoute.current = next;
    setMenuOpen(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    bootstrapContent().then(session => {
      if (cancelled) return;
      source.current = session.source === 'api' ? 'api' : 'static';
      navigate();
      if (session.source === 'api') {
        sync.current = createContentSync({
          apiUrl: session.apiUrl || '',
          onUpdate() {
            // 已下载的新快照留在数据层，让交互实验有机会继续运行。应用更新或
            // 切换路由时才把快照交给 React 页面，避免重置访客正在调整的参数。
            if (previousRoute.current?.id === 'research' && main.current?.querySelector('#demo')) {
              setNotice('update');
            } else {
              navigate({contentUpdate: true});
            }
          },
          onError: () => setNotice(current => current || 'error'),
          onSuccess: () => setNotice(current => current === 'error' ? null : current)
        });
      }
    }).catch(error => {
      if (!cancelled) {
        console.error(error);
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
      sync.current?.stop();
    };
  }, [navigate]);

  useEffect(() => {
    const onHashChange = () => navigate();
    const onLinkClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="#/"]');
      if (!link) return;
      if (link.dataset.demoJump) {
        if (location.hash === link.hash) {
          event.preventDefault();
          scrollToDemo();
          return;
        }
        pendingDemo.current = link.dataset.demoJump;
      } else {
        pendingDemo.current = '';
      }
      if (location.hash === link.hash) {
        event.preventDefault();
        navigate();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('click', onLinkClick);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onLinkClick);
    };
  }, [navigate]);

  const ready = !!route;

  useLayoutEffect(() => {
    if (!route) return;
    const style = document.documentElement.style;
    for (const [key, value] of Object.entries(route.site.palette)) style.setProperty('--' + key, value);
    updatePageMetadata(route);
  }, [route]);

  useLayoutEffect(() => {
    if (!navigation) return;
    if (navigation.focusMain) main.current?.focus({preventScroll: true});
    const {route, jumpToDemo, scrollPosition} = navigation;
    const reveal = route.detail && isRecordPage(route.id);
    if (!reveal && !scrollPosition) window.scrollTo({top: 0, behavior: 'instant'});
    // 等新页面的 DOM 提交后再定位。后台内容刷新时恢复原滚动位置，
    // 正常路由切换仍聚焦主区域或深链接命中的条目。
    let flashTimer: ReturnType<typeof revealTarget>;
    const frame = requestAnimationFrame(() => {
      if (jumpToDemo) scrollToDemo();
      if (reveal) flashTimer = revealTarget(route.detail);
      if (scrollPosition) window.scrollTo({left: scrollPosition[0], top: scrollPosition[1], behavior: 'instant'});
    });
    return () => {
      cancelAnimationFrame(frame);
      if (flashTimer) {
        clearTimeout(flashTimer);
        document.getElementById(route.detail)?.classList.remove('is-search-target');
      }
    };
  }, [navigation]);

  function changeLanguage(language: Language) {
    if (language === currentLang()) return;
    rememberLang(language);
    useLang(language);
    const url = new URL(location.href);
    if (language === 'en') url.searchParams.delete('lang');
    else url.searchParams.set('lang', language);
    history.replaceState(null, '', url);
    navigate();
  }

  return <>
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault();
      main.current?.focus();
      main.current?.scrollIntoView();
    }}>{route ? S().skip : 'Skip to content'}</a>
    <SiteHeader route={route} onLanguageChange={changeLanguage} open={menuOpen} setOpen={setMenuOpen} />
    <main id="main" tabIndex={-1} ref={main} aria-busy={!ready && !failed ? true : undefined}>
      {route ? <VisitorPage route={route} filters={filters} onFiltersChange={setFilters} />
        : <ContentStatus failed={failed} />}
    </main>
    <SiteFooter route={route} />
    <ContentNotice notice={notice} onApply={() => navigate({contentUpdate: true})}
      onRetry={() => sync.current?.checkNow({ignoreVisibility: true})} onDismiss={() => setNotice(null)} />
  </>;
}

createRoot(appElement).render(<App />);
