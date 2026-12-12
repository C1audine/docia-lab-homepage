import {Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import type {SiteContent} from '../../data/page-content.tsx';
import {fill, S} from '../../i18n.ts';
import {Icon} from '../../pages/SitePages.tsx';
import {browseEntries, buildIndex, makeSnippet, queryTerms, rank, splitHighlight, TYPE_ICON, type SearchEntry} from './search-index.ts';

const shortcut = /Mac|iPhone|iPad/i.test(navigator.platform || '') ? '⌘K' : 'Ctrl K';

function Highlight({text, tokens}: {text: string; tokens: string[]}) {
  return splitHighlight(text, tokens).map((part, index) => index % 2
    ? <mark key={index}>{part}</mark>
    : <Fragment key={index}>{part}</Fragment>);
}

function ResultRow({item, index, tokens, onSelect}: {
  item: SearchEntry; index: number; tokens: string[]; onSelect: () => void;
}) {
  const labels = S().search.types;
  const typeLabel = labels[item.type] || item.type;
  const snippet = makeSnippet(item, tokens);
  return <li className="search-result-row"><a className="search-result" href={item.href} id={'search-option-' + index}
    aria-label={typeLabel + ': ' + item.title} onClick={onSelect}>
    <span className="search-result-icon" aria-hidden="true"><Icon name={TYPE_ICON[item.type]} size={18} /></span>
    <span className="search-result-copy"><span className="search-result-head">
      <span className="search-result-title"><Highlight text={item.title} tokens={tokens} /></span>
      <span className="search-result-type" aria-hidden="true">{typeLabel}</span>
    </span>{item.subtitle && <span className="search-result-sub"><Highlight text={item.subtitle} tokens={tokens} /></span>}
    {snippet && snippet !== item.subtitle && <span className="search-result-snippet"><Highlight text={snippet} tokens={tokens} /></span>}</span>
    <span className="search-result-arrow" aria-hidden="true"><Icon name="arrow" size={16} /></span>
  </a></li>;
}

export function Search({site, language}: {site?: SiteContent; language?: 'en' | 'zh'}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const labels = S().search;
  // 内容版本和语言任一变化时重新生成索引，让结果标题、摘要和链接使用同一份快照。
  const index = useMemo(() => site ? buildIndex(site) : [], [site, language]);
  const trimmed = query.trim();
  const tokens = queryTerms(trimmed);
  const results = trimmed ? rank(index, trimmed) : null;
  const items = results?.items ?? (site ? browseEntries(site) : []);
  const status = !results ? labels.browse
    : results.total === 1 ? labels.resultCountOne : fill(labels.resultCount, {count: results.total});

  const closeSearch = useCallback(() => {
    if (dialogRef.current?.open) dialogRef.current.close();
    setOpen(false);
    document.body.classList.remove('search-open');
    // close() 还会触发原生 close 事件。取出并清空焦点引用，
    // 防止第二次恢复焦点盖过搜索结果页面的深链接定位。
    const previous = previousFocus.current;
    previousFocus.current = null;
    if (!previous) return;
    const restore = document.contains(previous) ? previous : toggleRef.current;
    restore?.focus({preventScroll: true});
  }, []);

  const toggleSearch = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialog.open) {
      closeSearch();
      return;
    }
    const active = document.activeElement;
    previousFocus.current = active instanceof HTMLElement && active !== document.body ? active : toggleRef.current;
    setQuery('');
    dialog.showModal();
    document.body.classList.add('search-open');
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [closeSearch]);

  const ready = !!site;
  useEffect(() => {
    if (!ready) return;
    function onKey(event: KeyboardEvent) {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggleSearch();
        return;
      }
      const target = event.target;
      const inField = target instanceof HTMLElement && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName));
      if (event.key === '/' && !mod && !event.altKey && !inField && !dialogRef.current?.open) {
        event.preventDefault();
        toggleSearch();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('search-open');
    };
  }, [ready, toggleSearch]);

  function resultLinks() {
    return Array.from(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a.search-result') ?? []);
  }

  function handleInputKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      closeSearch();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return;
    const links = resultLinks();
    if (!links.length) return;
    event.preventDefault();
    if (event.key === 'Enter') links[0].click();
    else (event.key === 'ArrowDown' ? links[0] : links[links.length - 1]).focus();
  }

  function handleResultsKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a.search-result');
    if (!link) return;
    const links = resultLinks();
    const index = links.indexOf(link);
    if (event.key === 'ArrowDown') links[Math.min(index + 1, links.length - 1)]?.focus();
    else if (event.key === 'ArrowUp') (links[index - 1] ?? inputRef.current)?.focus();
    else if (event.key === 'Home') links[0]?.focus();
    else if (event.key === 'End') links.at(-1)?.focus();
    else return;
    event.preventDefault();
  }

  return <>
    <button ref={toggleRef} id="search-toggle" className="search-toggle" type="button"
      aria-label={ready ? labels.button : 'Search'} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={ready ? 'search-dialog' : undefined} aria-keyshortcuts={ready ? 'Meta+K Control+K' : undefined}
      title={ready ? labels.button + ' (' + shortcut + ')' : 'Search'} onClick={toggleSearch}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="6.6" /><path d="m16 16 4.4 4.4" />
      </svg>
    </button>
    {ready && createPortal(<dialog ref={dialogRef} id="search-dialog" className="search-dialog" aria-label={labels.dialog}
      onClick={event => { if (event.target === event.currentTarget) closeSearch(); }} onClose={closeSearch}>
      <div className="search-panel">
        <div className="search-bar">
          <span className="search-bar-icon" aria-hidden="true"><Icon name="search" size={21} /></span>
          <input ref={inputRef} id="search-input" className="search-input" type="text" inputMode="search" autoComplete="off"
            autoCapitalize="off" spellCheck={false} aria-controls="search-results" aria-label={labels.inputLabel} placeholder={labels.placeholder}
            value={query} onChange={event => setQuery(event.currentTarget.value)} onKeyDown={handleInputKey} />
          <button type="button" className="search-close" data-search-close aria-label={labels.close} onClick={closeSearch}><Icon name="close" size={17} /></button>
        </div>
        <p className="search-status" id="search-status" role="status" aria-live="polite">{status}</p>
        <div ref={resultsRef} className="search-body" id="search-results" onKeyDown={handleResultsKey}>
          {results && !items.length
            ? <div className="search-empty"><strong>{fill(labels.noResults, {query: trimmed})}</strong><p>{labels.noResultsHint}</p></div>
            : <ul className="search-results">{items.map((item, index) => <ResultRow key={index} item={item} index={index}
              tokens={tokens} onSelect={closeSearch} />)}</ul>}
        </div>
        <div className="search-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> {labels.keyNavigate}</span>
          <span><kbd>↵</kbd> {labels.keyOpen}</span>
          <span><kbd>esc</kbd> {labels.keyClose}</span>
        </div>
      </div>
    </dialog>, document.body)}
  </>;
}
