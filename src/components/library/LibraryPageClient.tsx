'use client';

import * as React from 'react';
import { Sparkles } from 'lucide-react';
import { LibraryHub } from '@/components/library/LibraryHub';
import { useTranslation } from '@/context/ScriptContext';
import { getScriptFontClass } from '@/lib/transliterate';

export function LibraryPageClient() {
  const { script, t } = useTranslation();
  const fontClass = getScriptFontClass(script);

  return (
    <div className="min-h-screen bg-canvas py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-accent-soft text-accent text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span className={fontClass}>{t('library.badge')}</span>
          </div>
          <h1 className={`${fontClass} text-3xl sm:text-4xl md:text-5xl font-bold text-textPrimary tracking-tight`}>
            {t('library.title')}
          </h1>
          <p className={`${fontClass} text-sm sm:text-base text-textSecondary max-w-2xl mx-auto leading-relaxed`}>
            {t('library.desc')}
          </p>
        </div>

        {/* Unified Interactive Library Hub */}
        <LibraryHub />
      </div>
    </div>
  );
}
