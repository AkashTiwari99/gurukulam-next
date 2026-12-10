'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Search, X, BookOpen, Compass, ArrowRight, Loader2 } from 'lucide-react';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass } from '@/lib/transliterate';
import { normalizeSanskritForSearch } from '@/lib/search/sanskritQueryNormalizer';
import { searchShlokas } from '@/lib/search/shlokaSearchClient';
import type { SearchShardFilter, ShlokaSearchHit } from '@/lib/search/searchIndexTypes';

interface FastSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const KANDAS_INDEX = [
  { slug: 'balakanda', name: 'बालकाण्ड (Balakanda)', max: 77 },
  { slug: 'ayodhyakanda', name: 'अयोध्याकाण्ड (Ayodhyakanda)', max: 119 },
  { slug: 'aranyakanda', name: 'आरण्यकाण्ड (Aranyakanda)', max: 75 },
  { slug: 'kishkindhakanda', name: 'किष्किन्धाकाण्ड (Kishkindhakanda)', max: 67 },
  { slug: 'sundarakanda', name: 'सुन्दरकाण्ड (Sundarakanda)', max: 68 },
  { slug: 'yuddhakanda', name: 'युद्धकाण्ड (Yuddhakanda)', max: 128 },
  { slug: 'uttarakanda', name: 'उत्तरकाण्ड (Uttarakanda)', max: 111 },
] as const;

const SHARD_TABS: ReadonlyArray<{ readonly id: SearchShardFilter; readonly label: string }> = [
  { id: 'ALL', label: 'सभी काण्ड' },
  { id: 'bala', label: 'बाल' },
  { id: 'ayodhya', label: 'अयोध्या' },
  { id: 'aranya', label: 'अरण्य' },
  { id: 'kishkindha', label: 'किष्किन्धा' },
  { id: 'sundara', label: 'सुन्दर' },
  { id: 'yuddha', label: 'युद्ध' },
  { id: 'uttara', label: 'उत्तर' },
  { id: 'shlok-mala', label: 'श्लोक-माला' },
];

const SHARD_LABELS: Readonly<Record<string, string>> = {
  bala: 'बालकाण्ड',
  ayodhya: 'अयोध्याकाण्ड',
  aranya: 'आरण्यकाण्ड',
  kishkindha: 'किष्किन्धाकाण्ड',
  sundara: 'सुन्दरकाण्ड',
  yuddha: 'युद्धकाण्ड',
  uttara: 'उत्तरकाण्ड',
  'shlok-mala': 'श्लोक-माला',
};

const QUICK_LINKS = [
  { href: '/library', label: 'डिजिटल ग्रन्थागार (Library Hub)', accent: true },
  { href: '/books/ramayana', label: 'रामायण मङ्गल श्लोक (Mangala Shloka)', accent: false },
  { href: '/books/shlok-mala/1', label: 'श्लोक माला (Shlok Mala)', accent: false },
  { href: '/tools', label: 'संस्कृत साधन (Tools & Analyzer)', accent: false },
  { href: '/keyboard', label: 'Vedic Devanagari Keyboard', accent: false },
] as const;

function highlightPreview(previewText: string, rawQuery: string): React.ReactNode {
  const normQuery = normalizeSanskritForSearch(rawQuery);
  const queryTokens = normQuery.split(' ').filter((tok) => tok.length >= 2);
  const joinedQuery = queryTokens.join('');

  if (queryTokens.length === 0) return previewText;

  const parts = previewText.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (/^\s+$/.test(part)) return part;
    const normWord = normalizeSanskritForSearch(part);
    const isHit =
      normWord.length > 0 &&
      (queryTokens.some((tok) => normWord.includes(tok)) ||
        (joinedQuery.length >= 3 && normWord.includes(joinedQuery)));

    return isHit ? (
      <mark key={idx} className="rounded bg-accent-soft px-0.5 font-medium text-accent">
        {part}
      </mark>
    ) : (
      part
    );
  });
}

export function FastSearchModal({ isOpen, onClose }: FastSearchModalProps) {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const [query, setQuery] = React.useState('');
  const [selectedShard, setSelectedShard] = React.useState<SearchShardFilter>('ALL');
  const [shlokaHits, setShlokaHits] = React.useState<readonly ShlokaSearchHit[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);

  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      const orig = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = orig;
      };
    } else {
      setQuery('');
      setShlokaHits([]);
      setIsSearching(false);
      setActiveIndex(0);
    }
  }, [isOpen]);

  const trimmedQuery = query.trim();
  const normalizedLower = trimmedQuery.toLowerCase();
  const verseMatch = normalizedLower.match(/^(\d+)\.(\d+)(?:\.(\d+))?$/);
  const isWordSearch =
    trimmedQuery.length >= 2 && !/^\d+(?:\.\d+)*$/.test(trimmedQuery);

  React.useEffect(() => {
    if (!isOpen || !isWordSearch) {
      setShlokaHits([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = window.setTimeout(() => {
      void searchShlokas(trimmedQuery, selectedShard, 25)
        .then((hits) => {
          if (!cancelled) {
            setShlokaHits(hits);
            setActiveIndex(0);
          }
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isWordSearch, trimmedQuery, selectedShard]);

  const filteredKandas = React.useMemo(
    () =>
      KANDAS_INDEX.filter(
        (k) =>
          k.name.toLowerCase().includes(normalizedLower) ||
          k.slug.includes(normalizedLower)
      ),
    [normalizedLower]
  );

  const navItems = React.useMemo(() => {
    const items: Array<{ readonly id: string; readonly href: string }> = [];
    if (verseMatch) {
      const kandaNum = parseInt(verseMatch[1], 10);
      const sargaNum = parseInt(verseMatch[2], 10);
      const shlokaNum = verseMatch[3];
      const kanda = KANDAS_INDEX[kandaNum - 1] ?? KANDAS_INDEX[0];
      const href = shlokaNum
        ? `/books/ramayana/${kanda.slug}/sarga-${sargaNum}/#shloka-${shlokaNum}`
        : `/books/ramayana/${kanda.slug}/sarga-${sargaNum}/`;
      items.push({ id: 'search-opt-direct', href });
    }
    if (isWordSearch) {
      shlokaHits.forEach((hit, idx) => {
        items.push({ id: `search-opt-hit-${idx}`, href: hit.href });
      });
    }
    if (!isWordSearch) {
      filteredKandas.forEach((kanda) => {
        items.push({
          id: `search-opt-kanda-${kanda.slug}`,
          href: `/books/ramayana/${kanda.slug}/sarga-1`,
        });
      });
      QUICK_LINKS.forEach((q, idx) => {
        items.push({ id: `search-opt-quick-${idx}`, href: q.href });
      });
    }
    return items;
  }, [verseMatch, isWordSearch, shlokaHits, filteredKandas]);

  React.useEffect(() => {
    if (activeIndex >= navItems.length) {
      setActiveIndex(0);
    }
  }, [navItems.length, activeIndex]);

  React.useEffect(() => {
    const activeItem = navItems[activeIndex];
    if (!activeItem) return;
    const el = document.getElementById(activeItem.id);
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, navItems]);

  const handleNavigate = React.useCallback(
    (path: string) => {
      router.push(path);
      onClose();
    },
    [router, onClose]
  );

  React.useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        if (navItems.length > 0) {
          e.preventDefault();
          setActiveIndex((prev) => (prev + 1) % navItems.length);
        }
      } else if (e.key === 'ArrowUp') {
        if (navItems.length > 0) {
          e.preventDefault();
          setActiveIndex((prev) => (prev - 1 + navItems.length) % navItems.length);
        }
      } else if (e.key === 'Enter') {
        const selected = navItems[activeIndex];
        if (selected) {
          e.preventDefault();
          handleNavigate(selected.href);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, onClose, navItems, activeIndex, handleNavigate]);

  if (!isOpen) return null;

  const activeDomId = navItems[activeIndex]?.id;
  let runningIdx = 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-4 bg-black/60 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-surface border border-border-strong rounded-3xl shadow-elevated overflow-hidden"
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-border-subtle bg-subtle/50 gap-2">
          <Search className="w-5 h-5 text-textMuted flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls="fast-search-listbox"
            aria-autocomplete="list"
            aria-activedescendant={activeDomId}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={t('nav.searchPlaceholder')}
            className={`w-full bg-transparent text-textPrimary placeholder-textMuted focus:outline-none text-base ${fontClass}`}
          />
          {isSearching && (
            <Loader2 className="w-4 h-4 text-accent animate-spin flex-shrink-0" aria-hidden="true" />
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-textMuted hover:text-textPrimary hover:bg-surface transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            aria-label="Close search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Kanda Filter Tablist */}
        <div
          role="tablist"
          aria-label="काण्ड चयन फ़िल्टर"
          className="flex items-center gap-1.5 overflow-x-auto px-4 py-2 border-b border-border-subtle bg-canvas/60"
        >
          {SHARD_TABS.map((tab) => {
            const selected = selectedShard === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setSelectedShard(tab.id);
                  setActiveIndex(0);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                  selected
                    ? 'bg-accent text-on-accent border-accent'
                    : 'bg-surface text-textSecondary border-border-subtle hover:border-border-strong hover:text-textPrimary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results Listbox */}
        <div
          id="fast-search-listbox"
          role="listbox"
          aria-label="Search results"
          className="max-h-96 overflow-y-auto p-2 divide-y divide-border-subtle"
        >
          {/* Direct Reference Jump (1.1.1) */}
          {verseMatch && (() => {
            const idx = runningIdx++;
            const nav = navItems[idx];
            const selected = idx === activeIndex;
            if (!nav) return null;
            return (
              <div
                id={nav.id}
                role="option"
                aria-selected={selected}
                onClick={() => handleNavigate(nav.href)}
                className={`p-3 rounded-2xl cursor-pointer flex items-center justify-between group transition-colors min-h-[44px] ${
                  selected ? 'bg-accent-soft' : 'hover:bg-accent-soft'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <BookOpen className="w-4 h-4 text-accent" />
                  <div>
                    <p className="text-sm font-medium text-textPrimary">
                      Jump to Shloka {trimmedQuery}
                    </p>
                    <p className="text-xs text-textMuted">Direct navigate to verse</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-accent" />
              </div>
            );
          })()}

          {/* Word Search Results */}
          {isWordSearch && (
            <div className="py-2">
              <p className="px-3 py-1 text-xs font-medium text-textMuted">
                श्लोक परिणाम {isSearching ? '(खोज जारी...)' : `(${shlokaHits.length})`}
              </p>
              {!isSearching && shlokaHits.length === 0 ? (
                <p className="px-3 py-4 text-xs text-textMuted">
                  &ldquo;{trimmedQuery}&rdquo; से मेल खाने वाला कोई श्लोक नहीं मिला।
                </p>
              ) : (
                shlokaHits.map((hit) => {
                  const idx = runningIdx++;
                  const domId = `search-opt-hit-${shlokaHits.indexOf(hit)}`;
                  const selected = idx === activeIndex;
                  return (
                    <div
                      key={`${hit.shardId}-${hit.verseId}`}
                      id={domId}
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleNavigate(hit.href)}
                      className={`p-3 rounded-2xl cursor-pointer transition-colors space-y-1 ${
                        selected ? 'bg-accent-soft' : 'hover:bg-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-accent">
                            {SHARD_LABELS[hit.shardId] ?? hit.shardId}
                          </span>
                          <span className="font-mono text-[11px] text-textSecondary">
                            {hit.displayRef} ({hit.verseId})
                          </span>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-textMuted" />
                      </div>
                      <p className="text-sm text-textPrimary leading-relaxed line-clamp-2">
                        {highlightPreview(hit.previewText, trimmedQuery)}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Kandas & Quick Links (shown when browsing / empty or numeric query) */}
          {!isWordSearch && (
            <>
              <div className="py-2">
                <p className="px-3 py-1 text-xs font-medium text-textMuted">Ramayana Kandas</p>
                {filteredKandas.map((kanda) => {
                  const idx = runningIdx++;
                  const selected = idx === activeIndex;
                  return (
                    <div
                      key={kanda.slug}
                      id={`search-opt-kanda-${kanda.slug}`}
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleNavigate(`/books/ramayana/${kanda.slug}/sarga-1`)}
                      className={`p-3 rounded-2xl cursor-pointer flex items-center justify-between transition-colors min-h-[44px] ${
                        selected ? 'bg-accent-soft' : 'hover:bg-subtle'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <BookOpen className="w-4 h-4 text-accent" />
                        <span className="text-sm font-medium text-textPrimary">{kanda.name}</span>
                      </div>
                      <span className="text-xs text-textMuted font-mono tabular-nums">
                        1–{kanda.max} Sargas
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="py-2">
                <p className="px-3 py-1 text-xs font-medium text-textMuted">Quick Links</p>
                {QUICK_LINKS.map((item, qIdx) => {
                  const idx = runningIdx++;
                  const selected = idx === activeIndex;
                  return (
                    <div
                      key={item.href}
                      id={`search-opt-quick-${qIdx}`}
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleNavigate(item.href)}
                      className={`p-3 rounded-2xl cursor-pointer flex items-center space-x-3 transition-colors min-h-[44px] ${
                        selected ? 'bg-accent-soft' : 'hover:bg-subtle'
                      }`}
                    >
                      <Compass className={`w-4 h-4 ${item.accent ? 'text-accent' : 'text-textMuted'}`} />
                      <span className="text-sm font-medium text-textPrimary">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2.5 border-t border-border-subtle bg-subtle/30 flex justify-between items-center text-xs text-textMuted">
          <span>↑↓ चुनें • Enter खोलें • सन्दर्भ (1.1.1) या श्लोक खोजें</span>
          <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border-subtle font-mono text-[10px]">
            ESC to close
          </kbd>
        </div>
      </div>
    </div>
  );
}
