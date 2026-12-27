'use client';

import * as React from 'react';
import Link from 'next/link';
import { Copy, Check, ChevronDown, ChevronUp, BookOpen, Bookmark, Share2, PenLine } from 'lucide-react';
import { ShlokaLineRenderer } from './ShlokaLineRenderer';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText, normalizeShloka } from '@/lib/formatShloka';
import { copyTextToClipboard } from '@/lib/clipboard';
import { useTranslation } from '@/context/ScriptContext';
import { transliterate, getScriptFontClass } from '@/lib/transliterate';

export interface Verse {
  id: string;
  type?: string;
  number?: string;
  uvacha?: string;
  text: string;
  vyakhya?: {
    id?: string;
    text: string;
  } | null;
}

interface ShlokaCardProps {
  verse: Verse;
  index: number;
  idPrefix?: string;
  fontSizeClass?: string;
  forceExpandVyakhya?: boolean;
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  proofreadMode?: boolean;
  onApplyFix?: (fix: AutoFixPayload) => void;
}

export function ShlokaCard({
  verse,
  index,
  idPrefix = 'page',
  fontSizeClass = 'text-lg sm:text-xl md:text-2xl leading-loose',
  forceExpandVyakhya = false,
  isBookmarked = false,
  onToggleBookmark,
  proofreadMode = false,
  onApplyFix,
}: ShlokaCardProps) {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);

  const [showVyakhya, setShowVyakhya] = React.useState(forceExpandVyakhya);
  const [copied, setCopied] = React.useState(false);
  const [sessionText, setSessionText] = React.useState<string>(verse.text);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Sync sessionText when parent verse.text changes (no localStorage persistence)
  React.useEffect(() => {
    setSessionText(verse.text);
  }, [verse.text]);

  // Sync when parent changes forceExpandVyakhya
  React.useEffect(() => {
    setShowVyakhya(forceExpandVyakhya);
  }, [forceExpandVyakhya]);

  const handleApplyFix = (fix: AutoFixPayload) => {
    if (onApplyFix) {
      onApplyFix(fix);
      return;
    }
    setSessionText((prev) => applyAutoFixToShlokaText(prev, fix));
  };

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleCopy = () => {
    void copyTextToClipboard(normalizeShloka(sessionText)).then((ok) => {
      if (ok) markCopied();
    });
  };

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}#${verse.id}` : '';
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `वाल्मीकि रामायण श्लोक ${verse.number || index + 1}`,
          text: sessionText,
          url,
        });
        return;
      } catch (_) {}
    }
    // Fallback: Copy URL with hash
    const ok = await copyTextToClipboard(url || sessionText);
    if (ok) markCopied();
  };

  const getUvachaDisplay = (uvacha?: string) => {
    if (!uvacha) return null;
    const map: Record<string, string> = {
      valmiki: 'वाल्मीकिरुवाच',
      narada: 'नारद उवाच',
      rama: 'श्रीराम उवाच',
      sita: 'सीतोवाच',
      lakshmana: 'लक्ष्मण उवाच',
      dasharatha: 'दशरथ उवाच',
      brahma: 'ब्रह्मोवाच',
    };
    return map[uvacha.toLowerCase()] || `${uvacha} उवाच`;
  };

  const anchorNum = verse.number
    ? verse.number.includes('.')
      ? (verse.number.split('.').pop() ?? String(index + 1))
      : verse.number
    : String(index + 1);
  const shlokaAnchorId = `shloka-${anchorNum}`;

  const isPrimaryRender = idPrefix !== 'focus';

  return (
    <article
      id={isPrimaryRender ? verse.id : undefined}
      className={`p-6 sm:p-8 rounded-3xl bg-surface border shadow-subtle transition-all duration-200 scroll-mt-24 ${
        isBookmarked ? 'border-accent bg-accent-soft/20' : 'border-border-subtle hover:border-border-strong'
      }`}
    >
      {isPrimaryRender && shlokaAnchorId !== verse.id && (
        <span
          id={shlokaAnchorId}
          className="block h-0 overflow-hidden scroll-mt-24"
          aria-hidden="true"
        />
      )}
      {/* Header with Badges & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-border-subtle">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {verse.number ? (
            <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-accent-soft text-accent border border-accent/20 ${fontClass}`}>
              {t('reader.shloka')} {verse.number}
            </span>
          ) : (
            <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-subtle text-textSecondary ${fontClass}`}>
              {t('reader.shloka')} {index + 1}
            </span>
          )}

          {verse.uvacha && (
            <span className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap bg-subtle text-textSecondary ${fontClass}`}>
              {transliterate(getUvachaDisplay(verse.uvacha) || '', script)}
            </span>
          )}
        </div>

        <div className="flex items-center space-x-1">
          {/* Bookmark Button */}
          {onToggleBookmark && (
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-pressed={isBookmarked}
              className={`p-2 rounded-xl transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                isBookmarked
                  ? 'text-accent bg-accent-soft'
                  : 'text-textMuted hover:text-accent hover:bg-subtle'
              }`}
              title={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
              aria-label={isBookmarked ? t('reader.bookmarked') : t('reader.bookmark')}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          )}

          {/* Share Button */}
          <button
            type="button"
            onClick={handleShare}
            className="p-2 rounded-xl text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            title={t('reader.share')}
            aria-label={t('reader.share')}
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Copy Verse Button */}
          <button
            type="button"
            onClick={handleCopy}
            className="p-2 rounded-xl text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            title={t('reader.copyVerse')}
            aria-label={t('reader.copyVerse')}
          >
            {copied ? (
              <Check className="w-4 h-4 text-status-success" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>

          {/* Suggest Correction Link */}
          <Link
            href={`/shodhan/?verseId=${encodeURIComponent(verse.id)}`}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-medium text-textMuted hover:text-accent hover:bg-subtle transition-colors min-h-[36px]"
            title={t('reader.suggestCorrection')}
            aria-label={t('reader.suggestCorrection')}
          >
            <PenLine className="w-3.5 h-3.5 shrink-0" />
            <span className={`hidden sm:inline ${fontClass}`}>{t('reader.suggestCorrection')}</span>
          </Link>
        </div>
      </div>

      {/* Sanskrit Verse Text — diagnostic card in proofread mode */}
      <div className="py-2 transition-all">
        {proofreadMode ? (
          <ShlokaDiagnosticCard
            text={sessionText}
            proofreadMode={true}
            onApplyFix={handleApplyFix}
          />
        ) : (
          <ShlokaLineRenderer
            text={sessionText}
            overrideMeterClass={
              fontSizeClass && fontSizeClass !== 'text-lg sm:text-xl md:text-2xl leading-loose'
                ? fontSizeClass
                : undefined
            }
          />
        )}
      </div>

      {/* Commentary (व्याख्या) Section */}
      {verse.vyakhya && verse.vyakhya.text && (
        <div className="mt-6 pt-4 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => setShowVyakhya(!showVyakhya)}
            className="flex items-center justify-between w-full text-left py-2 text-sm sm:text-base font-semibold text-inkTika hover:text-accent transition-colors min-h-[44px]"
          >
            <span className="flex items-center space-x-2">
              <BookOpen className="w-4 h-4 flex-shrink-0" />
              <span className={fontClass}>{t('reader.commentary')}</span>
            </span>
            {showVyakhya ? (
              <ChevronUp className="w-4 h-4 flex-shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 flex-shrink-0" />
            )}
          </button>

          {showVyakhya && (
            <div className={`mt-3 p-4 sm:p-5 rounded-xl bg-subtle/50 border border-border-subtle border-l-[3px] border-l-inkTika ${fontClass} text-base sm:text-[17px] leading-[2] text-textPrimary animate-fadeIn`}>
              <p className="whitespace-pre-line">{transliterate(verse.vyakhya.text, script)}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
