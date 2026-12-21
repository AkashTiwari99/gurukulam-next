'use client';

import * as React from 'react';
import { GitBranch, Hash, Sparkles, Type } from 'lucide-react';
import {
  analyzeSanskritSentence,
  numberToSanskrit,
} from '@/lib/panini/paniniShabdabodhaEngine';

interface ShabdabodhaAnalyzerPanelProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectSutra: (sutraId: string) => void;
}

const SAMPLE_SENTENCES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'रामो वनं गच्छति',
    text: 'रामो वनं गच्छति । सः एव ईश्वरः अस्ति ॥',
  },
  {
    label: 'वाग्देव्यै नमः (गीता १.१)',
    text: 'वाग्देव्यै नमः । धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः । मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥',
  },
  {
    label: 'भवति धर्मः सर्वत्र',
    text: 'भवति धर्मः सर्वत्र । विद्वान् गुरुः छात्राणां कृते पुस्तकं ददाति ॥',
  },
  {
    label: 'सङ्ख्या-परीक्षा (१०८ / २०२६)',
    text: 'अद्य २०८ श्लोकाः सन्ति । वर्षे २०२६ अयं ग्रन्थः रचितः ॥',
  },
];

type AnalyzerSubTab = 'shabdabodha' | 'akshara' | 'sankhya';

export function ShabdabodhaAnalyzerPanel({
  formatOut,
  onSelectSutra,
}: ShabdabodhaAnalyzerPanelProps): React.ReactElement {
  const [sentenceInput, setSentenceInput] = React.useState<string>(SAMPLE_SENTENCES[0]!.text);
  const [subTab, setSubTab] = React.useState<AnalyzerSubTab>('shabdabodha');
  const [sankhyaInput, setSankhyaInput] = React.useState<string>('2026');
  const [selectedRole, setSelectedRole] = React.useState<string | null>(null);

  const analysis = React.useMemo(
    () => analyzeSanskritSentence(sentenceInput),
    [sentenceInput],
  );
  const selectedWordIndices = React.useMemo<ReadonlySet<number>>(() => {
    if (!selectedRole) return new Set();
    const grp = analysis.karakaGroups.find((g) => g.role === selectedRole);
    return new Set(grp?.words.map((w) => w.index) ?? []);
  }, [analysis.karakaGroups, selectedRole]);
  const sankhyaResult = React.useMemo(
    () => numberToSanskrit(sankhyaInput),
    [sankhyaInput],
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-medium text-textPrimary flex items-center gap-2">
              <GitBranch className="w-4 h-4 stroke-[1.5] text-accent" />
              <span>Vākyānvaya, Kāraka &amp; Saṅkhyā (Syntax &amp; Numbers)</span>
            </h3>
            <p className="text-xs text-textSecondary">
              Deterministic Pāṇinian sentence parser (1.4.23–1.4.55 Kāraka), Ākāṅkṣā expectancy chain, prose Anvaya, Varṇa-Vinyāsa, Śabdālaṅkāra &amp; Saṅkhyā-Nirmāṇa.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Analyzer sub-tabs">
            {(
              [
                ['shabdabodha', 'Kāraka & Anvaya', GitBranch],
                ['akshara', 'Varṇa & Alaṅkāra', Type],
                ['sankhya', 'Saṅkhyā-Nirmāṇa (Numbers)', Hash],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={subTab === id}
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  subTab === id
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                <Icon className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {subTab !== 'sankhya' && (
          <div className="space-y-3">
            <label htmlFor="shabdabodha-sentence-input" className="block space-y-1.5 text-xs">
              <span className="font-medium text-textMuted">Sanskrit Sentence or Śloka</span>
              <textarea
                id="shabdabodha-sentence-input"
                name="shabdabodha-sentence-input"
                rows={3}
                value={sentenceInput}
                onChange={(e) => {
                  setSentenceInput(e.target.value);
                  setSelectedRole(null);
                }}
                placeholder="Type Sanskrit verse or sentence"
                className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 font-devanagari text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_SENTENCES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setSentenceInput(s.text);
                    setSelectedRole(null);
                  }}
                  className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-devanagari text-textSecondary hover:border-border-strong hover:text-textPrimary transition-colors"
                >
                  {formatOut(s.label)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {subTab === 'shabdabodha' && (
        <div className="space-y-6">
          {/* Anvaya & Root Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2">
              <div className="text-xs font-medium text-textMuted">अन्वय-वाक्यम् (Ordered Prose Syntax)</div>
              <div className="font-devanagari text-lg font-medium text-textPrimary leading-relaxed">
                {analysis.anvayaSentence ? formatOut(analysis.anvayaSentence) : '—'}
              </div>
              {analysis.rootVerb && (
                <div className="text-xs text-textSecondary pt-1">
                  Governing क्रियापदम्:{' '}
                  <span className="font-devanagari font-medium text-accent">
                    {formatOut(analysis.rootVerb.surface)}
                  </span>{' '}
                  ({formatOut(analysis.rootVerb.grammarTag)})
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2.5">
              <div className="text-xs font-medium text-textMuted">आकाङ्क्षा-क्रमः (Expectancy Chain)</div>
              <ol className="space-y-2 text-xs">
                {analysis.akankshaChain.map((step) => (
                  <li
                    key={step.stepNumber}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-canvas px-3 py-2"
                  >
                    <div className="space-y-0.5">
                      <div className="font-devanagari text-textSecondary">
                        <span className="font-mono text-textMuted mr-1.5 tabular-nums">{step.stepNumber}.</span>
                        {formatOut(step.question)}
                      </div>
                      <div className="font-devanagari font-medium text-textPrimary">
                        → {step.answerWords.map((w) => formatOut(w)).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSutra(step.sutraRef.split('/')[0]!.trim())}
                      className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-accent hover:border-accent tabular-nums"
                    >
                      {step.sutraRef}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Kāraka-Sambandha Tree */}
          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-medium text-textPrimary">
                  कारक-सम्बन्ध-वृक्षः (Kāraka Dependency Map)
                </h4>
                <p className="text-xs text-textMuted">
                  Click a Kāraka role card to highlight its constituent padas below.
                </p>
              </div>
              {selectedRole && (
                <button
                  type="button"
                  onClick={() => setSelectedRole(null)}
                  className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-accent hover:border-accent transition-colors"
                >
                  Clear focus
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {analysis.karakaGroups.map((grp) => {
                const activeRole = selectedRole === grp.role;
                const roleAccent =
                  grp.role === 'KRIYA' || grp.role === 'KARTA'
                    ? 'border-l-2 border-l-accent'
                    : 'border-l-2 border-l-border-strong';
                return (
                  <div
                    key={grp.role}
                    className={`rounded-lg border p-3.5 space-y-2 transition-colors ${roleAccent} ${
                      activeRole
                        ? 'border-accent bg-accent-soft/40'
                        : 'border-border-subtle bg-canvas hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        aria-pressed={activeRole}
                        onClick={() => setSelectedRole((prev) => (prev === grp.role ? null : grp.role))}
                        className="font-devanagari font-medium text-textPrimary text-left hover:text-accent transition-colors"
                      >
                        {formatOut(grp.sanskritLabel)}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSutra(grp.sutraRef.split('/')[0]!.trim())}
                        className="font-mono text-accent hover:underline tabular-nums flex-shrink-0"
                      >
                        {grp.sutraRef}
                      </button>
                    </div>
                    <div className="text-xs text-textMuted">{grp.englishLabel}</div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {grp.words.map((w) => (
                        <button
                          key={`${grp.role}-${w.index}`}
                          type="button"
                          onClick={() => setSelectedRole((prev) => (prev === grp.role ? null : grp.role))}
                          className={`rounded-md border px-2 py-1 font-devanagari text-sm transition-colors ${
                            activeRole
                              ? 'border-accent bg-surface text-accent font-medium'
                              : 'border-border-subtle bg-surface text-textPrimary hover:border-border-strong'
                          }`}
                        >
                          {formatOut(w.surface)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Padaccheda Word-by-Word Tagging */}
          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-medium text-textPrimary">
                पदच्छेदः · Morphological Tagging
              </h4>
              <span className="text-xs text-textMuted tabular-nums">{analysis.words.length} padas</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.words.map((w) => {
                const isHighlighted = selectedWordIndices.has(w.index);
                const isDimmed = selectedRole !== null && !isHighlighted;
                return (
                  <div
                    key={`${w.index}-${w.surface}`}
                    className={`rounded-lg border p-3.5 space-y-1.5 text-xs transition-all ${
                      isHighlighted
                        ? 'border-accent bg-surface ring-1 ring-accent/25'
                        : isDimmed
                          ? 'border-border-subtle bg-canvas opacity-60'
                          : 'border-border-subtle bg-canvas'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-devanagari text-base font-medium text-textPrimary">
                        {formatOut(w.surface)}
                      </span>
                      <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-textSecondary">
                        {w.pos}
                      </span>
                    </div>
                    <div className="font-devanagari text-textSecondary">{formatOut(w.grammarTag)}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-devanagari text-textMuted">{formatOut(w.karakaLabel)}</span>
                      <div className="flex flex-wrap gap-1">
                        {w.sutraRefs.map((sid) => (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => onSelectSutra(sid)}
                            className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-accent hover:border-accent tabular-nums"
                          >
                            {sid}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'akshara' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['अक्षराणि (Syllables)', analysis.aksharaSummary.totalAksharas],
              ['स्वराः (Vowels)', analysis.aksharaSummary.totalSvaras],
              ['व्यञ्जनानि (Consonants)', analysis.aksharaSummary.totalVyanjanas],
              ['वर्ण-सङ्ख्या (Phonemes)', analysis.aksharaSummary.totalVarnas],
              ['लघु-गुरु (L/G)', analysis.aksharaSummary.laghuGuruPattern || '—'],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-border-subtle bg-surface p-4 space-y-1">
                <div className="text-xs text-textMuted">{label}</div>
                <div className="text-lg font-medium text-textPrimary tabular-nums font-mono">{val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
            <h4 className="text-sm font-medium text-textPrimary flex items-center gap-2">
              <Sparkles className="w-4 h-4 stroke-[1.5] text-accent" />
              <span>शब्दालङ्कारः (Alliteration &amp; Rhyme Analysis)</span>
            </h4>
            {analysis.alankaras.length === 0 ? (
              <p className="text-xs text-textMuted">No prominent Anuprāsa or Yamaka repetition detected in this input.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysis.alankaras.map((al, i) => (
                  <div key={`${al.type}-${i}`} className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-devanagari text-sm font-medium text-accent">{formatOut(al.type)}</span>
                      <span className="text-textMuted">{al.english}</span>
                    </div>
                    <div className="font-devanagari font-medium text-textPrimary">{formatOut(al.evidence)}</div>
                    <div className="font-devanagari text-textSecondary">{formatOut(al.explanation)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
            <h4 className="text-sm font-medium text-textPrimary">वर्ण-विन्यासः (Per-Word Phoneme Split)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {analysis.words.map((w) => (
                <div key={`${w.index}-${w.surface}`} className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-devanagari text-sm font-medium text-textPrimary">{formatOut(w.surface)}</span>
                    <span className="font-mono text-textMuted tabular-nums">{w.akshara.laghuGuru} · {w.akshara.aksharaCount} syl</span>
                  </div>
                  <div className="font-devanagari text-textSecondary">
                    {w.akshara.phonemes.map((p) => formatOut(p)).join(' + ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'sankhya' && (
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <label htmlFor="sankhyakara-input" className="block space-y-1.5 text-xs">
              <span className="font-medium text-textMuted">Enter Integer (Devanagari or ASCII)</span>
              <input
                id="sankhyakara-input"
                name="sankhyakara-input"
                type="text"
                value={sankhyaInput}
                onChange={(e) => setSankhyaInput(e.target.value)}
                placeholder="e.g. 108 or 2026"
                className="h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-mono text-sm text-textPrimary focus:border-accent focus:outline-none tabular-nums"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['108', '1008', '2026', '5432', '100000', '10000000'].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSankhyaInput(num)}
                  className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1.5 font-mono text-xs text-textSecondary hover:border-border-strong hover:text-textPrimary tabular-nums"
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-border-subtle bg-canvas p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
              <span>Devanagari: {sankhyaResult.devanagariDigits}</span>
              <span>ASCII: {sankhyaResult.inputDigits}</span>
            </div>
            <div className="font-devanagari text-2xl font-semibold text-textPrimary">
              {formatOut(sankhyaResult.sanskritWord)}
            </div>
            <ul className="space-y-1 pt-2 text-xs font-devanagari text-textSecondary">
              {sankhyaResult.breakdownSteps.map((st, idx) => (
                <li key={idx}>• {formatOut(st)}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
