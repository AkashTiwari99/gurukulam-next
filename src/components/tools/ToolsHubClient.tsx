'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Keyboard,
  Languages,
  SearchCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { VedicKeyboard } from '@/components/keyboard/VedicKeyboard';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import { UnifiedDefectPanel } from '@/components/shodhan/UnifiedDefectPanel';
import { copyTextToClipboard } from '@/lib/clipboard';
import { formatShlokaLines } from '@/lib/formatShloka';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';
import type { UnifiedShodhanDefect } from '@/lib/grammar/vyakaranaTypes';
import {
  analyzeKtvaLyapCandidate,
  getSutraKnowledge,
  getVibhaktiSupport,
  isExtendedPaniniKnowledgeLoaded,
  isKnownPadantaOrStem,
  isKnownSubantaStem,
  isVerifiedLyapForm,
  loadExtendedPaniniKnowledge,
  lookupPragrhyaStatus,
  normalizeSutraKey,
  type EnrichedSutraKnowledge,
  type KtvaLyapResult,
  type PragrhyaStatus,
  type VibhaktiSupport,
} from '@/lib/panini/paniniKnowledgeLink';
import {
  SUPPORTED_SCRIPTS,
  getScriptFontClass,
  transliterate,
  type Script,
} from '@/lib/transliterate';

type ToolTabId = 'analyzer' | 'panini' | 'keyboard' | 'transliterate';
type VyakaranaDefectItem = Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>;

interface TabConfig {
  readonly id: ToolTabId;
  readonly label: string;
  readonly icon: React.ComponentType<{ readonly className?: string }>;
}

const TOOL_TABS: ReadonlyArray<TabConfig> = [
  { id: 'analyzer', label: 'Chandas & Vyakarana', icon: SearchCheck },
  { id: 'panini', label: 'Panini Knowledge Link', icon: BookOpen },
  { id: 'keyboard', label: 'Vedic Keyboard', icon: Keyboard },
  { id: 'transliterate', label: 'Script & Workspace', icon: Languages },
];

const SHLOKA_SAMPLES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'Anushtubh (Shuddha)',
    text: 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥',
  },
  {
    label: 'Sandhi & Karaka',
    text: 'रामः गच्छति । रामस्य सह प्रणमित्वा',
  },
  {
    label: 'Pragrhya Hiatus',
    text: 'हरी एतौ विष्णू इमौ',
  },
];

const SUTRA_SAMPLES: ReadonlyArray<string> = ['6.1.101', '7.1.37', '2.3.19', '11001', 'PANINI_1_1_1'];
const WORD_SAMPLES: ReadonlyArray<string> = ['हरी', 'प्रणमित्वा', 'प्रणम्य', 'रामाभ्याम्', 'रामायण'];

const TRANSLITERATE_TARGETS = SUPPORTED_SCRIPTS.filter(
  (s) => s.id !== 'devanagari' && s.id !== 'english',
);

const PRAGRHYA_LABELS: Readonly<Record<PragrhyaStatus, string>> = {
  DUAL_PRAGRHYA: 'Dual Pragrhya (1.1.11)',
  SINGULAR_IU_NON_PRAGRHYA: 'Singular I/U (Non-Pragrhya)',
  UNKNOWN: 'Not in Core Pragrhya Table',
};

const KTVA_LABELS: Readonly<Record<KtvaLyapResult, string>> = {
  VALID_UNPREFIXED_KTVA: 'Valid Unprefixed Ktva',
  VALID_NAN_KTVA: 'Valid Nan-Prefixed Ktva (7.1.37)',
  PREFIXED_KTVA_DEFECT: 'Prefixed Ktva — Lyap Expected (7.1.37)',
  NOMINAL_OR_UNKNOWN: 'Nominal or Non-Ktva Token',
};

const WORKSPACE_LINKS: ReadonlyArray<{
  readonly href: string;
  readonly title: string;
  readonly description: string;
}> = [
  {
    href: '/shodhan/',
    title: 'Patha-Shodhan Board',
    description: 'Audit flagged Ramayana verses with P1–P4 priority triage and submit GitHub corrections.',
  },
  {
    href: '/keyboard',
    title: 'Standalone Vedic Keyboard',
    description: 'Full-screen Devanagari, Rigvedic, and Samavedic svara typing canvas.',
  },
  {
    href: '/library',
    title: 'Digital Library & Search',
    description: 'Search 8-shard Ramayana & Shlok Mala indices or download reference PDFs.',
  },
  {
    href: '/books/ramayana',
    title: 'Valmiki Ramayana Reader',
    description: 'Read all 7 Kandas and 645 Sargas with script switching and proofread diagnostics.',
  },
];

export function ToolsHubClient() {
  const [activeTab, setActiveTab] = React.useState<ToolTabId>('analyzer');
  const [draftText, setDraftText] = React.useState<string>(SHLOKA_SAMPLES[0].text);

  const [extendedReady, setExtendedReady] = React.useState<boolean>(() =>
    isExtendedPaniniKnowledgeLoaded(),
  );
  const [sutraQuery, setSutraQuery] = React.useState<string>('6.1.101');
  const [wordQuery, setWordQuery] = React.useState<string>('प्रणमित्वा');

  const [transSource, setTransSource] = React.useState<string>(
    'सत्यमेव जयते नानृतम् • धर्मो रक्षति रक्षितः',
  );
  const [targetScript, setTargetScript] = React.useState<Script>('iast');
  const [copiedTrans, setCopiedTrans] = React.useState<boolean>(false);

  const tabRefs = React.useRef<Record<ToolTabId, HTMLButtonElement | null>>({
    analyzer: null,
    panini: null,
    keyboard: null,
    transliterate: null,
  });
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    let active = true;
    void loadExtendedPaniniKnowledge().then((loaded) => {
      if (active && loaded !== null) {
        setExtendedReady(true);
      }
    });
    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const idx = TOOL_TABS.findIndex((t) => t.id === activeTab);
    if (idx < 0) return;

    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TOOL_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TOOL_TABS.length) % TOOL_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TOOL_TABS.length - 1;

    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = TOOL_TABS[nextIdx];
    if (!nextTab) return;
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const handleApplyChandasFix = (fix: {
    lineIndex: number;
    charStart: number;
    charEnd: number;
    replacement: string;
  }): void => {
    const lines = formatShlokaLines(draftText);
    const targetLine = lines[fix.lineIndex];
    if (targetLine === undefined) return;
    lines[fix.lineIndex] =
      targetLine.slice(0, fix.charStart) + fix.replacement + targetLine.slice(fix.charEnd);
    setDraftText(lines.join('\n'));
  };

  const handleApplyGrammarSuggestion = (defect: VyakaranaDefectItem): void => {
    if (defect.suggestedText === undefined) return;
    const updated = applyDefectSuggestion(
      draftText,
      defect.span,
      defect.matchedText,
      defect.suggestedText,
    );
    setDraftText(updated);
  };

  const normalizedKey = React.useMemo(() => normalizeSutraKey(sutraQuery), [sutraQuery]);
  const sutraKnowledge = React.useMemo<EnrichedSutraKnowledge | null>(
    () => getSutraKnowledge(sutraQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sutraQuery, extendedReady],
  );

  const wordInspection = React.useMemo<{
    readonly clean: string;
    readonly pragrhya: PragrhyaStatus;
    readonly ktva: KtvaLyapResult;
    readonly lyapVerified: boolean;
    readonly subantaStem: boolean;
    readonly padantaOrStem: boolean;
    readonly vibhakti: VibhaktiSupport | null;
  }>(() => {
    const clean = wordQuery.trim();
    return {
      clean,
      pragrhya: lookupPragrhyaStatus(clean),
      ktva: analyzeKtvaLyapCandidate(clean),
      lyapVerified: isVerifiedLyapForm(clean),
      subantaStem: isKnownSubantaStem(clean),
      padantaOrStem: isKnownPadantaOrStem(clean),
      vibhakti: getVibhaktiSupport(clean),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordQuery, extendedReady]);

  const transliteratedOutput = React.useMemo(
    () => transliterate(transSource, targetScript),
    [transSource, targetScript],
  );

  const handleCopyTrans = (): void => {
    void copyTextToClipboard(transliteratedOutput).then((ok) => {
      if (!ok) return;
      setCopiedTrans(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedTrans(false), 1800);
    });
  };

  return (
    <div className="space-y-6">
      {/* Single-row accessible tablist */}
      <div
        role="tablist"
        aria-label="Gurukulam Tools"
        onKeyDown={handleTabKeyDown}
        className="flex items-center gap-2 overflow-x-auto border-b border-border-subtle pb-2"
      >
        {TOOL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`tools-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex-none inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                isSelected
                  ? 'bg-surface text-accent border border-border-strong'
                  : 'text-textSecondary hover:text-textPrimary hover:bg-subtle border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Chandas & Vyakarana Analyzer */}
      <section
        role="tabpanel"
        id="tools-panel-analyzer"
        aria-labelledby="tools-tab-analyzer"
        hidden={activeTab !== 'analyzer'}
        className="space-y-6"
      >
        <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-textPrimary">
                Sanskrit Shloka & Sandhi Analyzer
              </h2>
              <p className="text-xs text-textSecondary">
                Test Pingala Chandas prosody, Paninian Sandhi rules, 7.1.37 Ktva/Lyap, and 2.3.19/2.3.16 Karaka checks live.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {SHLOKA_SAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setDraftText(sample.text)}
                  className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="tools-shloka-input" className="sr-only">
              Devanagari shloka or verse input
            </label>
            <textarea
              id="tools-shloka-input"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              rows={3}
              placeholder="देवनागरी श्लोकः वा वाक्यं लिखन्तु..."
              className="w-full rounded-xl border border-border-subtle bg-canvas p-4 font-devanagari text-lg text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-textPrimary">
              <Sparkles className="w-4 h-4 text-accent" />
              <span>Chandas & Prastara Diagnostics</span>
            </div>
            <ShlokaDiagnosticCard
              text={draftText}
              proofreadMode
              onApplyFix={handleApplyChandasFix}
            />
          </div>

          <div className="space-y-3">
            <UnifiedDefectPanel
              verseId="tools-analyzer"
              draftText={draftText}
              prosodyDefects={[]}
              initialGrammarDefects={[]}
              onApplySuggestion={handleApplyGrammarSuggestion}
            />
          </div>
        </div>
      </section>

      {/* Tab 2: Panini Knowledge Link Inspector */}
      <section
        role="tabpanel"
        id="tools-panel-panini"
        aria-labelledby="tools-tab-panini"
        hidden={activeTab !== 'panini'}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-xs">
          <span className="font-medium text-textPrimary">
            Panini Knowledge Link Status
          </span>
          <span className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-textSecondary">
            {extendedReady
              ? 'Core + Extended Knowledge Loaded (Kashika & Vibhakti)'
              : 'Core Synchronous Artifact Active (Loading Extended...)'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Ashtadhyayi Sutra Lookup */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-textPrimary">
                Ashtadhyayi Sutra Lookup
              </h2>
              <p className="text-xs text-textSecondary">
                Accepts dotted IDs (6.1.101), composite IDs (11001), or rule keys (PANINI_1_1_1).
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="tools-sutra-input" className="sr-only">
                Sutra identifier
              </label>
              <input
                id="tools-sutra-input"
                type="text"
                value={sutraQuery}
                onChange={(e) => setSutraQuery(e.target.value)}
                placeholder="6.1.101 or 11001 or PANINI_1_1_1"
                className="w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-sm text-textPrimary focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {SUTRA_SAMPLES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setSutraQuery(sample)}
                    className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textSecondary hover:text-textPrimary"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {sutraKnowledge === null ? (
              <p className="rounded-xl border border-border-subtle bg-canvas p-4 text-xs text-textMuted">
                No indexed sutra entry found for normalized key &ldquo;{normalizedKey}&rdquo;.
              </p>
            ) : (
              <div className="rounded-xl border border-border-subtle bg-canvas p-4 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2">
                  <span className="font-semibold text-accent">
                    Sutra {sutraKnowledge.sutra_id}
                  </span>
                  <span className="font-mono text-xs text-textMuted">
                    {sutraKnowledge.rule_key} • #{sutraKnowledge.composite_id}
                  </span>
                </div>

                {sutraKnowledge.kaumudi_nfc && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-textMuted">Siddhanta Kaumudi</div>
                    <p className="font-devanagari text-sm text-textPrimary leading-relaxed">
                      {sutraKnowledge.kaumudi_nfc}
                    </p>
                  </div>
                )}

                {sutraKnowledge.kashika_nfc && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-textMuted">Kashika Vritti</div>
                    <p className="font-devanagari text-xs text-textSecondary leading-relaxed">
                      {sutraKnowledge.kashika_nfc}
                    </p>
                  </div>
                )}

                {sutraKnowledge.english_arth && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-textMuted">English Gloss</div>
                    <p className="text-xs text-textSecondary leading-relaxed">
                      {sutraKnowledge.english_arth}
                    </p>
                  </div>
                )}

                {sutraKnowledge.prayogas.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-border-subtle">
                    <div className="text-xs font-medium text-textMuted">Classical Prayogas</div>
                    <ul className="space-y-1 text-xs text-textSecondary">
                      {sutraKnowledge.prayogas.map((p, idx) => (
                        <li key={`${p.word}-${idx}`} className="font-devanagari">
                          <span className="font-semibold text-textPrimary">{p.word}</span>
                          {p.text ? ` — ${p.text}` : ''}
                          {p.loc ? ` (${p.loc})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Word & Padanta Inspector */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-textPrimary">
                Word & Padanta Inspector
              </h2>
              <p className="text-xs text-textSecondary">
                Check Pragrhya dual status, 7.1.37 Ktva/Lyap classification, Subanta stems, Samasa boundaries, and Vibhakti support.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="tools-word-input" className="sr-only">
                Devanagari word or stem
              </label>
              <input
                id="tools-word-input"
                type="text"
                value={wordQuery}
                onChange={(e) => setWordQuery(e.target.value)}
                placeholder="Enter Devanagari word (e.g. हरी, प्रणमित्वा, रामाभ्याम्)"
                className="w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {WORD_SAMPLES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setWordQuery(sample)}
                    className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            <dl className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-canvas text-xs">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Pragrhya Status (1.1.11–1.1.15)</dt>
                <dd className="font-medium text-textPrimary text-right">
                  {PRAGRHYA_LABELS[wordInspection.pragrhya]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Ktva / Lyap Analysis (7.1.37)</dt>
                <dd className="font-medium text-textPrimary text-right">
                  {KTVA_LABELS[wordInspection.ktva]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Verified Lyap Form</dt>
                <dd className="font-mono text-textPrimary">
                  {wordInspection.lyapVerified ? 'true' : 'false'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Known Subanta Stem</dt>
                <dd className="font-mono text-textPrimary">
                  {wordInspection.subantaStem ? 'true' : 'false'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Known Padanta / Samasa Split</dt>
                <dd className="font-mono text-textPrimary">
                  {wordInspection.padantaOrStem ? 'true' : 'false'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-textSecondary">Vibhakti Support (2.3.19 / 2.3.16)</dt>
                <dd className="font-medium text-textPrimary text-right">
                  {wordInspection.vibhakti === null
                    ? extendedReady
                      ? 'Not in Padanta Index'
                      : 'Extended index loading'
                    : `Tritiya: ${wordInspection.vibhakti.isTritiya ? 'Yes' : 'No'} • Chaturthi: ${wordInspection.vibhakti.isChaturthi ? 'Yes' : 'No'}`}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Tab 3: Vedic Keyboard */}
      <section
        role="tabpanel"
        id="tools-panel-keyboard"
        aria-labelledby="tools-tab-keyboard"
        hidden={activeTab !== 'keyboard'}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-textPrimary">
              Vedic Devanagari Virtual Keyboard
            </h2>
            <p className="text-xs text-textSecondary">
              Includes vowels, matra toggle, consonants, Rigvedic svaras, Samavedic notations, and Siddhanta/Adishila fonts.
            </p>
          </div>
          <Link
            href="/keyboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-xs font-medium text-textPrimary hover:border-accent hover:text-accent transition-colors"
          >
            <span>Open standalone keyboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <VedicKeyboard />
      </section>

      {/* Tab 4: Script Transliterator & Workspace Links */}
      <section
        role="tabpanel"
        id="tools-panel-transliterate"
        aria-labelledby="tools-tab-transliterate"
        hidden={activeTab !== 'transliterate'}
        className="space-y-6"
      >
        <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-textPrimary">
                Multi-Script Transliterator
              </h2>
              <p className="text-xs text-textSecondary">
                Convert Devanagari text instantaneously to IAST, Telugu, Kannada, Gujarati, Bengali, or Malayalam.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {TRANSLITERATE_TARGETS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetScript(opt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    targetScript === opt.id
                      ? 'bg-accent text-on-accent'
                      : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="tools-trans-source" className="text-xs font-medium text-textMuted">
                Devanagari Input
              </label>
              <textarea
                id="tools-trans-source"
                value={transSource}
                onChange={(e) => setTransSource(e.target.value)}
                rows={4}
                className="w-full rounded-xl border border-border-subtle bg-canvas p-3.5 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-textMuted">
                  Output ({SUPPORTED_SCRIPTS.find((s) => s.id === targetScript)?.label ?? targetScript})
                </span>
                <button
                  type="button"
                  onClick={handleCopyTrans}
                  className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-textSecondary hover:text-textPrimary"
                >
                  {copiedTrans ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTrans ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div
                className={`min-h-[112px] rounded-xl border border-border-subtle bg-canvas p-3.5 text-base text-textPrimary whitespace-pre-wrap ${getScriptFontClass(
                  targetScript,
                )}`}
              >
                {transliteratedOutput || '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-textPrimary">
            <Wrench className="w-4 h-4 text-accent" />
            <span>Gurukulam Shastra & Corpus Workspaces</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {WORKSPACE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-border-subtle bg-surface p-4 hover:border-accent transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-textPrimary group-hover:text-accent transition-colors">
                    {item.title}
                  </span>
                  <ArrowRight className="w-4 h-4 text-textMuted group-hover:text-accent transition-colors" />
                </div>
                <p className="text-xs text-textSecondary leading-relaxed">{item.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
