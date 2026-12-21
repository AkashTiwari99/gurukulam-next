'use client';

import * as React from 'react';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import {
  loadBhushanasara,
  loadLinganushasanam,
  loadMahabhashyam,
  loadVakyapadiyaKanda,
} from '@/lib/panini/paniniStudioClient';
import type {
  StudioBhushanasaraItem,
  StudioLinganushasanaItem,
  StudioMahabhashyaChunk,
  StudioVakyapadiyaKandaShard,
} from '@/lib/panini/paniniStudioTypes';

type ShastraTextId = 'mahabhashyam' | 'vakyapadeeyam' | 'bhushanasara' | 'linganushasanam';

interface ShastraDarshanaTabProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectSutra: (sutraId: string) => void;
}

const SHASTRA_TEXTS: ReadonlyArray<{ readonly id: ShastraTextId; readonly label: string }> = [
  { id: 'mahabhashyam', label: 'Mahābhāṣya (Paspaśāhnika)' },
  { id: 'vakyapadeeyam', label: 'Vākyapadīyam + Svopajña' },
  { id: 'bhushanasara', label: 'Vaiyākaraṇa-Bhūṣaṇasāra' },
  { id: 'linganushasanam', label: 'Liṅgānuśāsanam' },
];

const KANDA3_SAMUDDESHA: Readonly<Record<string, string>> = {
  '1': 'जातिसमुद्देशः',
  '2': 'द्रव्यसमुद्देशः',
  '3': 'संबन्धसमुद्देशः',
  '4': 'भूयोद्रव्यसमुद्देशः',
  '5': 'गुणसमुद्देशः',
  '6': 'दिक्समुद्देशः',
  '7': 'साधनसमुद्देशः',
  '8': 'क्रियासमुद्देशः',
  '9': 'कालसमुद्देशः',
  '10': 'पुरुषसमुद्देशः',
  '11': 'संख्यासमुद्देशः',
  '12': 'उपग्रहसमुद्देशः',
  '13': 'लिङ्गसमुद्देशः',
  '14': 'वृत्तिसमुद्देशः',
};

const INITIAL_PAGE_LIMIT: Readonly<Record<ShastraTextId, number>> = {
  mahabhashyam: 40,
  vakyapadeeyam: 50,
  bhushanasara: 40,
  linganushasanam: 80,
};

export function ShastraDarshanaTab({
  formatOut,
  onSelectSutra,
}: ShastraDarshanaTabProps) {
  const [textId, setTextId] = React.useState<ShastraTextId>('mahabhashyam');
  const [query, setQuery] = React.useState<string>('');
  const [vpKanda, setVpKanda] = React.useState<'1' | '2' | '3'>('1');
  const [adhikaranaFilter, setAdhikaranaFilter] = React.useState<string>('ALL');
  const [samuddeshaFilter, setSamuddeshaFilter] = React.useState<string>('ALL');
  const [visibleCount, setVisibleCount] = React.useState<number>(INITIAL_PAGE_LIMIT.mahabhashyam);
  const [loading, setLoading] = React.useState<boolean>(false);

  const [mbChunks, setMbChunks] = React.useState<ReadonlyArray<StudioMahabhashyaChunk>>([]);
  const [vpShard, setVpShard] = React.useState<StudioVakyapadiyaKandaShard | null>(null);
  const [bhushana, setBhushana] = React.useState<ReadonlyArray<StudioBhushanasaraItem>>([]);
  const [linga, setLinga] = React.useState<ReadonlyArray<StudioLinganushasanaItem>>([]);
  const [expandedCommentKey, setExpandedCommentKey] = React.useState<string>('');

  React.useEffect(() => {
    setVisibleCount(INITIAL_PAGE_LIMIT[textId]);
  }, [textId, vpKanda, query, adhikaranaFilter, samuddeshaFilter]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    if (textId === 'mahabhashyam') {
      void loadMahabhashyam().then((items) => {
        if (!active) return;
        setMbChunks(items);
        setLoading(false);
      });
    } else if (textId === 'vakyapadeeyam') {
      void loadVakyapadiyaKanda(vpKanda).then((shard) => {
        if (!active) return;
        setVpShard(shard);
        setLoading(false);
      });
    } else if (textId === 'bhushanasara') {
      void loadBhushanasara().then((items) => {
        if (!active) return;
        setBhushana(items);
        setLoading(false);
      });
    } else {
      void loadLinganushasanam().then((items) => {
        if (!active) return;
        setLinga(items);
        setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, [textId, vpKanda]);

  const mbAdhikaranas = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mbChunks) {
      const idStr = String(m.adhikarana_id);
      if (!map.has(idStr)) map.set(idStr, m.adhikarana_name);
    }
    return [...map.entries()];
  }, [mbChunks]);

  const allFilteredMb = React.useMemo(() => {
    const q = query.trim();
    return mbChunks.filter(
      (m) =>
        (adhikaranaFilter === 'ALL' || String(m.adhikarana_id) === adhikaranaFilter) &&
        (!q ||
          m.adhikarana_name.includes(q) ||
          m.bhashya.includes(q) ||
          (m.pradeep?.includes(q) ?? false)),
    );
  }, [mbChunks, query, adhikaranaFilter]);
  const filteredMb = React.useMemo(() => allFilteredMb.slice(0, visibleCount), [allFilteredMb, visibleCount]);

  const allFilteredVp = React.useMemo(() => {
    if (!vpShard) return [];
    const q = query.trim();
    return vpShard.items.filter(
      (it) =>
        (vpKanda !== '3' || samuddeshaFilter === 'ALL' || it.samuddesh === samuddeshaFilter) &&
        (!q ||
          it.text.includes(q) ||
          it.samuddesh.includes(q) ||
          (KANDA3_SAMUDDESHA[it.samuddesh]?.includes(q) ?? false) ||
          it.id === q ||
          (vpShard.swopajna[`${it.kanda}.${it.id}`]?.includes(q) ?? false)),
    );
  }, [vpShard, query, vpKanda, samuddeshaFilter]);
  const filteredVp = React.useMemo(() => allFilteredVp.slice(0, visibleCount), [allFilteredVp, visibleCount]);

  const allFilteredBhushana = React.useMemo(() => {
    const q = query.trim();
    return bhushana.filter(
      (b) =>
        !q ||
        b.section.includes(q) ||
        b.kaarika.includes(q) ||
        b.vyakhyaa.includes(q),
    );
  }, [bhushana, query]);
  const filteredBhushana = React.useMemo(
    () => allFilteredBhushana.slice(0, visibleCount),
    [allFilteredBhushana, visibleCount],
  );

  const allFilteredLinga = React.useMemo(() => {
    const q = query.trim();
    return linga.filter((l) => !q || l.sutra.includes(q) || l.adhikaar.includes(q) || l.id === q);
  }, [linga, query]);
  const filteredLinga = React.useMemo(
    () => allFilteredLinga.slice(0, visibleCount),
    [allFilteredLinga, visibleCount],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Classical Shastra texts">
            {SHASTRA_TEXTS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={textId === t.id}
                onClick={() => {
                  setTextId(t.id);
                  setQuery('');
                  setAdhikaranaFilter('ALL');
                  setSamuddeshaFilter('ALL');
                  setExpandedCommentKey('');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  textId === t.id
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input
            id="shastra-search-input"
            name="shastra-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search text or topic"
            aria-label="Search Shastra text"
            className="w-full sm:w-56 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
          />
        </div>

        {textId === 'mahabhashyam' && mbAdhikaranas.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <label htmlFor="mb-adhikarana-filter" className="text-xs text-textMuted">
              Adhikaraṇa filter
            </label>
            <select
              id="mb-adhikarana-filter"
              name="mb-adhikarana-filter"
              value={adhikaranaFilter}
              onChange={(e) => setAdhikaranaFilter(e.target.value)}
              className="w-full sm:w-auto max-w-md rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
            >
              <option value="ALL">All Adhikaraṇas</option>
              {mbAdhikaranas.map(([idStr, name]) => (
                <option key={idStr} value={idStr}>
                  {formatOut(name)}
                </option>
              ))}
            </select>
          </div>
        )}

        {textId === 'vakyapadeeyam' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['1', 'Kāṇḍa 1 (Brahmakāṇḍa)'],
                  ['2', 'Kāṇḍa 2 (Vākyakāṇḍa)'],
                  ['3', 'Kāṇḍa 3 (Prakīrṇakāṇḍa)'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setVpKanda(k);
                    setSamuddeshaFilter('ALL');
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    vpKanda === k
                      ? 'bg-accent text-on-accent'
                      : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {vpKanda === '3' && (
              <select
                id="vp-samuddesha-filter"
                name="vp-samuddesha-filter"
                aria-label="Filter Kanda 3 Samuddesha"
                value={samuddeshaFilter}
                onChange={(e) => setSamuddeshaFilter(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
              >
                <option value="ALL">All Samuddeśas</option>
                {Object.entries(KANDA3_SAMUDDESHA).map(([num, label]) => (
                  <option key={num} value={num}>
                    {formatOut(label)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {loading && (
        <div className="rounded-xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
          Loading Shastra shard
        </div>
      )}

      {!loading && textId === 'mahabhashyam' && (
        filteredMb.length === 0 ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
            No Mahābhāṣya sections matched your filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredMb
              .reduce<Array<{ adhikaranaName: string; chunks: Array<(typeof filteredMb)[number]> }>>(
                (acc, item) => {
                  const last = acc[acc.length - 1];
                  if (last && last.adhikaranaName === item.adhikarana_name) {
                    last.chunks.push(item);
                  } else {
                    acc.push({ adhikaranaName: item.adhikarana_name, chunks: [item] });
                  }
                  return acc;
                },
                [],
              )
              .map((group, gIdx) => (
                <section
                  key={`${group.adhikaranaName}-${gIdx}`}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4"
                >
                  <header className="border-b border-border-subtle pb-2.5 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-accent font-devanagari">
                      {formatOut('अधिकरणम्')} · {formatOut(group.adhikaranaName)}
                    </h4>
                    <span className="text-xs text-textMuted tabular-nums">
                      {group.chunks.length} {group.chunks.length === 1 ? 'khaṇḍa' : 'khaṇḍas'}
                    </span>
                  </header>
                  <div className="divide-y divide-border-subtle space-y-4">
                    {group.chunks.map((m, cIdx) => {
                      const k = `mb-${m.chunk_id}`;
                      const open = expandedCommentKey === k;
                      return (
                        <div key={k} className={cIdx > 0 ? 'pt-4 space-y-3' : 'space-y-3'}>
                          <p className="font-devanagari text-sm text-textPrimary leading-7 whitespace-pre-line">
                            <SanskritRichText
                              text={m.bhashya}
                              formatOut={formatOut}
                              onSelectSutra={onSelectSutra}
                            />
                          </p>
                          {(m.pradeep || m.uddyot) && (
                            <div>
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => setExpandedCommentKey(open ? '' : k)}
                                className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-textSecondary hover:border-border-strong hover:text-textPrimary transition-colors"
                              >
                                {open ? 'Hide Pradīpa / Uddyota' : 'Show Pradīpa / Uddyota'}
                              </button>
                            </div>
                          )}
                          {open && (
                            <div className="space-y-2 border-t border-border-subtle pt-3 text-xs">
                              {m.pradeep && (
                                <div className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-1">
                                  <div className="font-medium text-textMuted">Kaiyaṭa Pradīpa</div>
                                  <p className="font-devanagari text-textSecondary leading-relaxed whitespace-pre-line">
                                    <SanskritRichText
                                      text={m.pradeep}
                                      formatOut={formatOut}
                                      onSelectSutra={onSelectSutra}
                                    />
                                  </p>
                                </div>
                              )}
                              {m.uddyot && (
                                <div className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-1">
                                  <div className="font-medium text-textMuted">Nāgeśa Uddyota</div>
                                  <p className="font-devanagari text-textSecondary leading-relaxed whitespace-pre-line">
                                    <SanskritRichText
                                      text={m.uddyot}
                                      formatOut={formatOut}
                                      onSelectSutra={onSelectSutra}
                                    />
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            <ShastraPaginationBar
              shown={filteredMb.length}
              total={allFilteredMb.length}
              step={40}
              onLoadMore={() => setVisibleCount((c) => c + 40)}
              onShowAll={() => setVisibleCount(allFilteredMb.length)}
            />
          </div>
        )
      )}

      {!loading && textId === 'vakyapadeeyam' && vpShard && (
        filteredVp.length === 0 ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
            No Vākyapadīyam kārikās matched your filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredVp.map((it) => {
              const swKey = `${it.kanda}.${it.id}`;
              const swText = vpShard.swopajna[swKey];
              const open = expandedCommentKey === `vp-${swKey}`;
              const samuddeshaTitle = it.samuddesh
                ? KANDA3_SAMUDDESHA[it.samuddesh]
                  ? formatOut(KANDA3_SAMUDDESHA[it.samuddesh]!)
                  : formatOut(it.samuddesh)
                : '';
              const kandaLabel = it.kanda === '1' ? 'Brahmakāṇḍa' : it.kanda === '2' ? 'Vākyakāṇḍa' : 'Prakīrṇakāṇḍa';
              return (
                <article
                  key={`${it.num}-${swKey}`}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-textMuted">
                      Vākyapadīyam · {kandaLabel}{samuddeshaTitle ? ` · ${samuddeshaTitle}` : ''}
                    </span>
                    {swText && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedCommentKey(open ? '' : `vp-${swKey}`)}
                        className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-medium text-textSecondary hover:border-border-strong hover:text-textPrimary transition-colors"
                      >
                        {open ? 'Hide Svopajña Vṛtti' : 'Show Svopajña Vṛtti'}
                      </button>
                    )}
                  </div>
                  <p className="font-devanagari text-base text-textPrimary leading-relaxed">
                    <SanskritRichText
                      text={it.text}
                      formatOut={formatOut}
                      onSelectSutra={onSelectSutra}
                    />
                  </p>
                  {it.artha && (
                    <p className="font-devanagari text-xs text-textSecondary">{formatOut(it.artha)}</p>
                  )}
                  {open && swText && (
                    <div className="rounded-lg border border-border-subtle bg-canvas p-3.5 text-xs font-devanagari text-textSecondary leading-relaxed">
                      <SanskritRichText
                        text={swText}
                        formatOut={formatOut}
                        onSelectSutra={onSelectSutra}
                      />
                    </div>
                  )}
                </article>
              );
            })}
            <ShastraPaginationBar
              shown={filteredVp.length}
              total={allFilteredVp.length}
              step={50}
              onLoadMore={() => setVisibleCount((c) => c + 50)}
              onShowAll={() => setVisibleCount(allFilteredVp.length)}
            />
          </div>
        )
      )}

      {!loading && textId === 'bhushanasara' && (
        filteredBhushana.length === 0 ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-5 text-xs text-textMuted">
            No Bhūṣaṇasāra entries matched your filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBhushana.map((b) => {
              const k = `bh-${b.num}`;
              const open = expandedCommentKey === k;
              return (
                <article
                  key={k}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-devanagari font-medium text-textMuted">
                      {formatOut(b.section || (b.num === 0 ? 'मङ्गलाचरणम्' : 'वैय्याकरणभूषणसारः'))}
                    </span>
                    {b.vyakhyaa && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedCommentKey(open ? '' : k)}
                        className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 font-medium text-textSecondary hover:border-border-strong hover:text-textPrimary transition-colors"
                      >
                        {open ? 'Hide Vyākhyā' : 'Show Vyākhyā'}
                      </button>
                    )}
                  </div>
                  {b.prelude && (
                    <p className="font-devanagari text-xs text-textSecondary">
                      <SanskritRichText
                        text={b.prelude}
                        formatOut={formatOut}
                        onSelectSutra={onSelectSutra}
                      />
                    </p>
                  )}
                  <p className="font-devanagari text-base text-textPrimary leading-relaxed whitespace-pre-line">
                    <SanskritRichText
                      text={b.kaarika}
                      formatOut={formatOut}
                      onSelectSutra={onSelectSutra}
                    />
                  </p>
                  {open && b.vyakhyaa && (
                    <div className="rounded-lg border border-border-subtle bg-canvas p-3.5 text-xs font-devanagari text-textSecondary leading-relaxed whitespace-pre-line">
                      <SanskritRichText
                        text={b.vyakhyaa}
                        formatOut={formatOut}
                        onSelectSutra={onSelectSutra}
                      />
                    </div>
                  )}
                </article>
              );
            })}
            <ShastraPaginationBar
              shown={filteredBhushana.length}
              total={allFilteredBhushana.length}
              step={40}
              onLoadMore={() => setVisibleCount((c) => c + 40)}
              onShowAll={() => setVisibleCount(allFilteredBhushana.length)}
            />
          </div>
        )
      )}

      {!loading && textId === 'linganushasanam' && (
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
            <span>Liṅgānuśāsanam Sūtras</span>
            <span>Showing {filteredLinga.length} of {allFilteredLinga.length} (total {linga.length})</span>
          </div>
          {filteredLinga.length === 0 ? (
            <p className="text-xs text-textMuted py-4">No sūtras matched your filter.</p>
          ) : (
          <>
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-96 overflow-y-auto text-xs">
              {filteredLinga.map((l) => (
                <li
                  key={l.id}
                  className="p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-devanagari text-textMuted">
                      {l.adhikaar ? formatOut(l.adhikaar) : formatOut('लिङ्गानुशासनम्')}
                    </div>
                  </div>
                  <div className="font-devanagari text-sm text-textPrimary leading-relaxed">
                    <SanskritRichText
                      text={l.sutra}
                      formatOut={formatOut}
                      onSelectSutra={onSelectSutra}
                    />
                  </div>
                  {l.sk && (
                    <div className="font-devanagari text-xs text-textSecondary leading-relaxed">
                      <span className="font-sans text-textMuted mr-1.5">Siddhānta Kaumudī:</span>
                      {formatOut(l.sk)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <ShastraPaginationBar
              shown={filteredLinga.length}
              total={allFilteredLinga.length}
              step={80}
              onLoadMore={() => setVisibleCount((c) => c + 80)}
              onShowAll={() => setVisibleCount(allFilteredLinga.length)}
            />
          </>
          )}
        </div>
      )}
    </div>
  );
}

function ShastraPaginationBar({
  shown,
  total,
  step,
  onLoadMore,
  onShowAll,
}: {
  readonly shown: number;
  readonly total: number;
  readonly step: number;
  readonly onLoadMore: () => void;
  readonly onShowAll: () => void;
}): React.ReactElement | null {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-xs">
      <span className="text-textMuted tabular-nums">
        Showing {shown} of {total} entries
      </span>
      {shown < total && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLoadMore}
            className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 font-medium text-textPrimary hover:border-border-strong transition-colors"
          >
            Show next {Math.min(step, total - shown)}
          </button>
          <button
            type="button"
            onClick={onShowAll}
            className="rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 font-medium text-accent hover:border-accent transition-colors"
          >
            Show all ({total})
          </button>
        </div>
      )}
    </div>
  );
}
