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

export function ShastraDarshanaTab({
  formatOut,
  onSelectSutra,
}: ShastraDarshanaTabProps) {
  const [textId, setTextId] = React.useState<ShastraTextId>('mahabhashyam');
  const [query, setQuery] = React.useState<string>('');
  const [vpKanda, setVpKanda] = React.useState<'1' | '2' | '3'>('1');
  const [loading, setLoading] = React.useState<boolean>(false);

  const [mbChunks, setMbChunks] = React.useState<ReadonlyArray<StudioMahabhashyaChunk>>([]);
  const [vpShard, setVpShard] = React.useState<StudioVakyapadiyaKandaShard | null>(null);
  const [bhushana, setBhushana] = React.useState<ReadonlyArray<StudioBhushanasaraItem>>([]);
  const [linga, setLinga] = React.useState<ReadonlyArray<StudioLinganushasanaItem>>([]);
  const [expandedCommentKey, setExpandedCommentKey] = React.useState<string>('');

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

  const filteredMb = React.useMemo(() => {
    const q = query.trim();
    return mbChunks
      .filter(
        (m) =>
          !q ||
          m.adhikarana_name.includes(q) ||
          m.bhashya.includes(q) ||
          (m.pradeep?.includes(q) ?? false),
      )
      .slice(0, 40);
  }, [mbChunks, query]);

  const filteredVp = React.useMemo(() => {
    if (!vpShard) return [];
    const q = query.trim();
    return vpShard.items
      .filter(
        (it) =>
          !q ||
          it.text.includes(q) ||
          it.samuddesh.includes(q) ||
          it.id === q ||
          (vpShard.swopajna[`${it.kanda}.${it.id}`]?.includes(q) ?? false),
      )
      .slice(0, 50);
  }, [vpShard, query]);

  const filteredBhushana = React.useMemo(() => {
    const q = query.trim();
    return bhushana
      .filter(
        (b) =>
          !q ||
          b.section.includes(q) ||
          b.kaarika.includes(q) ||
          b.vyakhyaa.includes(q),
      )
      .slice(0, 40);
  }, [bhushana, query]);

  const filteredLinga = React.useMemo(() => {
    const q = query.trim();
    return linga
      .filter((l) => !q || l.sutra.includes(q) || l.adhikaar.includes(q) || l.id === q)
      .slice(0, 80);
  }, [linga, query]);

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

        {textId === 'vakyapadeeyam' && (
          <div className="flex flex-wrap gap-1.5 border-t border-border-subtle pt-3">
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
                onClick={() => setVpKanda(k)}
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
          <div className="space-y-3">
            {filteredMb.map((m) => {
              const k = `mb-${m.chunk_id}`;
              const open = expandedCommentKey === k;
              return (
                <article
                  key={k}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-textMuted font-devanagari tabular-nums">
                      अधिकरण {m.adhikarana_id}: {formatOut(m.adhikarana_name)} (#{m.chunk_id})
                    </span>
                    {(m.pradeep || m.uddyot) && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedCommentKey(open ? '' : k)}
                        className="rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-textSecondary hover:border-border-strong hover:text-textPrimary transition-colors"
                      >
                        {open ? 'Hide Pradīpa / Uddyota' : 'Show Pradīpa / Uddyota'}
                      </button>
                    )}
                  </div>
                  <p className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                    <SanskritRichText
                      text={m.bhashya}
                      formatOut={formatOut}
                      onSelectSutra={onSelectSutra}
                    />
                  </p>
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
                </article>
              );
            })}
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
              return (
                <article
                  key={`${it.num}-${swKey}`}
                  className="rounded-xl border border-border-subtle bg-surface p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-textMuted tabular-nums">
                      {swKey} {it.samuddesh ? `· ${formatOut(it.samuddesh)}` : ''}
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
                    <span className="font-devanagari font-medium text-textMuted tabular-nums">
                      {formatOut(b.section || `प्रकरण ${b.num}`)} {b.kaarika_id ? `(#${b.kaarika_id})` : ''}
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
          </div>
        )
      )}

      {!loading && textId === 'linganushasanam' && (
        <div className="rounded-xl border border-border-subtle bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
            <span>Liṅgānuśāsanam Sūtras</span>
            <span>{linga.length} total</span>
          </div>
          {filteredLinga.length === 0 ? (
            <p className="text-xs text-textMuted py-4">No sūtras matched your filter.</p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas max-h-96 overflow-y-auto text-xs">
              {filteredLinga.map((l) => (
                <li
                  key={l.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-mono text-xs text-textMuted tabular-nums">
                      #{l.id} {l.adhikaar ? `· ${formatOut(l.adhikaar)}` : ''}
                    </div>
                    <div className="font-devanagari text-sm text-textPrimary">
                      <SanskritRichText
                        text={l.sutra}
                        formatOut={formatOut}
                        onSelectSutra={onSelectSutra}
                      />
                    </div>
                  </div>
                  {l.sk && (
                    <span className="rounded-md border border-border-subtle bg-surface px-2 py-0.5 font-mono text-xs text-textSecondary tabular-nums">
                      SK {l.sk}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
