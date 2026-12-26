'use client';

/**
 * src/components/ShlokaDiagnosticCard.tsx
 *
 * Accessible SSR-safe Chandas diagnostic card for proofread mode.
 *
 * - Safe for `renderToStaticMarkup` (uses `useScript()` with built-in Devanagari SSR fallback).
 * - Plain mode (`proofreadMode=false`): pure .shloka-line text, no marks, no buttons.
 * - Proofread mode: meter badge, per-line <mark> highlights for diagnostics,
 *   Hindi diagnostic panel, collapsible Prastara inspector, Auto-Fix button.
 * - Prose bypass: <p> tags, no .shloka-line, no marks.
 */

import React from 'react';
import { useScript } from '@/context/ScriptContext';
import { detectChandas, type ShlokaDiagnostic } from '@/lib/chandasDetector';
import { formatShlokaLines, getShlokaMeterClass } from '@/lib/formatShloka';
import { getScriptFontClass, transliterate } from '@/lib/transliterate';

export interface ShlokaDiagnosticCardProps {
  text: string;
  proofreadMode?: boolean;
  onApplyFix?: (fix: {
    lineIndex: number;
    charStart: number;
    charEnd: number;
    replacement: string;
    label?: string;
  }) => void;
}

function renderHighlightedLine(
  line: string,
  lineDiagnostics: ShlokaDiagnostic[]
): React.ReactNode {
  if (lineDiagnostics.length === 0) {
    return line;
  }

  const normalizedSpans = lineDiagnostics
    .map((diag) => ({
      start: Math.max(0, Math.min(diag.charStart, line.length)),
      end: Math.max(0, Math.min(diag.charEnd, line.length)),
      message: diag.message,
    }))
    .filter((span) => span.start < span.end)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (normalizedSpans.length === 0) {
    return line;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (let idx = 0; idx < normalizedSpans.length; idx++) {
    const span = normalizedSpans[idx];
    if (span.start < cursor) {
      continue;
    }
    if (span.start > cursor) {
      nodes.push(line.slice(cursor, span.start));
    }
    nodes.push(
      <mark key={`mark-${idx}-${span.start}-${span.end}`} className="proofread-mark" title={span.message}>
        {line.slice(span.start, span.end)}
      </mark>
    );
    cursor = span.end;
  }

  if (cursor < line.length) {
    nodes.push(line.slice(cursor));
  }

  return nodes;
}

export function ShlokaDiagnosticCard({
  text,
  proofreadMode = false,
  onApplyFix,
}: ShlokaDiagnosticCardProps) {
  const { script, t } = useScript();
  const fontClass = getScriptFontClass(script);
  const [prastaraOpen, setPrastaraOpen] = React.useState(false);
  const [shastraOpen, setShastraOpen] = React.useState(false);
  const lines = formatShlokaLines(text);
  const displayLines =
    script === 'devanagari' ? lines : lines.map((line) => transliterate(line, script));

  // --- Plain mode: pure text lines, no marks, no buttons -------------------
  if (!proofreadMode || lines.length === 0) {
    return (
      <div className={`shloka-container ${fontClass}`}>
        {displayLines.map((line, i) => (
          <span key={i} className="shloka-line">
            {line}
          </span>
        ))}
      </div>
    );
  }

  // --- Proofread mode (always analyze Devanagari lines) ---------------------
  const result = detectChandas(lines.join('\n'));
  const meterClass = getShlokaMeterClass(lines);

  // Prose bypass: render <p> tags, no .shloka-line, no marks (Chandas applies strictly to verse/padya)
  if (result.meterType === 'prose') {
    return (
      <div className={`shloka-container proofread-mode prose ${fontClass}`}>
        <div className="shloka-meter-badge shloka-meter-invalid">
          {result.meterName} • गद्यम्
        </div>
        <p className="text-xs text-textMuted">
          छन्द केवल पद्य (श्लोक) पर लागू होता है — गद्य पर नहीं।
        </p>
        {displayLines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    );
  }

  const diagnostics = result.diagnostics || [];
  const hasErrors = diagnostics.some((d) => d.severity === 'error');
  const firstFixable = diagnostics.find((d) => Boolean(d.autoFix));
  const canApplyFix = Boolean(onApplyFix && firstFixable?.autoFix);
  const applyFixLabel = t('reader.applyFix');
  const applyFixAriaLabel = firstFixable?.autoFix?.label
    ? `${applyFixLabel}: ${firstFixable.autoFix.label}`
    : applyFixLabel;

  let diagnosticMessage = 'छन्द शुद्ध है।';
  if (diagnostics.length > 0) {
    diagnosticMessage = hasErrors
      ? 'छन्द दोष पाए गए। सुधारें।'
      : 'छन्द चेतावनियाँ पाई गईं। सुधारें।';
  } else if (!result.isValid) {
    diagnosticMessage = 'छन्दः अपरिचितम् — छन्द केवल पद्य (श्लोक) पर लागू होता है, गद्य पर नहीं।';
  }

  return (
    <div className="shloka-container proofread-mode">
      {/* Meter badge: name + syllables + छन्दः शुद्धम् when valid */}
      <div
        className={`shloka-meter-badge ${
          result.isValid ? 'shloka-meter-valid' : 'shloka-meter-invalid'
        }`}
      >
        <span>{result.meterSanskrit ? `${result.meterName} (${result.meterSanskrit})` : result.meterName}</span>
        {result.syllablesPerPada.length > 0 ? ` • ${result.syllablesPerPada.join(',')}` : ''}
        {result.isValid ? ' • छन्दः शुद्धम्' : ''}
      </div>

      {/* Verse lines with safe JSX <mark> highlights (Devanagari only so UTF-16 offsets stay aligned) */}
      <div className={`${fontClass} font-semibold text-textPrimary text-center py-2 space-y-1.5 ${meterClass}`}>
        {displayLines.map((displayLine, i) => {
          const lineDiagnostics =
            script === 'devanagari' ? diagnostics.filter((d) => d.lineIndex === i) : [];
          return (
            <span key={i} className="shloka-line">
              {script === 'devanagari'
                ? renderHighlightedLine(displayLine, lineDiagnostics)
                : displayLine}
            </span>
          );
        })}
      </div>

      {/* Diagnostic panel (outside .shloka-line) — Hindi summary, itemized diagnostics & Auto-Fix */}
      <div className="diagnostic-panel">
        <div className="diagnostic-header">
          <p className="diagnostic-hindi">{diagnosticMessage}</p>
          <button
            type="button"
            className="diagnostic-fix-btn"
            disabled={!canApplyFix}
            onClick={
              canApplyFix && firstFixable?.autoFix
                ? () => onApplyFix!(firstFixable.autoFix!)
                : undefined
            }
            aria-label={applyFixAriaLabel}
          >
            {firstFixable?.autoFix?.label || applyFixLabel}
          </button>
        </div>

        {result.arshaNote && (
          <p className="diagnostic-suggestion">{result.arshaNote}</p>
        )}

        {(result.firedShastraRules?.length || result.yatiWarnings?.length) ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {result.firedShastraRules?.some((r) => r.outcome === 'SHASTRA_LICENSE_APPLIED') && (
              <span className="inline-flex items-center rounded border border-black/10 px-2 py-0.5 text-textSecondary dark:border-white/10">
                शास्त्र-स्वीकृतिः ({result.shastraDomain ?? 'ARSHA'})
              </span>
            )}
            {(result.yatiWarnings?.length ?? 0) > 0 && (
              <span className="inline-flex items-center rounded border border-black/10 px-2 py-0.5 text-textSecondary dark:border-white/10">
                यति-सूचना ({result.yatiWarnings?.length})
              </span>
            )}
            {(result.firedShastraRules?.length ?? 0) > 0 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded border border-black/10 px-2 py-0.5 text-textSecondary hover:text-textPrimary dark:border-white/10"
                aria-expanded={shastraOpen}
                onClick={() => setShastraOpen((prev) => !prev)}
              >
                <span>शास्त्र-प्रमाणानि ({result.firedShastraRules?.length})</span>
                <span aria-hidden="true">{shastraOpen ? '−' : '+'}</span>
              </button>
            )}
          </div>
        ) : null}

        {shastraOpen && ((result.firedShastraRules?.length ?? 0) > 0 || (result.yatiWarnings?.length ?? 0) > 0) && (
          <div className="mt-2 space-y-2 rounded-lg border border-black/10 p-3 text-xs dark:border-white/10">
            {result.firedShastraRules?.map((rule, rIdx) => (
              <div key={`${rule.ruleId}-${rIdx}`} className="space-y-0.5">
                <p className="font-medium text-textPrimary">
                  {rule.source} — {rule.title}
                </p>
                <p className="text-textSecondary">{rule.sanskritSutra}</p>
                <p className="text-textMuted">{rule.detail}</p>
              </div>
            ))}
            {result.yatiWarnings?.map((yw, yIdx) => (
              <div key={`yati-${yw.padaIndex}-${yw.syllablePos}-${yIdx}`} className="border-t border-black/10 pt-2 dark:border-white/10">
                <p className="font-medium text-textPrimary">{yw.message}</p>
              </div>
            ))}
          </div>
        )}

        {diagnostics.length > 0 && (
          <ul className="diagnostic-list">
            {diagnostics.map((d, idx) => (
              <li
                key={`${d.code}-${d.lineIndex}-${d.charStart}-${idx}`}
                className={`diagnostic-item ${
                  d.severity === 'error' ? 'diagnostic-item-error' : 'diagnostic-item-warning'
                }`}
              >
                <p className="diagnostic-item-msg">{d.message}</p>
                {d.suggestion && <p className="diagnostic-suggestion">{d.suggestion}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Collapsible Prastara inspector */}
      {result.padas.length > 0 && (
        <div className="prastara-section">
          <button
            type="button"
            className="prastara-toggle"
            aria-expanded={prastaraOpen}
            aria-label="प्रस्तार लघु गुरु मात्रा"
            onClick={() => setPrastaraOpen((prev) => !prev)}
          >
            <span>प्रस्तार: लघु / गुरु मात्रा</span>
            <span className="prastara-toggle-indicator" aria-hidden="true">
              {prastaraOpen ? '−' : '+'}
            </span>
          </button>

          {prastaraOpen && (
            <div className="prastara-panel">
              {result.padas.map((pada) => (
                <div key={pada.padaIndex} className="prastara-pada">
                  <div className="prastara-pada-header">
                    <span className="prastara-pada-title">
                      पाद {pada.padaIndex + 1} ({pada.syllableCount} अक्षर)
                    </span>
                    <span className="prastara-pattern">
                      <span className="prastara-pattern-actual">{pada.pattern}</span>
                      {pada.expectedPattern && (
                        <span className="prastara-pattern-expected">
                          अपेक्षित: {pada.expectedPattern}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="prastara-syllables">
                    {pada.syllables.map((syl, sIdx) => (
                      <span
                        key={`${pada.padaIndex}-${sIdx}-${syl.charStart}`}
                        className="prastara-syllable"
                      >
                        <span className="prastara-syllable-text">{syl.text}</span>
                        <span
                          className={`prastara-weight ${syl.weight === 'L' ? 'l' : 'g'}`}
                        >
                          {syl.weight}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ShlokaDiagnosticCard;
