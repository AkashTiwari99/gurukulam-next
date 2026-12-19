'use client';

import * as React from 'react';
import { ArrowRight, BookMarked, Layers } from 'lucide-react';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import {
  loadAkhyataCandrika,
  loadUpasargaCandrika,
} from '@/lib/panini/paniniStudioClient';
import type {
  StudioAkhyataKanda,
  StudioUpasargaGroup,
} from '@/lib/panini/paniniStudioTypes';
import { parseDhatuCodes } from '@/lib/panini/sanskritMarkup';

type CandrikaSubMode = 'upasarga' | 'akhyata';

interface CandrikaReferenceViewProps {
  readonly formatOut: (text: string) => string;
  readonly onSelectDhatuCode?: (code: string) => void;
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
    if (subMode === 'upasarga' && upasargaGroups.length === 0) {
      setLoading(true);
      void loadUpasargaCandrika().then((groups) => {
        if (!active) return;
        setUpasargaGroups(groups);
        if (groups.length > 0 && !groups.some((g) => g.name === selectedGroupName)) {
          setSelectedGroupName(groups[0]!.name);
        }
        setLoading(false);
      });
    } else if (subMode === 'akhyata' && akhyataKandas.length === 0) {
      setLoading(true);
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
    <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubMode('upasarga');
              setQuery('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              subMode === 'upasarga'
                ? 'bg-accent text-on-accent'
                : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            <Layers className="w-4 h-4 stroke-[1.5]" />
            <span>Upasargārtha Candrikā</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubMode('akhyata');
              setQuery('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              subMode === 'akhyata'
                ? 'bg-accent text-on-accent'
                : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            <BookMarked className="w-4 h-4 stroke-[1.5]" />
            <span>Ākhyāta Candrikā</span>
          </button>
        </div>

        <input
          id="candrika-filter-input"
          name="candrika-filter-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={subMode === 'upasarga' ? 'Filter dhātu or artha' : 'Filter meaning or verb'}
          aria-label="Filter Candrika entries"
          className="w-full sm:w-56 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
        />
      </div>

      {loading && <p className="text-xs text-textMuted">Loading Candrikā shard</p>}

      {!loading && subMode === 'upasarga' && upasargaGroups.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {upasargaGroups.slice(0, 64).map((grp) => (
              <button
                key={`${grp.num}-${grp.name}`}
                type="button"
                onClick={() => setSelectedGroupName(grp.name)}
                className={`rounded-md px-2.5 py-1 text-xs font-devanagari tabular-nums transition-colors ${
                  selectedGroupName === grp.name
                    ? 'bg-accent text-on-accent font-medium'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {formatOut(grp.name)} ({grp.data.length})
              </button>
            ))}
          </div>

          {filteredUpasargaItems.length === 0 ? (
            <p className="text-xs text-textMuted py-4">No Upasarga entries matched your filter.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {filteredUpasargaItems.map((item, idx) => {
                const validCodes = parseDhatuCodes(item.baseindex);
                return (
                  <div
                    key={`${item.dhatu}-${idx}`}
                    className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-devanagari text-sm font-medium text-textPrimary">
                        {formatOut(item.dhatu)} —{' '}
                        <span className="font-normal text-textSecondary">{formatOut(item.artha)}</span>
                      </div>
                      {onSelectDhatuCode && validCodes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {validCodes.map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => onSelectDhatuCode(code)}
                              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-accent tabular-nums hover:border-accent transition-colors"
                            >
                              <span>{code}</span>
                              <ArrowRight className="w-3.5 h-3.5 stroke-[1.5]" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {item.examples.length > 0 && (
                      <ul className="space-y-1 pt-2 border-t border-border-subtle text-textSecondary">
                        {item.examples.map((ex, eIdx) => (
                          <li key={eIdx} className="font-devanagari leading-relaxed">
                            <SanskritRichText text={ex} formatOut={formatOut} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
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
                className={`rounded-md px-3 py-1 text-xs font-devanagari transition-colors ${
                  selectedKandaIdx === idx
                    ? 'bg-accent text-on-accent font-medium'
                    : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
                }`}
              >
                {formatOut(k.kanda_name)}
              </button>
            ))}
          </div>

          {filteredAkhyataVargas.length === 0 ? (
            <p className="text-xs text-textMuted py-4">No Ākhyāta entries matched your filter.</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {filteredAkhyataVargas.map((varga) => (
                <div key={varga.varga_id} className="space-y-2">
                  <div className="text-xs font-medium text-textMuted font-devanagari">
                    {formatOut(varga.varga_name)}
                  </div>
                  {varga.shlokas.slice(0, 20).map((sh) => (
                    <div
                      key={`${varga.varga_id}-${sh.num}`}
                      className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-2 text-xs"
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
                            {vg.entries.map((entry, eIdx) => {
                              const validCodes = parseDhatuCodes(entry.dhatu_id);
                              if (validCodes.length > 0 && onSelectDhatuCode) {
                                return validCodes.map((code) => (
                                  <button
                                    key={`${eIdx}-${code}`}
                                    type="button"
                                    onClick={() => onSelectDhatuCode(code)}
                                    className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-devanagari text-xs text-textPrimary hover:border-accent transition-colors"
                                  >
                                    {formatOut(entry.form)}{' '}
                                    <span className="font-mono text-xs text-accent tabular-nums">({code})</span>
                                  </button>
                                ));
                              }
                              return (
                                <span
                                  key={eIdx}
                                  className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-devanagari text-xs text-textSecondary"
                                >
                                  {formatOut(entry.form)}
                                </span>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
