/**
 * Lightweight, zero-dependency multi-script transliteration engine.
 * Supports: Devanagari, IAST (Roman with Diacritics), Telugu, Kannada, Gujarati, Bengali, Malayalam.
 */

export type Script =
  | 'devanagari'
  | 'english'
  | 'iast'
  | 'telugu'
  | 'kannada'
  | 'gujarati'
  | 'bengali'
  | 'malayalam';

export interface ScriptOption {
  id: Script;
  label: string;
  nativeLabel: string;
  glyph: string;
}

export const SUPPORTED_SCRIPTS: readonly ScriptOption[] = [
  { id: 'devanagari', label: 'Devanagari', nativeLabel: 'देवनागरी', glyph: 'सं' },
  { id: 'english', label: 'English', nativeLabel: 'English', glyph: 'EN' },
  { id: 'iast', label: 'IAST (Roman)', nativeLabel: 'IAST', glyph: 'IAST' },
  { id: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు', glyph: 'తె' },
  { id: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', glyph: 'ಕ' },
  { id: 'gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', glyph: 'ગુ' },
  { id: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা', glyph: 'বা' },
  { id: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', glyph: 'മ' },
];

const IAST_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
  'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
  'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'ḷ', 'व': 'v',
  'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
};

const IAST_INDEPENDENT_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'ā', 'इ': 'i', 'ई': 'ī', 'उ': 'u', 'ऊ': 'ū',
  'ऋ': 'ṛ', 'ॠ': 'ṝ', 'ऌ': 'ḷ', 'ॡ': 'ḹ',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
};

const IAST_MATRAS: Record<string, string> = {
  'ा': 'ā', 'ि': 'i', 'ी': 'ī', 'ु': 'u', 'ू': 'ū',
  'ृ': 'ṛ', 'ॄ': 'ṝ', 'ॢ': 'ḷ', 'ॣ': 'ḹ',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
};

const IAST_SPECIAL: Record<string, string> = {
  'ं': 'ṃ',
  'ः': 'ḥ',
  'ँ': 'm̐',
  'ऽ': "'",
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  'ॐ': 'oṃ',
};

const INDIC_OFFSETS: Record<string, number> = {
  telugu: 0x0300,
  kannada: 0x0380,
  gujarati: 0x0180,
  bengali: 0x0080,
  malayalam: 0x0400,
};

/**
 * Transliterates Devanagari text to IAST Roman with diacritics using
 * a 1-character lookahead syllabic parser.
 */
function devanagariToIast(text: string): string {
  const cleaned = text.replace(/[\u200C\u200D\u093C]/g, '');
  let result = '';
  const len = cleaned.length;
  let i = 0;

  while (i < len) {
    const char = cleaned[i];

    if (IAST_CONSONANTS[char]) {
      const base = IAST_CONSONANTS[char];
      const nextChar = i + 1 < len ? cleaned[i + 1] : null;

      if (nextChar === '्') {
        // Virama: consonant without inherent vowel
        result += base;
        i += 2;
      } else if (nextChar && IAST_MATRAS[nextChar]) {
        // Followed by matra: consonant + dependent vowel
        result += base + IAST_MATRAS[nextChar];
        i += 2;
      } else {
        // Inherent 'a'
        result += base + 'a';
        i += 1;
      }
    } else if (IAST_INDEPENDENT_VOWELS[char]) {
      result += IAST_INDEPENDENT_VOWELS[char];
      i += 1;
    } else if (IAST_MATRAS[char]) {
      result += IAST_MATRAS[char];
      i += 1;
    } else if (IAST_SPECIAL[char]) {
      result += IAST_SPECIAL[char];
      i += 1;
    } else if (char === '्') {
      // Stray virama
      i += 1;
    } else {
      // Dandas ('।', '॥ '), punctuation, whitespace, Vedic accents pass through intact
      result += char;
      i += 1;
    }
  }

  return result;
}

/**
 * Transliterates Devanagari text to Indic Brahmic scripts using exact Unicode offsets.
 */
function devanagariToIndic(text: string, script: Script): string {
  const offset = INDIC_OFFSETS[script];
  if (!offset) return text;

  let result = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = char.charCodeAt(0);

    // Dandás MUST remain unshifted common punctuation
    if (char === '।' || char === '॥ ') {
      result += char;
      continue;
    }

    // Bengali overrides
    if (script === 'bengali') {
      if (char === 'व') {
        result += '\u09AC'; // Bengali letter BA
        continue;
      }
      if (char === 'ळ') {
        result += '\u09B2'; // Bengali letter LA
        continue;
      }
    }

    // Om
    if (char === 'ॐ') {
      if (script === 'gujarati') {
        result += String.fromCharCode(code + offset);
      } else {
        result += char;
      }
      continue;
    }

    // Vedic accents (0x0951-0x0954, 0x1CD0-0x1CFF) stay unshifted
    if ((code >= 0x0951 && code <= 0x0954) || (code >= 0x1CD0 && code <= 0x1CFF)) {
      result += char;
      continue;
    }

    // Brahmic standard ranges:
    // 1. 0x0901 to 0x094F (vowels, consonants, matras, virama)
    // 2. 0x0960 to 0x0963 (vocalic RR, LL, and matras)
    // 3. 0x0966 to 0x096F (digits ० through ९)
    if (
      (code >= 0x0901 && code <= 0x094F) ||
      (code >= 0x0960 && code <= 0x0963) ||
      (code >= 0x0966 && code <= 0x096F)
    ) {
      result += String.fromCharCode(code + offset);
    } else {
      result += char;
    }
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
    return devanagariToIast(text);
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
    default:
      return 'font-devanagari';
  }
}
