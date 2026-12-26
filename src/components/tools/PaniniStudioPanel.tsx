'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Layers,
  Library,
  Scale,
  Search,
  Split,
  Tag,
} from 'lucide-react';
import { AshtadhyayiTreeExplorer } from '@/components/tools/AshtadhyayiTreeExplorer';
import { CandrikaReferenceView } from '@/components/tools/CandrikaReferenceView';
import { LiveSutraInspector } from '@/components/tools/LiveSutraInspector';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import { ShabdabodhaAnalyzerPanel } from '@/components/tools/ShabdabodhaAnalyzerPanel';
import { AbhyasaDrillsView, TaddhitaAndNamadhatuView } from '@/components/tools/TaddhitaAndAbhyasaPanel';
import { copyTextToClipboard } from '@/lib/clipboard';
import {
  createPaninianMorpheme,
} from '@/lib/panini/paniniCategoryGuards';
import {
  loadExtendedPaniniKnowledge,
  normalizeSutraKey,
  type ExtendedPaniniKnowledge,
} from '@/lib/panini/paniniKnowledgeLink';
import {
  getDailyPaniniQuiz,
  KARAKA_GUIDES,
  STHANA_PRAYATNA_GUIDES,
  type DailyQuizQuestion,
} from '@/lib/panini/paniniReferenceData';
import {
  loadDhatuPrayogas,
  loadDhatuVoiceForms,
  loadPrakriyaForWord,
  lookupShabda,
  normalizePhoneticInput,
  searchDhatuIndex,
  type ShabdaLookupResult,
} from '@/lib/panini/paniniStudioClient';
import type {
  DhatuVoiceKey,
  StudioDhatuIndexItem,
  StudioDhatuPrayogaItem,
  StudioPrakriyaEntry,
  StudioShabdaRecord,
} from '@/lib/panini/paniniStudioTypes';
import {
  DHATU_GANA_CURRICULUM,
  UPASARGA_GATI_PREFIXES,
  prefixVerbWithUpasargaOrGati,
  synthesizeDhatuParadigm,
  type DhatuGanaCode,
  type DhatuSynthCell,
  type DhatuSynthPada,
  type DhatuSynthVoice,
} from '@/lib/panini/paniniDhatuEngine';
import {
  SAMASA_CATALOG,
  synthesizeSamasa,
  synthesizeSandhi,
  type SamasaSubTypeId,
  type SamasaTypeId,
} from '@/lib/panini/paniniSandhiSamasaEngine';
import {
  COMMON_PRATYAHARAS,
  MAHESVARA_SUTRAS,
  resolvePratyahara,
  type PratyaharaResolution,
} from '@/lib/panini/pratyaharaEngine';
import {
  analyzeUnknownSubantaForm,
  inferParadigmFromStem,
  normalizePratipadikaInput,
  SUBANTA_PARADIGMS,
  synthesizeSubantaParadigm,
  type GeneratedSubantaParadigm,
  type ReverseSubantaAnalysis,
  type SubantaParadigmId,
} from '@/lib/panini/paniniSubantaEngine';
import {
  splitSandhiWord,
  type SandhiSplitCandidate,
} from '@/lib/panini/sandhiSplitter';
import { SUPPORTED_SCRIPTS, transliterate, type Script } from '@/lib/transliterate';

export type StudioMode =
  | 'word'
  | 'dhatu'
  | 'sandhi'
  | 'taddhita'
  | 'shabdabodha'
  | 'sutra'
  | 'pratyahara'
  | 'abhyasa'
  | 'shastra'
  | 'course';

interface ModeTabConfig {
  readonly id: StudioMode;
  readonly label: string;
  readonly icon: React.ComponentType<{ readonly className?: string }>;
}

const STUDIO_MODES: ReadonlyArray<ModeTabConfig> = [
  { id: 'word', label: 'Word & Compare', icon: Search },
  { id: 'dhatu', label: 'Dhātu & Sanādi', icon: Layers },
  { id: 'sandhi', label: 'Sandhi & Samāsa', icon: Split },
  { id: 'taddhita', label: 'Taddhita & Nāmadhātu', icon: Tag },
  { id: 'shabdabodha', label: 'Vākyānvaya & Kāraka', icon: GitBranch },
  { id: 'sutra', label: 'Aṣṭādhyāyī', icon: BookOpen },
  { id: 'pratyahara', label: 'Pratyāhāra & Śikṣā', icon: HelpCircle },
  { id: 'abhyasa', label: 'Praśnottarī (Practice)', icon: Award },
];

const DHATU_VOICE_OPTIONS: ReadonlyArray<{ readonly key: DhatuVoiceKey; readonly label: string }> = [
  { key: 'shuddha_kartari', label: 'Śuddha Kartari' },
  { key: 'shuddha_karmani', label: 'Śuddha Karmaṇi' },
  { key: 'nich_kartari', label: 'Ṇic Kartari (Causative)' },
  { key: 'nich_karmani', label: 'Ṇic Karmaṇi' },
];

const PADA_LABELS: Readonly<Record<'P' | 'A' | 'U', string>> = {
  P: 'परस्मैपदी',
  A: 'आत्मनेपदी',
  U: 'उभयपदी',
};

const VIBHAKTI_NAMES: ReadonlyArray<string> = [
  'प्रथमा (1)',
  'द्वितीया (2)',
  'तृतीया (3)',
  'चतुर्थी (4)',
  'पञ्चमी (5)',
  'षष्ठी (6)',
  'सप्तमी (7)',
  'सम्बोधन',
];

const VACHANA_NAMES: ReadonlyArray<string> = ['एकवचन', 'द्विवचन', 'बहुवचन'];

const LAKARA_LABELS: ReadonlyArray<{ readonly label: string; readonly english: string }> = [
  { label: 'लट्', english: 'Present' },
  { label: 'लिट्', english: 'Perfect' },
  { label: 'लुट्', english: 'Periphrastic Future' },
  { label: 'लृट्', english: 'Simple Future' },
  { label: 'लोट्', english: 'Imperative' },
  { label: 'लङ्', english: 'Imperfect Past' },
  { label: 'विधिलिङ्', english: 'Potential / Optative' },
  { label: 'आशीर्लिङ्', english: 'Benedictive' },
  { label: 'लुङ्', english: 'Aorist' },
  { label: 'लृङ्', english: 'Conditional' },
];

const PURUSHA_NAMES: ReadonlyArray<string> = ['प्रथम पुरुष (3rd)', 'मध्यम पुरुष (2nd)', 'उत्तम पुरुष (1st)'];

const GANA_NAMES: ReadonlyArray<{ readonly code: string; readonly name: string }> = [
  { code: 'ALL', name: 'All 10 Ganas' },
  { code: '01', name: '01 भ्वादि (Bhvadi)' },
  { code: '02', name: '02 अदादि (Adadi)' },
  { code: '03', name: '03 जुहोत्यादि (Juhotyadi)' },
  { code: '04', name: '04 दिवादि (Divadi)' },
  { code: '05', name: '05 स्वादि (Svadi)' },
  { code: '06', name: '06 तुदादि (Tudadi)' },
  { code: '07', name: '07 रुधादि (Rudhadi)' },
  { code: '08', name: '08 तनादि (Tanadi)' },
  { code: '09', name: '09 क्र्यादि (Kryadi)' },
  { code: '10', name: '10 चुरादि (Curadi)' },
];

const LINGA_LABELS: Readonly<Record<string, string>> = {
  P: 'पुंल्लिङ्ग (Masculine)',
  S: 'स्त्रीलिङ्ग (Feminine)',
  N: 'नपुंसकलिङ्ग (Neuter)',
  A: 'अव्यय / सर्वनाम (Indeclinable / Pronoun)',
};

const SUBANTA_DEMO_CHIPS: ReadonlyArray<{
  readonly label: string;
  readonly stem: string;
  readonly paradigm: SubantaParadigmId | 'AUTO';
}> = [
  { label: 'बालक (रामवत्)', stem: 'बालक', paradigm: 'a_p' },
  { label: 'आकाश (रामवत्)', stem: 'आकाश', paradigm: 'a_p' },
  { label: 'सङ्गणक (रामवत्)', stem: 'सङ्गणक', paradigm: 'a_p' },
  { label: 'गङ्गा (रमावत्)', stem: 'गङ्गा', paradigm: 'aa_s' },
  { label: 'पुस्तक (फलवत्)', stem: 'पुस्तक', paradigm: 'a_n' },
  { label: 'लेखनी (नदीवत्)', stem: 'लेखनी', paradigm: 'ii_s' },
  { label: 'श्रीमत् (भगवत्वत्)', stem: 'श्रीमत्', paradigm: 'matup_p' },
  { label: 'सर्व (सर्वनाम)', stem: 'सर्व', paradigm: 'sarva_p' },
  { label: 'तद् / यद् / अस्मद्', stem: 'तद्', paradigm: 'AUTO' },
  { label: 'त्रि / चतुर् (संख्या)', stem: 'त्रि', paradigm: 'AUTO' },
];

function parseShabdaRows(record: StudioShabdaRecord): ReadonlyArray<readonly [string, string, string]> {
  const cells = record.f.split(';');
  const getTriplet = (start: number): readonly [string, string, string] => [
    cells[start] || '—',
    cells[start + 1] || '—',
    cells[start + 2] || '—',
  ];

  if (record.o === 1) {
    // data2 sambodhana-first layout: [0..2]=Prathama, [3..5]=Sambodhana, [6..23]=Dvitiya..Saptami
    return [
      getTriplet(0),
      getTriplet(6),
      getTriplet(9),
      getTriplet(12),
      getTriplet(15),
      getTriplet(18),
      getTriplet(21),
      getTriplet(3),
    ];
  }
  return [
    getTriplet(0),
    getTriplet(3),
    getTriplet(6),
    getTriplet(9),
    getTriplet(12),
    getTriplet(15),
    getTriplet(18),
    getTriplet(21),
  ];
}

function isStudioMode(value: string | null): value is StudioMode {
  return (
    value === 'word' ||
    value === 'dhatu' ||
    value === 'sandhi' ||
    value === 'taddhita' ||
    value === 'shabdabodha' ||
    value === 'sutra' ||
    value === 'pratyahara' ||
    value === 'abhyasa' ||
    value === 'shastra' ||
    value === 'course'
  );
}

export function PaniniStudioPanel({
  isActiveTab,
  onOpenGranthas,
}: {
  readonly isActiveTab: boolean;
  readonly onOpenGranthas?: () => void;
}) {
  const [mode, setMode] = React.useState<StudioMode>('word');
  const [smartQuery, setSmartQuery] = React.useState<string>('रामाभ्याम्');
  const [outputScript, setOutputScript] = React.useState<Script>('devanagari');
  const [extData, setExtData] = React.useState<ExtendedPaniniKnowledge | null>(null);
  const [hydratedFromUrl, setHydratedFromUrl] = React.useState<boolean>(false);

  // Word & Form Finder state
  const [wordQuery, setWordQuery] = React.useState<string>('रामाभ्याम्');
  const [wordLoading, setWordLoading] = React.useState<boolean>(false);
  const [wordResult, setWordResult] = React.useState<ShabdaLookupResult | null>(null);
  const [selectedStem, setSelectedStem] = React.useState<StudioShabdaRecord | null>(null);
  const [selectedParadigm, setSelectedParadigm] = React.useState<'AUTO' | SubantaParadigmId>('AUTO');
  const [synthReverseSelection, setSynthReverseSelection] = React.useState<ReverseSubantaAnalysis | null>(null);
  const [inspectedCellIdx, setInspectedCellIdx] = React.useState<number | null>(null);
  const [prakriyaList, setPrakriyaList] = React.useState<ReadonlyArray<StudioPrakriyaEntry>>([]);
  const [prakriyaOpen, setPrakriyaOpen] = React.useState<boolean>(false);
  const [compareOpen, setCompareOpen] = React.useState<boolean>(false);
  const [compareStem, setCompareStem] = React.useState<string>('सर्व');
  const [compareParadigm, setCompareParadigm] = React.useState<'AUTO' | SubantaParadigmId>('sarva_p');
  const [copiedKey, setCopiedKey] = React.useState<string>('');

  // Dhatu state
  const [dhatuQuery, setDhatuQuery] = React.useState<string>('भू');
  const [dhatuGana, setDhatuGana] = React.useState<string>('ALL');
  const [dhatuHits, setDhatuHits] = React.useState<ReadonlyArray<StudioDhatuIndexItem>>([]);
  const [selectedDhatu, setSelectedDhatu] = React.useState<StudioDhatuIndexItem | null>(null);
  const [selectedVoice, setSelectedVoice] = React.useState<DhatuVoiceKey>('shuddha_kartari');
  const [selectedPadaView, setSelectedPadaView] = React.useState<'P' | 'A'>('P');
  const [dhatuVoiceForms, setDhatuVoiceForms] = React.useState<{
    readonly p: ReadonlyArray<string>;
    readonly a: ReadonlyArray<string>;
    readonly krut: Readonly<Record<string, string>>;
  } | null>(null);
  const [dhatuPrayogas, setDhatuPrayogas] = React.useState<ReadonlyArray<StudioDhatuPrayogaItem>>([]);
  const [prayogasOpen, setPrayogasOpen] = React.useState<boolean>(false);
  const [candrikaOpen, setCandrikaOpen] = React.useState<boolean>(false);
  const [selectedLakaraIdx, setSelectedLakaraIdx] = React.useState<number>(0);
  const [dhatuSynthOpen, setDhatuSynthOpen] = React.useState<boolean>(false);
  const [synthRoot, setSynthRoot] = React.useState<string>('पठ्');
  const [synthGana, setSynthGana] = React.useState<DhatuGanaCode>('01');
  const [synthPada, setSynthPada] = React.useState<DhatuSynthPada>('P');
  const [synthVoice, setSynthVoice] = React.useState<DhatuSynthVoice>('kartari');
  const [synthUpasarga, setSynthUpasarga] = React.useState<string>('NONE');
  const [synthLakaraIdx, setSynthLakaraIdx] = React.useState<number>(0);
  const [inspectedDhatuCell, setInspectedDhatuCell] = React.useState<DhatuSynthCell | null>(null);

  // Sutra Explorer + Docked Live Inspector state (collapsed until a sūtra or the dock button is toggled)
  const [selectedSutraId, setSelectedSutraId] = React.useState<string>('6.1.77');
  const [sutraInspectorOpen, setSutraInspectorOpen] = React.useState<boolean>(false);
  const [largeTextMode, setLargeTextMode] = React.useState<boolean>(false);
  const [showFamilyGuide, setShowFamilyGuide] = React.useState<boolean>(true);
  const [showGlossary, setShowGlossary] = React.useState<boolean>(false);

  // Sandhi, Samasa & Karaka state
  const [joinW1, setJoinW1] = React.useState<string>('इति');
  const [joinW2, setJoinW2] = React.useState<string>('अत्र');
  const [splitQuery, setSplitQuery] = React.useState<string>('तथैव');
  const [samasaType, setSamasaType] = React.useState<SamasaTypeId>('tatpurusha');
  const [samasaSubType, setSamasaSubType] = React.useState<SamasaSubTypeId>('standard');
  const [samasaPurva, setSamasaPurva] = React.useState<string>('राज्ञः');
  const [samasaUttara, setSamasaUttara] = React.useState<string>('पुरुषः');
  const [selectedKarakaId, setSelectedKarakaId] = React.useState<string>('tritiya');

  // Pratyahara, Shiksha & Quiz state
  const [pratyaharaQuery, setPratyaharaQuery] = React.useState<string>('अच्');
  const [builderStartPhoneme, setBuilderStartPhoneme] = React.useState<string | null>(null);
  const [selectedMaheshvaraId, setSelectedMaheshvaraId] = React.useState<string>('1');
  const [maheshvaraTab, setMaheshvaraTab] = React.useState<'kashika' | 'vyakhya'>('vyakhya');
  const [selectedSthanaId, setSelectedSthanaId] = React.useState<string>('talavya');
  const [shikshaQuery, setShikshaQuery] = React.useState<string>('');
  const [showVriddhaPatha, setShowVriddhaPatha] = React.useState<boolean>(false);
  const [quizAnswers, setQuizAnswers] = React.useState<Readonly<Record<string, number>>>({});

  // Dual-route match badge when halanta token is both a Pratyahara and a Subanta
  const [smartPratyaharaHint, setSmartPratyaharaHint] = React.useState<PratyaharaResolution | null>(null);

  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const modeTabRefs = React.useRef<Record<StudioMode, HTMLButtonElement | null>>({
    word: null,
    dhatu: null,
    sandhi: null,
    taddhita: null,
    shabdabodha: null,
    sutra: null,
    pratyahara: null,
    abhyasa: null,
    shastra: null,
    course: null,
  });

  const LINGA_BADGE_MAP: Readonly<Record<string, string>> = {
    P: 'पुं० (m.)',
    S: 'स्त्री० (f.)',
    N: 'नपुं० (n.)',
  };
  const formatLingaBadge = (code: string): string => LINGA_BADGE_MAP[code] ?? code;

  const openSutraById = React.useCallback((rawId: string): void => {
    const norm = normalizeSutraKey(rawId);
    setSelectedSutraId(norm);
    setSutraInspectorOpen(true);
  }, []);

  const openFullSutraTree = React.useCallback((rawId: string): void => {
    const norm = normalizeSutraKey(rawId);
    setSelectedSutraId(norm);
    setMode('sutra');
  }, []);

  React.useEffect(() => {
    if (!hydratedFromUrl) return;
    const btn = modeTabRefs.current[mode];
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [mode, hydratedFromUrl]);

  const handleModeTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const idx = STUDIO_MODES.findIndex((m) => m.id === mode);
    if (idx < 0) return;

    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % STUDIO_MODES.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + STUDIO_MODES.length) % STUDIO_MODES.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = STUDIO_MODES.length - 1;

    if (nextIdx === null) return;
    e.preventDefault();
    const nextMode = STUDIO_MODES[nextIdx];
    if (!nextMode) return;
    setMode(nextMode.id);
    modeTabRefs.current[nextMode.id]?.focus();
  };

  const triggerCopy = (key: string, text: string): void => {
    void copyTextToClipboard(text).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(''), 1800);
    });
  };

  // Load extended Maheshvara/Shiksha data on mount
  React.useEffect(() => {
    let active = true;
    void loadExtendedPaniniKnowledge(undefined, { includePadanta: false }).then((loaded) => {
      if (active && loaded) setExtData(loaded);
    });
    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Hydrate URL params strictly inside useEffect (static export hydration safe)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlMode = params.get('mode');
    const urlQ = params.get('q');
    const urlId = params.get('id');

    if (isStudioMode(urlMode)) setMode(urlMode);
    if (urlId) {
      setSelectedSutraId(normalizeSutraKey(urlId));
    }
    if (urlQ) {
      setSmartQuery(urlQ);
      if (urlMode === 'dhatu') setDhatuQuery(urlQ);
      else if (urlMode === 'pratyahara') setPratyaharaQuery(urlQ);
      else if (urlMode === 'sandhi') setSplitQuery(urlQ);
      else setWordQuery(urlQ);
    }
    setHydratedFromUrl(true);
  }, []);

  // Sync URL query params cleanly when this tab is active
  React.useEffect(() => {
    if (!hydratedFromUrl || !isActiveTab || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'studio');
    params.set('mode', mode);
    if (mode === 'sutra' && selectedSutraId) {
      params.set('id', selectedSutraId);
      params.delete('q');
    } else {
      params.delete('id');
      const activeQ =
        mode === 'word'
          ? wordQuery
          : mode === 'dhatu'
            ? dhatuQuery
            : mode === 'pratyahara'
              ? pratyaharaQuery
              : mode === 'sandhi'
                ? splitQuery
                : '';
      if (activeQ.trim()) params.set('q', activeQ.trim());
      else params.delete('q');
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [hydratedFromUrl, isActiveTab, mode, selectedSutraId, wordQuery, dhatuQuery, pratyaharaQuery, splitQuery]);

  // Fetch Word & Form results
  React.useEffect(() => {
    let active = true;
    setWordLoading(true);
    setPrakriyaOpen(false);
    setSynthReverseSelection(null);
    setInspectedCellIdx(null);
    void lookupShabda(wordQuery).then((res) => {
      if (!active) return;
      setWordResult(res);
      const cleanStem = normalizePratipadikaInput(res.queryDevanagari);
      const exactStem = res.stemMatches.find(
        (s) => s.w === res.queryDevanagari || s.w === cleanStem,
      );
      const primaryStem = exactStem ?? res.reverseMatches[0]?.stem ?? null;
      setSelectedStem(primaryStem);
      setWordLoading(false);
    });
    return () => {
      active = false;
    };
  }, [wordQuery]);

  // Load Prakriya derivations when stem changes
  React.useEffect(() => {
    if (!selectedStem) {
      setPrakriyaList([]);
      return;
    }
    let active = true;
    void loadPrakriyaForWord(selectedStem.w).then((list) => {
      if (active) setPrakriyaList(list);
    });
    return () => {
      active = false;
    };
  }, [selectedStem]);

  // Fetch Dhatu search results
  React.useEffect(() => {
    let active = true;
    void searchDhatuIndex(dhatuQuery, dhatuGana, 80).then((hits) => {
      if (!active) return;
      setDhatuHits(hits);
      if (hits.length === 0) {
        setSelectedDhatu(null);
      } else if (!selectedDhatu || !hits.some((h) => h.c === selectedDhatu.c)) {
        setSelectedDhatu(hits[0]!);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dhatuQuery, dhatuGana]);

  // Fetch selected Dhatu voice forms & prayogas
  React.useEffect(() => {
    if (!selectedDhatu) {
      setDhatuVoiceForms(null);
      setDhatuPrayogas([]);
      return;
    }
    let active = true;
    const availVoices = selectedDhatu.voices;
    const activeVoice: DhatuVoiceKey =
      availVoices && availVoices.length > 0 && !availVoices.includes(selectedVoice)
        ? availVoices[0]!
        : selectedVoice;
    if (activeVoice !== selectedVoice) {
      setSelectedVoice(activeVoice);
    }
    void loadDhatuVoiceForms(selectedDhatu.c, activeVoice).then((forms) => {
      if (!active) return;
      setDhatuVoiceForms(forms);
      if (forms) {
        if (forms.p.length === 0 && forms.a.length > 0) setSelectedPadaView('A');
        else if (forms.p.length > 0 && forms.a.length === 0) setSelectedPadaView('P');
      }
    });
    if (prayogasOpen) {
      void loadDhatuPrayogas(selectedDhatu.c).then((items) => {
        if (active) setDhatuPrayogas(items);
      });
    } else {
      setDhatuPrayogas([]);
    }
    return () => {
      active = false;
    };
  }, [selectedDhatu, selectedVoice, prayogasOpen]);

  const handleSmartSearchSubmit = (rawInput?: string): void => {
    const q = (rawInput ?? smartQuery).trim();
    if (!q) return;
    if (rawInput !== undefined) setSmartQuery(rawInput);

    // 1. Sutra ID (e.g. 6.1.77, 11001, PANINI_1_1_1)
    if (/^[1-8]\.[1-4]\.[1-9][0-9]{0,2}$/.test(q) || /^[1-8][1-4][0-9]{3}$/.test(q) || /^PANINI_/i.test(q)) {
      setSmartPratyaharaHint(null);
      openFullSutraTree(q);
      return;
    }

    // 2. Two-word Sandhi Joiner (A + B)
    if (q.includes('+')) {
      const [p1, p2] = q.split('+').map((part) => normalizePhoneticInput(part));
      setSmartPratyaharaHint(null);
      setJoinW1(p1 || '');
      setJoinW2(p2 || '');
      setMode('sandhi');
      return;
    }

    // 3. Pratyahara vs. Halanta-word dual routing (never shadow halanta stems like मरुत्/वाक्)
    const prat = resolvePratyahara(q);
    setSmartPratyaharaHint(prat);
    const devQ = normalizePhoneticInput(q);
    if (prat && (devQ.length <= 3 || /^[a-z]+$/i.test(q))) {
      setPratyaharaQuery(prat.query);
      setWordQuery(devQ);
      setMode('pratyahara');
      return;
    }

    // 3b. Direct Sandhi Split routing for compound sandhi queries (e.g. तथैव, इत्यत्र, रामोऽयम्)
    const SANDHI_DIRECT_QUERIES = new Set(['तथैव', 'इत्यत्र', 'रामोऽयम्', 'देवालयः', 'वागीशः']);
    if (SANDHI_DIRECT_QUERIES.has(devQ) || SANDHI_DIRECT_QUERIES.has(q)) {
      setSplitQuery(devQ || q);
      setMode('sandhi');
      return;
    }

    // 4. Default -> Word & Form Finder (keep Dhātu query isolated to prevent noun bleed)
    setSelectedParadigm('AUTO');
    setWordQuery(devQ || q);
    setSplitQuery(devQ || q);
    setMode('word');
  };

  const formatOut = (text: string): string =>
    outputScript === 'devanagari' || outputScript === 'english'
      ? text
      : transliterate(text, outputScript);

  const joinOutcome = React.useMemo(
    () => synthesizeSandhi(joinW1, joinW2),
    [joinW1, joinW2],
  );

  const samasaOutcome = React.useMemo(
    () =>
      synthesizeSamasa({
        samasaType,
        subType: samasaSubType,
        purvaInput: samasaPurva,
        uttaraInput: samasaUttara,
      }),
    [samasaType, samasaSubType, samasaPurva, samasaUttara],
  );

  const normalizedWordInput = React.useMemo(
    () => normalizePhoneticInput(wordQuery),
    [wordQuery],
  );

  const liveReverseAnalyses = React.useMemo<ReadonlyArray<ReverseSubantaAnalysis>>(
    () => analyzeUnknownSubantaForm(normalizedWordInput),
    [normalizedWordInput],
  );

  const activeGeneratedParadigm = React.useMemo<GeneratedSubantaParadigm | null>(() => {
    const cleanInput = normalizePratipadikaInput(normalizedWordInput);
    if (!cleanInput && !selectedStem) return null;

    if (selectedParadigm !== 'AUTO') {
      const targetStem = cleanInput || selectedStem?.w || 'राम';
      const stemMorpheme = createPaninianMorpheme({ surfaceNfc: targetStem, baseKind: 'PRATIPADIKA' });
      return synthesizeSubantaParadigm(targetStem, selectedParadigm, { baseKind: 'PRATIPADIKA', morpheme: stemMorpheme });
    }
    if (synthReverseSelection) {
      return synthReverseSelection.generated;
    }
    if (selectedStem) {
      // Match synthesized sūtra-driven paradigm for interactive cell Prakriyā when stem aligns
      const inferred = inferParadigmFromStem(selectedStem.w);
      const candidateId: SubantaParadigmId =
        selectedStem.l === 'N' && inferred === 'a_p'
          ? 'a_n'
          : selectedStem.l === 'N' && inferred === 'i_p'
            ? 'i_n'
            : selectedStem.l === 'N' && inferred === 'u_p'
              ? 'u_n'
              : selectedStem.l === 'S' && inferred === 'i_p'
                ? 'i_s'
                : selectedStem.l === 'S' && inferred === 'u_p'
                  ? 'u_s'
                  : selectedStem.l === 'S' && inferred === 'r_p_pitri'
                    ? 'r_s_matri'
                    : inferred;
      const stemMorpheme = createPaninianMorpheme({ surfaceNfc: selectedStem.w, baseKind: 'PRATIPADIKA' });
      return synthesizeSubantaParadigm(selectedStem.w, candidateId, { baseKind: 'PRATIPADIKA', morpheme: stemMorpheme });
    }
    if (liveReverseAnalyses.length > 0) {
      return liveReverseAnalyses[0]!.generated;
    }
    const cleanMorpheme = createPaninianMorpheme({ surfaceNfc: cleanInput || 'राम', baseKind: 'PRATIPADIKA' });
    return synthesizeSubantaParadigm(cleanInput, undefined, { baseKind: 'PRATIPADIKA', morpheme: cleanMorpheme });
  }, [normalizedWordInput, selectedParadigm, synthReverseSelection, selectedStem, liveReverseAnalyses]);

  const splitCandidates = React.useMemo<ReadonlyArray<SandhiSplitCandidate>>(
    () => splitSandhiWord(splitQuery),
    [splitQuery],
  );

  const pratyaharaResolution = React.useMemo<PratyaharaResolution | null>(
    () => resolvePratyahara(pratyaharaQuery),
    [pratyaharaQuery],
  );

  const dailyQuiz = React.useMemo<ReadonlyArray<DailyQuizQuestion>>(() => getDailyPaniniQuiz(), []);

  const phoneticPreview = React.useMemo(() => {
    const t = smartQuery.trim();
    if (!t || /[\u0900-\u097F]/.test(t) || /^[0-9.]+$/.test(t)) return '';
    return normalizePhoneticInput(t);
  }, [smartQuery]);

  const filteredShiksha = React.useMemo(() => {
    const all = extData?.shiksha_rules ?? [];
    const q = shikshaQuery.trim();
    if (!q) return all.slice(0, 12);
    const qDev = normalizePhoneticInput(q);
    return all.filter((r) => r.text.includes(qDev) || r.artha.includes(qDev) || r.id === q).slice(0, 20);
  }, [extData, shikshaQuery]);

  return (
    <div className={`space-y-4 ${largeTextMode ? 'text-[17px] leading-relaxed' : ''}`}>
      {/* Unified Command Bar */}
      <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSmartSearchSubmit();
            }}
            className="flex flex-1 flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <label htmlFor="panini-smart-search" className="sr-only">
                Unified Panini search
              </label>
              <input
                id="panini-smart-search"
                name="panini-smart-search"
                type="text"
                value={smartQuery}
                onChange={(e) => setSmartQuery(e.target.value)}
                placeholder="Jump to word, dhātu, sūtra (6.1.77), sandhi (iti + atra), or pratyāhāra"
                className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-4 h-9 text-xs font-medium text-on-accent hover:bg-accent-hover transition-colors flex-shrink-0"
            >
              <Search className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Analyze</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="studio-output-script" className="sr-only">
              Output script
            </label>
            <select
              id="studio-output-script"
              name="studio-output-script"
              aria-label="Output script"
              value={outputScript}
              onChange={(e) => setOutputScript(e.target.value as Script)}
              className="h-9 rounded-lg border border-border-subtle bg-canvas px-2.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
            >
              {SUPPORTED_SCRIPTS.filter((s) => s.id !== 'english').map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label.toLowerCase().includes(s.nativeLabel.toLowerCase())
                    ? s.label
                    : `${s.label} (${s.nativeLabel})`}
                </option>
              ))}
            </select>
            {mode !== 'sutra' && (
              <button
                type="button"
                aria-pressed={sutraInspectorOpen}
                onClick={() => setSutraInspectorOpen((prev) => !prev)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  sutraInspectorOpen
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary hover:border-border-strong'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                <span>{sutraInspectorOpen ? 'Hide Sūtra Dock' : `Sūtra Dock (${selectedSutraId})`}</span>
              </button>
            )}
            <button
              type="button"
              aria-pressed={largeTextMode}
              onClick={() => setLargeTextMode((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                largeTextMode
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary hover:border-border-strong'
              }`}
              title="Toggle larger text for comfortable reading"
            >
              <span className="font-devanagari">{largeTextMode ? 'अक्षर: बड़ा' : 'बड़ा अक्षर'}</span>
            </button>
            <button
              type="button"
              aria-expanded={showFamilyGuide}
              onClick={() => setShowFamilyGuide((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                showFamilyGuide
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary hover:border-border-strong'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>{showFamilyGuide ? 'Hide Guide' : 'Simple Guide'}</span>
            </button>
            {onOpenGranthas ? (
              <button
                type="button"
                onClick={onOpenGranthas}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 text-xs font-medium text-textSecondary hover:text-accent hover:border-accent transition-colors"
              >
                <Library className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                <span>Śāstra &amp; Kaumudī Library</span>
              </button>
            ) : (
              <Link
                href="/vyakarana/?tab=granthas"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 text-xs font-medium text-textSecondary hover:text-accent hover:border-accent transition-colors"
              >
                <Library className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                <span>Śāstra &amp; Kaumudī Library</span>
              </Link>
            )}
          </div>
        </div>

        {phoneticPreview && (
          <p className="text-xs text-textMuted">
            Devanagari preview: <span className="font-devanagari text-textPrimary">{phoneticPreview}</span>
          </p>
        )}

        {/* Dual-routing banner if a short/halanta token matches a Pratyahara */}
        {smartPratyaharaHint && mode !== 'pratyahara' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-canvas px-4 py-2 text-xs">
            <span className="text-textSecondary">
              Also matches Pratyāhāra{' '}
              <span className="font-devanagari font-medium text-textPrimary">{smartPratyaharaHint.query}</span>{' '}
              ({smartPratyaharaHint.primary.phonemes.join(', ')})
            </span>
            <button
              type="button"
              onClick={() => {
                setPratyaharaQuery(smartPratyaharaHint.query);
                setMode('pratyahara');
              }}
              className="text-accent font-medium hover:underline"
            >
              Open in Pratyāhāra Lab
            </button>
          </div>
        )}
      </div>

      {/* All-Ages Friendly Quick-Start Guide (Child to Elder) */}
      {showFamilyGuide && (
        <section
          aria-label="Simple starting guide for all ages"
          className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="font-devanagari text-base font-medium text-textPrimary">
                सरल शुरुआत — बच्चे, छात्र और वरिष्ठ जन सबके लिए
              </h2>
              <p className="text-xs text-textSecondary">
                Pick any card below to learn step by step with clean Devanagari and zero confusing codes.
              </p>
            </div>
            <button
              type="button"
              aria-expanded={showGlossary}
              onClick={() => setShowGlossary((prev) => !prev)}
              className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors min-h-[36px]"
            >
              {showGlossary ? 'सरल अर्थ छिपाएँ' : 'कठिन शब्दों के सरल अर्थ'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                {
                  key: 'start-pratyahara',
                  title: 'वर्णमाला व १४ सूत्र',
                  sub: 'Start here · Kids & beginners',
                  desc: 'माहेश्वर सूत्रों पर क्लिक करके अक्षर समूह देखें।',
                  target: 'pratyahara' as StudioMode,
                },
                {
                  key: 'start-word',
                  title: 'शब्द रूप सीखें',
                  sub: 'बालक, गङ्गा, पुस्तक',
                  desc: 'किसी भी शब्द के २४ रूप सरल तालिका में पढ़ें।',
                  target: 'word' as StudioMode,
                },
                {
                  key: 'start-dhatu',
                  title: 'धातु और क्रिया रूप',
                  sub: 'भवति, पठति, गच्छति',
                  desc: 'वर्तमान, भूत, भविष्य सभी काल एक जगह।',
                  target: 'dhatu' as StudioMode,
                },
                {
                  key: 'start-sandhi',
                  title: 'सन्धि जोड़ें और तोड़ें',
                  sub: 'इति + अत्र = इत्यत्र',
                  desc: 'दो शब्द जोड़कर देखें कौन-सा नियम लगा।',
                  target: 'sandhi' as StudioMode,
                },
                {
                  key: 'start-sutra',
                  title: 'अष्टाध्यायी पुस्तक पढ़ें',
                  sub: 'सभी ३,९८३ सूत्र क्रम से',
                  desc: 'अध्याय १ से ८ तक किताब की तरह सरल पाठ।',
                  target: 'sutra' as StudioMode,
                },
                {
                  key: 'start-abhyasa',
                  title: 'खेल-खेल में अभ्यास',
                  sub: 'Daily simple quiz',
                  desc: 'तुरन्त उत्तर और सरल व्याख्या के साथ प्रश्नोत्तरी।',
                  target: 'abhyasa' as StudioMode,
                },
              ] as const
            ).map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => {
                  if (card.target === 'word') {
                    setWordQuery('बालक');
                    setSelectedParadigm('a_p');
                  }
                  setMode(card.target);
                }}
                className={`rounded-lg border p-3 text-left transition-colors min-h-[76px] flex flex-col justify-between gap-1 ${
                  mode === card.target
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-subtle bg-canvas hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-devanagari text-sm font-medium text-textPrimary">
                    {card.title}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 stroke-[1.5] text-textMuted shrink-0" aria-hidden="true" />
                </div>
                <span className="text-xs text-textSecondary font-devanagari leading-snug">
                  {card.desc}
                </span>
                <span className="text-xs text-textMuted">{card.sub}</span>
              </button>
            ))}
          </div>

          {showGlossary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border-t border-border-subtle pt-3 text-xs">
              {(
                [
                  ['धातु (Root)', 'क्रिया का मूल रूप — जैसे पठ् (पढ़ना), गम् (जाना)।'],
                  ['प्रत्यय (Suffix)', 'शब्द या धातु के पीछे जुड़कर नया अर्थ बनाने वाला अंश।'],
                  ['विभक्ति (Case)', 'वाक्य में शब्द की भूमिका — कर्ता, कर्म, करण, सम्बन्ध आदि।'],
                  ['सन्धि (Joining)', 'दो निकट के वर्णों का मेल — जैसे विद्या + आलयः = विद्यालयः।'],
                  ['लकार (Tense/Mood)', 'काम का समय या भाव — वर्तमान (लट्), भूत (लङ्), भविष्य (लृट्)।'],
                  ['प्रत्याहार (Shorthand)', 'पहले और आखिरी अक्षर से पूरा वर्ण समूह बताना — जैसे अच् = सभी स्वर।'],
                ] as const
              ).map(([term, meaning]) => (
                <div key={term} className="rounded-lg border border-border-subtle bg-canvas p-2.5 space-y-0.5">
                  <div className="font-devanagari font-medium text-textPrimary">{term}</div>
                  <div className="font-devanagari text-textSecondary leading-snug">{meaning}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Studio Sub-Navigation */}
      <div
        role="tablist"
        aria-label="Panini Studio Modes"
        onKeyDown={handleModeTabKeyDown}
        className="flex items-center gap-1 overflow-x-auto border-b border-border-subtle"
      >
        {STUDIO_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              ref={(el) => {
                modeTabRefs.current[m.id] = el;
              }}
              id={`studio-tab-${m.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setMode(m.id)}
              className={`relative flex-none inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap h-10 ${
                active
                  ? 'text-textPrimary'
                  : 'text-textMuted hover:text-textPrimary'
              }`}
            >
              <Icon className="w-4 h-4 stroke-[1.5]" />
              <span>{m.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Unified Two-Pane Workspace: Active Tool + Live Aṣṭādhyāyī Sūtra Inspector */}
      <div
        className={
          mode !== 'sutra' && sutraInspectorOpen
            ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start'
            : ''
        }
      >
        <div className="min-w-0 space-y-6">
      {/* MODE 1: Word & Form Finder (Pāṇinian Subanta Machine + Lexicon Reference) */}
      {mode === 'word' && (() => {
        const useLexiconRows =
          selectedParadigm === 'AUTO' &&
          !synthReverseSelection &&
          selectedStem !== null;
        const activeTitle = useLexiconRows
          ? selectedStem.w
          : (activeGeneratedParadigm?.stem ?? '');
        const activeClassLabel = useLexiconRows
          ? (LINGA_LABELS[selectedStem.l] ?? selectedStem.l)
          : activeGeneratedParadigm
            ? `${activeGeneratedParadigm.paradigm.sanskritName} (${activeGeneratedParadigm.paradigm.exemplar})`
            : '';
        const activeRows: ReadonlyArray<readonly [string, string, string]> = useLexiconRows
          ? parseShabdaRows(selectedStem)
          : activeGeneratedParadigm
            ? activeGeneratedParadigm.rows.map((row) => [
                row[0].surface,
                row[1].surface,
                row[2].surface,
              ])
            : [];
        const hasLexiconReverse = (wordResult?.reverseMatches.length ?? 0) > 0;
        const hasLiveReverse = liveReverseAnalyses.length > 0;
        const defaultHitIdx = (() => {
          if (synthReverseSelection) {
            return synthReverseSelection.vibhaktiIndex * 3 + synthReverseSelection.vachanaIndex;
          }
          if (!useLexiconRows && liveReverseAnalyses[0]) {
            return liveReverseAnalyses[0].vibhaktiIndex * 3 + liveReverseAnalyses[0].vachanaIndex;
          }
          if (normalizedWordInput) {
            for (let r = 0; r < activeRows.length; r += 1) {
              for (let c = 0; c < 3; c += 1) {
                const cell = activeRows[r]?.[c] ?? '';
                if (cell.split(/[,/|]/).some((part) => part.trim() === normalizedWordInput)) {
                  return r * 3 + c;
                }
              }
            }
          }
          return null;
        })();
        const activeCellIdx = inspectedCellIdx ?? defaultHitIdx;
        const inspectedCell =
          activeCellIdx !== null && activeGeneratedParadigm
            ? (activeGeneratedParadigm.cells[activeCellIdx] ?? null)
            : null;
        const cleanCompareStem = normalizePratipadikaInput(compareStem) || 'सर्व';
        const compareParadigmOut = compareOpen
          ? synthesizeSubantaParadigm(
              cleanCompareStem,
              compareParadigm === 'AUTO' ? inferParadigmFromStem(cleanCompareStem) : compareParadigm,
            )
          : null;

        return (
          <div
            role="tabpanel"
            id="studio-panel-word"
            aria-labelledby="studio-tab-word"
            className="space-y-4"
          >
            <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-textPrimary">
                    Pāṇinian Subanta Machine (प्रत्ययान्त पद-निर्माण एवं विश्लेषण)
                  </h3>
                  <p className="text-xs text-textSecondary">
                    Decline any prātipadika or reverse-analyze inflected forms using live Aṣṭādhyāyī rules.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="studio-word-filter"
                    name="studio-word-filter"
                    type="text"
                    aria-label="Word or stem filter"
                    value={wordQuery}
                    onChange={(e) => {
                      setWordQuery(e.target.value);
                      setSynthReverseSelection(null);
                    }}
                    placeholder="Stem or word (बालक, आकाश, sanganaka)"
                    className="h-9 w-full sm:w-56 rounded-lg border border-border-subtle bg-canvas px-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                  />
                  <select
                    id="studio-paradigm-select"
                    name="studio-paradigm-select"
                    aria-label="Paradigm class template"
                    value={selectedParadigm}
                    onChange={(e) => {
                      const val = e.target.value as 'AUTO' | SubantaParadigmId;
                      setSelectedParadigm(val);
                      setSynthReverseSelection(null);
                      setInspectedCellIdx(null);
                    }}
                    className="h-9 rounded-lg border border-border-subtle bg-canvas px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
                  >
                    <option value="AUTO">Auto-detect paradigm</option>
                    {SUBANTA_PARADIGMS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pm.exemplar} — {pm.sanskritName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-pressed={compareOpen}
                    onClick={() => setCompareOpen((prev) => !prev)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      compareOpen
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
                    <span>{compareOpen ? 'Hide Compare' : 'Compare (तुलना)'}</span>
                  </button>
                </div>
              </div>

              {compareOpen && (
                <div className="rounded-lg border border-border-subtle bg-canvas p-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-textPrimary">Side-by-Side Comparison Target:</span>
                  <input
                    id="studio-compare-stem"
                    name="studio-compare-stem"
                    type="text"
                    aria-label="Comparison stem"
                    value={compareStem}
                    onChange={(e) => setCompareStem(e.target.value)}
                    placeholder="e.g. सर्व, हरि, गुरु"
                    className="h-8 w-40 rounded-md border border-border-subtle bg-surface px-2.5 text-sm font-devanagari text-textPrimary focus:border-accent focus:outline-none"
                  />
                  <select
                    id="studio-compare-paradigm"
                    name="studio-compare-paradigm"
                    aria-label="Comparison paradigm"
                    value={compareParadigm}
                    onChange={(e) => setCompareParadigm(e.target.value as 'AUTO' | SubantaParadigmId)}
                    className="h-8 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
                  >
                    <option value="AUTO">Auto-detect class</option>
                    {SUBANTA_PARADIGMS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pm.exemplar} — {pm.sanskritName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareStem('सर्व');
                      setCompareParadigm('sarva_p');
                    }}
                    className="rounded border border-border-subtle bg-surface px-2 py-1 text-textSecondary hover:text-textPrimary"
                  >
                    सर्व (Sarvanāma)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareStem('गुरु');
                      setCompareParadigm('u_p');
                    }}
                    className="rounded border border-border-subtle bg-surface px-2 py-1 text-textSecondary hover:text-textPrimary"
                  >
                    गुरु (उकारान्त)
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-textMuted mr-1">Decline / Pronouns / Numbers:</span>
                {SUBANTA_DEMO_CHIPS.map((demo) => (
                  <button
                    key={demo.label}
                    type="button"
                    onClick={() => {
                      setWordQuery(demo.stem);
                      setSelectedParadigm(demo.paradigm);
                      setSynthReverseSelection(null);
                      setInspectedCellIdx(null);
                    }}
                    className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
                  >
                    {demo.label}
                  </button>
                ))}
              </div>

              {wordLoading ? (
                <p className="text-xs text-textMuted">Checking lexicon references</p>
              ) : (
                <>
                  {/* Reverse-parsed inflected matches (lexicon + live Pāṇinian analyzer) */}
                  {(hasLexiconReverse || (!selectedStem && hasLiveReverse)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-textMuted mr-1">
                        Matches for &ldquo;{normalizedWordInput}&rdquo;:
                      </span>
                      {hasLexiconReverse
                        ? wordResult!.reverseMatches.slice(0, 9).map((m, idx) => {
                            const matchCell = m.vibhaktiIndex * 3 + m.vachanaIndex;
                            const isSelected =
                              selectedParadigm === 'AUTO' &&
                              !synthReverseSelection &&
                              selectedStem?.w === m.stem.w &&
                              selectedStem?.l === m.stem.l &&
                              (inspectedCellIdx !== null ? inspectedCellIdx === matchCell : idx === 0);
                            return (
                              <button
                                key={`${m.stem.w}-${m.cellIndex}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setSelectedParadigm('AUTO');
                                  setSynthReverseSelection(null);
                                  setSelectedStem(m.stem);
                                  setInspectedCellIdx(matchCell);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                                  isSelected
                                    ? 'border-accent bg-accent-soft text-accent font-medium'
                                    : 'border-border-subtle bg-canvas text-textSecondary hover:border-border-strong hover:text-textPrimary'
                                }`}
                              >
                                <span className="font-devanagari font-medium text-textPrimary">
                                  {formatOut(m.stem.w)}
                                </span>
                                <span className="text-textMuted">·</span>
                                <span>{formatLingaBadge(m.stem.l)}</span>
                                <span className="text-textMuted">·</span>
                                <span>{VIBHAKTI_NAMES[m.vibhaktiIndex] ?? '—'} {VACHANA_NAMES[m.vachanaIndex] ?? '—'}</span>
                              </button>
                            );
                          })
                        : liveReverseAnalyses.map((hit, idx) => {
                            const matchCell = hit.vibhaktiIndex * 3 + hit.vachanaIndex;
                            const activeHit =
                              synthReverseSelection?.stem === hit.stem &&
                              synthReverseSelection?.paradigm.id === hit.paradigm.id &&
                              (inspectedCellIdx !== null ? inspectedCellIdx === matchCell : idx === 0);
                            const isDefaultFirst = !synthReverseSelection && idx === 0;
                            return (
                              <button
                                key={`${hit.stem}-${hit.paradigm.id}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setSelectedParadigm('AUTO');
                                  setSynthReverseSelection(hit);
                                  setInspectedCellIdx(matchCell);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                                  activeHit || isDefaultFirst
                                    ? 'border-accent bg-accent-soft text-accent font-medium'
                                    : 'border-border-subtle bg-canvas text-textSecondary hover:border-border-strong hover:text-textPrimary'
                                }`}
                              >
                                <span className="font-devanagari font-medium text-textPrimary">
                                  {formatOut(hit.stem)}
                                </span>
                                <span className="text-textMuted">·</span>
                                <span className="font-mono text-accent">{hit.paradigm.exemplar}</span>
                                <span className="text-textMuted">·</span>
                                <span>{VIBHAKTI_NAMES[hit.vibhaktiIndex] ?? '—'} {VACHANA_NAMES[hit.vachanaIndex] ?? '—'}</span>
                              </button>
                            );
                          })}
                    </div>
                  )}

                  {/* Related lexicon stems when available */}
                  {wordResult && wordResult.stemMatches.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-textMuted mr-1">Lexicon entries:</span>
                      {wordResult.stemMatches.map((st, idx) => (
                        <button
                          key={`${st.w}-${st.l}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedParadigm('AUTO');
                            setSynthReverseSelection(null);
                            setSelectedStem(st);
                          }}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            selectedParadigm === 'AUTO' &&
                            !synthReverseSelection &&
                            selectedStem?.w === st.w &&
                            selectedStem?.l === st.l
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          {formatOut(st.w)} · {formatLingaBadge(st.l)}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {activeRows.length > 0 ? (
              <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border-subtle pb-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                        {formatOut(activeTitle)}
                      </h4>
                      <span className="rounded-md border border-border-subtle bg-canvas px-2.5 py-0.5 text-xs text-textSecondary">
                        {activeClassLabel}
                      </span>
                      <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-textMuted">
                        {useLexiconRows ? 'Lexicon attested' : 'Synthesized by Sūtra'}
                      </span>
                      {useLexiconRows && selectedStem.sk && (
                        <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs text-textMuted">
                          Siddhānta Kaumudī
                        </span>
                      )}
                      {useLexiconRows && selectedStem.lsk && (
                        <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs text-textMuted">
                          Laghu Siddhānta Kaumudī
                        </span>
                      )}
                    </div>
                    {useLexiconRows && selectedStem.g && (
                      <p className="text-xs text-textSecondary">
                        <span className="font-medium text-textPrimary">Artha:</span> {selectedStem.g}
                      </p>
                    )}
                    {useLexiconRows && selectedStem.mw && (
                      <p className="text-xs text-textSecondary line-clamp-1">
                        <span className="font-medium text-textPrimary">Monier-Williams:</span> {selectedStem.mw}
                      </p>
                    )}
                    {useLexiconRows && selectedStem.ap && (
                      <p className="text-xs text-textSecondary line-clamp-1">
                        <span className="font-medium text-textPrimary">Apte Hindi:</span> {selectedStem.ap}
                      </p>
                    )}
                    {useLexiconRows && selectedStem.vy && (
                      <p className="text-xs text-textSecondary font-devanagari">
                        <span className="font-medium text-textPrimary">Vyutpatti:</span>{' '}
                        <SanskritRichText text={selectedStem.vy} formatOut={formatOut} onSelectSutra={openSutraById} />
                      </p>
                    )}
                    {useLexiconRows && selectedStem.sn && (
                      <p className="text-xs text-textSecondary font-devanagari">
                        <span className="font-medium text-textPrimary">Notes:</span>{' '}
                        <SanskritRichText text={selectedStem.sn} formatOut={formatOut} onSelectSutra={openSutraById} />
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-shrink-0">
                    {useLexiconRows && prakriyaList.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={prakriyaOpen}
                        onClick={() => setPrakriyaOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          prakriyaOpen
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-border-subtle bg-canvas text-textPrimary hover:border-border-strong'
                        }`}
                      >
                        <GitBranch className="w-4 h-4 stroke-[1.5]" />
                        <span className="tabular-nums">Corpus Prakriyā ({prakriyaList.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const rows = activeRows
                          .map((r, i) => `${VIBHAKTI_NAMES[i]}\t${r.map(formatOut).join('\t')}`)
                          .join('\n');
                        triggerCopy('shabda', `${activeTitle}\n${rows}`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary transition-colors"
                    >
                      {copiedKey === 'shabda' ? (
                        <Check className="w-4 h-4 stroke-[1.5] text-accent" />
                      ) : (
                        <Copy className="w-4 h-4 stroke-[1.5] text-textMuted" />
                      )}
                      <span>{copiedKey === 'shabda' ? 'Copied' : 'Copy Table'}</span>
                    </button>
                  </div>
                </div>

                {/* 8x3 Declension Table — click any cell to inspect its live Pāṇinian sūtra derivation */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={`${activeTitle} declension table`}
                  className="overflow-x-auto rounded-lg border border-border-subtle"
                >
                  <table className="min-w-max w-full text-left border-separate border-spacing-0 text-sm tabular-nums">
                    <caption className="sr-only">
                      Declension forms for {activeTitle} across 8 vibhaktis and 3 vachanas
                    </caption>
                    <thead>
                      <tr className="bg-subtle text-xs text-textMuted">
                        <th
                          scope="col"
                          className="sticky left-0 z-20 bg-subtle py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle"
                        >
                          विभक्ति
                        </th>
                        {VACHANA_NAMES.map((v) => (
                          <th key={v} scope="col" className="py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle">
                            {v}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeRows.map((row, rIdx) => (
                        <tr key={VIBHAKTI_NAMES[rIdx]} className="hover:bg-canvas/70 transition-colors">
                          <th
                            scope="row"
                            className="sticky left-0 z-10 bg-surface py-2.5 px-3 text-xs font-medium text-textSecondary whitespace-nowrap border-b border-border-subtle"
                          >
                            {VIBHAKTI_NAMES[rIdx]}
                          </th>
                          {row.map((cell, cIdx) => {
                            const cellIdx = rIdx * 3 + cIdx;
                            const isHit =
                              defaultHitIdx === cellIdx ||
                              (normalizedWordInput.length > 0 &&
                                cell.split(/[,/|]/).some((part) => part.trim() === normalizedWordInput));
                            const isInspected = activeCellIdx === cellIdx;
                            return (
                              <td
                                key={`${rIdx}-${cIdx}`}
                                className={`p-0 border-b border-border-subtle whitespace-nowrap ${
                                  isHit ? 'bg-accent-soft' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setInspectedCellIdx(cellIdx)}
                                  className={`w-full text-left py-2.5 px-3 font-devanagari whitespace-nowrap transition-colors ${
                                    isHit
                                      ? 'font-semibold text-accent'
                                      : isInspected
                                        ? 'font-medium text-accent bg-canvas'
                                        : 'text-textPrimary hover:bg-canvas/80'
                                  }`}
                                >
                                  <span>{formatOut(cell)}</span>
                                  {compareParadigmOut && (() => {
                                    const cmpCell = compareParadigmOut.rows[rIdx]?.[cIdx]?.surface ?? '—';
                                    const differs = cmpCell !== cell;
                                    return (
                                      <span
                                        className={`ml-2 text-xs ${
                                          differs ? 'text-accent font-medium' : 'text-textMuted'
                                        }`}
                                      >
                                        vs {formatOut(cmpCell)}
                                      </span>
                                    );
                                  })()}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Cell Prakriyā Inspector */}
                {inspectedCell && (
                  <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium text-textPrimary">
                        Live Pāṇinian Prakriyā —{' '}
                        <span className="font-devanagari text-sm text-accent">
                          {formatOut(inspectedCell.surface)}
                        </span>
                      </div>
                      <span className="text-textMuted">
                        {VIBHAKTI_NAMES[inspectedCell.vibhaktiIndex]} · {VACHANA_NAMES[inspectedCell.vachanaIndex]}
                      </span>
                    </div>
                    <ol className="flex flex-wrap items-center gap-2 pt-1">
                      {inspectedCell.steps.map((step, sIdx) => (
                        <li
                          key={`${step.stage}-${sIdx}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1"
                        >
                          <span className="font-devanagari text-textPrimary">{formatOut(step.stage)}</span>
                          {step.sutras.map((sid) => (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => openSutraById(sid)}
                              className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 font-mono text-xs text-accent tabular-nums hover:border-accent transition-colors"
                            >
                              {sid}
                            </button>
                          ))}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Attested Corpus Prakriya Derivation Tree */}
                {useLexiconRows && prakriyaOpen && prakriyaList.length > 0 && (
                  <div className="border-t border-border-subtle pt-4 space-y-3">
                    <h5 className="text-xs font-medium text-textMuted tabular-nums">
                      Corpus Prakriyā derivation trees ({prakriyaList.length} attested forms)
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                      {prakriyaList.slice(0, 12).map((pr, idx) => (
                        <div
                          key={`${pr.f}-${pr.v}-${pr.n}-${idx}`}
                          className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between font-medium">
                            <span className="font-devanagari text-sm text-accent">{formatOut(pr.f)}</span>
                            <span className="text-textMuted tabular-nums">
                              Vibhakti {pr.v} · Vachana {pr.n}
                            </span>
                          </div>
                          <ol className="space-y-2 border-l border-border-strong pl-3">
                            {pr.st.map((step, sIdx) => (
                              <li key={sIdx} className="space-y-1">
                                <div className="font-devanagari text-textPrimary">{formatOut(step.s)}</div>
                                <div className="flex flex-wrap gap-1">
                                  {step.r.map((sid) => (
                                    <button
                                      key={sid}
                                      type="button"
                                      onClick={() => openSutraById(sid)}
                                      className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-xs text-accent tabular-nums hover:border-accent transition-colors"
                                    >
                                      {sid}
                                    </button>
                                  ))}
                                </div>
                              </li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : !wordLoading ? (
              <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2">
                <p className="text-sm text-textSecondary">
                  Enter any Sanskrit prātipadika (e.g. राम, बालक, आकाश, गङ्गा, नदी, गुरु) to synthesize all 24 declension forms.
                </p>
              </div>
            ) : null}
          </div>
        );
      })()}

      {/* MODE 2: Dhatu & Krdanta Explorer */}
      {mode === 'dhatu' && (() => {
        const activeGanaLesson =
          DHATU_GANA_CURRICULUM.find((g) => g.code === (dhatuSynthOpen ? synthGana : dhatuGana === 'ALL' ? (selectedDhatu?.g ?? '01') : dhatuGana)) ??
          DHATU_GANA_CURRICULUM[0]!;
        const effectiveSynthActive = dhatuSynthOpen;
        const activeSynthInput = synthRoot;
        const activeDhatuKind =
          synthGana === '10' ||
          synthVoice === 'nich_kartari' ||
          synthVoice === 'san_kartari' ||
          synthVoice === 'yang_karmani'
            ? 'SANADYANTA_DHATU'
            : 'DHATU';
        const dhatuMorpheme = createPaninianMorpheme({ surfaceNfc: activeSynthInput, baseKind: activeDhatuKind });
        const synthParadigm = effectiveSynthActive
          ? synthesizeDhatuParadigm(activeSynthInput, synthGana, synthPada, synthVoice, {
              baseKind: activeDhatuKind,
              morpheme: dhatuMorpheme,
            })
          : null;
        const allSynthLakaras = synthParadigm
          ? [...synthParadigm.lakaras, ...(synthParadigm.extendedLakaras ?? [])]
          : [];
        const activeSynthLakara = allSynthLakaras[synthLakaraIdx] ?? allSynthLakaras[0];
        const allSynthKrdantas = synthParadigm
          ? [...synthParadigm.krdantas, ...(synthParadigm.extendedKrdantas ?? [])]
          : [];

        return (
          <div
            role="tabpanel"
            id="studio-panel-dhatu"
            aria-labelledby="studio-tab-dhatu"
            className="space-y-6"
          >
            {/* 10-Gana Learning & Curriculum Strip */}
            <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 stroke-[1.5] text-textSecondary" aria-hidden="true" />
                  <h3 className="text-sm font-medium text-textPrimary">
                    Learn the 10 Dhātu Gaṇas (दशगणाः) &amp; Vikaraṇa Rules
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDhatuSynthOpen(false);
                      setInspectedDhatuCell(null);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      !effectiveSynthActive
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    Dhātupāṭha Reference
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedDhatu && !dhatuSynthOpen) {
                        setSynthRoot(selectedDhatu.dn);
                        const gCode = (selectedDhatu.g as DhatuGanaCode) || '01';
                        if (DHATU_GANA_CURRICULUM.some((g) => g.code === gCode)) setSynthGana(gCode);
                        setSynthPada(selectedDhatu.pada === 'A' ? 'A' : 'P');
                      }
                      setDhatuSynthOpen(true);
                      setInspectedDhatuCell(null);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      effectiveSynthActive
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    Sūtra Synthesizer (Any Root)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DHATU_GANA_CURRICULUM.map((lesson) => {
                  const isActive = activeGanaLesson.code === lesson.code;
                  return (
                    <button
                      key={lesson.code}
                      type="button"
                      onClick={() => {
                        // Clear stale query (e.g. "भू" from 01 Bhvādi) so the newly selected Gaṇa loads its own roots.
                        setDhatuQuery('');
                        setDhatuGana(lesson.code);
                        setSynthGana(lesson.code);
                        setSynthRoot(lesson.sampleRoots[0]!.root);
                        setSynthPada(lesson.sampleRoots[0]!.pada);
                        setSynthVoice('kartari');
                        setSelectedLakaraIdx(0);
                        setSynthLakaraIdx(0);
                        setInspectedDhatuCell(null);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                        isActive
                          ? 'bg-accent text-on-accent'
                          : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {lesson.code} {formatOut(lesson.sanskritName)}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-textPrimary">
                      {activeGanaLesson.code} {formatOut(activeGanaLesson.sanskritName)} ({activeGanaLesson.translitName})
                    </span>
                    <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 text-textSecondary font-devanagari">
                      विकरण: {formatOut(activeGanaLesson.vikarana)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openSutraById(activeGanaLesson.sutraId)}
                      className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-accent hover:border-accent"
                    >
                      {activeGanaLesson.sutraId} · {formatOut(activeGanaLesson.sutraText)}
                    </button>
                  </div>
                </div>
                <p className="text-textSecondary leading-relaxed">{activeGanaLesson.ruleSummary}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-textMuted">Try lesson roots:</span>
                  {activeGanaLesson.sampleRoots.map((sr) => (
                    <button
                      key={`${activeGanaLesson.code}-${sr.root}`}
                      type="button"
                      onClick={() => {
                        setSynthGana(activeGanaLesson.code);
                        setSynthRoot(sr.root);
                        setSynthPada(sr.pada);
                        setSynthVoice('kartari');
                        setDhatuSynthOpen(true);
                        setInspectedDhatuCell(null);
                      }}
                      className="rounded border border-border-subtle bg-surface px-2 py-1 font-devanagari text-textPrimary hover:border-accent"
                    >
                      {formatOut(sr.root)} <span className="font-sans text-textMuted">({sr.meaning})</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-textPrimary">
                    Dhātupāṭha Index
                  </h3>
                  <span className="text-xs text-textMuted tabular-nums">
                    {dhatuGana === 'ALL' && !dhatuQuery.trim()
                      ? '2,259 roots'
                      : `${dhatuHits.length}${dhatuHits.length >= 80 ? '+' : ''} shown`}
                  </span>
                </div>
                <input
                  id="studio-dhatu-filter"
                  name="studio-dhatu-filter"
                  type="text"
                  aria-label="Search dhatu root"
                  value={dhatuQuery}
                  onChange={(e) => setDhatuQuery(e.target.value)}
                  placeholder="Search root, artha, or code (01.0001)"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                />
                <select
                  id="studio-dhatu-gana-filter"
                  name="studio-dhatu-gana-filter"
                  aria-label="Filter by Gana"
                  value={dhatuGana}
                  onChange={(e) => {
                    const nextGana = e.target.value;
                    setDhatuQuery('');
                    setDhatuGana(nextGana);
                    if (nextGana !== 'ALL') {
                      const lesson = DHATU_GANA_CURRICULUM.find((g) => g.code === nextGana);
                      if (lesson) {
                        setSynthGana(lesson.code);
                        setSynthRoot(lesson.sampleRoots[0]!.root);
                        setSynthPada(lesson.sampleRoots[0]!.pada);
                      }
                    }
                    setInspectedDhatuCell(null);
                  }}
                  className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
                >
                  {GANA_NAMES.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.name}
                    </option>
                  ))}
                </select>

                {dhatuHits.length === 0 ? (
                  <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-2 text-xs text-textSecondary">
                    <p>No Dhātupāṭha root matched &ldquo;{dhatuQuery}&rdquo; in this Gaṇa.</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setDhatuQuery('')}
                        className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 font-medium text-textPrimary hover:border-accent transition-colors"
                      >
                        Show all roots in Gaṇa
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSynthRoot(dhatuQuery.trim() || activeGanaLesson.sampleRoots[0]!.root);
                          setDhatuSynthOpen(true);
                          setInspectedDhatuCell(null);
                        }}
                        className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 font-medium text-accent hover:border-accent transition-colors"
                      >
                        Synthesize &ldquo;{dhatuQuery.trim()}&rdquo;
                      </button>
                    </div>
                  </div>
                ) : (
                  <ul className="max-h-96 overflow-y-auto divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas">
                    {dhatuHits.map((d) => (
                      <li key={d.c}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDhatu(d);
                            setDhatuSynthOpen(false);
                          }}
                          className={`w-full px-3 py-2.5 text-left transition-colors ${
                            !effectiveSynthActive && selectedDhatu?.c === d.c ? 'bg-surface text-accent' : 'hover:bg-surface/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-devanagari text-sm font-medium text-textPrimary">
                              {formatOut(d.dn)}
                            </span>
                            <span className="text-xs text-textMuted">
                              {(GANA_NAMES.find((g) => g.code === d.g)?.name ?? d.g).replace(/^\d+\s+/, '')}
                            </span>
                          </div>
                          <div className="text-xs text-textSecondary truncate">{formatOut(d.an)}</div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div id="dhatu-paradigm-view" className="lg:col-span-2 space-y-4">
                {effectiveSynthActive && synthParadigm ? (
                  <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                            {formatOut(synthParadigm.root)}
                          </h4>
                          <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs font-medium text-accent">
                            {formatOut(synthParadigm.gana.sanskritName)} ({synthParadigm.gana.translitName})
                          </span>
                          <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs font-devanagari text-textSecondary">
                            अङ्ग: {formatOut(synthParadigm.angaDisplay)}
                          </span>
                        </div>
                        <p className="text-xs text-textSecondary">
                          First-principles Aṣṭādhyāyī Tiṅanta &amp; Kṛdanta synthesizer. Click any cell to inspect step-by-step sūtras.
                        </p>
                      </div>
                    </div>

                    {/* Controls for custom root, Gana, Pada, Voice */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                      <label htmlFor="studio-synth-root" className="space-y-1 text-xs">
                        <span className="font-medium text-textMuted">Custom Dhātu (Devanagari / IAST)</span>
                        <input
                          id="studio-synth-root"
                          name="studio-synth-root"
                          type="text"
                          value={activeSynthInput}
                          onChange={(e) => {
                            setSynthRoot(e.target.value);
                            if (!dhatuSynthOpen) setDhatuSynthOpen(true);
                            setInspectedDhatuCell(null);
                          }}
                          placeholder="e.g. पठ्, खेल, भू, paṭh"
                          className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-sm text-textPrimary focus:border-accent focus:outline-none"
                        />
                      </label>

                      <label htmlFor="studio-synth-gana" className="space-y-1 text-xs">
                        <span className="font-medium text-textMuted">Gaṇa (Class)</span>
                        <select
                          id="studio-synth-gana"
                          name="studio-synth-gana"
                          value={synthGana}
                          onChange={(e) => {
                            setSynthGana(e.target.value as DhatuGanaCode);
                            setInspectedDhatuCell(null);
                          }}
                          className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
                        >
                          {DHATU_GANA_CURRICULUM.map((g) => (
                            <option key={g.code} value={g.code}>
                              {g.code} {g.sanskritName} ({g.translitName})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label htmlFor="studio-synth-voice" className="space-y-1 text-xs">
                        <span className="font-medium text-textMuted">Voice / Sanādi Prayoga</span>
                        <select
                          id="studio-synth-voice"
                          name="studio-synth-voice"
                          value={synthVoice}
                          onChange={(e) => {
                            setSynthVoice(e.target.value as DhatuSynthVoice);
                            setInspectedDhatuCell(null);
                          }}
                          className="h-9 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
                        >
                          <option value="kartari">कर्तरि (Active)</option>
                          <option value="karmani">कर्मणि (Passive · यक् 3.1.67)</option>
                          <option value="nich_kartari">णिच् (Causative · 3.1.26)</option>
                          <option value="san_kartari">सन् (Desiderative · 3.1.7)</option>
                          <option value="yang_karmani">यङ् (Intensive · 3.1.22)</option>
                          <option value="yangluk_kartari">यङ्लुक् (Intensive Luk · 2.4.74)</option>
                        </select>
                      </label>

                      <div className="space-y-1 text-xs">
                        <span className="block font-medium text-textMuted">Pada</span>
                        <div className="flex gap-1.5 h-9 items-center">
                          {(['P', 'A'] as const).map((pv) => (
                            <button
                              key={pv}
                              type="button"
                              disabled={(synthVoice === 'karmani' || synthVoice === 'yang_karmani') && pv === 'P'}
                              onClick={() => {
                                setSynthPada(pv);
                                setInspectedDhatuCell(null);
                              }}
                              className={`flex-1 h-9 rounded-lg px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                                synthParadigm.pada === pv
                                  ? 'bg-accent text-on-accent'
                                  : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                              }`}
                            >
                              {pv === 'P' ? 'परस्मै' : 'आत्मने'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Upasarga & Gati Prefix Selector */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label htmlFor="studio-synth-upasarga" className="font-medium text-textMuted">
                        Upasarga / Gati (उपसर्ग-गति):
                      </label>
                      <select
                        id="studio-synth-upasarga"
                        name="studio-synth-upasarga"
                        value={synthUpasarga}
                        onChange={(e) => {
                          setSynthUpasarga(e.target.value);
                          setInspectedDhatuCell(null);
                        }}
                        className="h-8 rounded-md border border-border-subtle bg-canvas px-2.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
                      >
                        <option value="NONE">None (केवल धातुः)</option>
                        {UPASARGA_GATI_PREFIXES.map((u) => (
                          <option key={u.prefix} value={u.prefix}>
                            {u.prefix} ({u.kind} · {u.meaning})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 8 Lakara tabs (5 Core + लुट्, लृङ्, आशीर्लिङ्) */}
                    <div className="flex flex-wrap gap-1.5">
                      {allSynthLakaras.map((lk, idx) => (
                        <button
                          key={lk.id}
                          type="button"
                          onClick={() => {
                            setSynthLakaraIdx(idx);
                            setInspectedDhatuCell(null);
                          }}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            synthLakaraIdx === idx
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          {formatOut(lk.label)} ({lk.english})
                        </button>
                      ))}
                    </div>

                    {/* Interactive 3x3 synthesized grid */}
                    {activeSynthLakara && (
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`${synthParadigm.root} synthesized conjugation table`}
                        className="overflow-x-auto rounded-lg border border-border-subtle"
                      >
                        <table className="min-w-max w-full text-left border-separate border-spacing-0 text-sm tabular-nums">
                          <caption className="sr-only">
                            {synthParadigm.root} {activeSynthLakara.label} synthesized conjugation across 3 purushas and 3 vachanas
                          </caption>
                          <thead>
                            <tr className="bg-subtle text-xs text-textMuted">
                              <th
                                scope="col"
                                className="sticky left-0 z-20 bg-subtle py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle"
                              >
                                पुरुष
                              </th>
                              {VACHANA_NAMES.map((v) => (
                                <th key={v} scope="col" className="py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle">
                                  {v}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {PURUSHA_NAMES.map((pName, rIdx) => (
                              <tr key={pName} className="hover:bg-canvas/70 transition-colors">
                                <th
                                  scope="row"
                                  className="sticky left-0 z-10 bg-surface py-2.5 px-3 text-xs font-medium text-textSecondary whitespace-nowrap border-b border-border-subtle"
                                >
                                  {pName}
                                </th>
                                {activeSynthLakara.rows[rIdx]!.map((cell, cIdx) => {
                                  const prefixed =
                                    synthUpasarga !== 'NONE'
                                      ? prefixVerbWithUpasargaOrGati(synthUpasarga, cell.surface)
                                      : null;
                                  const displaySurface = prefixed ? prefixed.surface : cell.surface;
                                  const effectiveCell: DhatuSynthCell = prefixed
                                    ? {
                                        ...cell,
                                        surface: prefixed.surface,
                                        steps: [
                                          ...cell.steps,
                                          { stage: `${synthUpasarga} + ${cell.surface} → ${prefixed.surface}`, sutras: prefixed.sutras },
                                        ],
                                      }
                                    : cell;
                                  const isSelected =
                                    inspectedDhatuCell?.purushaIndex === effectiveCell.purushaIndex &&
                                    inspectedDhatuCell?.vachanaIndex === effectiveCell.vachanaIndex &&
                                    inspectedDhatuCell?.surface === effectiveCell.surface;
                                  return (
                                    <td key={cIdx} className="py-1.5 px-2 border-b border-border-subtle whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => setInspectedDhatuCell(effectiveCell)}
                                        className={`w-full rounded-md px-2 py-1 text-left font-devanagari whitespace-nowrap transition-colors ${
                                          isSelected
                                            ? 'bg-accent-soft text-accent font-medium'
                                            : 'text-textPrimary hover:bg-canvas'
                                        }`}
                                      >
                                        {formatOut(displaySurface)}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Cell-level Ashtadhyayi Prakriya Inspector */}
                    {inspectedDhatuCell && (
                      <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h5 className="text-xs font-medium text-textPrimary">
                            Sūtra Prakriyā for{' '}
                            <span className="font-devanagari text-sm text-accent">
                              {formatOut(inspectedDhatuCell.surface)}
                            </span>
                          </h5>
                          <span className="text-xs text-textMuted">
                            {PURUSHA_NAMES[inspectedDhatuCell.purushaIndex]} · {VACHANA_NAMES[inspectedDhatuCell.vachanaIndex]}
                          </span>
                        </div>
                        <ol className="space-y-2">
                          {inspectedDhatuCell.steps.map((st, i) => (
                            <li key={`${st.stage}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface px-3 py-2 text-xs">
                              <span className="font-devanagari text-textPrimary">
                                {i + 1}. {formatOut(st.stage)}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {st.sutras.map((sid) => (
                                  <button
                                    key={sid}
                                    type="button"
                                    onClick={() => openSutraById(sid)}
                                    className="rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-accent hover:border-accent"
                                  >
                                    {sid}
                                  </button>
                                ))}
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {/* Synthesized Krdantas (12 Pratyayas) */}
                    <div className="border-t border-border-subtle pt-4 space-y-2">
                      <h5 className="text-xs font-medium text-textMuted">
                        Synthesized Kṛdanta forms (कृदन्त रूपाणि · {allSynthKrdantas.length})
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                        {allSynthKrdantas.map((kr) => (
                          <div key={kr.pratyaya} className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-medium text-textMuted">{kr.pratyaya}</span>
                              <button
                                type="button"
                                onClick={() => openSutraById(kr.sutraId)}
                                className="font-mono text-accent hover:underline"
                              >
                                {kr.sutraId}
                              </button>
                            </div>
                            <div className="font-devanagari text-sm text-textPrimary">{formatOut(kr.form)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  selectedDhatu && (
              <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                        {formatOut(selectedDhatu.dn)}
                      </h4>
                      <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs text-accent">
                        {(GANA_NAMES.find((g) => g.code === selectedDhatu.g)?.name ?? selectedDhatu.g).replace(/^\d+\s+/, '')}
                      </span>
                      {(dhatuVoiceForms || selectedDhatu.pada) && (
                        <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs font-devanagari text-textSecondary">
                          {dhatuVoiceForms && dhatuVoiceForms.p.length > 0 && dhatuVoiceForms.a.length === 0
                            ? PADA_LABELS.P
                            : dhatuVoiceForms && dhatuVoiceForms.a.length > 0 && dhatuVoiceForms.p.length === 0
                              ? PADA_LABELS.A
                              : dhatuVoiceForms && dhatuVoiceForms.p.length > 0 && dhatuVoiceForms.a.length > 0
                                ? PADA_LABELS.U
                                : selectedDhatu.pada
                                  ? PADA_LABELS[selectedDhatu.pada]
                                  : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-textSecondary">
                      <span className="font-medium text-textPrimary">Dhātupāṭha Artha:</span> {selectedDhatu.an}
                    </p>
                    {selectedDhatu.mw && (
                      <p className="text-xs text-textSecondary">
                        <span className="font-medium text-textPrimary">Monier-Williams:</span> {selectedDhatu.mw}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSynthRoot(selectedDhatu.dn);
                        const gCode = (selectedDhatu.g as DhatuGanaCode) || '01';
                        if (DHATU_GANA_CURRICULUM.some((g) => g.code === gCode)) setSynthGana(gCode);
                        setSynthPada(selectedPadaView);
                        setSynthVoice(
                          selectedVoice === 'shuddha_karmani'
                            ? 'karmani'
                            : selectedVoice === 'nich_kartari'
                              ? 'nich_kartari'
                              : 'kartari',
                        );
                        setDhatuSynthOpen(true);
                        setInspectedDhatuCell(null);
                      }}
                      className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-accent hover:border-accent transition-colors"
                    >
                      Inspect Sūtra Prakriyā
                    </button>
                    <button
                      type="button"
                      aria-expanded={prayogasOpen}
                      onClick={() => setPrayogasOpen((prev) => !prev)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        prayogasOpen
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border-subtle bg-canvas text-textPrimary hover:border-border-strong'
                      }`}
                    >
                      {prayogasOpen ? 'Hide Prayogas' : 'Attested Prayogas'}
                    </button>
                    <button
                      type="button"
                      aria-expanded={candrikaOpen}
                      onClick={() => setCandrikaOpen((prev) => !prev)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        candrikaOpen
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border-subtle bg-canvas text-textPrimary hover:border-border-strong'
                      }`}
                    >
                      {candrikaOpen ? 'Hide Candrikā' : 'Upasarga & Verb Thesaurus'}
                    </button>
                  </div>
                </div>

                {/* Voice / Sanadi selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {DHATU_VOICE_OPTIONS.filter(
                      (vo) => !selectedDhatu.voices || selectedDhatu.voices.includes(vo.key),
                    ).map((vo) => (
                      <button
                        key={vo.key}
                        type="button"
                        onClick={() => setSelectedVoice(vo.key)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          selectedVoice === vo.key
                            ? 'bg-accent text-on-accent'
                            : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                        }`}
                      >
                        {vo.label}
                      </button>
                    ))}
                  </div>

                  {dhatuVoiceForms && dhatuVoiceForms.p.length > 0 && dhatuVoiceForms.a.length > 0 && (
                    <div className="flex gap-1 text-xs">
                      {(['P', 'A'] as const).map((pv) => (
                        <button
                          key={pv}
                          type="button"
                          onClick={() => setSelectedPadaView(pv)}
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                            selectedPadaView === pv
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          {pv === 'P' ? 'परस्मैपद' : 'आत्मनेपद'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lakara selector */}
                <div className="flex flex-wrap gap-1.5">
                  {LAKARA_LABELS.map((lk, idx) => (
                    <button
                      key={lk.label}
                      type="button"
                      onClick={() => setSelectedLakaraIdx(idx)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        selectedLakaraIdx === idx
                          ? 'bg-accent text-on-accent'
                          : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {lk.label} ({lk.english})
                    </button>
                  ))}
                </div>

                {/* 3x3 Conjugation grid (supports both Parasmaipada P & Atmanepada A) */}
                {(() => {
                  const activeRows =
                    selectedPadaView === 'A' && (dhatuVoiceForms?.a.length ?? 0) > 0
                      ? dhatuVoiceForms!.a
                      : (dhatuVoiceForms?.p.length ?? 0) > 0
                        ? dhatuVoiceForms!.p
                        : dhatuVoiceForms?.a ?? [];
                  const lakaraStr = activeRows[selectedLakaraIdx];
                  if (!lakaraStr) {
                    return (
                      <p className="text-xs text-textMuted">
                        No {selectedVoice.replace(/_/g, ' ')} paradigm recorded in Tiṅanta reference for this Lakāra.
                      </p>
                    );
                  }
                  const cells = lakaraStr.split(';');
                  return (
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label={`${selectedDhatu.dn} conjugation table`}
                      className="overflow-x-auto rounded-lg border border-border-subtle"
                    >
                      <table className="min-w-max w-full text-left border-separate border-spacing-0 text-sm tabular-nums">
                        <caption className="sr-only">
                          {selectedDhatu.dn} conjugation forms across 3 purushas and 3 vachanas
                        </caption>
                        <thead>
                          <tr className="bg-subtle text-xs text-textMuted">
                            <th
                              scope="col"
                              className="sticky left-0 z-20 bg-subtle py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle"
                            >
                              पुरुष
                            </th>
                            {VACHANA_NAMES.map((v) => (
                              <th key={v} scope="col" className="py-2.5 px-3 font-medium whitespace-nowrap border-b border-border-subtle">
                                {v}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {PURUSHA_NAMES.map((pName, rIdx) => (
                            <tr key={pName} className="hover:bg-canvas/70 transition-colors">
                              <th
                                scope="row"
                                className="sticky left-0 z-10 bg-surface py-2.5 px-3 text-xs font-medium text-textSecondary whitespace-nowrap border-b border-border-subtle"
                              >
                                {pName}
                              </th>
                              {[0, 1, 2].map((cIdx) => (
                                <td key={cIdx} className="py-2.5 px-3 font-devanagari whitespace-nowrap text-textPrimary border-b border-border-subtle">
                                  {formatOut(cells[rIdx * 3 + cIdx] || '—')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Attested Classical & Epic Prayogas */}
                {prayogasOpen && (
                  <div className="border-t border-border-subtle pt-4 space-y-2">
                    <h5 className="text-xs font-medium text-textMuted tabular-nums">
                      Attested corpus prayogas ({dhatuPrayogas.length})
                    </h5>
                    {dhatuPrayogas.length === 0 ? (
                      <p className="text-xs text-textMuted">No indexed literary prayogas recorded for this dhātu.</p>
                    ) : (
                      <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-60 overflow-y-auto text-xs">
                        {dhatuPrayogas.slice(0, 24).map((p, idx) => (
                          <li key={`${p.formKey}-${idx}`} className="p-3 space-y-0.5">
                            <div className="text-xs font-medium text-textMuted">
                              <span className="font-devanagari text-textSecondary">
                                {formatOut(p.formKey.split('_').pop() || '')}
                              </span>{' '}
                              · {formatOut(p.book)}
                            </div>
                            <div className="font-devanagari text-textPrimary">{formatOut(p.text)}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Krdanta forms */}
                {dhatuVoiceForms && Object.keys(dhatuVoiceForms.krut).length > 0 && (
                  <div className="border-t border-border-subtle pt-4 space-y-2">
                    <h5 className="text-xs font-medium text-textMuted">
                      Kṛdanta forms (कृदन्त रूपाणि)
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                      {Object.entries(dhatuVoiceForms.krut).map(([pratyaya, forms]) => (
                        <div key={pratyaya} className="rounded-lg border border-border-subtle bg-canvas p-3">
                          <div className="font-medium text-textMuted">{pratyaya}</div>
                          <div className="mt-1 font-devanagari text-sm text-textPrimary">
                            {formatOut(forms.replace(/,(?=\S)/g, ', '))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {candrikaOpen && (
              <CandrikaReferenceView
                formatOut={formatOut}
                onSelectDhatuCode={(code) => {
                  setDhatuGana('ALL');
                  setDhatuQuery(code);
                  setDhatuSynthOpen(false);
                  document.getElementById('dhatu-paradigm-view')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* MODE 3: Complete Ashtadhyayi Tree & Fundamentals Knowledge Tree */}
      {mode === 'sutra' && (
        <AshtadhyayiTreeExplorer
          formatOut={formatOut}
          selectedSutraId={selectedSutraId}
          onSelectSutraId={setSelectedSutraId}
          onJumpToMode={(targetMode) => setMode(targetMode)}
        />
      )}

      {/* MODE 4: Sandhi Joiner/Splitter & Karaka Helper */}
      {mode === 'sandhi' && (
        <div
          role="tabpanel"
          id="studio-panel-sandhi"
          aria-labelledby="studio-tab-sandhi"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Sandhi Joiner */}
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-textPrimary">
                  Sandhi Synthesizer (सन्धि-यन्त्रम्)
                </h3>
                <p className="text-xs text-textSecondary">
                  Combine any two words across अच् (Vowel), हल् (Consonant), विसर्ग, and प्रगृह्य Sandhi with step-by-step Aṣṭādhyāyī rules.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sandhi-w1" className="text-xs text-textMuted">First word (पूर्वपद · Deva / IAST)</label>
                  <input
                    id="sandhi-w1"
                    name="sandhi-w1"
                    type="text"
                    value={joinW1}
                    onChange={(e) => setJoinW1(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sandhi-w2" className="text-xs text-textMuted">Second word (उत्तरपद · Deva / IAST)</label>
                  <input
                    id="sandhi-w2"
                    name="sandhi-w2"
                    type="text"
                    value={joinW2}
                    onChange={(e) => setJoinW2(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['इति', 'अत्र'],
                  ['विद्या', 'आलयः'],
                  ['महा', 'ऋषिः'],
                  ['तथा', 'एव'],
                  ['उत्', 'हारः'],
                  ['तत्', 'शिवः'],
                  ['निः', 'रोगः'],
                  ['नमः', 'ते'],
                  ['रामः', 'अयम्'],
                  ['हरी', 'एतौ'],
                ].map(([a, b]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setJoinW1(a!);
                      setJoinW2(b!);
                    }}
                    className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary transition-colors"
                  >
                    {a} + {b}
                  </button>
                ))}
              </div>
              <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-textMuted">
                  <span>Synthesized Sandhi ({joinOutcome.category})</span>
                  {joinOutcome.variants.length > 0 && (
                    <span className="font-devanagari text-textSecondary">
                      वा / Alternate: {joinOutcome.variants.map((v) => formatOut(v)).join(', ')}
                    </span>
                  )}
                </div>
                <div className="font-devanagari text-2xl font-semibold text-accent">
                  {formatOut(joinOutcome.joined)}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-textPrimary">
                  {(() => {
                    const matched = joinOutcome.sutraRef.match(/[1-8]\.[1-4]\.[1-9][0-9]{0,2}/)?.[0];
                    return matched ? (
                      <button
                        type="button"
                        onClick={() => openSutraById(matched)}
                        className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-accent hover:border-accent transition-colors"
                      >
                        {joinOutcome.sutraRef}
                      </button>
                    ) : (
                      <span>{joinOutcome.sutraRef}</span>
                    );
                  })()}
                  <span>— {joinOutcome.sutraText}</span>
                </div>
                <p className="text-xs text-textSecondary">{joinOutcome.explanation}</p>
                {joinOutcome.steps.length > 0 && (
                  <ol className="flex flex-wrap items-center gap-1.5 pt-1">
                    {joinOutcome.steps.map((st, idx) => (
                      <li
                        key={`${st.stage}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-surface px-2 py-1 text-xs"
                      >
                        <span className="font-devanagari text-textPrimary">{formatOut(st.stage)}</span>
                        {st.sutras.map((sid) => (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => openSutraById(sid)}
                            className="font-mono text-accent hover:underline"
                          >
                            {sid}
                          </button>
                        ))}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            {/* Sandhi Splitter */}
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-textPrimary">
                  Sandhi Splitter (सन्धि-विच्छेदकः)
                </h3>
                <p className="text-xs text-textSecondary">
                  Break a joined Sanskrit word into candidate pads verified against attested core padanta/stem tables.
                </p>
              </div>
              <input
                id="sandhi-split-input"
                name="sandhi-split-input"
                type="text"
                aria-label="Compound or sandhi word to split"
                value={splitQuery}
                onChange={(e) => setSplitQuery(e.target.value)}
                placeholder="Enter word to split (तथैव, इत्यत्र)"
                className="h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3.5 font-devanagari text-base text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {['तथैव', 'इत्यत्र', 'रामोऽयम्', 'देवालयः', 'वागीशः'].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSplitQuery(w)}
                    className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary transition-colors"
                  >
                    {w}
                  </button>
                ))}
              </div>
              {splitCandidates.length === 0 ? (
                <p className="text-xs text-textMuted">No reversible Sandhi split found for this token.</p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-72 overflow-y-auto">
                  {splitCandidates.map((cand, idx) => (
                    <li
                      key={`${cand.left}-${cand.right}-${idx}`}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-devanagari text-base font-medium text-textPrimary">
                          {formatOut(cand.left)} + {formatOut(cand.right)}
                        </span>
                        <div className="text-textSecondary flex flex-wrap items-center gap-1.5">
                          {(() => {
                            const matched = cand.sutraRef.match(/[1-8]\.[1-4]\.[1-9][0-9]{0,2}/)?.[0];
                            return matched ? (
                              <button
                                type="button"
                                onClick={() => openSutraById(matched)}
                                className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-accent hover:border-accent transition-colors"
                              >
                                {cand.sutraRef}
                              </button>
                            ) : (
                              <span>{cand.sutraRef}</span>
                            );
                          })()}
                          <span>· {cand.ruleName}</span>
                        </div>
                      </div>
                      {cand.attestedBoth && (
                        <span className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 text-xs text-accent">
                          Attested pads
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Interactive Aṣṭādhyāyī Samāsa Generator (समास-निर्माण-यन्त्रम्) */}
          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-textPrimary">
                  Aṣṭādhyāyī Samāsa Generator (समास-निर्माण-यन्त्रम्)
                </h3>
                <p className="text-xs text-textSecondary">
                  Synthesize compounds across all 6 Pāṇinian Samāsa classes (2.1–2.2) with सुप्-लुक् (2.4.71), न-लोप (8.2.7), आन्महतः (6.3.46), पुंवद्भाव (6.3.34), and internal Sandhi.
                </p>
              </div>
              <span className="rounded border border-border-subtle bg-canvas px-2.5 py-1 font-mono text-xs text-textMuted">
                {samasaOutcome.outputMorpheme.baseKind} · 1.2.46
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SAMASA_CATALOG.map((info) => {
                const active = samasaType === info.id;
                return (
                  <button
                    key={info.id}
                    type="button"
                    onClick={() => {
                      setSamasaType(info.id);
                      if (info.id === 'dvandva') setSamasaSubType('itaretara');
                      else setSamasaSubType('standard');
                    }}
                    className={`rounded-md px-3 py-1.5 font-devanagari text-xs font-medium transition-colors ${
                      active
                        ? 'bg-accent text-on-accent'
                        : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    {info.sanskritName} ({info.headingSutraId})
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor="samasa-purva-input" className="text-xs text-textMuted">
                  Pūrvapada (पूर्वपद)
                </label>
                <input
                  id="samasa-purva-input"
                  name="samasa-purva-input"
                  type="text"
                  value={samasaPurva}
                  onChange={(e) => setSamasaPurva(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="samasa-uttara-input" className="text-xs text-textMuted">
                  Uttarapada (उत्तरपद)
                </label>
                <input
                  id="samasa-uttara-input"
                  name="samasa-uttara-input"
                  type="text"
                  value={samasaUttara}
                  onChange={(e) => setSamasaUttara(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="samasa-subtype-select" className="text-xs text-textMuted">
                  Sub-Rule (उपभेद)
                </label>
                <select
                  id="samasa-subtype-select"
                  name="samasa-subtype-select"
                  value={samasaSubType}
                  onChange={(e) => setSamasaSubType(e.target.value as SamasaSubTypeId)}
                  className="mt-1 h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3 text-xs text-textPrimary focus:border-accent focus:outline-none"
                >
                  <option value="standard">Standard ({samasaOutcome.samasaType.sanskritName})</option>
                  <option value="nanj">नञ्-तत्पुरुषः (2.2.6 / 6.3.73–74)</option>
                  <option value="itaretara">इतरेतर-द्वन्द्वः (2.2.29)</option>
                  <option value="samahara">समाहार-द्वन्द्वः (2.4.2)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['राजपुरुषः', 'tatpurusha', 'standard', 'राज्ञः', 'पुरुषः'],
                  ['अनश्वः (नञ्)', 'tatpurusha', 'nanj', 'न', 'अश्वः'],
                  ['महादेवः', 'karmadharaya', 'standard', 'महत्', 'देवः'],
                  ['नीलोत्पलम्', 'karmadharaya', 'standard', 'नीलम्', 'उत्पल'],
                  ['त्रिलोकम्', 'dvigu', 'standard', 'त्रि', 'लोक'],
                  ['रामलक्ष्मणौ', 'dvandva', 'itaretara', 'रामः', 'लक्ष्मणः'],
                  ['पीताम्बरः', 'bahuvrihi', 'standard', 'पीत', 'अम्बर'],
                  ['उपकृष्णम्', 'avyayibhava', 'standard', 'उप', 'कृष्ण'],
                  ['निर्मक्षिकम्', 'avyayibhava', 'standard', 'निः', 'मक्षिक'],
                ] as const
              ).map(([label, sType, sub, p, u]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setSamasaType(sType);
                    setSamasaSubType(sub);
                    setSamasaPurva(p);
                    setSamasaUttara(u);
                  }}
                  className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-xs text-textMuted">Samasta Pada (समस्तपदम्)</div>
                  <div className="font-devanagari text-2xl font-semibold text-accent">
                    {formatOut(samasaOutcome.samastaPada)}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-textMuted">Laukika Vigraha</div>
                  <div className="font-devanagari text-sm text-textPrimary">
                    {formatOut(samasaOutcome.laukikaVigraha)}
                  </div>
                </div>
              </div>

              <div className="text-xs text-textSecondary">
                <span className="font-medium text-textPrimary">Governing Sūtra:</span>{' '}
                <button
                  type="button"
                  onClick={() => openSutraById(samasaOutcome.samasaType.headingSutraId)}
                  className="font-mono text-accent hover:underline"
                >
                  {samasaOutcome.samasaType.headingSutraId}
                </button>{' '}
                — {samasaOutcome.samasaType.headingSutraText} ·{' '}
                <span className="font-devanagari">{formatOut(samasaOutcome.samasaType.semanticFormula)}</span>
              </div>

              <ol className="space-y-1.5">
                {samasaOutcome.steps.map((st, idx) => (
                  <li
                    key={`${st.stage}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs"
                  >
                    <span className="font-devanagari text-textPrimary">
                      {idx + 1}. {formatOut(st.stage)}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {st.sutras.map((sid) => (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => openSutraById(sid)}
                          className="rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-accent hover:border-accent"
                        >
                          {sid}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Karaka & Vibhakti Helper */}
          <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 stroke-[1.5] text-textMuted" />
              <h3 className="text-base font-medium text-textPrimary">
                Kāraka &amp; Vibhakti Helper (“किस विभक्ति का प्रयोग करें?”)
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {KARAKA_GUIDES.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setSelectedKarakaId(k.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedKarakaId === k.id
                      ? 'bg-accent text-on-accent'
                      : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                  }`}
                >
                  {k.hindiCue}
                </button>
              ))}
            </div>
            {(() => {
              const guide = KARAKA_GUIDES.find((k) => k.id === selectedKarakaId) ?? KARAKA_GUIDES[0]!;
              return (
                <div className="rounded-lg border border-border-subtle bg-canvas p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-accent">{guide.vibhakti}</div>
                    <div className="text-textPrimary font-medium">{guide.karaka}</div>
                    <div className="text-textSecondary">Cue: {guide.hindiCue} · {guide.englishCue}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="font-mono text-textMuted">{guide.sutraRef} — {guide.sutraText}</div>
                    <div className="font-devanagari text-base text-textPrimary">{formatOut(guide.exampleSanskrit)}</div>
                    <div className="text-textSecondary">{guide.exampleGloss}</div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODE 5: Pratyahara Lab, Shiksha & Daily Micro-Quiz */}
      {mode === 'pratyahara' && (
        <div
          role="tabpanel"
          id="studio-panel-pratyahara"
          aria-labelledby="studio-tab-pratyahara"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Pratyahara Resolver */}
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-textPrimary">
                  Pratyāhāra &amp; Māheśvara Sūtra Lab (1.1.71)
                </h3>
                <p className="text-xs text-textSecondary">
                  Expand any Pratyāhāra (अच्, हल्, अण्, इक्, यण्, जश्, खर्) with automatic dual-णकार disambiguation.
                </p>
              </div>
              <input
                id="pratyahara-query-input"
                name="pratyahara-query-input"
                type="text"
                aria-label="Pratyahara query"
                value={pratyaharaQuery}
                onChange={(e) => setPratyaharaQuery(e.target.value)}
                placeholder="Enter pratyāhāra (अच्, अण्, ac, jash)"
                className="h-10 w-full rounded-lg border border-border-subtle bg-canvas px-3.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {COMMON_PRATYAHARAS.map((p) => (
                  <button
                    key={p.devanagari}
                    type="button"
                    onClick={() => setPratyaharaQuery(p.devanagari)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      pratyaharaResolution?.query === p.devanagari
                        ? 'bg-accent text-on-accent'
                        : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                    }`}
                  >
                    {p.devanagari}
                  </button>
                ))}
              </div>

              {pratyaharaResolution ? (
                <div className="space-y-3">
                  {[pratyaharaResolution.primary, pratyaharaResolution.alternate]
                    .filter((item): item is NonNullable<typeof item> => item !== null)
                    .map((interp) => (
                      <div key={interp.name} className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-devanagari text-lg font-semibold text-accent">{interp.name}</span>
                          <span className="text-xs text-textMuted tabular-nums">
                            {interp.phonemes.length} phonemes (Sutra {interp.startSutraIndex}–{interp.endSutraIndex})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {interp.phonemes.map((ph, idx) => (
                            <span
                              key={`${ph}-${idx}`}
                              className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-devanagari text-sm text-textPrimary"
                            >
                              {formatOut(ph)} <span className="text-xs text-textMuted">{interp.iastPhonemes[idx]}</span>
                            </span>
                          ))}
                        </div>
                        {interp.disambiguationNote && (
                          <p className="text-xs text-textSecondary">{interp.disambiguationNote}</p>
                        )}
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-xs text-textMuted">
                  Enter a valid Pratyāhāra token ending in an it-consonant (e.g. अच्, हल्, यण्).
                </p>
              )}
            </div>

            {/* 14 Maheshvara Sutra Interactive Classroom + 2-Click Builder */}
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-medium text-textPrimary">
                  14 Māheśvara Sūtrāṇi &amp; 2-Click Builder
                </h3>
                {builderStartPhoneme ? (
                  <span className="rounded-md border border-accent bg-accent-soft px-2 py-0.5 text-xs text-accent">
                    Start: {formatOut(builderStartPhoneme)} — click any इत् marker to close Pratyāhāra
                  </span>
                ) : (
                  <span className="text-xs text-textMuted">
                    Click a phoneme + an इत् marker to build any Pratyāhāra
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MAHESVARA_SUTRAS.map((ms) => {
                  const inSpan =
                    pratyaharaResolution &&
                    ms.index >= pratyaharaResolution.primary.startSutraIndex &&
                    ms.index <= pratyaharaResolution.primary.endSutraIndex;
                  const isSelected = selectedMaheshvaraId === String(ms.index);
                  return (
                    <div
                      key={ms.index}
                      className={`rounded-lg border p-2.5 text-left transition-colors space-y-1.5 ${
                        isSelected
                          ? 'border-accent bg-canvas'
                          : inSpan
                            ? 'border-border-strong bg-canvas/80'
                            : 'border-border-subtle bg-canvas/40 hover:border-border-strong'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedMaheshvaraId(String(ms.index))}
                        className="flex w-full items-center justify-between text-xs text-textMuted hover:text-textPrimary tabular-nums"
                      >
                        <span>{ms.index}. {formatOut(ms.sutra)}</span>
                        <span>{ms.iastLabel}</span>
                      </button>
                      <div className="flex flex-wrap items-center gap-1">
                        {ms.phonemes.map((ph) => {
                          const isStart = builderStartPhoneme === ph;
                          return (
                            <button
                              key={`${ms.index}-${ph}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMaheshvaraId(String(ms.index));
                                setBuilderStartPhoneme(ph);
                              }}
                              className={`rounded px-1.5 py-0.5 font-devanagari text-sm transition-colors ${
                                isStart
                                  ? 'bg-accent text-on-accent font-medium'
                                  : 'bg-surface border border-border-subtle text-textPrimary hover:border-accent'
                              }`}
                            >
                              {formatOut(ph)}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          title={`Click to close with इत् ${ms.itMarker}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMaheshvaraId(String(ms.index));
                            if (builderStartPhoneme) {
                              setPratyaharaQuery(`${builderStartPhoneme}${ms.itMarker}`);
                              setBuilderStartPhoneme(null);
                            }
                          }}
                          className="rounded px-1.5 py-0.5 font-devanagari text-xs border border-border-strong bg-subtle/60 text-accent font-medium hover:border-accent"
                        >
                          {formatOut(ms.itMarker)} (इत्)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {extData && (() => {
                const detail = extData.maheshvara_sutras.find((m) => m.id === selectedMaheshvaraId);
                if (!detail) return null;
                return (
                  <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-textPrimary tabular-nums">
                        Sūtra {detail.id}: {formatOut(detail.sutra)}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMaheshvaraTab('vyakhya')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            maheshvaraTab === 'vyakhya'
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          Vyākhyā &amp; Śāstracarcā
                        </button>
                        <button
                          type="button"
                          onClick={() => setMaheshvaraTab('kashika')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            maheshvaraTab === 'kashika'
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          Kāśikā
                        </button>
                      </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                      <SanskritRichText
                        text={maheshvaraTab === 'vyakhya' && detail.vyakhya ? detail.vyakhya : detail.kashika}
                        formatOut={formatOut}
                        onSelectSutra={openSutraById}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Interactive Uccaranasthana (Articulation) & Sandhi Bridge */}
          {(() => {
            const activeSthana =
              STHANA_PRAYATNA_GUIDES.find((st) => st.id === selectedSthanaId) ?? STHANA_PRAYATNA_GUIDES[0]!;
            return (
              <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-medium text-textPrimary">
                      Uccāraṇasthānāni (उच्चारणस्थानानि) &amp; Phonetics Lab
                    </h3>
                    <p className="text-xs text-textSecondary">
                      Explore how Pāṇinīya Śikṣā places of articulation drive Sandhi, Yaṇ, Guṇa, and Ṇatva rules.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openSutraById(activeSthana.sutraRef)}
                    className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-mono text-xs text-accent hover:border-accent"
                  >
                    Open Sūtra {activeSthana.sutraRef}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {STHANA_PRAYATNA_GUIDES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedSthanaId(st.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        selectedSthanaId === st.id
                          ? 'bg-accent text-on-accent'
                          : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {formatOut(st.place)}
                    </button>
                  ))}
                </div>

                <div className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-devanagari text-base font-medium text-textPrimary">
                      {formatOut(activeSthana.mnemonic)}
                    </span>
                    <span className="text-xs text-textMuted">{activeSthana.letters.length} core phonemes</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeSthana.letters.map((ch) => (
                      <span
                        key={ch}
                        className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 font-devanagari text-sm font-medium text-textPrimary"
                      >
                        {formatOut(ch)}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-textSecondary leading-relaxed">{activeSthana.sandhiInsight}</p>
                </div>
              </div>
            );
          })()}

          {/* Daily 3-Question Panini Micro-Quiz + 60 Shiksha Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-textPrimary">
                  Daily Pāṇini Practice
                </h3>
                <p className="text-xs text-textSecondary">
                  Deterministic daily warm-up across Pratyāhāra, Kāraka, and Sandhi.
                </p>
              </div>
              <div className="space-y-3">
                {dailyQuiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const answered = chosen !== undefined;
                  return (
                    <div key={q.id} className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-2 text-xs">
                      <div className="font-medium text-textPrimary">
                        {qIdx + 1}. {q.prompt}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === q.correctIndex;
                          const isChosen = chosen === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={`rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                                !answered
                                  ? 'border-border-subtle bg-surface hover:border-border-strong'
                                  : isCorrect
                                    ? 'border-accent bg-accent-soft font-medium text-accent'
                                    : isChosen
                                      ? 'border-border-strong bg-surface text-textMuted line-through'
                                      : 'border-border-subtle bg-surface text-textMuted'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <div className="flex items-start gap-2 text-textSecondary pt-1">
                          <CheckCircle2 className="w-4 h-4 stroke-[1.5] text-accent flex-shrink-0 mt-0.5" />
                          <span>{q.explanation}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-medium text-textPrimary tabular-nums">
                  Pāṇinīya Śikṣā ({extData?.shiksha_rules.length ?? 60} rules)
                </h3>
                <div className="flex items-center gap-2">
                  {extData?.vriddha_patha && extData.vriddha_patha.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVriddhaPatha((prev) => !prev)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        showVriddhaPatha
                          ? 'bg-accent text-on-accent'
                          : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {showVriddhaPatha ? 'Pāṇinīya Śikṣā' : `Vṛddha-pāṭha (${extData.vriddha_patha.length})`}
                    </button>
                  )}
                  <input
                    id="shiksha-filter-input"
                    name="shiksha-filter-input"
                    type="text"
                    aria-label="Filter Shiksha rules"
                    value={shikshaQuery}
                    onChange={(e) => setShikshaQuery(e.target.value)}
                    placeholder="Filter śikṣā"
                    className="h-8 w-40 rounded-md border border-border-subtle bg-canvas px-2.5 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              {showVriddhaPatha && extData?.vriddha_patha ? (
                <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-96 overflow-y-auto text-xs">
                  {extData.vriddha_patha.slice(0, 40).map((vr) => (
                    <li key={`${vr.a}-${vr.n}`} className="p-3 space-y-1">
                      <div className="text-xs text-textMuted">
                        Vṛddha-pāṭha
                      </div>
                      <div className="font-devanagari text-sm text-textPrimary">{formatOut(vr.text)}</div>
                    </li>
                  ))}
                </ul>
              ) : filteredShiksha.length === 0 ? (
                <p className="text-xs text-textMuted py-3">No Śikṣā rules matched your filter.</p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-96 overflow-y-auto text-xs">
                  {filteredShiksha.map((r) => (
                    <li key={r.id} className="p-3 space-y-1.5">
                      <div className="text-xs text-textMuted">Pāṇinīya Śikṣā</div>
                      <div className="font-devanagari text-sm text-textPrimary">{formatOut(r.text)}</div>
                      {r.pc && (
                        <div className="font-devanagari text-xs text-textMuted">
                          <span className="font-medium">Padaccheda:</span> {formatOut(r.pc)}
                        </div>
                      )}
                      {r.anvaya && (
                        <div className="font-devanagari text-xs text-textSecondary">
                          <span className="font-medium">Anvaya:</span> {formatOut(r.anvaya)}
                        </div>
                      )}
                      <div className="font-devanagari text-textSecondary">{formatOut(r.artha)}</div>
                      {r.tatparya && (
                        <details className="pt-1">
                          <summary className="cursor-pointer text-xs text-accent font-medium">
                            Tātparya commentary
                          </summary>
                          <p className="mt-1 font-devanagari text-textSecondary leading-relaxed whitespace-pre-line">
                            <SanskritRichText
                              text={r.tatparya}
                              formatOut={formatOut}
                              onSelectSutra={openSutraById}
                            />
                          </p>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE: Taddhitanta & Namadhatu Synthesizer */}
      {mode === 'taddhita' && (
        <TaddhitaAndNamadhatuView
          formatOut={formatOut}
          onSelectSutra={openSutraById}
        />
      )}

      {/* MODE: Vākyānvaya, Kāraka-Ākāṅkṣā, Varṇa-Alaṅkāra & Saṅkhyā */}
      {mode === 'shabdabodha' && (
        <div
          role="tabpanel"
          id="studio-panel-shabdabodha"
          aria-labelledby="studio-tab-shabdabodha"
        >
          <ShabdabodhaAnalyzerPanel
            formatOut={formatOut}
            onSelectSutra={openSutraById}
          />
        </div>
      )}

      {/* MODE: Rule-Backed Vyākaraṇa Praśnottarī Practice */}
      {mode === 'abhyasa' && (
        <AbhyasaDrillsView
          formatOut={formatOut}
          onSelectSutra={openSutraById}
        />
      )}

      {/* Moved read-only modes redirect cleanly to Digital Library */}
      {(mode === 'shastra' || mode === 'course') && (
        <div className="rounded-xl border border-border-subtle bg-surface p-6 space-y-3">
          <div className="flex items-center gap-2 text-base font-medium text-textPrimary">
            <Library className="w-4 h-4 stroke-[1.5] text-accent" aria-hidden="true" />
            <span>Reading-Only Śāstra &amp; Kaumudī Texts Moved to Library</span>
          </div>
          <p className="text-xs sm:text-sm text-textSecondary">
            Mahābhāṣya, Vākyapadīyam, Bhūṣaṇasāra, Liṅgānuśāsanam, and the Siddhānta Kaumudī 91-Prakaraṇa textbook syllabus now live in the Gurukulam Library alongside script switching and inline Aṣṭādhyāyī rule inspection.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href="/library/#vyakarana-library"
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-on-accent hover:bg-accent-hover transition-colors"
            >
              <span>Open Śāstra &amp; Kaumudī Library</span>
              <ArrowRight className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setMode('word')}
              className="rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-xs font-medium text-textSecondary hover:text-textPrimary transition-colors"
            >
              Back to Interactive Tools
            </button>
          </div>
        </div>
      )}
        </div>

        {/* Always-available Live Aṣṭādhyāyī Sūtra Inspector Dock alongside active tool */}
        {mode !== 'sutra' && sutraInspectorOpen && (
          <div className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto min-w-0">
            <LiveSutraInspector
              sutraId={selectedSutraId}
              formatOut={formatOut}
              onSelectSutra={openSutraById}
              onOpenFullTree={openFullSutraTree}
              onClose={() => setSutraInspectorOpen(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
