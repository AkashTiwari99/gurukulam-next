/**
 * src/lib/formatShloka.ts
 *
 * Metrical Break & Typography Utilities for Sanskrit Shlokas.
 * Preserves intentional metrical line breaks (2-line Anustubh, 3-line 6-pada,
 * 4-line classical meters) while merging orphaned danda/verse-number lines,
 * normalizing danda spacing without mutating verse numbers, and auto-splitting
 * unformatted single-line verses using Chandas prosody detection.
 */

import { detectChandas, scanSyllableSpans } from './chandasDetector';
import type { AutoFixPayload, ChandasResult, SyllableSpan } from './chandasDetector';

export interface FormatShlokaOptions {
  forceMeterReflow?: boolean;
}

export interface FormattedShlokaWithMeter {
  lines: string[];
  meter: ChandasResult;
  meterClass: string;
}

function cleanFormattedLine(line: string): string {
  let cleaned = line.replace(/\s+/g, ' ').trim();
  // Ensure standard space before single danda and opening double danda (never before closing ॥ after verse numbers)
  cleaned = cleaned.replace(/([^\s।॥])\s*।/g, '$1 ।');
  cleaned = cleaned.replace(/([^\s।॥0-9०-९.\-])\s*॥/g, '$1 ॥');
  return cleaned;
}

function sliceTextAtSpanBoundaries(
  text: string,
  spans: SyllableSpan[],
  cutAfterIndices: number[]
): string[] {
  if (spans.length === 0 || cutAfterIndices.length === 0) {
    const cleaned = cleanFormattedLine(text);
    return cleaned ? [cleaned] : [];
  }

  const parts: string[] = [];
  let startPos = 0;

  for (const cutIdx of cutAfterIndices) {
    if (cutIdx < 0 || cutIdx >= spans.length - 1) continue;
    let cutPos = spans[cutIdx].charEnd;
    while (
      cutPos < text.length &&
      /[\u0900-\u0903\u093A-\u094F\u0951-\u0957\u200C\u200D]/.test(text[cutPos])
    ) {
      cutPos++;
    }
    const nextStart = spans[cutIdx + 1].charStart;
    if (nextStart > cutPos) {
      const between = text.slice(cutPos, nextStart);
      const dandaOffset = between.indexOf('।');
      if (dandaOffset !== -1) {
        cutPos = cutPos + dandaOffset + 1;
      }
    }
    const segment = cleanFormattedLine(text.slice(startPos, cutPos));
    if (segment) parts.push(segment);
    startPos = Math.max(cutPos, nextStart);
  }

  const tail = cleanFormattedLine(text.slice(startPos));
  if (tail) parts.push(tail);

  return parts;
}

function splitClauseIntoTwo(clause: string, firstPadaSyllableHint?: number): string[] {
  const spans = scanSyllableSpans(clause);
  if (spans.length < 4) {
    const cleaned = cleanFormattedLine(clause);
    return cleaned ? [cleaned] : [];
  }
  const splitIdx =
    firstPadaSyllableHint && firstPadaSyllableHint > 0 && firstPadaSyllableHint < spans.length
      ? firstPadaSyllableHint - 1
      : Math.floor(spans.length / 2) - 1;
  return sliceTextAtSpanBoundaries(clause, spans, [splitIdx]);
}

function reflowShlokaLines(normalizedLines: string[], forceMeterReflow: boolean): string[] {
  const joined = normalizedLines.join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return normalizedLines;

  const trailingMatch = joined.match(/\s*(॥(?:\s*[0-9०-९.\-]+\s*॥?)?)\s*$/);
  const trailingMarker = trailingMatch ? trailingMatch[1].trim() : '';
  const body =
    trailingMatch && trailingMatch.index !== undefined
      ? joined.slice(0, trailingMatch.index).trim()
      : joined;

  if (!body) return normalizedLines;

  const meter = detectChandas(joined);
  const allSpans = scanSyllableSpans(body);

  // Protect prose, short fragments, and 16-syllable ardha-shlokas
  if (meter.meterType === 'prose' || meter.recommendedLayout === 'prose') {
    return normalizedLines;
  }
  if (allSpans.length < 22) {
    return normalizedLines;
  }

  const dandaClauses = body
    .split(/\s*।\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (dandaClauses.length >= 3 && meter.meterType === 'unknown' && allSpans.length < 40) {
    return normalizedLines;
  }

  let targetLines: 2 | 3 | 4;
  if (meter.recommendedLayout === '4-line') {
    targetLines = 4;
  } else if (meter.recommendedLayout === '3-line') {
    targetLines = 3;
  } else if (meter.recommendedLayout === '2-line') {
    targetLines = 2;
  } else if (dandaClauses.length === 3) {
    targetLines = 3;
  } else if (dandaClauses.length === 2) {
    targetLines = 2;
  } else if (allSpans.length >= 42 && allSpans.length <= 54) {
    targetLines = 3;
  } else if (allSpans.length >= 22 && allSpans.length <= 38) {
    targetLines = 2;
  } else if (allSpans.length > 38) {
    targetLines = 4;
  } else {
    return normalizedLines;
  }

  let result: string[] = [];
  const n = allSpans.length;

  if (targetLines === 4) {
    if (dandaClauses.length === 2) {
      const p1Count = meter.padas[0]?.syllableCount;
      const p3Count = meter.padas[2]?.syllableCount;
      const top = splitClauseIntoTwo(`${dandaClauses[0]} ।`, p1Count);
      const bottom = splitClauseIntoTwo(dandaClauses[1], p3Count);
      result = [...top, ...bottom];
    } else {
      const padas = meter.padas;
      const padaSum = padas.reduce((acc, p) => acc + p.syllableCount, 0);
      const cuts =
        padas.length === 4 && padaSum === n
          ? [
              padas[0].syllableCount - 1,
              padas[0].syllableCount + padas[1].syllableCount - 1,
              padas[0].syllableCount + padas[1].syllableCount + padas[2].syllableCount - 1,
            ]
          : [Math.round(n / 4) - 1, Math.round(n / 2) - 1, Math.round((3 * n) / 4) - 1];
      result = sliceTextAtSpanBoundaries(body, allSpans, cuts);
    }
  } else if (targetLines === 3) {
    if (dandaClauses.length === 3) {
      result = [
        cleanFormattedLine(`${dandaClauses[0]} ।`),
        cleanFormattedLine(`${dandaClauses[1]} ।`),
        cleanFormattedLine(dandaClauses[2]),
      ];
    } else {
      const padas = meter.padas;
      const padaSum = padas.reduce((acc, p) => acc + p.syllableCount, 0);
      const cuts =
        padas.length === 6 && padaSum === n
          ? [
              padas[0].syllableCount + padas[1].syllableCount - 1,
              padas[0].syllableCount +
                padas[1].syllableCount +
                padas[2].syllableCount +
                padas[3].syllableCount -
                1,
            ]
          : [Math.round(n / 3) - 1, Math.round((2 * n) / 3) - 1];
      result = sliceTextAtSpanBoundaries(body, allSpans, cuts);
    }
  } else {
    if (dandaClauses.length === 2) {
      result = [
        cleanFormattedLine(`${dandaClauses[0]} ।`),
        cleanFormattedLine(dandaClauses[1]),
      ];
    } else {
      const padas = meter.padas;
      const padaSum = padas.reduce((acc, p) => acc + p.syllableCount, 0);
      const cut =
        padas.length === 4 && padaSum === n
          ? padas[0].syllableCount + padas[1].syllableCount - 1
          : Math.round(n / 2) - 1;
      result = sliceTextAtSpanBoundaries(body, allSpans, [cut]);
    }
  }

  if (result.length === 0) {
    return normalizedLines;
  }

  if (trailingMarker) {
    result[result.length - 1] = cleanFormattedLine(`${result[result.length - 1]} ${trailingMarker}`);
  }

  if (!forceMeterReflow && result.length <= 1) {
    return normalizedLines;
  }

  return result;
}

/**
 * Normalizes and preserves metrical line breaks in raw Sanskrit verse text,
 * merging only orphaned danda or verse-number continuation lines, and auto-splitting
 * unformatted single-line verses (or any verse when `forceMeterReflow` is true).
 */
export function formatShlokaLines(rawText: string, options?: FormatShlokaOptions): string[] {
  if (!rawText) return [];

  // Normalize newlines
  let text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  // Repair orphaned verse numbers separated from double danda: e.g. "॥\n 13 ॥" or "॥\n १-२९ ॥" -> "॥ 13 ॥"
  text = text.replace(/॥\s*\n\s*([0-9०-९\.\-]+)\s*॥?/g, '॥ $1 ॥');

  // Split lines
  const rawLines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];

  // If long prose commentary/preface (e.g. Mangala #17 with >400 chars and few dandas), preserve sentences
  const dandaCount = (text.match(/[।॥]/g) || []).length;
  if (text.length > 400 && dandaCount < 6) {
    return rawLines;
  }

  // Preserve intentional line breaks (2L, 3L, 4L); merge only orphaned danda/verse-number lines
  const mergedLines: string[] = [];
  for (const l of rawLines) {
    if (/^(?:[0-9०-९.-]+\s*॥|॥(?:\s*[0-9०-९.-]+\s*॥?)?|।)\s*$/.test(l) && mergedLines.length > 0) {
      mergedLines[mergedLines.length - 1] = `${mergedLines[mergedLines.length - 1]} ${l}`.trim();
    } else {
      mergedLines.push(l);
    }
  }

  // Clean and normalize spaces in each line
  const normalizedLines = mergedLines.map(cleanFormattedLine);

  const forceMeterReflow = Boolean(options?.forceMeterReflow);
  if (!forceMeterReflow && normalizedLines.length >= 2) {
    return normalizedLines;
  }

  return reflowShlokaLines(normalizedLines, forceMeterReflow);
}

/**
 * Returns canonical normalized verse string with lines joined by \n.
 */
export function normalizeShloka(rawText: string): string {
  return formatShlokaLines(rawText).join('\n');
}

/**
 * Determines appropriate CSS meter class from raw Devanagari lines:
 * - For 2-line/3-line hemistichs: >70 chars long, >48 medium, <=48 standard
 * - For 4-line padas (1 pada/line): >45 chars long (Sardulavikridita/Sragdhara),
 *   >34 medium (Mandakranta/Vasantatilaka), <=34 standard
 */
export function getShlokaMeterClass(rawLines: string[]): string {
  const maxLen = Math.max(...rawLines.map((l) => l.length), 0);
  if (rawLines.length >= 4) {
    if (maxLen > 45) {
      return 'shloka-meter-long';
    }
    if (maxLen > 34) {
      return 'shloka-meter-medium';
    }
    return 'shloka-meter-standard';
  }
  if (maxLen > 70) {
    return 'shloka-meter-long';
  }
  if (maxLen > 48) {
    return 'shloka-meter-medium';
  }
  return 'shloka-meter-standard';
}

/**
 * Formats a shloka into metrical lines and computes aligned Chandas analysis
 * on the returned lines so diagnostic UTF-16 offsets match rendered lines.
 */
export function formatShlokaWithMeter(
  rawText: string,
  options?: FormatShlokaOptions
): FormattedShlokaWithMeter {
  const lines = formatShlokaLines(rawText, options);
  const meter = detectChandas(lines.join('\n'));
  const meterClass = getShlokaMeterClass(lines);
  return { lines, meter, meterClass };
}

/**
 * Applies a Chandas AutoFixPayload to raw shloka text after normalizing with
 * `formatShlokaLines` so `lineIndex`, `charStart`, and `charEnd` match the
 * exact lines analyzed by `detectChandas`. Returns `rawText` unchanged if the
 * payload bounds are invalid.
 */
export function applyAutoFixToShlokaText(rawText: string, fix: AutoFixPayload): string {
  if (!rawText || !fix || typeof fix.replacement !== 'string') {
    return rawText;
  }

  const lines = formatShlokaLines(rawText);
  if (!Number.isInteger(fix.lineIndex) || fix.lineIndex < 0 || fix.lineIndex >= lines.length) {
    return rawText;
  }

  const line = lines[fix.lineIndex];
  if (
    !Number.isInteger(fix.charStart) ||
    !Number.isInteger(fix.charEnd) ||
    fix.charStart < 0 ||
    fix.charStart > fix.charEnd ||
    fix.charEnd > line.length
  ) {
    return rawText;
  }

  const updatedLines = [...lines];
  updatedLines[fix.lineIndex] =
    line.slice(0, fix.charStart) + fix.replacement + line.slice(fix.charEnd);
  return updatedLines.join('\n');
}
