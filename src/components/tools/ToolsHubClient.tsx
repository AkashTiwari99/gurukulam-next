'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Keyboard,
  Languages,
  Scale,
  Wrench,
} from 'lucide-react';
import { VedicKeyboard } from '@/components/keyboard/VedicKeyboard';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import { UnifiedDefectPanel } from '@/components/shodhan/UnifiedDefectPanel';
import { PaniniStudioPanel } from '@/components/tools/PaniniStudioPanel';
import { copyTextToClipboard } from '@/lib/clipboard';
import { formatShlokaLines } from '@/lib/formatShloka';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';
import type { UnifiedShodhanDefect } from '@/lib/grammar/vyakaranaTypes';
import {
  SUPPORTED_SCRIPTS,
  getScriptFontClass,
  transliterate,
  type Script,
} from '@/lib/transliterate';

type ToolTabId = 'studio' | 'chandas' | 'vyakarana' | 'keyboard' | 'transliterate';
type VyakaranaDefectItem = Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>;

interface TabConfig {
  readonly id: ToolTabId;
  readonly label: string;
  readonly icon: React.ComponentType<{ readonly className?: string }>;
}

const TOOL_TABS: ReadonlyArray<TabConfig> = [
  { id: 'studio', label: 'Panini Knowledge Studio', icon: BookOpen },
  { id: 'chandas', label: 'Chandas & Prastara', icon: CheckCircle2 },
  { id: 'vyakarana', label: 'Vyakarana & Sandhi', icon: Scale },
  { id: 'keyboard', label: 'Vedic Keyboard', icon: Keyboard },
  { id: 'transliterate', label: 'Script & Workspace', icon: Languages },
];

const SHLOKA_SAMPLES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'Anushtubh (Shuddha)',
    text: 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥',
  },
  {
    label: 'Indravajra / Upajati',
    text: 'अर्थो हि कन्या परकीय एव तामद्य सम्प्रेष्य परिग्रहीतुः।\nजातो ममायं विशदः प्रकामं प्रत्यर्पितन्यास इवान्तरात्मा॥',
  },
];

const VYAKARANA_SAMPLES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'Sandhi & Karaka',
    text: 'रामः गच्छति । रामस्य सह प्रणमित्वा',
  },
  {
    label: 'Pragrhya Hiatus',
    text: 'हरी एतौ विष्णू इमौ',
  },
  {
    label: 'Anushtubh Verse',
    text: 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥',
  },
];

const TRANSLITERATE_TARGETS = SUPPORTED_SCRIPTS.filter(
  (s) => s.id !== 'devanagari' && s.id !== 'english',
);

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

function isToolTabId(val: string | null): val is ToolTabId {
  return (
    val === 'studio' ||
    val === 'chandas' ||
    val === 'vyakarana' ||
    val === 'keyboard' ||
    val === 'transliterate'
  );
}

export function ToolsHubClient() {
  const [activeTab, setActiveTab] = React.useState<ToolTabId>('studio');
  const [hydratedTab, setHydratedTab] = React.useState<boolean>(false);
  const [chandasText, setChandasText] = React.useState<string>(SHLOKA_SAMPLES[0]!.text);
  const [grammarText, setGrammarText] = React.useState<string>(VYAKARANA_SAMPLES[0]!.text);

  const [transSource, setTransSource] = React.useState<string>(
    'सत्यमेव जयते नानृतम् • धर्मो रक्षति रक्षितः',
  );
  const [targetScript, setTargetScript] = React.useState<Script>('iast');
  const [copiedTrans, setCopiedTrans] = React.useState<boolean>(false);

  const tabRefs = React.useRef<Record<ToolTabId, HTMLButtonElement | null>>({
    studio: null,
    chandas: null,
    vyakarana: null,
    keyboard: null,
    transliterate: null,
  });
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate ?tab= safely in useEffect (prevents static export hydration mismatch)
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab');
      if (urlTab === 'analyzer') {
        setActiveTab('chandas');
      } else if (isToolTabId(urlTab)) {
        setActiveTab(urlTab);
      }
      setHydratedTab(true);
    }
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!hydratedTab || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', activeTab);
    if (activeTab !== 'studio') {
      params.delete('mode');
      params.delete('q');
      params.delete('id');
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    const activeBtn = tabRefs.current[activeTab];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [hydratedTab, activeTab]);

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
    const lines = formatShlokaLines(chandasText);
    const targetLine = lines[fix.lineIndex];
    if (targetLine === undefined) return;
    lines[fix.lineIndex] =
      targetLine.slice(0, fix.charStart) + fix.replacement + targetLine.slice(fix.charEnd);
    setChandasText(lines.join('\n'));
  };

  const handleApplyGrammarSuggestion = (defect: VyakaranaDefectItem): void => {
    if (defect.suggestedText === undefined) return;
    const updated = applyDefectSuggestion(
      grammarText,
      defect.span,
      defect.matchedText,
      defect.suggestedText,
    );
    setGrammarText(updated);
  };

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
        className="flex items-center gap-1 overflow-x-auto border-b border-border-subtle"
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
              className={`relative flex-none inline-flex items-center gap-2 rounded-t-lg px-4 py-2.5 text-sm font-bold transition-colors whitespace-nowrap h-11 ${
                isSelected
                  ? 'text-textPrimary'
                  : 'text-textMuted hover:text-textPrimary'
              }`}
            >
              <Icon className="w-4 h-4 stroke-[1.5]" />
              <span>{tab.label}</span>
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Panini Knowledge Studio */}
      <section
        role="tabpanel"
        id="tools-panel-studio"
        aria-labelledby="tools-tab-studio"
        hidden={activeTab !== 'studio'}
      >
        <PaniniStudioPanel isActiveTab={activeTab === 'studio'} />
      </section>

      {/* Tab 2: Dedicated Chandas & Prastara */}
      <section
        role="tabpanel"
        id="tools-panel-chandas"
        aria-labelledby="tools-tab-chandas"
        hidden={activeTab !== 'chandas'}
        className="space-y-6"
      >
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-textPrimary">
                Chandas &amp; Prastara Diagnostics
              </h2>
              <p className="text-sm text-textSecondary">
                Scan Pingala Chandas meters, syllable counts, laghu-guru patterns, and yati boundaries.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {SHLOKA_SAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setChandasText(sample.text)}
                  className="rounded-md border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="tools-chandas-input" className="sr-only">
              Devanagari verse input for Chandas scan
            </label>
            <textarea
              id="tools-chandas-input"
              name="tools-chandas-input"
              value={chandasText}
              onChange={(e) => setChandasText(e.target.value)}
              rows={3}
              placeholder="देवनागरी श्लोकः"
              className="w-full rounded-lg border border-border-subtle bg-canvas p-4 font-adishila text-xl text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-textPrimary">
            <CheckCircle2 className="w-4 h-4 text-textMuted stroke-[1.75]" />
            <span>Chandas &amp; Prastara Scan</span>
          </div>
          <ShlokaDiagnosticCard
            text={chandasText}
            proofreadMode
            onApplyFix={handleApplyChandasFix}
          />
        </div>
      </section>

      {/* Tab 3: Dedicated Vyakarana & Sandhi Audit */}
      <section
        role="tabpanel"
        id="tools-panel-vyakarana"
        aria-labelledby="tools-tab-vyakarana"
        hidden={activeTab !== 'vyakarana'}
        className="space-y-6"
      >
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-textPrimary">
                Vyakarana &amp; Sandhi Audit
              </h2>
              <p className="text-sm text-textSecondary">
                Check Paninian Sandhi rules, 7.1.37 Ktva/Lyap, pragrhya hiatus, and 2.3.19/2.3.16 Karaka usage.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {VYAKARANA_SAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setGrammarText(sample.text)}
                  className="rounded-md border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="tools-vyakarana-input" className="sr-only">
              Devanagari sentence or verse input for grammar audit
            </label>
            <textarea
              id="tools-vyakarana-input"
              name="tools-vyakarana-input"
              value={grammarText}
              onChange={(e) => setGrammarText(e.target.value)}
              rows={3}
              placeholder="देवनागरी वाक्यम् वा श्लोकः"
              className="w-full rounded-lg border border-border-subtle bg-canvas p-4 font-adishila text-xl text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <UnifiedDefectPanel
          verseId="tools-vyakarana"
          draftText={grammarText}
          prosodyDefects={[]}
          initialGrammarDefects={[]}
          onApplySuggestion={handleApplyGrammarSuggestion}
        />
      </section>

      {/* Tab 3: Vedic Keyboard */}
      <section
        role="tabpanel"
        id="tools-panel-keyboard"
        aria-labelledby="tools-tab-keyboard"
        hidden={activeTab !== 'keyboard'}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-5 py-4">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-textPrimary">
              Vedic Devanagari Virtual Keyboard
            </h2>
            <p className="text-xs text-textSecondary">
              Vowels, matra toggle, consonants, Rigvedic svaras, Samavedic notations, and Siddhanta/Adishila fonts.
            </p>
          </div>
          <Link
            href="/keyboard"
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs font-medium text-textPrimary hover:border-border-strong transition-colors"
          >
            <span>Open standalone keyboard</span>
            <ArrowRight className="w-4 h-4 stroke-[1.5] text-textMuted" />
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
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-medium text-textPrimary">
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
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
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
            <div className="space-y-2">
              <label htmlFor="tools-trans-source" className="text-xs font-medium text-textMuted">
                Devanagari Input
              </label>
              <textarea
                id="tools-trans-source"
                name="tools-trans-source"
                value={transSource}
                onChange={(e) => setTransSource(e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-border-subtle bg-canvas p-4 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-textMuted">
                  Output ({SUPPORTED_SCRIPTS.find((s) => s.id === targetScript)?.label ?? targetScript})
                </span>
                <button
                  type="button"
                  onClick={handleCopyTrans}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-textSecondary hover:text-textPrimary transition-colors"
                >
                  {copiedTrans ? <Check className="w-4 h-4 stroke-[1.5] text-accent" /> : <Copy className="w-4 h-4 stroke-[1.5] text-textMuted" />}
                  <span>{copiedTrans ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div
                className={`min-h-28 rounded-lg border border-border-subtle bg-canvas p-4 text-base text-textPrimary whitespace-pre-wrap ${getScriptFontClass(
                  targetScript,
                )}`}
              >
                {transliteratedOutput || '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-textPrimary">
            <Wrench className="w-4 h-4 stroke-[1.5] text-textMuted" />
            <span>Gurukulam Shastra &amp; Corpus Workspaces</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {WORKSPACE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-xl border border-border-subtle bg-surface p-4 hover:border-border-strong transition-colors flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-textPrimary group-hover:text-accent transition-colors">
                    {item.title}
                  </span>
                  <ArrowRight className="w-4 h-4 stroke-[1.5] text-textMuted group-hover:text-accent transition-colors" />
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
