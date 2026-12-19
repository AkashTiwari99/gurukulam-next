'use client';

import * as React from 'react';
import { parseSanskritMarkup } from '@/lib/panini/sanskritMarkup';

interface SanskritRichTextProps {
  readonly text: string;
  readonly formatOut: (value: string) => string;
  readonly onSelectSutra?: (sutraId: string) => void;
}

export function SanskritRichText({
  text,
  formatOut,
  onSelectSutra,
}: SanskritRichTextProps) {
  const segments = React.useMemo(() => parseSanskritMarkup(text), [text]);

  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === 'sutraRef') {
          if (onSelectSutra) {
            return (
              <button
                key={`${seg.sutraId}-${idx}`}
                type="button"
                onClick={() => onSelectSutra(seg.sutraId)}
                className="mx-1 inline-flex items-center rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-xs text-accent tabular-nums hover:border-accent transition-colors"
              >
                {seg.label}
              </button>
            );
          }
          return (
            <span
              key={`${seg.sutraId}-${idx}`}
              className="mx-1 inline-flex items-center rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-xs text-textSecondary tabular-nums"
            >
              {seg.label}
            </span>
          );
        }

        if (seg.kind === 'sutraQuote') {
          return (
            <span key={idx} className="font-medium text-textPrimary">
              {formatOut(seg.text)}
            </span>
          );
        }

        if (seg.kind === 'varttika') {
          return (
            <span
              key={idx}
              className="my-2 block rounded-lg border-l-2 border-accent bg-subtle/50 px-3 py-2 font-medium text-textPrimary"
            >
              {formatOut(seg.text.trim())}
            </span>
          );
        }

        if (seg.kind === 'highlight') {
          return (
            <span key={idx} className="font-medium text-textPrimary">
              {formatOut(seg.text)}
            </span>
          );
        }

        if (seg.kind === 'quote') {
          return (
            <span key={idx} className="text-textPrimary">
              {formatOut(seg.text)}
            </span>
          );
        }

        if (seg.kind === 'link') {
          return (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent underline underline-offset-2 hover:text-accent-hover transition-colors"
            >
              {formatOut(seg.label)}
            </a>
          );
        }

        if (seg.kind === 'citation') {
          const expandedCitation = seg.text
            .replace(/^SK\s+/, 'Siddhānta Kaumudī ')
            .replace(/^LSK\s+/, 'Laghu Siddhānta Kaumudī ');
          return (
            <span
              key={idx}
              className="mx-1 inline-flex items-center rounded bg-subtle px-1.5 py-0.5 font-mono text-xs text-textMuted tabular-nums"
            >
              {expandedCitation}
            </span>
          );
        }

        return <React.Fragment key={idx}>{formatOut(seg.text)}</React.Fragment>;
      })}
    </>
  );
}
