/**
 * Lightweight, zero-dependency multi-script transliteration engine.
 * Supports: Devanagari, English, IAST, SLP1, Harvard-Kyoto (HK), ITRANS,
 * Telugu, Kannada, Gujarati, Bengali, Malayalam, Grantha, and Sharada.
 */

export type Script =
  | 'devanagari'
  | 'english'
  | 'iast'
  | 'slp1'
  | 'hk'
  | 'itrans'
  | 'telugu'
  | 'kannada'
  | 'gujarati'
  | 'bengali'
  | 'malayalam'
  | 'grantha'
  | 'sharada';

export interface ScriptOption {
  id: Script;
  label: string;
  nativeLabel: string;
  glyph: string;
  group: 'primary' | 'scholar' | 'indic';
}

export const SUPPORTED_SCRIPTS: readonly ScriptOption[] = [
  { id: 'devanagari', label: 'Devanagari', nativeLabel: 'देवनागरी', glyph: 'सं', group: 'primary' },
  { id: 'english', label: 'English', nativeLabel: 'English', glyph: 'EN', group: 'primary' },
  { id: 'iast', label: 'IAST (Roman)', nativeLabel: 'IAST', glyph: 'āī', group: 'primary' },
  { id: 'slp1', label: 'SLP1', nativeLabel: 'SLP1', glyph: 'S1', group: 'scholar' },
  { id: 'hk', label: 'Harvard-Kyoto', nativeLabel: 'HK', glyph: 'HK', group: 'scholar' },
  { id: 'itrans', label: 'ITRANS', nativeLabel: 'ITRANS', glyph: 'IT', group: 'scholar' },
  { id: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు', glyph: 'తె', group: 'indic' },
  { id: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', glyph: 'ಕ', group: 'indic' },
  { id: 'gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', glyph: 'ગુ', group: 'indic' },
  { id: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা', glyph: 'বা', group: 'indic' },
  { id: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', glyph: 'മ', group: 'indic' },
  { id: 'grantha', label: 'Grantha', nativeLabel: '𑌗𑍍𑌰𑌨𑍍𑌥', glyph: '𑌗', group: 'scholar' },
  { id: 'sharada', label: 'Sharada', nativeLabel: '𑆯𑆳𑆫𑆢𑆳', glyph: '𑆯', group: 'scholar' },
];

interface RomanSchemeTable {
  vowels: Record<string, string>;
  matras: Record<string, string>;
  consonants: Record<string, string>;
  special: Record<string, string>;
}

const IAST_TABLE: RomanSchemeTable = {
  vowels: {
    'अ': 'a', 'आ': 'ā', 'इ': 'i', 'ई': 'ī', 'उ': 'u', 'ऊ': 'ū',
    'ऋ': 'ṛ', 'ॠ': 'ṝ', 'ऌ': 'ḷ', 'ॡ': 'ḹ',
    'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  },
  matras: {
    'ा': 'ā', 'ि': 'i', 'ी': 'ī', 'ु': 'u', 'ू': 'ū',
    'ृ': 'ṛ', 'ॄ': 'ṝ', 'ॢ': 'ḷ', 'ॣ': 'ḹ',
    'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  },
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
    'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
    'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'ḷ', 'व': 'v',
    'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
  },
  special: {
    'ं': 'ṃ', 'ः': 'ḥ', 'ँ': 'm̐', 'ऽ': "'",
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
    'ॐ': 'oṃ',
  },
};

const SLP1_TABLE: RomanSchemeTable = {
  vowels: {
    'अ': 'a', 'आ': 'A', 'इ': 'i', 'ई': 'I', 'उ': 'u', 'ऊ': 'U',
    'ऋ': 'f', 'ॠ': 'F', 'ऌ': 'x', 'ॡ': 'X',
    'ए': 'e', 'ऐ': 'E', 'ओ': 'o', 'औ': 'O',
  },
  matras: {
    'ा': 'A', 'ि': 'i', 'ी': 'I', 'ु': 'u', 'ू': 'U',
    'ृ': 'f', 'ॄ': 'F', 'ॢ': 'x', 'ॣ': 'X',
    'े': 'e', 'ै': 'E', 'ो': 'o', 'ौ': 'O',
  },
  consonants: {
    'क': 'k', 'ख': 'K', 'ग': 'g', 'घ': 'G', 'ङ': 'N',
    'च': 'c', 'छ': 'C', 'ज': 'j', 'झ': 'J', 'ञ': 'Y',
    'ट': 'w', 'ठ': 'W', 'ड': 'q', 'ढ': 'Q', 'ण': 'R',
    'त': 't', 'थ': 'T', 'द': 'd', 'ध': 'D', 'न': 'n',
    'प': 'p', 'फ': 'P', 'ब': 'b', 'भ': 'B', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'L', 'व': 'v',
    'श': 'S', 'ष': 'z', 'स': 's', 'ह': 'h',
  },
  special: {
    'ं': 'M', 'ः': 'H', 'ँ': '~', 'ऽ': "'",
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
    'ॐ': 'oM',
  },
};

const HK_TABLE: RomanSchemeTable = {
  vowels: {
    'अ': 'a', 'आ': 'A', 'इ': 'i', 'ई': 'I', 'उ': 'u', 'ऊ': 'U',
    'ऋ': 'R', 'ॠ': 'RR', 'ऌ': 'lR', 'ॡ': 'lRR',
    'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  },
  matras: {
    'ा': 'A', 'ि': 'i', 'ी': 'I', 'ु': 'u', 'ू': 'U',
    'ृ': 'R', 'ॄ': 'RR', 'ॢ': 'lR', 'ॣ': 'lRR',
    'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  },
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'G',
    'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'J',
    'ट': 'T', 'ठ': 'Th', 'ड': 'D', 'ढ': 'Dh', 'ण': 'N',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'L', 'व': 'v',
    'श': 'z', 'ष': 'S', 'स': 's', 'ह': 'h',
  },
  special: {
    'ं': 'M', 'ः': 'H', 'ँ': '~', 'ऽ': "'",
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
    'ॐ': 'oM',
  },
};

const ITRANS_TABLE: RomanSchemeTable = {
  vowels: {
    'अ': 'a', 'आ': 'A', 'इ': 'i', 'ई': 'I', 'उ': 'u', 'ऊ': 'U',
    'ऋ': 'RRi', 'ॠ': 'RRI', 'ऌ': 'LLi', 'ॡ': 'LLI',
    'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  },
  matras: {
    'ा': 'A', 'ि': 'i', 'ी': 'I', 'ु': 'u', 'ू': 'U',
    'ृ': 'RRi', 'ॄ': 'RRI', 'ॢ': 'LLi', 'ॣ': 'LLI',
    'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  },
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': '~N',
    'च': 'ch', 'छ': 'Ch', 'ज': 'j', 'झ': 'jh', 'ञ': '~n',
    'ट': 'T', 'ठ': 'Th', 'ड': 'D', 'ढ': 'Dh', 'ण': 'N',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'L', 'व': 'v',
    'श': 'sh', 'ष': 'Sh', 'स': 's', 'ह': 'h',
  },
  special: {
    'ं': 'M', 'ः': 'H', 'ँ': '.N', 'ऽ': '.a',
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
    'ॐ': 'OM',
  },
};

const INDIC_OFFSETS: Partial<Record<Script, number>> = {
  telugu: 0x0300,
  kannada: 0x0380,
  gujarati: 0x0180,
  bengali: 0x0080,
  malayalam: 0x0400,
  grantha: 0x10a00, // 0x11300 - 0x0900
  sharada: 0x10880, // 0x11180 - 0x0900
};

function devanagariToRoman(text: string, table: RomanSchemeTable): string {
  const cleaned = text.replace(/[\u200C\u200D\u093C]/g, '');
  let result = '';
  const len = cleaned.length;
  let i = 0;

  while (i < len) {
    const char = cleaned[i];
    const cons = table.consonants[char];

    if (cons) {
      const nextChar = i + 1 < len ? cleaned[i + 1] : null;
      if (nextChar === '्') {
        result += cons;
        i += 2;
      } else if (nextChar && table.matras[nextChar]) {
        result += cons + table.matras[nextChar];
        i += 2;
      } else {
        result += cons + 'a';
        i += 1;
      }
    } else if (table.vowels[char]) {
      result += table.vowels[char];
      i += 1;
    } else if (table.matras[char]) {
      result += table.matras[char];
      i += 1;
    } else if (table.special[char]) {
      result += table.special[char];
      i += 1;
    } else if (char === '्') {
      i += 1;
    } else {
      result += char;
      i += 1;
    }
  }

  return result;
}

function invertRecord(rec: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (!(v in out)) out[v] = k;
  }
  return out;
}

function buildReverseMatcher(table: RomanSchemeTable) {
  const revVowels = invertRecord(table.vowels);
  const revMatras = invertRecord(table.matras);
  const revCons = invertRecord(table.consonants);
  const revSpecial = invertRecord(table.special);
  const consKeys = Object.keys(revCons).sort((a, b) => b.length - a.length);
  const vowelKeys = Object.keys(revVowels).sort((a, b) => b.length - a.length);
  const specialKeys = Object.keys(revSpecial).sort((a, b) => b.length - a.length);
  return { revVowels, revMatras, revCons, revSpecial, consKeys, vowelKeys, specialKeys };
}

const REVERSE_MATCHERS = {
  slp1: buildReverseMatcher(SLP1_TABLE),
  hk: buildReverseMatcher(HK_TABLE),
  itrans: buildReverseMatcher(ITRANS_TABLE),
  iast: buildReverseMatcher(IAST_TABLE),
};

function romanToDevanagari(input: string, scheme: 'slp1' | 'hk' | 'itrans' | 'iast'): string {
  const m = REVERSE_MATCHERS[scheme];
  let out = '';
  let i = 0;

  while (i < input.length) {
    let matchedCons: string | null = null;
    for (const k of m.consKeys) {
      if (input.startsWith(k, i)) {
        matchedCons = k;
        break;
      }
    }
    if (matchedCons) {
      out += m.revCons[matchedCons];
      i += matchedCons.length;
      let matchedMatra: string | null = null;
      for (const vk of m.vowelKeys) {
        if (input.startsWith(vk, i)) {
          matchedMatra = vk;
          break;
        }
      }
      if (matchedMatra) {
        if (matchedMatra !== 'a') {
          out += m.revMatras[matchedMatra] ?? '';
        }
        i += matchedMatra.length;
      } else {
        out += '्';
      }
      continue;
    }

    let matchedVowel: string | null = null;
    for (const vk of m.vowelKeys) {
      if (input.startsWith(vk, i)) {
        matchedVowel = vk;
        break;
      }
    }
    if (matchedVowel) {
      out += m.revVowels[matchedVowel];
      i += matchedVowel.length;
      continue;
    }

    let matchedSpecial: string | null = null;
    for (const sk of m.specialKeys) {
      if (input.startsWith(sk, i)) {
        matchedSpecial = sk;
        break;
      }
    }
    if (matchedSpecial) {
      out += m.revSpecial[matchedSpecial];
      i += matchedSpecial.length;
      continue;
    }

    out += input[i];
    i += 1;
  }

  return out.normalize('NFC');
}

/**
 * Converts scholarly Roman schemes (SLP1, HK, ITRANS, IAST) back to NFC Devanagari.
 */
export function romanSchemeToDevanagari(
  text: string,
  sourceScheme: 'slp1' | 'hk' | 'itrans' | 'iast'
): string {
  if (!text) return text;
  return romanToDevanagari(text, sourceScheme);
}

/**
 * Transliterates Devanagari text to Indic/classical Brahmic scripts using exact Unicode code-point offsets.
 * Supports BMP scripts (Telugu, Kannada, Gujarati, Bengali, Malayalam) and SMP scripts (Grantha, Sharada).
 */
function devanagariToIndic(text: string, script: Script): string {
  const offset = INDIC_OFFSETS[script];
  if (!offset) return text;

  let result = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = char.charCodeAt(0);

    // Dandas stay unshifted common punctuation
    if (char === '।' || char === '॥') {
      result += char;
      continue;
    }

    if (script === 'bengali') {
      if (char === 'व') {
        result += '\u09AC';
        continue;
      }
      if (char === 'ळ') {
        result += '\u09B2';
        continue;
      }
    }

    if (char === 'ॐ') {
      if (script === 'gujarati') {
        result += String.fromCodePoint(code + offset);
      } else {
        result += char;
      }
      continue;
    }

    // Preserve Vedic svara accents unshifted
    if ((code >= 0x0951 && code <= 0x0954) || (code >= 0x1cd0 && code <= 0x1cff)) {
      result += char;
      continue;
    }

    // Grantha/Sharada SMP blocks only mirror core letters/matras/virama cleanly
    const inCoreRange =
      (code >= 0x0901 && code <= 0x094f) ||
      (code >= 0x0960 && code <= 0x0963) ||
      (code >= 0x0966 && code <= 0x096f);

    if (!inCoreRange) {
      result += char;
      continue;
    }

    if (script === 'grantha') {
      // Grantha omits independent ऎ/ऑ/ऒ variants & uses Devanagari digits safely
      if ((code >= 0x0904 && code <= 0x0904) || (code >= 0x0966 && code <= 0x096f)) {
        result += char;
        continue;
      }
      // Grantha 0x11350 is OM, 0x11334 = LLA mapped smoothly via offset
      result += String.fromCodePoint(code + offset);
      continue;
    }

    if (script === 'sharada') {
      // Sharada maps vowels/consonants/matras from 0x11180 (offset +0x10880)
      if (code >= 0x0901 && code <= 0x094f) {
        result += String.fromCodePoint(code + offset);
      } else if (code >= 0x0966 && code <= 0x096f) {
        result += String.fromCodePoint(0x111d0 + (code - 0x0966));
      } else {
        result += char;
      }
      continue;
    }

    result += String.fromCodePoint(code + offset);
  }

  return result;
}

/**
 * Main transliteration dispatch function.
 */
export function transliterate(text: string, targetScript: Script): string {
  if (!text || targetScript === 'devanagari') {
    return text;
  }

  if (targetScript === 'english' || targetScript === 'iast') {
    return devanagariToRoman(text, IAST_TABLE);
  }
  if (targetScript === 'slp1') {
    return devanagariToRoman(text, SLP1_TABLE);
  }
  if (targetScript === 'hk') {
    return devanagariToRoman(text, HK_TABLE);
  }
  if (targetScript === 'itrans') {
    return devanagariToRoman(text, ITRANS_TABLE);
  }

  return devanagariToIndic(text, targetScript);
}

/**
 * Returns the appropriate Tailwind font class for the chosen script.
 */
export function getScriptFontClass(script: Script): string {
  switch (script) {
    case 'devanagari':
      return 'font-devanagari';
    case 'english':
    case 'iast':
      return 'font-iast';
    case 'slp1':
    case 'hk':
    case 'itrans':
      return 'font-mono';
    case 'telugu':
      return 'font-telugu';
    case 'kannada':
      return 'font-kannada';
    case 'gujarati':
      return 'font-gujarati';
    case 'bengali':
      return 'font-bengali';
    case 'malayalam':
      return 'font-malayalam';
    case 'grantha':
    case 'sharada':
      return 'font-sans';
    default:
      return 'font-devanagari';
  }
}
