'use client';

import * as React from 'react';

import { analyzeShloka } from '@/lib/chandasDetector';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { traceSandhiWithCompetition } from '@/lib/panini/paniniRuleCore';
import {
  analyzeSanskritSentence,
  detectShabdaAlankara,
} from '@/lib/panini/paniniShabdabodhaEngine';
import {
  SUPPORTED_SCRIPTS,
  getScriptFontClass,
  transliterate,
  type Script,
} from '@/lib/transliterate';
import { useWorkbench } from '@/context/WorkbenchContext';

const DEFAULT_VERSE =
  'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥';

const grammarEngine = new ShastraGrammarEngine();

export function ReadingPadClient() {
  const { mode } = useWorkbench();
  const [text, setText] = React.useState(DEFAULT_VERSE);
  const [outScript, setOutScript] = React.useState<Script>('iast');
  const [rtW1, setRtW1] = React.useState('विद्या');
  const [rtW2, setRtW2] = React.useState('आलयः');
  const [rtInternal, setRtInternal] = React.useState(false);

  const chandas = React.useMemo(() => (text.trim() ? analyzeShloka(text) : null), [text]);
  const grammar = React.useMemo(
    () => (text.trim() ? grammarEngine.auditVerse('PAD_LIVE', text) : null),
    [text]
  );
  const shabdabodha = React.useMemo(
    () => (text.trim() ? analyzeSanskritSentence(text) : null),
    [text]
  );
  const alankaras = React.useMemo(
    () => (text.trim() ? detectShabdaAlankara(text) : []),
    [text]
  );
  const competition = React.useMemo(
    () =>
      rtW1.trim() && rtW2.trim()
        ? traceSandhiWithCompetition(rtW1, rtW2, { internalSamasa: rtInternal })
        : null,
    [rtW1, rtW2, rtInternal]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="space-y-2 border-b border-border-subtle pb-5">
        <h1 className="text-2xl sm:text-3xl font-semibold text-textPrimary">
          Fundamentals reading pad and rule teacher
        </h1>
        <p className="text-sm text-textSecondary">
          100% pure rule-based Paninian engine running directly in the browser — zero static lookup dumps, zero backend needed, zero hallucinated sutras.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-4">
          <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-3">
            <label htmlFor="pad-input" className="block text-xs font-medium text-textMuted">
              Sanskrit prose or verse input
            </label>
            <textarea
              id="pad-input"
              name="pad-input"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste Sanskrit verse or prose"
              className="w-full rounded-xl border border-border-subtle bg-canvas p-3 text-base leading-relaxed text-textPrimary font-devanagari focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-textSecondary">
                <span>Transliterate to</span>
                <select
                  id="pad-script"
                  name="pad-script"
                  value={outScript}
                  onChange={(e) => setOutScript(e.target.value as Script)}
                  aria-label="Output transliteration script"
                  className="rounded-lg border border-border-subtle bg-canvas px-2 py-1 text-xs text-textPrimary"
                >
                  {SUPPORTED_SCRIPTS.filter((s) => s.id !== 'english').map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  setText('धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥')
                }
                className="text-xs text-accent hover:underline"
              >
                Load Gita 1.1
              </button>
            </div>
            <div className={`rounded-xl bg-subtle p-3 text-sm leading-relaxed text-textPrimary whitespace-pre-wrap ${getScriptFontClass(outScript)}`}>
              {transliterate(text, outScript)}
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-textPrimary">
                Rule teacher: why this sutra fired (and which were blocked)
              </h2>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(
                  [
                    ['विद्या', 'आलयः', false],
                    ['हरे', 'अव', false],
                    ['ने', 'अनम्', true],
                    ['पौ', 'अकः', true],
                    ['सत्', 'आनन्दः', false],
                  ] as const
                ).map(([a, b, intl]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setRtW1(a);
                      setRtW2(b);
                      setRtInternal(intl);
                    }}
                    className="rounded border border-border-subtle bg-canvas px-2 py-0.5 text-textSecondary hover:border-accent hover:text-textPrimary font-devanagari"
                  >
                    {a}+{b}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="rt-w1"
                name="rt-w1"
                type="text"
                aria-label="First word for rule trace"
                value={rtW1}
                onChange={(e) => setRtW1(e.target.value)}
                className="w-28 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-sm font-devanagari text-textPrimary"
              />
              <span className="text-xs text-textMuted">+</span>
              <input
                id="rt-w2"
                name="rt-w2"
                type="text"
                aria-label="Second word for rule trace"
                value={rtW2}
                onChange={(e) => setRtW2(e.target.value)}
                className="w-28 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-sm font-devanagari text-textPrimary"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-textSecondary">
                <input
                  id="rt-internal"
                  name="rt-internal"
                  type="checkbox"
                  checked={rtInternal}
                  onChange={(e) => setRtInternal(e.target.checked)}
                />
                <span>Intra-pada</span>
              </label>
              {competition && (
                <span className="ml-auto text-base font-medium font-devanagari text-accent">
                  → {competition.outputDisplay}
                </span>
              )}
            </div>
            {competition && (
              <div className="rounded-xl bg-canvas border border-border-subtle p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-status-success">
                    FIRED: {competition.firedRule.sutraId} — {competition.firedRule.sutraDev}
                  </span>
                  <span className="rounded bg-subtle px-2 py-0.5 text-textMuted">
                    {competition.firedRule.visibilityZone}
                  </span>
                </div>
                {mode === 'researcher' && (
                  <p className="font-mono text-[11px] text-textMuted">
                    SLP1: {competition.inputSlp1} → {competition.outputSlp1} · anuvritti: [{competition.firedRule.anuvritti.join(', ')}]
                  </p>
                )}
                <p className="text-textSecondary">{competition.teachingSummaryEn}</p>
                <p className="text-textSecondary font-devanagari">{competition.teachingSummaryHi}</p>
                {competition.blockedRules.length > 0 && (
                  <div className="border-t border-border-subtle pt-2 space-y-1">
                    <p className="text-[11px] font-medium text-textMuted">Blocked competing rules</p>
                    {competition.blockedRules.map((b) => (
                      <div key={b.rule.sutraId} className="text-textSecondary">
                        <span className="font-mono text-status-danger">{b.rule.sutraId}</span> ({b.reason}) — {b.explanation}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-4">
          {chandas && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-textPrimary">Chandas meter scan</h2>
                <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                  {chandas.meterName}
                </span>
              </div>
              <p className="text-xs text-textSecondary tabular-nums">
                Syllables/pada: {chandas.syllablesPerPada.join(' / ')} · Confidence:{' '}
                {Math.round(chandas.confidence <= 1 ? chandas.confidence * 100 : chandas.confidence)}%
              </p>
              <div className="space-y-1 pt-1">
                {chandas.padas.map((p) => (
                  <div key={p.padaIndex} className="flex items-center justify-between gap-2 text-xs rounded-lg bg-canvas px-3 py-1.5">
                    <span className="tabular-nums text-textMuted">Pada {p.padaIndex + 1}</span>
                    <span className="font-mono tracking-wide text-textPrimary">{p.pattern}</span>
                    <span className="tabular-nums text-textMuted">{p.syllableCount} akṣ</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {grammar && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-textPrimary">Grammar and sandhi audit</h2>
                <span className="text-xs tabular-nums text-textMuted">
                  {grammar.errorCount} errors · {grammar.warningCount} warnings
                </span>
              </div>
              {grammar.defects.length === 0 ? (
                <p className="text-xs text-status-success">Zero defects detected by ShastraGrammarEngine.</p>
              ) : (
                <ul className="space-y-2">
                  {grammar.defects.slice(0, 6).map((d, idx) => (
                    <li key={`${d.ruleId}-${idx}`} className="rounded-lg bg-canvas p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-textPrimary">{d.ruleId}</span>
                        <span className="text-textMuted">{d.sutraRef}</span>
                      </div>
                      <p className="text-textSecondary">{d.explanationDevanagari}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {shabdabodha && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-2">
              <h2 className="text-sm font-medium text-textPrimary">Shabdabodha &amp; karaka roles</h2>
              <div className="flex flex-wrap gap-2">
                {shabdabodha.words.slice(0, 12).map((tok, i) => (
                  <div key={`${tok.surface}-${i}`} className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs">
                    <div className="font-devanagari text-textPrimary font-medium">{tok.surface}</div>
                    <div className="text-textMuted">{tok.pos} · {tok.karakaRole}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {alankaras.length > 0 && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-1">
              <h2 className="text-sm font-medium text-textPrimary">Shabda-alankara detected</h2>
              <p className="text-xs text-textSecondary">
                {alankaras.map((a) => `${a.type} (${a.english})`).join(', ')}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
