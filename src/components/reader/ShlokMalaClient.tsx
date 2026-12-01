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
} from 'lucide-react';
import { ShlokaLineRenderer } from './ShlokaLineRenderer';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText, formatShlokaLines, normalizeShloka } from '@/lib/formatShloka';
import { copyTextToClipboard } from '@/lib/clipboard';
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

  // Proofread mode: hydration-safe initial state, synced from URL query param on mount
  const [proofreadMode, setProofreadMode] = React.useState<boolean>(Boolean(initialProofreadMode));

  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get('proofread') === '1') {
      setProofreadMode(true);
    }
  }, []);

  const [sessionEdits, setSessionEdits] = React.useState<Record<string, string>>({});

  const [activeShlok, setActiveShlok] = React.useState<ShlokItem | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [playbackRate, setPlaybackRate] = React.useState(1.0);
  const [isLooping, setIsLooping] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);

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

  // Prevent memory leaks / orphaned audio when navigating away
  React.useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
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
      audioRef.current?.play().catch((err) => console.error('Audio play error:', err));
      setIsPlaying(true);
    } else {
      setActiveShlok(shlok);
      if (audioRef.current) {
        audioRef.current.src = audioSrc;
        audioRef.current.playbackRate = playbackRate;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch((err) => console.error('Audio play error:', err));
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
        setTimeout(() => setCopiedId(null), 2000);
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

  const hasAudio = React.useMemo(
    () => data.shlokas.some((s) => Boolean(s.audio)),
    [data.shlokas]
  );

  return (
    <div className="space-y-6 pb-28">
      {/* Header with Mala Switcher & Localized Title */}
      <div className="text-center space-y-4 mb-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/books/shlok-mala/1"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              (malaNum || data.malaNumber) === 1
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {t('reader.shlokMala')} 1
          </Link>
          <Link
            href="/books/shlok-mala/2"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              (malaNum || data.malaNumber) === 2
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {t('reader.shlokMala')} 2
          </Link>
          <Link
            href="/books/shlok-mala/3"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              (malaNum || data.malaNumber) === 3
                ? 'bg-accent text-on-accent shadow-subtle'
                : 'bg-surface border border-border-subtle text-textSecondary hover:border-accent'
            }`}
          >
            {transliterate('गीता के अमूल्य श्लोक', script)}
          </Link>
          <Link
            href="/books/shlok-mala/4"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[38px] flex items-center ${fontClass} ${
              (malaNum || data.malaNumber) === 4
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

        {/* Proofread Mode toggle */}
        <button
          type="button"
          onClick={() => setProofreadMode((prev) => !prev)}
          aria-pressed={proofreadMode}
          aria-label={t('reader.proofread')}
          title={t('reader.proofread')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${fontClass} ${
            proofreadMode
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-border-subtle bg-surface hover:bg-subtle text-textSecondary hover:text-accent'
          }`}
        >
          <SpellCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{t('reader.proofread')}</span>
        </button>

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
        onLoadedMetadata={handleTimeUpdate}
        onEnded={handleEnded}
      />

      {/* Shloka Cards List */}
      {data.shlokas.map((shlok, index) => {
        const shlokKey = shlok.id || `shlok-${index}`;
        const editKey = `${malaNum ?? data.malaNumber}:${shlokKey}`;
        const currentSanskrit = sessionEdits[editKey] ?? shlok.sanskrit;
        const isThisActive = isSameShlok(activeShlok, shlok);
        const isThisPlaying = isThisActive && isPlaying;
        const prevChapter = index > 0 ? data.shlokas[index - 1].chapter : undefined;
        const showChapterHeader = shlok.chapter && shlok.chapter !== prevChapter;

        return (
          <React.Fragment key={shlokKey}>
            {showChapterHeader && (
              <div className="pt-6 pb-2 border-b-2 border-accent/30">
                <h2 className={`${fontClass} text-xl sm:text-2xl font-bold text-accent`}>
                  {transliterate(shlok.chapter!, script)}
                </h2>
              </div>
            )}
            <article
              id={shlokKey}
              className={`p-6 sm:p-8 rounded-2xl bg-surface border transition-all duration-200 shadow-subtle ${
                isThisActive
                  ? 'border-accent ring-1 ring-accent/30 bg-surface'
                  : 'border-border-subtle hover:border-border-strong'
              }`}
            >
            {/* Header Badge & Audio Control */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-border-subtle">
              <span className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap bg-accent-soft text-accent border border-accent/20 ${fontClass}`}>
                {transliterate(shlok.badge, script)}
              </span>

              <div className="flex items-center space-x-2">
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
                  onClick={() => handleCopy(shlokKey, currentSanskrit)}
                  className="p-1.5 rounded-lg text-textMuted hover:text-accent hover:bg-subtle transition-colors"
                  title={t('reader.copyVerse')}
                >
                  {copiedId === shlokKey ? (
                    <Check className="w-4 h-4 text-status-success" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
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
                <ShlokaLineRenderer text={currentSanskrit} />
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
      })}

      {/* Floating Bottom Audio Player Bar with Safe-Area Inset Support */}
      {activeShlok && (
        <div
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
          className="fixed left-4 right-4 max-w-2xl mx-auto z-40 bg-surface/95 backdrop-blur-md border border-border-strong rounded-3xl p-3 sm:p-4 shadow-elevated animate-fadeIn"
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
