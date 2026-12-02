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

// णत्व-व्यवधान अनुमत वर्णाः: अट् (स्वर, ह, य, व, र) + कवर्ग + पवर्ग + आङ् + नुम् (अनुस्वार)
export const NATVA_ALLOWED_INTERVENING: ReadonlySet<string> = new Set([
  ...Array.from(ACH_SVARA),
  'ह', 'य', 'व', 'र',
  'क', 'ख', 'ग', 'घ', 'ङ',
  'प', 'फ', 'ब', 'भ', 'म',
  ANUSVARA,
]);

// इण् (अ/आ अतिरिक्त स्वर + य, व, र, ल, ह) एवं कवर्ग — षत्व (8.3.59) निमित्त
export const IN_KU_SHATVA: ReadonlySet<string> = new Set([
  'इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ॠ', 'ऌ', 'ए', 'ऐ', 'ओ', 'औ',
  'क', 'ख', 'ग', 'घ', 'ङ', 'र',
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
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i++; // शुद्ध हल्, 'अ' नहीं
      } else if (next !== undefined && MATRA_TO_SVARA[next] !== undefined) {
        phonemes.push(MATRA_TO_SVARA[next]);
        i++;
      } else {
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

/**
 * श्लोक को पादों में बाँटकर प्रत्येक पद के लिए O(n) में WordToken[] निर्मित करता है।
 * दण्ड-रहित अर्धाली (15–17 अथवा 21–25 अक्षर) के भीतर पादान्त पद को `isInternalPadaEnd = true` चिह्नित करता है।
 */
export function tokenizeVerse(rawVerse: string): WordToken[] {
  const tokens: WordToken[] = [];
  const lines = rawVerse.split(/\r?\n/);
  let globalOffset = 0;
  let padaIndex = 0;

  for (const line of lines) {
    const segments = line.split(/([।॥])/);
    for (const seg of segments) {
      if (seg === '।' || seg === '॥') {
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

      const wordRegex = /[\u0900-\u097F]+/g;
      let match: RegExpExecArray | null = wordRegex.exec(seg);
      let segSyllables = 0;

      while (match !== null) {
        const surface = match[0];
        const start = globalOffset + match.index;
        const end = start + surface.length;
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

      // Compute cumulative syllables to detect internal half-verse pada end
      let internalEndIdx = -1;
      if (segTokens.length >= 2) {
        if (segSyllables >= 15 && segSyllables <= 17) {
          let cum = 0;
          for (let k = 0; k < segTokens.length - 1; k++) {
            cum += segTokens[k].syllableCount;
            if (cum === 8) {
              internalEndIdx = k;
              break;
            }
          }
        } else if (segSyllables >= 21 && segSyllables <= 25) {
          const half = segSyllables / 2;
          const primaryTarget = Math.abs(half - 11) <= Math.abs(half - 12) ? 11 : 12;
          const altTarget = primaryTarget === 11 ? 12 : 11;
          let cum = 0;
          let altIdx = -1;
          for (let k = 0; k < segTokens.length - 1; k++) {
            cum += segTokens[k].syllableCount;
            if (cum === primaryTarget) {
              internalEndIdx = k;
              break;
            }
            if (altIdx === -1 && cum === altTarget) {
              altIdx = k;
            }
          }
          if (internalEndIdx === -1 && altIdx !== -1 && Math.abs(half - altTarget) <= 1.5) {
            internalEndIdx = altIdx;
          }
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
    padaIndex++;
    globalOffset += 1; // newline
  }
  return tokens;
}
