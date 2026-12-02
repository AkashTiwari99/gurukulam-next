const VIRAMA = '\u094D';
const DANDA_PUNCT_AND_DIGITS_RE = /[।॥,.;:!?'"()[\]{}<>\-–—/\\|@#$%^&*_+=~`0-9०-९]/g;
const VEDIC_AND_JOINER_RE = /[\u0951-\u0954\u1CD0-\u1CFF\u200C\u200D]/g;

const IAST_CHAR_MAP: Readonly<Record<string, string>> = {
  'ā': 'aa',
  'ī': 'ii',
  'ū': 'uu',
  'ṛ': 'ri',
  'ṝ': 'ri',
  'ḷ': 'li',
  'ṅ': 'n',
  'ñ': 'n',
  'ṭ': 't',
  'ḍ': 'd',
  'ṇ': 'n',
  'ś': 'sh',
  'ṣ': 'sh',
  'ṃ': 'n',
  'ṁ': 'n',
  'ḥ': '',
};

const LATIN_CONSONANTS: ReadonlyArray<readonly [string, string]> = [
  ['ksh', 'क्ष'],
  ['jñ', 'ज्ञ'],
  ['gy', 'ज्ञ'],
  ['chh', 'छ'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['ch', 'च'],
  ['jh', 'झ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['sh', 'श'],
  ['k', 'क'],
  ['g', 'ग'],
  ['c', 'च'],
  ['j', 'ज'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['w', 'व'],
  ['s', 'स'],
  ['h', 'ह'],
];

const LATIN_VOWEL_MATRAS: ReadonlyArray<readonly [string, string, string]> = [
  ['aa', 'आ', '\u093E'],
  ['ai', 'ऐ', '\u0948'],
  ['au', 'औ', '\u094C'],
  ['ee', 'ई', '\u0940'],
  ['oo', 'ऊ', '\u0942'],
  ['ii', 'ई', '\u0940'],
  ['uu', 'ऊ', '\u0942'],
  ['ri', 'ऋ', '\u0943'],
  ['a', 'अ', ''],
  ['i', 'इ', '\u093F'],
  ['u', 'उ', '\u0941'],
  ['e', 'ए', '\u0947'],
  ['o', 'ओ', '\u094B'],
];

function normalizeLatinInput(input: string): string {
  let out = '';
  const lower = input.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i] ?? '';
    out += IAST_CHAR_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Converts ASCII/IAST Sanskrit queries (e.g. "ma nishada", "hanuman") into
 * normalized Devanagari approximation for phonetic search matching — O(k).
 */
export function approximateLatinToDevanagari(input: string): string {
  const clean = normalizeLatinInput(input);
  const out: string[] = [];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i] ?? '';
    if (!/[a-z]/.test(ch)) {
      out.push(ch);
      i++;
      continue;
    }

    let matchedConsonant: readonly [string, string] | undefined;
    for (const entry of LATIN_CONSONANTS) {
      if (clean.startsWith(entry[0], i)) {
        matchedConsonant = entry;
        break;
      }
    }

    if (matchedConsonant) {
      out.push(matchedConsonant[1]);
      i += matchedConsonant[0].length;

      let matchedVowel: readonly [string, string, string] | undefined;
      for (const vEntry of LATIN_VOWEL_MATRAS) {
        if (clean.startsWith(vEntry[0], i)) {
          matchedVowel = vEntry;
          break;
        }
      }
      if (matchedVowel) {
        if (matchedVowel[2]) out.push(matchedVowel[2]);
        i += matchedVowel[0].length;
      } else {
        out.push(VIRAMA);
      }
      continue;
    }

    let matchedStandaloneVowel: readonly [string, string, string] | undefined;
    for (const vEntry of LATIN_VOWEL_MATRAS) {
      if (clean.startsWith(vEntry[0], i)) {
        matchedStandaloneVowel = vEntry;
        break;
      }
    }
    if (matchedStandaloneVowel) {
      out.push(matchedStandaloneVowel[1]);
      i += matchedStandaloneVowel[0].length;
      continue;
    }

    out.push(ch);
    i++;
  }

  return out.join('').normalize('NFC');
}

/**
 * Normalizes Devanagari or Latin Sanskrit text for resilient search indexing & querying:
 * - NFC normalization & optional Latin transliteration
 * - Strips dandas, punctuation, numerals, Vedic accents, and virama
 * - Folds avagraha `ऽ` -> `अ`, anusvara/chandrabindu/parasavarna nasals -> `न`
 * - Folds long vowels & `ष -> श` so `'हनुमान्'`, `'हनुमान'`, `'मा निषाद'`, and `'ma nishada'` align.
 */
export function normalizeSanskritForSearch(raw: string): string {
  const nfc = raw.normalize('NFC');
  const scriptUnified = /[A-Za-z]/.test(nfc) ? approximateLatinToDevanagari(nfc) : nfc;

  return scriptUnified
    .replace(VEDIC_AND_JOINER_RE, '')
    .replace(DANDA_PUNCT_AND_DIGITS_RE, ' ')
    .replace(/\u093D/g, 'अ') // ऽ -> अ
    .replace(/[\u0901\u0902ङञण]/g, 'न') // ं / ँ / parasavarna nasals -> न
    .replace(/\u0903/g, '') // visarga optional in search
    .replace(/\u094D/g, '') // strip virama
    .replace(/ष/g, 'श')
    .replace(/आ/g, 'अ')
    .replace(/\u093E/g, '')
    .replace(/ई/g, 'इ')
    .replace(/\u0940/g, '\u093F')
    .replace(/ऊ/g, 'उ')
    .replace(/\u0942/g, '\u0941')
    .replace(/ॠ/g, 'ऋ')
    .replace(/\u0944/g, '\u0943')
    .replace(/\s+/g, ' ')
    .trim();
}
