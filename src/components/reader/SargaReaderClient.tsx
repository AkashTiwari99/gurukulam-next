'use client';

import * as React from 'react';
import { ShlokaCard, Verse } from './ShlokaCard';
import { ScriptSwitcher } from '../theme/ScriptSwitcher';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText } from '@/lib/formatShloka';
import { useTranslation } from '@/context/ScriptContext';
import { transliterate, getScriptFontClass } from '@/lib/transliterate';
import {
  Search,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Bookmark,
  Share2,
  Check,
  Maximize2,
  Minimize2,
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

  const [fontSizeLevel, setFontSizeLevel] = React.useState<number>(1); // 0: Normal, 1: Large, 2: X-Large
  const [expandAll, setExpandAll] = React.useState<boolean>(false);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [bookmarks, setBookmarks] = React.useState<Record<string, boolean>>({});
  const [isFocusMode, setIsFocusMode] = React.useState<boolean>(false);
  const [scrollProgress, setScrollProgress] = React.useState<number>(0);
  const [sessionEdits, setSessionEdits] = React.useState<Record<string, string>>({});

  // Proofread mode: hydration-safe initial state, synced from URL query param on mount
  const [proofreadMode, setProofreadMode] = React.useState<boolean>(Boolean(initialProofreadMode));

  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('proofread') === '1') {
      setProofreadMode(true);
    }
  }, []);

  // Load bookmarks & font size from localStorage
  React.useEffect(() => {
    try {
      const savedBm = localStorage.getItem('gurukulam_bookmarks');
      if (savedBm) setBookmarks(JSON.parse(savedBm));
      const savedFs = localStorage.getItem('gurukulam_reader_font');
      if (savedFs) setFontSizeLevel(parseInt(savedFs, 10));
    } catch (_) {}
  }, []);

  // Track scroll progress when reading in normal window mode
  React.useEffect(() => {
    if (isFocusMode) return;
    const handleScroll = () => {
      const el = document.documentElement;
      const totalHeight = el.scrollHeight - el.clientHeight;
      if (totalHeight > 0) {
        if (totalHeight - window.scrollY <= 2) {
          setScrollProgress(100);
        } else {
          const current = Math.min(
            100,
            Math.max(0, Math.round((window.scrollY / totalHeight) * 100))
          );
          setScrollProgress(current);
        }
      }
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isFocusMode]);

  // Lock background scroll when Focus Mode is open
  React.useEffect(() => {
    if (!isFocusMode) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setScrollProgress(0);

    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isFocusMode]);

  // Track scroll progress inside Focus Mode container
  const handleFocusScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const totalHeight = el.scrollHeight - el.clientHeight;
    if (totalHeight > 0) {
      if (totalHeight - el.scrollTop <= 2) {
        setScrollProgress(100);
      } else {
        const current = Math.min(
          100,
          Math.max(0, Math.round((el.scrollTop / totalHeight) * 100))
        );
        setScrollProgress(current);
      }
    }
  };

  // Exit focus mode on Escape
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFocusMode) {
        setIsFocusMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocusMode]);

  const toggleBookmark = (verseId: string) => {
    const updated = { ...bookmarks, [verseId]: !bookmarks[verseId] };
    if (!updated[verseId]) delete updated[verseId];
    setBookmarks(updated);
    try {
      localStorage.setItem('gurukulam_bookmarks', JSON.stringify(updated));
    } catch (_) {}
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

  // Verse filtering
  const query = searchQuery.trim().toLowerCase();
  const filteredVerses = query
    ? verses.filter((v) => {
        const currentText = sessionEdits[v.id] ?? v.text;
        return (
          currentText.toLowerCase().includes(query) ||
          (v.number && v.number.includes(query)) ||
          (v.uvacha && v.uvacha.toLowerCase().includes(query)) ||
          (v.vyakhya && v.vyakhya.text.toLowerCase().includes(query))
        );
      })
    : verses;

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
          {query && ` • मिले: ${filteredVerses.length}`}
        </p>
      </div>

      {/* Reader Controls Toolbar (Sticky or docked) */}
      <div className="p-3 sm:p-4 rounded-2xl bg-surface border border-border-subtle shadow-subtle flex flex-wrap items-center justify-between gap-3">
        {/* Search within chapter */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-textMuted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('reader.searchVerse')}
            className={`w-full pl-8 pr-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/40 text-textPrimary text-xs focus:outline-none focus:border-accent ${fontClass}`}
          />
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Multi-Script Transliteration Switcher */}
          <ScriptSwitcher />

          {/* Font Size Adjuster */}
          <div className="flex items-center rounded-xl border border-border-subtle bg-subtle/50 p-0.5">
            <button
              type="button"
              onClick={() => changeFontSize(-1)}
              disabled={fontSizeLevel <= 0}
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 disabled:hover:text-textSecondary text-xs"
              title="अक्षर छोटे करें (A-)"
              aria-label="Decrease font size"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-semibold text-textMuted">
              {['A', 'A+', 'A++'][fontSizeLevel]}
            </span>
            <button
              type="button"
              onClick={() => changeFontSize(1)}
              disabled={fontSizeLevel >= 2}
              className="p-1.5 rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 disabled:hover:text-textSecondary text-xs"
              title="अक्षर बड़े करें (A+)"
              aria-label="Increase font size"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Expand/Collapse All Commentary Toggle */}
          <button
            type="button"
            onClick={() => setExpandAll(!expandAll)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-subtle text-textSecondary hover:text-textPrimary text-xs font-medium transition-colors min-h-[38px] sm:min-h-[36px]"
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
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-accent-soft hover:text-accent hover:border-accent/40 text-textSecondary text-xs font-medium transition-colors min-h-[38px] sm:min-h-[36px]"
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
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors min-h-[38px] sm:min-h-[36px] ${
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
      <div className="space-y-6">
        {filteredVerses.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-surface border border-border-subtle text-textMuted space-y-2">
            <p className="text-base font-semibold">कोई श्लोक नहीं मिला</p>
            <p className="text-xs">कृपया अन्य शब्द या संख्या टाइप करें।</p>
          </div>
        ) : (
          filteredVerses.map((verse, idx) => {
            const displayVerse = sessionEdits[verse.id]
              ? { ...verse, text: sessionEdits[verse.id] }
              : verse;
            return (
              <ShlokaCard
                key={verse.id || idx}
                verse={displayVerse}
                index={idx}
                fontSizeClass={verseFontClasses}
                forceExpandVyakhya={expandAll}
                isBookmarked={!!bookmarks[verse.id]}
                onToggleBookmark={() => toggleBookmark(verse.id)}
                proofreadMode={proofreadMode}
                onApplyFix={(fix) => handleApplyFix(verse.id, verse.text, fix)}
              />
            );
          })
        )}
      </div>

      {/* Focus Mode (ध्यान मोड) Fullscreen Zen Overlay */}
      {isFocusMode && (
        <div
          onScroll={handleFocusScroll}
          className="fixed inset-0 z-50 bg-canvas overflow-y-auto animate-fadeIn"
        >
          {/* Top Zen Navigation Bar */}
          <header className="sticky top-0 z-50 w-full bg-canvas/95 backdrop-blur-md border-b border-border-subtle py-2.5 px-4 sm:px-8 flex items-center justify-between gap-4">
            {/* Title */}
            <div className="min-w-0 flex items-center space-x-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-accent">
                {transliterate(kandaTitle, script)}
              </span>
              <span className="text-border-strong">•</span>
              <span className={`text-xs font-semibold text-textPrimary truncate ${fontClass}`}>
                {transliterate(sargaTitle, script)}
              </span>
            </div>

            {/* Reading Progress Indicator */}
            <div className="hidden sm:flex items-center space-x-3 text-xs text-textMuted font-mono">
              <div className="w-28 sm:w-36 h-1.5 bg-subtle rounded-full overflow-hidden border border-border-subtle">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${scrollProgress}%` }}
                />
              </div>
              <span className="w-8 text-right">{scrollProgress}%</span>
            </div>

            {/* Controls */}
            <div className="flex items-center space-x-2">
              {/* Script Transliteration Switcher */}
              <ScriptSwitcher />

              {/* Font scale */}
              <div className="flex items-center rounded-xl border border-border-subtle bg-subtle/50 p-0.5">
                <button
                  type="button"
                  onClick={() => changeFontSize(-1)}
                  disabled={fontSizeLevel <= 0}
                  className="p-1 rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 text-xs"
                  title="अक्षर छोटे करें"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[10px] font-semibold text-textMuted font-mono">
                  {['A', 'A+', 'A++'][fontSizeLevel]}
                </span>
                <button
                  type="button"
                  onClick={() => changeFontSize(1)}
                  disabled={fontSizeLevel >= 2}
                  className="p-1 rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 text-xs"
                  title="अक्षर बड़े करें"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Commentary Toggle */}
              <button
                type="button"
                onClick={() => setExpandAll(!expandAll)}
                className="p-1.5 rounded-xl border border-border-subtle bg-subtle/50 hover:bg-subtle text-textSecondary text-xs"
                title={expandAll ? 'व्याख्या समेटें' : 'व्याख्या विस्तार'}
              >
                {expandAll ? <EyeOff className="w-3.5 h-3.5 text-accent" /> : <Eye className="w-3.5 h-3.5" />}
              </button>

              {/* Proofread Mode Toggle */}
              <button
                type="button"
                onClick={() => setProofreadMode((prev) => !prev)}
                aria-pressed={proofreadMode}
                aria-label={t('reader.proofread')}
                title={t('reader.proofread')}
                className={`p-1.5 rounded-xl border text-xs transition-colors ${
                  proofreadMode
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-subtle/50 text-textSecondary hover:bg-accent-soft hover:text-accent hover:border-accent/40'
                }`}
              >
                <SpellCheck className="w-3.5 h-3.5" />
              </button>

              {/* Exit Focus Mode */}
              <button
                type="button"
                onClick={() => setIsFocusMode(false)}
                className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-on-accent text-xs font-semibold transition-colors shadow-subtle min-h-[34px]"
                title="Exit Focus Mode (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className={fontClass}>{t('reader.exitZen')} (Esc)</span>
              </button>
            </div>
          </header>

          {/* Reading Canvas in Zen Mode */}
          <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
            <div className="text-center space-y-2 pb-6 border-b border-border-subtle">
              <span className="text-[11px] font-semibold text-accent uppercase tracking-widest">
                {transliterate(kandaTitle, script)}
              </span>
              <h2 className={`${fontClass} text-2xl sm:text-3xl font-bold text-textPrimary`}>
                {transliterate(sargaTitle, script)}
              </h2>
              <p className={`text-xs text-textMuted ${fontClass}`}>
                {t('reader.totalVerses')}: {totalVerses}
              </p>
            </div>

            <div className="space-y-8">
              {filteredVerses.map((verse, idx) => {
                const displayVerse = sessionEdits[verse.id]
                  ? { ...verse, text: sessionEdits[verse.id] }
                  : verse;
                return (
                  <ShlokaCard
                    key={`focus-${verse.id || idx}`}
                    verse={displayVerse}
                    index={idx}
                    fontSizeClass={verseFontClasses}
                    forceExpandVyakhya={expandAll}
                    isBookmarked={!!bookmarks[verse.id]}
                    onToggleBookmark={() => toggleBookmark(verse.id)}
                    proofreadMode={proofreadMode}
                    onApplyFix={(fix) => handleApplyFix(verse.id, verse.text, fix)}
                  />
                );
              })}
            </div>

            {/* Zen Footer */}
            <div className="pt-12 pb-24 text-center">
              <button
                type="button"
                onClick={() => setIsFocusMode(false)}
                className="px-6 py-2.5 rounded-full border border-border-strong bg-surface hover:bg-subtle text-xs font-semibold text-textSecondary hover:text-textPrimary transition-colors shadow-subtle"
              >
                ← सामान्य पृष्ठ पर लौटें (Exit Focus Mode)
              </button>
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
