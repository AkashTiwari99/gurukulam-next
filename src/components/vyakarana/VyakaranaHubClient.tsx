'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GraduationCap,
  Keyboard,
  Languages,
  Layers,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { VedicKeyboard } from '@/components/keyboard/VedicKeyboard';
import { ShlokaDiagnosticCard } from '@/components/ShlokaDiagnosticCard';
import { UnifiedDefectPanel } from '@/components/shodhan/UnifiedDefectPanel';
import { LiveSutraInspector } from '@/components/tools/LiveSutraInspector';
import { PaniniStudioPanel } from '@/components/tools/PaniniStudioPanel';
import { ShastraDarshanaTab } from '@/components/tools/ShastraDarshanaTab';
import { SkCourseTab } from '@/components/tools/SkCourseTab';
import { useTranslation } from '@/context/ScriptContext';
import { useWorkbench } from '@/context/WorkbenchContext';
import { detectChandas } from '@/lib/chandasDetector';
import {
  getJatiLabel,
  identifyPatternName,
  normalizeChandasInput,
  pingalaMeruRow,
  pingalaNashta,
  pingalaPrastara,
  pingalaSankhya,
  pingalaUddishta,
  type ChandasInputScheme,
} from '@/lib/prosody/chandasTools';
import {
  loadExtendedChandasCatalog,
  type ExtendedChandasCatalog,
} from '@/lib/prosody/extendedChandasCatalog';
import { copyTextToClipboard } from '@/lib/clipboard';
import { formatShlokaLines } from '@/lib/formatShloka';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';
import type { UnifiedShodhanDefect } from '@/lib/grammar/vyakaranaTypes';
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
import {
  exportAsMarkdown,
  importWorkspaceJson,
  loadWorkspace,
  reviewSrsCard,
  saveSrsCard,
  triggerFileDownload,
  type SrsCard,
  type WorkspaceSnapshot,
} from '@/lib/userStore/localWorkspace';

type VyakaranaTabId = 'studio' | 'granthas' | 'audit' | 'chandas' | 'srs' | 'keyboard' | 'script';
type GranthaView = 'shastra' | 'course';
type VyakaranaDefectItem = Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>;

interface TabItem {
  readonly id: VyakaranaTabId;
  readonly label: string;
  readonly devLabel: string;
  readonly icon: React.ComponentType<{ readonly className?: string }>;
}

const HUB_TABS: ReadonlyArray<TabItem> = [
  { id: 'studio', label: 'Pāṇini Studio', devLabel: 'पाणिनि स्टूडियो', icon: BookOpen },
  { id: 'granthas', label: 'Śāstra & Kaumudī', devLabel: 'शास्त्र-ग्रन्थागार', icon: BookMarked },
  { id: 'audit', label: 'Rule Teacher & Grammar', devLabel: 'नियम-शिक्षक व व्याकरण', icon: CheckCircle2 },
  { id: 'chandas', label: 'Chandas (Verse Only)', devLabel: 'छन्द (पद्यमात्रम्)', icon: GraduationCap },
  { id: 'srs', label: 'SM-2 Flashcards', devLabel: 'स्मृति-अभ्यास', icon: Layers },
  { id: 'keyboard', label: 'Vedic Keyboard', devLabel: 'वैदिक कीबोर्ड', icon: Keyboard },
  { id: 'script', label: 'Script Converter', devLabel: 'लिपि परिवर्तन', icon: Languages },
];

const AUDIT_SAMPLES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'Sandhi & Kāraka',
    text: 'रामः गच्छति । रामस्य सह प्रणमित्वा',
  },
  {
    label: 'Pragṛhya Hiatus',
    text: 'हरी एतौ विष्णू इमौ',
  },
  {
    label: 'Prose Sentence',
    text: 'रामः वनं गच्छति । सीता लक्ष्मणश्च अनुगच्छतः ।',
  },
];

const CHANDAS_VERSE_SAMPLES: ReadonlyArray<{ readonly label: string; readonly text: string }> = [
  {
    label: 'Anuṣṭubh (Śuddha)',
    text: 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्॥',
  },
  {
    label: 'Gītā 1.1',
    text: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥',
  },
  {
    label: 'Indravajrā / Upajāti',
    text: 'अर्थो हि कन्या परकीय एव तामद्य सम्प्रेष्य परिग्रहीतुः।\nजातो ममायं विशदः प्रकामं प्रत्यर्पितन्यास इवान्तरात्मा॥',
  },
];

const RULE_TEACHER_PRESETS: ReadonlyArray<readonly [string, string, boolean]> = [
  ['विद्या', 'आलयः', false],
  ['हरे', 'अव', false],
  ['ने', 'अनम्', true],
  ['पौ', 'अकः', true],
  ['सत्', 'आनन्दः', false],
];

const TRANSLITERATE_TARGETS = SUPPORTED_SCRIPTS.filter(
  (s) => s.id !== 'devanagari' && s.id !== 'english',
);

function isVyakaranaTabId(val: string | null): val is VyakaranaTabId {
  return (
    val === 'studio' ||
    val === 'granthas' ||
    val === 'audit' ||
    val === 'chandas' ||
    val === 'srs' ||
    val === 'keyboard' ||
    val === 'script'
  );
}

export function VyakaranaHubClient(): React.ReactElement {
  const { script } = useTranslation();
  const { mode } = useWorkbench();

  const [activeTab, setActiveTab] = React.useState<VyakaranaTabId>('studio');
  const [hydrated, setHydrated] = React.useState<boolean>(false);

  // Granthas state (Mahābhāṣya / Vākyapadīyam / SK Course)
  const [granthaView, setGranthaView] = React.useState<GranthaView>('shastra');
  const [inspectedSutraId, setInspectedSutraId] = React.useState<string | null>(null);
  const [readerScript, setReaderScript] = React.useState<Script>(() =>
    script && script !== 'english' ? script : 'devanagari',
  );

  // Rule Teacher + Grammar Audit state (prose & sentence grammar — NO Chandas)
  const [auditText, setAuditText] = React.useState<string>(AUDIT_SAMPLES[0]!.text);
  const [rtW1, setRtW1] = React.useState<string>('विद्या');
  const [rtW2, setRtW2] = React.useState<string>('आलयः');
  const [rtInternal, setRtInternal] = React.useState<boolean>(false);

  // Separate Verse-only (पद्यमात्रम्) Chandas & Prastāra state
  const [chandasText, setChandasText] = React.useState<string>(CHANDAS_VERSE_SAMPLES[0]!.text);
  const [chandasInputScheme, setChandasInputScheme] =
    React.useState<ChandasInputScheme>('auto');
  const [pingalaLabOpen, setPingalaLabOpen] = React.useState(false);
  const [pingalaN, setPingalaN] = React.useState(4);
  const [pingalaNashtaIdx, setPingalaNashtaIdx] = React.useState(5);
  const [pingalaUddishtaPat, setPingalaUddishtaPat] = React.useState('GLLG');
  const [extendedChandasCatalog, setExtendedChandasCatalog] =
    React.useState<ExtendedChandasCatalog | null>(null);

  // Lazy-load the extended Chandas JSON shard only when the Chandas tab is active.
  React.useEffect(() => {
    if (activeTab !== 'chandas' || extendedChandasCatalog) return;
    let active = true;
    void loadExtendedChandasCatalog().then((catalog) => {
      if (active && catalog) {
        setExtendedChandasCatalog(catalog);
      }
    });
    return () => {
      active = false;
    };
  }, [activeTab, extendedChandasCatalog]);

  // SM-2 SRS Flashcards state
  const [workspace, setWorkspace] = React.useState<WorkspaceSnapshot | null>(null);
  const [cardIdx, setCardIdx] = React.useState<number>(0);
  const [flipped, setFlipped] = React.useState<boolean>(false);
  const [importError, setImportError] = React.useState<string | null>(null);

  // Transliterator state
  const [transSource, setTransSource] = React.useState<string>(
    'सत्यमेव जयते नानृतम् • धर्मो रक्षति रक्षितः',
  );
  const [targetScript, setTargetScript] = React.useState<Script>('iast');
  const [copiedTrans, setCopiedTrans] = React.useState<boolean>(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const tabRefs = React.useRef<Record<VyakaranaTabId, HTMLButtonElement | null>>({
    studio: null,
    granthas: null,
    audit: null,
    chandas: null,
    srs: null,
    keyboard: null,
    script: null,
  });

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab');
      if (isVyakaranaTabId(urlTab)) {
        setActiveTab(urlTab);
      }
      setHydrated(true);
    }
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', activeTab);
    if (activeTab !== 'studio') {
      params.delete('mode');
      params.delete('q');
      params.delete('id');
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [hydrated, activeTab]);

  React.useEffect(() => {
    if (activeTab === 'srs' && !workspace) {
      void loadWorkspace().then(setWorkspace);
    }
  }, [activeTab, workspace]);

  React.useEffect(() => {
    if (script && script !== 'english') {
      setReaderScript(script);
    }
  }, [script]);

  const formatOut = React.useCallback(
    (value: string): string =>
      readerScript === 'devanagari' || readerScript === 'english'
        ? value
        : transliterate(value, readerScript),
    [readerScript],
  );

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const idx = HUB_TABS.findIndex((t) => t.id === activeTab);
    if (idx < 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % HUB_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + HUB_TABS.length) % HUB_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = HUB_TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const next = HUB_TABS[nextIdx];
    if (!next) return;
    setActiveTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  // Unified Rule Teacher + Shabdabodha calculations (only computed on active audit tab)
  const competition = React.useMemo(
    () =>
      activeTab === 'audit' && rtW1.trim() && rtW2.trim()
        ? traceSandhiWithCompetition(rtW1, rtW2, { internalSamasa: rtInternal })
        : null,
    [activeTab, rtW1, rtW2, rtInternal],
  );
  const shabdabodha = React.useMemo(
    () => (activeTab === 'audit' && auditText.trim() ? analyzeSanskritSentence(auditText) : null),
    [activeTab, auditText],
  );
  const alankaras = React.useMemo(
    () => (activeTab === 'audit' && auditText.trim() ? detectShabdaAlankara(auditText) : []),
    [activeTab, auditText],
  );

  const normalizedChandas = React.useMemo(
    () => normalizeChandasInput(chandasText, chandasInputScheme),
    [chandasText, chandasInputScheme],
  );

  const handleApplyChandasFix = (fix: {
    lineIndex: number;
    charStart: number;
    charEnd: number;
    replacement: string;
  }): void => {
    const lines = formatShlokaLines(normalizedChandas.devanagari);
    const targetLine = lines[fix.lineIndex];
    if (targetLine === undefined) return;
    lines[fix.lineIndex] =
      targetLine.slice(0, fix.charStart) + fix.replacement + targetLine.slice(fix.charEnd);
    setChandasText(lines.join('\n'));
    setChandasInputScheme('devanagari');
  };

  // Chandas applies strictly to verse (पद्य / श्लोक), never to prose (गद्य).
  const chandasEvaluation = React.useMemo(() => {
    if (activeTab !== 'chandas') return null;
    const trimmed = normalizedChandas.devanagari.trim();
    if (!trimmed) return { kind: 'empty' as const };
    const lines = formatShlokaLines(trimmed);
    const detected = detectChandas(lines.join('\n'));
    const totalSyllables = detected.syllablesPerPada.reduce((sum, n) => sum + n, 0);
    const looksLikeProse =
      detected.meterType === 'prose' ||
      (detected.meterType === 'unknown' &&
        !trimmed.includes('॥') &&
        lines.length <= 1 &&
        totalSyllables < 20);
    return looksLikeProse
      ? { kind: 'prose' as const }
      : { kind: 'verse' as const };
  }, [activeTab, normalizedChandas.devanagari]);

  const handleApplyGrammarSuggestion = (defect: VyakaranaDefectItem): void => {
    if (defect.suggestedText === undefined) return;
    setAuditText(
      applyDefectSuggestion(auditText, defect.span, defect.matchedText, defect.suggestedText),
    );
  };

  // SRS handlers
  const cards = workspace?.srsCards ?? [];
  const activeCard: SrsCard | undefined = cards[cardIdx];

  const handleGrade = async (quality: 0 | 3 | 4 | 5): Promise<void> => {
    if (!activeCard || !workspace) return;
    const updated = reviewSrsCard(activeCard, quality);
    await saveSrsCard(updated);
    const nextCards = workspace.srsCards.map((c) => (c.id === updated.id ? updated : c));
    setWorkspace({ ...workspace, srsCards: nextCards });
    setFlipped(false);
    setCardIdx((i) => (i + 1) % nextCards.length);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    void file
      .text()
      .then((raw) => importWorkspaceJson(raw))
      .then((snap) => {
        setWorkspace(snap);
        setCardIdx(0);
        setFlipped(false);
      })
      .catch((err: unknown) => {
        setImportError(err instanceof Error ? err.message : 'Invalid workspace JSON file.');
      });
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
    <main className="min-h-screen bg-canvas py-6 sm:py-8 px-4 sm:px-6 lg:px-8 text-[15px] sm:text-base">
      <div className="max-w-[1440px] mx-auto space-y-6">
        {/* Header with exclusive Library back-link */}
        <header className="space-y-4 border-b border-border-subtle pb-5">
          <Link
            href="/library"
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-sm font-semibold text-textSecondary hover:text-accent hover:border-accent transition-colors min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
            <span>Back to Library (ग्रन्थालय)</span>
          </Link>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-4xl font-extrabold text-textPrimary tracking-tight leading-tight">
                पाणिनीय व्याकरणम् एवं शास्त्र केन्द्र
              </h1>
              <p className="text-sm sm:text-base text-textSecondary max-w-3xl leading-relaxed">
                Every Sanskrit &amp; Pāṇinian engine in one unified workspace: Aṣṭādhyāyī, 10-Gaṇa Dhātupāṭha, Subanta, Sandhi, Mahābhāṣya, Siddhānta Kaumudī, Rule Teacher, Chandas, SM-2 Flashcards, Vedic Keyboard, and Script Converter.
              </p>
            </div>
          </div>
        </header>

        {/* Single-row unified tablist */}
        <div
          role="tablist"
          aria-label="Vyākaraṇa Workspace"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-1.5 overflow-x-auto border-b border-border-subtle pb-px"
        >
          {HUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`vyakarana-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex-none inline-flex items-center gap-2 rounded-t-xl px-4 py-3 text-sm sm:text-[15px] font-bold transition-colors whitespace-nowrap min-h-[48px] ${
                  isSelected
                    ? 'text-accent bg-surface border border-b-0 border-border-subtle'
                    : 'text-textMuted hover:text-textPrimary'
                }`}
              >
                <Icon className="w-[18px] h-[18px] stroke-[1.75]" aria-hidden="true" />
                <span>{script === 'english' ? tab.label : tab.devLabel}</span>
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] bg-accent"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Unified Pāṇini Knowledge Studio (includes Aṣṭādhyāyī Tree, Pratyāhāra, Subanta, Dhātu, Sandhi, Drills) */}
        <section
          role="tabpanel"
          id="vyakarana-panel-studio"
          aria-labelledby="vyakarana-tab-studio"
          hidden={activeTab !== 'studio'}
        >
          <PaniniStudioPanel
            isActiveTab={activeTab === 'studio'}
            onOpenGranthas={() => setActiveTab('granthas')}
          />
        </section>

        {/* Tab 2: Classical Śāstras & Siddhānta Kaumudī Course */}
        <section
          role="tabpanel"
          id="vyakarana-panel-granthas"
          aria-labelledby="vyakarana-tab-granthas"
          hidden={activeTab !== 'granthas'}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGranthaView('shastra')}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors min-h-[44px] ${
                  granthaView === 'shastra'
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                <BookMarked className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
                <span>Mahābhāṣya, Vākyapadīyam &amp; Śāstras</span>
              </button>
              <button
                type="button"
                onClick={() => setGranthaView('course')}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors min-h-[44px] ${
                  granthaView === 'course'
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                <GraduationCap className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
                <span>Siddhānta Kaumudī (91 Prakaraṇas)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="vyakarana-reader-script" className="text-sm font-medium text-textMuted">
                Script
              </label>
              <select
                id="vyakarana-reader-script"
                name="vyakarana-reader-script"
                value={readerScript}
                onChange={(e) => setReaderScript(e.target.value as Script)}
                className="h-10 rounded-xl border border-border-subtle bg-canvas px-3 text-sm text-textPrimary focus:border-accent focus:outline-none"
              >
                {SUPPORTED_SCRIPTS.filter((s) => s.id !== 'english').map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nativeLabel && !s.label.toLowerCase().includes(s.nativeLabel.toLowerCase())
                      ? `${s.label} (${s.nativeLabel})`
                      : s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setInspectedSutraId((prev) => (prev ? null : '1.1.1'))}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                  inspectedSutraId
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                <BookOpen className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
                <span>{inspectedSutraId ? `Hide Dock (${inspectedSutraId})` : 'Inspect Sūtra'}</span>
              </button>
            </div>
          </div>

          <div
            className={
              inspectedSutraId
                ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start'
                : ''
            }
          >
            <div className="min-w-0">
              {granthaView === 'shastra' ? (
                <ShastraDarshanaTab
                  formatOut={formatOut}
                  onSelectSutra={(sid) => setInspectedSutraId(sid)}
                />
              ) : (
                <SkCourseTab
                  formatOut={formatOut}
                  onOpenSutra={(sid) => setInspectedSutraId(sid)}
                />
              )}
            </div>
            {inspectedSutraId && (
              <div className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto min-w-0">
                <LiveSutraInspector
                  sutraId={inspectedSutraId}
                  formatOut={formatOut}
                  onSelectSutra={(sid) => setInspectedSutraId(sid)}
                  onClose={() => setInspectedSutraId(null)}
                />
              </div>
            )}
          </div>
        </section>

        {/* Tab 3: Merged Canonical Rule Teacher, Chandas & Grammar Audit */}
        <section
          role="tabpanel"
          id="vyakarana-panel-audit"
          aria-labelledby="vyakarana-tab-audit"
          hidden={activeTab !== 'audit'}
          className="space-y-6"
        >
          {/* Rule Teacher: Why this sutra fired vs blocked */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-textPrimary">
                  Rule Teacher: Why This Sūtra Fired (and Which Were Blocked)
                </h2>
                <p className="text-sm text-textSecondary">
                  Deterministic competition trace showing apavāda / utsarga priority and visibility zones.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {RULE_TEACHER_PRESETS.map(([a, b, intl]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setRtW1(a);
                      setRtW2(b);
                      setRtInternal(intl);
                    }}
                    className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-sm font-semibold font-adishila text-textSecondary hover:border-accent hover:text-textPrimary"
                  >
                    {a} + {b}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                id="vyakarana-rt-w1"
                type="text"
                aria-label="First word for rule trace"
                value={rtW1}
                onChange={(e) => setRtW1(e.target.value)}
                className="h-11 w-36 rounded-xl border border-border-subtle bg-canvas px-3.5 text-lg font-adishila text-textPrimary focus:border-accent focus:outline-none"
              />
              <span className="text-base font-bold text-textMuted">+</span>
              <input
                id="vyakarana-rt-w2"
                type="text"
                aria-label="Second word for rule trace"
                value={rtW2}
                onChange={(e) => setRtW2(e.target.value)}
                className="h-11 w-36 rounded-xl border border-border-subtle bg-canvas px-3.5 text-lg font-adishila text-textPrimary focus:border-accent focus:outline-none"
              />
              <label className="inline-flex items-center gap-2 text-sm font-medium text-textSecondary">
                <input
                  type="checkbox"
                  checked={rtInternal}
                  onChange={(e) => setRtInternal(e.target.checked)}
                />
                <span>Intra-pada</span>
              </label>
              {competition && (
                <span className="ml-auto text-2xl font-bold font-adishila text-accent">
                  → {competition.outputDisplay}
                </span>
              )}
            </div>

            {competition && (
              <div className="rounded-xl border border-border-subtle bg-canvas p-4 space-y-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-status-success">
                    FIRED: {competition.firedRule.sutraId} — {competition.firedRule.sutraDev}
                  </span>
                  <span className="rounded-md bg-subtle px-2.5 py-1 text-xs font-semibold text-textMuted">
                    {competition.firedRule.visibilityZone}
                  </span>
                </div>
                {mode === 'researcher' && (
                  <p className="font-mono text-xs text-textMuted">
                    SLP1: {competition.inputSlp1} → {competition.outputSlp1} · anuvṛtti: [{competition.firedRule.anuvritti.join(', ')}]
                  </p>
                )}
                <p className="text-textSecondary">{competition.teachingSummaryEn}</p>
                <p className="text-textPrimary font-adishila text-base">{competition.teachingSummaryHi}</p>
                {competition.blockedRules.length > 0 && (
                  <div className="border-t border-border-subtle pt-3 space-y-1.5">
                    <p className="text-xs font-bold text-textMuted">Blocked competing rules</p>
                    {competition.blockedRules.map((b) => (
                      <div key={b.rule.sutraId} className="text-sm text-textSecondary">
                        <span className="font-mono font-bold text-status-danger">{b.rule.sutraId}</span>{' '}
                        ({b.reason}) — {b.explanation}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sentence / Prose Input for Grammar Audit + Shabdabodha (NO Chandas) */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-textPrimary">
                  Sandhi, Kāraka &amp; Śābdabodha Audit (गद्य एवं वाक्य परीक्षा)
                </h2>
                <p className="text-sm text-textSecondary">
                  Checks Paninian Sandhi, Kāraka, and word-role breakdown only. For verse meter (पद्य छन्द), use the dedicated Chandas tab.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {AUDIT_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setAuditText(sample.text)}
                    className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs sm:text-sm font-semibold text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="vyakarana-audit-input"
              rows={3}
              aria-label="Sanskrit sentence input for grammar audit"
              value={auditText}
              onChange={(e) => setAuditText(e.target.value)}
              placeholder="देवनागरी वाक्यम् (गद्य)"
              className="w-full rounded-xl border border-border-subtle bg-canvas p-4 font-adishila text-xl leading-relaxed text-textPrimary focus:border-accent focus:outline-none"
            />
          </div>

          <UnifiedDefectPanel
            verseId="vyakarana-audit"
            draftText={auditText}
            prosodyDefects={[]}
            initialGrammarDefects={[]}
            onApplySuggestion={handleApplyGrammarSuggestion}
          />

          {shabdabodha && (
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-textPrimary">Śābdabodha &amp; Kāraka Roles</h3>
                {alankaras.length > 0 && (
                  <span className="rounded-lg bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
                    Alaṅkāra: {alankaras.map((a) => `${a.type} (${a.english})`).join(', ')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {shabdabodha.words.slice(0, 16).map((tok, i) => (
                  <div
                    key={`${tok.surface}-${i}`}
                    className="rounded-xl border border-border-subtle bg-canvas px-3.5 py-2"
                  >
                    <div className="font-adishila text-lg font-bold text-textPrimary">{tok.surface}</div>
                    <div className="text-xs text-textMuted">{tok.pos} · {tok.karakaRole}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Tab 4: Strictly Verse-Only (पद्यमात्रम्) Chandas & Prastāra Scan */}
        <section
          role="tabpanel"
          id="vyakarana-panel-chandas"
          aria-labelledby="vyakarana-tab-chandas"
          hidden={activeTab !== 'chandas'}
          className="space-y-6"
        >
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-textPrimary">
                  Chandas &amp; Prastāra Scan (केवल पद्य / श्लोक)
                </h2>
                <p className="text-sm text-textSecondary">
                  छन्द केवल पद्य (श्लोक) पर लागू होता है — गद्य पर नहीं। Paste a Sanskrit śloka (verse) to check Pingala meter, laghu-guru pattern, and yati.
                </p>
                {extendedChandasCatalog && (
                  <p className="text-xs text-textMuted tabular-nums">
                    विस्तृत छन्द-कोश सक्रिय: {extendedChandasCatalog.counts.samavritta} समवृत्त • {extendedChandasCatalog.counts.ardhasamavritta} अर्धसमवृत्त • {extendedChandasCatalog.counts.vishamavritta} विषमवृत्त • {extendedChandasCatalog.counts.matravritta} मात्रावृत्त • {extendedChandasCatalog.counts.vedic ?? 0} वैदिक • {(extendedChandasCatalog.counts.bhashaMatra ?? 0) + (extendedChandasCatalog.counts.savaiya ?? 0) + (extendedChandasCatalog.counts.aksharaBridges ?? 0)} भाषा-सेतु • {extendedChandasCatalog.counts.jatis} जाति
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {CHANDAS_VERSE_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setChandasText(sample.text);
                      setChandasInputScheme('devanagari');
                    }}
                    className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs sm:text-sm font-semibold text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                  >
                    {sample.label}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-xs text-textSecondary">
                  <span>लिपि:</span>
                  <select
                    aria-label="Chandas input script"
                    value={chandasInputScheme}
                    onChange={(e) => setChandasInputScheme(e.target.value as ChandasInputScheme)}
                    className="rounded-lg border border-border-subtle bg-canvas px-2 py-1.5 text-xs font-medium text-textPrimary focus:border-accent focus:outline-none"
                  >
                    <option value="auto">Auto</option>
                    <option value="devanagari">देवनागरी</option>
                    <option value="iast">IAST</option>
                    <option value="hk">HK</option>
                    <option value="slp1">SLP1</option>
                    <option value="itrans">ITRANS</option>
                  </select>
                </label>
              </div>
            </div>

            <textarea
              id="vyakarana-chandas-input"
              rows={4}
              aria-label="Sanskrit verse (shloka) input for Chandas scan"
              value={chandasText}
              onChange={(e) => setChandasText(e.target.value)}
              placeholder="देवनागरी / IAST / HK / SLP1 / ITRANS श्लोकः (पद्यमात्रम्)"
              className="w-full rounded-xl border border-border-subtle bg-canvas p-4 font-adishila text-xl leading-relaxed text-textPrimary focus:border-accent focus:outline-none"
            />
            {normalizedChandas.wasConverted && (
              <p className="text-xs text-textSecondary">
                रूपांतरित देवनागरी ({normalizedChandas.detectedScheme.toUpperCase()}):{' '}
                <span className="font-adishila text-sm text-textPrimary">
                  {normalizedChandas.devanagari.replace(/\n/g, ' / ')}
                </span>
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-3">
            {chandasEvaluation?.kind === 'prose' ? (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-canvas p-5">
                <p className="text-base font-bold text-textPrimary">
                  गद्यम् — छन्द प्रवर्तित नहीं
                </p>
                <p className="text-sm text-textSecondary leading-relaxed">
                  छन्द केवल पद्य (श्लोक) पर लागू होता है — गद्य पर नहीं। यह पाठ गद्य (साधारण वाक्य) प्रतीत होता है। सन्धि व कारक जाँच के लिए{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('audit')}
                    className="font-bold text-accent hover:underline"
                  >
                    नियम-शिक्षक व व्याकरण
                  </button>{' '}
                  टैब खोलें।
                </p>
              </div>
            ) : chandasEvaluation?.kind === 'empty' ? (
              <p className="text-sm text-textMuted">
                छन्द जाँचने के लिए कोई संस्कृत श्लोक (पद्य) लिखें या ऊपर से उदाहरण चुनें।
              </p>
            ) : (
              <ShlokaDiagnosticCard
                text={normalizedChandas.devanagari}
                proofreadMode
                extendedCatalog={extendedChandasCatalog}
                onApplyFix={handleApplyChandasFix}
              />
            )}
          </div>

          {/* Collapsible Pingala Combinatorics Lab (प्रस्तार / नष्ट / उद्दिष्ट / मेरु) */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
            <button
              type="button"
              aria-expanded={pingalaLabOpen}
              onClick={() => setPingalaLabOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  पिङ्गल प्रस्तार • नष्ट • उद्दिष्ट • मेरुप्रस्तार
                </h3>
                <p className="text-xs text-textMuted">
                  Chandaḥsūtra Ch. 8 binary combinatorics: Saṅkhyā (2ⁿ), Naṣṭa, Uddiṣṭa, and Meru row.
                </p>
              </div>
              <span className="text-sm font-medium text-textSecondary" aria-hidden="true">
                {pingalaLabOpen ? '−' : '+'}
              </span>
            </button>

            {pingalaLabOpen && (() => {
              const safeN = Math.max(1, Math.min(12, pingalaN));
              const total = pingalaSankhya(safeN);
              const safeIdx = Math.max(1, Math.min(total, pingalaNashtaIdx));
              const nashtaPattern = pingalaNashta(safeN, safeIdx);
              const cleanPat = pingalaUddishtaPat.toUpperCase().replace(/[^LG]/g, '');
              const uddishtaIdx =
                cleanPat.length >= 1 && cleanPat.length <= 26 ? pingalaUddishta(cleanPat) : null;
              const meru = pingalaMeruRow(safeN);
              const prastaraRows = safeN <= 6 ? pingalaPrastara(safeN) : [];
              const nashtaIdentity = identifyPatternName(nashtaPattern, extendedChandasCatalog);
              const nashtaJati = getJatiLabel(safeN, extendedChandasCatalog);
              const uddishtaIdentity =
                cleanPat.length >= 1 && cleanPat.length <= 26
                  ? identifyPatternName(cleanPat, extendedChandasCatalog)
                  : null;
              const uddishtaJati =
                cleanPat.length >= 1 && cleanPat.length <= 26
                  ? getJatiLabel(cleanPat.length, extendedChandasCatalog)
                  : null;

              return (
                <div className="space-y-4 border-t border-border-subtle pt-4 text-sm">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <label className="space-y-1">
                      <span className="block text-xs text-textSecondary">
                        अक्षर संख्या (n = 1..12)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={safeN}
                        onChange={(e) => {
                          const next = Math.max(1, Math.min(12, Number(e.target.value) || 1));
                          setPingalaN(next);
                          setPingalaNashtaIdx((idx) => Math.max(1, Math.min(pingalaSankhya(next), idx)));
                        }}
                        className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm tabular-nums text-textPrimary"
                      />
                      <span className="block text-xs text-textMuted tabular-nums">
                        सङ्ख्या (कुल भेद): {total}
                      </span>
                    </label>

                    <label className="space-y-1">
                      <span className="block text-xs text-textSecondary">
                        नष्ट (सूचकाङ्क 1..{total})
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={total}
                        value={safeIdx}
                        onChange={(e) =>
                          setPingalaNashtaIdx(
                            Math.max(1, Math.min(total, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm tabular-nums text-textPrimary"
                      />
                      <span className="block text-xs font-medium text-textPrimary tracking-wider">
                        पैटर्न: {nashtaPattern}
                      </span>
                      <span className="block text-xs text-textSecondary">
                        {nashtaIdentity
                          ? `छन्दः: ${nashtaIdentity.sanskrit} (${nashtaIdentity.primaryName})`
                          : nashtaJati
                            ? `जातिः: ${nashtaJati}`
                            : ''}
                      </span>
                    </label>

                    <label className="space-y-1">
                      <span className="block text-xs text-textSecondary">
                        उद्दिष्ट (L / G पैटर्न)
                      </span>
                      <input
                        type="text"
                        value={pingalaUddishtaPat}
                        onChange={(e) => setPingalaUddishtaPat(e.target.value.toUpperCase())}
                        placeholder="GLLG"
                        className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm tracking-wider text-textPrimary"
                      />
                      <span className="block text-xs text-textMuted tabular-nums">
                        {uddishtaIdx ? `सूचकाङ्क: ${uddishtaIdx}` : 'केवल L और G लिखें'}
                      </span>
                      {uddishtaIdx !== null && (
                        <span className="block text-xs text-textSecondary">
                          {uddishtaIdentity
                            ? `छन्दः: ${uddishtaIdentity.sanskrit} (${uddishtaIdentity.primaryName})`
                            : uddishtaJati
                              ? `जातिः: ${uddishtaJati}`
                              : ''}
                        </span>
                      )}
                    </label>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-textSecondary">
                      मेरुप्रस्तार / लगक्रिया पंक्ति (k लघु भेद, k = 0..{safeN}):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {meru.map((count, k) => (
                        <span
                          key={`meru-${k}`}
                          className="rounded border border-border-subtle bg-canvas px-2 py-1 text-xs tabular-nums text-textPrimary"
                        >
                          {k}ल: {count}
                        </span>
                      ))}
                    </div>
                  </div>

                  {prastaraRows.length > 0 && (
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-border-subtle bg-canvas p-3">
                      <div className="grid grid-cols-2 gap-1.5 text-xs tabular-nums sm:grid-cols-4">
                        {prastaraRows.map((row) => {
                          const rowIdentity = identifyPatternName(
                            row.pattern,
                            extendedChandasCatalog,
                          );
                          return (
                            <div
                              key={row.index}
                              className={`rounded border px-2 py-1 ${
                                row.index === safeIdx
                                  ? 'border-accent text-accent font-medium'
                                  : 'border-border-subtle text-textSecondary'
                              }`}
                            >
                              <span>
                                {row.index}. {row.pattern}
                              </span>
                              {rowIdentity && (
                                <span className="block font-adishila text-[11px] font-normal text-textMuted">
                                  {rowIdentity.sanskrit}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </section>

        {/* Tab 5: SM-2 Spaced Repetition Flashcards (Pratyāhāra lives canonically in Pāṇini Studio) */}
        <section
          role="tabpanel"
          id="vyakarana-panel-srs"
          aria-labelledby="vyakarana-tab-srs"
          hidden={activeTab !== 'srs'}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-textPrimary">
                SM-2 Spaced Repetition Flashcards (स्मृति-अभ्यास)
              </h2>
              <p className="text-sm text-textSecondary">
                Zero-login local IndexedDB deck with portable JSON &amp; Markdown backups. For the 14 Māheśvara Sūtras &amp; live Pratyāhāra Lab, open Pāṇini Studio.
              </p>
            </div>
            {workspace && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'gurukulam-workspace.json',
                      JSON.stringify(workspace, null, 2),
                      'application/json',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-sm font-semibold text-textPrimary hover:border-accent min-h-[40px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'gurukulam-notes.md',
                      exportAsMarkdown(workspace),
                      'text/markdown',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-sm font-semibold text-textPrimary hover:border-accent min-h-[40px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Markdown</span>
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-sm font-semibold text-textPrimary hover:border-accent cursor-pointer min-h-[40px]">
                  <Upload className="w-4 h-4" />
                  <span>Import JSON</span>
                  <input type="file" accept="application/json" onChange={handleImport} className="sr-only" />
                </label>
              </div>
            )}
          </div>

          {importError && (
            <p role="alert" className="rounded-xl border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              Import failed: {importError}
            </p>
          )}

          <div className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-5">
            <div className="flex items-center justify-between text-sm text-textMuted tabular-nums">
              <span>Card {cards.length ? cardIdx + 1 : 0} of {cards.length}</span>
              {activeCard && (
                <span className="rounded-lg bg-subtle px-3 py-1 font-semibold text-textSecondary">
                  {activeCard.tag} · interval {activeCard.intervalDays}d
                </span>
              )}
            </div>

            {activeCard && (
              <div className="space-y-4">
                <div className="min-h-36 rounded-xl border border-border-subtle bg-canvas p-6 flex flex-col justify-center gap-4">
                  <p className="text-2xl font-bold text-textPrimary font-adishila leading-relaxed">
                    {activeCard.front}
                  </p>
                  {flipped && (
                    <p className="text-xl text-textSecondary border-t border-border-subtle pt-4 font-adishila leading-relaxed">
                      {activeCard.back}
                    </p>
                  )}
                </div>
                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="rounded-xl bg-accent px-6 py-3 text-base font-bold text-on-accent hover:bg-accent-hover min-h-[48px]"
                  >
                    Show Answer
                  </button>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {(
                      [
                        [0, 'Again (1d)'],
                        [3, 'Hard'],
                        [4, 'Good'],
                        [5, 'Easy'],
                      ] as const
                    ).map(([q, label]) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void handleGrade(q)}
                        className="rounded-xl border border-border-subtle bg-canvas px-5 py-2.5 text-sm font-bold text-textPrimary hover:border-accent min-h-[44px]"
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setFlipped(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium text-textMuted hover:text-textPrimary min-h-[44px]"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Hide</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Tab 5: Single Canonical Vedic Keyboard */}
        <section
          role="tabpanel"
          id="vyakarana-panel-keyboard"
          aria-labelledby="vyakarana-tab-keyboard"
          hidden={activeTab !== 'keyboard'}
          className="space-y-4"
        >
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-1">
            <h2 className="text-xl font-bold text-textPrimary">
              Vedic Devanagari Virtual Keyboard
            </h2>
            <p className="text-sm text-textSecondary">
              Vowels, matra toggle, consonants, Rigvedic svaras, Samavedic notations, and Siddhanta/Adishila fonts.
            </p>
          </div>
          <VedicKeyboard />
        </section>

        {/* Tab 6: Single Canonical Multi-Script Transliterator */}
        <section
          role="tabpanel"
          id="vyakarana-panel-script"
          aria-labelledby="vyakarana-tab-script"
          hidden={activeTab !== 'script'}
          className="space-y-4"
        >
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-textPrimary">
                  Multi-Script Transliterator
                </h2>
                <p className="text-sm text-textSecondary">
                  Convert Devanagari instantly into IAST, Telugu, Kannada, Gujarati, Bengali, or Malayalam.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TRANSLITERATE_TARGETS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetScript(opt.id)}
                    className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors min-h-[40px] ${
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label htmlFor="vyakarana-trans-source" className="text-sm font-semibold text-textMuted">
                  Devanagari Input
                </label>
                <textarea
                  id="vyakarana-trans-source"
                  value={transSource}
                  onChange={(e) => setTransSource(e.target.value)}
                  rows={5}
                  className="w-full rounded-xl border border-border-subtle bg-canvas p-4 font-adishila text-xl text-textPrimary focus:border-accent focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-textMuted">
                    Output ({SUPPORTED_SCRIPTS.find((s) => s.id === targetScript)?.label ?? targetScript})
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyTrans}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-sm font-semibold text-textSecondary hover:text-textPrimary transition-colors"
                  >
                    {copiedTrans ? <Check className="w-4 h-4 text-accent" /> : <Copy className="w-4 h-4 text-textMuted" />}
                    <span>{copiedTrans ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div
                  className={`min-h-36 rounded-xl border border-border-subtle bg-canvas p-4 text-xl text-textPrimary whitespace-pre-wrap leading-relaxed ${getScriptFontClass(
                    targetScript,
                  )}`}
                >
                  {transliteratedOutput || '—'}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
