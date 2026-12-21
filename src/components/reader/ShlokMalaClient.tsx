'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Volume2,
  Pause,
  Play,
  Copy,
  Check,
  X,
  Repeat,
  SkipBack,
  SkipForward,
  SpellCheck,
  Bookmark,
  Maximize2,
  ZoomIn,
  ZoomOut,
  PenLine,
} from 'lucide-react';
import { ShlokaLineRenderer } from './ShlokaLineRenderer';
import { FocusModeShell } from './FocusModeShell';
import { ScriptSwitcher } from '../theme/ScriptSwitcher';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText, formatShlokaLines, normalizeShloka } from '@/lib/formatShloka';
import { copyTextToClipboard } from '@/lib/clipboard';
import { saveLastReadPosition, useBookmarks } from '@/lib/bookmarks';
import { useTranslation } from '@/context/ScriptContext';
import { transliterate, getScriptFontClass } from '@/lib/transliterate';

interface ShlokItem {
  id: string;
  badge: string;
  chapter?: string;
  sanskrit: string;
  hindi: string;
  english: string;
  audio: string;
}

interface MalaData {
  malaNumber: number;
  title: string;
  subtitle?: string;
  source?: string;
  totalShlokas: number;
  shlokas: ShlokItem[];
}

interface ShlokMalaClientProps {
  data: MalaData;
  malaNum?: number;
  proofreadMode?: boolean;
}

function formatTime(seconds: number): string {
  if (!seconds || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function isSameShlok(a: ShlokItem | null, b: ShlokItem | null): boolean {
  if (!a || !b) return false;
  return a.id && b.id ? a.id === b.id : a === b;
}

export function ShlokMalaClient({ data, malaNum, proofreadMode: initialProofreadMode }: ShlokMalaClientProps) {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);
  const { bookmarks, toggle: toggleBookmarkItem } = useBookmarks();

  // Proofread mode: hydration-safe initial state, synced from URL query param on mount
  const [proofreadMode, setProofreadMode] = React.useState<boolean>(Boolean(initialProofreadMode));
  const [isFocusMode, setIsFocusMode] = React.useState<boolean>(false);
  const [bookmarksOnly, setBookmarksOnly] = React.useState<boolean>(false);
  const [fontSizeLevel, setFontSizeLevel] = React.useState<number>(1); // 0: Normal, 1: Large, 2: X-Large

  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('proofread') === '1') {
      setProofreadMode(true);
    }
  }, []);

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
        title: data.title,
        subtitle: data.source || t('reader.shlokMala'),
      });
    }
  }, [data.title, data.source, t]);

  const [sessionEdits, setSessionEdits] = React.useState<Record<string, string>>({});

  const [activeShlok, setActiveShlok] = React.useState<ShlokItem | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [playbackRate, setPlaybackRate] = React.useState(1.0);
  const [isLooping, setIsLooping] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentIndex = activeShlok
    ? data.shlokas.findIndex((s) => isSameShlok(s, activeShlok))
    : -1;
  const activeShlokText = activeShlok
    ? sessionEdits[
        `${malaNum ?? data.malaNumber}:${activeShlok.id || `shlok-${currentIndex}`}`
      ] ?? activeShlok.sanskrit
    : '';
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < data.shlokas.length - 1;

  // Prevent memory leaks / orphaned audio & timers when navigating away
  React.useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const getAudioSrc = (audioFile: string) => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
    return `${basePath}/audio/shlok_mala/${audioFile}`;
  };

  const toggleAudio = (shlok: ShlokItem) => {
    if (!shlok.audio) return;
    const audioSrc = getAudioSrc(shlok.audio);

    if (isSameShlok(activeShlok, shlok) && isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else if (isSameShlok(activeShlok, shlok) && !isPlaying) {
      if (audioRef.current) {
        audioRef.current.playbackRate = playbackRate;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch((err) => {
            setIsPlaying(false);
            console.error('Audio play error:', err);
          });
      }
    } else {
      setActiveShlok(shlok);
      if (audioRef.current) {
        audioRef.current.src = audioSrc;
        audioRef.current.playbackRate = playbackRate;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch((err) => {
            setIsPlaying(false);
            console.error('Audio play error:', err);
          });
      }
    }
  };

  const playPrevTrack = () => {
    if (hasPrev) {
      const prevShlok = data.shlokas[currentIndex - 1];
      if (prevShlok.audio) toggleAudio(prevShlok);
    }
  };

  const playNextTrack = () => {
    if (hasNext) {
      const nextShlok = data.shlokas[currentIndex + 1];
      if (nextShlok.audio) toggleAudio(nextShlok);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const cycleSpeed = () => {
    const speeds = [1.0, 1.25, 1.5, 0.75];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setPlaybackRate(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);

    // Auto-advance to next shloka in mala
    if (activeShlok) {
      const curIdx = data.shlokas.findIndex((s) => isSameShlok(s, activeShlok));
      if (curIdx !== -1 && curIdx < data.shlokas.length - 1) {
        const nextShlok = data.shlokas[curIdx + 1];
        if (nextShlok.audio) {
          toggleAudio(nextShlok);
        }
      }
    }
  };

  const handleApplyFix = (editKey: string, originalText: string, fix: AutoFixPayload) => {
    setSessionEdits((prev) => ({
      ...prev,
      [editKey]: applyAutoFixToShlokaText(prev[editKey] ?? originalText, fix),
    }));
  };

  const handleCopy = (id: string, text: string) => {
    void copyTextToClipboard(normalizeShloka(text)).then((ok) => {
      if (ok) {
        setCopiedId(id);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
      }
    });
  };

  const closePlayer = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setActiveShlok(null);
    setCurrentTime(0);
  };

  const changeFontSize = (delta: number) => {
    const next = Math.max(0, Math.min(2, fontSizeLevel + delta));
    setFontSizeLevel(next);
    try {
      localStorage.setItem('gurukulam_reader_font', next.toString());
    } catch (_) {}
  };

  const activeMalaNum = malaNum ?? data.malaNumber;
  const getBookmarkId = (shlok: ShlokItem, index: number) =>
    shlok.id || `mala-${activeMalaNum}-shlok-${index}`;

  const toggleMalaBookmark = (shlok: ShlokItem, index: number) => {
    const bmId = getBookmarkId(shlok, index);
    const shlokKey = shlok.id || `shlok-${index}`;
    const firstLine = formatShlokaLines(shlok.sanskrit)[0] || shlok.sanskrit;
    toggleBookmarkItem({
      id: bmId,
      title: `${data.title} • ${shlok.badge}`,
      subtitle: shlok.chapter || data.source,
      href: `/books/shlok-mala/${activeMalaNum}#${shlokKey}`,
      excerpt: firstLine.slice(0, 120),
    });
  };

  const bookmarkedCount = React.useMemo(
    () => data.shlokas.reduce((acc, s, i) => (bookmarks[getBookmarkId(s, i)] ? acc + 1 : acc), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.shlokas, bookmarks, activeMalaNum]
  );

  const overrideVerseFontClass =
    fontSizeLevel === 1
      ? undefined
      : fontSizeLevel === 0
        ? 'text-base sm:text-lg md:text-xl leading-relaxed'
        : 'text-xl sm:text-2xl md:text-3xl leading-loose';

  const hasAudio = React.useMemo(
    () => data.shlokas.some((s) => Boolean(s.audio)),
    [data.shlokas]
  );

  const visibleShlokas = React.useMemo(
    () =>
      data.shlokas
        .map((shlok, index) => ({ shlok, index }))
        .filter(({ shlok, index }) => !bookmarksOnly || Boolean(bookmarks[getBookmarkId(shlok, index)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.shlokas, bookmarksOnly, bookmarks, activeMalaNum]
  );

  const renderFontStepper = (compact = false) => (
    <div className="flex items-center rounded-xl border border-border-subtle bg-subtle/50 p-0.5">
      <button
        type="button"
        onClick={() => changeFontSize(-1)}
        disabled={fontSizeLevel <= 0}
        className={`${compact ? 'p-1' : 'p-1.5'} rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 text-xs`}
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
        className={`${compact ? 'p-1' : 'p-1.5'} rounded-lg text-textSecondary hover:text-textPrimary disabled:opacity-30 text-xs`}
        title="अक्षर बड़े करें (A+)"
        aria-label="Increase font size"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const renderShlokaCards = (prefix: string) => {
    if (visibleShlokas.length === 0) {
      return (
        <div className="p-10 sm:p-12 text-center rounded-2xl bg-surface border border-border-subtle text-textMuted space-y-3">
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
      );
    }

    return visibleShlokas.map(({ shlok, index }, listIdx) => {
      const shlokKey = shlok.id || `shlok-${index}`;
      const bmId = getBookmarkId(shlok, index);
      const isBookmarked = Boolean(bookmarks[bmId]);
      const editKey = `${activeMalaNum}:${shlokKey}`;
      const currentSanskrit = sessionEdits[editKey] ?? shlok.sanskrit;
      const isThisActive = isSameShlok(activeShlok, shlok);
      const isThisPlaying = isThisActive && isPlaying;
      const prevChapter = listIdx > 0 ? visibleShlokas[listIdx - 1].shlok.chapter : undefined;
      const showChapterHeader = shlok.chapter && shlok.chapter !== prevChapter;

      return (
        <React.Fragment key={`${prefix}-${shlokKey}`}>
          {showChapterHeader && (
            <div className="pt-6 pb-2 border-b-2 border-accent/30">
              <h2 className={`${fontClass} text-xl sm:text-2xl font-bold text-accent`}>
                {transliterate(shlok.chapter!, script)}
              </h2>
            </div>
          )}
          <article
            id={prefix === 'page' ? shlokKey : undefined}
            className={`p-6 sm:p-8 rounded-2xl bg-surface border transition-all duration-200 shadow-subtle scroll-mt-24 ${
              isThisActive || isBookmarked
                ? 'border-accent ring-1 ring-accent/25 bg-surface'
                : 'border-border-subtle hover:border-border-strong'
            }`}
          >
            {prefix === 'page' && (
              <span
                id={`shloka-${index + 1}`}
                className="block h-0 overflow-hidden scroll-mt-24"
                aria-hidden="true"
              />
            )}
            {/* Header Badge & Audio / Bookmark / Copy Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-border-subtle">
              <span className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap bg-accent-soft text-accent border border-accent/20 ${fontClass}`}>
                {transliterate(shlok.badge, script)}
              </span>

              <div className="flex items-center space-x-1.5 sm:space-x-2">
                {shlok.audio && (
                  <button
                    type="button"
                    onClick={() => toggleAudio(shlok)}
                    className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-subtle ${fontClass} ${
                      isThisPlaying
                        ? 'bg-accent text-on-accent scale-105'
                        : 'border border-border-subtle bg-subtle hover:bg-accent-soft text-textSecondary hover:text-accent'
                    }`}
                    title={isThisPlaying ? t('reader.playing') : t('reader.audioRecitation')}
                  >
                    {isThisPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>{t('reader.playing')}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-accent" />
                        <span>{t('reader.audioRecitation')}</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleMalaBookmark(shlok, index)}
                  aria-pressed={isBookmarked}
                  aria-label={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
                  title={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
                  className={`p-1.5 rounded-lg transition-colors min-h-[34px] min-w-[34px] flex items-center justify-center ${
                    isBookmarked
                      ? 'text-accent bg-accent-soft'
                      : 'text-textMuted hover:text-accent hover:bg-subtle'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy(shlokKey, currentSanskrit)}
                  className="p-1.5 rounded-lg text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[34px] min-w-[34px] flex items-center justify-center"
                  title={t('reader.copyVerse')}
                  aria-label={t('reader.copyVerse')}
                >
                  {copiedId === shlokKey ? (
                    <Check className="w-4 h-4 text-status-success" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>

                <Link
                  href={`/shodhan/?verseId=${encodeURIComponent(shlokKey)}`}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[34px]"
                  title={t('reader.suggestCorrection')}
                  aria-label={t('reader.suggestCorrection')}
                >
                  <PenLine className="w-3.5 h-3.5 shrink-0" />
                  <span className={`hidden sm:inline ${fontClass}`}>{t('reader.suggestCorrection')}</span>
                </Link>
              </div>
            </div>

            {/* Sanskrit Verse — diagnostic card in proofread mode */}
            <div className="py-2">
              {proofreadMode ? (
                <ShlokaDiagnosticCard
                  text={currentSanskrit}
                  proofreadMode={true}
                  onApplyFix={(fix) => handleApplyFix(editKey, shlok.sanskrit, fix)}
                />
              ) : (
                <ShlokaLineRenderer
                  text={currentSanskrit}
                  overrideMeterClass={overrideVerseFontClass}
                />
              )}
            </div>

            {/* Translations */}
            {(shlok.hindi || shlok.english) && (
              <div className="mt-6 pt-4 border-t border-border-subtle space-y-4">
                {shlok.hindi && (
                  <div className={`p-4 rounded-xl bg-subtle/50 border border-border-subtle text-sm sm:text-base leading-relaxed text-textSecondary ${fontClass}`}>
                    <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-accent-soft text-accent mb-2 ${fontClass}`}>
                      {t('reader.hindiMeaning')}
                    </span>
                    <p>{script === 'english' ? shlok.hindi : transliterate(shlok.hindi, script)}</p>
                  </div>
                )}

                {shlok.english && (
                  <div className="p-4 rounded-xl bg-subtle/30 border border-border-subtle text-xs sm:text-sm leading-relaxed text-textMuted italic">
                    <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-surface border border-border-subtle text-textSecondary mb-2 not-italic ${fontClass}`}>
                      {t('reader.englishMeaning')}
                    </span>
                    <p>{shlok.english}</p>
                  </div>
                )}
              </div>
            )}
          </article>
        </React.Fragment>
      );
    });
  };

  return (
    <div className="space-y-6 pb-28">
      {/* Header with Mala Switcher & Localized Title */}
      <div className="text-center space-y-4 mb-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/books/shlok-mala/1"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              activeMalaNum === 1
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {t('reader.shlokMala')} 1
          </Link>
          <Link
            href="/books/shlok-mala/2"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              activeMalaNum === 2
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {t('reader.shlokMala')} 2
          </Link>
          <Link
            href="/books/shlok-mala/3"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              activeMalaNum === 3
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {transliterate('गीता के अमूल्य श्लोक', script)}
          </Link>
          <Link
            href="/books/shlok-mala/4"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              activeMalaNum === 4
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {transliterate('मकरन्दसङ्ग्रहम्', script)}
          </Link>
        </div>

        <h1 className={`${fontClass} text-3xl sm:text-4xl font-bold text-textPrimary`}>
          {transliterate(data.title, script)}
        </h1>

        {/* Reader Toolbar: Font Scale, Bookmarks Filter, Focus Mode, Proofread */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {renderFontStepper(false)}

          <button
            type="button"
            onClick={() => setBookmarksOnly((prev) => !prev)}
            aria-pressed={bookmarksOnly}
            aria-label={t('reader.bookmarksOnly')}
            title={t('reader.bookmarksOnly')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border min-h-[36px] ${fontClass} ${
              bookmarksOnly
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface hover:bg-subtle text-textSecondary hover:text-accent'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 shrink-0 ${bookmarksOnly ? 'fill-current' : ''}`} />
            <span>{t('reader.bookmarksOnly')}</span>
            {bookmarkedCount > 0 && (
              <span className="px-1.5 rounded-full bg-subtle border border-border-subtle text-[10px] font-mono font-bold">
                {bookmarkedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsFocusMode(true)}
            aria-label="Toggle focus reading mode"
            title={`${t('reader.zenMode')} (Esc)`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border border-border-subtle bg-surface hover:bg-accent-soft text-textSecondary hover:text-accent hover:border-accent/40 min-h-[36px] ${fontClass}`}
          >
            <Maximize2 className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>{t('reader.zenMode')}</span>
          </button>

          <button
            type="button"
            onClick={() => setProofreadMode((prev) => !prev)}
            aria-pressed={proofreadMode}
            aria-label={t('reader.proofread')}
            title={t('reader.proofread')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border min-h-[36px] ${fontClass} ${
              proofreadMode
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface hover:bg-subtle text-textSecondary hover:text-accent'
            }`}
          >
            <SpellCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t('reader.proofread')}</span>
          </button>
        </div>

        <p className={`text-sm text-textSecondary max-w-xl mx-auto ${fontClass}`}>
          {data.source ? transliterate(data.source, script) : t('reader.ramayana')} •{' '}
          {data.subtitle
            ? transliterate(data.subtitle, script)
            : hasAudio
              ? `${t('reader.audioRecitation')} (${t('reader.totalVerses')}: ${data.totalShlokas})`
              : `${t('reader.totalVerses')}: ${data.totalShlokas}`}
        </p>
      </div>

      {/* Hidden Audio Element with Native Gapless Looping */}
      <audio
        ref={audioRef}
        loop={isLooping}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackRate;
          }
          handleTimeUpdate();
        }}
        onEnded={handleEnded}
      />

      {/* Shloka Cards List */}
      {renderShlokaCards('page')}

      {/* Focus Mode (ध्यान मोड) Fullscreen Zen Overlay */}
      <FocusModeShell
        isOpen={isFocusMode}
        onClose={() => setIsFocusMode(false)}
        badgeLabel={data.source ? transliterate(data.source, script) : t('reader.shlokMala')}
        title={transliterate(data.title, script)}
        subtitle={`${t('reader.totalVerses')}: ${data.totalShlokas}`}
        exitLabel={t('reader.exitZen')}
        fontClass={fontClass}
        bottomPaddingClass={activeShlok ? 'pb-40' : 'pb-24'}
        controls={
          <>
            <ScriptSwitcher />
            {renderFontStepper(true)}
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
        {renderShlokaCards('focus')}
      </FocusModeShell>

      {/* Floating Bottom Audio Player Bar (elevated above Focus Mode when open) */}
      {activeShlok && (
        <div
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
          className={`fixed left-4 right-4 max-w-2xl mx-auto ${
            isFocusMode ? 'z-[60]' : 'z-30'
          } bg-surface/95 backdrop-blur-md border border-border-strong rounded-3xl p-3 sm:p-4 shadow-elevated animate-fadeIn`}
        >
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center space-x-1.5 sm:space-x-2 overflow-hidden min-w-0">
              {/* Skip to Previous Shloka */}
              <button
                type="button"
                onClick={playPrevTrack}
                disabled={!hasPrev}
                className="w-8 h-8 rounded-full border border-border-subtle bg-surface hover:bg-subtle text-textSecondary disabled:opacity-30 disabled:hover:text-textSecondary flex items-center justify-center transition-colors flex-shrink-0"
                title="पिछला श्लोक (Previous)"
                aria-label="Previous Shloka"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              {/* Play / Pause Toggle */}
              <button
                type="button"
                onClick={() => toggleAudio(activeShlok)}
                className="w-10 h-10 rounded-full bg-accent text-on-accent flex items-center justify-center flex-shrink-0 hover:bg-accent-hover transition-colors shadow-subtle"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </button>

              {/* Skip to Next Shloka */}
              <button
                type="button"
                onClick={playNextTrack}
                disabled={!hasNext}
                className="w-8 h-8 rounded-full border border-border-subtle bg-surface hover:bg-subtle text-textSecondary disabled:opacity-30 disabled:hover:text-textSecondary flex items-center justify-center transition-colors flex-shrink-0"
                title="अगला श्लोक (Next)"
                aria-label="Next Shloka"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <div className="min-w-0 pl-1">
                <p className={`text-xs font-bold text-accent truncate ${fontClass}`}>
                  {transliterate(activeShlok.badge, script)}
                </p>
                <p className={`text-xs text-textSecondary truncate ${fontClass}`}>
                  {transliterate(formatShlokaLines(activeShlokText)[0] || activeShlokText, script)}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1.5 sm:space-x-2 flex-shrink-0">
              {/* Repeat / Loop Mode Toggle for Memorization */}
              <button
                type="button"
                onClick={() => setIsLooping(!isLooping)}
                className={`p-1.5 sm:px-2 sm:py-1 rounded-lg border text-[11px] font-semibold transition-colors flex items-center space-x-1 ${
                  isLooping
                    ? 'bg-accent-soft text-accent border-accent/40 font-bold'
                    : 'border-border-subtle text-textSecondary hover:text-accent hover:bg-subtle'
                }`}
                title={isLooping ? 'आवर्तन/लूप सक्रिय: श्लोक बार-बार बजेगा (Repeat ON)' : 'आवर्तन/लूप चालू करें (Repeat OFF)'}
                aria-label="Toggle repeat loop mode"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span className={`hidden sm:inline ${fontClass}`}>{t('reader.loop')}</span>
              </button>

              {/* Playback speed */}
              <button
                type="button"
                onClick={cycleSpeed}
                className="px-2 py-1 rounded-lg border border-border-subtle text-[11px] font-semibold text-textSecondary hover:text-accent hover:bg-subtle transition-colors"
                title="Playback Speed"
              >
                {playbackRate}x
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={closePlayer}
                className="p-1.5 rounded-full text-textMuted hover:text-textPrimary hover:bg-subtle transition-colors"
                aria-label="Close player"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Seek progress bar & time */}
          <div className="flex items-center space-x-3 text-[11px] text-textMuted font-mono tabular-nums">
            <span className="min-w-[2.5rem] text-right shrink-0 whitespace-nowrap">{formatTime(currentTime)}</span>
            <input
              id="shlok-audio-seek"
              name="shlok-audio-seek"
              aria-label="Audio playback progress"
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="flex-1 min-w-0 h-1.5 bg-subtle rounded-lg appearance-none cursor-pointer accent-accent"
            />
            <span className="min-w-[2.5rem] shrink-0 whitespace-nowrap">{formatTime(duration)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
