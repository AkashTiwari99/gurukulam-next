import {
  CONSONANTS,
  TAVARGA,
} from './devanagariPhonology';
import { normalizePaninianScript } from '../panini/paniniCategoryGuards';
import type { TextSpan, WordToken } from './vyakaranaTypes';

const VIRAMA = '\u094D';
const AVAGRAHA = '\u093D';
const CHANDRABINDU = '\u0901';
const ANUSVARA = '\u0902';

const SVARA_TO_MATRA: Readonly<Record<string, string>> = {
  'आ': '\u093E',
  'इ': '\u093F',
  'ई': '\u0940',
  'उ': '\u0941',
  'ऊ': '\u0942',
  'ऋ': '\u0943',
  'ॠ': '\u0944',
  'ऌ': '\u0962',
  'ए': '\u0947',
  'ऐ': '\u0948',
  'ओ': '\u094B',
  'औ': '\u094C',
};

const DIRGHA_MAP: Readonly<Record<string, string>> = {
  'अ': 'आ',
  'आ': 'आ',
  'इ': 'ई',
  'ई': 'ई',
  'उ': 'ऊ',
  'ऊ': 'ऊ',
  'ऋ': 'ॠ',
  'ॠ': 'ॠ',
};

const YAN_MAP: Readonly<Record<string, string>> = {
  'इ': 'य',
  'ई': 'य',
  'उ': 'व',
  'ऊ': 'व',
  'ऋ': 'र',
  'ॠ': 'र',
  'ऌ': 'ल',
};

const AYADI_MAP: Readonly<Record<string, readonly [string, string]>> = {
  'ए': ['अ', 'य'],
  'ऐ': ['आ', 'य'],
  'ओ': ['अ', 'व'],
  'औ': ['आ', 'व'],
};

const SHORT_TO_LONG_AN: Readonly<Record<string, string>> = {
  'अ': 'आ',
  'आ': 'आ',
  'इ': 'ई',
  'ई': 'ई',
  'उ': 'ऊ',
  'ऊ': 'ऊ',
};

const JASHTVA_MAP: Readonly<Record<string, string>> = {
  'क': 'ग', 'ख': 'ग',
  'च': 'ज', 'छ': 'ज',
  'ट': 'ड', 'ठ': 'ड',
  'त': 'द', 'थ': 'द',
  'प': 'ब', 'फ': 'ब',
};

const CHARTVA_MAP: Readonly<Record<string, string>> = {
  'ग': 'क', 'घ': 'क',
  'ज': 'च', 'झ': 'च',
  'ड': 'ट', 'ढ': 'ट',
  'द': 'त', 'ध': 'त',
  'ब': 'प', 'भ': 'प',
};

const VOICED_SHCHU_NEXT: ReadonlySet<string> = new Set(['ज', 'झ', 'ञ']);
const VOICED_SHTU_NEXT: ReadonlySet<string> = new Set(['ड', 'ढ', 'ण']);

const CHHATVA_FIRST_CONSONANT: Readonly<Record<string, string>> = {
  'त': 'च', 'थ': 'च', 'द': 'च', 'ध': 'च',
  'क': 'क', 'ख': 'क', 'ग': 'क', 'घ': 'क',
  'च': 'च', 'छ': 'च', 'ज': 'च', 'झ': 'च',
  'ट': 'ट', 'ठ': 'ट', 'ड': 'ट', 'ढ': 'ट',
  'प': 'प', 'फ': 'प', 'ब': 'प', 'भ': 'प',
};

/**
 * वर्ण-विच्छेद सरणी को O(k) में शुद्ध NFC देवनागरी शब्द/संहिता में संयोजित करता है।
 */
export function composeDevanagari(phonemes: readonly string[]): string {
  const out: string[] = [];

  for (let i = 0; i < phonemes.length; i++) {
    const ph = phonemes[i];
    if (ph === undefined) continue;

    if (CONSONANTS.has(ph)) {
      const next = phonemes[i + 1];
      if (next === 'अ') {
        out.push(ph);
        i++;
      } else if (next !== undefined && SVARA_TO_MATRA[next] !== undefined) {
        out.push(ph, SVARA_TO_MATRA[next] ?? '');
        i++;
      } else {
        out.push(ph, VIRAMA);
      }
    } else {
      out.push(ph);
    }
  }

  return normalizePaninianScript(out.join('')).text;
}

/**
 * पाणिनीय नियम-ID के आधार पर पद-युग्म का सटीक सन्धि-सुझाव निर्मित करता है — O(k)।
 */
export function suggestSandhiCorrection(
  ruleId: string,
  prev: WordToken,
  next: WordToken
): string | undefined {
  const prevStem = prev.phonemes.slice(0, -1);
  const nextTail = next.phonemes.slice(1);
  const v1 = prev.lastPhoneme;
  const v2 = next.firstPhoneme;

  switch (ruleId) {
    // --- अच्-सन्धि ---
    case 'AC_SAVARNA_DIRGHA': {
      const dirgha = DIRGHA_MAP[v1];
      if (!dirgha) return undefined;
      return composeDevanagari([...prevStem, dirgha, ...nextTail]);
    }
    case 'AC_PARARUPA':
      return composeDevanagari([...prevStem, ...next.phonemes]);
    case 'AC_GUNA': {
      if (v2 === 'इ' || v2 === 'ई') {
        return composeDevanagari([...prevStem, 'ए', ...nextTail]);
      }
      if (v2 === 'उ' || v2 === 'ऊ') {
        return composeDevanagari([...prevStem, 'ओ', ...nextTail]);
      }
      if (v2 === 'ऋ' || v2 === 'ॠ') {
        return composeDevanagari([...prevStem, 'अ', 'र', ...nextTail]);
      }
      if (v2 === 'ऌ') {
        return composeDevanagari([...prevStem, 'अ', 'ल', ...nextTail]);
      }
      return undefined;
    }
    case 'AC_VRDDHI': {
      if (v2 === 'ए' || v2 === 'ऐ') {
        return composeDevanagari([...prevStem, 'ऐ', ...nextTail]);
      }
      if (v2 === 'ओ' || v2 === 'औ') {
        return composeDevanagari([...prevStem, 'औ', ...nextTail]);
      }
      return undefined;
    }
    case 'AC_YAN': {
      const yan = YAN_MAP[v1];
      if (!yan) return undefined;
      return composeDevanagari([...prevStem, yan, ...next.phonemes]);
    }
    case 'AC_PURVARUPA':
      return composeDevanagari([...prev.phonemes, AVAGRAHA, ...nextTail]);
    case 'AC_AYADI': {
      const ayadi = AYADI_MAP[v1];
      if (!ayadi) return undefined;
      // लोपः शाकल्यस्य (8.3.19): य्/व् लोप के साथ स-अवकाश विवृति रूप प्राथमिक सुझाव
      return `${composeDevanagari([...prevStem, ayadi[0]])} ${next.surface}`;
    }

    // --- विसर्ग-सन्धि ---
    case 'VISARGA_SAH_LOPAH':
    case 'VISARGA_LOPA':
      return `${prev.surface.slice(0, -1)} ${next.surface}`;
    case 'VISARGA_UTVA': {
      const beforePre = prev.phonemes.slice(0, -2);
      if (v2 === 'अ') {
        return composeDevanagari([...beforePre, 'ओ', AVAGRAHA, ...nextTail]);
      }
      return `${composeDevanagari([...beforePre, 'ओ'])} ${next.surface}`;
    }
    case 'VISARGA_RO_RI': {
      const preV = prev.prevLastPhoneme;
      const lengthened = SHORT_TO_LONG_AN[preV];
      if (!lengthened) return undefined;
      const beforePre = prev.phonemes.slice(0, -2);
      return `${composeDevanagari([...beforePre, lengthened])} ${next.surface}`;
    }
    case 'VISARGA_RATVA':
      return composeDevanagari([...prevStem, 'र', ...next.phonemes]);
    case 'VISARGA_SATVA': {
      const sibilant =
        v2 === 'च' || v2 === 'छ'
          ? 'श'
          : v2 === 'ट' || v2 === 'ठ'
            ? 'ष'
            : 'स';
      return composeDevanagari([...prevStem, sibilant, ...next.phonemes]);
    }

    // --- हल्-सन्धि ---
    case 'HAL_TORLI':
      return v1 === 'न'
        ? composeDevanagari([...prevStem, CHANDRABINDU, 'ल', ...next.phonemes])
        : composeDevanagari([...prevStem, 'ल', ...next.phonemes]);
    case 'HAL_SHCHUTVA': {
      let shchu: string;
      if (v1 === 'स') shchu = 'श';
      else if (v1 === 'न') shchu = 'ञ';
      else shchu = VOICED_SHCHU_NEXT.has(v2) ? 'ज' : 'च';
      return composeDevanagari([...prevStem, shchu, ...next.phonemes]);
    }
    case 'HAL_SHTUTVA': {
      let shtu: string;
      if (v1 === 'स') shtu = 'ष';
      else if (v1 === 'न') shtu = 'ण';
      else shtu = VOICED_SHTU_NEXT.has(v2) ? 'ड' : 'ट';
      return composeDevanagari([...prevStem, shtu, ...next.phonemes]);
    }
    case 'HAL_NGAMUDAGAMA':
      return composeDevanagari([...prev.phonemes, v1, ...next.phonemes]);
    case 'HAL_CHHATVA_OPT': {
      const mapped = TAVARGA.has(v1) ? 'च' : CHHATVA_FIRST_CONSONANT[v1];
      if (!mapped) return undefined;
      return composeDevanagari([...prevStem, mapped, 'छ', ...nextTail]);
    }
    case 'HAL_JASHTVA': {
      const jash = JASHTVA_MAP[v1];
      if (!jash) return undefined;
      return composeDevanagari([...prevStem, jash, ...next.phonemes]);
    }
    case 'HAL_CHARTVA': {
      const char = CHARTVA_MAP[v1];
      if (!char) return undefined;
      return composeDevanagari([...prevStem, char, ...next.phonemes]);
    }
    case 'HAL_MO_ANUSVARA':
      return `${composeDevanagari([...prevStem, ANUSVARA])} ${next.surface}`;

    default:
      return undefined;
  }
}

/**
 * श्लोक पाठ में सटीक स्पैन की पुष्टि (stale-check) के बाद सुझाव लागू करता है।
 */
export function applyDefectSuggestion(
  verseText: string,
  span: TextSpan,
  expectedMatchedText: string,
  suggestedText: string
): string {
  if (
    span.start < 0 ||
    span.end < span.start ||
    span.end > verseText.length ||
    verseText.slice(span.start, span.end) !== expectedMatchedText
  ) {
    return verseText;
  }
  return verseText.slice(0, span.start) + suggestedText + verseText.slice(span.end);
}
