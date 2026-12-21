'use client';

import * as React from 'react';
import { ShlokaCard, Verse } from './ShlokaCard';
import { FocusModeShell } from './FocusModeShell';
import { ScriptSwitcher } from '../theme/ScriptSwitcher';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText } from '@/lib/formatShloka';
import { saveLastReadPosition, useBookmarks } from '@/lib/bookmarks';
import { useTranslation } from '@/context/ScriptContext';
import { transliterate, getScriptFontClass } from '@/lib/transliterate';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Bookmark,
  Maximize2,
  SpellCheck,
} from 'lucide-react';

interface SargaReaderClientProps {
  verses: Verse[];
  kandaTitle: string;
  sargaTitle: string;
  sargaNum: number;
  totalVerses: number;
  proofreadMode?: boolean;
}

export function SargaReaderClient({
  verses,
  kandaTitle,
  sargaTitle,
  sargaNum,
  totalVerses,
  proofreadMode: initialProofreadMode,
}: SargaReaderClientProps) {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const { bookmarks, toggle: toggleBookmarkItem } = useBookmarks();

  const [fontSizeLevel, setFontSizeLevel] = React.useState<number>(1); // 0: Normal, 1: Large, 2: X-Large
  const [expandAll, setExpandAll] = React.useState<boolean>(false);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [bookmarksOnly, setBookmarksOnly] = React.useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = React.useState<boolean>(false);
  const [sessionEdits, setSessionEdits] = React.useState<Record<string, string>>({});

  // Proofread mode: hydration-safe initial state, synced from URL query param on mount
  const [proofreadMode, setProofreadMode] = React.useState<boolean>(Boolean(initialProofreadMode));

  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('proofread') === '1') {
      setProofreadMode(true);
    }
  }, []);

  // Load reader font size & record last-read position
  React.useEffect(() => {
    try {
      const savedFs = localStorage.getItem('gurukulam_reader_font');
      if (savedFs) {
        const parsed = parseInt(savedFs, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 2) {
          setFontSizeLevel(parsed);
        }
      }
    } catch (_) {}

    if (typeof window !== 'undefined') {
      saveLastReadPosition({
        href: window.location.pathname,
        title: sargaTitle,
        subtitle: `${kandaTitle} • सर्ग ${sargaNum}`,
      });
    }
  }, [kandaTitle, sargaTitle, sargaNum]);

  const toggleBookmark = (verse: Verse) => {
    const baseHref = typeof window !== 'undefined' ? window.location.pathname : '/books/ramayana';
    const firstLine = (verse.text || '').split(/\r?\n/)[0] || '';
    toggleBookmarkItem({
      id: verse.id,
      title: `${sargaTitle} • ${verse.number ? `${t('reader.shloka')} ${verse.number}` : verse.id}`,
      subtitle: kandaTitle,
      href: `${baseHref}#${verse.id}`,
      excerpt: firstLine.slice(0, 120),
    });
  };

  const changeFontSize = (delta: number) => {
    const next = Math.max(0, Math.min(2, fontSizeLevel + delta));
    setFontSizeLevel(next);
    try {
      localStorage.setItem('gurukulam_reader_font', next.toString());
    } catch (_) {}
  };

  const handleApplyFix = (verseId: string, originalText: string, fix: AutoFixPayload) => {
    setSessionEdits((prev) => ({
      ...prev,
      [verseId]: applyAutoFixToShlokaText(prev[verseId] ?? originalText, fix),
    }));
  };

  // Font size mapping
  const verseFontClasses = [
    'text-base sm:text-lg md:text-xl leading-relaxed',
    'text-lg sm:text-xl md:text-2xl leading-loose',
    'text-xl sm:text-2xl md:text-3xl leading-loose',
  ][fontSizeLevel];

  const bookmarkedCountInSarga = React.useMemo(
    () => verses.reduce((acc, v) => (bookmarks[v.id] ? acc + 1 : acc), 0),
    [verses, bookmarks]
  );

  // Verse filtering (search + optional Bookmarked Only)
  const query = searchQuery.trim().toLowerCase();
  const filteredVerses = verses.filter((v) => {
    if (bookmarksOnly && !bookmarks[v.id]) {
      return false;
    }
    if (!query) return true;
    const currentText = sessionEdits[v.id] ?? v.text;
    return (
      currentText.toLowerCase().includes(query) ||
      (v.number && v.number.includes(query)) ||
      (v.uvacha && v.uvacha.toLowerCase().includes(query)) ||
      (v.vyakhya && v.vyakhya.text.toLowerCase().includes(query))
    );
  });

  const renderFontStepper = (compact = false) => (
    <div className="flex items-center rounded-xl border border-border-subtle bg-subtle/50 p-0.5">
      <button
        type="button"
        onClick={() => changeFontSize(-1)}
        disabled={fontSizeLevel <= 0}
        className={`${compact ? 'p-1' : 'p-1.5'} rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 disabled:hover:text-textSecondary text-xs`}
        title="अक्षर छोटे करें (A-)"
        aria-label="Decrease font size"
      >
        <ZoomOut className="w-3.5 h-3.5" />
      </button>
      <span className={`${compact ? 'px-1.5 text-[10px]' : 'px-2 text-[11px]'} font-semibold text-textMuted font-mono`}>
        {['A', 'A+', 'A++'][fontSizeLevel]}
      </span>
      <button
        type="button"
        onClick={() => changeFontSize(1)}
        disabled={fontSizeLevel >= 2}
        className={`${compact ? 'p-1' : 'p-1.5'} rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 disabled:hover:text-textSecondary text-xs`}
        title="अक्षर बड़े करें (A+)"
        aria-label="Increase font size"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const renderBookmarksFilterBtn = (compact = false) => (
    <button
      type="button"
      onClick={() => setBookmarksOnly((prev) => !prev)}
      aria-pressed={bookmarksOnly}
      title={t('reader.bookmarksOnly')}
      aria-label={t('reader.bookmarksOnly')}
      className={`flex items-center space-x-1.5 ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
      } rounded-xl border text-xs font-medium transition-colors min-h-[36px] ${
        bookmarksOnly
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
      }`}
    >
      <Bookmark className={`w-3.5 h-3.5 shrink-0 ${bookmarksOnly ? 'fill-current' : ''}`} />
      <span className={`${compact ? 'hidden sm:inline' : 'hidden sm:inline'} ${fontClass}`}>
        {t('reader.bookmarksOnly')}
      </span>
      {bookmarkedCountInSarga > 0 && (
        <span className="px-1.5 py-0.5 rounded-full bg-surface border border-border-subtle text-xs font-mono font-semibold tabular-nums">
          {bookmarkedCountInSarga}
        </span>
      )}
    </button>
  );

  const renderVersesList = (prefix: string) =>
    filteredVerses.length === 0 ? (
      <div className="p-10 sm:p-12 text-center rounded-2xl bg-surface border border-border-subtle text-textMuted space-y-3">
        <p className={`text-base font-semibold text-textPrimary ${fontClass}`}>
          {bookmarksOnly ? t('reader.noBookmarksInView') : 'कोई श्लोक नहीं मिला'}
        </p>
        {!bookmarksOnly && (
          <p className="text-xs">कृपया अन्य शब्द या संख्या टाइप करें।</p>
        )}
        {bookmarksOnly && (
          <button
            type="button"
            onClick={() => setBookmarksOnly(false)}
            className={`px-4 py-2 rounded-full bg-accent text-on-accent text-xs font-semibold hover:bg-accent-hover transition-colors ${fontClass}`}
          >
            {t('common.viewAll')}
          </button>
        )}
      </div>
    ) : (
      filteredVerses.map((verse, idx) => {
        const displayVerse = sessionEdits[verse.id]
          ? { ...verse, text: sessionEdits[verse.id] }
          : verse;
        return (
          <ShlokaCard
            key={`${prefix}-${verse.id || idx}`}
            idPrefix={prefix}
            verse={displayVerse}
            index={idx}
            fontSizeClass={verseFontClasses}
            forceExpandVyakhya={expandAll}
            isBookmarked={!!bookmarks[verse.id]}
            onToggleBookmark={() => toggleBookmark(verse)}
            proofreadMode={proofreadMode}
            onApplyFix={(fix) => handleApplyFix(verse.id, verse.text, fix)}
          />
        );
      })
    );

  return (
    <div className="space-y-6">
      {/* Sarga Header Title */}
      <div className="text-center space-y-3">
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-accent-soft text-accent uppercase tracking-wider">
          {transliterate(kandaTitle, script)}
        </span>
        <h1 className={`${fontClass} text-2xl sm:text-3xl md:text-4xl font-bold text-textPrimary`}>
          {transliterate(sargaTitle, script)}
        </h1>
        <p className="text-xs sm:text-sm text-textMuted">
          कुल श्लोक संख्या: <span className="font-semibold text-textPrimary">{totalVerses}</span>
          {(query || bookmarksOnly) && ` • मिले: ${filteredVerses.length}`}
        </p>
      </div>

      {/* Reader Controls Toolbar */}
      <div className="p-3 sm:p-4 rounded-2xl bg-surface border border-border-subtle shadow-subtle flex flex-wrap items-center justify-between gap-3">
        {/* Search within chapter */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="sarga-verse-search"
            name="sarga-verse-search"
            aria-label="Search within chapter verses"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('reader.searchVerse')}
            className={`w-full pl-8 pr-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/40 text-textPrimary text-xs focus:outline-none focus:border-accent ${fontClass}`}
          />
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <ScriptSwitcher />
          {renderFontStepper(false)}
          {renderBookmarksFilterBtn(false)}

          {/* Expand/Collapse All Commentary Toggle */}
          <button
            type="button"
            onClick={() => setExpandAll(!expandAll)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-subtle text-textSecondary hover:text-textPrimary text-xs font-medium transition-colors min-h-[36px]"
            title={t('reader.commentary')}
          >
            {expandAll ? <EyeOff className="w-3.5 h-3.5 text-accent" /> : <Eye className="w-3.5 h-3.5" />}
            <span className={`hidden sm:inline ${fontClass}`}>
              {t('reader.commentary')}
            </span>
          </button>

          {/* Focus / Zen Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsFocusMode(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-accent-soft hover:text-accent hover:border-accent/40 text-textSecondary text-xs font-medium transition-colors min-h-[36px]"
            title={`${t('reader.zenMode')} (Esc)`}
            aria-label="Toggle focus reading mode"
          >
            <Maximize2 className="w-3.5 h-3.5 text-accent" />
            <span className={`hidden sm:inline ${fontClass}`}>{t('reader.zenMode')}</span>
          </button>

          {/* Proofread Mode Toggle */}
          <button
            type="button"
            onClick={() => setProofreadMode((prev) => !prev)}
            aria-pressed={proofreadMode}
            aria-label={t('reader.proofread')}
            title={t('reader.proofread')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors min-h-[36px] ${
              proofreadMode
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
            }`}
          >
            <SpellCheck className="w-3.5 h-3.5 shrink-0" />
            <span className={`hidden sm:inline ${fontClass}`}>
              {t('reader.proofread')}
            </span>
          </button>
        </div>
      </div>

      {/* Verses List */}
      <div className="space-y-6">{renderVersesList('page')}</div>

      {/* Focus Mode (ध्यान मोड) Fullscreen Zen Overlay */}
      <FocusModeShell
        isOpen={isFocusMode}
        onClose={() => setIsFocusMode(false)}
        badgeLabel={transliterate(kandaTitle, script)}
        title={transliterate(sargaTitle, script)}
        subtitle={`${t('reader.totalVerses')}: ${totalVerses}`}
        exitLabel={t('reader.exitZen')}
        fontClass={fontClass}
        controls={
          <>
            <ScriptSwitcher />
            {renderFontStepper(true)}
            {renderBookmarksFilterBtn(true)}
            <button
              type="button"
              onClick={() => setExpandAll(!expandAll)}
              className="p-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-subtle text-textSecondary text-xs min-h-[36px] min-w-[36px] flex items-center justify-center"
              title={expandAll ? 'व्याख्या समेटें' : 'व्याख्या विस्तार'}
              aria-label={t('reader.commentary')}
              aria-pressed={expandAll}
            >
              {expandAll ? <EyeOff className="w-3.5 h-3.5 text-accent" /> : <Eye className="w-3.5 h-3.5" />}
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
        {renderVersesList('focus')}
      </FocusModeShell>
    </div>
  );
}
