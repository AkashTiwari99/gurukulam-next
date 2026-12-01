'use client';

import * as React from 'react';
import Link from 'next/link';
import { Sparkles, ChevronRight, SpellCheck } from 'lucide-react';
import { ShlokaLineRenderer } from '@/components/reader/ShlokaLineRenderer';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import type { AutoFixPayload } from '@/lib/chandasDetector';
import { applyAutoFixToShlokaText } from '@/lib/formatShloka';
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

  const [proofreadMode, setProofreadMode] = React.useState(false);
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

          <div className="space-y-4">
            {mangala.verses.map((v) => {
              const verseText = sessionEdits[v.id] ?? v.text;
              return (
                <div
                  key={v.id}
                  id={v.id}
                  className="p-6 sm:p-8 rounded-3xl bg-surface border border-border-subtle hover:border-accent/40 shadow-subtle transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent ${fontClass}`}>
                      {script === 'english' ? `Verse #${v.number}` : transliterate(`मङ्गल #${v.number}`, script)}
                    </span>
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
            })}
          </div>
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
    </div>
  );
}
