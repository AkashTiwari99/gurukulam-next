/**
 * src/lib/chandasDetector.ts
 *
 * Pure TypeScript Sanskrit Chandas (Prosody) Detector & Paninian Sandhi/Orthography Diagnostics.
 * Backed by ShastraDrivenProsodyEngine (v6.1).
 * - Zero external dependencies, zero path aliases, ES2020-compatible stdlib only.
 * - Exact UTF-16 `lineIndex`, `charStart`, and `charEnd` spans within `\n`-split lines.
 * - Supports 25 Samavritta meters, Upajati (including Arsha variants), 4-pada & 6-pada Anushtubh
 *   (Pathya + Vipulas + Arsha), Vedic Chandas (Nicrit/Bhurik/Virat/Svarat + Yan-Vyuha),
 *   Arya / Giti, Paninian Yati analysis, and Prose detection.
 */

import {
  analyzeVedicMeter,
  analyzeYatiBoundaries,
  evaluateAnushtubhCadence,
  evaluateHypermetricArshaOddPada,
  isArshaUpajatiCadence,
  isJagatiUpajatiPada,
  isValidArshaUpajati11Or12Pada,
  matchesSamavrittaPattern,
  resolvePadaWithBacktracking,
  scanShikshaSyllables,
  SHASTRA_ARDHASAMAVRITTA_CATALOG,
  SHASTRA_RULE_REGISTRY,
  ShastraDrivenProsodyEngine,
  shastraProsodyEngine,
  splitIntoShastraPadas,
  validateUpajatiPadaShastra,
  type ArdhasamavrittaSpec,
  type CorpusGenre,
  type EngineReportSeverity,
  type ProsodyDomain,
  type RuleOutcome,
  type ShastraRuleId,
  type ShastraRuleTrace,
  type ShikshaSyllable,
  type SyllableWeight,
  type VedicAnalysisResult,
  type YatiWarning,
} from './prosody/ShastraDrivenProsodyEngine';

export {
  SHASTRA_RULE_REGISTRY,
  ShastraDrivenProsodyEngine,
  shastraProsodyEngine,
  type CorpusGenre,
  type EngineReportSeverity,
  type ProsodyDomain,
  type RuleOutcome,
  type ShastraRuleId,
  type ShastraRuleTrace,
  type SyllableWeight,
  type VedicAnalysisResult,
  type YatiWarning,
};

export type Weight = 'L' | 'G';
export type RecommendedLayout = '2-line' | '3-line' | '4-line' | 'prose';
export type DiagnosticSeverity = 'error' | 'warning';

export interface MeterValidationResult {
  isValid: boolean;
  detectedMeter: string;
  diagnosticLevel: 'NONE' | 'INFO_ARSHA_LICENSE' | 'ERROR';
  message: string;
  firedRules?: ShastraRuleTrace[];
}
export type DiagnosticCode =
  | 'MISSING_ANUSVARA_OR_VISARGA'
  | 'UNEXPECTED_GURU_WEIGHT'
  | 'MISSING_TERMINAL_MAKARA_HALANT'
  | 'DROPPED_SYLLABLE'
  | 'EXTRA_SYLLABLE'
  | 'PADANTA_ANUSVARA_BEFORE_VOWEL'
  | 'PADANTA_MAKARA_BEFORE_CONSONANT'
  | 'ANUSHTUBH_CADENCE_ERROR'
  | 'PUNCTUATION_OR_SPACING_ERROR';

export interface SyllableSpan {
  text: string;
  weight: Weight;
  lineIndex: number;
  charStart: number;
  charEnd: number;
  matra?: 1 | 2 | 3;
  isPluta?: boolean;
  gOptL?: boolean;
  hasYanVyuhaCandidate?: boolean;
}

export interface AutoFixPayload {
  lineIndex: number;
  charStart: number;
  charEnd: number;
  replacement: string;
  label?: string;
}

export interface ShlokaDiagnostic {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  lineIndex: number;
  charStart: number;
  charEnd: number;
  snippet?: string;
  message: string;
  suggestion?: string;
  autoFix?: AutoFixPayload;
}

export interface PadaAnalysis {
  padaIndex: number;
  syllables: SyllableSpan[];
  pattern: string;
  expectedPattern?: string;
  syllableCount: number;
  isValid: boolean;
  usedPadantaGuru?: boolean;
  flippedGOptLIndices?: number[];
}

export interface ChandasResult {
  meterName: string;
  meterSanskrit?: string;
  meterType:
    | 'samavritta'
    | 'ardhasamavritta'
    | 'vishamavritta'
    | 'anushtubh'
    | 'matra'
    | 'unknown'
    | 'prose';
  confidence: number;
  isValid: boolean;
  isArshaVariant?: boolean;
  arshaNote?: string;
  shastraDomain?: ProsodyDomain;
  firedShastraRules?: ShastraRuleTrace[];
  yatiWarnings?: YatiWarning[];
  vedicAnalysis?: VedicAnalysisResult;
  padas: PadaAnalysis[];
  syllablesPerPada: number[];
  recommendedLayout: RecommendedLayout;
  diagnostics: ShlokaDiagnostic[];
}

interface MeterDefinition {
  name: string;
  sanskrit: string;
  syllablesPerPada: number;
  pattern: string;
}

const METER_CATALOG: readonly MeterDefinition[] = [
  { name: 'Pramanika', sanskrit: 'प्रमाणिका', syllablesPerPada: 8, pattern: 'LGLGLGLG' },
  { name: 'Vidyunmala', sanskrit: 'विद्युन्माला', syllablesPerPada: 8, pattern: 'GGGGGGGG' },
  { name: 'Indravajra', sanskrit: 'इन्द्रवज्रा', syllablesPerPada: 11, pattern: 'GGLGGLLGLGG' },
  { name: 'Upendravajra', sanskrit: 'उपेन्द्रवज्रा', syllablesPerPada: 11, pattern: 'LGLGGLLGLGG' },
  { name: 'Shalini', sanskrit: 'शालिनी', syllablesPerPada: 11, pattern: 'GGGGGLGGLGG' },
  { name: 'Rathoddhata', sanskrit: 'रथोद्धता', syllablesPerPada: 11, pattern: 'GLGLLLGLGLG' },
  { name: 'Svagata', sanskrit: 'स्वागता', syllablesPerPada: 11, pattern: 'GLGLLLGLLGG' },
  { name: 'Dodhaka', sanskrit: 'दोधकम्', syllablesPerPada: 11, pattern: 'GLLGLLGLLGG' },
  { name: 'Vamshastha', sanskrit: 'वंशस्थम्', syllablesPerPada: 12, pattern: 'LGLGGLLGLGLG' },
  { name: 'Indravamsha', sanskrit: 'इन्द्रवंशा', syllablesPerPada: 12, pattern: 'GGLGGLLGLGLG' },
  { name: 'Bhujangaprayata', sanskrit: 'भुजङ्गप्रयातम्', syllablesPerPada: 12, pattern: 'LGGLGGLGGLGG' },
  { name: 'Drutavilambita', sanskrit: 'द्रुतविलम्बितम्', syllablesPerPada: 12, pattern: 'LLLGLLGLLGLG' },
  { name: 'Totaka', sanskrit: 'तोटकम्', syllablesPerPada: 12, pattern: 'LLGLLGLLGLLG' },
  { name: 'Sragvini', sanskrit: 'स्रग्विणी', syllablesPerPada: 12, pattern: 'GLGGLGGLGGLG' },
  { name: 'Praharshini', sanskrit: 'प्रहर्षिणी', syllablesPerPada: 13, pattern: 'GGGLLLLGLGLGG' },
  { name: 'Ruchira', sanskrit: 'रुचिरा', syllablesPerPada: 13, pattern: 'LGLGLLLLGLGLG' },
  { name: 'Vasantatilaka', sanskrit: 'वसन्ततिलका', syllablesPerPada: 14, pattern: 'GGLGLLLGLLGLGG' },
  { name: 'Malini', sanskrit: 'मालिनी', syllablesPerPada: 15, pattern: 'LLLLLLGGGLGGLGG' },
  { name: 'Panchachamara', sanskrit: 'पञ्चचामरम्', syllablesPerPada: 16, pattern: 'LGLGLGLGLGLGLGLG' },
  { name: 'Shikharini', sanskrit: 'शिखरिणी', syllablesPerPada: 17, pattern: 'LGGGGGLLLLLGGLLLG' },
  { name: 'Mandakranta', sanskrit: 'मन्दाक्रान्ता', syllablesPerPada: 17, pattern: 'GGGGLLLLLGGLGGLGG' },
  { name: 'Harini', sanskrit: 'हरिणी', syllablesPerPada: 17, pattern: 'LLLLLGGGGGLGLLGLG' },
  { name: 'Prithvi', sanskrit: 'पृथ्वी', syllablesPerPada: 17, pattern: 'LGLLLGLGLLLGLGGLG' },
  { name: 'Shardulavikridita', sanskrit: 'शार्दूलविक्रीडितम्', syllablesPerPada: 19, pattern: 'GGGLLGLGLLLGGGLGGLG' },
  { name: 'Sragdhara', sanskrit: 'स्रग्धरा', syllablesPerPada: 21, pattern: 'GGGGLGGLLLLLLGGLGGLGG' },
];

// --- Devanagari Unicode Character Classification (Sandhi & AutoFix Helpers) ---

const ANUSVARA = '\u0902';

function isConsonant(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 0x0915 && code <= 0x0939) || (code >= 0x0958 && code <= 0x095f);
}

function isShortVowel(ch: string): boolean {
  return (
    ch === '\u0905' || // अ
    ch === '\u0907' || // इ
    ch === '\u0909' || // उ
    ch === '\u090B' || // ऋ
    ch === '\u090C' || // ऌ
    ch === '\u0904' || // ऄ
    ch === '\u090E' || // ऎ
    ch === '\u0912' // ऒ
  );
}

function isLongVowel(ch: string): boolean {
  return (
    ch === '\u0906' || // आ
    ch === '\u0908' || // ई
    ch === '\u090A' || // ऊ
    ch === '\u0960' || // ॠ
    ch === '\u0961' || // ॡ
    ch === '\u090F' || // ए
    ch === '\u0910' || // ऐ
    ch === '\u0913' || // ओ
    ch === '\u0914' || // औ
    ch === '\u090D' || // ऍ
    ch === '\u0911' || // ऑ
    ch === '\u0972' // ॲ
  );
}

function isIndependentVowel(ch: string): boolean {
  return isShortVowel(ch) || isLongVowel(ch);
}

function toShikshaSyllable(s: SyllableSpan): ShikshaSyllable {
  return {
    text: s.text,
    weight: s.weight,
    matra: s.matra ?? (s.weight === 'G' ? 2 : 1),
    isPluta: s.isPluta ?? false,
    hasAvagrahaAdjacent: false,
    gOptL: s.gOptL ?? false,
    hasYanVyuhaCandidate: s.hasYanVyuhaCandidate ?? false,
    lineIndex: s.lineIndex,
    charStart: s.charStart,
    charEnd: s.charEnd,
  };
}

function fromShikshaSyllable(s: ShikshaSyllable): SyllableSpan {
  return {
    text: s.text,
    weight: s.weight,
    lineIndex: s.lineIndex,
    charStart: s.charStart,
    charEnd: s.charEnd,
    matra: s.matra,
    isPluta: s.isPluta,
    gOptL: s.gOptL,
    hasYanVyuhaCandidate: s.hasYanVyuhaCandidate,
  };
}

/**
 * Scans Sanskrit Devanagari text line-by-line into SyllableSpans with exact UTF-16 offsets
 * using Shiksha rules (Matra Kala, Naradiya Pluta '३', Repha Krama-Dvitva, Avagraha 'ऽ', G_OPT_L).
 */
export function scanSyllableSpans(text: string): SyllableSpan[] {
  if (!text) return [];
  return scanShikshaSyllables(text).syllables.map(fromShikshaSyllable);
}

// --- Helper Functions for Pada Splitting & Pattern Scoring ---

function patternOf(syls: SyllableSpan[]): string {
  return syls.map((s) => s.weight).join('');
}

function matraOf(syls: SyllableSpan[], allowPadanta = false): number {
  let sum = 0;
  for (let i = 0; i < syls.length; i++) {
    const m = syls[i].matra ?? (syls[i].weight === 'G' ? 2 : 1);
    if (allowPadanta && i === syls.length - 1 && m === 1) {
      sum += 2;
    } else {
      sum += m;
    }
  }
  return sum;
}

function hasWordBoundaryBefore(lines: string[], syl: SyllableSpan): boolean {
  const line = lines[syl.lineIndex];
  if (!line || syl.charStart === 0) return true;
  const prev = line[syl.charStart - 1];
  return prev === ' ' || prev === '\t' || prev === '।' || prev === '॥';
}

function isWordFinalSyllable(lines: string[], syl: SyllableSpan): boolean {
  const line = lines[syl.lineIndex];
  if (!line) return true;
  if (syl.charEnd >= line.length) return true;
  const next = line[syl.charEnd];
  return next === ' ' || next === '\t' || next === '।' || next === '॥';
}

function isCompatibleWeight(
  actual: string,
  expected: string,
  pos: number,
  expectedLen: number,
  allowPos0Free: boolean
): boolean {
  if (allowPos0Free && pos === 0) return true;
  if (pos === expectedLen - 1 && expected === 'G') return true; // पादान्ते गुरुर्वा
  return actual === expected;
}

/**
 * Computes edit distance between an actual L/G pattern and an expected Samavritta pattern.
 */
function dpAlignmentDistance(
  actual: string,
  expected: string,
  allowPos0Free: boolean
): number {
  const m = actual.length;
  const n = expected.length;
  const dp: number[][] = [];
  for (let i = 0; i <= m; i++) {
    const row: number[] = new Array<number>(n + 1);
    row[0] = i * 1.5;
    dp.push(row);
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = j * 1.5;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = isCompatibleWeight(actual[i - 1], expected[j - 1], j - 1, n, allowPos0Free)
        ? 0
        : 1;
      const diag = dp[i - 1][j - 1] + subCost;
      const del = dp[i - 1][j] + 1.5;
      const ins = dp[i][j - 1] + 1.5;
      dp[i][j] = Math.min(diag, del, ins);
    }
  }
  return dp[m][n];
}

interface AlignmentGapResult {
  extraIndices: number[];
  droppedAfterActualIndices: number[];
}

function traceAlignmentGaps(
  actual: string,
  expected: string,
  allowPos0Free: boolean
): AlignmentGapResult {
  const m = actual.length;
  const n = expected.length;
  const dp: number[][] = [];
  for (let i = 0; i <= m; i++) {
    const row: number[] = new Array<number>(n + 1);
    row[0] = i * 1.5;
    dp.push(row);
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = j * 1.5;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = isCompatibleWeight(actual[i - 1], expected[j - 1], j - 1, n, allowPos0Free)
        ? 0
        : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + subCost,
        dp[i - 1][j] + 1.5,
        dp[i][j - 1] + 1.5
      );
    }
  }

  const extraIndices: number[] = [];
  const droppedAfterActualIndices: number[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const subCost = isCompatibleWeight(actual[i - 1], expected[j - 1], j - 1, n, allowPos0Free)
        ? 0
        : 1;
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1.5)) < 1e-6) {
      extraIndices.push(i - 1);
      i--;
    } else {
      droppedAfterActualIndices.push(i);
      j--;
    }
  }

  extraIndices.reverse();
  droppedAfterActualIndices.reverse();
  return { extraIndices, droppedAfterActualIndices };
}

function isValidAnushtubhCadence(
  pattern: string,
  isEvenPada: boolean,
  domain: ProsodyDomain = 'ARSHA'
): boolean {
  return evaluateAnushtubhCadence(pattern, isEvenPada, domain).valid;
}

function splitAtMatraTarget(
  syls: SyllableSpan[],
  targetMatra: number,
  allowPadanta = true
): number | null {
  let sum = 0;
  let padantaFallback: number | null = null;
  for (let i = 0; i < syls.length - 1; i++) {
    const m = syls[i].matra ?? (syls[i].weight === 'G' ? 2 : 1);
    sum += m;
    if (sum === targetMatra) {
      return i + 1;
    }
    if (allowPadanta && sum + 1 === targetMatra && m === 1 && padantaFallback === null) {
      padantaFallback = i + 1;
    }
    if (sum > targetMatra) {
      return padantaFallback;
    }
  }
  return padantaFallback;
}

function trySplitAryaOrGiti(
  line1: SyllableSpan[],
  line2: SyllableSpan[]
): { name: 'Arya' | 'Giti'; sanskrit: string; padas: SyllableSpan[][] } | null {
  const m1 = matraOf(line1, false);
  const m1Pad = matraOf(line1, true);
  const m2 = matraOf(line2, false);
  const m2Pad = matraOf(line2, true);
  if (m1 !== 30 && m1Pad !== 30) return null;
  if (m2 !== 27 && m2 !== 30 && m2Pad !== 27 && m2Pad !== 30) return null;

  const s1 = splitAtMatraTarget(line1, 12, true);
  const s2 = splitAtMatraTarget(line2, 12, true);
  if (s1 === null || s2 === null) return null;

  const isArya = m2 === 27 || (m2 !== 30 && m2Pad === 27);
  return {
    name: isArya ? 'Arya' : 'Giti',
    sanskrit: isArya ? 'आर्या' : 'गीतिः',
    padas: [line1.slice(0, s1), line1.slice(s1), line2.slice(0, s2), line2.slice(s2)],
  };
}

function splitOddHemistichIntoTwo(
  lines: string[],
  ls: SyllableSpan[],
  targetHalf: number,
  isSecondHemistich: boolean,
  domain: ProsodyDomain = 'ARSHA'
): SyllableSpan[][] {
  if (ls.length <= 1) return [ls];
  if (ls.length === 2 * targetHalf) {
    return [ls.slice(0, targetHalf), ls.slice(targetHalf)];
  }
  const candA = targetHalf;
  const candB = ls.length - targetHalf;
  if (candA <= 0 || candA >= ls.length || candB <= 0 || candB >= ls.length || candA === candB) {
    const mid = Math.floor(ls.length / 2);
    return [ls.slice(0, mid), ls.slice(mid)];
  }

  const scoreCandidate = (splitIdx: number): number => {
    const first = ls.slice(0, splitIdx);
    const second = ls.slice(splitIdx);
    let score = 0;
    if (hasWordBoundaryBefore(lines, ls[splitIdx])) score += 20;
    if (targetHalf === 8 || targetHalf === 9) {
      if (first.length === 8 && isValidAnushtubhCadence(patternOf(first), false, domain)) {
        score += 4;
      } else if (
        domain === 'ARSHA' &&
        first.length === 9 &&
        second.length === 8 &&
        evaluateHypermetricArshaOddPada(first.map(toShikshaSyllable), lines).valid
      ) {
        score += 5;
      }
      if (second.length === 8 && isValidAnushtubhCadence(patternOf(second), true, domain)) {
        score += 4;
      }
      if (second.length === 8) score += 0.2;
    } else {
      // Find best Samavritta meter of length targetHalf
      let bestFirst = 99;
      let bestSecond = 99;
      for (const m of METER_CATALOG) {
        if (m.syllablesPerPada !== targetHalf) continue;
        if (first.length === targetHalf) {
          bestFirst = Math.min(bestFirst, dpAlignmentDistance(patternOf(first), m.pattern, false));
        }
        if (second.length === targetHalf) {
          bestSecond = Math.min(bestSecond, dpAlignmentDistance(patternOf(second), m.pattern, false));
        }
      }
      if (first.length === targetHalf) score += Math.max(0, 5 - bestFirst);
      if (second.length === targetHalf) score += Math.max(0, 5 - bestSecond);
    }
    // Slight preference for placing known half-length on the intact side if odd/even match
    if (isSecondHemistich && second.length === targetHalf) score += 0.1;
    return score;
  };

  const splitIdx = scoreCandidate(candA) >= scoreCandidate(candB) ? candA : candB;
  return [ls.slice(0, splitIdx), ls.slice(splitIdx)];
}

function splitSingleLineNoDanda(lines: string[], syls: SyllableSpan[]): SyllableSpan[][] {
  const n = syls.length;
  if (n < 12) return [syls];

  // 1. Try Arya / Giti on 1 line
  const totalMatra = matraOf(syls);
  if (totalMatra === 57 || totalMatra === 60) {
    const c1 = splitAtMatraTarget(syls, 12);
    const c2 = splitAtMatraTarget(syls, 30);
    const c3 = splitAtMatraTarget(syls, 42);
    if (c1 !== null && c2 !== null && c3 !== null) {
      return [syls.slice(0, c1), syls.slice(c1, c2), syls.slice(c2, c3), syls.slice(c3)];
    }
  }

  // 2. Try 6-pada Anushtubh (around 48 syllables)
  if (n >= 45 && n <= 51) {
    const pSize = Math.round(n / 6);
    if (n === 48) {
      return [
        syls.slice(0, 8),
        syls.slice(8, 16),
        syls.slice(16, 24),
        syls.slice(24, 32),
        syls.slice(32, 40),
        syls.slice(40, 48),
      ];
    }
    const cuts = [pSize, pSize * 2, pSize * 3, pSize * 4, pSize * 5];
    return [
      syls.slice(0, cuts[0]),
      syls.slice(cuts[0], cuts[1]),
      syls.slice(cuts[1], cuts[2]),
      syls.slice(cuts[2], cuts[3]),
      syls.slice(cuts[3], cuts[4]),
      syls.slice(cuts[4]),
    ];
  }

  // 3. Exact 4-way split if divisible by 4 and >= 28 (or 16 half-shloka -> 2 padas)
  if (n === 16) {
    return [syls.slice(0, 8), syls.slice(8, 16)];
  }
  if (n % 4 === 0 && n >= 28) {
    const q = n / 4;
    return [
      syls.slice(0, q),
      syls.slice(q, q * 2),
      syls.slice(q * 2, q * 3),
      syls.slice(q * 3, n),
    ];
  }

  // 4. Unequal 4-pada split (1-line unpunctuated verse with dropped/extra syllable):
  // Snap boundaries near multiples of candidate pada length to word boundaries
  const candidates = [8, 11, 12, 13, 14, 15, 16, 17, 19, 21];
  let bestTarget = Math.round(n / 4);
  let bestDiff = 999;
  for (const c of candidates) {
    const diff = Math.abs(n - 4 * c);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestTarget = c;
    }
  }
  const snapBoundary = (approx: number, minIdx: number, maxIdx: number): number => {
    let best = Math.max(minIdx, Math.min(maxIdx, approx));
    let bestScore = -999;
    for (let idx = Math.max(minIdx, approx - 2); idx <= Math.min(maxIdx, approx + 2); idx++) {
      let s = -Math.abs(idx - approx);
      if (hasWordBoundaryBefore(lines, syls[idx])) s += 3;
      if (s > bestScore) {
        bestScore = s;
        best = idx;
      }
    }
    return best;
  };
  const b1 = snapBoundary(bestTarget, 2, n - 6);
  const b2 = snapBoundary(b1 + bestTarget, b1 + 2, n - 4);
  const b3 = snapBoundary(b2 + bestTarget, b2 + 2, n - 2);
  return [syls.slice(0, b1), syls.slice(b1, b2), syls.slice(b2, b3), syls.slice(b3)];
}

function expandCompoundLineSegments(
  lines: string[],
  nonEmptyLines: SyllableSpan[][],
  domain: ProsodyDomain
): SyllableSpan[][] | null {
  if (nonEmptyLines.length < 4) return null;

  for (const halfLen of [11, 12] as const) {
    const doubleLen = halfLen * 2;
    const allMatch = nonEmptyLines.every((s) => s.length === halfLen || s.length === doubleLen);
    const hasSingle = nonEmptyLines.some((s) => s.length === halfLen);
    const hasDouble = nonEmptyLines.some((s) => s.length === doubleLen);
    if (allMatch && hasSingle && hasDouble) {
      const expanded: SyllableSpan[][] = [];
      for (const seg of nonEmptyLines) {
        if (seg.length === doubleLen) {
          expanded.push(seg.slice(0, halfLen), seg.slice(halfLen));
        } else {
          expanded.push(seg);
        }
      }
      return expanded;
    }
  }

  if (
    nonEmptyLines.length % 2 === 0 &&
    nonEmptyLines.every((s) => s.length >= 14 && s.length <= 18) &&
    nonEmptyLines.filter((s) => s.length === 16).length >= Math.ceil(nonEmptyLines.length / 2)
  ) {
    if (nonEmptyLines.length === 4) {
      const samavritta16 = METER_CATALOG.filter((m) => m.syllablesPerPada === 16);
      const isSamavritta16 = samavritta16.some(
        (m) =>
          nonEmptyLines.filter(
            (s) =>
              s.length === 16 &&
              resolvePadaWithBacktracking(
                s.map(toShikshaSyllable),
                (pat) => matchesSamavrittaPattern(pat, m.pattern)
              ).matched
          ).length >= 2
      );
      if (isSamavritta16) return null;
    }

    const expanded: SyllableSpan[][] = [];
    for (let i = 0; i < nonEmptyLines.length; i++) {
      const pair = splitOddHemistichIntoTwo(lines, nonEmptyLines[i], 8, i % 2 === 1, domain);
      expanded.push(pair[0], pair[1]);
    }
    return expanded;
  }

  return null;
}

function splitIntoPadas(
  lines: string[],
  allSpans: SyllableSpan[],
  domain: ProsodyDomain = 'ARSHA'
): SyllableSpan[][] {
  const byLine: SyllableSpan[][] = lines.map(() => []);
  for (const sp of allSpans) {
    if (sp.lineIndex >= 0 && sp.lineIndex < byLine.length) {
      byLine[sp.lineIndex].push(sp);
    }
  }
  const nonEmptyLines = byLine.filter((arr) => arr.length > 0);
  if (nonEmptyLines.length === 0) return [];

  if (nonEmptyLines.length >= 4) {
    const expanded = expandCompoundLineSegments(lines, nonEmptyLines, domain);
    if (expanded) return expanded;
  }

  if (nonEmptyLines.length === 4) {
    return nonEmptyLines;
  }

  if (nonEmptyLines.length === 3) {
    const total = allSpans.length;
    const allHalfSized = nonEmptyLines.every((arr) => arr.length >= 12 && arr.length <= 20);
    if (allHalfSized && total >= 38 && total <= 56) {
      const padas: SyllableSpan[][] = [];
      for (const ls of nonEmptyLines) {
        const split = splitOddHemistichIntoTwo(lines, ls, 8, false);
        padas.push(split[0], split[1]);
      }
      return padas;
    }
    // Broken 4-pada verse across 3 lines: split the longest line in 2
    let maxIdx = 0;
    for (let i = 1; i < nonEmptyLines.length; i++) {
      if (nonEmptyLines[i].length > nonEmptyLines[maxIdx].length) maxIdx = i;
    }
    const avgOther =
      nonEmptyLines.reduce((acc, arr, idx) => (idx === maxIdx ? acc : acc + arr.length), 0) / 2;
    const padas: SyllableSpan[][] = [];
    for (let i = 0; i < nonEmptyLines.length; i++) {
      if (i === maxIdx) {
        const split = splitOddHemistichIntoTwo(lines, nonEmptyLines[i], Math.round(avgOther), false, domain);
        padas.push(split[0], split[1]);
      } else {
        padas.push(nonEmptyLines[i]);
      }
    }
    return padas;
  }

  if (nonEmptyLines.length === 2) {
    const l1 = nonEmptyLines[0];
    const l2 = nonEmptyLines[1];
    // Prevent Viyoginī (10+11 = 14+16 = 30 mātrās per half) from colliding with Gīti 12+18 mātrā split
    const isViyoginiPair =
      l1.length === 21 &&
      l2.length === 21 &&
      hasWordBoundaryBefore(lines, l1[10]) &&
      hasWordBoundaryBefore(lines, l2[10]) &&
      dpAlignmentDistance(patternOf(l1.slice(0, 10)), 'LLGLLGLGLG', false) <= 1;
    if (isViyoginiPair) {
      return [l1.slice(0, 10), l1.slice(10), l2.slice(0, 10), l2.slice(10)];
    }

    // Check Arya / Giti first
    const arya = trySplitAryaOrGiti(l1, l2);
    if (arya) {
      return arya.padas;
    }
    if (l1.length + l2.length === 16 && l1.length >= 7 && l2.length >= 7) {
      return [l1, l2];
    }
    let targetHalf1: number;
    let targetHalf2: number;
    if (l1.length === 25 && l2.length === 25) {
      targetHalf1 = 12;
      targetHalf2 = 12;
    } else if (l1.length === 23 && l2.length === 23) {
      targetHalf1 = 11;
      targetHalf2 = 11;
    } else if (l1.length === 21 && l2.length === 21) {
      targetHalf1 = 10;
      targetHalf2 = 10;
    } else {
      targetHalf1 = l2.length % 2 === 0 ? l2.length / 2 : Math.round(l1.length / 2);
      targetHalf2 = l1.length % 2 === 0 ? l1.length / 2 : Math.round(l2.length / 2);
    }
    const s1 = splitOddHemistichIntoTwo(lines, l1, targetHalf1, false, domain);
    const s2 = splitOddHemistichIntoTwo(lines, l2, targetHalf2, true, domain);
    return [...s1, ...s2];
  }

  if (nonEmptyLines.length === 1) {
    const ls = nonEmptyLines[0];
    const lineIdx = ls[0].lineIndex;
    const lineStr = lines[lineIdx];

    // Check internal single dandas (।)
    const dandaPositions: number[] = [];
    for (let i = 0; i < lineStr.length; i++) {
      if (lineStr[i] === '।') {
        dandaPositions.push(i);
      }
    }
    // Filter out trailing । if it's at the very end after all syllables
    const lastSylEnd = ls[ls.length - 1].charEnd;
    const internalDandas = dandaPositions.filter((pos) => pos < lastSylEnd);

    if (internalDandas.length === 1) {
      const dPos = internalDandas[0];
      const h1 = ls.filter((sp) => sp.charEnd <= dPos);
      const h2 = ls.filter((sp) => sp.charStart > dPos);
      if (h1.length > 0 && h2.length > 0) {
        const arya = trySplitAryaOrGiti(h1, h2);
        if (arya) return arya.padas;
        const target1 = h2.length % 2 === 0 ? h2.length / 2 : Math.round(h1.length / 2);
        const target2 = h1.length % 2 === 0 ? h1.length / 2 : Math.round(h2.length / 2);
        return [
          ...splitOddHemistichIntoTwo(lines, h1, target1, false, domain),
          ...splitOddHemistichIntoTwo(lines, h2, target2, true, domain),
        ];
      }
    } else if (internalDandas.length === 2) {
      const d1 = internalDandas[0];
      const d2 = internalDandas[1];
      const c1 = ls.filter((sp) => sp.charEnd <= d1);
      const c2 = ls.filter((sp) => sp.charStart > d1 && sp.charEnd <= d2);
      const c3 = ls.filter((sp) => sp.charStart > d2);
      if (c1.length > 0 && c2.length > 0 && c3.length > 0) {
        return [
          ...splitOddHemistichIntoTwo(lines, c1, 8, false, domain),
          ...splitOddHemistichIntoTwo(lines, c2, 8, false, domain),
          ...splitOddHemistichIntoTwo(lines, c3, 8, false, domain),
        ];
      }
    }

    return splitSingleLineNoDanda(lines, ls);
  }

  return nonEmptyLines;
}

// --- Meter Classification ---

interface MeterMatch {
  meterName: string;
  meterSanskrit?: string;
  meterType: ChandasResult['meterType'];
  recommendedLayout: RecommendedLayout;
  confidence: number;
  expectedPatterns: (string | undefined)[];
  isUpajati: boolean;
  upajatiExpectedLen: number;
  isArsha11_12?: boolean;
}

function classifyMeter(
  lines: string[],
  padas: SyllableSpan[][],
  nonEmptyLineCount: number,
  domain: ProsodyDomain = 'ARSHA'
): MeterMatch {
  const totalSyllables = padas.reduce((acc, p) => acc + p.length, 0);

  // 1. Check 2-pada Half-Anushtubh
  if (
    padas.length === 2 &&
    totalSyllables >= 14 &&
    totalSyllables <= 18 &&
    padas.every((p) => p.length >= 7 && p.length <= 9)
  ) {
    return {
      meterName: 'Anushtubh (Half-Shloka)',
      meterSanskrit: 'अनुष्टुप् (अर्धश्लोकः)',
      meterType: 'anushtubh',
      recommendedLayout: '2-line',
      confidence: 0.92,
      expectedPatterns: padas.map(() => '........'),
      isUpajati: false,
      upajatiExpectedLen: 0,
    };
  }

  // 2. Check multi-shloka even-pada Anushtubh (6, 8, 12, ... padas)
  if (padas.length >= 6 && padas.length % 2 === 0) {
    const avgLen = totalSyllables / padas.length;
    if (avgLen >= 6.5 && avgLen <= 9.5) {
      return {
        meterName: padas.length === 6 ? 'Anushtubh (6-Pada)' : `Anushtubh (${padas.length}-Pada)`,
        meterSanskrit: padas.length === 6 ? 'अनुष्टुप् (षट्पदी)' : 'अनुष्टुप्',
        meterType: 'anushtubh',
        recommendedLayout: '3-line',
        confidence: 0.95,
        expectedPatterns: padas.map(() => '........'),
        isUpajati: false,
        upajatiExpectedLen: 0,
      };
    }
  }

  // 3. Check 4-pada or 6-pada Vritta / Ardhasamavritta / Upajati / Anushtubh
  if (padas.length === 4 || padas.length === 6) {
    const patterns = padas.map(patternOf);

    // 3a. Evaluate Ardhasamavritta (Pushpitagra, Aupacchandasika, Viyogini)
    let bestArdhaSpec: ArdhasamavrittaSpec | null = null;
    let bestArdhaMatched = -1;
    let bestArdhaExactLen = -1;
    let bestArdhaDist = Infinity;

    for (const spec of SHASTRA_ARDHASAMAVRITTA_CATALOG) {
      let matched = 0;
      let exactLen = 0;
      let dist = 0;
      for (let i = 0; i < padas.length; i++) {
        const expectedPat = i % 2 === 0 ? spec.oddPattern : spec.evenPattern;
        if (padas[i].length === expectedPat.length) exactLen++;
        const res = resolvePadaWithBacktracking(
          padas[i].map(toShikshaSyllable),
          (pat) => matchesSamavrittaPattern(pat, expectedPat),
          true
        );
        if (res.matched) matched++;
        const candPat = res.matched ? res.resolvedPattern : patterns[i];
        dist += dpAlignmentDistance(candPat, expectedPat, false);
      }
      if (
        matched > bestArdhaMatched ||
        (matched === bestArdhaMatched && dist < bestArdhaDist)
      ) {
        bestArdhaMatched = matched;
        bestArdhaExactLen = exactLen;
        bestArdhaDist = dist;
        bestArdhaSpec = spec;
      }
    }

    // 3b. Check exact or closest Samavritta meter (honoring G_OPT_L and Padanta Guru)
    let bestMeter: MeterDefinition | null = null;
    let bestDist = Infinity;

    for (const m of METER_CATALOG) {
      let dist = 0;
      for (let i = 0; i < padas.length; i++) {
        const res = resolvePadaWithBacktracking(
          padas[i].map(toShikshaSyllable),
          (pat) => matchesSamavrittaPattern(pat, m.pattern),
          true
        );
        const candPat = res.matched ? res.resolvedPattern : patterns[i];
        dist += dpAlignmentDistance(candPat, m.pattern, false);
      }
      if (dist < bestDist) {
        bestDist = dist;
        bestMeter = m;
      }
    }

    // 3c. Check Upajati (Indravajra/Upendravajra 11 syl OR Indravamsha/Vamshastha 12 syl)
    const upajatiPairs: Array<{ base: string; len: number }> = [
      { base: 'GGLGGLLGLGG', len: 11 }, // Indravajra / Upendravajra
      { base: 'GGLGGLLGLGLG', len: 12 }, // Indravamsha / Vamshastha
    ];
    let bestUpajatiDist = Infinity;
    let bestUpajatiPair: { base: string; len: number } | null = null;
    for (const pair of upajatiPairs) {
      let dist = 0;
      let hasGStart = false;
      let hasLStart = false;
      for (let i = 0; i < padas.length; i++) {
        const res = resolvePadaWithBacktracking(
          padas[i].map(toShikshaSyllable),
          (pat) =>
            pat.length === pair.len &&
            matchesSamavrittaPattern('G' + pat.slice(1), pair.base),
          true
        );
        const candPat = res.matched ? res.resolvedPattern : patterns[i];
        dist += dpAlignmentDistance(candPat, pair.base, true);
        if (candPat.length >= pair.len - 1) {
          if (candPat[0] === 'G') hasGStart = true;
          if (candPat[0] === 'L') hasLStart = true;
        }
      }
      // Upajati requires an actual mix of G and L openings among padas
      if (hasGStart && hasLStart && dist < bestUpajatiDist) {
        bestUpajatiDist = dist;
        bestUpajatiPair = pair;
      }
    }

    // Prefer Ardhasamavritta when it clearly wins or beats Samavritta/Upajati
    const minArdhaNeeded = padas.length === 4 ? 3 : 5;
    if (
      bestArdhaSpec &&
      (bestArdhaMatched >= minArdhaNeeded ||
        (bestArdhaExactLen === padas.length && bestArdhaMatched >= 2)) &&
      bestArdhaDist <= bestDist &&
      bestArdhaDist <= bestUpajatiDist
    ) {
      const expectedPatterns = padas.map((_, i) =>
        i % 2 === 0 ? bestArdhaSpec.oddPattern : bestArdhaSpec.evenPattern
      );
      const totalExp = expectedPatterns.reduce((acc, s) => acc + s.length, 0);
      const conf = Math.max(0.5, 1 - bestArdhaDist / Math.max(1, totalExp));
      return {
        meterName: bestArdhaSpec.name,
        meterSanskrit: bestArdhaSpec.sanskrit,
        meterType: 'ardhasamavritta',
        recommendedLayout: padas.length === 4 ? '4-line' : '2-line',
        confidence: Number(conf.toFixed(2)),
        expectedPatterns,
        isUpajati: false,
        upajatiExpectedLen: 0,
      };
    }

    // Check Arsha 11/12 Upajati (strictly in ARSHA domain, strictly every pada passes 11 or 12 gana)
    if (
      domain === 'ARSHA' &&
      padas.every((p) => p.length === 11 || p.length === 12) &&
      padas.some((p) => p.length === 11) &&
      padas.some((p) => p.length === 12)
    ) {
      const arshaMixResults = padas.map((p) =>
        isValidArshaUpajati11Or12Pada(p.map(toShikshaSyllable), domain)
      );
      if (arshaMixResults.every((r) => r.matched)) {
        const expectedPatterns = arshaMixResults.map((res, idx) => {
          const base = padas[idx].length === 12 ? 'GLGGLLGLGLG' : 'GLGGLLGLGG';
          const start = res.resolvedPattern[0] === 'L' ? 'L' : 'G';
          return start + base;
        });
        return {
          meterName: 'Upajati (Arsha 11/12 Variant)',
          meterSanskrit: 'आर्ष-उपजातिः (११/१२ मिश्रिता)',
          meterType: 'vishamavritta',
          recommendedLayout: '4-line',
          confidence: 0.95,
          expectedPatterns,
          isUpajati: true,
          upajatiExpectedLen: 11,
          isArsha11_12: true,
        };
      }
    }

    // Prefer Upajati when it beats (or ties) single Samavritta and padas actually mix G & L starts
    if (
      bestUpajatiPair &&
      bestUpajatiDist <= bestDist &&
      bestUpajatiDist <= bestUpajatiPair.len * padas.length * 0.25
    ) {
      const pairBase = bestUpajatiPair.base;
      const expectedPatterns = patterns.map((p) => {
        const start = p.length > 0 && p[0] === 'L' ? 'L' : 'G';
        return start + pairBase.slice(1);
      });
      const conf = Math.max(0.5, 1 - bestUpajatiDist / (bestUpajatiPair.len * padas.length));
      return {
        meterName: bestUpajatiPair.len === 12 ? 'Upajati (Jagati)' : 'Upajati',
        meterSanskrit: bestUpajatiPair.len === 12 ? 'उपजातिः (जगती)' : 'उपजातिः',
        meterType: 'vishamavritta',
        recommendedLayout: '4-line',
        confidence: Number(conf.toFixed(2)),
        expectedPatterns,
        isUpajati: true,
        upajatiExpectedLen: bestUpajatiPair.len,
      };
    }

    // Check Arya / Giti when 2-line matra matches (and no exact Samavritta match)
    if (padas.length === 4 && bestDist > 0 && nonEmptyLineCount <= 2) {
      const m0 = matraOf(padas[0], false) === 12 || matraOf(padas[0], true) === 12;
      const m1 = matraOf(padas[1], false) === 18 || matraOf(padas[1], true) === 18;
      const m2 = matraOf(padas[2], false) === 12 || matraOf(padas[2], true) === 12;
      const m3Arya = matraOf(padas[3], false) === 15 || matraOf(padas[3], true) === 15;
      const m3Giti = matraOf(padas[3], false) === 18 || matraOf(padas[3], true) === 18;
      if (m0 && m1 && m2 && (m3Arya || m3Giti)) {
        return {
          meterName: m3Arya ? 'Arya' : 'Giti',
          meterSanskrit: m3Arya ? 'आर्या' : 'गीतिः',
          meterType: 'matra',
          recommendedLayout: '2-line',
          confidence: 0.95,
          expectedPatterns: [undefined, undefined, undefined, undefined],
          isUpajati: false,
          upajatiExpectedLen: 0,
        };
      }
    }

    // Check Samavritta match threshold
    if (bestMeter) {
      const avgSyl = totalSyllables / padas.length;
      const maxAllowedDist =
        bestMeter.syllablesPerPada === 8 ? 2 : bestMeter.syllablesPerPada * padas.length * 0.28;
      // For 8-syllable meters, only classify as Pramanika/Vidyunmala if very close (dist <= 2); otherwise Anushtubh!
      if (
        bestDist <= maxAllowedDist &&
        Math.abs(avgSyl - bestMeter.syllablesPerPada) <= 2.5
      ) {
        const conf = Math.max(0.5, 1 - bestDist / (bestMeter.syllablesPerPada * padas.length));
        return {
          meterName: bestMeter.name,
          meterSanskrit: bestMeter.sanskrit,
          meterType: 'samavritta',
          recommendedLayout: bestMeter.syllablesPerPada >= 11 ? '4-line' : '2-line',
          confidence: Number(conf.toFixed(2)),
          expectedPatterns: padas.map(() => bestMeter.pattern),
          isUpajati: false,
          upajatiExpectedLen: 0,
        };
      }
    }

    // Check 4-pada Anushtubh (around 8 syllables per pada, total 26..38, never Vritta >=10 syl/pada)
    if (
      padas.length === 4 &&
      totalSyllables >= 26 &&
      totalSyllables <= 38 &&
      !padas.every((p) => p.length >= 10)
    ) {
      return {
        meterName: 'Anushtubh',
        meterSanskrit: 'अनुष्टुप्',
        meterType: 'anushtubh',
        recommendedLayout: '2-line',
        confidence: 0.92,
        expectedPatterns: padas.map(() => '........'),
        isUpajati: false,
        upajatiExpectedLen: 0,
      };
    }

    // Check Arya / Giti on 4-line input too if matras match (with Padanta option)
    if (padas.length === 4) {
      const m0 = matraOf(padas[0], false) === 12 || matraOf(padas[0], true) === 12;
      const m1 = matraOf(padas[1], false) === 18 || matraOf(padas[1], true) === 18;
      const m2 = matraOf(padas[2], false) === 12 || matraOf(padas[2], true) === 12;
      const m3Arya = matraOf(padas[3], false) === 15 || matraOf(padas[3], true) === 15;
      const m3Giti = matraOf(padas[3], false) === 18 || matraOf(padas[3], true) === 18;
      if (m0 && m1 && m2 && (m3Arya || m3Giti)) {
        return {
          meterName: m3Arya ? 'Arya' : 'Giti',
          meterSanskrit: m3Arya ? 'आर्या' : 'गीतिः',
          meterType: 'matra',
          recommendedLayout: '2-line',
          confidence: 0.92,
          expectedPatterns: [undefined, undefined, undefined, undefined],
          isUpajati: false,
          upajatiExpectedLen: 0,
        };
      }
    }
  }

  // Fallback: Unknown (keep half-shloka 2-pada Anushtubh as 'unknown' unless prose)
  const fallbackLayout: RecommendedLayout =
    lines.length >= 4 ? '4-line' : lines.length === 3 ? '3-line' : '2-line';
  return {
    meterName: 'Unknown',
    meterType: 'unknown',
    recommendedLayout: fallbackLayout,
    confidence: 0,
    expectedPatterns: padas.map(() => undefined),
    isUpajati: false,
    upajatiExpectedLen: 0,
  };
}

// --- Diagnostics Generation ---

function buildPadaErrorScore(
  syls: SyllableSpan[],
  expectedPattern: string,
  meterType: ChandasResult['meterType'],
  padaIndex: number,
  isUpajati: boolean
): number {
  const pat = patternOf(syls);
  if (meterType === 'anushtubh') {
    if (pat.length !== 8) return 10 + Math.abs(pat.length - 8);
    return isValidAnushtubhCadence(pat, padaIndex % 2 === 1) ? 0 : 3;
  }
  return dpAlignmentDistance(pat, expectedPattern, isUpajati);
}

function tryDetectMissingTerminalMakara(
  lines: string[],
  padaIndex: number,
  syls: SyllableSpan[],
  expectedPattern: string,
  meterType: ChandasResult['meterType'],
  isUpajati: boolean
): ShlokaDiagnostic | null {
  const expectedLen = expectedPattern.length;
  if (syls.length !== expectedLen + 1) return null;

  const currentScore = buildPadaErrorScore(syls, expectedPattern, meterType, padaIndex, isUpajati);
  let bestCandidate: { syl: SyllableSpan; postScore: number } | null = null;

  for (let i = 0; i < syls.length; i++) {
    const syl = syls[i];
    if (syl.text !== 'म' || !isWordFinalSyllable(lines, syl)) continue;

    // Never turn a standalone monosyllabic word 'म' at the very start of a token/line into 'म्'
    const line = lines[syl.lineIndex];
    if (syl.charStart === 0 || /\s|[।॥,;:"'()]/.test(line[syl.charStart - 1] ?? '')) continue;

    // Simulate replacing bare 'म' with 'म्' on its line and re-scanning that line segment
    const mutatedLine = line.slice(0, syl.charStart) + 'म्' + line.slice(syl.charEnd);
    const firstOnLine = syls.find((s) => s.lineIndex === syl.lineIndex);
    const lastOnLine = [...syls].reverse().find((s) => s.lineIndex === syl.lineIndex);
    if (!firstOnLine || !lastOnLine) continue;

    const delta = 1; // 'म्' is 2 UTF-16 chars vs 'म' 1 char
    const segStart = firstOnLine.charStart;
    const segEnd = lastOnLine.charEnd + delta;
    const rescanned = scanSyllableSpans(mutatedLine.slice(segStart, segEnd));

    // Reconstruct full pada syllables after mutation in original line order
    const combinedSyls: SyllableSpan[] = [];
    if (syls.every((s) => s.lineIndex === syl.lineIndex)) {
      combinedSyls.push(...rescanned);
    } else {
      let inserted = false;
      for (const s of syls) {
        if (s.lineIndex === syl.lineIndex) {
          if (!inserted) {
            combinedSyls.push(...rescanned);
            inserted = true;
          }
        } else {
          combinedSyls.push(s);
        }
      }
    }

    if (combinedSyls.length !== expectedLen) continue;

    const postScore = buildPadaErrorScore(
      combinedSyls,
      expectedPattern,
      meterType,
      padaIndex,
      isUpajati
    );

    if (postScore < currentScore) {
      if (!bestCandidate || postScore < bestCandidate.postScore) {
        bestCandidate = { syl, postScore };
      }
    }
  }

  if (!bestCandidate) return null;
  const target = bestCandidate.syl;
  return {
    code: 'MISSING_TERMINAL_MAKARA_HALANT',
    severity: 'error',
    lineIndex: target.lineIndex,
    charStart: target.charStart,
    charEnd: target.charEnd,
    snippet: target.text,
    message: `पाद ${padaIndex + 1} में पदान्त 'म' पर हलन्त (्) छूटने से एक अतिरिक्त अक्षर (${syls.length}/${expectedLen}) हो गया है।`,
    suggestion: `शब्द के अन्त में 'म' के स्थान पर 'म्' का प्रयोग करें।`,
    autoFix: {
      lineIndex: target.lineIndex,
      charStart: target.charStart,
      charEnd: target.charEnd,
      replacement: 'म्',
      label: `'म' को 'म्' करें`,
    },
  };
}

function collectSandhiDiagnostics(
  lines: string[],
  allSpans: SyllableSpan[]
): ShlokaDiagnostic[] {
  const diags: ShlokaDiagnostic[] = [];

  for (const syl of allSpans) {
    const line = lines[syl.lineIndex];
    if (!line) continue;

    // Inspect character immediately after syl.charEnd
    if (syl.charEnd >= line.length) continue;
    const afterChar = line[syl.charEnd];
    if (afterChar !== ' ' && afterChar !== '\t') continue;

    let nextIdx = syl.charEnd;
    while (nextIdx < line.length && (line[nextIdx] === ' ' || line[nextIdx] === '\t')) {
      nextIdx++;
    }
    if (nextIdx >= line.length) continue;
    const nextChar = line[nextIdx];

    // Strip trailing ZW to inspect phonological ending of syllable
    const trimmedSylText = syl.text.replace(/[\u200C\u200D]+$/g, '');

    // 6. PADANTA_ANUSVARA_BEFORE_VOWEL: word ends in ं + space + independent vowel
    if (trimmedSylText.endsWith(ANUSVARA) && isIndependentVowel(nextChar)) {
      const anusvaraPos = trimmedSylText.length - 1;
      const fixedText =
        trimmedSylText.slice(0, anusvaraPos) + '\u092E\u094D' + syl.text.slice(trimmedSylText.length);
      diags.push({
        code: 'PADANTA_ANUSVARA_BEFORE_VOWEL',
        severity: 'warning',
        lineIndex: syl.lineIndex,
        charStart: syl.charStart,
        charEnd: syl.charEnd,
        snippet: syl.text,
        message: `सन्धि-नियम (मोऽनुस्वारः): स्वर '${nextChar}' से पूर्व पदान्त अनुस्वार (ं) के स्थान पर 'म्' होना चाहिए।`,
        suggestion: `'${syl.text}' को '${fixedText}' करें।`,
        autoFix: {
          lineIndex: syl.lineIndex,
          charStart: syl.charStart,
          charEnd: syl.charEnd,
          replacement: fixedText,
          label: `${syl.text} → ${fixedText}`,
        },
      });
      continue;
    }

    // 7. PADANTA_MAKARA_BEFORE_CONSONANT: word ends in म् + space + consonant
    if (trimmedSylText.endsWith('\u092E\u094D') && isConsonant(nextChar)) {
      const makaraStart = trimmedSylText.length - 2;
      const fixedText =
        trimmedSylText.slice(0, makaraStart) + ANUSVARA + syl.text.slice(trimmedSylText.length);
      diags.push({
        code: 'PADANTA_MAKARA_BEFORE_CONSONANT',
        severity: 'warning',
        lineIndex: syl.lineIndex,
        charStart: syl.charStart,
        charEnd: syl.charEnd,
        snippet: syl.text,
        message: `सन्धि-नियम (मोऽनुस्वारः): व्यञ्जन '${nextChar}' से पूर्व पदान्त 'म्' का अनुस्वार (ं) होना चाहिए।`,
        suggestion: `'${syl.text}' को '${fixedText}' करें।`,
        autoFix: {
          lineIndex: syl.lineIndex,
          charStart: syl.charStart,
          charEnd: syl.charEnd,
          replacement: fixedText,
          label: `${syl.text} → ${fixedText}`,
        },
      });
    }
  }

  return diags;
}

function collectPunctuationDiagnostics(lines: string[]): ShlokaDiagnostic[] {
  const diags: ShlokaDiagnostic[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (!line) continue;

    // 1. Multiple consecutive spaces
    const doubleSpaceRe = / {2,}/g;
    let m: RegExpExecArray | null;
    while ((m = doubleSpaceRe.exec(line)) !== null) {
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: m.index,
        charEnd: m.index + m[0].length,
        snippet: m[0],
        message: `अनावश्यक अतिरिक्त रिक्त स्थान (multiple spaces) पाया गया।`,
        suggestion: `एकल रिक्त स्थान (' ') का प्रयोग करें।`,
        autoFix: {
          lineIndex,
          charStart: m.index,
          charEnd: m.index + m[0].length,
          replacement: ' ',
          label: 'रिक्त स्थान सुधारें',
        },
      });
    }

    // 2. Stray ZWJ/ZWNJ, ASCII pipe, comma, colon
    const badCharRe = /[\u200C\u200D|,:]/g;
    while ((m = badCharRe.exec(line)) !== null) {
      const ch = m[0];
      const isPipe = ch === '|';
      const needsSpaceBeforePipe = isPipe && m.index > 0 && !/\s/.test(line[m.index - 1]);
      const replacement = isPipe ? (needsSpaceBeforePipe ? ' ।' : '।') : '';
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: m.index,
        charEnd: m.index + 1,
        snippet: ch,
        message: isPipe
          ? `देवनागरी दण्ड '।' के स्थान पर ASCII '|' का प्रयोग हुआ है।`
          : `अनावश्यक वर्ण/विरामचिह्न '${ch}' पाया गया।`,
        suggestion: isPipe ? `ASCII '|' को देवनागरी '।' में बदलें।` : `इस अनावश्यक चिह्न को हटाएँ।`,
        autoFix: {
          lineIndex,
          charStart: m.index,
          charEnd: m.index + 1,
          replacement,
          label: isPipe ? "'|' को '।' करें" : 'चिह्न हटाएँ',
        },
      });
    }

    // 3. Missing space before single danda (anchor on '।' so combining marks are never split)
    const missingSpaceSingleDandaRe = /([^\s।॥])।/g;
    while ((m = missingSpaceSingleDandaRe.exec(line)) !== null) {
      const dandaIdx = m.index + m[1].length;
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: dandaIdx,
        charEnd: dandaIdx + 1,
        snippet: '।',
        message: `एकल दण्ड '।' से पहले रिक्त स्थान (space) होना चाहिए।`,
        suggestion: `'।' से पहले एक रिक्त स्थान जोड़ें।`,
        autoFix: {
          lineIndex,
          charStart: dandaIdx,
          charEnd: dandaIdx + 1,
          replacement: ' ।',
          label: "'।' से पहले स्पेस जोड़ें",
        },
      });
    }

    // 4. Missing space before opening double danda after Devanagari/text
    const missingSpaceDoubleDandaRe = /([^\s।॥0-9०-९.\-])॥/g;
    while ((m = missingSpaceDoubleDandaRe.exec(line)) !== null) {
      const dandaIdx = m.index + m[1].length;
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: dandaIdx,
        charEnd: dandaIdx + 1,
        snippet: '॥',
        message: `द्विदण्ड '॥' से पहले रिक्त स्थान (space) होना चाहिए।`,
        suggestion: `'॥' से पहले एक रिक्त स्थान जोड़ें।`,
        autoFix: {
          lineIndex,
          charStart: dandaIdx,
          charEnd: dandaIdx + 1,
          replacement: ' ॥',
          label: "'॥' से पहले स्पेस जोड़ें",
        },
      });
    }

    // 5. Missing space before closing ॥ after verse number
    const missingSpaceAfterNumRe = /([0-9०-९])॥/g;
    while ((m = missingSpaceAfterNumRe.exec(line)) !== null) {
      const dandaIdx = m.index + m[1].length;
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: dandaIdx,
        charEnd: dandaIdx + 1,
        snippet: '॥',
        message: `श्लोक-संख्या के बाद समापन '॥' से पहले रिक्त स्थान होना चाहिए।`,
        suggestion: `'॥' से पहले एक रिक्त स्थान जोड़ें।`,
        autoFix: {
          lineIndex,
          charStart: dandaIdx,
          charEnd: dandaIdx + 1,
          replacement: ' ॥',
          label: "समापन '॥' से पहले स्पेस जोड़ें",
        },
      });
    }

    // 6. Missing space after opening ॥ before verse number
    const missingSpaceBeforeNumRe = /॥([0-9०-९])/g;
    while ((m = missingSpaceBeforeNumRe.exec(line)) !== null) {
      const dandaIdx = m.index;
      diags.push({
        code: 'PUNCTUATION_OR_SPACING_ERROR',
        severity: 'warning',
        lineIndex,
        charStart: dandaIdx,
        charEnd: dandaIdx + 1,
        snippet: '॥',
        message: `प्रारम्भिक '॥' और श्लोक-संख्या के बीच रिक्त स्थान होना चाहिए।`,
        suggestion: `'॥' के बाद एक रिक्त स्थान जोड़ें।`,
        autoFix: {
          lineIndex,
          charStart: dandaIdx,
          charEnd: dandaIdx + 1,
          replacement: '॥ ',
          label: "प्रारम्भिक '॥' के बाद स्पेस जोड़ें",
        },
      });
    }
  }

  return diags;
}

const ARSHA_UPAJATI_NOTE =
  'शुद्धः आर्ष-प्रयोगः: तृतीयाक्षरे/पञ्चमाक्षरे गुरुत्व-विकल्पः आर्ष-काव्येषु छन्दःशास्त्रसम्मतम् अस्ति।';

function isPadaPatternCompatible(
  actual: string,
  expected: string,
  allowPos0Free: boolean
): boolean {
  if (actual.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (allowPos0Free && i === 0) continue;
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

function isArshaUpajatiResolvedPattern(pattern: string): boolean {
  return (
    pattern.length === 11 &&
    pattern[1] === 'G' &&
    pattern[3] === 'G' &&
    pattern.slice(5, 10) === 'LLGLG' &&
    pattern[10] === 'G'
  );
}

function pushUniqueRule(
  traces: ShastraRuleTrace[],
  seen: Set<string>,
  ruleId: ShastraRuleId,
  outcome: RuleOutcome,
  detail: string,
  padaIndex?: number,
  syllableIndex?: number
): void {
  const key = `${ruleId}:${outcome}:${padaIndex ?? -1}:${syllableIndex ?? -1}`;
  if (seen.has(key)) return;
  seen.add(key);
  const reg = SHASTRA_RULE_REGISTRY[ruleId];
  traces.push({
    ruleId: reg.id,
    title: reg.title,
    sanskritSutra: reg.sanskritSutra,
    source: reg.source,
    category: reg.category,
    outcome,
    detail,
    ...(padaIndex !== undefined ? { padaIndex } : {}),
    ...(syllableIndex !== undefined ? { syllableIndex } : {}),
  });
}

/**
 * उपजाति-छन्दसः पाद-परीक्षणम् (Upajati Pada Validator)
 * समय-जटिलता (Time Complexity): O(1) — नियत ११ अक्षराणां परीक्षणम्
 * स्थान-जटिलता (Space Complexity): O(1)
 */
export function validateUpajatiPada(
  syllables: readonly SyllableWeight[],
  genre: CorpusGenre = 'ARSHA'
): MeterValidationResult {
  return validateUpajatiPadaShastra(syllables, genre);
}

/**
 * Analyzes Sanskrit shloka text for Chandas meter, Laghu/Guru Prastara, Sandhi, Yati, and Shastra rules.
 */
export function detectChandas(
  text: string,
  options?: { genre?: CorpusGenre; domain?: ProsodyDomain }
): ChandasResult {
  const genre: CorpusGenre = options?.genre ?? 'ARSHA';
  if (!text || !text.trim()) {
    return {
      meterName: 'Unknown',
      meterType: 'unknown',
      confidence: 0,
      isValid: false,
      shastraDomain: options?.domain ?? genre,
      firedShastraRules: [],
      padas: [],
      syllablesPerPada: [],
      recommendedLayout: '2-line',
      diagnostics: [],
    };
  }

  const lines = text.split('\n');
  const scan = scanShikshaSyllables(text);
  const allSpans: SyllableSpan[] = scan.syllables.map(fromShikshaSyllable);
  const dandaCount = (text.match(/[।॥]/g) || []).length;
  const nonEmptyLineCount = lines.filter((l) => l.trim().length > 0).length;

  const domain: ProsodyDomain =
    options?.domain ??
    (options?.genre === 'CLASSICAL'
      ? 'CLASSICAL'
      : scan.hasVedicAccents ||
        scan.plutaCount > 0 ||
        (nonEmptyLineCount === 3 && allSpans.length >= 21 && allSpans.length <= 29)
      ? 'VEDIC'
      : 'ARSHA');

  const firedShastraRules: ShastraRuleTrace[] = [];
  const seenRules = new Set<string>();

  if (scan.syllables.length > 0) {
    pushUniqueRule(
      firedShastraRules,
      seenRules,
      'SHIKSHA_MATRA_KALA',
      'APPLIED',
      `${scan.syllables.length} अक्षराणि (${scan.halantaMergedCount} हलन्त-संयोग सहित)।`
    );
  }
  if (scan.kramaDvitvaCount > 0) {
    pushUniqueRule(
      firedShastraRules,
      seenRules,
      'SHIKSHA_REPHA_KRAMA_DVITVA',
      'APPLIED',
      `${scan.kramaDvitvaCount} रेफ-द्वित्व मानकीकरण।`
    );
  }
  if (scan.avagrahaCount > 0) {
    pushUniqueRule(
      firedShastraRules,
      seenRules,
      'SHIKSHA_AVAGRAHA_ZERO',
      'APPLIED',
      `${scan.avagrahaCount} अवग्रह 'ऽ' (0 मात्रा / 0 अक्षर)।`
    );
  }
  if (scan.plutaCount > 0) {
    pushUniqueRule(
      firedShastraRules,
      seenRules,
      'SHIKSHA_PLUTA_NARADIYA',
      'APPLIED',
      `${scan.plutaCount} प्लुत '३' स्वर (3 मात्रा Guru)।`
    );
  }

  // Prose guard (e.g. Mangala #17 preface; never misclassify 1-line Sragdhara <= 84 syl)
  if (allSpans.length > 100 || (text.length > 400 && dandaCount < 6)) {
    return {
      meterName: 'Prose',
      meterSanskrit: 'गद्यम्',
      meterType: 'prose',
      confidence: 0.9,
      isValid: true,
      shastraDomain: domain,
      firedShastraRules,
      padas: [],
      syllablesPerPada: [],
      recommendedLayout: 'prose',
      diagnostics: [],
    };
  }

  if (allSpans.length === 0) {
    return {
      meterName: 'Unknown',
      meterType: 'unknown',
      confidence: 0,
      isValid: false,
      shastraDomain: domain,
      firedShastraRules,
      padas: [],
      syllablesPerPada: [],
      recommendedLayout: '2-line',
      diagnostics: collectPunctuationDiagnostics(lines),
    };
  }

  // Vedic Mantra Handling (Gayatri 24..Jagati 48 with Nicrit/Bhurik/Virat/Svarat + Yan-Vyuha)
  if (domain === 'VEDIC') {
    const vedicRawPadas = splitIntoShastraPadas(lines, scan.syllables, 'VEDIC');
    const vedic = analyzeVedicMeter(vedicRawPadas);
    if (vedic) {
      pushUniqueRule(
        firedShastraRules,
        seenRules,
        'VEDIC_CHANDAS_TOLERANCE',
        vedic.delta === 0 ? 'APPLIED' : 'SHASTRA_LICENSE_APPLIED',
        vedic.delta === 0
          ? `शुद्ध ${vedic.meterSanskrit}: ${vedic.actualSyllables} अक्षराणि।`
          : `${vedic.vikritiSanskrit} (${vedic.delta > 0 ? '+' : ''}${vedic.delta}): ${vedic.actualSyllables}/${vedic.baseSyllables} अक्षराणि।`
      );
      if (vedic.vyuhaCandidates.length > 0) {
        pushUniqueRule(
          firedShastraRules,
          seenRules,
          'VEDIC_YAN_VYUHA',
          vedic.resolvedByVyuha ? 'SHASTRA_LICENSE_APPLIED' : 'INFO',
          `यण्-व्यूह सम्भावना: ${vedic.vyuhaCandidates.map((v) => v.text).join(', ')}।`
        );
      }
      const vedicPadas: PadaAnalysis[] = vedicRawPadas.map((syls, idx) => {
        const mapped = syls.map(fromShikshaSyllable);
        return {
          padaIndex: idx,
          syllables: mapped,
          pattern: patternOf(mapped),
          syllableCount: mapped.length,
          isValid: true,
        };
      });
      const punctDiags = collectPunctuationDiagnostics(lines);
      const uniformLen =
        vedicPadas.length > 0 &&
        vedicPadas.every((p) => p.syllableCount === vedicPadas[0].syllableCount);
      return {
        meterName: vedic.meterName,
        meterSanskrit: vedic.meterSanskrit,
        meterType: uniformLen ? 'samavritta' : 'vishamavritta',
        confidence: 0.94,
        isValid: !punctDiags.some((d) => d.severity === 'error'),
        shastraDomain: 'VEDIC',
        firedShastraRules,
        vedicAnalysis: vedic,
        padas: vedicPadas,
        syllablesPerPada: vedicPadas.map((p) => p.syllableCount),
        recommendedLayout: vedicPadas.length === 3 ? '3-line' : '4-line',
        diagnostics: punctDiags,
      };
    }
  }

  const rawPadas = splitIntoPadas(lines, allSpans, domain);
  const match = classifyMeter(lines, rawPadas, nonEmptyLineCount, domain);

  const diagnostics: ShlokaDiagnostic[] = [];
  const padas: PadaAnalysis[] = [];
  const isTrishtupUpajatiFamily =
    match.meterName === 'Indravajra' ||
    match.meterName === 'Upendravajra' ||
    (match.meterName === 'Upajati' && match.upajatiExpectedLen === 11);
  let hasArshaUpajatiVariant = Boolean(match.isArsha11_12);
  let hasArshaAnushtubhHypermetric = false;
  const anushtubhEvenPadasValid =
    match.meterType === 'anushtubh' &&
    rawPadas.length === 4 &&
    [1, 3].every((evenIdx) => {
      const evenSyls = rawPadas[evenIdx];
      if (!evenSyls || evenSyls.length !== 8) return false;
      return resolvePadaWithBacktracking(
        evenSyls.map(toShikshaSyllable),
        (candPat) => evaluateAnushtubhCadence(candPat, true, domain).valid,
        false
      ).matched;
    });

  for (let pIdx = 0; pIdx < rawPadas.length; pIdx++) {
    const syls = rawPadas[pIdx];
    const shikshaSyls = syls.map(toShikshaSyllable);
    let pat = patternOf(syls);
    const expected = match.expectedPatterns[pIdx];
    let padaValid = true;
    let usedPadantaGuru = false;
    let flippedGOptLIndices: number[] = [];

    if (match.meterType === 'anushtubh') {
      const isEven = pIdx % 2 === 1;
      if (syls.length === 8) {
        const res = resolvePadaWithBacktracking(
          shikshaSyls,
          (candPat) => evaluateAnushtubhCadence(candPat, isEven, domain).valid,
          false
        );
        if (res.matched) {
          pat = res.resolvedPattern;
          flippedGOptLIndices = res.flippedGOptLIndices;
          if (flippedGOptLIndices.length > 0) {
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'PINGALA_SAMYOGA_APAVADA',
              'APPLIED',
              `परेण लघौ वा: ${flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
              pIdx,
              flippedGOptLIndices[0]
            );
          }
          const cadCheck = evaluateAnushtubhCadence(pat, isEven, domain);
          if (cadCheck.ruleId) {
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              cadCheck.ruleId,
              cadCheck.outcome,
              `पाद ${pIdx + 1}: ${cadCheck.cadenceKind}`,
              pIdx
            );
          }
        } else {
          padaValid = false;
          const anchorStart = syls[4];
          const anchorEnd =
            syls[6].lineIndex === anchorStart.lineIndex ? syls[6] : syls[4];
          const anchorLine = lines[anchorStart.lineIndex] || '';
          const cad = pat.slice(4, 7);
          diagnostics.push({
            code: 'ANUSHTUBH_CADENCE_ERROR',
            severity: 'error',
            lineIndex: anchorStart.lineIndex,
            charStart: anchorStart.charStart,
            charEnd: anchorEnd.charEnd,
            snippet: anchorLine.slice(anchorStart.charStart, anchorEnd.charEnd),
            message: isEven
              ? `अनुष्टुप् के सम पाद ${pIdx + 1} में 5–7 अक्षरों का क्रम '${cad}' अशुद्ध है (अपेक्षित: L-G-L)।`
              : `अनुष्टुप् के विषम पाद ${pIdx + 1} में 5–7 अक्षरों का क्रम '${cad}' वर्जित है (पथ्या L-G-G वा विपुला अपेक्षित)।`,
            suggestion: isEven
              ? `5वाँ लघु, 6वाँ गुरु और 7वाँ लघु (L-G-L) होना चाहिए।`
              : `विषम पाद में 5–7 अक्षर L-G-G (पथ्या) अथवा मान्य विपुला रूप में होने चाहिए।`,
          });
        }
      } else if (
        domain === 'ARSHA' &&
        anushtubhEvenPadasValid &&
        !isEven &&
        syls.length === 9
      ) {
        const hyper = evaluateHypermetricArshaOddPada(shikshaSyls, lines);
        if (hyper.valid) {
          pat = hyper.resolved.resolvedPattern;
          flippedGOptLIndices = hyper.resolved.flippedGOptLIndices;
          hasArshaAnushtubhHypermetric = true;
          if (flippedGOptLIndices.length > 0) {
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'PINGALA_SAMYOGA_APAVADA',
              'APPLIED',
              `परेण लघौ वा: ${flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
              pIdx,
              flippedGOptLIndices[0]
            );
          }
          pushUniqueRule(
            firedShastraRules,
            seenRules,
            'ARSHA_HYPERMETRIC_ODD_PADA',
            'SHASTRA_LICENSE_APPLIED',
            `पाद ${pIdx + 1}: आर्ष-अतिपादः (नवाक्षर विषमपाद, आदि-द्विलघु '${hyper.initialPairText ?? ''}' [L-L], ${hyper.cadenceName ?? ''})।`,
            pIdx
          );
        } else {
          padaValid = false;
          const target = syls[syls.length - 1];
          diagnostics.push({
            code: 'EXTRA_SYLLABLE',
            severity: 'error',
            lineIndex: target.lineIndex,
            charStart: target.charStart,
            charEnd: target.charEnd,
            snippet: target.text,
            message: `पाद ${pIdx + 1} में ${syls.length - 8} अतिरिक्त अक्षर हैं (${syls.length}/8 अक्षर)।`,
            suggestion: `अनुष्टुप् के विषम पाद में 9 अक्षर केवल आर्ष आदि-द्विलघु (L-L) और 6–8 शुद्ध क्रम होने पर मान्य हैं।`,
          });
        }
      } else {
        padaValid = false;
        const expectedAnu = '........';
        const makaraDiag = tryDetectMissingTerminalMakara(
          lines,
          pIdx,
          syls,
          expectedAnu,
          'anushtubh',
          false
        );
        if (makaraDiag) {
          diagnostics.push(makaraDiag);
        } else if (syls.length < 8) {
          const target = syls[Math.max(0, Math.min(syls.length - 1, 4))];
          diagnostics.push({
            code: 'DROPPED_SYLLABLE',
            severity: 'error',
            lineIndex: target.lineIndex,
            charStart: target.charStart,
            charEnd: target.charEnd,
            snippet: target.text,
            message: `पाद ${pIdx + 1} में ${8 - syls.length} अक्षर कम हैं (${syls.length}/8 अक्षर)।`,
            suggestion: `अनुष्टुप् के प्रत्येक पाद में 8 अक्षर होने चाहिए; लुप्त अक्षर की जाँच करें।`,
          });
        } else {
          const target = syls[syls.length - 1];
          diagnostics.push({
            code: 'EXTRA_SYLLABLE',
            severity: 'error',
            lineIndex: target.lineIndex,
            charStart: target.charStart,
            charEnd: target.charEnd,
            snippet: target.text,
            message: `पाद ${pIdx + 1} में ${syls.length - 8} अतिरिक्त अक्षर हैं (${syls.length}/8 अक्षर)।`,
            suggestion: `अनुष्टुप् के प्रत्येक पाद में 8 अक्षर होने चाहिए; अतिरिक्त अक्षर वा हलन्त की जाँच करें।`,
          });
        }
      }
    } else if (
      (match.meterType === 'samavritta' ||
        match.meterType === 'vishamavritta' ||
        match.meterType === 'ardhasamavritta') &&
      expected
    ) {
      const expLen = expected.length;
      if (syls.length === expLen) {
        const res = resolvePadaWithBacktracking(
          shikshaSyls,
          (candPat) => {
            if (match.isArsha11_12) {
              return candPat.length === 11
                ? isArshaUpajatiCadence(candPat)
                : isJagatiUpajatiPada(candPat);
            }
            if (isPadaPatternCompatible(candPat, expected, match.isUpajati)) {
              return true;
            }
            if (
              domain === 'ARSHA' &&
              isTrishtupUpajatiFamily &&
              isArshaUpajatiResolvedPattern(candPat)
            ) {
              return true;
            }
            return false;
          },
          true
        );

        if (res.matched) {
          pat = res.resolvedPattern;
          usedPadantaGuru = res.usedPadantaGuru;
          flippedGOptLIndices = res.flippedGOptLIndices;
          if (match.isArsha11_12 && domain === 'ARSHA') {
            hasArshaUpajatiVariant = true;
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'ARSHA_UPAJATI_LICENSE',
              'SHASTRA_LICENSE_APPLIED',
              `पाद ${pIdx + 1}: आर्ष-उपजातिः (${syls.length} अक्षर-मिश्रित गणक्रमः स्वीकृतः)।`,
              pIdx
            );
          }
          if (usedPadantaGuru) {
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'PINGALA_PADANTA_GURU',
              'APPLIED',
              `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः (${syls[syls.length - 1]?.text ?? ''})।`,
              pIdx
            );
          }
          if (flippedGOptLIndices.length > 0) {
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'PINGALA_SAMYOGA_APAVADA',
              'APPLIED',
              `परेण लघौ वा: ${flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
              pIdx,
              flippedGOptLIndices[0]
            );
          }
          if (
            domain === 'ARSHA' &&
            isTrishtupUpajatiFamily &&
            !isPadaPatternCompatible(pat, expected, true) &&
            isArshaUpajatiResolvedPattern(pat)
          ) {
            hasArshaUpajatiVariant = true;
            pushUniqueRule(
              firedShastraRules,
              seenRules,
              'ARSHA_UPAJATI_LICENSE',
              'SHASTRA_LICENSE_APPLIED',
              `पाद ${pIdx + 1}: तृतीयाक्षरे/पञ्चमाक्षरे आर्ष-गुरुत्वम् स्वीकृतम्।`,
              pIdx
            );
          }
        } else {
          const isArshaPos3Variant =
            domain === 'ARSHA' &&
            isTrishtupUpajatiFamily &&
            pat[2] === 'G' &&
            isArshaUpajatiResolvedPattern(pat);
          if (isArshaPos3Variant) {
            hasArshaUpajatiVariant = true;
          }

          for (let pos = 0; pos < expLen; pos++) {
            if (match.isUpajati && pos === 0) continue;
            if (isArshaPos3Variant && pos === 2) continue;
            if (pos === expLen - 1 && expected[pos] === 'G') continue; // पादान्ते गुरुर्वा

            const expW = expected[pos];
            const actW = pat[pos];
            if (expW === 'G' && actW === 'L') {
              padaValid = false;
              const syl = syls[pos];
              const cleanText = syl.text.replace(/[\u200C\u200D]+$/g, '');
              const fixedText = cleanText + ANUSVARA;
              diagnostics.push({
                code: 'MISSING_ANUSVARA_OR_VISARGA',
                severity: 'error',
                lineIndex: syl.lineIndex,
                charStart: syl.charStart,
                charEnd: syl.charEnd,
                snippet: syl.text,
                message: `पाद ${pIdx + 1}, अक्षर ${pos + 1} ('${syl.text}') पर गुरु (G) अपेक्षित है, पर लघु (L) मिला (संभवतः अनुस्वार 'ं' या विसर्ग 'ः' छूटा है)।`,
                suggestion: `यहाँ गुरु (G) मात्रा अपेक्षित है; अनुस्वार (ं), विसर्ग (ः) या दीर्घ मात्रा की जाँच करें।`,
                autoFix: {
                  lineIndex: syl.lineIndex,
                  charStart: syl.charStart,
                  charEnd: syl.charEnd,
                  replacement: fixedText,
                  label: `अनुस्वार जोड़ें (${syl.text} → ${fixedText})`,
                },
              });
            } else if (expW === 'L' && actW === 'G') {
              padaValid = false;
              const syl = syls[pos];
              diagnostics.push({
                code: 'UNEXPECTED_GURU_WEIGHT',
                severity: 'error',
                lineIndex: syl.lineIndex,
                charStart: syl.charStart,
                charEnd: syl.charEnd,
                snippet: syl.text,
                message: `पाद ${pIdx + 1}, अक्षर ${pos + 1} ('${syl.text}') पर लघु (L) अपेक्षित है, पर गुरु (G) मिला।`,
                suggestion: `यहाँ लघु (L) मात्रा अपेक्षित है; अनावश्यक दीर्घ मात्रा, अनुस्वार, विसर्ग या संयुक्ताक्षर की जाँच करें।`,
              });
            }
          }
        }
      } else {
        padaValid = false;
        const makaraDiag = tryDetectMissingTerminalMakara(
          lines,
          pIdx,
          syls,
          expected,
          match.meterType,
          match.isUpajati
        );
        if (makaraDiag) {
          diagnostics.push(makaraDiag);
        } else {
          const gaps = traceAlignmentGaps(pat, expected, match.isUpajati);
          if (syls.length < expLen) {
            const gapIdx =
              gaps.droppedAfterActualIndices.length > 0 ? gaps.droppedAfterActualIndices[0] : 0;
            const anchorIdx = Math.min(Math.max(0, gapIdx), Math.max(0, syls.length - 1));
            const target = syls[anchorIdx];
            if (target) {
              diagnostics.push({
                code: 'DROPPED_SYLLABLE',
                severity: 'error',
                lineIndex: target.lineIndex,
                charStart: target.charStart,
                charEnd: target.charEnd,
                snippet: target.text,
                message: `पाद ${pIdx + 1} में ${expLen - syls.length} अक्षर कम हैं (${syls.length}/${expLen} अक्षर)।`,
                suggestion: `${match.meterSanskrit ?? match.meterName} छन्द में प्रति पाद ${expLen} अक्षर होते हैं; '${target.text}' के समीप लुप्त अक्षर की जाँच करें।`,
              });
            }
          } else {
            const extraIdx =
              gaps.extraIndices.length > 0 ? gaps.extraIndices[0] : syls.length - 1;
            const target = syls[Math.min(extraIdx, syls.length - 1)];
            diagnostics.push({
              code: 'EXTRA_SYLLABLE',
              severity: 'error',
              lineIndex: target.lineIndex,
              charStart: target.charStart,
              charEnd: target.charEnd,
              snippet: target.text,
              message: `पाद ${pIdx + 1} में ${syls.length - expLen} अतिरिक्त अक्षर हैं (${syls.length}/${expLen} अक्षर)।`,
              suggestion: `${match.meterSanskrit ?? match.meterName} छन्द में प्रति पाद ${expLen} अक्षर होते हैं; '${target.text}' के समीप अतिरिक्त अक्षर की जाँच करें।`,
            });
          }
        }
      }
    } else if (match.meterType === 'matra') {
      const mDirect = matraOf(syls, false);
      const mPad = matraOf(syls, true);
      const targetM = pIdx === 0 || pIdx === 2 ? 12 : pIdx === 1 ? 18 : match.meterName === 'Arya' ? 15 : 18;
      if (mDirect === targetM) {
        padaValid = true;
      } else if (mPad === targetM) {
        padaValid = true;
        usedPadantaGuru = true;
        pushUniqueRule(
          firedShastraRules,
          seenRules,
          'PINGALA_PADANTA_GURU',
          'APPLIED',
          `मात्रिक पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`,
          pIdx
        );
      } else {
        padaValid = false;
      }
      pushUniqueRule(
        firedShastraRules,
        seenRules,
        'PINGALA_MATRA_ARYA_GITI',
        'APPLIED',
        `${match.meterSanskrit ?? match.meterName} (${targetM} मात्रा)`
      );
    } else if (match.meterType === 'unknown') {
      padaValid = false;
    }

    padas.push({
      padaIndex: pIdx,
      syllables: syls,
      pattern: pat,
      expectedPattern: expected,
      syllableCount: syls.length,
      isValid: padaValid,
      ...(usedPadantaGuru ? { usedPadantaGuru: true } : {}),
      ...(flippedGOptLIndices.length > 0 ? { flippedGOptLIndices } : {}),
    });
  }

  // Paninian Sandhi/Samasa Yati Analysis (advisory yatiWarnings; preserves ALL_DIAGNOSTIC_CODES)
  const yati = analyzeYatiBoundaries(
    lines,
    rawPadas.map((p) => p.map(toShikshaSyllable)),
    match.meterName
  );
  if (yati.evaluations.length > 0) {
    pushUniqueRule(
      firedShastraRules,
      seenRules,
      'PANINI_YATI_SANDHI_SAMASA',
      yati.warnings.length > 0 ? 'WARNING' : 'APPLIED',
      yati.warnings.length > 0
        ? `${yati.warnings.length} यति-सूचना (YATI_WARNING) प्राप्त।`
        : `यति-परीक्षणम् शुद्धम् (${yati.evaluations.map((e) => e.boundaryKind).join(', ')})।`
    );
  }

  // Append Sandhi & Punctuation warnings
  diagnostics.push(...collectSandhiDiagnostics(lines, allSpans));
  diagnostics.push(...collectPunctuationDiagnostics(lines));

  const hasErrorDiag = diagnostics.some((d) => d.severity === 'error');
  const isValid =
    match.meterType !== 'unknown' &&
    padas.length > 0 &&
    padas.every((p) => p.isValid) &&
    !hasErrorDiag;

  let meterName = match.meterName;
  let meterSanskrit = match.meterSanskrit;
  if (hasArshaUpajatiVariant) {
    if (match.meterName === 'Upajati') {
      meterName = 'Upajati (Arsha Variant)';
      meterSanskrit = 'आर्ष-उपजातिः';
    } else if (match.meterName === 'Indravajra') {
      meterName = 'Indravajra (Arsha Variant)';
      meterSanskrit = 'आर्ष-इन्द्रवज्रा';
    } else if (match.meterName === 'Upendravajra') {
      meterName = 'Upendravajra (Arsha Variant)';
      meterSanskrit = 'आर्ष-उपेन्द्रवज्रा';
    }
  }

  const isArshaVariant = hasArshaUpajatiVariant || hasArshaAnushtubhHypermetric;
  const arshaNote = hasArshaUpajatiVariant
    ? ARSHA_UPAJATI_NOTE
    : hasArshaAnushtubhHypermetric
      ? 'आर्ष-अतिपादः (नवाक्षर विषमपाद, आदि-द्विलघु-संकोचः)'
      : undefined;

  // Short single-line prose guard (no double danda: either all fragments < 6 syllables, or a single <= 8-syllable unmatched clause)
  if (
    match.meterType === 'unknown' &&
    !text.includes('॥') &&
    lines.length <= 1 &&
    padas.length > 0 &&
    (padas.every((p) => p.syllableCount < 6) || (padas.length === 1 && padas[0]!.syllableCount <= 8))
  ) {
    return {
      meterName: 'Prose',
      meterSanskrit: 'गद्यम्',
      meterType: 'prose',
      confidence: 0.85,
      isValid: true,
      shastraDomain: domain,
      firedShastraRules,
      padas: [],
      syllablesPerPada: [],
      recommendedLayout: 'prose',
      diagnostics: [],
    };
  }

  return {
    meterName,
    meterSanskrit,
    meterType: match.meterType,
    confidence: match.confidence,
    isValid,
    ...(isArshaVariant && arshaNote ? { isArshaVariant: true, arshaNote } : {}),
    shastraDomain: domain,
    firedShastraRules,
    ...(yati.warnings.length > 0 ? { yatiWarnings: yati.warnings } : {}),
    padas,
    syllablesPerPada: padas.map((p) => p.syllableCount),
    recommendedLayout: match.recommendedLayout,
    diagnostics,
  };
}

/**
 * Alias of `detectChandas` returning full ChandasResult including diagnostics.
 */
export function analyzeShloka(
  text: string,
  options?: { genre?: CorpusGenre; domain?: ProsodyDomain }
): ChandasResult {
  return detectChandas(text, options);
}
