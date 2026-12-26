'use client';

import * as React from 'react';
import { ArrowUpRight, BookOpen, Search, X } from 'lucide-react';
import { SanskritRichText } from '@/components/tools/SanskritRichText';
import { getSutraStructuralMeta } from '@/lib/panini/paniniReferenceData';
import { sanitizeDisplaySanskrit } from '@/lib/panini/sanskritMarkup';
import {
  loadCorpusExamplesForSutra,
  loadSutraCommentary,
  loadSutraDetail,
  type CorpusSutraExample,
} from '@/lib/panini/paniniStudioClient';
import type {
  StudioSutraCommentaryEntry,
  StudioSutraDetail,
} from '@/lib/panini/paniniStudioTypes';

export interface LiveSutraInspectorProps {
  readonly sutraId: string;
  readonly formatOut: (text: string) => string;
  readonly onSelectSutra: (sutraId: string) => void;
  readonly onOpenFullTree?: (sutraId: string) => void;
  readonly onClose?: () => void;
}

const LANDMARK_SUTRAS: ReadonlyArray<{ readonly id: string; readonly hint: string }> = [
  { id: '1.1.1', hint: 'वृद्धिरादैच्' },
  { id: '1.4.14', hint: 'सुप्तिङन्तं पदम्' },
  { id: '3.1.68', hint: 'कर्तरि शप्' },
  { id: '4.1.2', hint: 'स्वौजसमौट्...' },
  { id: '6.1.77', hint: 'इको यणचि' },
  { id: '7.2.35', hint: 'आर्धधातुकस्येड्' },
  { id: '8.3.59', hint: 'आदेशप्रत्यययोः' },
];

type InspectorTab = 'vritti' | 'examples' | 'bhashya';

export function cleanCommentaryText(raw: string): string {
  // Strip legacy Vedic quote-delimiter svara marks (U+0951-U+0954) and stray data delimiters
  return sanitizeDisplaySanskrit(raw.replace(/[\u0951-\u0954]/g, ''));
}

export function LiveSutraInspector({
  sutraId,
  formatOut,
  onSelectSutra,
  onOpenFullTree,
  onClose,
}: LiveSutraInspectorProps): React.ReactElement {
  const [activeTab, setActiveTab] = React.useState<InspectorTab>('vritti');
  const [jumpInput, setJumpInput] = React.useState<string>('');
  const [loading, setLoading] = React.useState<boolean>(true);
  const [detail, setDetail] = React.useState<StudioSutraDetail | null>(null);
  const [commentary, setCommentary] = React.useState<StudioSutraCommentaryEntry | null>(null);
  const [corpusExamples, setCorpusExamples] = React.useState<ReadonlyArray<CorpusSutraExample>>([]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      loadSutraDetail(sutraId),
      loadSutraCommentary(sutraId),
      loadCorpusExamplesForSutra(sutraId, 6),
    ]).then(([d, c, ex]) => {
      if (!active) return;
      setDetail(d);
      setCommentary(c);
      setCorpusExamples(ex);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [sutraId]);

  const meta = React.useMemo(() => getSutraStructuralMeta(sutraId), [sutraId]);

  const handleJumpSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const cleaned = jumpInput.trim().replace(/[[\]]/g, '');
    if (/^[1-8]\.[1-4]\.[1-9][0-9]{0,2}$/.test(cleaned)) {
      onSelectSutra(cleaned);
      setJumpInput('');
    }
  };

  return (
    <aside
      aria-label={`Live Ashtadhyayi Sutra Inspector for ${sutraId}`}
      className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className="w-4 h-4 stroke-[1.5] text-accent flex-shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-textMuted">Aṣṭādhyāyī Sūtra Inspector</span>
            <span className="rounded border border-accent/40 bg-accent-soft px-2 py-0.5 font-mono text-xs font-medium text-accent tabular-nums">
              {sutraId}
            </span>
          </div>
          {detail?.s && (
            <h3 className="font-devanagari text-base font-semibold text-textPrimary leading-snug">
              {formatOut(detail.s)}
            </h3>
          )}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-textMuted">
            <span className="rounded border border-border-subtle bg-canvas px-2 py-0.5">
              {formatOut(meta.visibilityLabel)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {onOpenFullTree && (
            <button
              type="button"
              onClick={() => onOpenFullTree(sutraId)}
              title="Open in full Aṣṭādhyāyī Tree view"
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs font-medium text-textSecondary hover:text-textPrimary hover:border-border-strong transition-colors"
            >
              <span>Full Tree</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" aria-hidden="true" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live sutra inspector"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary transition-colors"
            >
              <X className="w-4 h-4 stroke-[1.5]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Inline quick sūtra jump + landmark chips */}
      <form onSubmit={handleJumpSubmit} className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-3.5 h-3.5 stroke-[1.5] text-textMuted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="live-sutra-jump-input"
            name="live-sutra-jump-input"
            type="text"
            aria-label="Jump to Aṣṭādhyāyī sūtra ID"
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            placeholder="Jump ID (e.g. 6.1.77)"
            className="h-8 w-full rounded-lg border border-border-subtle bg-canvas pl-8 pr-2 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="h-8 rounded-lg border border-border-subtle bg-canvas px-3 text-xs font-medium text-textPrimary hover:border-border-strong transition-colors flex-shrink-0"
        >
          Go
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {LANDMARK_SUTRAS.map((item) => {
          const active = item.id === sutraId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSutra(item.id)}
              title={item.hint}
              className={`rounded-md px-2 py-1 font-mono text-xs tabular-nums transition-colors ${
                active
                  ? 'bg-accent text-on-accent font-medium'
                  : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
              }`}
            >
              {item.id}
            </button>
          );
        })}
      </div>

      {/* Inspector content tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['vritti', 'Vṛtti & Kaumudī'],
            ['examples', `Examples (${(detail?.pr.length ?? 0) + corpusExamples.length})`],
            ['bhashya', 'Bhāṣya'],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setActiveTab(tabId)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === tabId
                ? 'bg-accent text-on-accent'
                : 'border border-border-subtle bg-canvas text-textSecondary hover:text-textPrimary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-border-subtle bg-canvas p-3 text-xs text-textMuted">
          Loading sūtra {sutraId}...
        </div>
      ) : !detail ? (
        <div className="rounded-lg border border-border-subtle bg-canvas p-3 text-xs text-textSecondary space-y-1">
          <p className="font-medium text-textPrimary">Sūtra {sutraId}</p>
          <p>Rule index data is loading or this ID belongs to a Vārtika / sequential commentary note.</p>
        </div>
      ) : activeTab === 'vritti' ? (
        <div className="space-y-2.5 text-xs max-h-[65vh] overflow-y-auto pr-1">
          {detail.e && (
            <p className="text-textPrimary leading-relaxed">
              <SanskritRichText
                text={detail.e}
                formatOut={formatOut}
                onSelectSutra={onSelectSutra}
              />
            </p>
          )}
          {detail.k && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Siddhānta Kaumudī</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed">
                <SanskritRichText
                  text={detail.k}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {detail.l && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Laghu Siddhānta Kaumudī</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed">
                <SanskritRichText
                  text={detail.l}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {detail.ks && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Kāśikā Vṛtti</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                <SanskritRichText
                  text={cleanCommentaryText(detail.ks)}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {detail.refs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-textMuted">Related sūtras:</span>
              {detail.refs.map((refId) => (
                <button
                  key={refId}
                  type="button"
                  onClick={() => onSelectSutra(refId)}
                  className="rounded border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-accent hover:border-accent"
                >
                  {refId}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'examples' ? (
        <div className="space-y-2.5 text-xs max-h-[65vh] overflow-y-auto pr-1">
          {detail.pr.length > 0 && (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas">
              {detail.pr.map((ex, i) => (
                <li key={`${ex.word}-${i}`} className="p-2.5 space-y-0.5">
                  <div className="font-devanagari font-medium text-textPrimary">
                    {formatOut(ex.word)} —{' '}
                    <span className="font-normal text-textSecondary">
                      {formatOut(ex.text)}
                    </span>
                  </div>
                  {ex.ref && (
                    <div className="font-devanagari text-textMuted">{formatOut(ex.ref)}</div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {corpusExamples.length > 0 && (
            <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-canvas">
              {corpusExamples.map((ex, i) => (
                <li key={`${ex.verseId}-${i}`} className="p-2.5 space-y-0.5">
                  <div className="text-textMuted">
                    Vālmīki Rāmāyaṇa ·{' '}
                    <span className="text-textPrimary font-devanagari">{formatOut(ex.matchedText)}</span>
                  </div>
                  <div className="text-textSecondary">{ex.explanation}</div>
                </li>
              ))}
            </ul>
          )}
          {detail.pr.length === 0 && corpusExamples.length === 0 && (
            <p className="text-textMuted">No indexed examples recorded for {sutraId}.</p>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 text-xs max-h-[65vh] overflow-y-auto pr-1">
          {detail.ks && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Kāśikā Vṛtti</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                <SanskritRichText
                  text={cleanCommentaryText(detail.ks)}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {commentary?.bh && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Patañjali Mahābhāṣya</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                <SanskritRichText
                  text={cleanCommentaryText(commentary.bh)}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {commentary?.tb && (
            <div className="rounded-lg border border-border-subtle bg-canvas p-3 space-y-1">
              <div className="font-medium text-textMuted">Tattvabodhinī</div>
              <div className="font-devanagari text-sm text-textPrimary leading-relaxed whitespace-pre-line">
                <SanskritRichText
                  text={cleanCommentaryText(commentary.tb)}
                  formatOut={formatOut}
                  onSelectSutra={onSelectSutra}
                />
              </div>
            </div>
          )}
          {!detail.ks && !commentary?.bh && !commentary?.tb && (
            <p className="text-textMuted">No Kāśikā / Mahābhāṣya commentary loaded for {sutraId}.</p>
          )}
        </div>
      )}
    </aside>
  );
}
