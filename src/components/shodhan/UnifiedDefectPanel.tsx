'use client';

import { useEffect, useMemo, useState } from 'react';
import { LiveSutraInspector } from '@/components/tools/LiveSutraInspector';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import type { UnifiedShodhanDefect } from '@/lib/grammar/vyakaranaTypes';

type DomainFilter = 'ALL' | 'CHANDAS' | 'VYAKARANA' | 'ARSHA';

type VyakaranaDefectItem = Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>;

interface UnifiedDefectListProps {
  readonly verseId: string;
  readonly draftText: string;
  readonly prosodyDefects: readonly Extract<UnifiedShodhanDefect, { domain: 'CHANDAS' }>[];
  readonly initialGrammarDefects: readonly VyakaranaDefectItem[];
  readonly onRescanAll?: () => void;
  readonly onApplySuggestion?: (defect: VyakaranaDefectItem) => void;
  readonly onSelectSutra?: (sutraId: string) => void;
}

const grammarEngine = new ShastraGrammarEngine();

export function UnifiedDefectPanel({
  verseId,
  draftText,
  prosodyDefects,
  initialGrammarDefects,
  onRescanAll,
  onApplySuggestion,
  onSelectSutra,
}: UnifiedDefectListProps) {
  const [filter, setFilter] = useState<DomainFilter>('ALL');
  const [liveGrammarDefects, setLiveGrammarDefects] = useState(initialGrammarDefects);
  const [inspectedSutraId, setInspectedSutraId] = useState<string | null>(null);

  const handleSutraClick = (sutraId: string): void => {
    setInspectedSutraId(sutraId);
    onSelectSutra?.(sutraId);
  };

  // ड्राफ्ट या श्लोक बदलने पर दोनों इंजन (छन्द + व्याकरण) एक साथ सिंक रहें
  useEffect(() => {
    const audit = grammarEngine.auditVerse(verseId, draftText);
    setLiveGrammarDefects(audit.defects);
  }, [verseId, draftText]);

  // री-स्कैन पर दोनों इंजन (छन्द + व्याकरण) एक साथ अपडेट होते हैं — O(n)
  const handleGrammarRescan = (): void => {
    const audit = grammarEngine.auditVerse(verseId, draftText);
    setLiveGrammarDefects(audit.defects);
    onRescanAll?.();
  };

  const mergedDefects = useMemo<readonly UnifiedShodhanDefect[]>(() => {
    const all: UnifiedShodhanDefect[] = [...prosodyDefects, ...liveGrammarDefects];
    if (filter === 'ALL') return all;
    if (filter === 'ARSHA') return all.filter((d) => d.severity === 'ARSHA_NOTE');
    return all.filter((d) => d.domain === filter);
  }, [prosodyDefects, liveGrammarDefects, filter]);

  return (
    <section aria-label="छन्द एवं व्याकरण दोष सूची" className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="दोष फ़िल्टर" className="flex flex-wrap gap-1.5">
          {(
            [
              ['ALL', 'सभी'],
              ['CHANDAS', 'छन्द'],
              ['VYAKARANA', 'व्याकरण'],
              ['ARSHA', 'आर्ष'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                filter === key
                  ? 'bg-accent text-on-accent'
                  : 'bg-subtle text-textSecondary hover:text-textPrimary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleGrammarRescan}
          className="rounded-lg border border-border-strong bg-canvas px-3 py-1 text-xs font-medium text-accent hover:bg-accent-soft transition-colors"
        >
          व्याकरण पुनः जाँचें
        </button>
      </div>

      {mergedDefects.length === 0 ? (
        <p className="rounded-lg border border-status-success/30 bg-status-success/5 p-3 text-xs text-status-success">
          इस फ़िल्टर के अंतर्गत कोई दोष शेष नहीं है।
        </p>
      ) : (
        <ul className="space-y-2">
          {mergedDefects.map((defect, idx) => (
            <li
              key={`${defect.domain}-${defect.ruleId}-${idx}`}
              className="rounded-lg border border-border-subtle bg-canvas p-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                <span
                  className={
                    defect.domain === 'CHANDAS'
                      ? 'rounded border border-status-info/30 bg-status-info/10 px-2 py-0.5 text-status-info'
                      : defect.severity === 'ARSHA_NOTE'
                        ? 'rounded border border-border-strong bg-subtle px-2 py-0.5 text-textSecondary'
                        : 'rounded border border-status-warning/30 bg-status-warning/10 px-2 py-0.5 text-status-warning'
                  }
                >
                  {defect.domain === 'CHANDAS' ? 'छन्द' : 'व्याकरण'}
                </span>
                <span className="text-textSecondary">
                  {defect.domain === 'VYAKARANA' ? (() => {
                    const matchedId = defect.sutraRef.match(/[1-8]\.[1-4]\.[1-9][0-9]{0,2}/)?.[0];
                    if (matchedId) {
                      return (
                        <button
                          type="button"
                          onClick={() => handleSutraClick(matchedId)}
                          className="text-left text-accent hover:underline transition-colors"
                          title={`Inspect Aṣṭādhyāyī ${matchedId}`}
                        >
                          {defect.sutraRef} — {defect.sutraText}
                        </button>
                      );
                    }
                    return `${defect.sutraRef} — ${defect.sutraText}`;
                  })() : `${defect.meterExpected} (${defect.meterDetected})`}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-textPrimary">{defect.explanationDevanagari}</p>
              {defect.domain === 'VYAKARANA' && defect.suggestedText !== undefined && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-status-success">
                    सुझाव: <code className="font-mono">{defect.matchedText}</code> →{' '}
                    <code className="font-mono font-semibold">{defect.suggestedText}</code>
                  </p>
                  {onApplySuggestion && (
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(defect)}
                      aria-label={`सुझाव लागू करें: ${defect.matchedText} के स्थान पर ${defect.suggestedText}`}
                      className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-1 text-xs font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors"
                    >
                      लागू करें
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {inspectedSutraId && (
        <div className="pt-2">
          <LiveSutraInspector
            sutraId={inspectedSutraId}
            formatOut={(v) => v}
            onSelectSutra={(sid) => setInspectedSutraId(sid)}
            onClose={() => setInspectedSutraId(null)}
          />
        </div>
      )}
    </section>
  );
}
