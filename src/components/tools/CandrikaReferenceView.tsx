'use client';

import * as React from 'react';
import { ArrowRight, BookMarked, Layers } from 'lucide-react';
import {
  loadAkhyataCandrika,
  loadUpasargaCandrika,
} from '@/lib/panini/paniniStudioClient';
import type {
  StudioAkhyataKanda,
  StudioUpasargaGroup,
} from '@/lib/panini/paniniStudioTypes';

type CandrikaSubMode = 'upasarga' | 'akhyata';

interface CandrikaReferenceViewProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectDhatuCode?: (code: string) => void;
}

function renderCleanExample(raw: string, formatOut: (text: string) => string): React.ReactNode {
  const parts = raw.split(/(<hl>.*?<\/hl>)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('<hl>') && part.endsWith('</hl>')) {
      const inner = part.slice(4, -5);
      return (
        <span key={idx} className="text-textPrimary font-medium">
          {formatOut(inner)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{formatOut(part)}</React.Fragment>;
  });
}

export function CandrikaReferenceView({
  formatOut,
  onSelectDhatuCode,
}: CandrikaReferenceViewProps) {
  const [subMode, setSubMode] = React.useState<CandrikaSubMode>('upasarga');
  const [query, setQuery] = React.useState<string>('');
  const [upasargaGroups, setUpasargaGroups] = React.useState<ReadonlyArray<StudioUpasargaGroup>>([]);
  const [selectedGroupName, setSelectedGroupName] = React.useState<string>('प्र');
  const [akhyataKandas, setAkhyataKandas] = React.useState<ReadonlyArray<StudioAkhyataKanda>>([]);
  const [selectedKandaIdx, setSelectedKandaIdx] = React.useState<number>(0);
  const [loading, setLoading] = React.useState<boolean>(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    if (subMode === 'upasarga' && upasargaGroups.length === 0) {
      void loadUpasargaCandrika().then((groups) => {
        if (!active) return;
        setUpasargaGroups(groups);
        if (groups.length > 0 && !groups.some((g) => g.name === selectedGroupName)) {
          setSelectedGroupName(groups[0]!.name);
        }
        setLoading(false);
      });
    } else if (subMode === 'akhyata' && akhyataKandas.length === 0) {
      void loadAkhyataCandrika().then((kandas) => {
        if (!active) return;
        setAkhyataKandas(kandas);
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [subMode, upasargaGroups.length, akhyataKandas.length, selectedGroupName]);

  const activeGroup = React.useMemo(
    () => upasargaGroups.find((g) => g.name === selectedGroupName) ?? upasargaGroups[0] ?? null,
    [upasargaGroups, selectedGroupName],
  );

  const filteredUpasargaItems = React.useMemo(() => {
    if (!activeGroup) return [];
    const q = query.trim();
    if (!q) return activeGroup.data.slice(0, 40);
    return activeGroup.data
      .filter((it) => it.dhatu.includes(q) || it.artha.includes(q))
      .slice(0, 40);
  }, [activeGroup, query]);

  const filteredAkhyataVargas = React.useMemo(() => {
    const kanda = akhyataKandas[selectedKandaIdx];
    if (!kanda) return [];
    const q = query.trim();
    return kanda.vargas
      .map((v) => ({
        ...v,
        shlokas: v.shlokas.filter(
          (sh) =>
            !q ||
            sh.text.includes(q) ||
            sh.verbs.some(
              (vb) =>
                vb.artha.includes(q) || vb.entries.some((e) => e.form.includes(q) || e.dhatu_id.includes(q)),
            ),
        ),
      }))
      .filter((v) => v.shlokas.length > 0);
  }, [akhyataKandas, selectedKandaIdx, query]);

  return (
    <div className="rounded-2xl border border-border-subtle bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubMode('upasarga');
              setQuery('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              subMode === 'upasarga'
                ? 'bg-accent text-on-accent'
                : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            <Layers className="w-4 h-4" strokeWidth={1.5} />
            <span>Upasargārtha Candrikā (236)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubMode('akhyata');
              setQuery('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              subMode === 'akhyata'
                ? 'bg-accent text-on-accent'
                : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            <BookMarked className="w-4 h-4" strokeWidth={1.5} />
            <span>Ākhyāta Candrikā (Verb Thesaurus)</span>
          </button>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={subMode === 'upasarga' ? 'Filter dhātu or artha' : 'Filter meaning or verb'}
          aria-label="Filter Candrika entries"
          className="w-56 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary focus:border-accent focus:outline-none"
        />
      </div>

      {loading && <p className="text-xs text-textMuted">Loading Candrikā shard…</p>}

      {!loading && subMode === 'upasarga' && upasargaGroups.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {upasargaGroups.slice(0, 64).map((grp) => (
              <button
                key={`${grp.num}-${grp.name}`}
                type="button"
                onClick={() => setSelectedGroupName(grp.name)}
                className={`rounded-lg px-2.5 py-1 text-xs font-devanagari transition-colors ${
                  selectedGroupName === grp.name
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {formatOut(grp.name)} ({grp.data.length})
              </button>
            ))}
          </div>

          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {filteredUpasargaItems.map((item, idx) => (
              <div
                key={`${item.dhatu}-${idx}`}
                className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-devanagari text-sm font-semibold text-textPrimary">
                    {formatOut(item.dhatu)} — <span className="font-normal text-textSecondary">{formatOut(item.artha)}</span>
                  </div>
                  {item.baseindex && onSelectDhatuCode && (
                    <button
                      type="button"
                      onClick={() => onSelectDhatuCode(item.baseindex!)}
                      className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[11px] text-accent hover:border-accent"
                    >
                      <span>{item.baseindex}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {item.examples.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-border-subtle text-textSecondary">
                    {item.examples.map((ex, eIdx) => (
                      <li key={eIdx} className="font-devanagari leading-relaxed">
                        {renderCleanExample(ex, formatOut)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && subMode === 'akhyata' && akhyataKandas.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {akhyataKandas.map((k, idx) => (
              <button
                key={k.kanda_id}
                type="button"
                onClick={() => setSelectedKandaIdx(idx)}
                className={`rounded-lg px-3 py-1 text-xs font-devanagari transition-colors ${
                  selectedKandaIdx === idx
                    ? 'bg-accent text-on-accent'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {formatOut(k.kanda_name)}
              </button>
            ))}
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {filteredAkhyataVargas.map((varga) => (
              <div key={varga.varga_id} className="space-y-2">
                <div className="text-xs font-semibold text-accent font-devanagari">
                  {formatOut(varga.varga_name)}
                </div>
                {varga.shlokas.slice(0, 20).map((sh) => (
                  <div
                    key={`${varga.varga_id}-${sh.num}`}
                    className="rounded-xl border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs"
                  >
                    <p className="font-devanagari text-sm text-textPrimary leading-relaxed">
                      {formatOut(sh.text)}
                    </p>
                    <div className="space-y-1.5">
                      {sh.verbs.map((vg, vIdx) => (
                        <div key={vIdx} className="flex flex-wrap items-center gap-1.5">
                          <span className="font-devanagari font-medium text-textSecondary">
                            {formatOut(vg.artha)}:
                          </span>
                          {vg.entries.map((entry, eIdx) =>
                            entry.dhatu_id && onSelectDhatuCode ? (
                              <button
                                key={eIdx}
                                type="button"
                                onClick={() => onSelectDhatuCode(entry.dhatu_id)}
                                className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-devanagari text-textPrimary hover:border-accent"
                              >
                                {formatOut(entry.form)} <span className="font-mono text-[10px] text-accent">({entry.dhatu_id})</span>
                              </button>
                            ) : (
                              <span
                                key={eIdx}
                                className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-devanagari text-textPrimary"
                              >
                                {formatOut(entry.form)}
                              </span>
                            ),
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
