'use client';

import * as React from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';

import {
  MAHESVARA_SUTRAS,
  resolvePratyahara,
} from '@/lib/panini/pratyaharaEngine';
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

export function AbhyasaClient() {
  const [workspace, setWorkspace] = React.useState<WorkspaceSnapshot | null>(null);
  const [cardIdx, setCardIdx] = React.useState(0);
  const [flipped, setFlipped] = React.useState(false);
  const [pratQuery, setPratQuery] = React.useState('अच्');
  const [importError, setImportError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void loadWorkspace().then(setWorkspace);
  }, []);

  const cards = workspace?.srsCards ?? [];
  const activeCard: SrsCard | undefined = cards[cardIdx];
  const pratRes = React.useMemo(() => resolvePratyahara(pratQuery), [pratQuery]);

  const handleGrade = async (quality: 0 | 3 | 4 | 5) => {
    if (!activeCard || !workspace) return;
    const updated = reviewSrsCard(activeCard, quality);
    await saveSrsCard(updated);
    const nextCards = workspace.srsCards.map((c) => (c.id === updated.id ? updated : c));
    setWorkspace({ ...workspace, srsCards: nextCards });
    setFlipped(false);
    setCardIdx((i) => (i + 1) % nextCards.length);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const activeLetters = new Set<string>(
    pratRes?.primary?.phonemes ?? []
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-textPrimary">
            Abhyasa SRS and pratyahara explorer
          </h1>
          <p className="text-sm text-textSecondary">
            Zero-login spaced repetition stored locally in IndexedDB with portable JSON &amp; Markdown backups.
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
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs text-textPrimary hover:bg-subtle"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  'gurukulam-notes.md',
                  exportAsMarkdown(workspace),
                  'text/markdown'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs text-textPrimary hover:bg-subtle"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Markdown</span>
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs text-textPrimary hover:bg-subtle cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
              <input type="file" accept="application/json" onChange={handleImport} className="sr-only" />
            </label>
          </div>
        )}
      </header>

      {importError && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
          Import failed: {importError}
        </p>
      )}

      <section className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
          <span>Card {cards.length ? cardIdx + 1 : 0} of {cards.length}</span>
          {activeCard && (
            <span className="rounded bg-subtle px-2 py-0.5 text-textSecondary">
              {activeCard.tag} · interval {activeCard.intervalDays}d
            </span>
          )}
        </div>

        {activeCard && (
          <div className="space-y-4">
            <div className="min-h-32 rounded-xl border border-border-subtle bg-canvas p-6 flex flex-col justify-center gap-3">
              <p className="text-xl font-medium text-textPrimary font-devanagari">{activeCard.front}</p>
              {flipped && (
                <p className="text-base text-textSecondary border-t border-border-subtle pt-3 font-devanagari">
                  {activeCard.back}
                </p>
              )}
            </div>
            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover"
              >
                Show answer
              </button>
            ) : (
              <div className="flex flex-wrap gap-2">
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
                    className="rounded-xl border border-border-subtle bg-canvas px-4 py-2 text-xs font-medium text-textPrimary hover:border-accent"
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFlipped(false)}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs text-textMuted hover:text-textPrimary"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Hide</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-textPrimary">
              Interactive 14 Maheshvara Sutras &amp; pratyahara intervals
            </h2>
            <p className="text-xs text-textSecondary">
              Enter any pratyahara (e.g. अच्, हल्, इक्, यण्, झल्) to highlight exact varna spans.
            </p>
          </div>
          <div className="flex gap-2">
            {['अच्', 'हल्', 'इक्', 'यण्', 'झल्', 'अण्'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPratQuery(p)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-devanagari ${
                  pratQuery === p
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-canvas text-textSecondary'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={pratQuery}
          onChange={(e) => setPratQuery(e.target.value)}
          placeholder="Type pratyahara (e.g. अच्, हल्, इक्)"
          className="w-full max-w-xs rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-sm text-textPrimary font-devanagari"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
          {MAHESVARA_SUTRAS.map((s) => (
            <div key={s.index} className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-textMuted tabular-nums">
                <span>सूत्र {s.index}</span>
                <span className="font-devanagari">{s.itMarker}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {s.phonemes.map((ph, idx) => {
                  const isActive = activeLetters.has(ph);
                  return (
                    <span
                      key={`${s.index}-${ph}-${idx}`}
                      className={`rounded px-1.5 py-0.5 text-sm font-devanagari ${
                        isActive
                          ? 'bg-accent text-on-accent font-medium'
                          : 'bg-subtle text-textPrimary'
                      }`}
                    >
                      {ph}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
