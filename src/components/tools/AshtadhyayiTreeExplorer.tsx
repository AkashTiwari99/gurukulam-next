'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, ChevronDown, ChevronRight, GitBranch, Search } from 'lucide-react';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import { normalizeSutraKey } from '@/lib/panini/paniniKnowledgeLink';
import {
  getSutraStructuralMeta,
  PANINI_FUNDAMENTALS_TREE,
  type FundamentalsTreeBranch,
  type FundamentalsTreeLeaf,
} from '@/lib/panini/paniniReferenceData';
import {
  loadAllSutrasIndex,
  loadCorpusExamplesForSutra,
  loadSutraCommentary,
  loadSutraDetail,
  normalizePhoneticInput,
  type CorpusSutraExample,
} from '@/lib/panini/paniniStudioClient';
import type {
  StudioSutraCommentaryEntry,
  StudioSutraDetail,
  StudioSutraIndexItem,
} from '@/lib/panini/paniniStudioTypes';

export interface AshtadhyayiTreeExplorerProps {
  readonly formatOut: (text: string) => string;
  readonly selectedSutraId: string;
  readonly onSelectSutraId: (sutraId: string) => void;
  readonly onJumpToMode: (
    mode: 'word' | 'dhatu' | 'sandhi' | 'pratyahara' | 'shastra' | 'course',
  ) => void;
}

const ADHYAYA_TITLES: Readonly<Record<string, string>> = {
  '1': 'Adhyāya 1 · Saṃjñā, Paribhāṣā & Kāraka',
  '2': 'Adhyāya 2 · Samāsa, Vibhakti & Luk',
  '3': 'Adhyāya 3 · Dhātu, Pratyaya & Kṛdanta',
  '4': 'Adhyāya 4 · Strīpratyaya & Taddhita',
  '5': 'Adhyāya 5 · Taddhita & Samāsānta',
  '6': 'Adhyāya 6 · Dvitva, Samprasāraṇa, Aṅga & Sandhi',
  '7': 'Adhyāya 7 · Pratyaya-Ādeśa, Guṇa & Vṛddhi',
  '8': 'Adhyāya 8 · Dvirvacana & Tripādī Phonology',
};

interface SutraRichState {
  readonly detail: StudioSutraDetail | null;
  readonly commentary: StudioSutraCommentaryEntry | null;
  readonly corpus: ReadonlyArray<CorpusSutraExample> | null;
}

type ActiveInlineTab = 'vritti' | 'examples' | 'bhashya' | 'navya';

export function AshtadhyayiTreeExplorer({
  formatOut,
  selectedSutraId,
  onSelectSutraId,
  onJumpToMode,
}: AshtadhyayiTreeExplorerProps): React.ReactElement {
  const [activeTreeView, setActiveTreeView] = React.useState<'split' | 'ashtadhyayi' | 'fundamentals'>('split');
  const [allSutras, setAllSutras] = React.useState<ReadonlyArray<StudioSutraIndexItem>>([]);
  const [indexLoading, setIndexLoading] = React.useState<boolean>(true);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [sutraOnlyMode, setSutraOnlyMode] = React.useState<boolean>(false);

  // Tree 1 expansion states: Adhyayas ('1'..'8'), Padas ('1.1'..'8.4'), and expanded Sutra drawer IDs
  const [openAdhyayas, setOpenAdhyayas] = React.useState<Readonly<Record<string, boolean>>>({ '1': true });
  const [openPadas, setOpenPadas] = React.useState<Readonly<Record<string, boolean>>>({ '1.1': true });
  const [expandedSutraId, setExpandedSutraId] = React.useState<string | null>(selectedSutraId || '1.1.1');
  const [inlineTabBySutra, setInlineTabBySutra] = React.useState<Readonly<Record<string, ActiveInlineTab>>>({});
  const [sutraRichCache, setSutraRichCache] = React.useState<Readonly<Record<string, SutraRichState>>>({});
  const richCacheRef = React.useRef<Record<string, SutraRichState>>({});

  // Tree 2 (Fundamentals, Techniques & Shastra Corpus) expansion states
  const [openBranches, setOpenBranches] = React.useState<Readonly<Record<string, boolean>>>({
    foundations: true,
    techniques: true,
    prakriyas: false,
    'shastras-files': false,
  });
  const [expandedLeafId, setExpandedLeafId] = React.useState<string | null>('maheshvara-14');

  // Load full 3,983-sutra index once
  const fetchSutraIndex = React.useCallback((): (() => void) => {
    let mounted = true;
    setIndexLoading(true);
    void loadAllSutrasIndex().then((items) => {
      if (!mounted) return;
      setAllSutras(items);
      setIndexLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  React.useEffect(() => fetchSutraIndex(), [fetchSutraIndex]);

  const hydrateSutraInline = React.useCallback(
    async (sutraId: string, includeCorpus = false): Promise<void> => {
      const existing = richCacheRef.current[sutraId];
      const hasBase = existing !== undefined;
      const hasCorpus = !includeCorpus || existing?.corpus !== null;
      if (hasBase && hasCorpus) return;

      const [detail, commentary, corpus] = await Promise.all([
        existing ? Promise.resolve(existing.detail) : loadSutraDetail(sutraId),
        existing ? Promise.resolve(existing.commentary) : loadSutraCommentary(sutraId),
        includeCorpus && (!existing || existing.corpus === null)
          ? loadCorpusExamplesForSutra(sutraId, 8)
          : Promise.resolve(existing?.corpus ?? null),
      ]);
      const nextEntry: SutraRichState = { detail, commentary, corpus };
      richCacheRef.current = { ...richCacheRef.current, [sutraId]: nextEntry };
      setSutraRichCache(richCacheRef.current);
    },
    [],
  );

  // Sync external selectedSutraId changes (e.g., clicked from Subanta / Dhatu / Sandhi / Shastra)
  React.useEffect(() => {
    if (!selectedSutraId) return;
    const parts = selectedSutraId.split('.');
    if (parts.length === 3) {
      const ad = parts[0]!;
      const padaKey = `${parts[0]}.${parts[1]}`;
      setOpenAdhyayas((prev) => (prev[ad] ? prev : { ...prev, [ad]: true }));
      setOpenPadas((prev) => (prev[padaKey] ? prev : { ...prev, [padaKey]: true }));
      setExpandedSutraId(selectedSutraId);
      void hydrateSutraInline(selectedSutraId, false);
    }
  }, [selectedSutraId, hydrateSutraInline]);

  // Scroll deep-linked / newly selected sutra row cleanly into view inside Tree 1
  React.useEffect(() => {
    if (!selectedSutraId || indexLoading || typeof document === 'undefined') return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`ashtadhyayi-sutra-row-${selectedSutraId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedSutraId, indexLoading]);

  // Filter sutras for Tree 1 (handles ASCII/Devanagari IDs, commas/slashes, 5-digit composite IDs, Sanskrit & English)
  const filteredSutras = React.useMemo(() => {
    const qRaw = searchQuery.trim().replace(/[[\]\s]+/g, ' ');
    if (!qRaw) return allSutras;
    const qDigitRaw = qRaw
      .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
      .replace(/[,/]/g, '.');
    const qNormId = normalizeSutraKey(qDigitRaw);
    const qCompact = qRaw.replace(/\s+/g, '');
    const qDev = normalizePhoneticInput(qRaw);
    const qLower = qRaw.toLowerCase();
    return allSutras.filter(
      (st) =>
        st.id === qDigitRaw ||
        st.id === qNormId ||
        st.id.startsWith(qDigitRaw) ||
        st.s.includes(qRaw) ||
        (qCompact.length > 0 && st.s.replace(/\s+/g, '').includes(qCompact)) ||
        (qDev.length > 0 && st.s.includes(qDev)) ||
        st.e.toLowerCase().includes(qLower),
    );
  }, [allSutras, searchQuery]);

  // Group into Adhyaya -> Pada -> Sutras
  const ashtadhyayiTree = React.useMemo(() => {
    const adMap = new Map<string, Map<string, StudioSutraIndexItem[]>>();
    for (const st of filteredSutras) {
      const [ad, pa] = st.id.split('.');
      if (!ad || !pa) continue;
      const padaKey = `${ad}.${pa}`;
      let pMap = adMap.get(ad);
      if (!pMap) {
        pMap = new Map();
        adMap.set(ad, pMap);
      }
      const list = pMap.get(padaKey) ?? [];
      list.push(st);
      pMap.set(padaKey, list);
    }
    return [...adMap.entries()].map(([adhyaya, pMap]) => {
      const padas = [...pMap.entries()].map(([padaKey, items]) => ({
        padaKey,
        items,
      }));
      const total = padas.reduce((acc, p) => acc + p.items.length, 0);
      return { adhyaya, total, padas };
    });
  }, [filteredSutras]);

  const jumpInsideTree = React.useCallback(
    (rawId: string): void => {
      const norm = rawId.trim().replace(/[[\]]/g, '');
      const parts = norm.split('.');
      if (parts.length !== 3) return;
      setSearchQuery('');
      setOpenAdhyayas((prev) => ({ ...prev, [parts[0]!]: true }));
      setOpenPadas((prev) => ({ ...prev, [`${parts[0]}.${parts[1]}`]: true }));
      setExpandedSutraId(norm);
      onSelectSutraId(norm);
      void hydrateSutraInline(norm, false);
    },
    [hydrateSutraInline, onSelectSutraId],
  );

  const toggleSutraInline = (sutraId: string): void => {
    if (expandedSutraId === sutraId) {
      setExpandedSutraId(null);
      return;
    }
    setExpandedSutraId(sutraId);
    onSelectSutraId(sutraId);
    void hydrateSutraInline(sutraId, false);
  };

  const handleSelectInlineTab = (sutraId: string, tab: ActiveInlineTab): void => {
    setInlineTabBySutra((prev) => ({ ...prev, [sutraId]: tab }));
    if (tab === 'examples') {
      void hydrateSutraInline(sutraId, true);
    } else {
      void hydrateSutraInline(sutraId, false);
    }
  };

  const showTree1 = activeTreeView === 'split' || activeTreeView === 'ashtadhyayi';
  const showTree2 = activeTreeView === 'split' || activeTreeView === 'fundamentals';

  return (
    <div
      role="tabpanel"
      id="studio-panel-sutra"
      aria-labelledby="studio-tab-sutra"
      className="space-y-4"
    >
      {/* Top Toolbar */}
      <div className="rounded-xl border border-border-subtle bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-medium text-textPrimary">
            Aṣṭādhyāyī Sūtra Tree &amp; Vyākaraṇa Knowledge Tree
          </h3>
          <p className="text-xs text-textSecondary">
            Read all 3,983 sūtras sequentially, expand examples &amp; Bhāṣya directly below any sūtra, or explore fundamentals and raw texts in the companion tree.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSutraOnlyMode((prev) => !prev)}
            aria-pressed={sutraOnlyMode}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              sutraOnlyMode
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            {sutraOnlyMode ? 'Sūtra-Only Reading (सूत्रमात्रम्)' : 'Sūtra + Gloss'}
          </button>

          <div className="flex rounded-lg border border-border-subtle bg-canvas p-0.5 text-xs">
            {(
              [
                ['split', 'Both Trees'],
                ['ashtadhyayi', 'Aṣṭādhyāyī Tree'],
                ['fundamentals', 'Fundamentals Tree'],
              ] as const
            ).map(([viewId, label]) => (
              <button
                key={viewId}
                type="button"
                onClick={() => setActiveTreeView(viewId)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeTreeView === viewId
                    ? 'bg-accent text-on-accent'
                    : 'text-textSecondary hover:text-textPrimary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          activeTreeView === 'split' ? 'xl:grid-cols-12' : ''
        }`}
      >
        {/* TREE 1: Complete Ashtadhyayi Hierarchical Sutra Tree */}
        {showTree1 && (
          <section
            aria-label="Ashtadhyayi Adhyaya Pada Sutra Tree"
            className={`rounded-xl border border-border-subtle bg-surface p-4 space-y-3 ${
              activeTreeView === 'split' ? 'xl:col-span-7' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 stroke-[1.5] text-textSecondary" aria-hidden="true" />
                <h4 className="text-sm font-medium text-textPrimary">
                  Tree 1 · Complete Aṣṭādhyāyī (Adhyāya → Pāda → Sūtra)
                </h4>
              </div>
              <span className="text-xs text-textMuted tabular-nums">
                {filteredSutras.length} / {allSutras.length || 3983} sūtras
              </span>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 stroke-[1.5] text-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="ashtadhyayi-tree-filter"
                name="ashtadhyayi-tree-filter"
                type="text"
                aria-label="Filter Ashtadhyayi tree"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter tree by sūtra ID (6.1.77), Sanskrit, IAST, or English..."
                className="h-9 w-full rounded-lg border border-border-subtle bg-canvas pl-9 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
            </div>

            {indexLoading ? (
              <p className="rounded-lg border border-border-subtle bg-canvas p-4 text-xs text-textMuted">
                Loading 3,983 sūtras into tree...
              </p>
            ) : allSutras.length === 0 ? (
              <div className="rounded-lg border border-border-subtle bg-canvas p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-textSecondary">
                <span>Could not load the Aṣṭādhyāyī sūtra index from local shards.</span>
                <button
                  type="button"
                  onClick={() => {
                    void fetchSutraIndex();
                  }}
                  className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 font-medium text-accent hover:border-accent transition-colors"
                >
                  Retry loading sūtras
                </button>
              </div>
            ) : ashtadhyayiTree.length === 0 ? (
              <p className="rounded-lg border border-border-subtle bg-canvas p-4 text-xs text-textMuted">
                No sūtras matched &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <ul className="space-y-2 max-h-[780px] overflow-y-auto pr-1">
                {ashtadhyayiTree.map(({ adhyaya, total, padas }) => {
                  const isAdOpen = Boolean(openAdhyayas[adhyaya]) || searchQuery.trim().length > 0;
                  return (
                    <li key={adhyaya} className="rounded-lg border border-border-subtle bg-canvas">
                      <button
                        type="button"
                        aria-expanded={isAdOpen}
                        onClick={() =>
                          setOpenAdhyayas((prev) => ({ ...prev, [adhyaya]: !prev[adhyaya] }))
                        }
                        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-surface/60 transition-colors"
                      >
                        <span className="flex items-center gap-2 text-xs font-medium text-textPrimary">
                          {isAdOpen ? (
                            <ChevronDown className="w-4 h-4 stroke-[1.5] text-textMuted" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-4 h-4 stroke-[1.5] text-textMuted" aria-hidden="true" />
                          )}
                          <span>{ADHYAYA_TITLES[adhyaya] ?? `Adhyāya ${adhyaya}`}</span>
                        </span>
                        <span className="text-xs text-textMuted tabular-nums">{total} sūtras</span>
                      </button>

                      {isAdOpen && (
                        <ul className="border-t border-border-subtle pl-4 pr-2 py-2 space-y-1.5">
                          {padas.map(({ padaKey, items }) => {
                            const isPadaOpen =
                              Boolean(openPadas[padaKey]) || searchQuery.trim().length > 0;
                            return (
                              <li key={padaKey} className="rounded-md border border-border-subtle bg-surface">
                                <button
                                  type="button"
                                  aria-expanded={isPadaOpen}
                                  onClick={() =>
                                    setOpenPadas((prev) => ({ ...prev, [padaKey]: !prev[padaKey] }))
                                  }
                                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-canvas/60 transition-colors"
                                >
                                  <span className="flex items-center gap-1.5 font-medium text-textSecondary">
                                    {isPadaOpen ? (
                                      <ChevronDown className="w-4 h-4 stroke-[1.5] text-textMuted" aria-hidden="true" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 stroke-[1.5] text-textMuted" aria-hidden="true" />
                                    )}
                                    <span>Pāda {padaKey}</span>
                                  </span>
                                  <span className="font-mono text-xs text-textMuted tabular-nums">
                                    {items.length}
                                  </span>
                                </button>

                                {isPadaOpen && (
                                  <ul className="border-t border-border-subtle divide-y divide-border-subtle">
                                    {items.map((st) => {
                                      const isExpanded = expandedSutraId === st.id;
                                      const rich = sutraRichCache[st.id];
                                      const activeTab = inlineTabBySutra[st.id] ?? 'vritti';
                                      const meta = getSutraStructuralMeta(st.id);

                                      return (
                                        <li key={st.id} id={`ashtadhyayi-sutra-row-${st.id}`} className="bg-surface">
                                          <button
                                            type="button"
                                            aria-expanded={isExpanded}
                                            onClick={() => toggleSutraInline(st.id)}
                                            className={`flex w-full items-start justify-between gap-3 px-3 py-2 text-left transition-colors ${
                                              isExpanded ? 'bg-accent-soft/50' : 'hover:bg-canvas/60'
                                            }`}
                                          >
                                            <div className="flex items-start gap-2 min-w-0">
                                              {isExpanded ? (
                                                <ChevronDown className="w-4 h-4 stroke-[1.5] text-accent flex-shrink-0 mt-0.5" aria-hidden="true" />
                                              ) : (
                                                <ChevronRight className="w-4 h-4 stroke-[1.5] text-textMuted flex-shrink-0 mt-0.5" aria-hidden="true" />
                                              )}
                                              <span className="font-mono text-xs font-medium text-accent tabular-nums flex-shrink-0 mt-0.5">
                                                {st.id}
                                              </span>
                                              <div className="min-w-0">
                                                <div className="font-devanagari text-sm font-medium text-textPrimary">
                                                  {st.s ? formatOut(st.s) : st.e ? st.e : `Sūtra ${st.id}`}
                                                </div>
                                                {!sutraOnlyMode && st.s && st.e && (
                                                  <div className="text-xs text-textSecondary line-clamp-1 mt-0.5">
                                                    {st.e}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                            {st.p > 0 && (
                                              <span className="rounded border border-border-subtle bg-canvas px-1.5 py-0.5 text-xs text-textMuted tabular-nums flex-shrink-0">
                                                {st.p} ex
                                              </span>
                                            )}
                                          </button>

                                          {/* INLINE STUDY DRAWER DIRECTLY BELOW THIS SUTRA */}
                                          {isExpanded && (
                                            <div className="border-t border-border-subtle bg-canvas px-4 py-3 space-y-3 text-xs">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap gap-1.5">
                                                  {(
                                                    [
                                                      ['vritti', 'Vṛtti & Meaning'],
                                                      ['examples', `Examples (${rich?.detail?.pr.length ?? st.p})`],
                                                      ['bhashya', 'Mahābhāṣya & Commentaries'],
                                                      ['navya', 'Navya Vyākaraṇa'],
                                                    ] as const
                                                  ).map(([tId, tLabel]) => (
                                                    <button
                                                      key={tId}
                                                      type="button"
                                                      onClick={() => handleSelectInlineTab(st.id, tId)}
                                                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                                                        activeTab === tId
                                                          ? 'bg-accent text-on-accent'
                                                          : 'border border-border-subtle bg-surface text-textSecondary hover:text-textPrimary'
                                                      }`}
                                                    >
                                                      {tLabel}
                                                    </button>
                                                  ))}
                                                </div>
                                                <span className="rounded border border-border-subtle bg-surface px-2 py-0.5 text-textMuted">
                                                  {meta.visibilityLabel}
                                                </span>
                                              </div>

                                              {!rich ? (
                                                <p className="text-textMuted">Loading Vṛtti, examples, and Bhāṣya...</p>
                                              ) : activeTab === 'vritti' ? (
                                                <div className="space-y-3">
                                                  {rich.detail?.e && (
                                                    <p className="text-textPrimary leading-relaxed">
                                                      <SanskritRichText
                                                        text={rich.detail.e}
                                                        formatOut={formatOut}
                                                        onSelectSutra={jumpInsideTree}
                                                      />
                                                    </p>
                                                  )}
                                                  {rich.detail?.k && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Siddhānta Kaumudī</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed">
                                                        <SanskritRichText
                                                          text={rich.detail.k}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.detail?.l && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Laghu Siddhānta Kaumudī</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed">
                                                        <SanskritRichText
                                                          text={rich.detail.l}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.detail?.ks && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Kāśikā Vṛtti</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed max-h-60 overflow-y-auto whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.detail.ks}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.detail && rich.detail.refs.length > 0 && (
                                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                                      <span className="text-textMuted">Referenced sūtras:</span>
                                                      {rich.detail.refs.map((refId) => (
                                                        <button
                                                          key={refId}
                                                          type="button"
                                                          onClick={() => jumpInsideTree(refId)}
                                                          className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-accent hover:border-accent"
                                                        >
                                                          {refId}
                                                        </button>
                                                      ))}
                                                    </div>
                                                  )}
                                                </div>
                                              ) : activeTab === 'examples' ? (
                                                <div className="space-y-3">
                                                  {rich.detail && rich.detail.pr.length > 0 ? (
                                                    <ul className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface">
                                                      {rich.detail.pr.map((p, idx) => (
                                                        <li key={`${p.word}-${idx}`} className="p-2.5 space-y-0.5">
                                                          <div className="font-devanagari font-medium text-textPrimary">
                                                            {formatOut(p.word)} —{' '}
                                                            <span className="font-normal text-textSecondary">
                                                              {formatOut(p.text)} ({p.loc})
                                                            </span>
                                                          </div>
                                                          {p.ref && (
                                                            <div className="font-devanagari text-textMuted">
                                                              {formatOut(p.ref)}
                                                            </div>
                                                          )}
                                                        </li>
                                                      ))}
                                                    </ul>
                                                  ) : (
                                                    <p className="text-textMuted">No Kāvya Prayogas indexed on this sūtra.</p>
                                                  )}

                                                  {rich.corpus && rich.corpus.length > 0 && (
                                                    <div className="space-y-1.5">
                                                      <div className="font-medium text-textPrimary">
                                                        Vālmīki Rāmāyaṇa Corpus Occurrences ({rich.corpus.length})
                                                      </div>
                                                      <ul className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface">
                                                        {rich.corpus.map((ex, idx) => (
                                                          <li key={`${ex.verseId}-${idx}`} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                                                            <div className="space-y-0.5">
                                                              <div className="font-mono text-textMuted">
                                                                Rāmāyaṇa {ex.verseId} ·{' '}
                                                                <span className="text-textPrimary">{ex.matchedText}</span>
                                                              </div>
                                                              <div className="text-textSecondary">{ex.explanation}</div>
                                                            </div>
                                                            <Link
                                                              href={ex.routeHref ?? `/books/ramayana/${ex.kandaSlug}/sarga-${ex.sargaNumber}`}
                                                              className="inline-flex items-center gap-1 text-accent font-medium hover:underline"
                                                            >
                                                              <span>Open Sarga</span>
                                                              <ArrowRight className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
                                                            </Link>
                                                          </li>
                                                        ))}
                                                      </ul>
                                                    </div>
                                                  )}
                                                </div>
                                              ) : activeTab === 'bhashya' ? (
                                                <div className="space-y-3 max-h-72 overflow-y-auto">
                                                  {rich.commentary?.bh && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Mahābhāṣya</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.bh}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.commentary?.tb && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Tattvabodhinī</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.tb}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.commentary?.pm && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Padamañjarī</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.pm}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {!rich.commentary?.bh && !rich.commentary?.tb && !rich.commentary?.pm && (
                                                    <p className="text-textMuted">No Bhāṣya, Tattvabodhinī, or Padamañjarī recorded.</p>
                                                  )}
                                                </div>
                                              ) : (
                                                <div className="space-y-3 max-h-72 overflow-y-auto">
                                                  {rich.commentary?.prm && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Prauḍhamanoramā</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.prm}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.commentary?.lss && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Laghuśabdenduśekhara</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.lss}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {rich.commentary?.su && (
                                                    <div className="rounded-md border border-border-subtle bg-surface p-3 space-y-1">
                                                      <div className="font-medium text-textMuted">Sudhā</div>
                                                      <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                                                        <SanskritRichText
                                                          text={rich.commentary.su}
                                                          formatOut={formatOut}
                                                          onSelectSutra={jumpInsideTree}
                                                        />
                                                      </div>
                                                    </div>
                                                  )}
                                                  {!rich.commentary?.prm && !rich.commentary?.lss && !rich.commentary?.su && (
                                                    <p className="text-textMuted">No Navya-Vyākaraṇa sub-commentary recorded.</p>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TREE 2: Paninian Fundamentals, Techniques & Raw Texts Tree */}
        {showTree2 && (
          <section
            aria-label="Paninian Fundamentals, Techniques, and Shastra Corpus Tree"
            className={`rounded-xl border border-border-subtle bg-surface p-4 space-y-3 ${
              activeTreeView === 'split' ? 'xl:col-span-5' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 stroke-[1.5] text-textSecondary" aria-hidden="true" />
                <h4 className="text-sm font-medium text-textPrimary">
                  Tree 2 · Fundamentals, Techniques &amp; Śāstra Files
                </h4>
              </div>
              <span className="text-xs text-textMuted tabular-nums">
                {PANINI_FUNDAMENTALS_TREE.length} modules
              </span>
            </div>

            <ul className="space-y-2 max-h-[780px] overflow-y-auto pr-1">
              {PANINI_FUNDAMENTALS_TREE.map((branch: FundamentalsTreeBranch) => {
                const isBranchOpen = Boolean(openBranches[branch.id]);
                return (
                  <li key={branch.id} className="rounded-lg border border-border-subtle bg-canvas">
                    <button
                      type="button"
                      aria-expanded={isBranchOpen}
                      onClick={() =>
                        setOpenBranches((prev) => ({ ...prev, [branch.id]: !prev[branch.id] }))
                      }
                      className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-surface/60 transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        {isBranchOpen ? (
                          <ChevronDown className="w-4 h-4 stroke-[1.5] text-textMuted flex-shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4 stroke-[1.5] text-textMuted flex-shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <div>
                          <div className="text-xs font-medium text-textPrimary">{branch.title}</div>
                          <div className="font-devanagari text-xs text-textMuted">{formatOut(branch.sanskritLabel)}</div>
                        </div>
                      </div>
                      <span className="text-xs text-textMuted tabular-nums flex-shrink-0">
                        {branch.items.length}
                      </span>
                    </button>

                    {isBranchOpen && (
                      <ul className="border-t border-border-subtle pl-4 pr-2 py-2 space-y-1.5">
                        {branch.items.map((leaf: FundamentalsTreeLeaf) => {
                          const isLeafOpen = expandedLeafId === leaf.id;
                          return (
                            <li key={leaf.id} className="rounded-md border border-border-subtle bg-surface">
                              <button
                                type="button"
                                aria-expanded={isLeafOpen}
                                onClick={() =>
                                  setExpandedLeafId((prev) => (prev === leaf.id ? null : leaf.id))
                                }
                                className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition-colors ${
                                  isLeafOpen ? 'bg-accent-soft/50' : 'hover:bg-canvas/60'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  {isLeafOpen ? (
                                    <ChevronDown className="w-4 h-4 stroke-[1.5] text-accent flex-shrink-0 mt-0.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 stroke-[1.5] text-textMuted flex-shrink-0 mt-0.5" aria-hidden="true" />
                                  )}
                                  <div>
                                    <div className="text-xs font-medium text-textPrimary">{leaf.title}</div>
                                    <div className="font-devanagari text-xs text-textSecondary">
                                      {formatOut(leaf.sanskritLabel)}
                                    </div>
                                  </div>
                                </div>
                              </button>

                              {isLeafOpen && (
                                <div className="border-t border-border-subtle bg-canvas px-3 py-3 space-y-2.5 text-xs">
                                  <p className="text-textSecondary leading-relaxed">{leaf.summary}</p>
                                  <ul className="space-y-1 list-disc pl-4 text-textPrimary">
                                    {leaf.techniquePoints.map((pt) => (
                                      <li key={pt} className="font-devanagari leading-relaxed">
                                        {formatOut(pt)}
                                      </li>
                                    ))}
                                  </ul>
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span className="text-textMuted">Key sūtras:</span>
                                    {leaf.keySutras.map((sid) => (
                                      <button
                                        key={sid}
                                        type="button"
                                        onClick={() => jumpInsideTree(sid)}
                                        className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-accent hover:border-accent"
                                      >
                                        {sid}
                                      </button>
                                    ))}
                                  </div>
                                  {leaf.targetMode && leaf.targetLabel && (
                                    <button
                                      type="button"
                                      onClick={() => onJumpToMode(leaf.targetMode!)}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-accent bg-accent-soft px-3 py-1.5 font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors"
                                    >
                                      <span>{leaf.targetLabel}</span>
                                      <ArrowRight className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
