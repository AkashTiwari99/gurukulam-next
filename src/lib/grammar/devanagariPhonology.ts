import type { WordToken } from './vyakaranaTypes';

const VIRAMA = '\u094D';
const ANUSVARA = '\u0902';
const VISARGA = '\u0903';
const CHANDRABINDU = '\u0901';
const AVAGRAHA = '\u093D';

const MATRA_TO_SVARA: Readonly<Record<string, string>> = {
  '\u093E': 'आ',
  '\u093F': 'इ',
  '\u0940': 'ई',
  '\u0941': 'उ',
  '\u0942': 'ऊ',
  '\u0943': 'ऋ',
  '\u0944': 'ॠ',
  '\u0962': 'ऌ',
  '\u0947': 'ए',
  '\u0948': 'ऐ',
  '\u094B': 'ओ',
  '\u094C': 'औ',
};

export const ACH_SVARA: ReadonlySet<string> = new Set([
  'अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ॠ', 'ऌ', 'ए', 'ऐ', 'ओ', 'औ',
]);

export const HRASVA_SVARA: ReadonlySet<string> = new Set(['अ', 'इ', 'उ', 'ऋ', 'ऌ']);
export const IK_SVARA: ReadonlySet<string> = new Set(['इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ॠ', 'ऌ']);
export const EN_SVARA: ReadonlySet<string> = new Set(['ए', 'ओ']);
export const ECH_SVARA: ReadonlySet<string> = new Set(['ए', 'ऐ', 'ओ', 'औ']);

export const CONSONANTS: ReadonlySet<string> = new Set([
  'क', 'ख', 'ग', 'घ', 'ङ',
  'च', 'छ', 'ज', 'झ', 'ञ',
  'ट', 'ठ', 'ड', 'ढ', 'ण',
  'त', 'थ', 'द', 'ध', 'न',
  'प', 'फ', 'ब', 'भ', 'म',
  'य', 'र', 'ल', 'व',
  'श', 'ष', 'स', 'ह',
]);

// पाणिनीय प्रत्याहार सेट्स
export const KHAR: ReadonlySet<string> = new Set([
  'ख', 'फ', 'छ', 'ठ', 'थ', 'च', 'ट', 'त', 'क', 'प', 'श', 'ष', 'स',
]);

export const HASH: ReadonlySet<string> = new Set([
  'ह', 'य', 'व', 'र', 'ल',
  'ञ', 'म', 'ङ', 'ण', 'न',
  'झ', 'भ', 'घ', 'ढ', 'ध',
  'ज', 'ब', 'ग', 'ड', 'द',
]);

export const ASH: ReadonlySet<string> = new Set([
  ...Array.from(ACH_SVARA),
  ...Array.from(HASH),
]);

export const JHAL: ReadonlySet<string> = new Set([
  'क', 'ख', 'ग', 'घ',
  'च', 'छ', 'ज', 'झ',
  'ट', 'ठ', 'ड', 'ढ',
  'त', 'थ', 'द', 'ध',
  'प', 'फ', 'ब', 'भ',
  'श', 'ष', 'स', 'ह',
]);

export const JASH: ReadonlySet<string> = new Set(['ज', 'ब', 'ग', 'ड', 'द']);
export const JHAY: ReadonlySet<string> = new Set([
  'क', 'ख', 'ग', 'घ',
  'च', 'छ', 'ज', 'झ',
  'ट', 'ठ', 'ड', 'ढ',
  'त', 'थ', 'द', 'ध',
  'प', 'फ', 'ब', 'भ',
]);

export const TAVARGA: ReadonlySet<string> = new Set(['त', 'थ', 'द', 'ध', 'न']);
export const CHAVARGA: ReadonlySet<string> = new Set(['च', 'छ', 'ज', 'झ', 'ञ']);
export const TAVARGA_RETRO: ReadonlySet<string> = new Set(['ट', 'ठ', 'ड', 'ढ', 'ण']);
export const NGAM: ReadonlySet<string> = new Set(['ङ', 'ण', 'न']);

// णत्व-व्यवधान अनुमत वर्णाः: अट् (स्वर, ह, य, व, र) + कवर्ग + पवर्ग (अनुस्वार 8.3.24 झल् निषेध सहित पृथक् परीक्षित)
export const NATVA_ALLOWED_INTERVENING: ReadonlySet<string> = new Set([
  ...Array.from(ACH_SVARA),
  'ह', 'य', 'व', 'र',
  'क', 'ख', 'ग', 'घ', 'ङ',
  'प', 'फ', 'ब', 'भ', 'म',
]);

// इण् प्रत्याहार (1.1.71 परेण णकारेण लण् पर्यन्तम् — अ/आ अतिरिक्त स्वर + ह, य, व, र, ल)
export const IN_PRATYAHARA: ReadonlySet<string> = new Set([
  'इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ॠ', 'ऌ', 'ए', 'ऐ', 'ओ', 'औ',
  'ह', 'य', 'व', 'र', 'ल',
]);

// इण् एवं कवर्ग — षत्व (8.3.57 / 8.3.59) निमित्त
export const IN_KU_SHATVA: ReadonlySet<string> = new Set([
  ...Array.from(IN_PRATYAHARA),
  'क', 'ख', 'ग', 'घ', 'ङ',
]);

export const AT_PRATYAHARA: ReadonlySet<string> = new Set([
  ...Array.from(ACH_SVARA),
  'ह', 'य', 'व', 'र',
]);

export const SAVARNA_GROUP: Readonly<Record<string, string>> = {
  'अ': 'अ', 'आ': 'अ',
  'इ': 'इ', 'ई': 'इ',
  'उ': 'उ', 'ऊ': 'उ',
  'ऋ': 'ऋ', 'ॠ': 'ऋ',
};

/**
 * देवनागरी शब्द को O(k) में शुद्ध ध्वनि-क्रम (वर्ण-विच्छेद) में बदलता है।
 * व्यञ्जन के बाद मात्रा/हलन्त न होने पर अंतर्निहित 'अ' जोड़ा जाता है।
 */
export function decomposeDevanagari(word: string): string[] {
  const phonemes: string[] = [];
  const chars = Array.from(word);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === undefined) continue;

    if (ACH_SVARA.has(ch) || ch === VISARGA || ch === ANUSVARA || ch === CHANDRABINDU || ch === AVAGRAHA) {
      phonemes.push(ch);
      continue;
    }

    if (CONSONANTS.has(ch)) {
      phonemes.push(ch);
      let cursor = i + 1;
      // Skip Nukta (\u093C) and Vedic pitch accents (\u0951-\u0954) so preceding virama/matra is not bypassed
      while (
        chars[cursor] === '\u093C' ||
        (chars[cursor] !== undefined && chars[cursor]! >= '\u0951' && chars[cursor]! <= '\u0954')
      ) {
        cursor++;
      }
      const next = chars[cursor];
      if (next === VIRAMA) {
        i = cursor; // शुद्ध हल्, 'अ' नहीं
      } else if (next !== undefined && MATRA_TO_SVARA[next] !== undefined) {
        phonemes.push(MATRA_TO_SVARA[next]);
        i = cursor;
      } else {
        i = cursor - 1;
        phonemes.push('अ');
      }
    }
  }
  return phonemes;
}

function countSyllables(phonemes: readonly string[]): number {
  let count = 0;
  for (let i = 0; i < phonemes.length; i++) {
    if (ACH_SVARA.has(phonemes[i] ?? '')) count++;
  }
  return count;
}

function findHalfPadaBreak(
  segTokens: ReadonlyArray<{ readonly syllableCount: number }>,
  segSyllables: number,
  targetA: number,
  targetB?: number
): number {
  const half = segSyllables / 2;
  const primary =
    targetB !== undefined && Math.abs(half - targetB) < Math.abs(half - targetA)
      ? targetB
      : targetA;
  const secondary = targetB !== undefined ? (primary === targetA ? targetB : targetA) : undefined;

  let cum = 0;
  let altIdx = -1;
  for (let k = 0; k < segTokens.length - 1; k++) {
    cum += segTokens[k]?.syllableCount ?? 0;
    if (cum === primary) {
      return k;
    }
    if (altIdx === -1 && secondary !== undefined && cum === secondary) {
      altIdx = k;
    }
  }
  if (altIdx !== -1 && secondary !== undefined && Math.abs(half - secondary) <= 1.5) {
    return altIdx;
  }
  return -1;
}

const PADA_BOUNDARY_DELIMITER_RE = /^([।॥,;:"'“”‘’()]+)$/;

/**
 * श्लोक को पादों में बाँटकर प्रत्येक पद के लिए O(n) में WordToken[] निर्मित करता है।
 * दण्ड-रहित अर्धाली (8, 11–12, 14–15, 19 अथवा 21 अक्षर-पाद) के भीतर पादान्त पद को `isInternalPadaEnd = true` चिह्नित करता है।
 */
export function tokenizeVerse(rawVerse: string): WordToken[] {
  const tokens: WordToken[] = [];
  let globalOffset = 0;
  let padaIndex = 0;

  for (const lineMatch of rawVerse.matchAll(/([^\r\n]*)(\r?\n|$)/g)) {
    const line = lineMatch[1] ?? '';
    const eol = lineMatch[2] ?? '';
    if (line.length === 0 && eol.length === 0 && (lineMatch.index ?? 0) >= rawVerse.length) {
      break;
    }

    const segments = line.split(/([।॥,;:"'“”‘’()]+)/);
    for (const seg of segments) {
      if (PADA_BOUNDARY_DELIMITER_RE.test(seg)) {
        padaIndex++;
        globalOffset += seg.length;
        continue;
      }

      const segTokens: Array<{
        surface: string;
        start: number;
        end: number;
        padaIndex: number;
        phonemes: readonly string[];
        firstPhoneme: string;
        lastPhoneme: string;
        prevLastPhoneme: string;
        syllableCount: number;
      }> = [];

      const wordRegex = /[\u0900-\u097F\u200C\u200D]+/g;
      let match: RegExpExecArray | null = wordRegex.exec(seg);
      let segSyllables = 0;

      while (match !== null) {
        const rawMatch = match[0];
        const leadingTrimMatch = /^[\u200C\u200D]+/.exec(rawMatch);
        const trailingTrimMatch = /[\u200C\u200D]+$/.exec(rawMatch);
        const leadingTrim = leadingTrimMatch ? leadingTrimMatch[0].length : 0;
        const trailingTrim = trailingTrimMatch ? trailingTrimMatch[0].length : 0;
        const surface = rawMatch.replace(/[\u200C\u200D]/g, '');
        if (surface.length === 0) {
          match = wordRegex.exec(seg);
          continue;
        }
        const start = globalOffset + match.index + leadingTrim;
        const end = Math.max(start, globalOffset + match.index + rawMatch.length - trailingTrim);
        const phonemes = decomposeDevanagari(surface);
        if (phonemes.length > 0) {
          const syllableCount = countSyllables(phonemes);
          segSyllables += syllableCount;
          segTokens.push({
            surface,
            start,
            end,
            padaIndex,
            phonemes,
            firstPhoneme: phonemes[0] ?? '',
            lastPhoneme: phonemes[phonemes.length - 1] ?? '',
            prevLastPhoneme: phonemes.length >= 2 ? (phonemes[phonemes.length - 2] ?? '') : '',
            syllableCount,
          });
        }
        match = wordRegex.exec(seg);
      }

      // Compute cumulative syllables to detect internal half-verse pada end across standard & long meters
      let internalEndIdx = -1;
      if (segTokens.length >= 2) {
        if (segSyllables >= 15 && segSyllables <= 17) {
          internalEndIdx = findHalfPadaBreak(segTokens, segSyllables, 8);
        } else if (segSyllables >= 21 && segSyllables <= 25) {
          internalEndIdx = findHalfPadaBreak(segTokens, segSyllables, 11, 12);
        } else if (segSyllables >= 27 && segSyllables <= 31) {
          internalEndIdx = findHalfPadaBreak(segTokens, segSyllables, 14, 15);
        } else if (segSyllables >= 37 && segSyllables <= 39) {
          internalEndIdx = findHalfPadaBreak(segTokens, segSyllables, 19);
        } else if (segSyllables >= 41 && segSyllables <= 43) {
          internalEndIdx = findHalfPadaBreak(segTokens, segSyllables, 21);
        }
      }

      for (let k = 0; k < segTokens.length; k++) {
        tokens.push({
          ...segTokens[k],
          isInternalPadaEnd: k === internalEndIdx,
        });
      }

      globalOffset += seg.length;
    }
    if (eol.length > 0) {
      padaIndex++;
      globalOffset += eol.length;
    } else {
      break;
    }
  }
  return tokens;
}
