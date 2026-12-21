/**
 * First-principles Aṣṭādhyāyī Sandhi & Samāsa Synthesis Engine.
 *
 * Implements deterministic phonetic-level (अच्, हल्, विसर्ग, प्रगृह्य) Sandhi
 * and all 6 classical Samāsa derivations (अव्ययीभाव, तत्पुरुष, कर्मधारय, द्विगु,
 * द्वन्द्व, बहुव्रीहि) with Pāṇinian sūtra Prakriyā and category guards.
 */

import {
  ACH_SVARA,
  CONSONANTS,
  HASH,
  IK_SVARA,
  JHAL,
  KHAR,
  SAVARNA_GROUP,
  TAVARGA,
  decomposeDevanagari,
} from '@/lib/grammar/devanagariPhonology';
import { createPaninianMorpheme, normalizePaninianScript, type PaninianMorpheme } from '@/lib/panini/paniniCategoryGuards';
import { lookupPragrhyaStatus } from '@/lib/panini/paniniKnowledgeLink';
import { approximateLatinToDevanagari } from '@/lib/search/sanskritQueryNormalizer';
import { composeDevanagari, type PrakriyaDerivationStep } from '@/lib/panini/paniniSubantaEngine';

export type SandhiCategory = 'ACH' | 'HAL' | 'VISARGA' | 'PRAGRHYA' | 'NONE';

export interface SandhiSynthesisOptions {
  /** Internal pada boundary within a single compound (संहितैकपदे नित्या): forces अन्त्य ayādi instead of शाकल्य hiatus and enables internal विसर्ग→षत्व for दुः/निः. */
  readonly internalSamasa?: boolean;
}

export interface SandhiSynthesisResult {
  readonly word1: string;
  readonly word2: string;
  readonly joined: string;
  readonly variants: ReadonlyArray<string>;
  readonly category: SandhiCategory;
  readonly ruleId: string;
  readonly sutraRef: string;
  readonly sutraText: string;
  readonly explanation: string;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

const VIRAMA = '\u094D';
const ANUSVARA = '\u0902';
const VISARGA = '\u0903';
const CHANDRABINDU = '\u0901';
const AVAGRAHA = '\u093D';

const UPASARGAS_A_END: ReadonlySet<string> = new Set(['प्र', 'परा', 'अप', 'अव', 'उप']);
const PRAGRHYA_DUALS: ReadonlySet<string> = new Set([
  'हरी', 'कवी', 'मुनी', 'विष्णू', 'गुरू', 'भानू', 'लते', 'रमे', 'फले', 'अमी', 'अमू', 'एते', 'इमे', 'उभे', 'अहो',
]);
const REPHA_VISARGA_WORDS: ReadonlySet<string> = new Set(['पुनः', 'प्रातः', 'अन्तः', 'स्वः', 'अहः']);
const BHO_VISARGA_WORDS: ReadonlySet<string> = new Set(['भोः', 'भगोः', 'अघोः']);

const GUNA_RES: Readonly<Record<string, string>> = {
  इ: 'ए', ई: 'ए', उ: 'ओ', ऊ: 'ओ', ऋ: 'अर्', ॠ: 'अर्', ऌ: 'अल्',
};
const VRDDHI_RES: Readonly<Record<string, string>> = {
  ए: 'ऐ', ऐ: 'ऐ', ओ: 'औ', औ: 'औ',
};
const YAN_RES: Readonly<Record<string, string>> = {
  इ: 'य', ई: 'य', उ: 'व', ऊ: 'व', ऋ: 'र', ॠ: 'र', ऌ: 'ल',
};
const DIRGHA_RES: Readonly<Record<string, string>> = {
  अ: 'आ', आ: 'आ', इ: 'ई', ई: 'ई', उ: 'ऊ', ऊ: 'ऊ', ऋ: 'ॠ', ॠ: 'ॠ',
};
const AYADI_RES: Readonly<Record<string, readonly [string, string]>> = {
  ए: ['अ', 'य'], ऐ: ['आ', 'य'], ओ: ['अ', 'व'], औ: ['आ', 'व'],
};
const SHORT_TO_LONG: Readonly<Record<string, string>> = {
  अ: 'आ', इ: 'ई', उ: 'ऊ',
};
const JASH_MAP: Readonly<Record<string, string>> = {
  क: 'ग', ख: 'ग', ग: 'ग', घ: 'ग',
  च: 'ज', छ: 'ज', ज: 'ज', झ: 'ज',
  ट: 'ड', ठ: 'ड', ड: 'ड', ढ: 'ड',
  त: 'द', थ: 'द', द: 'द', ध: 'द',
  प: 'ब', फ: 'ब', ब: 'ब', भ: 'ब',
  श: 'ज', ष: 'ड', स: 'द',
};
const CHAR_MAP: Readonly<Record<string, string>> = {
  ग: 'क', घ: 'क', ज: 'च', झ: 'च', ड: 'ट', ढ: 'ट', द: 'त', ध: 'त', ब: 'प', भ: 'प',
};
const SHCHU_MAP: Readonly<Record<string, string>> = {
  त: 'च', थ: 'छ', द: 'ज', ध: 'झ', न: 'ञ', स: 'श',
};
const SHTU_MAP: Readonly<Record<string, string>> = {
  त: 'ट', थ: 'ठ', द: 'ड', ध: 'ढ', न: 'ण', स: 'ष',
};
const ANUNASIKA_MAP: Readonly<Record<string, string>> = {
  क: 'ङ', ख: 'ङ', ग: 'ङ', घ: 'ङ',
  च: 'ञ', छ: 'ञ', ज: 'ञ', झ: 'ञ',
  ट: 'ण', ठ: 'ण', ड: 'ण', ढ: 'ण',
  त: 'न', थ: 'न', द: 'न', ध: 'न',
  प: 'म', फ: 'म', ब: 'म', भ: 'म',
};
const PURVASAVARNA_HA: Readonly<Record<string, string>> = {
  क: 'घ', ख: 'घ', ग: 'घ', घ: 'घ',
  च: 'झ', छ: 'झ', ज: 'झ', झ: 'झ',
  ट: 'ढ', ठ: 'ढ', ड: 'ढ', ढ: 'ढ',
  त: 'ध', थ: 'ध', द: 'ध', ध: 'ध',
  प: 'भ', फ: 'भ', ब: 'भ', भ: 'भ',
};
const NASAL_SET: ReadonlySet<string> = new Set(['ङ', 'ञ', 'ण', 'न', 'म']);
const CHAVARGA_WITH_SHA: ReadonlySet<string> = new Set(['च', 'छ', 'ज', 'झ', 'ञ', 'श']);
const TAVARGA_WITH_SHA: ReadonlySet<string> = new Set(['ट', 'ठ', 'ड', 'ढ', 'ण', 'ष']);
const TAVARGA_RETRO_ONLY: ReadonlySet<string> = new Set(['ट', 'ठ', 'ड', 'ढ', 'ण']);
const CHHATVA_JHAY: ReadonlySet<string> = new Set([
  'क', 'ख', 'ग', 'घ',
  'च', 'छ', 'ज', 'झ',
  'ट', 'ठ', 'ड', 'ढ',
  'त', 'थ', 'द', 'ध',
  'प', 'फ', 'ब', 'भ',
]);
const AT_SECOND: ReadonlySet<string> = new Set([
  ...Array.from(ACH_SVARA),
  'ह', 'य', 'व', 'र',
]);
const KUPU_CONSONANTS: ReadonlySet<string> = new Set(['क', 'ख', 'प', 'फ']);
const NGAM_SET: ReadonlySet<string> = new Set(['ङ', 'ण', 'न']);
const VISARGA_IN_UPASARGAS: ReadonlySet<string> = new Set(['निः', 'दुः', 'आविः', 'बहिः', 'प्रादुः', 'चतुः', 'पुरः', 'नमः', 'तिरः']);

export function normalizeSanskritInputWord(raw: string): string {
  const clean = normalizePaninianScript(raw).text;
  if (!clean) return '';
  if (!/[\u0900-\u097F]/.test(clean) && /[A-Za-z]/.test(clean)) {
    return normalizePaninianScript(approximateLatinToDevanagari(clean)).text;
  }
  return clean;
}

/**
 * First-principles Aṣṭādhyāyī Sandhi Synthesizer covering Vowel, Consonant & Visarga Sandhi.
 */
export function synthesizeSandhi(
  rawWord1: string,
  rawWord2: string,
  options?: SandhiSynthesisOptions,
): SandhiSynthesisResult {
  const word1 = normalizeSanskritInputWord(rawWord1);
  const word2 = normalizeSanskritInputWord(rawWord2);
  if (!word1 || !word2) {
    return {
      word1,
      word2,
      joined: `${word1} ${word2}`.trim(),
      variants: [],
      category: 'NONE',
      ruleId: 'NONE',
      sutraRef: '',
      sutraText: '',
      explanation: 'सन्धि-निर्माणाय पूर्वोत्तरपदयोः प्रवेशः कर्तव्यः।',
      steps: [],
    };
  }

  const ph1 = decomposeDevanagari(word1);
  const ph2 = decomposeDevanagari(word2);
  const last1 = ph1[ph1.length - 1] ?? '';
  const first2 = ph2[0] ?? '';

  // 1. अच्-सन्धि (Vowel + Vowel)
  if (ACH_SVARA.has(last1) && ACH_SVARA.has(first2)) {
    // 1.0 प्रगृह्य (6.1.125 प्लुतप्रगृह्या अचि नित्यम्)
    if (!options?.internalSamasa && (PRAGRHYA_DUALS.has(word1) || lookupPragrhyaStatus(word1) === 'DUAL_PRAGRHYA')) {
      const joined = `${word1} ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'PRAGRHYA',
        ruleId: 'PRAGRHYA_HIATUS',
        sutraRef: '6.1.125',
        sutraText: 'प्लुतप्रगृह्या अचि नित्यम्',
        explanation: `'${word1}' द्विवचन/प्रगृह्य-संज्ञक (ईदूदेद्द्विवचनं प्रगृह्यम् 1.1.11) होने से अच् परे रहते प्रकृतिभाव सुरक्षित रहता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['1.1.11'] },
          { stage: joined, sutras: ['6.1.125'] },
        ],
      };
    }

    // 1.1 पररूप (6.1.94 एङि पररूपम्): अ-अन्त उपसर्ग + ए/ओ धातु
    if (UPASARGAS_A_END.has(word1) && (first2 === 'ए' || first2 === 'ओ')) {
      const joined = composeDevanagari([...ph1.slice(0, -1), ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_PARARUPA',
        sutraRef: '6.1.94',
        sutraText: 'एङि पररूपम्',
        explanation: `अवर्णान्त उपसर्ग '${word1}' के परे एङादि रूप '${word2}' आने पर पररूप एकादेश से '${joined}' सिद्ध होता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['1.4.59'] },
          { stage: joined, sutras: ['6.1.94'] },
        ],
      };
    }

    // 1.2 सवर्णदीर्घ (6.1.101 अकः सवर्णे दीर्घः)
    const g1 = SAVARNA_GROUP[last1];
    const g2 = SAVARNA_GROUP[first2];
    if (g1 !== undefined && g1 === g2) {
      const dirgha = DIRGHA_RES[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), dirgha, ...ph2.slice(1)]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_SAVARNA_DIRGHA',
        sutraRef: '6.1.101',
        sutraText: 'अकः सवर्णे दीर्घः',
        explanation: `समान अक् ('${last1}' + '${first2}') के संयोग से पूर्वपरयोः सवर्णदीर्घ '${dirgha}' एकादेश होकर '${joined}' बनता है।`,
        steps: [
          { stage: `${word1} (${last1}) + (${first2}) ${word2}`, sutras: ['1.1.9'] },
          { stage: joined, sutras: ['6.1.101'] },
        ],
      };
    }

    // 1.3 गुण (6.1.87 आद्गुणः + 1.1.51 उरण् रपरः)
    if ((last1 === 'अ' || last1 === 'आ') && IK_SVARA.has(first2)) {
      const guna = GUNA_RES[first2]!;
      const gunaPh = decomposeDevanagari(guna);
      const joined = composeDevanagari([...ph1.slice(0, -1), ...gunaPh, ...ph2.slice(1)]);
      const usesRapara = first2 === 'ऋ' || first2 === 'ॠ' || first2 === 'ऌ';
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_GUNA',
        sutraRef: '6.1.87',
        sutraText: 'आद्गुणः',
        explanation: `अ/आ ('${word1}') के परे इ/उ/ऋ/ऌ ('${first2}') आने पर गुण '${guna}' होकर '${joined}' बनता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['1.1.2'] },
          { stage: joined, sutras: usesRapara ? ['6.1.87', '1.1.51'] : ['6.1.87'] },
        ],
      };
    }

    // 1.4 वृद्धि (6.1.88 वृद्धिरेचि)
    if ((last1 === 'अ' || last1 === 'आ') && VRDDHI_RES[first2] !== undefined) {
      const vrd = VRDDHI_RES[first2]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), vrd, ...ph2.slice(1)]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_VRDDHI',
        sutraRef: '6.1.88',
        sutraText: 'वृद्धिरेचि',
        explanation: `अ/आ के परे एच् ('${first2}') आने पर वृद्धि '${vrd}' एकादेश होकर '${joined}' सिद्ध होता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['1.1.1'] },
          { stage: joined, sutras: ['6.1.88'] },
        ],
      };
    }

    // 1.5 यण् (6.1.77 इको यणचि)
    if (YAN_RES[last1] !== undefined) {
      const yan = YAN_RES[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), yan, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_YAN',
        sutraRef: '6.1.77',
        sutraText: 'इको यणचि',
        explanation: `असवर्ण अच् ('${first2}') परे होने से इक् ('${last1}') के स्थान पर यण् ('${yan}्') होकर '${joined}' बनता है।`,
        steps: [
          { stage: `${word1} (${last1} → ${yan}्) + ${word2}`, sutras: ['6.1.77'] },
          { stage: joined, sutras: ['6.1.77'] },
        ],
      };
    }

    // 1.6 पूर्वरूप (6.1.109 एङः पदान्तादति)
    if (!options?.internalSamasa && (last1 === 'ए' || last1 === 'ओ') && first2 === 'अ') {
      const joined = composeDevanagari([...ph1, AVAGRAHA, ...ph2.slice(1)]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'ACH',
        ruleId: 'AC_PURVARUPA',
        sutraRef: '6.1.109',
        sutraText: 'एङः पदान्तादति',
        explanation: `पदान्त '${last1}' के बाद ह्रस्व 'अ' आने पर पूर्वरूप एकादेश (अवग्रह 'ऽ') होकर '${joined}' रूप बनता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['6.1.109'] },
          { stage: joined, sutras: ['6.1.109'] },
        ],
      };
    }

    // 1.7 अयादि (6.1.78 एचोऽयवायावः) + optional शाकल्य लोप (8.3.19)
    if (AYADI_RES[last1] !== undefined) {
      const ay = AYADI_RES[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), ...ay, ...ph2]);
      const lopaVariant = !options?.internalSamasa ? `${composeDevanagari([...ph1.slice(0, -1), ay[0]])} ${word2}` : null;
      return {
        word1,
        word2,
        joined,
        variants: lopaVariant ? [lopaVariant] : [],
        category: 'ACH',
        ruleId: 'AC_AYADI',
        sutraRef: '6.1.78',
        sutraText: 'एचोऽयवायावः',
        explanation: `एच् ('${last1}') के परे अच् आने पर '${ay.join('')}्' आदेश से '${joined}' सिद्ध होता है${lopaVariant ? ` (वैकल्पिक लोपः शाकल्यस्य 8.3.19: '${lopaVariant}')` : ''}।`,
        steps: [
          { stage: `${word1} (${last1} → ${ay.join('')}्) + ${word2}`, sutras: ['6.1.78'] },
          { stage: joined, sutras: lopaVariant ? ['6.1.78', '8.3.19'] : ['6.1.78'] },
        ],
      };
    }
  }

  // 2. विसर्ग-सन्धि (Visarga at end of word1)
  if (last1 === VISARGA) {
    const preV = ph1[ph1.length - 2] ?? '';
    const beforePre = ph1.slice(0, -2);

    // 2.1 सः / एषः + व्यञ्जन (6.1.132 एतत्तदोः सुलोपोऽकोरनञ्समासे हलि)
    if ((word1 === 'सः' || word1 === 'एषः') && CONSONANTS.has(first2)) {
      const stem = word1.slice(0, -1);
      const joined = `${stem} ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'VISARGA',
        ruleId: 'VISARGA_SAH_LOPAH',
        sutraRef: '6.1.132',
        sutraText: 'एतत्तदोः सुलोपोऽकोरनञ्समासे हलि',
        explanation: `हल् ('${first2}') परे होने पर '${word1}' के सुप्-विसर्ग का लोप होकर '${joined}' बनता है।`,
        steps: [
          { stage: `${word1} + ${word2}`, sutras: ['6.1.132'] },
          { stage: joined, sutras: ['6.1.132'] },
        ],
      };
    }

    // 2.2 रो रि (8.3.14) + ढ्रलोपे पूर्वस्य दीर्घोऽणः (6.3.111)
    if (first2 === 'र') {
      const lengthened = SHORT_TO_LONG[preV] ?? preV;
      const newPrev = composeDevanagari([...beforePre, lengthened]);
      const isJoinedPrefix = Boolean(options?.internalSamasa || VISARGA_IN_UPASARGAS.has(word1));
      const joined = isJoinedPrefix ? `${newPrev}${word2}` : `${newPrev} ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'VISARGA',
        ruleId: 'VISARGA_RO_RI',
        sutraRef: '8.3.14',
        sutraText: 'रो रि / ढ्रलोपे पूर्वस्य दीर्घोऽणः',
        explanation: `रेफ ('र') परे होने पर पूर्व रु/रेफ का लोप (8.3.14) तथा अण् स्वर दीर्घ (6.3.111) होकर '${joined}' सिद्ध होता है।`,
        steps: [
          { stage: `${word1} (ः → र्) + ${word2}`, sutras: ['8.2.66'] },
          { stage: `${composeDevanagari([...beforePre, preV])} + ${word2}`, sutras: ['8.3.14'] },
          { stage: joined, sutras: ['6.3.111'] },
        ],
      };
    }

    // 2.3 आः + अश् -> आ (8.3.17 भोभगोअघोअपूर्वस्य योऽशि + 8.3.22 हलि सर्वेषाम्)
    if (preV === 'आ' && (ACH_SVARA.has(first2) || HASH.has(first2))) {
      const stem = word1.slice(0, -1);
      const joined = `${stem} ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'VISARGA',
        ruleId: 'VISARGA_AA_LOPA',
        sutraRef: '8.3.22',
        sutraText: 'भोभगोअघोअपूर्वस्य योऽशि / हलि सर्वेषाम्',
        explanation: `आकार-पूर्व विसर्ग के यकार-लोप के बाद '${joined}' रूप सिद्ध होता है।`,
        steps: [
          { stage: `${stem}य् + ${word2}`, sutras: ['8.2.66', '8.3.17'] },
          { stage: joined, sutras: ['8.3.19', '8.3.22'] },
        ],
      };
    }

    // 2.3.5 भोभगोअघोअपूर्वस्य योऽशि (8.3.17): भोः / भगोः / अघोः + अश् -> यकार लोप
    if (BHO_VISARGA_WORDS.has(word1) && (ACH_SVARA.has(first2) || HASH.has(first2))) {
      const stem = word1.slice(0, -1);
      const joined = `${stem} ${word2}`;
      const yVariant = `${stem}य् ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [yVariant],
        category: 'VISARGA',
        ruleId: 'VISARGA_LOPA',
        sutraRef: '8.3.17',
        sutraText: 'भोभगोअघोअपूर्वस्य योऽशि / लोपः शाकल्यस्य',
        explanation: `'${word1}' के परे अश् ('${first2}') होने पर यकार-लोप होकर '${joined}' रूप सिद्ध होता है।`,
        steps: [
          { stage: `${stem}य् + ${word2}`, sutras: ['8.2.66', '8.3.17'] },
          { stage: joined, sutras: ['8.3.19', '8.3.22'] },
        ],
      };
    }

    // 2.4 अः + अ -> ओऽ (6.1.113) & अः + हश् -> ओ (6.1.114) — पुनः/प्रातः आदि रु-अव्ययों को छोड़कर
    if (preV === 'अ' && !REPHA_VISARGA_WORDS.has(word1) && (first2 === 'अ' || HASH.has(first2))) {
      const isA = first2 === 'अ';
      const joined = isA
        ? composeDevanagari([...beforePre, 'ओ', AVAGRAHA, ...ph2.slice(1)])
        : `${composeDevanagari([...beforePre, 'ओ'])} ${word2}`;
      const samasaJoined = !isA && options?.internalSamasa ? `${composeDevanagari([...beforePre, 'ओ'])}${word2}` : joined;
      return {
        word1,
        word2,
        joined: samasaJoined,
        variants: [],
        category: 'VISARGA',
        ruleId: 'VISARGA_UTVA',
        sutraRef: isA ? '6.1.113' : '6.1.114',
        sutraText: isA ? 'अतो रोरप्लुतादप्लुते' : 'हशि च',
        explanation: isA
          ? `अकार के मध्य रुत्व→उत्व (6.1.113), गुण (6.1.87) एवं पूर्वरूप (6.1.109) से '${samasaJoined}' सिद्ध होता है।`
          : `हश् वर्ण ('${first2}') परे होने पर रुत्व→उत्व (6.1.114) + आद्गुणः (6.1.87) से '${samasaJoined}' बनता है।`,
        steps: [
          { stage: `${composeDevanagari([...beforePre, 'अ'])}र् + ${word2}`, sutras: ['8.2.66'] },
          { stage: `${composeDevanagari([...beforePre, 'अ'])}उ + ${word2}`, sutras: [isA ? '6.1.113' : '6.1.114'] },
          { stage: samasaJoined, sutras: isA ? ['6.1.87', '6.1.109'] : ['6.1.87'] },
        ],
      };
    }

    // 2.5 अन्य स्वर (अथवा पुनः/प्रातः आदि रु-अव्यय) + ः + अश् -> रेफ (8.2.66 ससजुषो रुः)
    if ((REPHA_VISARGA_WORDS.has(word1) || (preV !== 'अ' && preV !== 'आ')) && (ACH_SVARA.has(first2) || HASH.has(first2))) {
      const joined = composeDevanagari([...ph1.slice(0, -1), 'र', ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'VISARGA',
        ruleId: 'VISARGA_RATVA',
        sutraRef: '8.2.66',
        sutraText: 'ससजुषो रुः',
        explanation: `'${preV}'-पूर्व विसर्ग के पश्चात् अश् ('${first2}') आने पर रेफादेश ('र्') होकर '${joined}' बनता है।`,
        steps: [
          { stage: `${composeDevanagari([...ph1.slice(0, -1), 'र'])} + ${word2}`, sutras: ['8.2.66'] },
          { stage: joined, sutras: ['8.2.66'] },
        ],
      };
    }

    // 2.6 विसर्ग + खर् (8.3.34 विसर्जनीयस्य सः + श्चुत्व/ष्टुत्व/षत्व)
    if (KHAR.has(first2)) {
      if (CHAVARGA_WITH_SHA.has(first2)) {
        const joined = composeDevanagari([...ph1.slice(0, -1), 'श', ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'VISARGA',
          ruleId: 'VISARGA_SHATVA',
          sutraRef: '8.3.34',
          sutraText: 'विसर्जनीयस्य सः + स्तोः श्चुना श्चुः',
          explanation: `चवर्ग/शकार परे होने से विसर्ग को 'स्' (8.3.34) तथा श्चुत्व 'श्' (8.4.40) होकर '${joined}' सिद्ध होता है।`,
          steps: [
            { stage: `${composeDevanagari([...ph1.slice(0, -1), 'स'])} + ${word2}`, sutras: ['8.3.34'] },
            { stage: joined, sutras: ['8.4.40'] },
          ],
        };
      }
      if (TAVARGA_WITH_SHA.has(first2)) {
        const joined = composeDevanagari([...ph1.slice(0, -1), 'ष', ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'VISARGA',
          ruleId: 'VISARGA_SHATVA_RETRO',
          sutraRef: '8.3.34',
          sutraText: 'विसर्जनीयस्य सः + ष्टुना ष्टुः',
          explanation: `टवर्ग/षकार परे होने से विसर्ग को ष्टुत्व 'ष्' (8.4.41) होकर '${joined}' बनता है।`,
          steps: [
            { stage: `${composeDevanagari([...ph1.slice(0, -1), 'स'])} + ${word2}`, sutras: ['8.3.34'] },
            { stage: joined, sutras: ['8.4.41'] },
          ],
        };
      }
      if (first2 === 'त' || first2 === 'थ' || first2 === 'स') {
        const joined = composeDevanagari([...ph1.slice(0, -1), 'स', ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'VISARGA',
          ruleId: 'VISARGA_SATVA',
          sutraRef: '8.3.34',
          sutraText: 'विसर्जनीयस्य सः',
          explanation: `त/थ/स परे होने से विसर्ग को 'स्' (8.3.34) होकर '${joined}' सिद्ध होता है।`,
          steps: [{ stage: joined, sutras: ['8.3.34'] }],
        };
      }
      if (KUPU_CONSONANTS.has(first2) && (preV === 'इ' || preV === 'उ') && (options?.internalSamasa || VISARGA_IN_UPASARGAS.has(word1))) {
        const joined = composeDevanagari([...ph1.slice(0, -1), 'ष', ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'VISARGA',
          ruleId: 'VISARGA_IDUPADHASYA',
          sutraRef: '8.3.41',
          sutraText: 'इदुदुपधस्य चाप्रत्ययस्य',
          explanation: `इ/उ-उपध अप्रत्यय विसर्ग के परे क/ख/प/फ आने पर षत्व (8.3.41) से '${joined}' सिद्ध होता है।`,
          steps: [{ stage: joined, sutras: ['8.3.41'] }],
        };
      }
    }
  }

  // 3. हल्-सन्धि (Consonant + Phoneme)
  if (CONSONANTS.has(last1)) {
    // 3.1 मोऽनुस्वारः (8.3.23)
    if (last1 === 'म' && CONSONANTS.has(first2)) {
      const prefix = composeDevanagari([...ph1.slice(0, -1), ANUSVARA]);
      const joined = options?.internalSamasa ? `${prefix}${word2}` : `${prefix} ${word2}`;
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'HAL',
        ruleId: 'HAL_ANUSVARA',
        sutraRef: '8.3.23',
        sutraText: 'मोऽनुस्वारः',
        explanation: `पदान्त मकार के परे हल् ('${first2}') आने पर अनुस्वार (8.3.23) होकर '${joined}' बनता है।`,
        steps: [{ stage: joined, sutras: ['8.3.23'] }],
      };
    }

    // 3.2 तोर्लि (8.4.60)
    if (TAVARGA.has(last1) && first2 === 'ल') {
      const replacement = last1 === 'न' ? ['ल', CHANDRABINDU] : ['ल'];
      const joined = composeDevanagari([...ph1.slice(0, -1), ...replacement, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'HAL',
        ruleId: 'HAL_TORLI',
        sutraRef: '8.4.60',
        sutraText: 'तोर्लि',
        explanation: `तवर्ग ('${last1}्') के परे लकार आने पर परसवर्ण लकार आदेश होकर '${joined}' बनता है।`,
        steps: [{ stage: joined, sutras: ['8.4.60'] }],
      };
    }

    // 3.3 शश्छोऽटि (8.4.63): पदान्त झय् + श + अट् -> छ् विकल्प
    if (CHHATVA_JHAY.has(last1) && first2 === 'श' && AT_SECOND.has(ph2[1] ?? '')) {
      const lead = TAVARGA.has(last1) ? 'च' : last1;
      const chhaJoined = composeDevanagari([...ph1.slice(0, -1), lead, 'छ', ...ph2.slice(1)]);
      const shchuAlt = composeDevanagari([...ph1.slice(0, -1), lead, ...ph2]);
      return {
        word1,
        word2,
        joined: chhaJoined,
        variants: [shchuAlt],
        category: 'HAL',
        ruleId: 'HAL_CHHATVA',
        sutraRef: '8.4.63',
        sutraText: 'शश्छोऽटि',
        explanation: `झय् ('${last1}्') के परे अट्-परक शकार को विकल्प से छकार (8.4.63) होकर '${chhaJoined}' सिद्ध होता है।`,
        steps: [
          { stage: `${word1} + ${word2}${TAVARGA.has(last1) ? ' → श्चुत्व' : ''}`, sutras: TAVARGA.has(last1) ? ['8.4.40'] : ['8.2.39'] },
          { stage: chhaJoined, sutras: ['8.4.63'] },
        ],
      };
    }

    // 3.4 स्तोः श्चुना श्चुः (8.4.40)
    if (SHCHU_MAP[last1] !== undefined && CHAVARGA_WITH_SHA.has(first2)) {
      const isVoiced = first2 === 'ज' || first2 === 'झ' || first2 === 'ञ';
      const sub = isVoiced && (last1 === 'त' || last1 === 'द') ? 'ज' : SHCHU_MAP[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), sub, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'HAL',
        ruleId: 'HAL_SHCHUTVA',
        sutraRef: '8.4.40',
        sutraText: 'स्तोः श्चुना श्चुः',
        explanation: `सकार/तवर्ग का शकार/चवर्ग के योग से श्चुत्व होकर '${joined}' सिद्ध होता है।`,
        steps: [
          ...(isVoiced ? [{ stage: `झलां जशोऽन्ते`, sutras: ['8.2.39'] }] : []),
          { stage: joined, sutras: ['8.4.40'] },
        ],
      };
    }

    // 3.5 ष्टुना ष्टुः (8.4.41) — तोः षि (8.4.43) से तवर्ग + ष निषिद्ध
    if (
      SHTU_MAP[last1] !== undefined &&
      ((last1 === 'स' && TAVARGA_WITH_SHA.has(first2)) ||
        (TAVARGA.has(last1) && TAVARGA_RETRO_ONLY.has(first2)))
    ) {
      const isVoiced = first2 === 'ड' || first2 === 'ढ' || first2 === 'ण';
      const sub = isVoiced && (last1 === 'त' || last1 === 'द') ? 'ड' : SHTU_MAP[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), sub, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'HAL',
        ruleId: 'HAL_SHTUTVA',
        sutraRef: '8.4.41',
        sutraText: 'ष्टुना ष्टुः',
        explanation: `सकार/तवर्ग का षकार/टवर्ग के योग से ष्टुत्व होकर '${joined}' बनता है।`,
        steps: [{ stage: joined, sutras: ['8.4.41'] }],
      };
    }

    // 3.6 झयो होऽन्यतरस्याम् (8.4.62)
    if (PURVASAVARNA_HA[last1] !== undefined && first2 === 'ह') {
      const jash = JASH_MAP[last1]!;
      const haSub = PURVASAVARNA_HA[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), jash, haSub, ...ph2.slice(1)]);
      const jashAlt = composeDevanagari([...ph1.slice(0, -1), jash, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [jashAlt],
        category: 'HAL',
        ruleId: 'HAL_PURVASAVARNA',
        sutraRef: '8.4.62',
        sutraText: 'झयो होऽन्यतरस्याम्',
        explanation: `झय् के बाद 'ह्' को पूर्वसवर्ण चतुर्थ वर्ण ('${haSub}्') होकर '${joined}' (विकल्प से '${jashAlt}') बनता है।`,
        steps: [
          { stage: `${composeDevanagari([...ph1.slice(0, -1), jash])} + ${word2}`, sutras: ['8.2.39'] },
          { stage: joined, sutras: ['8.4.62'] },
        ],
      };
    }

    // 3.7 यरोऽनुनासिकेऽनुनासिको वा (8.4.45 + प्रत्यये भाषायां नित्यम् वा)
    if (ANUNASIKA_MAP[last1] !== undefined && NASAL_SET.has(first2)) {
      const nasal = ANUNASIKA_MAP[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), nasal, ...ph2]);
      const jashAlt = JASH_MAP[last1]
        ? composeDevanagari([...ph1.slice(0, -1), JASH_MAP[last1]!, ...ph2])
        : null;
      return {
        word1,
        word2,
        joined,
        variants: jashAlt && jashAlt !== joined ? [jashAlt] : [],
        category: 'HAL',
        ruleId: 'HAL_ANUNASIKA',
        sutraRef: '8.4.45',
        sutraText: 'यरोऽनुनासिकेऽनुनासिको वा',
        explanation: `अनुनासिक ('${first2}') परे होने से यर् वर्ण के स्थान पर अनुनासिक ('${nasal}्') होकर '${joined}' सिद्ध होता है।`,
        steps: [{ stage: joined, sutras: ['8.4.45'] }],
      };
    }

    // 3.8 ङमो ह्रस्वादाचि ङमुण्नित्यम् (8.3.32)
    if (!options?.internalSamasa && NGAM_SET.has(last1) && ACH_SVARA.has(first2)) {
      const preV = ph1[ph1.length - 2] ?? '';
      if (preV === 'अ' || preV === 'इ' || preV === 'उ' || preV === 'ऋ') {
        const joined = composeDevanagari([...ph1, last1, ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'HAL',
          ruleId: 'HAL_NGAMUT',
          sutraRef: '8.3.32',
          sutraText: 'ङमो ह्रस्वादाचि ङमुण्नित्यम्',
          explanation: `ह्रस्व स्वर के बाद पदान्त '${last1}्' का अच् परे होने से द्वित्व होकर '${joined}' सिद्ध होता है।`,
          steps: [{ stage: joined, sutras: ['8.3.32'] }],
        };
      }
    }

    // 3.9 खरि च (8.4.55)
    if (CHAR_MAP[last1] !== undefined && KHAR.has(first2)) {
      const ch = CHAR_MAP[last1]!;
      const joined = composeDevanagari([...ph1.slice(0, -1), ch, ...ph2]);
      return {
        word1,
        word2,
        joined,
        variants: [],
        category: 'HAL',
        ruleId: 'HAL_CHARTVA',
        sutraRef: '8.4.55',
        sutraText: 'खरि च',
        explanation: `खर् वर्ण ('${first2}') परे होने पर झल् को चर् ('${ch}्') होकर '${joined}' सिद्ध होता है।`,
        steps: [{ stage: joined, sutras: ['8.4.55'] }],
      };
    }

    // 3.10 झलां जशोऽन्ते (8.2.39)
    if (JHAL.has(last1) && JASH_MAP[last1] !== undefined && (ACH_SVARA.has(first2) || HASH.has(first2))) {
      const jash = JASH_MAP[last1]!;
      if (jash !== last1) {
        const joined = composeDevanagari([...ph1.slice(0, -1), jash, ...ph2]);
        return {
          word1,
          word2,
          joined,
          variants: [],
          category: 'HAL',
          ruleId: 'HAL_JASHTVA',
          sutraRef: '8.2.39',
          sutraText: 'झलां जशोऽन्ते',
          explanation: `पदान्त झल् ('${last1}्') के परे स्वर/हश् आने पर जश् ('${jash}्') होकर '${joined}' बनता है।`,
          steps: [{ stage: joined, sutras: ['8.2.39'] }],
        };
      }
    }
  }

  // Fallback for internal Samāsa direct agglutination vs external pada hiatus
  if (options?.internalSamasa) {
    const concatenated = composeDevanagari([...ph1, ...ph2]);
    return {
      word1,
      word2,
      joined: concatenated,
      variants: [],
      category: 'NONE',
      ruleId: 'SAMHITA_DIRECT_JOIN',
      sutraRef: '1.4.109',
      sutraText: 'परः सन्निकर्षः संहिता',
      explanation: `संहितैकपदे नित्या — पूर्वोत्तरपदयोः संयोगेन '${concatenated}' सिद्ध्यति।`,
      steps: [{ stage: concatenated, sutras: ['1.4.109'] }],
    };
  }

  return {
    word1,
    word2,
    joined: `${word1} ${word2}`,
    variants: [],
    category: 'NONE',
    ruleId: 'NO_SANDHI_REQUIRED',
    sutraRef: '6.1.125 / 8.3.19',
    sutraText: 'सन्धि-निषेध / विवृति',
    explanation: 'इन दोनों पदों के बीच अनिवार्य सन्धि-परिवर्तन अपेक्षित नहीं है (पृथक् पद-विन्यास मान्य है)।',
    steps: [],
  };
}

// =============================================================================
// First-Principles Aṣṭādhyāyī Samāsa Engine (समास-निर्माण-यन्त्रम्)
// =============================================================================

export type SamasaTypeId =
  | 'tatpurusha'
  | 'karmadharaya'
  | 'dvigu'
  | 'dvandva'
  | 'bahuvrihi'
  | 'avyayibhava';

export type SamasaSubTypeId = 'standard' | 'nanj' | 'itaretara' | 'samahara';

export interface SamasaTypeInfo {
  readonly id: SamasaTypeId;
  readonly sanskritName: string;
  readonly headingSutraId: string;
  readonly headingSutraText: string;
  readonly semanticFormula: string;
}

export const SAMASA_CATALOG: ReadonlyArray<SamasaTypeInfo> = [
  {
    id: 'tatpurusha',
    sanskritName: 'तत्पुरुषः',
    headingSutraId: '2.1.22',
    headingSutraText: 'तत्पुरुषः (उत्तरपदार्थप्रधानः)',
    semanticFormula: 'विभक्ति / नञ् / उपपद संबंध',
  },
  {
    id: 'karmadharaya',
    sanskritName: 'कर्मधारयः',
    headingSutraId: '2.1.57',
    headingSutraText: 'विशेषणं विशेष्येण बहुलम्',
    semanticFormula: 'विशेषण-विशेष्य / उपमान-उपमेय समानाधिकरण',
  },
  {
    id: 'dvigu',
    sanskritName: 'द्विगुः',
    headingSutraId: '2.1.52',
    headingSutraText: 'संख्यापूर्वो द्विगुः',
    semanticFormula: 'संख्या-पूर्व समाहार (2.4.1 एकवचनम्)',
  },
  {
    id: 'dvandva',
    sanskritName: 'द्वन्द्वः',
    headingSutraId: '2.2.29',
    headingSutraText: 'चार्थे द्वन्द्वः (उभयपदार्थप्रधानः)',
    semanticFormula: 'इतरेतर-द्वन्द्व / समाहार-द्वन्द्व',
  },
  {
    id: 'bahuvrihi',
    sanskritName: 'बहुव्रीहिः',
    headingSutraId: '2.2.24',
    headingSutraText: 'अनेकमन्यपदार्थे',
    semanticFormula: 'अन्यपदार्थप्रधान ("यस्य सः")',
  },
  {
    id: 'avyayibhava',
    sanskritName: 'अव्ययीभावः',
    headingSutraId: '2.1.6',
    headingSutraText: 'अव्ययं विभक्तिसमीप... (पूर्वपदार्थप्रधानः)',
    semanticFormula: 'पूर्व-अव्यय + नपुंसक अव्ययत्व (2.4.18)',
  },
];

export interface SamasaSynthesisInput {
  readonly samasaType: SamasaTypeId;
  readonly subType?: SamasaSubTypeId;
  readonly purvaInput: string;
  readonly uttaraInput: string;
  readonly vibhaktiHint?: '2' | '3' | '4' | '5' | '6' | '7';
}

export interface SamasaSynthesisResult {
  readonly samasaType: SamasaTypeInfo;
  readonly purvaStem: string;
  readonly uttaraStem: string;
  readonly baseStem: string;
  readonly samastaPada: string;
  readonly laukikaVigraha: string;
  readonly alaukikaVigraha: string;
  readonly outputMorpheme: PaninianMorpheme;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

const INFLECTED_STEM_OVERRIDE: Readonly<Record<string, string>> = {
  राज्ञः: 'राजन्', राज्ञा: 'राजन्', राज्ञे: 'राजन्', राज्ञि: 'राजन्',
  आत्मनः: 'आत्मन्', आत्मना: 'आत्मन्', आत्मने: 'आत्मन्', आत्मनि: 'आत्मन्',
  कर्मणः: 'कर्मन्', कर्मणा: 'कर्मन्', कर्मणे: 'कर्मन्', कर्मणि: 'कर्मन्', कर्म: 'कर्मन्',
  नाम्नः: 'नामन्', नाम्ना: 'नामन्', नाम्नि: 'नामन्',
  हस्तिनः: 'हस्तिन्', हस्तिना: 'हस्तिन्',
  पक्षिणः: 'पक्षिन्', पक्षिणा: 'पक्षिन्',
  विद्यायाः: 'विद्या', विद्याम्: 'विद्या', विद्यया: 'विद्या', विद्यायाम्: 'विद्या',
  नद्याः: 'नदी', नदीम्: 'नदी', नद्या: 'नदी', नद्याम्: 'नदी',
  गङ्गायाः: 'गङ्गा', गङ्गाम्: 'गङ्गा', गङ्गया: 'गङ्गा',
  सीतायाः: 'सीता', सीताम्: 'सीता', सीतया: 'सीता',
  रामात्: 'राम', रामाय: 'राम', रामस्य: 'राम', रामे: 'राम', रामः: 'राम', रामम्: 'राम',
  कृष्णस्य: 'कृष्ण', कृष्णम्: 'कृष्ण', कृष्णाय: 'कृष्ण', कृष्णे: 'कृष्ण', कृष्णः: 'कृष्ण',
  वाचा: 'वाक्', वाचः: 'वाक्', वाचि: 'वाक्',
  त्रयाणाम्: 'त्रि', पञ्चानाम्: 'पञ्च', चतुर्णाम्: 'चतुर्', सप्तानाम्: 'सप्त', अष्टानाम्: 'अष्ट', नवानां: 'नव', दशानाम्: 'दश',
  महा: 'महत्', महान्: 'महत्', महती: 'महत्', महत्: 'महत्',
  माता: 'मातृ', मातरम्: 'मातृ', पिता: 'पितृ', पितरम्: 'पितृ',
  सुन्दरी: 'सुन्दरी', कृष्णा: 'कृष्णा', पीतम्: 'पीत', नीलम्: 'नील', नीलः: 'नील',
};

const NA_LOPA_STEMS: ReadonlySet<string> = new Set([
  'राजन्', 'आत्मन्', 'कर्मन्', 'नामन्', 'ब्रह्मन्', 'हस्तिन्', 'पक्षिन्', 'धनिन्', 'स्वामिन्', 'मन्त्रिन्', 'योगिन्', 'विद्वस्',
]);

const PUMVADBHAVA_FEM_TO_MASC: Readonly<Record<string, string>> = {
  सुन्दरी: 'सुन्दर', कृष्णा: 'कृष्ण', श्वेता: 'श्वेत', पीता: 'पीत', नीला: 'नील', रक्ता: 'रक्त', शोभना: 'शोभन', नवा: 'नव', बृहती: 'बृहत्',
};

const SAMASANTA_TACH_ENDS: ReadonlySet<string> = new Set(['राजन्', 'अहन्', 'सखि']);
const DVANDVA_IKARA_R_STEM: ReadonlyMap<string, string> = new Map([['मातृ', 'माता']]);

function extractPratipadika(raw: string, preserveVisarga = false): string {
  const clean = normalizeSanskritInputWord(raw);
  if (!clean) return '';
  if (INFLECTED_STEM_OVERRIDE[clean]) return INFLECTED_STEM_OVERRIDE[clean]!;
  if (preserveVisarga && VISARGA_IN_UPASARGAS.has(clean)) return clean;

  // Strip common Sup endings if user entered inflected form
  const stripped = clean
    .replace(/(?:स्य|ायाः|ायाम्|ेभ्यः|ाभ्यः|ानाम्|ेषु|ासु|ेसु)$/, '')
    .replace(/(?:ात्|ाय|ेन|ेण)$/, '')
    .replace(/(?:ः|म्|ं)$/, '');
  if (stripped.length >= 2) return stripped;
  return clean;
}

function buildFinalPadanta(stem: string, samasaType: SamasaTypeId, subType: SamasaSubTypeId, purvaStem: string, uttaraStem: string): string {
  const ph = decomposeDevanagari(stem);
  const last = ph[ph.length - 1] ?? '';

  if (samasaType === 'avyayibhava') {
    if (last === 'अ' || last === 'आ') {
      return `${composeDevanagari([...ph.slice(0, -1), 'अ'])}म्`;
    }
    // 2.4.83 + 1.2.47 ह्रस्वो नपुंसके प्रातिपदिकस्य
    if (last === 'ई') return composeDevanagari([...ph.slice(0, -1), 'इ']);
    if (last === 'ऊ') return composeDevanagari([...ph.slice(0, -1), 'उ']);
    return stem;
  }

  if (samasaType === 'dvigu' || (samasaType === 'dvandva' && subType === 'samahara')) {
    if (stem.endsWith('नदी') || stem.endsWith('वटी') || last === 'ई') return stem;
    if (last === 'अ') return `${stem}म्`;
    return stem;
  }

  if (samasaType === 'dvandva') {
    // 2.2.29 इतरेतर-द्वन्द्व: ऋ-कारान्त मातापितरौ, आकारान्त -> ए (रमे), इ/उ -> दीर्घ, अकारान्त -> औ, अन् -> आनौ
    if (uttaraStem === 'पितृ' && purvaStem === 'मातृ') return `${stem.slice(0, -1)}रौ`;
    if (stem.endsWith('न्') && ph.length >= 3 && ph[ph.length - 2] === 'अ') {
      return `${composeDevanagari([...ph.slice(0, -2), 'आ', 'न', 'औ'])}`;
    }
    if (last === 'अ') return `${composeDevanagari([...ph.slice(0, -1), 'औ'])}`;
    if (last === 'आ') return `${composeDevanagari([...ph.slice(0, -1), 'ए'])}`;
    if (last === 'इ' || last === 'ई') return composeDevanagari([...ph.slice(0, -1), 'ई']);
    if (last === 'उ' || last === 'ऊ') return composeDevanagari([...ph.slice(0, -1), 'ऊ']);
    return `${stem}ः`;
  }

  // Tatpuruṣa / Karmadhāraya / Bahuvrīhi
  const neuterUttara = new Set(['उत्पल', 'फल', 'क्षेत्र', 'ज्ञान', 'बल', 'गृह', 'धन', 'वस्त्र', 'नगर', 'कमल', 'अन्न', 'रूप', 'मुख']);
  if (samasaType !== 'bahuvrihi' && neuterUttara.has(uttaraStem)) {
    return last === 'अ' ? `${stem}म्` : stem;
  }
  if (last === 'आ' || last === 'ई' || last === 'ऊ') {
    return stem;
  }
  if (last === 'ऋ') {
    return `${composeDevanagari([...ph.slice(0, -1), 'आ'])}`;
  }
  return `${stem}ः`;
}

/**
 * Synthesizes an Aṣṭādhyāyī-compliant Samāsa compound from pūrvapada + uttarapada.
 */
export function synthesizeSamasa(input: SamasaSynthesisInput): SamasaSynthesisResult {
  const samasaInfo = SAMASA_CATALOG.find((s) => s.id === input.samasaType) ?? SAMASA_CATALOG[0]!;
  const subType: SamasaSubTypeId = input.subType ?? 'standard';
  const rawPurva = normalizeSanskritInputWord(input.purvaInput);
  const rawUttara = normalizeSanskritInputWord(input.uttaraInput);

  const steps: PrakriyaDerivationStep[] = [];
  let purvaStem = extractPratipadika(rawPurva, input.samasaType === 'avyayibhava');
  let uttaraStem = extractPratipadika(rawUttara, false);

  steps.push({
    stage: `अलौकिक विग्रहः: (${purvaStem} + सुप्) + (${uttaraStem} + सुप्)`,
    sutras: [samasaInfo.headingSutraId, '2.1.1'],
  });

  // Step 2: प्रातिपदिक संज्ञा + सुपो लुक् (1.2.46, 2.4.71)
  steps.push({
    stage: `${purvaStem} + ${uttaraStem} (सुप्-लुक् · 1.2.46 / 2.4.71)`,
    sutras: ['1.2.46', '2.4.71'],
  });

  // Step 3: पूर्वपद विशेष कार्य (न-लोप, आन्महतः, पुंवद्भाव, नञ्-नुट्)
  const firstU = decomposeDevanagari(uttaraStem)[0] ?? '';

  if (input.samasaType === 'tatpurusha' && (subType === 'nanj' || purvaStem === 'न' || purvaStem === 'अन्')) {
    const startsVowel = ACH_SVARA.has(firstU);
    purvaStem = startsVowel ? 'अन्' : 'अ';
    steps.push({
      stage: startsVowel
        ? `नञ् → अ → अन् (${uttaraStem} अजादि — नलोपो नञः + तस्मान्नुडचि)`
        : `नञ् → अ (हलादि — नलोपो नञः)`,
      sutras: startsVowel ? ['2.2.6', '6.3.73', '6.3.74'] : ['2.2.6', '6.3.73'],
    });
  } else if (NA_LOPA_STEMS.has(purvaStem) || purvaStem.endsWith('न्')) {
    const pPh = decomposeDevanagari(purvaStem);
    if (purvaStem.endsWith('न्') && pPh.length >= 3 && pPh[pPh.length - 2] === 'अ') {
      purvaStem = composeDevanagari(pPh.slice(0, -1)); // राजन् -> राज / आत्मन् -> आत्म (अन् -> अ)
      steps.push({
        stage: `नलोपः प्रातिपदिकान्तस्य → ${purvaStem}`,
        sutras: ['8.2.7'],
      });
    } else if (purvaStem.endsWith('न्')) {
      purvaStem = composeDevanagari(pPh.slice(0, -1)); // हस्तिन्/शशिन् -> हस्ति/शशि
      steps.push({
        stage: `नलोपः प्रातिपदिकान्तस्य → ${purvaStem}`,
        sutras: ['8.2.7'],
      });
    }
  } else if (
    purvaStem === 'महत्' &&
    (input.samasaType === 'karmadharaya' || input.samasaType === 'bahuvrihi')
  ) {
    purvaStem = 'महा';
    steps.push({
      stage: `आन्महतः समानाधिकरणजातीययोः: महत् → महा`,
      sutras: ['6.3.46'],
    });
  } else if (
    (input.samasaType === 'karmadharaya' || input.samasaType === 'bahuvrihi') &&
    PUMVADBHAVA_FEM_TO_MASC[purvaStem]
  ) {
    const masc = PUMVADBHAVA_FEM_TO_MASC[purvaStem]!;
    steps.push({
      stage: `पुंवद्भावः: ${purvaStem} → ${masc}`,
      sutras: ['6.3.34'],
    });
    purvaStem = masc;
  } else if (input.samasaType === 'dvandva' && DVANDVA_IKARA_R_STEM.has(purvaStem)) {
    // 6.3.25 आनङ् ऋतो द्वन्द्वे: मातृ + पितृ -> मातापितरौ
    const mapped = DVANDVA_IKARA_R_STEM.get(purvaStem)!;
    purvaStem = mapped;
    steps.push({
      stage: `आनङ् ऋतो द्वन्द्वे → ${mapped}`,
      sutras: ['6.3.25'],
    });
  }

  // Step 4: समासान्त टच् (5.4.91: तत्पुरुष/कर्मधारय में महा + राजन् -> महाराज; द्वन्द्व में अप्रवृत्त)
  if (input.samasaType !== 'dvandva' && input.samasaType !== 'bahuvrihi' && SAMASANTA_TACH_ENDS.has(uttaraStem)) {
    const adjusted = uttaraStem === 'राजन्' ? 'राज' : uttaraStem === 'सखि' ? 'सख' : 'अह';
    steps.push({
      stage: `समासान्त टच् (5.4.91): ${uttaraStem} → ${adjusted}`,
      sutras: ['5.4.91'],
    });
    uttaraStem = adjusted;
  }

  // Step 5: आभ्यन्तर सन्धि (संहितैकपदे नित्या)
  const sandhiRes = synthesizeSandhi(purvaStem, uttaraStem, { internalSamasa: true });
  const baseStem = sandhiRes.joined;
  steps.push({
    stage: `संहिता-सन्धिः: ${purvaStem} + ${uttaraStem} → ${baseStem}`,
    sutras: sandhiRes.sutraRef ? [sandhiRes.sutraRef.split(' ')[0]!] : ['1.4.109'],
  });

  // Step 6: विभक्ति/लिङ्ग निर्धारण (2.4.26 परवल्लिङ्गम् / 2.4.18 अव्ययीभावः / 4.1.2 सुप्)
  const samastaPada = buildFinalPadanta(baseStem, input.samasaType, subType, purvaStem, uttaraStem);
  const endingSutra =
    input.samasaType === 'avyayibhava'
      ? '2.4.18'
      : input.samasaType === 'dvigu'
        ? '2.4.1'
        : input.samasaType === 'dvandva' && subType === 'samahara'
          ? '2.4.2'
          : '2.4.26';
  steps.push({
    stage: `समस्तपदम्: ${samastaPada}`,
    sutras: [endingSutra, '4.1.2'],
  });

  // Laukika Vigraha generator
  let laukikaVigraha: string;
  if (input.samasaType === 'dvandva') {
    laukikaVigraha =
      subType === 'samahara'
        ? `${rawPurva} च ${rawUttara} च (एतयोः समाहारः)`
        : `${rawPurva} च ${rawUttara} च`;
  } else if (input.samasaType === 'karmadharaya') {
    laukikaVigraha = `${rawPurva} च तत् ${rawUttara} (समानाधिकरणम्)`;
  } else if (input.samasaType === 'bahuvrihi') {
    laukikaVigraha = `${rawPurva} ${rawUttara} यस्य सः / यस्याः सा`;
  } else if (input.samasaType === 'dvigu') {
    laukikaVigraha = `${rawPurva} ${rawUttara} समाहारः`;
  } else if (input.samasaType === 'avyayibhava') {
    laukikaVigraha =
      purvaStem === 'उप'
        ? `${rawUttara}स्य समीपम्`
        : purvaStem === 'यथा'
          ? `${rawUttara}म् अनतिक्रम्य`
          : purvaStem === 'निः'
            ? `${rawUttara}णाम् अभावः`
            : `${rawPurva} + ${rawUttara} (अव्यय-वृत्तिः)`;
  } else if (subType === 'nanj') {
    laukikaVigraha = `न ${rawUttara}`;
  } else {
    const vibHint = input.vibhaktiHint ?? '6';
    const CASE_LABEL: Record<string, string> = {
      '2': '(द्वितीया)', '3': '(तृतीया)', '4': '(चतुर्थी)', '5': '(पञ्चमी)', '6': '(षष्ठी)', '7': '(सप्तमी)',
    };
    laukikaVigraha = `${rawPurva} ${CASE_LABEL[vibHint] ?? ''} ${rawUttara}`.trim();
  }

  const outputMorpheme = createPaninianMorpheme({
    surfaceNfc: samastaPada,
    baseKind: 'SAMASA_STEM',
    samjnaFlags: input.samasaType === 'avyayibhava' ? ['PRATIPADIKA', 'AVYAYA'] : ['PRATIPADIKA'],
    domain: 'PANINI_PRAKRIYA',
  });

  return {
    samasaType: samasaInfo,
    purvaStem,
    uttaraStem,
    baseStem,
    samastaPada,
    laukikaVigraha,
    alaukikaVigraha: `(${purvaStem} + सुप्) + (${uttaraStem} + सुप्)`,
    outputMorpheme,
    steps,
  };
}
