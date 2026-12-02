'use client';

import * as React from 'react';
import Link from 'next/link';
import { Sparkles, ChevronRight, SpellCheck, Bookmark, Maximize2, PenLine } from 'lucide-react';
import { ShlokaLineRenderer } from '@/components/reader/ShlokaLineRenderer';
import { FocusModeShell } from '@/components/reader/FocusModeShell';
import { ScriptSwitcher } from '@/components/theme/ScriptSwitcher';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText } from '@/lib/formatShloka';
import { useBookmarks } from '@/lib/bookmarks';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';

export interface MangalaVerse {
  id: string;
  number: number;
  text: string;
}

export interface MangalaData {
  title: string;
  header: string;
  totalVerses: number;
  verses: MangalaVerse[];
}

export interface KandaMeta {
  id: string;
  slug: string;
  nameDevanagari: string;
  order: number;
  totalSargas: number;
  totalVerses: number;
  description: string;
}

interface RamayanaGatewayClientProps {
  mangala: MangalaData;
  kandas: KandaMeta[];
}

export function RamayanaGatewayClient({ mangala, kandas }: RamayanaGatewayClientProps) {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const { bookmarks, sortedItems, lastRead, toggle: toggleBookmarkItem } = useBookmarks();

  const [proofreadMode, setProofreadMode] = React.useState(false);
  const [bookmarksOnly, setBookmarksOnly] = React.useState(false);
  const [isFocusMode, setIsFocusMode] = React.useState(false);
  const [sessionEdits, setSessionEdits] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('proofread') === '1') {
      setProofreadMode(true);
    }
  }, []);

  const handleApplyFix = (verseId: string, originalText: string, fix: AutoFixPayload) => {
    setSessionEdits((prev) => ({
      ...prev,
      [verseId]: applyAutoFixToShlokaText(prev[verseId] ?? originalText, fix),
    }));
  };

  const toggleMangalaBookmark = (v: MangalaVerse) => {
    const firstLine = (v.text || '').split(/\r?\n/)[0] || '';
    toggleBookmarkItem({
      id: v.id,
      title: `${mangala.header} • #${v.number}`,
      subtitle: 'श्रीमद्वाल्मीकिरामायणम्',
      href: `/books/ramayana#${v.id}`,
      excerpt: firstLine.slice(0, 120),
    });
  };

  const bookmarkedCount = React.useMemo(
    () => mangala.verses.reduce((acc, v) => (bookmarks[v.id] ? acc + 1 : acc), 0),
    [mangala.verses, bookmarks]
  );

  const visibleVerses = bookmarksOnly
    ? mangala.verses.filter((v) => Boolean(bookmarks[v.id]))
    : mangala.verses;

  const renderMangalaCards = (prefix: string) =>
    visibleVerses.length === 0 ? (
      <div className="p-10 text-center rounded-3xl bg-surface border border-border-subtle text-textMuted space-y-3">
        <p className={`text-base font-semibold text-textPrimary ${fontClass}`}>
          {t('reader.noBookmarksInView')}
        </p>
        <button
          type="button"
          onClick={() => setBookmarksOnly(false)}
          className={`px-4 py-2 rounded-full bg-accent text-on-accent text-xs font-semibold hover:bg-accent-hover transition-colors ${fontClass}`}
        >
          {t('common.viewAll')}
        </button>
      </div>
    ) : (
      visibleVerses.map((v, idx) => {
        const verseText = sessionEdits[v.id] ?? v.text;
        const isBookmarked = Boolean(bookmarks[v.id]);
        const shlokaAnchorId = `shloka-${v.number ?? idx + 1}`;
        return (
          <div
            key={`${prefix}-${v.id}`}
            id={prefix === 'page' ? v.id : undefined}
            className={`p-6 sm:p-8 rounded-3xl bg-surface border shadow-subtle transition-all duration-200 scroll-mt-24 ${
              isBookmarked ? 'border-accent bg-accent-soft/20' : 'border-border-subtle hover:border-accent/40'
            }`}
          >
            {prefix === 'page' && shlokaAnchorId !== v.id && (
              <span
                id={shlokaAnchorId}
                className="block h-0 overflow-hidden scroll-mt-24"
                aria-hidden="true"
              />
            )}
            <div className="flex items-center justify-between mb-3 gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent ${fontClass}`}>
                {script === 'english' ? `Verse #${v.number}` : transliterate(`मङ्गल #${v.number}`, script)}
              </span>

              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => toggleMangalaBookmark(v)}
                  aria-pressed={isBookmarked}
                  aria-label={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
                  title={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
                  className={`p-2 rounded-xl transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                    isBookmarked
                      ? 'text-accent bg-accent-soft'
                      : 'text-textMuted hover:text-accent hover:bg-subtle'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                </button>

                <Link
                  href={`/shodhan/?verseId=${encodeURIComponent(v.id)}`}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-medium text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[36px]"
                  title={t('reader.suggestCorrection')}
                  aria-label={t('reader.suggestCorrection')}
                >
                  <PenLine className="w-3.5 h-3.5 shrink-0" />
                  <span className={`hidden sm:inline ${fontClass}`}>{t('reader.suggestCorrection')}</span>
                </Link>
              </div>
            </div>
            <div className="py-2">
              {proofreadMode ? (
                <ShlokaDiagnosticCard
                  text={verseText}
                  proofreadMode={true}
                  onApplyFix={(fix) => handleApplyFix(v.id, v.text, fix)}
                />
              ) : (
                <ShlokaLineRenderer text={verseText} />
              )}
            </div>
          </div>
        );
      })
    );

  return (
    <div className="min-h-screen bg-canvas py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-16">
        {/* Header Hero */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span className={fontClass}>
              {script === 'english' ? 'Srimad Valmiki Ramayana • Adikavya' : transliterate('श्रीमद्वाल्मीकिरामायणम् • आदिकाव्यम्', script)}
            </span>
          </div>

          <h1 className={`${fontClass} text-3xl sm:text-4xl md:text-5xl font-bold text-textPrimary leading-tight`}>
            {transliterate(mangala.header, script)}
          </h1>

          <p className={`${fontClass} text-sm sm:text-base text-textSecondary max-w-2xl mx-auto leading-relaxed`}>
            {script === 'english'
              ? 'Traditional Mangala invocations prior to embarking upon the sacred journey of the seven Kandas of the Valmiki Ramayana.'
              : transliterate('आदिकाव्य वाल्मीकि रामायण के सातों काण्डों का प्रामाणिक अध्ययन करने से पूर्व परम्परागत मङ्गल श्लोक।', script)}
          </p>
        </div>

        {/* Resume Reading & Saved Bookmarks Quick Bar (shown only if saved data exists) */}
        {(lastRead || sortedItems.length > 0) && (
          <section className="p-4 sm:p-5 rounded-3xl bg-surface border border-border-subtle shadow-subtle space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {lastRead ? (
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <Bookmark className="w-4 h-4 fill-current" />
                  </div>
                  <div className="min-w-0">
                    <span className={`text-[11px] font-bold uppercase tracking-wider text-accent block ${fontClass}`}>
                      {t('reader.continueReading')}
                    </span>
                    <Link
                      href={lastRead.href}
                      className={`text-sm font-bold text-textPrimary hover:text-accent transition-colors truncate block ${fontClass}`}
                    >
                      {transliterate(lastRead.title, script)}
                      {lastRead.subtitle ? ` — ${transliterate(lastRead.subtitle, script)}` : ''} →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className={`text-xs font-semibold text-textSecondary ${fontClass}`}>
                  {t('reader.savedBookmarks')}: {sortedItems.length}
                </div>
              )}

              {sortedItems.length > 0 && (
                <Link
                  href="/library#saved-bookmarks"
                  className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-semibold hover:bg-accent hover:text-on-accent transition-colors ${fontClass}`}
                >
                  <Bookmark className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {t('reader.savedBookmarks')} ({sortedItems.length})
                  </span>
                </Link>
              )}
            </div>
          </section>
        )}

        {/* Mangala Shloka Verses List */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
            <h2 className={`${fontClass} text-xl font-bold text-textPrimary`}>
              {script === 'english' ? 'Mangala Shlokas (Invocatory Verses)' : transliterate('मङ्गल श्लोकाः', script)}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-xs text-textMuted font-medium ${fontClass}`}>
                {script === 'english' ? `Total ${mangala.totalVerses} Verses` : transliterate(`कुल ${mangala.totalVerses} श्लोक`, script)}
              </span>

              <button
                type="button"
                onClick={() => setBookmarksOnly((prev) => !prev)}
                aria-pressed={bookmarksOnly}
                aria-label={t('reader.bookmarksOnly')}
                title={t('reader.bookmarksOnly')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors min-h-[36px] ${
                  bookmarksOnly
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 shrink-0 ${bookmarksOnly ? 'fill-current' : ''}`} />
                <span className={fontClass}>{t('reader.bookmarksOnly')}</span>
                {bookmarkedCount > 0 && (
                  <span className="px-1.5 rounded-full bg-surface border border-border-subtle text-[10px] font-mono font-bold">
                    {bookmarkedCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsFocusMode(true)}
                aria-label={t('reader.zenMode')}
                title={`${t('reader.zenMode')} (Esc)`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40 text-xs font-medium transition-colors min-h-[36px]"
              >
                <Maximize2 className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className={fontClass}>{t('reader.zenMode')}</span>
              </button>

              <button
                type="button"
                onClick={() => setProofreadMode((prev) => !prev)}
                aria-pressed={proofreadMode}
                aria-label={t('reader.proofread')}
                title={t('reader.proofread')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors min-h-[36px] ${
                  proofreadMode
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
                }`}
              >
                <SpellCheck className="w-3.5 h-3.5 shrink-0" />
                <span className={fontClass}>{t('reader.proofread')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">{renderMangalaCards('page')}</div>
        </section>

        {/* Kandas Navigation Grid */}
        <section className="space-y-6 pt-8 border-t border-border-subtle">
          <div className="text-center space-y-2">
            <h2 className={`${fontClass} text-2xl font-bold text-textPrimary`}>
              {t('ramayana.kandasTitle')}
            </h2>
            <p className={`${fontClass} text-xs sm:text-sm text-textMuted`}>
              {t('ramayana.kandasDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {kandas.map((k) => (
              <Link
                key={k.slug}
                href={`/books/ramayana/${k.slug}/sarga-1`}
                className="p-6 rounded-3xl bg-surface border border-border-subtle hover:border-accent shadow-subtle hover:shadow-elevated transition-all duration-200 group flex flex-col justify-between min-h-[140px]"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`${fontClass} text-xl font-bold text-textPrimary group-hover:text-accent transition-colors`}>
                      {transliterate(k.nameDevanagari, script)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold bg-subtle text-textSecondary font-mono ${fontClass}`}>
                      {script === 'english' ? `${k.totalSargas} Sargas` : transliterate(`${k.totalSargas} सर्ग`, script)}
                    </span>
                  </div>
                  <p className={`${fontClass} text-xs text-textSecondary leading-relaxed line-clamp-2`}>
                    {script === 'english'
                      ? k.description
                      : transliterate(k.description, script)}
                  </p>
                </div>

                <div className={`mt-4 pt-3 border-t border-border-subtle flex items-center justify-between text-xs font-semibold text-accent ${fontClass}`}>
                  <span>{t('ramayana.exploreKanda')}</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Focus Mode Overlay for Mangala Shlokas */}
      <FocusModeShell
        isOpen={isFocusMode}
        onClose={() => setIsFocusMode(false)}
        badgeLabel={transliterate('श्रीमद्वाल्मीकिरामायणम्', script)}
        title={transliterate(mangala.header, script)}
        subtitle={`${t('reader.totalVerses')}: ${mangala.totalVerses}`}
        exitLabel={t('reader.exitZen')}
        fontClass={fontClass}
        controls={
          <>
            <ScriptSwitcher />
            <button
              type="button"
              onClick={() => setBookmarksOnly((prev) => !prev)}
              aria-pressed={bookmarksOnly}
              aria-label={t('reader.bookmarksOnly')}
              title={t('reader.bookmarksOnly')}
              className={`p-1.5 rounded-xl border text-xs transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                bookmarksOnly
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${bookmarksOnly ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setProofreadMode((prev) => !prev)}
              aria-pressed={proofreadMode}
              aria-label={t('reader.proofread')}
              title={t('reader.proofread')}
              className={`p-1.5 rounded-xl border text-xs transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                proofreadMode
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
              }`}
            >
              <SpellCheck className="w-3.5 h-3.5" />
            </button>
          </>
        }
      >
        {renderMangalaCards('focus')}
      </FocusModeShell>
    </div>
  );
}
