'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Layers,
  Library,
  Search,
  Sparkles,
  Split,
} from 'lucide-react';
import { CandrikaReferenceView } from '@/components/tools/CandrikaReferenceView';
import { ShastraDarshanaTab } from '@/components/tools/ShastraDarshanaTab';
import { SkCourseTab } from '@/components/tools/SkCourseTab';
import { copyTextToClipboard } from '@/lib/clipboard';
import {
  loadExtendedPaniniKnowledge,
  normalizeSutraKey,
  type ExtendedPaniniKnowledge,
} from '@/lib/panini/paniniKnowledgeLink';
import {
  getDailyPaniniQuiz,
  getSutraStructuralMeta,
  KARAKA_GUIDES,
  type DailyQuizQuestion,
} from '@/lib/panini/paniniReferenceData';
import {
  loadCorpusExamplesForSutra,
  loadDhatuPrayogas,
  loadDhatuVoiceForms,
  loadPrakriyaForWord,
  loadStudioManifest,
  loadSutraCommentary,
  loadSutraDetail,
  lookupShabda,
  normalizePhoneticInput,
  searchDhatuIndex,
  searchSutras,
  type CorpusSutraExample,
  type ShabdaLookupResult,
} from '@/lib/panini/paniniStudioClient';
import type {
  DhatuVoiceKey,
  PaniniDataManifest,
  StudioDhatuIndexItem,
  StudioDhatuPrayogaItem,
  StudioPrakriyaEntry,
  StudioShabdaRecord,
  StudioSutraCommentaryEntry,
  StudioSutraDetail,
  StudioSutraIndexItem,
} from '@/lib/panini/paniniStudioTypes';
import {
  COMMON_PRATYAHARAS,
  MAHESVARA_SUTRAS,
  resolvePratyahara,
  type PratyaharaResolution,
} from '@/lib/panini/pratyaharaEngine';
import {
  joinSandhiWords,
  splitSandhiWord,
  type SandhiJoinOutcome,
  type SandhiSplitCandidate,
} from '@/lib/panini/sandhiSplitter';
import { SUPPORTED_SCRIPTS, transliterate, type Script } from '@/lib/transliterate';

export type StudioMode =
  | 'word'
  | 'dhatu'
  | 'sutra'
  | 'sandhi'
  | 'pratyahara'
  | 'shastra'
  | 'course';

interface ModeTabConfig {
  readonly id: StudioMode;
  readonly label: string;
  readonly icon: React.ComponentType<{ readonly className?: string }>;
}

const STUDIO_MODES: ReadonlyArray<ModeTabConfig> = [
  { id: 'word', label: 'Word & Form Finder', icon: Search },
  { id: 'dhatu', label: 'Dhatu & Krdanta', icon: Layers },
  { id: 'sutra', label: 'Ashtadhyayi (3,983)', icon: BookOpen },
  { id: 'sandhi', label: 'Sandhi & Karaka', icon: Split },
  { id: 'pratyahara', label: 'Pratyahara & Quiz', icon: HelpCircle },
  { id: 'shastra', label: 'Shastra & Darshana', icon: Library },
  { id: 'course', label: 'SK Course', icon: GraduationCap },
];

const DHATU_VOICE_OPTIONS: ReadonlyArray<{ readonly key: DhatuVoiceKey; readonly label: string }> = [
  { key: 'shuddha_kartari', label: 'Śuddha Kartari' },
  { key: 'shuddha_karmani', label: 'Śuddha Karmaṇi' },
  { key: 'nich_kartari', label: 'Ṇic Kartari (Causative)' },
  { key: 'nich_karmani', label: 'Ṇic Karmaṇi' },
  { key: 'yang_karmani', label: 'Yaṅ (Intensive)' },
  { key: 'yangluk_kartari', label: 'Yaṅluk Kartari' },
  { key: 'yangluk_karmani', label: 'Yaṅluk Karmaṇi' },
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

const SMART_SAMPLES: ReadonlyArray<{ readonly label: string; readonly query: string }> = [
  { label: 'रामाभ्याम्', query: 'रामाभ्याम्' },
  { label: 'ramabhyam', query: 'ramabhyam' },
  { label: '6.1.77', query: '6.1.77' },
  { label: 'इति + अत्र', query: 'इति + अत्र' },
  { label: 'भू (Dhatu)', query: 'भू' },
  { label: 'अण् (Pratyahara)', query: 'अण्' },
  { label: 'तथैव', query: 'तथैव' },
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
    value === 'sutra' ||
    value === 'sandhi' ||
    value === 'pratyahara' ||
    value === 'shastra' ||
    value === 'course'
  );
}

export function PaniniStudioPanel({ isActiveTab }: { readonly isActiveTab: boolean }) {
  const [mode, setMode] = React.useState<StudioMode>('word');
  const [smartQuery, setSmartQuery] = React.useState<string>('रामाभ्याम्');
  const [outputScript, setOutputScript] = React.useState<Script>('devanagari');
  const [manifest, setManifest] = React.useState<PaniniDataManifest | null>(null);
  const [extData, setExtData] = React.useState<ExtendedPaniniKnowledge | null>(null);
  const [hydratedFromUrl, setHydratedFromUrl] = React.useState<boolean>(false);

  // Word & Form Finder state
  const [wordQuery, setWordQuery] = React.useState<string>('रामाभ्याम्');
  const [wordLoading, setWordLoading] = React.useState<boolean>(false);
  const [wordResult, setWordResult] = React.useState<ShabdaLookupResult | null>(null);
  const [selectedStem, setSelectedStem] = React.useState<StudioShabdaRecord | null>(null);
  const [prakriyaList, setPrakriyaList] = React.useState<ReadonlyArray<StudioPrakriyaEntry>>([]);
  const [prakriyaOpen, setPrakriyaOpen] = React.useState<boolean>(false);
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

  // Sutra Explorer state
  const [sutraSearch, setSutraSearch] = React.useState<string>('6.1.77');
  const [adhyayaFilter, setAdhyayaFilter] = React.useState<string>('ALL');
  const [sutraHits, setSutraHits] = React.useState<ReadonlyArray<StudioSutraIndexItem>>([]);
  const [selectedSutraId, setSelectedSutraId] = React.useState<string>('6.1.77');
  const [sutraDetail, setSutraDetail] = React.useState<StudioSutraDetail | null>(null);
  const [commentaryTab, setCommentaryTab] = React.useState<'none' | 'tb' | 'bh' | 'pm' | 'navya'>('none');
  const [sutraCommentary, setSutraCommentary] = React.useState<StudioSutraCommentaryEntry | null>(null);
  const [corpusExamples, setCorpusExamples] = React.useState<ReadonlyArray<CorpusSutraExample>>([]);
  const [corpusOpen, setCorpusOpen] = React.useState<boolean>(false);

  // Sandhi & Karaka state
  const [joinW1, setJoinW1] = React.useState<string>('इति');
  const [joinW2, setJoinW2] = React.useState<string>('अत्र');
  const [splitQuery, setSplitQuery] = React.useState<string>('तथैव');
  const [selectedKarakaId, setSelectedKarakaId] = React.useState<string>('tritiya');

  // Pratyahara, Shiksha & Quiz state
  const [pratyaharaQuery, setPratyaharaQuery] = React.useState<string>('अच्');
  const [selectedMaheshvaraId, setSelectedMaheshvaraId] = React.useState<string>('1');
  const [shikshaQuery, setShikshaQuery] = React.useState<string>('');
  const [showVriddhaPatha, setShowVriddhaPatha] = React.useState<boolean>(false);
  const [quizAnswers, setQuizAnswers] = React.useState<Readonly<Record<string, number>>>({});

  // Dual-route match badge when halanta token is both a Pratyahara and a Subanta
  const [smartPratyaharaHint, setSmartPratyaharaHint] = React.useState<PratyaharaResolution | null>(null);

  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerCopy = (key: string, text: string): void => {
    void copyTextToClipboard(text).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(''), 1800);
    });
  };

  // Load manifest + extended Maheshvara/Shiksha data on mount
  React.useEffect(() => {
    let active = true;
    void loadStudioManifest().then((m) => {
      if (active && m) setManifest(m);
    });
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
      setSutraSearch(urlId);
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
    void lookupShabda(wordQuery).then((res) => {
      if (!active) return;
      setWordResult(res);
      const primaryStem = res.stemMatches[0] ?? res.reverseMatches[0]?.stem ?? null;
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
    void searchDhatuIndex(dhatuQuery, dhatuGana, 25).then((hits) => {
      if (!active) return;
      setDhatuHits(hits);
      if (hits.length > 0 && (!selectedDhatu || !hits.some((h) => h.c === selectedDhatu.c))) {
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

  // Fetch Sutra search hits
  React.useEffect(() => {
    let active = true;
    void searchSutras(sutraSearch, adhyayaFilter, 40).then((hits) => {
      if (!active) return;
      setSutraHits(hits);
      if (hits.length > 0 && !hits.some((h) => h.id === selectedSutraId)) {
        const exact = hits.find((h) => h.id === normalizeSutraKey(sutraSearch));
        if (exact) setSelectedSutraId(exact.id);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sutraSearch, adhyayaFilter]);

  // Fetch Sutra detail & sync commentary shard when commentaryTab is open
  React.useEffect(() => {
    let active = true;
    setCorpusOpen(false);
    setCorpusExamples([]);
    setSutraCommentary(null);
    void loadSutraDetail(selectedSutraId).then((detail) => {
      if (active) setSutraDetail(detail);
    });
    if (commentaryTab !== 'none') {
      void loadSutraCommentary(selectedSutraId).then((entry) => {
        if (active) setSutraCommentary(entry);
      });
    }
    return () => {
      active = false;
    };
  }, [selectedSutraId, commentaryTab]);

  const handleSmartSearchSubmit = (rawInput?: string): void => {
    const q = (rawInput ?? smartQuery).trim();
    if (!q) return;
    if (rawInput !== undefined) setSmartQuery(rawInput);

    // 1. Sutra ID (e.g. 6.1.77, 11001, PANINI_1_1_1)
    if (/^[1-8]\.[1-4]\.[1-9][0-9]{0,2}$/.test(q) || /^[1-8][1-4][0-9]{3}$/.test(q) || /^PANINI_/i.test(q)) {
      const norm = normalizeSutraKey(q);
      setSmartPratyaharaHint(null);
      setSutraSearch(norm);
      setSelectedSutraId(norm);
      setMode('sutra');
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

    // 4. Default -> Word & Form Finder (also check dhatu & sandhi splitter seamlessly)
    setWordQuery(devQ || q);
    setSplitQuery(devQ || q);
    setDhatuQuery(q);
    setMode('word');
  };

  const formatOut = (text: string): string =>
    outputScript === 'devanagari' || outputScript === 'english'
      ? text
      : transliterate(text, outputScript);

  const joinOutcome = React.useMemo<SandhiJoinOutcome>(
    () => joinSandhiWords(joinW1, joinW2),
    [joinW1, joinW2],
  );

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

  const sutraMeta = React.useMemo(
    () => getSutraStructuralMeta(selectedSutraId),
    [selectedSutraId],
  );

  const filteredShiksha = React.useMemo(() => {
    const all = extData?.shiksha_rules ?? [];
    const q = shikshaQuery.trim();
    if (!q) return all.slice(0, 12);
    const qDev = normalizePhoneticInput(q);
    return all.filter((r) => r.text.includes(qDev) || r.artha.includes(qDev) || r.id === q).slice(0, 20);
  }, [extData, shikshaQuery]);

  const handleOpenCorpusExamples = (): void => {
    setCorpusOpen(true);
    void loadCorpusExamplesForSutra(selectedSutraId).then((items) => setCorpusExamples(items));
  };

  return (
    <div className="space-y-6">
      {/* Unified Smart Search Bar + Status */}
      <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-textPrimary">
              Panini Knowledge Studio
            </h2>
            <p className="text-xs text-textSecondary">
              Search any Sanskrit word, inflected form, Dhatu root, Ashtadhyayi sutra (6.1.77), Sandhi (iti + atra), or Pratyahara (ac / अण्) in Devanagari or Roman.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-textSecondary tabular-nums">
              {manifest
                ? `${manifest.counts.sutras.toLocaleString()} Sutras • ${manifest.counts.shabdas.toLocaleString()} Shabdas • ${manifest.counts.dhatus.toLocaleString()} Dhatus`
                : 'Loading index…'}
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSmartSearchSubmit();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <label htmlFor="panini-smart-search" className="sr-only">
              Unified Panini search
            </label>
            <input
              id="panini-smart-search"
              type="text"
              value={smartQuery}
              onChange={(e) => setSmartQuery(e.target.value)}
              placeholder="Try: रामाभ्याम्, ramabhyam, 6.1.77, iti + atra, भू, अण्, तथैव…"
              className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
            {phoneticPreview && (
              <span className="mt-1 inline-block text-xs text-textMuted">
                Phonetic Devanagari: <span className="font-devanagari text-textPrimary">{phoneticPreview}</span>
              </span>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:opacity-95 transition-opacity min-h-[42px]"
          >
            <Search className="w-4 h-4" />
            <span>Analyze</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {SMART_SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => handleSmartSearchSubmit(s.query)}
                className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="studio-output-script" className="text-textMuted">
              Table script:
            </label>
            <select
              id="studio-output-script"
              value={outputScript}
              onChange={(e) => setOutputScript(e.target.value as Script)}
              className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textPrimary focus:border-accent focus:outline-none"
            >
              {SUPPORTED_SCRIPTS.filter((s) => s.id !== 'english').map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.nativeLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dual-routing banner if a short/halanta token matches a Pratyahara */}
        {smartPratyaharaHint && mode !== 'pratyahara' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-xs">
            <span className="text-textSecondary">
              Also matches Pratyāhāra <strong className="font-devanagari text-textPrimary">{smartPratyaharaHint.query}</strong> ({smartPratyaharaHint.primary.phonemes.join(', ')}).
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

      {/* Studio Sub-Navigation */}
      <div
        role="tablist"
        aria-label="Panini Studio Modes"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {STUDIO_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMode(m.id)}
              className={`flex-none inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-accent text-on-accent'
                  : 'border border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* MODE 1: Word & Form Finder (Shabda 8x3 + Reverse Lookup + Prakriya + Kosha) */}
      {mode === 'word' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  Word &amp; Vibhakti Finder (शब्द-रूप एवं पद-विश्लेषण)
                </h3>
                <p className="text-xs text-textSecondary">
                  Enter a stem (राम, हरि, नदी) or any inflected word (रामाभ्याम्, हरये, नद्याः) to inspect all 24 forms, meanings, and derivation steps.
                </p>
              </div>
              <input
                type="text"
                aria-label="Word or stem filter"
                value={wordQuery}
                onChange={(e) => setWordQuery(e.target.value)}
                placeholder="राम, रामाभ्याम्, nadi…"
                className="w-full sm:w-64 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-sm text-textPrimary focus:border-accent focus:outline-none"
              />
            </div>

            {wordLoading ? (
              <p className="text-xs text-textMuted">Loading Shabda bucket…</p>
            ) : (
              <>
                {/* Reverse-parsed inflected matches */}
                {wordResult && wordResult.reverseMatches.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-textMuted">
                      Reverse Inflection Matches for &ldquo;{wordResult.queryDevanagari}&rdquo;
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {wordResult.reverseMatches.slice(0, 9).map((m, idx) => (
                        <button
                          key={`${m.stem.w}-${m.cellIndex}-${idx}`}
                          type="button"
                          onClick={() => setSelectedStem(m.stem)}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            selectedStem?.w === m.stem.w && selectedStem?.l === m.stem.l
                              ? 'border-accent bg-canvas'
                              : 'border-border-subtle bg-canvas hover:border-border-strong'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-devanagari text-sm font-semibold text-textPrimary">
                              {formatOut(m.stem.w)}
                            </span>
                            <span className="text-[11px] font-mono text-accent">{m.stem.l}</span>
                          </div>
                          <div className="mt-1 text-xs text-textSecondary">
                            {VIBHAKTI_NAMES[m.vibhaktiIndex] ?? '—'} • {VACHANA_NAMES[m.vachanaIndex] ?? '—'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Stem chips when multiple stems match */}
                {wordResult && wordResult.stemMatches.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-textMuted">Matching stems:</span>
                    {wordResult.stemMatches.map((st, idx) => (
                      <button
                        key={`${st.w}-${st.l}-${idx}`}
                        type="button"
                        onClick={() => setSelectedStem(st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          selectedStem?.w === st.w && selectedStem?.l === st.l
                            ? 'bg-accent text-on-accent'
                            : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                        }`}
                      >
                        {st.w} ({st.l})
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {selectedStem ? (
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                      {formatOut(selectedStem.w)}
                    </h4>
                    <span className="rounded-md border border-border-subtle bg-canvas px-2.5 py-0.5 text-xs text-accent">
                      {LINGA_LABELS[selectedStem.l] ?? selectedStem.l}
                    </span>
                  </div>
                  {selectedStem.g && (
                    <p className="text-xs text-textSecondary">
                      <strong>Artha:</strong> {selectedStem.g}
                    </p>
                  )}
                  {selectedStem.mw && (
                    <p className="text-xs text-textSecondary">
                      <strong>Monier-Williams:</strong> {selectedStem.mw}
                    </p>
                  )}
                  {selectedStem.ap && (
                    <p className="text-xs text-textSecondary">
                      <strong>Apte Hindi:</strong> {selectedStem.ap}
                    </p>
                  )}
                  {selectedStem.vy && (
                    <p className="text-xs text-textSecondary font-devanagari">
                      <strong>Vyutpatti:</strong> {formatOut(selectedStem.vy)}
                    </p>
                  )}
                  {selectedStem.sn && (
                    <p className="text-xs text-textMuted font-devanagari">
                      <strong>Notes:</strong> {formatOut(selectedStem.sn)}
                    </p>
                  )}
                  {(selectedStem.sk || selectedStem.lsk) && (
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-mono text-accent">
                      {selectedStem.sk && <span className="rounded border border-border-subtle bg-canvas px-2 py-0.5">SK {selectedStem.sk}</span>}
                      {selectedStem.lsk && <span className="rounded border border-border-subtle bg-canvas px-2 py-0.5">LSK {selectedStem.lsk}</span>}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {prakriyaList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPrakriyaOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:border-accent"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-accent" />
                      <span>Prakriyā ({prakriyaList.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const rows = parseShabdaRows(selectedStem)
                        .map((r, i) => `${VIBHAKTI_NAMES[i]}\t${r.map(formatOut).join('\t')}`)
                        .join('\n');
                      triggerCopy('shabda', `${selectedStem.w}\n${rows}`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary"
                  >
                    {copiedKey === 'shabda' ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'shabda' ? 'Copied' : 'Copy Table'}</span>
                  </button>
                </div>
              </div>

              {/* 8x3 Declension Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-textMuted">
                      <th scope="col" className="py-2 pr-4 font-medium">विभक्ति</th>
                      {VACHANA_NAMES.map((v) => (
                        <th key={v} scope="col" className="py-2 px-3 font-medium">
                          {v}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {parseShabdaRows(selectedStem).map((row, rIdx) => (
                      <tr key={VIBHAKTI_NAMES[rIdx]} className="hover:bg-canvas/60">
                        <th scope="row" className="py-2 pr-4 text-xs font-medium text-textSecondary whitespace-nowrap">
                          {VIBHAKTI_NAMES[rIdx]}
                        </th>
                        {row.map((cell, cIdx) => {
                          const isHit =
                            wordResult?.queryDevanagari &&
                            cell.split(/[,/|]/).some((part) => part.trim() === wordResult.queryDevanagari);
                          return (
                            <td
                              key={`${rIdx}-${cIdx}`}
                              className={`py-2 px-3 font-devanagari ${
                                isHit ? 'font-semibold text-accent' : 'text-textPrimary'
                              }`}
                            >
                              {formatOut(cell)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Prakriya Derivation Tree */}
              {prakriyaOpen && prakriyaList.length > 0 && (
                <div className="border-t border-border-subtle pt-4 space-y-3">
                  <h5 className="text-xs font-semibold text-textPrimary">
                    Step-by-Step Prakriyā Derivation Trees ({prakriyaList.length} attested forms)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                    {prakriyaList.slice(0, 12).map((pr, idx) => (
                      <div
                        key={`${pr.f}-${pr.v}-${pr.n}-${idx}`}
                        className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span className="font-devanagari text-sm text-accent">{pr.f}</span>
                          <span className="text-textMuted">
                            Vibhakti {pr.v} • Vachana {pr.n}
                          </span>
                        </div>
                        <ol className="space-y-1.5 border-l border-border-strong pl-3">
                          {pr.st.map((step, sIdx) => (
                            <li key={sIdx} className="space-y-0.5">
                              <div className="font-devanagari text-textPrimary">{step.s}</div>
                              <div className="flex flex-wrap gap-1">
                                {step.r.map((sid) => (
                                  <button
                                    key={sid}
                                    type="button"
                                    onClick={() => {
                                      setSutraSearch(sid);
                                      setSelectedSutraId(sid);
                                      setMode('sutra');
                                    }}
                                    className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] text-accent hover:border-accent"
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
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-2">
              <p className="text-sm text-textSecondary">
                No direct Shabda stem or inflected form matched &ldquo;{wordResult?.queryDevanagari || wordQuery}&rdquo;.
              </p>
              {splitCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSplitQuery(wordResult?.queryDevanagari || wordQuery);
                    setMode('sandhi');
                  }}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Try splitting as a Sandhi compound in Sandhi &amp; Karaka →
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* MODE 2: Dhatu & Krdanta Explorer */}
      {mode === 'dhatu' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-3">
            <h3 className="text-sm font-semibold text-textPrimary">
              Dhātupāṭha Search (2,259 Roots)
            </h3>
            <input
              type="text"
              aria-label="Search dhatu root"
              value={dhatuQuery}
              onChange={(e) => setDhatuQuery(e.target.value)}
              placeholder="भू, गम्, bhu, gam, 01.0001…"
              className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-textPrimary focus:border-accent focus:outline-none"
            />
            <select
              aria-label="Filter by Gana"
              value={dhatuGana}
              onChange={(e) => setDhatuGana(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-xs text-textPrimary focus:border-accent focus:outline-none"
            >
              {GANA_NAMES.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.name}
                </option>
              ))}
            </select>

            <ul className="max-h-96 overflow-y-auto divide-y divide-border-subtle rounded-xl border border-border-subtle bg-canvas">
              {dhatuHits.map((d) => (
                <li key={d.c}>
                  <button
                    type="button"
                    onClick={() => setSelectedDhatu(d)}
                    className={`w-full px-3 py-2.5 text-left transition-colors ${
                      selectedDhatu?.c === d.c ? 'bg-surface text-accent' : 'hover:bg-surface/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-devanagari text-sm font-semibold text-textPrimary">
                        {d.dn}
                      </span>
                      <span className="font-mono text-[11px] text-textMuted">{d.c}</span>
                    </div>
                    <div className="text-xs text-textSecondary truncate">{d.an}</div>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {selectedDhatu && (
              <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                        {formatOut(selectedDhatu.dn)}
                      </h4>
                      <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-accent">
                        {selectedDhatu.c}
                      </span>
                      {selectedDhatu.pada && (
                        <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-xs font-devanagari text-textSecondary">
                          {PADA_LABELS[selectedDhatu.pada]}
                        </span>
                      )}
                      {selectedDhatu.raw && selectedDhatu.raw !== selectedDhatu.d && (
                        <span className="rounded-md border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-textMuted">
                          {selectedDhatu.raw}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-textSecondary">
                      <strong>Dhātupāṭha Artha:</strong> {selectedDhatu.an} ({selectedDhatu.a})
                    </p>
                    {selectedDhatu.mw && (
                      <p className="text-xs text-textSecondary">
                        <strong>Monier-Williams:</strong> {selectedDhatu.mw}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPrayogasOpen((prev) => !prev)}
                      className="rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:border-accent"
                    >
                      {prayogasOpen ? 'Hide Prayogas' : 'Attested Prayogas'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCandrikaOpen((prev) => !prev)}
                      className="rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:border-accent"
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
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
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
                          className={`rounded-lg px-2.5 py-1 font-medium ${
                            selectedPadaView === pv
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-canvas text-textSecondary'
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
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
                        No {selectedVoice.replace(/_/g, ' ')} paradigm recorded in Vidyut dataset for this Lakara.
                      </p>
                    );
                  }
                  const cells = lakaraStr.split(';');
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm tabular-nums">
                        <thead>
                          <tr className="border-b border-border-subtle text-xs text-textMuted">
                            <th scope="col" className="py-2 pr-4 font-medium">पुरुष</th>
                            {VACHANA_NAMES.map((v) => (
                              <th key={v} scope="col" className="py-2 px-3 font-medium">
                                {v}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {PURUSHA_NAMES.map((pName, rIdx) => (
                            <tr key={pName}>
                              <th scope="row" className="py-2 pr-4 text-xs font-medium text-textSecondary whitespace-nowrap">
                                {pName}
                              </th>
                              {[0, 1, 2].map((cIdx) => (
                                <td key={cIdx} className="py-2 px-3 font-devanagari text-textPrimary">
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
                    <h5 className="text-xs font-semibold text-textPrimary">
                      Attested Corpus Prayogas ({dhatuPrayogas.length})
                    </h5>
                    {dhatuPrayogas.length === 0 ? (
                      <p className="text-xs text-textMuted">No indexed literary prayogas recorded for this dhātu.</p>
                    ) : (
                      <ul className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                        {dhatuPrayogas.slice(0, 24).map((p, idx) => (
                          <li key={`${p.formKey}-${idx}`} className="rounded-xl border border-border-subtle bg-canvas p-2.5 space-y-0.5">
                            <div className="font-mono text-[11px] text-accent">
                              {p.formKey} • {p.book} {p.num}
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
                    <h5 className="text-xs font-semibold text-textPrimary">
                      Kṛdanta Forms (कृदन्त रूपाणि)
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                      {Object.entries(dhatuVoiceForms.krut).map(([pratyaya, forms]) => (
                        <div key={pratyaya} className="rounded-xl border border-border-subtle bg-canvas p-2.5">
                          <div className="font-medium text-accent">{pratyaya}</div>
                          <div className="mt-0.5 font-devanagari text-sm text-textPrimary">
                            {formatOut(forms)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {candrikaOpen && (
              <CandrikaReferenceView
                formatOut={formatOut}
                onSelectDhatuCode={(code) => setDhatuQuery(code)}
              />
            )}
          </div>
        </div>
      )}

      {/* MODE 3: Complete Ashtadhyayi 3,983-Sutra Explorer */}
      {mode === 'sutra' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-3">
            <h3 className="text-sm font-semibold text-textPrimary">
              Aṣṭādhyāyī Index (3,983 Sūtras)
            </h3>
            <input
              type="text"
              aria-label="Search sutras"
              value={sutraSearch}
              onChange={(e) => setSutraSearch(e.target.value)}
              placeholder="6.1.77, दीर्घ, savarna, vriddhi…"
              className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-textPrimary focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {['ALL', '1', '2', '3', '4', '5', '6', '7', '8'].map((ad) => (
                <button
                  key={ad}
                  type="button"
                  onClick={() => setAdhyayaFilter(ad)}
                  className={`rounded-lg px-2 py-1 text-xs font-medium ${
                    adhyayaFilter === ad
                      ? 'bg-accent text-on-accent'
                      : 'border border-border-subtle bg-canvas text-textSecondary'
                  }`}
                >
                  {ad === 'ALL' ? 'All' : `A${ad}`}
                </button>
              ))}
            </div>

            <ul className="max-h-96 overflow-y-auto divide-y divide-border-subtle rounded-xl border border-border-subtle bg-canvas">
              {sutraHits.map((st) => (
                <li key={st.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedSutraId(st.id)}
                    className={`w-full px-3 py-2.5 text-left transition-colors ${
                      selectedSutraId === st.id ? 'bg-surface text-accent' : 'hover:bg-surface/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-accent">{st.id}</span>
                      {st.p > 0 && (
                        <span className="text-[10px] text-textMuted">{st.p} prayogas</span>
                      )}
                    </div>
                    {st.s && <div className="font-devanagari text-sm text-textPrimary">{st.s}</div>}
                    <div className="text-xs text-textSecondary line-clamp-1">{st.e}</div>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {sutraDetail ? (
              <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-accent px-2.5 py-0.5 font-mono text-xs font-semibold text-on-accent">
                        {selectedSutraId}
                      </span>
                      <span className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-0.5 text-xs text-textSecondary">
                        {sutraMeta.visibilityLabel}
                      </span>
                    </div>
                    {sutraDetail.s && (
                      <h4 className="font-devanagari text-2xl font-semibold text-textPrimary">
                        {formatOut(sutraDetail.s)}
                      </h4>
                    )}
                    <p className="text-sm text-textSecondary">{sutraDetail.e}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleOpenCorpusExamples}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:border-accent"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-accent" />
                      <span>Ramayana Corpus Examples</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerCopy(
                          'sutra',
                          `Ashtadhyayi ${selectedSutraId}${sutraDetail.s ? ` (${sutraDetail.s})` : ''}: ${sutraDetail.e}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary"
                    >
                      {copiedKey === 'sutra' ? <Check className="w-3.5 h-3.5 text-accent" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'sutra' ? 'Copied' : 'Cite'}</span>
                    </button>
                  </div>
                </div>

                {/* Enclosing Adhikara headers */}
                {sutraMeta.adhikaras.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-textMuted">Enclosing Adhikāra Scope</div>
                    <div className="flex flex-wrap gap-1.5">
                      {sutraMeta.adhikaras.map((ad) => (
                        <button
                          key={ad.headerSutraId}
                          type="button"
                          onClick={() => {
                            setSutraSearch(ad.headerSutraId);
                            setSelectedSutraId(ad.headerSutraId);
                          }}
                          className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textSecondary hover:border-accent hover:text-textPrimary"
                        >
                          <span className="font-mono text-accent">{ad.headerSutraId}</span> {ad.headerText}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Commentaries */}
                <div className="space-y-3 text-sm">
                  {sutraDetail.k && (
                    <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-1">
                      <div className="text-xs font-semibold text-textMuted">Siddhānta Kaumudī</div>
                      <p className="font-devanagari text-textPrimary leading-relaxed">{formatOut(sutraDetail.k)}</p>
                    </div>
                  )}
                  {sutraDetail.l && sutraDetail.l !== sutraDetail.k && (
                    <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-1">
                      <div className="text-xs font-semibold text-textMuted">Laghu Siddhānta Kaumudī</div>
                      <p className="font-devanagari text-textSecondary leading-relaxed">{formatOut(sutraDetail.l)}</p>
                    </div>
                  )}
                  {sutraDetail.ks && (
                    <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-1">
                      <div className="text-xs font-semibold text-textMuted">Kāśikā Vṛtti</div>
                      <p className="font-devanagari text-xs text-textSecondary leading-relaxed">{formatOut(sutraDetail.ks)}</p>
                    </div>
                  )}
                </div>

                {/* Lazy Adhyaya-Pada Classical Commentary Layers */}
                <div className="border-t border-border-subtle pt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-medium text-textMuted mr-1">Deep Commentaries:</span>
                    {(
                      [
                        ['tb', 'Tattvabodhinī'],
                        ['bh', 'Mahābhāṣya'],
                        ['pm', 'Padamañjarī'],
                        ['navya', 'Navya (Manoramā / Śekhara)'],
                      ] as const
                    ).map(([tabKey, tabLabel]) => {
                      const active = commentaryTab === tabKey;
                      return (
                        <button
                          key={tabKey}
                          type="button"
                          onClick={() => {
                            if (active) {
                              setCommentaryTab('none');
                              return;
                            }
                            setCommentaryTab(tabKey);
                            void loadSutraCommentary(selectedSutraId).then((entry) => {
                              setSutraCommentary(entry);
                            });
                          }}
                          className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                            active
                              ? 'bg-accent text-on-accent'
                              : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                          }`}
                        >
                          {tabLabel}
                        </button>
                      );
                    })}
                  </div>

                  {commentaryTab !== 'none' && (
                    <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs max-h-72 overflow-y-auto">
                      {!sutraCommentary ? (
                        <p className="text-textMuted">Loading commentary shard…</p>
                      ) : commentaryTab === 'tb' ? (
                        <p className="font-devanagari text-textPrimary leading-relaxed whitespace-pre-line">
                          {formatOut(sutraCommentary.tb || 'No Tattvabodhinī entry recorded.')}
                        </p>
                      ) : commentaryTab === 'bh' ? (
                        <p className="font-devanagari text-textPrimary leading-relaxed whitespace-pre-line">
                          {formatOut(sutraCommentary.bh || 'No Mahābhāṣya entry on this sūtra.')}
                        </p>
                      ) : commentaryTab === 'pm' ? (
                        <p className="font-devanagari text-textPrimary leading-relaxed whitespace-pre-line">
                          {formatOut(sutraCommentary.pm || 'No Padamañjarī entry recorded.')}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {sutraCommentary.prm && (
                            <div>
                              <div className="font-semibold text-accent mb-1">Prauḍhamanoramā</div>
                              <p className="font-devanagari text-textPrimary leading-relaxed">{formatOut(sutraCommentary.prm)}</p>
                            </div>
                          )}
                          {sutraCommentary.lss && (
                            <div>
                              <div className="font-semibold text-accent mb-1">Laghuśabdenduśekhara</div>
                              <p className="font-devanagari text-textPrimary leading-relaxed">{formatOut(sutraCommentary.lss)}</p>
                            </div>
                          )}
                          {sutraCommentary.su && (
                            <div>
                              <div className="font-semibold text-accent mb-1">Sudhā</div>
                              <p className="font-devanagari text-textPrimary leading-relaxed">{formatOut(sutraCommentary.su)}</p>
                            </div>
                          )}
                          {!sutraCommentary.prm && !sutraCommentary.lss && !sutraCommentary.su && (
                            <p className="text-textMuted">No Navya-Vyākaraṇa sub-commentary recorded on this sūtra.</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Extracted Kāśikā / Tattvabodhinī Cross-References */}
                {sutraDetail.refs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-textMuted">
                      Referenced Sūtras in Commentary
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sutraDetail.refs.map((refId) => (
                        <button
                          key={refId}
                          type="button"
                          onClick={() => {
                            setSutraSearch(refId);
                            setSelectedSutraId(refId);
                          }}
                          className="rounded-lg border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-accent hover:border-accent"
                        >
                          {refId}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Classical Prayogas */}
                {sutraDetail.pr.length > 0 && (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <div className="text-xs font-semibold text-textMuted">Classical Literary Prayogas</div>
                    <ul className="space-y-2 text-xs">
                      {sutraDetail.pr.map((p, idx) => (
                        <li key={`${p.word}-${idx}`} className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-0.5">
                          <div className="font-devanagari font-semibold text-textPrimary">
                            {p.word} — <span className="font-normal text-textSecondary">{p.text} ({p.loc})</span>
                          </div>
                          {p.ref && <div className="font-devanagari text-textMuted">{p.ref}</div>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Ramayana Corpus Examples */}
                {corpusOpen && (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <div className="text-xs font-semibold text-textPrimary">
                      Valmiki Ramayana Corpus Matches (Sutra {selectedSutraId})
                    </div>
                    {corpusExamples.length === 0 ? (
                      <p className="text-xs text-textMuted">
                        No audited Ramayana occurrences indexed under rule {selectedSutraId} in grammar-audits.json.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs">
                        {corpusExamples.map((ex, idx) => (
                          <li key={`${ex.verseId}-${idx}`} className="rounded-xl border border-border-subtle bg-canvas p-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="font-mono text-accent">Ramayana {ex.verseId} • {ex.matchedText}</div>
                              <div className="text-textSecondary">{ex.explanation}</div>
                            </div>
                            <Link
                              href={ex.routeHref ?? `/books/ramayana/${ex.kandaSlug}/sarga-${ex.sargaNumber}`}
                              className="inline-flex items-center gap-1 text-accent font-medium hover:underline"
                            >
                              <span>Open Sarga</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
                No sūtra detail found for &ldquo;{selectedSutraId}&rdquo;. Try an Adhyāya.Pāda.Sūtra ID like 6.1.77 or 1.1.1.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 4: Sandhi Joiner/Splitter & Karaka Helper */}
      {mode === 'sandhi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Sandhi Joiner */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  Sandhi Joiner (सन्धि-योजकः)
                </h3>
                <p className="text-xs text-textSecondary">
                  Combine two Devanagari words using ShastraGrammarEngine and view the governing Ashtadhyayi sutra.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sandhi-w1" className="text-xs text-textMuted">First word (पूर्वपद)</label>
                  <input
                    id="sandhi-w1"
                    type="text"
                    value={joinW1}
                    onChange={(e) => setJoinW1(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sandhi-w2" className="text-xs text-textMuted">Second word (उत्तरपद)</label>
                  <input
                    id="sandhi-w2"
                    type="text"
                    value={joinW2}
                    onChange={(e) => setJoinW2(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['इति', 'अत्र'],
                  ['रामः', 'गच्छति'],
                  ['तत्', 'लयः'],
                  ['वाक्', 'ईशः'],
                  ['हरी', 'एतौ'],
                ].map(([a, b]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setJoinW1(a!);
                      setJoinW2(b!);
                    }}
                    className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary"
                  >
                    {a} + {b}
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-border-subtle bg-canvas p-4 space-y-1.5">
                <div className="text-xs text-textMuted">Joined Result</div>
                <div className="font-devanagari text-2xl font-semibold text-accent">
                  {formatOut(joinOutcome.joined)}
                </div>
                <div className="text-xs font-medium text-textPrimary">
                  {joinOutcome.sutraRef} — {joinOutcome.sutraText}
                </div>
                <p className="text-xs text-textSecondary">{joinOutcome.explanation}</p>
              </div>
            </div>

            {/* Sandhi Splitter */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  Sandhi Splitter (सन्धि-विच्छेदकः)
                </h3>
                <p className="text-xs text-textSecondary">
                  Break a joined Sanskrit word into candidate pads verified against attested core padanta/stem tables.
                </p>
              </div>
              <input
                type="text"
                aria-label="Compound or sandhi word to split"
                value={splitQuery}
                onChange={(e) => setSplitQuery(e.target.value)}
                placeholder="तथैव, इत्यत्र, रामोऽयम्, देवालयः…"
                className="w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 font-devanagari text-base text-textPrimary focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {['तथैव', 'इत्यत्र', 'रामोऽयम्', 'देवालयः', 'वागीशः'].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSplitQuery(w)}
                    className="rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 font-devanagari text-xs text-textSecondary hover:text-textPrimary"
                  >
                    {w}
                  </button>
                ))}
              </div>
              {splitCandidates.length === 0 ? (
                <p className="text-xs text-textMuted">No reversible Sandhi split found for this token.</p>
              ) : (
                <ul className="space-y-2 max-h-72 overflow-y-auto">
                  {splitCandidates.map((cand, idx) => (
                    <li
                      key={`${cand.left}-${cand.right}-${idx}`}
                      className="rounded-xl border border-border-subtle bg-canvas p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-devanagari text-base font-semibold text-textPrimary">
                          {formatOut(cand.left)} + {formatOut(cand.right)}
                        </span>
                        <div className="text-textSecondary">
                          {cand.sutraRef} • {cand.ruleName}
                        </div>
                      </div>
                      {cand.attestedBoth && (
                        <span className="rounded border border-border-strong bg-surface px-2 py-0.5 text-[11px] text-accent">
                          Attested pads
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Karaka & Vibhakti Helper */}
          <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-accent" />
              <h3 className="text-base font-semibold text-textPrimary">
                Kāraka &amp; Vibhakti Helper (“किस विभक्ति का प्रयोग करें?”)
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {KARAKA_GUIDES.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setSelectedKarakaId(k.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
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
                <div className="rounded-xl border border-border-subtle bg-canvas p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-accent">{guide.vibhakti}</div>
                    <div className="text-textPrimary font-medium">{guide.karaka}</div>
                    <div className="text-textSecondary">Cue: {guide.hindiCue} • {guide.englishCue}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="font-mono text-accent">{guide.sutraRef} — {guide.sutraText}</div>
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
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Pratyahara Resolver */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  Pratyāhāra &amp; Māheśvara Sūtra Lab (1.1.71)
                </h3>
                <p className="text-xs text-textSecondary">
                  Expand any Pratyāhāra (अच्, हल्, अण्, इक्, यण्, जश्, खर्) with automatic dual-णकार disambiguation.
                </p>
              </div>
              <input
                type="text"
                aria-label="Pratyahara query"
                value={pratyaharaQuery}
                onChange={(e) => setPratyaharaQuery(e.target.value)}
                placeholder="अच्, अण्, यण्, ac, jash…"
                className="w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-sm text-textPrimary focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {COMMON_PRATYAHARAS.map((p) => (
                  <button
                    key={p.devanagari}
                    type="button"
                    onClick={() => setPratyaharaQuery(p.devanagari)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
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
                      <div key={interp.name} className="rounded-xl border border-border-subtle bg-canvas p-4 space-y-2">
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
                              {ph} <span className="text-[10px] text-textMuted">{interp.iastPhonemes[idx]}</span>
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

            {/* 14 Maheshvara Sutra Interactive Grid */}
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <h3 className="text-base font-semibold text-textPrimary">
                14 Māheśvara Sūtrāṇi
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MAHESVARA_SUTRAS.map((ms) => {
                  const inSpan =
                    pratyaharaResolution &&
                    ms.index >= pratyaharaResolution.primary.startSutraIndex &&
                    ms.index <= pratyaharaResolution.primary.endSutraIndex;
                  const isSelected = selectedMaheshvaraId === String(ms.index);
                  return (
                    <button
                      key={ms.index}
                      type="button"
                      onClick={() => setSelectedMaheshvaraId(String(ms.index))}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        isSelected
                          ? 'border-accent bg-canvas'
                          : inSpan
                            ? 'border-border-strong bg-canvas/80'
                            : 'border-border-subtle bg-canvas/40 hover:border-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-textMuted tabular-nums">
                        <span>#{ms.index}</span>
                        <span>{ms.iastLabel}</span>
                      </div>
                      <div className="font-devanagari text-base font-semibold text-textPrimary mt-0.5">
                        {ms.sutra}
                      </div>
                    </button>
                  );
                })}
              </div>

              {extData && (() => {
                const detail = extData.maheshvara_sutras.find((m) => m.id === selectedMaheshvaraId);
                if (!detail) return null;
                return (
                  <div className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs max-h-56 overflow-y-auto">
                    <div className="font-semibold text-accent">
                      Kāśikā on #{detail.id} ({detail.sutra})
                    </div>
                    <p className="font-devanagari text-textPrimary leading-relaxed">{detail.kashika}</p>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Daily 3-Question Panini Micro-Quiz + 60 Shiksha Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-textPrimary">
                  Daily Pāṇini Practice (3 Questions)
                </h3>
                <p className="text-xs text-textSecondary">
                  Deterministic daily warm-up across Pratyāhāra, Kāraka, and Sandhi.
                </p>
              </div>
              <div className="space-y-4">
                {dailyQuiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const answered = chosen !== undefined;
                  return (
                    <div key={q.id} className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs">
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
                              className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                                !answered
                                  ? 'border-border-subtle bg-surface hover:border-accent'
                                  : isCorrect
                                    ? 'border-accent bg-surface font-semibold text-accent'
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
                        <div className="flex items-start gap-1.5 text-textSecondary pt-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-accent flex-shrink-0 mt-0.5" />
                          <span>{q.explanation}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-textPrimary">
                  Pāṇinīya Śikṣā ({extData?.shiksha_rules.length ?? 60} Phonetic Rules)
                </h3>
                <div className="flex items-center gap-2">
                  {extData?.vriddha_patha && extData.vriddha_patha.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVriddhaPatha((prev) => !prev)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                        showVriddhaPatha
                          ? 'bg-accent text-on-accent'
                          : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                      }`}
                    >
                      {showVriddhaPatha ? 'Pāṇinīya Śikṣā' : `Vṛddha-pāṭha (${extData.vriddha_patha.length})`}
                    </button>
                  )}
                  <input
                    type="text"
                    aria-label="Filter Shiksha rules"
                    value={shikshaQuery}
                    onChange={(e) => setShikshaQuery(e.target.value)}
                    placeholder="Filter śikṣā…"
                    className="w-40 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1 text-xs text-textPrimary focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              {showVriddhaPatha && extData?.vriddha_patha ? (
                <ul className="space-y-2 max-h-96 overflow-y-auto text-xs">
                  {extData.vriddha_patha.slice(0, 40).map((vr) => (
                    <li key={`${vr.a}-${vr.n}`} className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-1">
                      <div className="font-mono text-[11px] text-accent">Vṛddha-pāṭha {vr.a}.{vr.n}</div>
                      <div className="font-devanagari text-sm text-textPrimary">{formatOut(vr.text)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="space-y-2 max-h-96 overflow-y-auto text-xs">
                  {filteredShiksha.map((r) => (
                    <li key={r.id} className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-1">
                      <div className="font-mono text-[11px] text-accent">Śikṣā #{r.id}</div>
                      <div className="font-devanagari text-sm text-textPrimary">{formatOut(r.text)}</div>
                      {r.pc && (
                        <div className="font-devanagari text-[11px] text-textMuted">
                          <strong>Padaccheda:</strong> {formatOut(r.pc)}
                        </div>
                      )}
                      {r.anvaya && (
                        <div className="font-devanagari text-[11px] text-textSecondary">
                          <strong>Anvaya:</strong> {formatOut(r.anvaya)}
                        </div>
                      )}
                      <div className="font-devanagari text-textSecondary">{formatOut(r.artha)}</div>
                      {r.tatparya && (
                        <details className="pt-1">
                          <summary className="cursor-pointer text-[11px] text-accent font-medium">
                            Tātparya commentary
                          </summary>
                          <p className="mt-1 font-devanagari text-textSecondary leading-relaxed whitespace-pre-line">
                            {formatOut(r.tatparya)}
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

      {/* MODE 6: Shastra & DarshanaTexts */}
      {mode === 'shastra' && (
        <ShastraDarshanaTab
          formatOut={formatOut}
          onSelectSutra={(id) => {
            setMode('sutra');
            setSutraSearch(id);
            setSelectedSutraId(id);
          }}
        />
      )}

      {/* MODE 7: Siddhanta Kaumudi Course */}
      {mode === 'course' && (
        <SkCourseTab
          formatOut={formatOut}
          onOpenSutra={(id) => {
            setMode('sutra');
            setSutraSearch(id);
            setSelectedSutraId(id);
          }}
        />
      )}
    </div>
  );
}
