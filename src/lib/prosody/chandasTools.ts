/**
 * src/lib/prosody/chandasTools.ts
 *
 * Pure, zero-dependency utilities for:
 * 1. Core-meter syllable-level Levenshtein edit-ops (never applied to extended exact-only catalog).
 * 2. Pingala Chandaḥsūtra Ch. 8 combinatorics: Saṅkhyā, Naṣṭa, Uddiṣṭa, Prastāra, Meru (Lagakriyā).
 * 3. Multi-script paste-in normalization reusing `romanSchemeToDevanagari` from `transliterate.ts`.
 */

import { romanSchemeToDevanagari } from '../transliterate';
import type { ExtendedChandasCatalog } from './extendedChandasCatalog';

export type PatternEditOpKind = 'MATCH' | 'TOGGLE' | 'INSERT' | 'DELETE';

export interface PatternEditOp {
  readonly kind: PatternEditOpKind;
  readonly pos: number; // 1-based position in actual (or expected for INSERT)
  readonly actual?: 'L' | 'G';
  readonly expected?: 'L' | 'G';
}

export interface PatternEditDiff {
  readonly distance: number;
  readonly similarity: number; // 0..1
  readonly ops: readonly PatternEditOp[];
  readonly summary: string;
}

/**
 * Computes exact Levenshtein edit operations between two `L`/`G` patterns.
 * Returns empty ops with similarity=1 when identical.
 */
export function computePatternEditDiff(actual: string, expected: string): PatternEditDiff {
  const m = actual.length;
  const n = expected.length;
  if (m === 0 && n === 0) {
    return { distance: 0, similarity: 1, ops: [], summary: 'पूर्णतः समानम्' };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = actual[i - 1] === expected[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1, // delete
        dp[i]![j - 1]! + 1, // insert
        dp[i - 1]![j - 1]! + cost // match or toggle
      );
    }
  }

  const opsReversed: PatternEditOp[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const a = actual[i - 1] as 'L' | 'G';
      const e = expected[j - 1] as 'L' | 'G';
      const cost = a === e ? 0 : 1;
      if (dp[i]![j] === dp[i - 1]![j - 1]! + cost) {
        opsReversed.push({
          kind: cost === 0 ? 'MATCH' : 'TOGGLE',
          pos: i,
          actual: a,
          expected: e,
        });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && dp[i]![j] === dp[i - 1]![j]! + 1) {
      opsReversed.push({
        kind: 'DELETE',
        pos: i,
        actual: actual[i - 1] as 'L' | 'G',
      });
      i--;
    } else if (j > 0) {
      opsReversed.push({
        kind: 'INSERT',
        pos: j,
        expected: expected[j - 1] as 'L' | 'G',
      });
      j--;
    }
  }

  const ops = opsReversed.reverse();
  const distance = dp[m]![n]!;
  const maxLen = Math.max(m, n);
  const similarity = maxLen === 0 ? 1 : Math.max(0, (maxLen - distance) / maxLen);

  const edits = ops.filter((o) => o.kind !== 'MATCH');
  const summary =
    edits.length === 0
      ? 'पूर्णतः समानम्'
      : edits
          .slice(0, 4)
          .map((o) => {
            if (o.kind === 'TOGGLE') return `अक्षर ${o.pos}: ${o.actual}→${o.expected}`;
            if (o.kind === 'DELETE') return `हटाएँ ${o.pos} (${o.actual})`;
            return `जोड़ें ${o.pos} (${o.expected})`;
          })
          .join(', ') + (edits.length > 4 ? ` (+${edits.length - 4})` : '');

  return { distance, similarity, ops, summary };
}

/**
 * Pingala `सङ्ख्या`: total distinct meters of length `n` = 2^n.
 */
export function pingalaSankhya(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > 26) {
    throw new Error(`Pingala length must be an integer in 1..26 (got ${n})`);
  }
  return 2 ** n;
}

/**
 * Pingala `नष्ट`: converts a 1-based Prastāra index into an `n`-syllable pattern.
 * Row 1 = all Guru (`G...G`), last row (2^n) = all Laghu (`L...L`), matching
 * Pingala's classical Prastāra ordering (halving odd/even rule).
 */
export function pingalaNashta(n: number, index1Based: number): string {
  const max = pingalaSankhya(n);
  if (!Number.isInteger(index1Based) || index1Based < 1 || index1Based > max) {
    throw new Error(`Naṣṭa index must be in 1..${max} (got ${index1Based})`);
  }
  let val = index1Based;
  let pattern = '';
  for (let i = 0; i < n; i++) {
    if (val % 2 === 1) {
      pattern += 'G';
      val = (val + 1) / 2;
    } else {
      pattern += 'L';
      val = val / 2;
    }
  }
  return pattern;
}

/**
 * Pingala `उद्दिष्ट`: inverse of `pingalaNashta` — returns the 1-based Prastāra index
 * for any non-empty `L`/`G` pattern.
 */
export function pingalaUddishta(pattern: string): number {
  if (!/^[LG]+$/.test(pattern) || pattern.length > 26) {
    throw new Error(`Uddiṣṭa requires a 1..26 char L/G pattern (got "${pattern}")`);
  }
  let index = 1;
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] === 'L') {
      index += 2 ** i;
    }
  }
  return index;
}

/**
 * Pingala `मेरुप्रस्तार` / `लगक्रिया`: binomial row giving counts of `n`-syllable
 * meters having `k` Laghus (and `n - k` Gurus) for `k = 0..n`.
 */
export function pingalaMeruRow(n: number): readonly number[] {
  if (!Number.isInteger(n) || n < 0 || n > 26) {
    throw new Error(`Meru row length must be an integer in 0..26 (got ${n})`);
  }
  let row = [1];
  for (let i = 1; i <= n; i++) {
    const next = [1];
    for (let j = 1; j < row.length; j++) {
      next.push(row[j - 1]! + row[j]!);
    }
    next.push(1);
    row = next;
  }
  return row;
}

/**
 * Enumerates Pingala's classical Prastāra table for `n` syllables (capped at `n <= 6` = 64 rows).
 */
export function pingalaPrastara(n: number): readonly { readonly index: number; readonly pattern: string }[] {
  if (!Number.isInteger(n) || n < 1 || n > 6) {
    throw new Error(`Prastāra preview capped at n in 1..6 (got ${n})`);
  }
  const total = pingalaSankhya(n);
  const rows: { index: number; pattern: string }[] = [];
  for (let idx = 1; idx <= total; idx++) {
    rows.push({ index: idx, pattern: pingalaNashta(n, idx) });
  }
  return rows;
}

export type ChandasInputScheme = 'auto' | 'devanagari' | 'iast' | 'slp1' | 'hk' | 'itrans';

export interface NormalizedChandasInput {
  readonly devanagari: string;
  readonly detectedScheme: Exclude<ChandasInputScheme, 'auto'>;
  readonly wasConverted: boolean;
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const IAST_DIACRITIC_RE = /[āīūṛṝḷḹṅñṭḍṇśṣḥṃm̐ĀĪŪṚṜḶḸṄÑṬḌṆŚṢḤṂ]/;
const SLP1_UNIQUE_RE = /[fFxXqQwWERQKJYCGDPBTMHSz]/;

export interface PatternIdentity {
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly category: 'samavritta' | 'savaiya';
  readonly jati?: string;
}

/** Looks up the canonical Samavṛtta or Savaiyā name (and jāti) for a single `L`/`G` pattern. */
export function identifyPatternName(
  pattern: string,
  catalog: ExtendedChandasCatalog | null
): PatternIdentity | null {
  if (!catalog || !/^[LG]+$/.test(pattern)) return null;
  const sama = catalog.samavrittaByPattern[pattern];
  if (sama) {
    return {
      primaryName: sama.primaryName,
      sanskrit: sama.sanskrit,
      category: 'samavritta',
      jati: sama.jati,
    };
  }
  const sav = catalog.savaiyaByPattern?.[pattern];
  if (sav) {
    return {
      primaryName: sav.primaryName,
      sanskrit: sav.sanskrit,
      category: 'savaiya',
    };
  }
  return null;
}

/** Returns the Sanskrit jāti label (उक्ता..उत्कृतिः or दण्डकः) for a syllable length. */
export function getJatiLabel(
  syllables: number,
  catalog: ExtendedChandasCatalog | null
): string | null {
  if (!catalog || !Number.isInteger(syllables) || syllables < 1) return null;
  const hit =
    catalog.jatis.find((j) => j.syllables === syllables) ??
    catalog.jatis.find((j) => j.syllables === -1);
  return hit ? hit.sanskrit : null;
}

/**
 * Converts optional scholarly Roman input (IAST, HK, ITRANS, SLP1) to NFC Devanagari
 * for scanning while preserving the caller's original textarea value.
 */
export function normalizeChandasInput(
  raw: string,
  scheme: ChandasInputScheme = 'auto'
): NormalizedChandasInput {
  if (!raw.trim()) {
    return { devanagari: raw, detectedScheme: 'devanagari', wasConverted: false };
  }
  if (scheme === 'devanagari') {
    return { devanagari: raw, detectedScheme: 'devanagari', wasConverted: false };
  }
  if (scheme !== 'auto') {
    return {
      devanagari: romanSchemeToDevanagari(raw, scheme),
      detectedScheme: scheme,
      wasConverted: true,
    };
  }
  if (DEVANAGARI_RE.test(raw)) {
    return { devanagari: raw, detectedScheme: 'devanagari', wasConverted: false };
  }
  if (IAST_DIACRITIC_RE.test(raw)) {
    return {
      devanagari: romanSchemeToDevanagari(raw, 'iast'),
      detectedScheme: 'iast',
      wasConverted: true,
    };
  }
  // Heuristic: SLP1 uses lowercase `f`/`x`/`q`/`w`/`z` for Sanskrit phonemes not in HK.
  const inferred: 'slp1' | 'hk' = /[fxqwz]/.test(raw) && SLP1_UNIQUE_RE.test(raw) ? 'slp1' : 'hk';
  return {
    devanagari: romanSchemeToDevanagari(raw, inferred),
    detectedScheme: inferred,
    wasConverted: true,
  };
}
