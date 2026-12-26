


/**
 * First-principles, Sūtra-driven Pāṇinian Dhātu (Tiṅanta & Kṛdanta) Synthesis & Learning Machine.
 *
 * Enables learners and scholars to conjugate ANY Sanskrit dhātu root across all 10 Gaṇas,
 * 5 core Lakāras (लट्, लोट्, लङ्, विधिलिङ्, लृट्), Kartari / Karmaṇi / Ṇic voices, and Kṛdanta
 * forms with step-by-step Aṣṭādhyāyī sūtra Prakriyā derivations.
 */

import {
  ACH_SVARA,
  CONSONANTS,
  KHAR,
  NATVA_ALLOWED_INTERVENING,
  decomposeDevanagari,
} from '@/lib/grammar/devanagariPhonology';
import { composeDevanagari, type PrakriyaDerivationStep } from '@/lib/panini/paniniSubantaEngine';
import { synthesizeSandhi } from '@/lib/panini/paniniSandhiSamasaEngine';
import {
  createPaninianMorpheme,
  normalizePaninianScript,
  repairDhatuSurfaceHalant,
  validateMorphologicalAttachment,
  type BaseEntityKind,
  type PaninianMorpheme,
  type PratyayaKind,
} from '@/lib/panini/paniniCategoryGuards';

export type DhatuGanaCode = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10';
export type DhatuSynthPada = 'P' | 'A';
export type DhatuSynthVoice = 'kartari' | 'karmani' | 'nich_kartari' | 'san_kartari' | 'yang_karmani' | 'yangluk_kartari';
export type DhatuSynthLakaraId = 'lat' | 'lot' | 'lang' | 'vidhiling' | 'lrut' | 'lut' | 'lrung' | 'ashirling' | 'lit';

export interface DhatuGanaLesson {
  readonly code: DhatuGanaCode;
  readonly sanskritName: string;
  readonly translitName: string;
  readonly vikarana: string;
  readonly sutraId: string;
  readonly sutraText: string;
  readonly ruleSummary: string;
  readonly sampleRoots: ReadonlyArray<{ readonly root: string; readonly meaning: string; readonly pada: DhatuSynthPada }>;
}

export interface DhatuSynthCell {
  readonly purushaIndex: number; // 0=प्रथम, 1=मध्यम, 2=उत्तम
  readonly vachanaIndex: number; // 0=एक, 1=द्वि, 2=बहु
  readonly surface: string;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

export interface DhatuSynthLakaraTable {
  readonly id: DhatuSynthLakaraId;
  readonly label: string;
  readonly english: string;
  readonly sutraRef: string;
  readonly rows: ReadonlyArray<readonly [DhatuSynthCell, DhatuSynthCell, DhatuSynthCell]>;
}

export interface DhatuKrdantaItem {
  readonly pratyaya: string;
  readonly sutraId: string;
  readonly form: string;
  readonly role: string;
}

export interface GeneratedDhatuParadigm {
  readonly root: string;
  readonly gana: DhatuGanaLesson;
  readonly pada: DhatuSynthPada;
  readonly voice: DhatuSynthVoice;
  readonly angaDisplay: string;
  readonly lakaras: ReadonlyArray<DhatuSynthLakaraTable>;
  readonly krdantas: ReadonlyArray<DhatuKrdantaItem>;
  readonly extendedLakaras?: ReadonlyArray<DhatuSynthLakaraTable>;
  readonly extendedKrdantas?: ReadonlyArray<DhatuKrdantaItem>;
}

export const DHATU_GANA_CURRICULUM: ReadonlyArray<DhatuGanaLesson> = [
  {
    code: '01',
    sanskritName: 'भ्वादि',
    translitName: 'Bhvādi',
    vikarana: 'शप् (अ)',
    sutraId: '3.1.68',
    sutraText: 'कर्तरि शप्',
    ruleSummary: 'Inserts अ (शप्) and applies guṇa to final vowels (भू→भव्, नी→नय्) or short penultimate vowels (बुध्→बोध्).',
    sampleRoots: [
      { root: 'पठ्', meaning: 'to read, recite', pada: 'P' },
      { root: 'भू', meaning: 'to be, become', pada: 'P' },
      { root: 'वन्द्', meaning: 'to salute', pada: 'A' },
    ],
  },
  {
    code: '02',
    sanskritName: 'अदादि',
    translitName: 'Adādi',
    vikarana: 'शपो लुक् (∅)',
    sutraId: '2.4.72',
    sutraText: 'अदिप्रभृतिभ्यः शपः',
    ruleSummary: 'Elides शप् (लुक्) so Tiṅ endings attach directly to the root (याति, पाति).',
    sampleRoots: [
      { root: 'या', meaning: 'to go', pada: 'P' },
      { root: 'पा', meaning: 'to protect', pada: 'P' },
      { root: 'शी', meaning: 'to lie down (शेते)', pada: 'A' },
    ],
  },
  {
    code: '03',
    sanskritName: 'जुहोत्यादि',
    translitName: 'Juhotyādi',
    vikarana: 'श्लु + द्वित्व',
    sutraId: '2.4.75',
    sutraText: 'जुहोत्यादिभ्यः श्लुः',
    ruleSummary: 'Elides शप् with श्लु, triggering reduplication (अभ्यास) of the initial syllable (दा→ददाति, हु→जुहोति).',
    sampleRoots: [
      { root: 'दा', meaning: 'to give', pada: 'P' },
      { root: 'धा', meaning: 'to hold, place', pada: 'P' },
      { root: 'हु', meaning: 'to offer', pada: 'P' },
    ],
  },
  {
    code: '04',
    sanskritName: 'दिवादि',
    translitName: 'Divādi',
    vikarana: 'श्यन् (य)',
    sutraId: '3.1.69',
    sutraText: 'दिवादिभ्यः श्यन्',
    ruleSummary: 'Inserts य (श्यन्) before Tiṅ endings without guṇa of penultimate vowels (नृत्→नृत्यति, तुष्→तुष्यति).',
    sampleRoots: [
      { root: 'नृत्', meaning: 'to dance', pada: 'P' },
      { root: 'तुष्', meaning: 'to be pleased', pada: 'P' },
      { root: 'मन्', meaning: 'to think', pada: 'A' },
    ],
  },
  {
    code: '05',
    sanskritName: 'स्वादि',
    translitName: 'Svādi',
    vikarana: 'श्नु (नो / नु)',
    sutraId: '3.1.73',
    sutraText: 'स्वादिभ्यः श्नुः',
    ruleSummary: 'Inserts नु (श्नु), strengthening to नो in singular strong forms (सुनोति / सुनुतः / सुन्वन्ति).',
    sampleRoots: [
      { root: 'सु', meaning: 'to press', pada: 'P' },
      { root: 'आप्', meaning: 'to obtain', pada: 'P' },
      { root: 'शक्', meaning: 'to be able', pada: 'P' },
    ],
  },
  {
    code: '06',
    sanskritName: 'तुदादि',
    translitName: 'Tudādi',
    vikarana: 'श (अ)',
    sutraId: '3.1.77',
    sutraText: 'तुदादिभ्यः शः',
    ruleSummary: 'Inserts अ (श, which is ङिद्वत्/पितृवत्-blocking guṇa via 1.1.5), preserving लिख्→लिखति and तुद्→तुदति.',
    sampleRoots: [
      { root: 'तुद्', meaning: 'to strike', pada: 'P' },
      { root: 'लिख्', meaning: 'to write', pada: 'P' },
      { root: 'विश्', meaning: 'to enter', pada: 'P' },
    ],
  },
  {
    code: '07',
    sanskritName: 'रुधादि',
    translitName: 'Rudhādi',
    vikarana: 'श्नम् (न / न्)',
    sutraId: '3.1.78',
    sutraText: 'रुधादिभ्यः श्नम्',
    ruleSummary: 'Infixes न (strong) or न् (weak) directly before the root-final consonant (रुध्→रुणद्धि / रुन्धः).',
    sampleRoots: [
      { root: 'रुध्', meaning: 'to obstruct', pada: 'P' },
      { root: 'भिद्', meaning: 'to split', pada: 'P' },
      { root: 'युज्', meaning: 'to join', pada: 'P' },
    ],
  },
  {
    code: '08',
    sanskritName: 'तनादि',
    translitName: 'Tanādi',
    vikarana: 'उ (ओ / उ)',
    sutraId: '3.1.79',
    sutraText: 'तनादिकृञ्भ्य उः',
    ruleSummary: 'Inserts उ, strengthening to ओ in strong singular forms (तनोति / तनुतः / तन्वन्ति).',
    sampleRoots: [
      { root: 'तन्', meaning: 'to stretch', pada: 'P' },
      { root: 'मन्', meaning: 'to think (8th)', pada: 'A' },
      { root: 'सन्', meaning: 'to honor', pada: 'P' },
    ],
  },
  {
    code: '09',
    sanskritName: 'क्र्यादि',
    translitName: 'Kryādi',
    vikarana: 'श्ना (ना / नी / न्)',
    sutraId: '3.1.81',
    sutraText: 'क्र्यादिभ्यः श्ना',
    ruleSummary: 'Inserts ना in singular, नी before consonant weak endings, and न् before vowel endings (क्रीणाति / क्रीणीतः / क्रीणन्ति).',
    sampleRoots: [
      { root: 'क्री', meaning: 'to buy', pada: 'P' },
      { root: 'ज्ञा', meaning: 'to know (जानाति)', pada: 'P' },
      { root: 'पुष्', meaning: 'to nourish', pada: 'P' },
    ],
  },
  {
    code: '10',
    sanskritName: 'चुरादि',
    translitName: 'Curādi',
    vikarana: 'णिच् + शप् (अय)',
    sutraId: '3.1.25',
    sutraText: 'सत्यापपाशरूपवीणातूलश्लोकसेनालोमत्वचवर्मवर्णचूर्णचुरादिभ्यो णिच्',
    ruleSummary: 'Applies णिच् (इ → ए → अय्) with penultimate guṇa/vṛddhi plus शप् (चुर्→चोरयति, कथ्→कथयति).',
    sampleRoots: [
      { root: 'चुर्', meaning: 'to steal', pada: 'P' },
      { root: 'कथ्', meaning: 'to narrate', pada: 'P' },
      { root: 'चिन्त्', meaning: 'to reflect', pada: 'P' },
    ],
  },
];

const GANA_MAP: Readonly<Record<DhatuGanaCode, DhatuGanaLesson>> = Object.fromEntries(
  DHATU_GANA_CURRICULUM.map((g) => [g.code, g]),
) as Readonly<Record<DhatuGanaCode, DhatuGanaLesson>>;

const GUNA_MAP: Readonly<Record<string, string>> = {
  'इ': 'ए',
  'ई': 'ए',
  'उ': 'ओ',
  'ऊ': 'ओ',
  'ऋ': 'अर्',
  'ॠ': 'अर्',
};

const VRIDDHI_AUGMENT_MAP: Readonly<Record<string, string>> = {
  'अ': 'आ',
  'आ': 'आ',
  'इ': 'ऐ',
  'ई': 'ऐ',
  'उ': 'औ',
  'ऊ': 'औ',
  'ऋ': 'आर्',
  'ए': 'ऐ',
  'ओ': 'औ',
};

const AYADI_END: Readonly<Record<string, ReadonlyArray<string>>> = {
  'ए': ['अ', 'य'],
  'ऐ': ['आ', 'य'],
  'ओ': ['अ', 'व'],
  'औ': ['आ', 'व'],
};

const ASPIRATED_STOPS: ReadonlySet<string> = new Set(['ख', 'घ', 'छ', 'झ', 'ठ', 'ढ', 'थ', 'ध', 'फ', 'भ']);
const DEASPIRATE: Readonly<Record<string, string>> = {
  'ख': 'क', 'घ': 'ग', 'छ': 'च', 'झ': 'ज', 'ठ': 'ट', 'ढ': 'ड', 'थ': 'त', 'ध': 'द', 'फ': 'प', 'भ': 'ब',
};
const RETRO_STOP_TO_PLAIN: Readonly<Record<string, string>> = {
  'क': 'च', 'ख': 'च', 'ग': 'ज', 'घ': 'ज', 'ह': 'ज',
};
const SOFT_ASP_TO_D: Readonly<Record<string, string>> = {
  'ध': 'द', 'भ': 'ब', 'घ': 'ग',
};

const LATIN_TO_DEV_TOKENS: ReadonlyArray<readonly [string, string]> = [
  ['ksh', 'क्ष'], ['kṣ', 'क्ष'], ['jñ', 'ज्ञ'], ['chh', 'छ'],
  ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'],
  ['ṭh', 'ठ'], ['ḍh', 'ढ'], ['th', 'थ'], ['dh', 'ध'],
  ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['ś', 'श'], ['ṣ', 'ष'],
  ['ṅ', 'ङ'], ['ñ', 'ञ'], ['ṭ', 'ट'], ['ḍ', 'ड'], ['ṇ', 'ण'],
  ['k', 'क'], ['g', 'ग'], ['c', 'च'], ['j', 'ज'],
  ['t', 'त'], ['d', 'द'], ['n', 'न'],
  ['p', 'प'], ['b', 'ब'], ['m', 'म'],
  ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['ḷ', 'ळ'], ['v', 'व'], ['w', 'व'],
  ['s', 'स'], ['h', 'ह'],
];

const LATIN_VOWELS: ReadonlyArray<readonly [string, string, string]> = [
  ['aa', 'आ', 'ा'], ['ā', 'आ', 'ा'],
  ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'],
  ['ii', 'ई', 'ी'], ['ī', 'ई', 'ी'],
  ['uu', 'ऊ', 'ू'], ['ū', 'ऊ', 'ू'],
  ['ṛ', 'ऋ', 'ृ'], ['ri', 'ऋ', 'ृ'],
  ['e', 'ए', 'े'], ['o', 'ओ', 'ो'],
  ['a', 'अ', ''], ['i', 'इ', 'ि'], ['u', 'उ', 'ु'],
];

const SLP1_SIMPLE_MAP: Readonly<Record<string, string>> = {
  a: 'अ', A: 'आ', i: 'इ', I: 'ई', u: 'उ', U: 'ऊ', f: 'ऋ', F: 'ॠ', e: 'ए', E: 'ऐ', o: 'ओ', O: 'औ',
  k: 'क', K: 'ख', g: 'ग', G: 'घ', N: 'ङ',
  c: 'च', C: 'छ', j: 'ज', J: 'झ', Y: 'ञ',
  w: 'ट', W: 'ठ', q: 'ड', Q: 'ढ', R: 'ण',
  t: 'त', T: 'थ', d: 'द', D: 'ध', n: 'न',
  p: 'प', P: 'फ', b: 'ब', B: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व', S: 'श', z: 'ष', s: 'स', h: 'ह',
};

function slp1ToDevanagari(slp1: string): string {
  const ph: string[] = [];
  for (const ch of slp1) {
    const mapped = SLP1_SIMPLE_MAP[ch];
    if (mapped) ph.push(mapped);
  }
  return ph.length > 0 ? composeDevanagari(ph) : slp1;
}

function asciiOrIastToDevanagari(raw: string): string {
  // SLP1 triggers when uppercase SLP1 consonants/vowels appear (e.g. BU, paW, gam)
  if (/[A-Z]/.test(raw) && !/[āīūṛṭḍṇśṣñṅ]/.test(raw)) {
    return slp1ToDevanagari(raw);
  }
  const lower = raw.toLowerCase();
  let out = '';
  let i = 0;
  while (i < lower.length) {
    const cHit = LATIN_TO_DEV_TOKENS.find(([tok]) => lower.startsWith(tok, i));
    if (cHit) {
      out += cHit[1];
      i += cHit[0].length;
      const vHit = LATIN_VOWELS.find(([tok]) => lower.startsWith(tok, i));
      if (vHit) {
        out += vHit[2];
        i += vHit[0].length;
      } else {
        out += '्';
      }
      continue;
    }
    const vHit = LATIN_VOWELS.find(([tok]) => lower.startsWith(tok, i));
    if (vHit) {
      out += vHit[1];
      i += vHit[0].length;
      continue;
    }
    i += 1;
  }
  return out || raw;
}

export interface ParsedDhatuAupadeshika {
  readonly normalizedRoot: string;
  readonly rawAupadeshika: string;
  readonly anubandhaFlags: ReadonlyArray<string>;
  readonly deletedIts: ReadonlyArray<string>;
}

const CURADI_MIT_ROOTS: ReadonlySet<string> = new Set([
  'कथ', 'कथ्', 'वर', 'वर्', 'गण', 'गण्', 'शठ', 'शठ्', 'श्वठ', 'श्वठ्',
  'पठ', 'पठ्', 'वठ', 'वठ्', 'रह', 'रह्', 'रङ्ग', 'रङ्ग्', 'स्तन', 'स्तन्',
  'गद', 'गद्', 'पत', 'पत्', 'पष', 'पष्', 'स्वर', 'स्वर्', 'कल', 'कल्',
  'चह', 'चह्', 'कृप', 'कृप्', 'श्रथ', 'श्रथ्', 'स्पृह', 'स्पृह्',
  'रच', 'रच्', 'मह', 'मह्',
]);

const GUPADI_AYA_ROOTS: ReadonlySet<string> = new Set([
  'गुप्', 'धूप्', 'विछ्', 'विच्छ्', 'पण्', 'पन्',
]);

const MUCADI_NUM_ROOTS: ReadonlySet<string> = new Set([
  'मुच्', 'लुप्', 'विद्', 'लिप्', 'सिच्', 'कृत्', 'खिद्', 'पिश्',
]);

const G06_SAMPRASARANA_STEMS: Readonly<Record<string, ReadonlyArray<string>>> = {
  प्रछ्: ['प', 'ऋ', 'च', 'छ'],
  प्रच्छ्: ['प', 'ऋ', 'च', 'छ'],
  व्रस्च्: ['व', 'ऋ', 'श', 'च'],
  व्रश्च्: ['व', 'ऋ', 'श', 'च'],
  भ्रस्ज्: ['भ', 'ऋ', 'ज', 'ज'],
  भ्रज्ज्: ['भ', 'ऋ', 'ज', 'ज'],
  व्यच्: ['व', 'इ', 'च'],
};

const ODIT_NISHTHA_DIRECT: ReadonlySet<string> = new Set([
  'लग्', 'लज्', 'विज्', 'ह', 'हा', 'प्याय्', 'वै',
]);

const ANIT_D_NISHTHA_DIRECT: ReadonlySet<string> = new Set([
  'भिद्', 'छिद्', 'खिद्', 'विद्', 'पद्', 'सद्', 'तुद्', 'नुद्', 'हद्', 'स्कन्द्',
]);

function insertNumBeforeFinalCons(ph: ReadonlyArray<string>): ReadonlyArray<string> {
  let lastVowelIdx = -1;
  for (let i = ph.length - 1; i >= 0; i -= 1) {
    if (ACH_SVARA.has(ph[i] ?? '')) {
      lastVowelIdx = i;
      break;
    }
  }
  if (lastVowelIdx < 0) return ph;
  const nextC = ph[lastVowelIdx + 1] ?? '';
  let nasal = 'न';
  if (/[कखगघङ]/.test(nextC)) nasal = 'ङ';
  else if (/[चछजझञ]/.test(nextC)) nasal = 'ञ';
  else if (/[टठडढण]/.test(nextC)) nasal = 'ण';
  else if (/[पफबभम]/.test(nextC)) nasal = 'म';
  else if (/[सशषह]/.test(nextC)) nasal = 'ं';
  return [...ph.slice(0, lastVowelIdx + 1), nasal, ...ph.slice(lastVowelIdx + 1)];
}

/**
 * Losslessly extracts Pāṇinian it-anubandha markers (1.3.2–1.3.9 + 1.1.62) from
 * Vidyut SLP1 aupadeśika strings (e.g. `skudi~\`, `o~lajI~\`, `mu\cx~^`, `10.0392 SaWa`)
 * OR Devanagari Dhātupāṭha strings BEFORE `normalizeDhatuRoot()` strips them.
 */
export function parseDhatuAupadeshika(
  rawAupadeshika: string,
  options?: { readonly code?: string; readonly ganaCode?: DhatuGanaCode },
): ParsedDhatuAupadeshika {
  const raw = rawAupadeshika.trim();
  const flags = new Set<string>();
  const deletedIts: string[] = [];
  const isLatinSlp1 = raw.length > 0 && !/[\u0900-\u097F]/.test(raw) && /[A-Za-z~\\^]/.test(raw);

  if (isLatinSlp1) {
    // Leading aupadeśika tags (1.3.5 + ओदित् 8.2.45)
    let core = raw;
    if (core.startsWith('o~')) {
      flags.add('odit');
      deletedIts.push('ओ~');
      core = core.slice(2);
    } else if (core.startsWith('qu')) {
      flags.add('qvit');
      deletedIts.push('डु');
      core = core.slice(2);
    } else if (core.startsWith('wu')) {
      flags.add('wvit');
      deletedIts.push('टु');
      core = core.slice(2);
    } else if (core.startsWith('Yi')) {
      flags.add('Yit');
      deletedIts.push('ञि');
      core = core.slice(2);
    }
    // Check anudātta `\` on root vowel (7.2.10 एकाच उपदेशेऽनुदात्तात् -> अनिट्)
    if (/[aAiIuUfFxXeEoO]\\/.test(core)) {
      flags.add('anit');
    }
    // Svara markers at end
    if (core.endsWith('\\')) {
      flags.add('anudattet');
      core = core.slice(0, -1);
    } else if (core.endsWith('^')) {
      flags.add('svaritet');
      core = core.slice(0, -1);
    }
    // Trailing इर् it (vārtika on 1.3.2): NOT idit! (च्युतिर् → च्युत्, भिदिर् → भिद्)
    let hasIrIt = false;
    if (core.endsWith('r') && core.length >= 3 && (core.endsWith('i~r') || core.endsWith('ir'))) {
      hasIrIt = true;
      deletedIts.push('इर्');
      core = core.slice(0, core.endsWith('i~r') ? -3 : -2);
    }
    // Trailing halantyam it-consonants (1.3.3)
    const lastCh = core[core.length - 1] ?? '';
    if (lastCh === 'N') {
      flags.add('nit');
      deletedIts.push('ङ्');
      core = core.slice(0, -1);
    } else if (lastCh === 'Y') {
      flags.add('Yit');
      deletedIts.push('ञ्');
      core = core.slice(0, -1);
    } else if (lastCh === 'k' && core.length >= 2) {
      flags.add('kit');
      deletedIts.push('क्');
      core = core.slice(0, -1);
    } else if (lastCh === 'p' && core.length >= 2) {
      flags.add('pit');
      deletedIts.push('प्');
      core = core.slice(0, -1);
    } else if (lastCh === 'n' && core.length >= 3) {
      flags.add('nit');
      deletedIts.push('न्');
      core = core.slice(0, -1);
    } else if (lastCh === 'z' && core.length >= 3) {
      flags.add('zit');
      deletedIts.push('ष्');
      core = core.slice(0, -1);
    }
    // Trailing nasalized vowel it (1.3.2 उपदेशेऽजनुनासिक इत्)
    if (!hasIrIt && core.endsWith('i~')) {
      flags.add('idit');
      deletedIts.push('इ~');
      core = core.slice(0, -2);
    } else if (core.endsWith('u~')) {
      flags.add('udit');
      deletedIts.push('उ~');
      core = core.slice(0, -2);
    } else if (core.endsWith('f~') || core.endsWith('F~')) {
      flags.add('fdit');
      deletedIts.push('ऋ~');
      core = core.slice(0, -2);
    } else if (core.endsWith('x~')) {
      flags.add('xdit');
      deletedIts.push('ऌ~');
      core = core.slice(0, -2);
    } else if (core.endsWith('I~')) {
      flags.add('Idit');
      deletedIts.push('ई~');
      core = core.slice(0, -2);
    } else if (core.endsWith('U~')) {
      flags.add('Udit');
      deletedIts.push('ऊ~');
      core = core.slice(0, -2);
    } else if (core.endsWith('a~')) {
      deletedIts.push('अ~');
      core = core.slice(0, -2);
    }
    // G10 mit (आकुस्मीय 10.0389–10.0410) vs non-mit homonyms (10.0041 SaWa~ -> शाठयति)
    if (options?.ganaCode === '10') {
      if (options.code && options.code >= '10.0389' && options.code <= '10.0410') {
        flags.add('mit');
      } else if (raw.includes('~')) {
        flags.add('non_mit');
      }
    }
    // Strip remaining internal `\`/`^`/`~` svara markers and convert pure SLP1 to Devanagari
    const cleanSlp = core.replace(/[\\^~]/g, '');
    const normalizedRoot = normalizeDhatuRootWithFlags(slp1ToDevanagari(cleanSlp), flags, true);
    return {
      normalizedRoot,
      rawAupadeshika: raw,
      anubandhaFlags: [...flags],
      deletedIts,
    };
  }

  // Devanagari path (direct callers without SLP1 raw form)
  const cleanDev = normalizePaninianScript(raw).text;
  const ph = decomposeDevanagari(cleanDev);
  const vowelCount = ph.filter((x) => ACH_SVARA.has(x)).length;
  if (
    vowelCount >= 2 &&
    ph.length >= 3 &&
    ph[ph.length - 1] === 'इ' &&
    CONSONANTS.has(ph[ph.length - 2] ?? '')
  ) {
    flags.add('idit');
    deletedIts.push('इ');
  } else if (
    vowelCount >= 2 &&
    ph.length >= 3 &&
    ph[ph.length - 1] === 'उ' &&
    CONSONANTS.has(ph[ph.length - 2] ?? '')
  ) {
    flags.add('udit');
    deletedIts.push('उ');
  } else if (
    vowelCount >= 2 &&
    ph.length >= 3 &&
    ph[ph.length - 1] === 'ऋ' &&
    CONSONANTS.has(ph[ph.length - 2] ?? '')
  ) {
    flags.add('fdit');
    deletedIts.push('ऋ');
  } else if (cleanDev.startsWith('ओ') && cleanDev.length >= 4 && !cleanDev.startsWith('ओख') && !cleanDev.startsWith('ओण')) {
    flags.add('odit');
    deletedIts.push('ओ');
  }
  const normalizedRoot = normalizeDhatuRootWithFlags(cleanDev, flags);
  if (options?.ganaCode === '10') {
    if (options.code && options.code >= '10.0389' && options.code <= '10.0410') {
      flags.add('mit');
    } else if (CURADI_MIT_ROOTS.has(normalizedRoot)) {
      flags.add('mit');
    }
  }
  return {
    normalizedRoot,
    rawAupadeshika: raw,
    anubandhaFlags: [...flags],
    deletedIts,
  };
}

function normalizeDhatuRootWithFlags(
  raw: string,
  flags: ReadonlySet<string>,
  fromStrippedSlp1 = false,
): string {
  // For idit roots whose final `i~` was stripped in SLP1, insert नुम् BEFORE 6.1.73 छे च (लाछ् → लाञ्छ्, not लाञ्च्छ्!)
  let pre = raw;
  if (fromStrippedSlp1 && flags.has('idit')) {
    const ph = decomposeDevanagari(pre);
    if (ph.length >= 2 && CONSONANTS.has(ph[ph.length - 1] ?? '')) {
      pre = composeDevanagari(insertNumBeforeFinalCons(ph));
    }
  }
  const base = normalizeDhatuRoot(pre);
  // Preserve radical initial ओ on ओखृ / ओणृ when not marked odit (o~)
  if (
    !flags.has('odit') &&
    (raw.startsWith('oK') || raw.startsWith('oR') || raw.startsWith('ओख') || raw.startsWith('ओण')) &&
    !base.startsWith('ओ')
  ) {
    return `ओ${base}`;
  }
  return base;
}

/**
 * Normalizes a user-typed dhātu root (Devanagari, IAST, or SLP1) into clean
 * Devanagari with proper halanta for consonant-ending roots, AND applies
 * fundamental Aupadeśika it-marker rules:
 *   - 1.3.2 उपदेशेऽजनुनासिक इत् + 1.3.9 तस्य लोपः (multi-syllable roots ending in ृ/ि)
 *   - 7.1.58 इदितो नुम् धातोः + 1.1.47 मिदचोऽन्त्यात्परः (nasal augment for इदित् roots)
 */
export function normalizeDhatuRoot(raw: string): string {
  let clean = normalizePaninianScript(raw).text;
  if (!clean) return 'पठ्';
  if (!/[\u0900-\u097F]/.test(clean) && /[A-Za-z]/.test(clean)) {
    clean = asciiOrIastToDevanagari(clean);
  }
  // 1.3.5 आदिर्ञिटुडवः + ओदित् (strip leading aupadeśika tags on multi-syllable Dhātupāṭha forms; preserve radical ओ on ओखृ/ओणृ)
  if (clean.length >= 3) {
    if (clean.startsWith('डु') || clean.startsWith('टु') || clean.startsWith('ञि')) {
      const rest = clean.slice(2);
      if (rest.length >= 1) clean = rest;
    } else if (
      clean.startsWith('ओ') &&
      clean.length >= 3 &&
      !clean.startsWith('ओख') &&
      !clean.startsWith('ओण')
    ) {
      clean = clean.slice(1);
    }
  }
  // 1.3.3 हलन्त्यम्: strip trailing consonant it-markers (ङ्, ञ्, ण्, क्, प्) on aupadeśika forms.
  // Radical root consonants on short stems (e.g. आप्, शक्, वप्, तप्, जप्, भण्) MUST be preserved;
  // strip इक्/इण् specifically (02.0042 / 02.0040, vowel-only root इ), and strip क्/प्/ण् when a
  // multi-char vowel-bearing stem precedes (e.g. दाप् → दा, ओहाक् → हा).
  if (clean.length >= 3) {
    if (clean.endsWith('ञ्') || clean.endsWith('ङ्') || clean === 'इक्' || clean === 'इण्') {
      clean = clean.slice(0, -2);
    } else if (clean.endsWith('क्') || clean.endsWith('प्') || clean.endsWith('ण्') || clean.endsWith('ष्')) {
      const stemCandidate = clean.slice(0, -2);
      const stemPh = decomposeDevanagari(stemCandidate);
      const stemLast = stemPh[stemPh.length - 1] ?? '';
      const stemVowels = stemPh.filter((x) => ACH_SVARA.has(x)).length;
      const isAupadeshikaStopIt =
        clean.endsWith('प्')
          ? stemLast === 'आ' || stemLast === 'ऐ'
          : clean.endsWith('ण्')
            ? stemLast === 'आ'
            : clean.endsWith('क्')
              ? stemLast === 'आ'
              : stemVowels >= 2 || stemLast === 'ई' || stemLast === 'ॠ';
      if (isAupadeshikaStopIt && clean.length >= 4 && ACH_SVARA.has(stemLast)) {
        clean = stemCandidate;
      }
    }
  }
  const ph = decomposeDevanagari(clean);
  const vowelCount = ph.filter((x) => ACH_SVARA.has(x)).length;

  let working: string[] = [...ph];

  // इर् इत् (vārtika on 1.3.2): trailing इर् (e.g. रुधिर् → रुध्, भिदिर् → भिद्, च्युतिर् → च्युत्)
  if (
    vowelCount >= 2 &&
    working.length >= 4 &&
    working[working.length - 2] === 'इ' &&
    working[working.length - 1] === 'र'
  ) {
    working = working.slice(0, -2);
  } else if (
    // 1.3.2 + 1.3.9: ऋदित् / ऌदित् / ईदित् / ऊदित् / ओदित् / एदित् / आदित् / उदित् markers
    vowelCount >= 2 &&
    working.length >= 3 &&
    (working[working.length - 1] === 'ऋ' ||
      working[working.length - 1] === 'ऌ' ||
      working[working.length - 1] === 'ई' ||
      working[working.length - 1] === 'ऊ' ||
      working[working.length - 1] === 'उ' ||
      working[working.length - 1] === 'ओ' ||
      working[working.length - 1] === 'ए' ||
      working[working.length - 1] === 'आ') &&
    CONSONANTS.has(working[working.length - 2] ?? '') &&
    !(clean === 'दरिद्रा' || clean === 'जागृ')
  ) {
    working = working.slice(0, -1);
  } else if (
    // 1.3.2 + 1.3.9 + 7.1.58: इदित् roots take नुम् after the last vowel (e.g. वदि → वन्द्, स्कुदि → स्कुन्द्)
    vowelCount >= 2 &&
    working.length >= 3 &&
    working[working.length - 1] === 'इ' &&
    CONSONANTS.has(working[working.length - 2] ?? '')
  ) {
    const stripped = working.slice(0, -1);
    let lastVowelIdx = -1;
    for (let i = stripped.length - 1; i >= 0; i -= 1) {
      if (ACH_SVARA.has(stripped[i] ?? '')) {
        lastVowelIdx = i;
        break;
      }
    }
    if (lastVowelIdx >= 0) {
      const nextC = stripped[lastVowelIdx + 1] ?? '';
      let nasal = 'न';
      if (/[कखगघङ]/.test(nextC)) nasal = 'ङ';
      else if (/[चछजझञ]/.test(nextC)) nasal = 'ञ';
      else if (/[टठडढण]/.test(nextC)) nasal = 'ण';
      else if (/[पफबभम]/.test(nextC)) nasal = 'म';
      working = [
        ...stripped.slice(0, lastVowelIdx + 1),
        nasal,
        ...stripped.slice(lastVowelIdx + 1),
      ];
    } else {
      working = stripped;
    }
  } else if (
    working.length >= 2 &&
    working[working.length - 1] === 'अ' &&
    CONSONANTS.has(working[working.length - 2] ?? '')
  ) {
    working = working.slice(0, -1);
  }

  // 6.1.64 धात्वादेः षः सः (initial retroflex ṣ → dental s, restoring dental cluster ष्ट→स्त, ष्ठ→स्थ, ष्ण→स्न)
  if (working[0] === 'ष') {
    working[0] = 'स';
    if (working[1] === 'ट') working[1] = 'त';
    else if (working[1] === 'ठ') working[1] = 'थ';
    else if (working[1] === 'ण') working[1] = 'न';
  }
  // 6.1.65 णो नः (initial retroflex ṇ → dental n)
  if (working[0] === 'ण') {
    working[0] = 'न';
  }
  // 8.2.77 हलि च (vowel lengthening before र्/व् + consonant, e.g. उर्द् → ऊर्द्, कुर्द् → कूर्द्)
  for (let i = 0; i + 2 < working.length; i += 1) {
    const v = working[i];
    const rv = working[i + 1];
    const c = working[i + 2];
    if ((rv === 'र' || rv === 'व') && c !== undefined && CONSONANTS.has(c)) {
      if (v === 'इ') working[i] = 'ई';
      else if (v === 'उ') working[i] = 'ऊ';
    }
  }
  // 8.4.58 अनुस्वारस्य ययि परसवर्णः · 8.3.24 नश्चापदान्तस्य झलि (न्स/न्श/न्ह → ंस/ंश/ंह) · 8.4.41 (द्ट→ट्ट)
  for (let i = 0; i + 1 < working.length; i += 1) {
    if (working[i] === 'न' && /[पफबभम]/.test(working[i + 1] ?? '')) {
      working[i] = 'म';
    } else if (working[i] === 'न' && /[टठडढण]/.test(working[i + 1] ?? '')) {
      working[i] = 'ण';
    } else if (working[i] === 'न' && /[चछजझञ]/.test(working[i + 1] ?? '')) {
      working[i] = 'ञ';
    } else if (working[i] === 'न' && /[कखगघङ]/.test(working[i + 1] ?? '')) {
      working[i] = 'ङ';
    } else if (working[i] === 'न' && /[सशषह]/.test(working[i + 1] ?? '')) {
      working[i] = 'ं';
    } else if (working[i] === 'द' && working[i + 1] === 'ट') {
      working[i] = 'ट';
    }
  }
  // 6.1.73 छे च + 8.4.40 स्तोः श्चुना श्चुः (V + छ → V + च्छ: म्लेछ→म्लेच्छ, लछ→लच्छ, उछ→उच्छ, ऋछ→ऋच्छ, मिछ→मिच्छ)
  for (let i = 1; i < working.length; i += 1) {
    if (working[i] === 'छ' && ACH_SVARA.has(working[i - 1] ?? '')) {
      working.splice(i, 0, 'च');
      i += 1;
    }
  }

  return composeDevanagari(working);
}

function applyRootNatva(word: string, rootPhonemeCount: number): { readonly text: string; readonly applied: boolean } {
  const ph = decomposeDevanagari(word);
  let trigger = false;
  let changed = false;
  const out = [...ph];

  for (let i = 0; i < ph.length; i += 1) {
    const ch = ph[i] ?? '';
    if (ch === 'र' || ch === 'ष' || ch === 'ऋ' || ch === 'ॠ') {
      trigger = true;
      continue;
    }
    if (i >= rootPhonemeCount && ch === 'न' && trigger) {
      const next = ph[i + 1];
      if (next !== undefined && (ACH_SVARA.has(next) || next === 'य' || next === 'व' || next === 'म' || next === 'न')) {
        out[i] = 'ण';
        changed = true;
        trigger = false;
        continue;
      }
    }
    if (trigger && !NATVA_ALLOWED_INTERVENING.has(ch) && ch !== '\u0902') {
      trigger = false;
    }
  }
  return { text: changed ? composeDevanagari(out) : word, applied: changed };
}

const SHAMADI_DIRGHA_ROOTS: ReadonlySet<string> = new Set(['शम्', 'तम्', 'दम्', 'श्रम्', 'भ्रम्', 'क्षम्', 'क्लम्', 'मद्']);
const RUDADI_SET_ROOTS: ReadonlySet<string> = new Set(['रुद्', 'स्वप्', 'श्वस्', 'अन्', 'जक्ष्']);

const SET_VOWEL_ROOTS: ReadonlySet<string> = new Set(['भू', 'पू', 'शी', 'डी', 'लू']);
const ANIT_CONSONANT_TUMUN: ReadonlySet<string> = new Set(['गम्', 'नम्', 'यम्', 'रम्', 'हन्', 'मन्', 'दृश्', 'वच्', 'भुज्', 'त्यज्', 'पच्', 'दह्', 'वस्', 'प्रच्छ्']);
const LRUT_SPECIAL_SET: ReadonlySet<string> = new Set(['गम्', 'कृ', 'हन्']);

// 7.3.77 / 7.3.78 Pāṇinian Sārvadhātuka stem substitutions for Bhvādi roots
const BHVADI_SHAP_STEM_SUBSTITUTION: Readonly<Record<string, readonly string[]>> = {
  स्था: ['त', 'इ', 'ष', 'ठ', 'अ'],
  पा: ['प', 'इ', 'ब', 'अ'],
  दा: ['य', 'अ', 'च', 'छ', 'अ'],
  गम्: ['ग', 'अ', 'च', 'छ', 'अ'],
  दृश्: ['प', 'अ', 'श', 'य', 'अ'],
};

const IRREG_KRDANTA_OVERRIDES: Readonly<Record<string, { readonly kta?: string; readonly ktva?: string; readonly tumunStem?: string }>> = {
  गम्: { kta: 'गतः', ktva: 'गत्वा', tumunStem: 'गन्' },
  नम्: { kta: 'नतः', ktva: 'नत्वा', tumunStem: 'नन्' },
  दा: { kta: 'दत्तः', ktva: 'दत्त्वा' },
  स्था: { kta: 'स्थितः', ktva: 'स्थित्वा' },
  पा: { kta: 'पीतः', ktva: 'पीत्वा' },
  दृश्: { kta: 'दृष्टः', ktva: 'दृष्ट्वा', tumunStem: 'द्रष्' },
  वच्: { kta: 'उक्तः', ktva: 'उक्त्वा', tumunStem: 'वक्' },
  भुज्: { kta: 'भुक्तः', ktva: 'भुक्त्वा', tumunStem: 'भोक्' },
  हन्: { kta: 'हतः', ktva: 'हत्वा', tumunStem: 'हन्' },
};

function applyGunaToEndOrLaghu(
  phonemes: ReadonlyArray<string>,
  allowLaghu: boolean,
  applyAyadi = true,
): {
  readonly ph: ReadonlyArray<string>;
  readonly applied: boolean;
} {
  const last = phonemes[phonemes.length - 1] ?? '';
  if (GUNA_MAP[last] !== undefined) {
    const guna = GUNA_MAP[last]!;
    const replaced = [...phonemes.slice(0, -1), ...decomposeDevanagari(guna)];
    const newLast = replaced[replaced.length - 1] ?? '';
    if (applyAyadi && AYADI_END[newLast] !== undefined) {
      return { ph: [...replaced.slice(0, -1), ...AYADI_END[newLast]!], applied: true };
    }
    return { ph: replaced, applied: true };
  }

  // 7.3.86 पुगन्तलघूपधस्य च — short penultimate इ/उ/ऋ before single final consonant (incl. vowel-initial 2-phoneme roots: इख्→एख्, उख्→ओख्, ऋज्→अर्ज्)
  if (allowLaghu && phonemes.length >= 2 && CONSONANTS.has(last)) {
    const penult = phonemes[phonemes.length - 2] ?? '';
    const beforePenult = phonemes.length >= 3 ? phonemes[phonemes.length - 3] : undefined;
    if (
      (penult === 'इ' || penult === 'उ' || penult === 'ऋ') &&
      (beforePenult === undefined || CONSONANTS.has(beforePenult))
    ) {
      const guna = GUNA_MAP[penult]!;
      return {
        ph: [...phonemes.slice(0, -2), ...decomposeDevanagari(guna), last],
        applied: true,
      };
    }
  }

  return { ph: phonemes, applied: false };
}

function applyVriddhiOrGunaForNich(
  phonemes: ReadonlyArray<string>,
  anubandhaFlags: ReadonlyArray<string> = [],
): ReadonlyArray<string> {
  const last = phonemes[phonemes.length - 1] ?? '';
  // Final vowel -> Vrddhi (7.2.115 अचो ञ्णिति) -> Ayadi
  if (last === 'इ' || last === 'ई') return [...phonemes.slice(0, -1), 'आ', 'य'];
  if (last === 'उ' || last === 'ऊ') return [...phonemes.slice(0, -1), 'आ', 'व'];
  if (last === 'ऋ' || last === 'ॠ') return [...phonemes.slice(0, -1), 'आ', 'र'];

  // Penultimate अ before single consonant -> आ (7.2.116 अत उपधायाः), EXCEPT mit / आकुस्मीय roots (6.4.92 मितां ह्रस्वः: कथयति, गणयति, रचयति)
  const isMit = anubandhaFlags.includes('mit');
  if (phonemes.length >= 3 && CONSONANTS.has(last)) {
    const penult = phonemes[phonemes.length - 2] ?? '';
    const before = phonemes[phonemes.length - 3] ?? '';
    if (CONSONANTS.has(before)) {
      if (penult === 'अ') {
        if (isMit) return phonemes;
        return [...phonemes.slice(0, -2), 'आ', last];
      }
      if (penult === 'इ' || penult === 'उ' || penult === 'ऋ') {
        return [...phonemes.slice(0, -2), ...decomposeDevanagari(GUNA_MAP[penult]!), last];
      }
    }
  }
  return phonemes;
}

function buildAbhyasaReduplication(rootPh: ReadonlyArray<string>): ReadonlyArray<string> {
  // Simple Pāṇinian अभ्यास (7.4.59 ह्रस्वः + 7.4.60 हलादिः शेषः + 8.4.54 अभ्यासचर्च)
  let c = '';
  let v = 'अ';
  for (let i = 0; i < rootPh.length; i += 1) {
    const ch = rootPh[i]!;
    if (!c && CONSONANTS.has(ch)) {
      c = ch;
    } else if (ACH_SVARA.has(ch)) {
      v = ch;
      break;
    }
  }
  if (!c) return [v === 'आ' ? 'अ' : v];
  const plainC = DEASPIRATE[c] ?? RETRO_STOP_TO_PLAIN[c] ?? c;
  const shortV = v === 'आ' ? 'अ' : v === 'ई' ? 'इ' : v === 'ऊ' ? 'उ' : v === 'ऋ' ? 'इ' : v;
  return [plainC, shortV];
}

function joinWithAOrAtAugment(stemPh: ReadonlyArray<string>): string {
  const first = stemPh[0] ?? '';
  if (ACH_SVARA.has(first) && VRIDDHI_AUGMENT_MAP[first] !== undefined) {
    // 6.4.72 आडजादीनाम् + 6.1.90 आटश्च
    const vrddhi = decomposeDevanagari(VRIDDHI_AUGMENT_MAP[first]!);
    return composeDevanagari([...vrddhi, ...stemPh.slice(1)]);
  }
  // 6.4.71 लुङ्लङ्लृङ्क्ष्वडुदात्तः
  return composeDevanagari(['अ', ...stemPh]);
}

function attachConsonantEnding(stemPh: ReadonlyArray<string>, suffix: string): string {
  const last = stemPh[stemPh.length - 1] ?? '';
  const sufPh = decomposeDevanagari(suffix);
  const suffFirst = sufPh[0] ?? '';
  // Word-final single consonant suffix (e.g. लङ् 3rd sg 'त्' on रुणध् -> अरुणत्, 8.4.56 / 8.2.39)
  if (suffix === 'त्' && CONSONANTS.has(last)) {
    if (ASPIRATED_STOPS.has(last)) {
      const plainVoiced = SOFT_ASP_TO_D[last] ?? DEASPIRATE[last] ?? last;
      const voiceless = CHAR_TO_PLAIN_VOICELESS[plainVoiced] ?? plainVoiced;
      return composeDevanagari([...stemPh.slice(0, -1), voiceless]);
    }
    return composeDevanagari([...stemPh.slice(0, -1), 'त']);
  }
  // 8.2.38 दधस्तथोश्च + 8.4.55 खरि च (दध् + तः → धत्तः, दध् + थः → धत्थः)
  if (
    last === 'ध' &&
    stemPh.length === 3 &&
    stemPh[0] === 'द' &&
    stemPh[1] === 'अ' &&
    sufPh.length >= 2 &&
    (suffFirst === 'त' || suffFirst === 'थ')
  ) {
    return composeDevanagari(['ध', 'अ', 'त', ...sufPh]);
  }
  // झषस्तथोर्धोऽधः (8.2.40): aspirated stop + त/थ (non-final) -> voiced d + ध (रुणध् + ति -> रुणद्धि)
  if (ASPIRATED_STOPS.has(last) && sufPh.length >= 2 && (suffFirst === 'त' || suffFirst === 'थ')) {
    const voicedBase = [...stemPh.slice(0, -1), SOFT_ASP_TO_D[last] ?? last];
    const voicedSuffix = suffix.replace(/^त/, 'ध').replace(/^थ/, 'ध');
    return composeDevanagari([...voicedBase, ...decomposeDevanagari(voicedSuffix)]);
  }
  // 8.2.36 व्रश्चभ्रस्जसृजमृजयजराजभ्राजच्छशां षः + 8.4.41 ष्टुना ष्टुः (मृज् + ति → मार्ष्टि; apavāda before 8.2.30 चोः कुः)
  if (last === 'ज' && stemPh[0] === 'म' && sufPh.length >= 2 && (suffFirst === 'त' || suffFirst === 'थ')) {
    const retroSuffix = suffix.replace(/^त/, 'ट').replace(/^थ/, 'ठ');
    return composeDevanagari([...stemPh.slice(0, -1), 'ष', ...decomposeDevanagari(retroSuffix)]);
  }
  // 8.2.30 चोः कुः (च्/ज् + त/थ → क्त/क्थ, e.g. रिणच्+ति → रिणक्ति; न्+ज् → ङ्क्: युन्क्ते→युङ्क्ते; ञ्+ज् → ङ्क्)
  if ((last === 'च' || last === 'ज') && sufPh.length >= 2 && (suffFirst === 'त' || suffFirst === 'थ')) {
    const pre = stemPh.slice(0, -1);
    if (pre.length > 0 && (pre[pre.length - 1] === 'ञ' || pre[pre.length - 1] === 'न')) {
      return composeDevanagari([...pre.slice(0, -1), 'ङ', 'क', ...sufPh]);
    }
    return composeDevanagari([...pre, 'क', ...sufPh]);
  }
  // 8.2.32 दादेर्धातोर्घः (दादि: stem starts with द, e.g. दोह्+ति → दोग्धि) vs 8.2.31 हो ढः + 8.2.40 + 8.3.13 + 6.3.111 (लिह्+ति → लेढि, तृणेह्+ति → तृणेढि)
  if (last === 'ह' && sufPh.length >= 2 && (suffFirst === 'त' || suffFirst === 'थ')) {
    const voicedSuffix = suffix.replace(/^त/, 'ध').replace(/^थ/, 'ध');
    if (stemPh[0] === 'द') {
      return composeDevanagari([...stemPh.slice(0, -1), 'ग', ...decomposeDevanagari(voicedSuffix)]);
    }
    // 8.2.31 हो ढः + 8.2.40 झषस्तथोर्धोऽधः + 8.4.41 ष्टुना ष्टुः (ध→ढ) + 8.3.13 ढो ढे लोपः
    const retroSuffix = voicedSuffix.replace(/^ध/, 'ढ');
    return composeDevanagari([...stemPh.slice(0, -1), ...decomposeDevanagari(retroSuffix)]);
  }
  // 8.4.41 ष्टुना ष्टुः (ष्/श् + त/थ → ष्ट/ष्ठ; ड् + त → ट्ट: द्वेष्टि, ईष्टे, कष्टे, वष्टि, ईट्टे)
  if ((last === 'ष' || last === 'श') && sufPh.length >= 2 && (suffFirst === 'त' || suffFirst === 'थ')) {
    const retroSuffix = suffix.replace(/^त/, 'ट').replace(/^थ/, 'ठ');
    return composeDevanagari([...stemPh.slice(0, -1), 'ष', ...decomposeDevanagari(retroSuffix)]);
  }
  if (last === 'ड' && sufPh.length >= 2 && suffFirst === 'त') {
    const retroSuffix = suffix.replace(/^त/, 'ट');
    return composeDevanagari([...stemPh.slice(0, -1), 'ट', ...decomposeDevanagari(retroSuffix)]);
  }
  // 8.4.55 खरि च (plain voiced stop + त/थ → voiceless stop, e.g. अद्+ति → अत्ति, भिनद्+ति → भिनत्ति)
  if ((last === 'द' || last === 'ब' || last === 'ग') && KHAR.has(suffFirst)) {
    const voiceless = CHAR_TO_PLAIN_VOICELESS[last] ?? last;
    return composeDevanagari([...stemPh.slice(0, -1), voiceless, ...sufPh]);
  }
  // खरि च (8.4.55): aspirated/voiced stop + खर् (स आदि) -> चर्त्व (रुणध् + सि -> रुणत्सि)
  if (ASPIRATED_STOPS.has(last) && KHAR.has(suffFirst)) {
    const plain = SOFT_ASP_TO_D[last] ?? DEASPIRATE[last] ?? last;
    const voiceless = CHAR_TO_PLAIN_VOICELESS[plain] ?? plain;
    return composeDevanagari([...stemPh.slice(0, -1), voiceless, ...sufPh]);
  }
  // 6.1.101 अकः सवर्णे दीर्घः / आ + अ -> आ (e.g. या + अन्ति -> यान्ति, पा + अन्ति -> पान्ति)
  if (last === 'आ' && suffFirst === 'अ') {
    return composeDevanagari([...stemPh, ...sufPh.slice(1)]);
  }
  // 8.4.58 अनुस्वारस्य ययि परसवर्णः (युन्क् -> युङ्क्, युन्ज् -> युञ्ज्)
  const joinedPh = [...stemPh, ...sufPh];
  for (let i = 0; i < joinedPh.length - 1; i += 1) {
    if (joinedPh[i] === 'न') {
      const nxt = joinedPh[i + 1] ?? '';
      if (nxt === 'क' || nxt === 'ख' || nxt === 'ग' || nxt === 'घ') {
        joinedPh[i] = 'ङ';
      } else if (nxt === 'च' || nxt === 'छ' || nxt === 'ज' || nxt === 'झ') {
        joinedPh[i] = 'ञ';
      }
    }
  }
  return composeDevanagari(joinedPh);
}

const CHAR_TO_PLAIN_VOICELESS: Readonly<Record<string, string>> = {
  ग: 'क',
  ज: 'च',
  ड: 'ट',
  द: 'त',
  ब: 'प',
};

function attachThematicSuffix(
  thematicStem: ReadonlyArray<string>,
  suffixPhonemes: ReadonlyArray<string>,
): string {
  // thematicStem ends in 'अ' (e.g. पठ, भव, नृत्य, लिख, चोरय)
  const last = thematicStem[thematicStem.length - 1] ?? '';
  const firstSuf = suffixPhonemes[0] ?? '';
  if (last === 'अ') {
    if (firstSuf === 'आ') {
      // 6.1.97 अतो गुणे (or 6.1.101 दीर्घ): पठ + आमि -> पठामि
      return composeDevanagari([...thematicStem.slice(0, -1), ...suffixPhonemes]);
    }
    if (firstSuf === 'ए' || firstSuf === 'इ') {
      // 6.1.87 आद्गुणः: पठ + एत् -> पठेत्, पठ + इते -> पठेते
      return composeDevanagari([...thematicStem.slice(0, -1), 'ए', ...suffixPhonemes.slice(1)]);
    }
    if (firstSuf === 'अ' && suffixPhonemes[1] === 'न' && suffixPhonemes[2] === 'त') {
      // 6.1.97 अतो गुणे: पठ + अन्ति -> पठन्ति
      return composeDevanagari([...thematicStem.slice(0, -1), ...suffixPhonemes]);
    }
  }
  return composeDevanagari([...thematicStem, ...suffixPhonemes]);
}

function conjugateThematic(
  rootDisplay: string,
  rootPhCount: number,
  stemBasePh: ReadonlyArray<string>,
  pada: DhatuSynthPada,
  vikaranaSutra: string,
  vikaranaName: string,
  extraSutras: ReadonlyArray<string>,
): ReadonlyArray<DhatuSynthLakaraTable> {
  const latEndingsP = ['ति', 'तः', 'न्ति', 'सि', 'थः', 'थ', 'आमि', 'आवः', 'आमः'] as const;
  const latEndingsA = ['ते', 'एते', 'न्ते', 'से', 'एथे', 'ध्वे', 'ए', 'आवहे', 'आमहे'] as const;

  const lotEndingsP = ['तु', 'ताम्', 'न्तु', '∅', 'तम्', 'त', 'आनि', 'आव', 'आम'] as const;
  const lotEndingsA = ['ताम्', 'एताम्', 'न्ताम्', 'स्व', 'एथाम्', 'ध्वम्', 'ऐ', 'आवहै', 'आमहै'] as const;

  const langEndingsP = ['त्', 'ताम्', 'न्', 'ः', 'तम्', 'त', 'अम्', 'आव', 'आम'] as const;
  const langEndingsA = ['त', 'एताम्', 'न्त', 'थाः', 'एथाम्', 'ध्वम्', 'ए', 'आवहि', 'आमहि'] as const;

  const vidhiEndingsP = ['एत्', 'एताम्', 'एयुः', 'एः', 'एतम्', 'एत', 'एयम्', 'एव', 'एम'] as const;
  const vidhiEndingsA = ['एत', 'एयाताम्', 'एरन्', 'एथाः', 'एयाथाम्', 'एध्वम्', 'एय', 'एवहि', 'एमहि'] as const;

  const buildRows = (
    endings: ReadonlyArray<string>,
    isLang: boolean,
    lakaraLabel: string,
    lakaraSutra: string,
    modeSutras: ReadonlyArray<string>,
  ): ReadonlyArray<readonly [DhatuSynthCell, DhatuSynthCell, DhatuSynthCell]> => {
    const cells: DhatuSynthCell[] = endings.map((end, idx) => {
      const pIdx = Math.floor(idx / 3);
      const vIdx = idx % 3;
      const baseWithAugment = isLang ? decomposeDevanagari(joinWithAOrAtAugment(stemBasePh)) : stemBasePh;
      let rawSurface: string;
      if (end === '∅') {
        // 7.1.35 तुह्योस्तातङ् + 6.4.105 अतो हेः (हे लुक्)
        rawSurface = composeDevanagari(baseWithAugment);
      } else if (end === 'ः') {
        rawSurface = `${composeDevanagari(baseWithAugment)}ः`;
      } else if (end === 'ए' && vIdx === 0 && pIdx === 2) {
        // उत्तम एकवचन आत्मनेपद (6.1.97 अतो गुणे): वन्द + ए -> वन्दे
        rawSurface = composeDevanagari([...baseWithAugment.slice(0, -1), 'ए']);
      } else if (end === 'ऐ') {
        rawSurface = composeDevanagari([...baseWithAugment.slice(0, -1), 'ऐ']);
      } else if (end.startsWith('ए')) {
        rawSurface = composeDevanagari([...baseWithAugment.slice(0, -1), ...decomposeDevanagari(end)]);
      } else if (end.startsWith('आ')) {
        rawSurface = composeDevanagari([...baseWithAugment.slice(0, -1), ...decomposeDevanagari(end)]);
      } else if (end === 'अम्') {
        rawSurface = `${composeDevanagari(baseWithAugment)}म्`;
      } else {
        rawSurface = attachThematicSuffix(baseWithAugment, decomposeDevanagari(end));
      }

      const nat = applyRootNatva(rawSurface, rootPhCount);
      const steps: PrakriyaDerivationStep[] = [
        { stage: `${rootDisplay} + ${lakaraLabel}`, sutras: ['3.4.78', lakaraSutra] },
        { stage: `${composeDevanagari(stemBasePh)} (${vikaranaName})`, sutras: [vikaranaSutra, ...extraSutras] },
        ...(isLang ? [{ stage: joinWithAOrAtAugment(stemBasePh), sutras: ['6.4.71'] }] : []),
        { stage: nat.text, sutras: [...modeSutras, ...(nat.applied ? ['8.4.2'] : [])] },
      ];
      return { purushaIndex: pIdx, vachanaIndex: vIdx, surface: nat.text, steps };
    });
    return [
      [cells[0]!, cells[1]!, cells[2]!],
      [cells[3]!, cells[4]!, cells[5]!],
      [cells[6]!, cells[7]!, cells[8]!],
    ];
  };

  return [
    {
      id: 'lat',
      label: 'लट्',
      english: 'Present',
      sutraRef: '3.2.123',
      rows: buildRows(pada === 'P' ? latEndingsP : latEndingsA, false, 'लट्', '3.2.123', ['3.4.78']),
    },
    {
      id: 'lot',
      label: 'लोट्',
      english: 'Imperative',
      sutraRef: '3.3.162',
      rows: buildRows(pada === 'P' ? lotEndingsP : lotEndingsA, false, 'लोट्', '3.3.162', ['3.4.85']),
    },
    {
      id: 'lang',
      label: 'लङ्',
      english: 'Imperfect Past',
      sutraRef: '3.2.111',
      rows: buildRows(pada === 'P' ? langEndingsP : langEndingsA, true, 'लङ्', '3.2.111', ['3.4.100']),
    },
    {
      id: 'vidhiling',
      label: 'विधिलिङ्',
      english: 'Potential / Optative',
      sutraRef: '3.3.161',
      rows: buildRows(pada === 'P' ? vidhiEndingsP : vidhiEndingsA, false, 'विधिलिङ्', '3.3.161', ['3.4.103']),
    },
  ];
}

function buildLrutTable(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  pada: DhatuSynthPada,
  voice: DhatuSynthVoice,
): DhatuSynthLakaraTable {
  // 3.1.33 स्यतासी लृलुटोः + 7.2.35 आर्धधातुकस्येड्वलादेः + 7.3.84 गुणः
  let baseForSya: ReadonlyArray<string>;
  let extraSutras: string[] = ['3.1.33', '7.3.84'];

  if (voice === 'nich_kartari') {
    const nichBase = applyVriddhiOrGunaForNich(rootPh);
    baseForSya = [...nichBase, 'अ', 'य', 'इ', 'ष', 'य', 'अ'];
    extraSutras = ['3.1.26', '7.2.35', '8.3.59'];
  } else {
    const lastRootPh = rootPh[rootPh.length - 1] ?? '';
    const isConsRoot = CONSONANTS.has(lastRootPh);
    const isVowelSet = SET_VOWEL_ROOTS.has(rootDisplay);
    const needsIt =
      isVowelSet ||
      LRUT_SPECIAL_SET.has(rootDisplay) ||
      (isConsRoot && !ANIT_CONSONANT_TUMUN.has(rootDisplay));

    if (lastRootPh === 'आ') {
      baseForSya = [...rootPh, 'स', 'य', 'अ'];
    } else if (needsIt) {
      const gunAyadi = applyGunaToEndOrLaghu(rootPh, true, true);
      baseForSya = [...gunAyadi.ph, 'इ', 'ष', 'य', 'अ'];
      extraSutras.push('7.2.35', '8.3.59');
    } else {
      // अनिट् vowel roots (नी->नेष्यति, जि->जेष्यति, श्रु->श्रोष्यति) keep pure guṇa + ष्य (8.3.59)
      const pureGun = applyGunaToEndOrLaghu(rootPh, true, false);
      const gunLast = pureGun.ph[pureGun.ph.length - 1] ?? '';
      const sib = gunLast === 'ए' || gunLast === 'ओ' ? 'ष' : 'स';
      baseForSya = [...pureGun.ph, sib, 'य', 'अ'];
      if (sib === 'ष') extraSutras.push('8.3.59');
    }
  }

  const latEndingsP = ['ति', 'तः', 'न्ति', 'सि', 'थः', 'थ', 'आमि', 'आवः', 'आमः'] as const;
  const latEndingsA = ['ते', 'एते', 'न्ते', 'से', 'एथे', 'ध्वे', 'ए', 'आवहे', 'आमहे'] as const;
  const endings = voice === 'karmani' || pada === 'A' ? latEndingsA : latEndingsP;

  const cells: DhatuSynthCell[] = endings.map((end, idx) => {
    const pIdx = Math.floor(idx / 3);
    const vIdx = idx % 3;
    let rawSurface: string;
    if (end === 'ए' && vIdx === 0 && pIdx === 2) {
      rawSurface = composeDevanagari([...baseForSya.slice(0, -1), 'ए']);
    } else if (end.startsWith('ए')) {
      rawSurface = composeDevanagari([...baseForSya.slice(0, -1), ...decomposeDevanagari(end)]);
    } else if (end.startsWith('आ')) {
      rawSurface = composeDevanagari([...baseForSya.slice(0, -1), ...decomposeDevanagari(end)]);
    } else {
      rawSurface = attachThematicSuffix(baseForSya, decomposeDevanagari(end));
    }
    return {
      purushaIndex: pIdx,
      vachanaIndex: vIdx,
      surface: rawSurface,
      steps: [
        { stage: `${rootDisplay} + लृट्`, sutras: ['3.3.13'] },
        { stage: `${composeDevanagari(baseForSya)}`, sutras: extraSutras },
        { stage: rawSurface, sutras: ['3.4.78'] },
      ],
    };
  });

  return {
    id: 'lrut',
    label: 'लृट्',
    english: 'Simple Future',
    sutraRef: '3.3.13',
    rows: [
      [cells[0]!, cells[1]!, cells[2]!],
      [cells[3]!, cells[4]!, cells[5]!],
      [cells[6]!, cells[7]!, cells[8]!],
    ],
  };
}

function applySuffixShatva(word: string): string {
  // 8.3.59 आदेशप्रत्यययोः: प्रत्यय-सकार becomes षकार immediately after इ/उ/ए/ओ vowels (e.g., करोसि->करोषि, कुरुषे)
  return word.replace(/([िीुूृेो]|ै|ौ)(स)([िुूेाै]?[ःव]?\u0902?)$/u, '$1ष$3');
}

function buildAthematicTableSet(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  gana: DhatuGanaLesson,
  pada: DhatuSynthPada,
): ReadonlyArray<DhatuSynthLakaraTable> {
  // Computes strong (गुणे/दीर्घे), consonant-weak, pre-vocalic, and special bases for Gaṇas 2, 3, 5, 7, 8, 9
  let strongBase: ReadonlyArray<string> = rootPh;
  let weakBase: ReadonlyArray<string> = rootPh;
  let prevVowelWeakBase: ReadonlyArray<string> = rootPh;
  let prevVMLopaBase: ReadonlyArray<string> | null = null;
  let preYaBase: ReadonlyArray<string> | null = null;
  const extraSutras: string[] = [gana.sutraId];

  if (gana.code === '02') {
    const last = rootPh[rootPh.length - 1] ?? '';
    // 7.2.76 रुदादिभ्यः सार्वधातुके (इडागम before consonant endings: रोदिति, स्वपिति, श्वसिति, अनिति, जक्षिति)
    if (RUDADI_SET_ROOTS.has(rootDisplay)) {
      const gun = applyGunaToEndOrLaghu(rootPh, true, false);
      strongBase = [...gun.ph, 'इ'];
      weakBase = rootPh;
      prevVowelWeakBase = rootPh;
      extraSutras.push('7.2.76');
    } else if (last === 'उ' && rootPh.length <= 4 && rootDisplay !== 'ऊर्णु') {
      // 7.3.89 उतो वृद्धिर्लुकि हलि (यु→यौति, णु→नौति, क्षु→क्षौति, क्ष्णु→क्ष्णौति, स्नु→स्नौति, द्यु→द्यौति, सु→सौति, कु→कौति)
      strongBase = [...rootPh.slice(0, -1), 'औ'];
      weakBase = rootPh;
      prevVowelWeakBase = rootPh;
      extraSutras.push('7.3.89');
    } else if (rootDisplay === 'मृज्' || rootDisplay === 'मृजू') {
      // 7.2.114 मृजेर्वृद्धिः (मृज् → मार्ज् before sārvadhātuka pit endings)
      strongBase = ['म', 'आ', 'र', 'ज'];
      weakBase = ['म', 'आ', 'र', 'ज'];
      prevVowelWeakBase = rootPh;
      extraSutras.push('7.2.114', '8.2.36');
    } else if (rootDisplay === 'शी' || rootDisplay === 'शीङ्') {
      // 7.4.21 शीङः सार्वधातुके गुणः (शी → शे; before vowel endings 6.1.78 एचोऽयवायावः → शय्, e.g. शयाते)
      strongBase = ['श', 'ए'];
      weakBase = ['श', 'ए'];
      prevVowelWeakBase = ['श', 'अ', 'य'];
      extraSutras.push('7.4.21');
    } else {
      const gun = applyGunaToEndOrLaghu(rootPh, true, false);
      strongBase = gun.ph;
      weakBase = rootPh;
      prevVowelWeakBase = rootPh;
    }
  } else if (gana.code === '03') {
    const abhyasa = buildAbhyasaReduplication(rootPh);
    const last = rootPh[rootPh.length - 1] ?? '';
    // 7.4.75/76 निजादीनां गुणः (निज्→नेनेक्ति, विज्→वेवेक्ति, विष्→वेवेष्टि) & भृ/पॄ/मा/हा/गा इत्वम्
    let effAbhyasa: ReadonlyArray<string> = abhyasa;
    if (rootDisplay === 'निज्' || rootDisplay === 'विज्' || rootDisplay === 'विष्') {
      effAbhyasa = [...abhyasa.slice(0, -1), 'ए'];
      extraSutras.push('7.4.75');
    } else if (rootDisplay === 'पॄ' || rootDisplay === 'मा' || rootDisplay === 'हा' || rootDisplay === 'गा') {
      effAbhyasa = [abhyasa[0] ?? 'प', 'इ'];
      extraSutras.push('7.4.76');
    } else if (rootDisplay === 'घृ' || rootDisplay === 'हृ' || rootDisplay === 'सृ') {
      effAbhyasa = [rootDisplay === 'घृ' ? 'ज' : abhyasa[0] ?? 'ह', 'अ'];
    } else if (rootDisplay === 'ऋ') {
      effAbhyasa = ['इ', 'य'];
    }
    const baseForGuna = last === 'ॠ' ? [...rootPh.slice(0, -1), 'ऋ'] : rootPh;
    strongBase = [...effAbhyasa, ...applyGunaToEndOrLaghu(baseForGuna, true, false).ph];
    weakBase =
      rootDisplay === 'दा' || rootDisplay === 'धा'
        ? [...effAbhyasa, ...rootPh.slice(0, -1)]
        : last === 'आ' || rootDisplay === 'हा' || rootDisplay === 'मा'
          ? [...effAbhyasa, ...rootPh.slice(0, -1), 'ई']
          : [...effAbhyasa, ...rootPh];
    prevVowelWeakBase =
      last === 'आ'
        ? [...effAbhyasa, ...rootPh.slice(0, -1)]
        : last === 'उ'
          ? [...effAbhyasa, ...rootPh.slice(0, -1), 'व']
          : [...effAbhyasa, ...rootPh];
    extraSutras.push('6.1.10');
  } else if (gana.code === '05') {
    strongBase = [...rootPh, 'न', 'ओ'];
    weakBase = [...rootPh, 'न', 'उ'];
    const last = rootPh[rootPh.length - 1] ?? '';
    prevVowelWeakBase = CONSONANTS.has(last) ? [...rootPh, 'न', 'उ', 'व'] : [...rootPh, 'न', 'व'];
  } else if (gana.code === '07') {
    const last = rootPh[rootPh.length - 1] ?? '';
    if (CONSONANTS.has(last)) {
      // 6.4.24 अनिदितां हल उपधायाः क्ङिति (drop existing penultimate nasal before श्नम् infix: भन्ज्→भनक्ति, हिंस्→हिनस्ति, उन्द्→उनत्ति, इन्ध्→इन्द्धे)
      let base07: string[] = [...rootPh];
      if (base07.length >= 3) {
        const pen = base07[base07.length - 2] ?? '';
        if (pen === 'न' || pen === 'म' || pen === 'ञ' || pen === 'ं') {
          base07 = [...base07.slice(0, -2), base07[base07.length - 1]!];
        }
      }
      const fin = base07[base07.length - 1]!;
      // 7.3.92 तृणह इम्: तृह् takes इम्-augment inside श्नम् before consonant-initial sārvadhātuka (तृणह् + इम् → तृणेह् → तृणेढि)
      const isTrh = fin === 'ह' && base07[0] === 'त' && base07[1] === 'ऋ';
      if (isTrh) extraSutras.push('7.3.92', '8.2.31');
      strongBase = isTrh
        ? [...base07.slice(0, -1), 'न', 'ए', fin]
        : [...base07.slice(0, -1), 'न', 'अ', fin];
      weakBase = [...base07.slice(0, -1), 'न', fin];
      prevVowelWeakBase = weakBase;
    }
  } else if (gana.code === '08') {
    const last = rootPh[rootPh.length - 1] ?? '';
    if (last === 'ऋ') {
      // कृ -> 7.3.84 गुण (कर् + ओ = करो), 6.4.110 अत उत् सार्वधातुके (कुर् + उ = कुरु), 6.4.108/109 (कुर् before व्/म्/य्)
      const baseC = rootPh.slice(0, -1);
      strongBase = [...baseC, 'अ', 'र', 'ओ'];
      weakBase = [...baseC, 'उ', 'र', 'उ'];
      prevVowelWeakBase = [...baseC, 'उ', 'र', 'व'];
      prevVMLopaBase = [...baseC, 'उ', 'र'];
      preYaBase = [...baseC, 'उ', 'र'];
      extraSutras.push('7.3.84', '6.4.110');
    } else {
      strongBase = [...rootPh, 'ओ'];
      weakBase = [...rootPh, 'उ'];
      prevVowelWeakBase = [...rootPh, 'व'];
    }
  } else if (gana.code === '09') {
    // 7.3.79 ज्ञेर्जः (ज्ञा→जा) · 6.1.16 संप्रसारणम् (ग्रह्→गृह्, ज्या→जि) · 7.3.80 प्वादीनां ह्रस्वः (पू/लू/धू/कॄ/पॄ/री/ली...) · 6.4.24 अनिदितां हल उपधायाः क्ङिति (बन्ध्→बध्, स्तन्भ्→स्तभ्)
    let rootNine: string[] = [...rootPh];
    if (rootDisplay === 'ज्ञा') {
      rootNine = ['ज', 'आ'];
      extraSutras.push('7.3.79');
    } else if (rootDisplay === 'ग्रह्' || rootDisplay === 'ग्रह') {
      rootNine = ['ग', 'ऋ', 'ह'];
      extraSutras.push('6.1.16');
    } else if (rootDisplay === 'ज्या') {
      rootNine = ['ज', 'इ'];
      extraSutras.push('6.1.16');
    } else {
      const rLast = rootNine[rootNine.length - 1] ?? '';
      // 7.3.80 प्वादीनां ह्रस्वः: shorten pvādi long vowels (पू, लू, धू, री, ली, व्ली, ब्ली, प्ली, and non-exception ॠ)
      // Preserves non-shortening G09 roots (मीञ्→मीनाति, क्नूञ्→क्नूनाति, द्रूञ्→द्रूणाति, व्री→व्रीणाति, भ्री→भ्रीणाति, क्री/प्री/श्री/क्षी).
      const PVADI_LONG_KEEP: ReadonlySet<string> = new Set([
        'क्री', 'प्री', 'श्री', 'क्षी', 'मी', 'व्री', 'भ्री', 'क्नू', 'द्रू',
      ]);
      if (rLast === 'ॠ') {
        rootNine[rootNine.length - 1] = 'ऋ';
        extraSutras.push('7.3.80');
      } else if (rLast === 'ई' && !PVADI_LONG_KEEP.has(rootDisplay)) {
        rootNine[rootNine.length - 1] = 'इ';
        extraSutras.push('7.3.80');
      } else if (rLast === 'ऊ' && !PVADI_LONG_KEEP.has(rootDisplay)) {
        rootNine[rootNine.length - 1] = 'उ';
        extraSutras.push('7.3.80');
      }
      // 6.4.24 अनिदितां हल उपधायाः क्ङिति: drop penultimate nasal before श्ना (बन्ध्→बध्, श्रन्थ्→श्रथ्, मन्थ्→मथ्, स्तम्भ्→स्तभ्)
      if (rootNine.length >= 3) {
        const penult = rootNine[rootNine.length - 2] ?? '';
        const fin = rootNine[rootNine.length - 1] ?? '';
        if ((penult === 'न' || penult === 'म') && CONSONANTS.has(fin)) {
          rootNine = [...rootNine.slice(0, -2), fin];
          extraSutras.push('6.4.24');
        }
      }
    }
    // 8.4.41 ष्टुना ष्टुः: retroflex final stop (ड/ठ/ढ/ट) assimilates following श्ना n → ण (मृड्णाति, हेठ्णाति)
    const nNineLast = rootNine[rootNine.length - 1] ?? '';
    const vikaranaN = nNineLast === 'ड' || nNineLast === 'ठ' || nNineLast === 'ढ' || nNineLast === 'ट' ? 'ण' : 'न';
    if (vikaranaN === 'ण') extraSutras.push('8.4.41');
    strongBase = [...rootNine, vikaranaN, 'आ'];
    weakBase = [...rootNine, vikaranaN, 'ई'];
    prevVowelWeakBase = [...rootNine, vikaranaN];
  }

  const strongBeforeAVowel =
    (strongBase[strongBase.length - 1] ?? '') === 'ओ'
      ? [...strongBase.slice(0, -1), 'अ', 'व']
      : (strongBase[strongBase.length - 1] ?? '') === 'आ'
        ? strongBase.slice(0, -1)
        : strongBase;

  const buildAtmRows = (
    strongEndings: ReadonlyArray<string>,
    weakEndings: ReadonlyArray<string>,
    isLang: boolean,
    lakaraLabel: string,
    lakaraSutra: string,
    modeOpt: 'default' | 'lot' | 'vidhiling' = 'default',
  ): ReadonlyArray<readonly [DhatuSynthCell, DhatuSynthCell, DhatuSynthCell]> => {
    const cells: DhatuSynthCell[] = [];
    for (let idx = 0; idx < 9; idx += 1) {
      const pIdx = Math.floor(idx / 3);
      const vIdx = idx % 3;
      // 3.4.87 सेर्ह्यपिच्च: Loṭ 2nd sg (pIdx=1, vIdx=0) is apit so takes weak stem (कुरु, तनु, चिनु)
      const isStrong =
        modeOpt !== 'vidhiling' &&
        ((pada === 'P' &&
          ((vIdx === 0 && !(modeOpt === 'lot' && pIdx === 1)) || (modeOpt === 'lot' && pIdx === 2))) ||
          (modeOpt === 'lot' && pada === 'A' && pIdx === 2));
      const candidateSuffix = isStrong ? strongEndings[idx]! : weakEndings[idx]!;
      const suffixFirstPh = decomposeDevanagari(candidateSuffix)[0] ?? '';
      const startsWithVowel = ACH_SVARA.has(suffixFirstPh);
      const startsWithVM = suffixFirstPh === 'व' || suffixFirstPh === 'म';

      let chosenStem: ReadonlyArray<string>;
      if (modeOpt === 'vidhiling') {
        chosenStem =
          pada === 'A'
            ? prevVowelWeakBase
            : preYaBase ?? (gana.code === '03' && (rootPh[rootPh.length - 1] ?? '') === 'आ' ? prevVowelWeakBase : weakBase);
      } else if (isStrong) {
        chosenStem = startsWithVowel ? strongBeforeAVowel : strongBase;
      } else if (startsWithVM && prevVMLopaBase) {
        chosenStem = prevVMLopaBase;
      } else if (startsWithVowel) {
        chosenStem = prevVowelWeakBase;
      } else {
        chosenStem = weakBase;
      }

      const stemWithAug = isLang ? decomposeDevanagari(joinWithAOrAtAugment(chosenStem)) : chosenStem;
      const suffix = modeOpt === 'lot' && vIdx === 0 && pIdx === 1 && (gana.code === '05' || gana.code === '08')
        ? '∅'
        : candidateSuffix;
      let rawSurface: string;
      if (suffix === '∅') {
        // 6.4.106 उतश्च प्रत्ययादसंयोगपूर्वात्: तनु, कुरु
        rawSurface = composeDevanagari(stemWithAug);
      } else if (suffix === 'ः') {
        rawSurface = `${composeDevanagari(stemWithAug)}ः`;
      } else {
        rawSurface = attachConsonantEnding(stemWithAug, suffix);
      }
      // 8.4.39 क्षुभ्नादिषु च: blocks ṇatva on क्षुभ् (क्षुभ्नाति); for G09 compute n-start from actual strongBase (fixes ग्रह→गृह्णाति after 6.1.16!)
      const natvaStart =
        gana.code === '07'
          ? 1
          : gana.code === '09'
            ? Math.max(1, strongBase.length - 2)
            : rootPh.length;
      const nat =
        gana.code === '09' && (rootDisplay === 'क्षुभ्' || rootDisplay === 'क्षुभ')
          ? { text: applySuffixShatva(rawSurface), applied: false }
          : applyRootNatva(applySuffixShatva(rawSurface), natvaStart);
      cells.push({
        purushaIndex: pIdx,
        vachanaIndex: vIdx,
        surface: nat.text,
        steps: [
          { stage: `${rootDisplay} + ${lakaraLabel}`, sutras: ['3.4.78', lakaraSutra] },
          { stage: `${composeDevanagari(chosenStem)} (${gana.vikarana})`, sutras: extraSutras },
          ...(isLang ? [{ stage: joinWithAOrAtAugment(chosenStem), sutras: ['6.4.71'] }] : []),
          { stage: nat.text, sutras: [...(nat.applied ? ['8.4.2'] : ['3.4.78'])] },
        ],
      });
    }
    return [
      [cells[0]!, cells[1]!, cells[2]!],
      [cells[3]!, cells[4]!, cells[5]!],
      [cells[6]!, cells[7]!, cells[8]!],
    ];
  };

  const latP = ['ति', 'तः', 'अन्ति', 'सि', 'थः', 'थ', 'मि', 'वः', 'मः'] as const;
  const latP3 = ['ति', 'तः', 'अति', 'सि', 'थः', 'थ', 'मि', 'वः', 'मः'] as const;
  const latA = ['ते', 'आते', 'अते', 'से', 'आथे', 'ध्वे', 'ए', 'वहे', 'महे'] as const;

  const lotP = ['तु', 'ताम्', 'अन्तु', 'हि', 'तम्', 'त', 'आनि', 'आव', 'आम'] as const;
  const lotA = ['ताम्', 'आताम्', 'अताम्', 'स्व', 'आथाम्', 'ध्वम्', 'ऐ', 'आवहै', 'आमहै'] as const;

  const langP =
    gana.code === '03' || (gana.code === '02' && (rootPh[rootPh.length - 1] ?? '') === 'आ')
      ? (['त्', 'ताम्', 'उः', 'ः', 'तम्', 'त', 'अम्', 'व', 'म'] as const)
      : (['त्', 'ताम्', 'अन्', 'ः', 'तम्', 'त', 'अम्', 'व', 'म'] as const);
  const langA = ['त', 'आताम्', 'अत', 'थाः', 'आथाम्', 'ध्वम्', 'इ', 'वहि', 'महि'] as const;

  const vidhiP = ['यात्', 'याताम्', 'युः', 'याः', 'यातम्', 'यात', 'याम्', 'याव', 'याम'] as const;
  const vidhiA = ['ईत', 'ईयाताम्', 'ईरन्', 'ईथाः', 'ईयाथाम्', 'ईध्वम्', 'ईय', 'ईवहि', 'ईमहि'] as const;

  const pLat = gana.code === '03' ? latP3 : latP;

  // Special classical handling for अस् (Gaṇa 02, 6.4.111 श्नसोरल्लोपः & 7.3.96/97)
  if (gana.code === '02' && rootDisplay === 'अस्' && pada === 'P') {
    const asTable = (
      id: DhatuSynthLakaraTable['id'],
      label: string,
      english: string,
      sutraRef: string,
      forms: ReadonlyArray<string>,
    ): DhatuSynthLakaraTable => ({
      id,
      label,
      english,
      sutraRef,
      rows: [
        [
          { purushaIndex: 0, vachanaIndex: 0, surface: forms[0]!, steps: [{ stage: forms[0]!, sutras: [sutraRef, '6.4.111'] }] },
          { purushaIndex: 0, vachanaIndex: 1, surface: forms[1]!, steps: [{ stage: forms[1]!, sutras: [sutraRef, '6.4.111'] }] },
          { purushaIndex: 0, vachanaIndex: 2, surface: forms[2]!, steps: [{ stage: forms[2]!, sutras: [sutraRef, '6.4.111'] }] },
        ],
        [
          { purushaIndex: 1, vachanaIndex: 0, surface: forms[3]!, steps: [{ stage: forms[3]!, sutras: [sutraRef, '7.4.50'] }] },
          { purushaIndex: 1, vachanaIndex: 1, surface: forms[4]!, steps: [{ stage: forms[4]!, sutras: [sutraRef, '6.4.111'] }] },
          { purushaIndex: 1, vachanaIndex: 2, surface: forms[5]!, steps: [{ stage: forms[5]!, sutras: [sutraRef, '6.4.111'] }] },
        ],
        [
          { purushaIndex: 2, vachanaIndex: 0, surface: forms[6]!, steps: [{ stage: forms[6]!, sutras: [sutraRef] }] },
          { purushaIndex: 2, vachanaIndex: 1, surface: forms[7]!, steps: [{ stage: forms[7]!, sutras: [sutraRef, '6.4.111'] }] },
          { purushaIndex: 2, vachanaIndex: 2, surface: forms[8]!, steps: [{ stage: forms[8]!, sutras: [sutraRef, '6.4.111'] }] },
        ],
      ],
    });
    return [
      asTable('lat', 'लट्', 'Present', '3.2.123', ['अस्ति', 'स्तः', 'सन्ति', 'असि', 'स्थः', 'स्थ', 'अस्मि', 'स्वः', 'स्मः']),
      asTable('lot', 'लोट्', 'Imperative', '3.3.162', ['अस्तु', 'स्ताम्', 'सन्तु', 'एधि', 'स्तम्', 'स्त', 'असानि', 'असाव', 'असाम']),
      asTable('lang', 'लङ्', 'Imperfect', '3.2.111', ['आसीत्', 'आस्ताम्', 'आसन्', 'आसीः', 'आस्तम्', 'आस्त', 'आसम्', 'आस्व', 'आस्म']),
      asTable('vidhiling', 'विधिलिङ्', 'Potential / Optative', '3.3.161', ['स्यात्', 'स्याताम्', 'स्युः', 'स्याः', 'स्यातम्', 'स्यात', 'स्याम्', 'स्याव', 'स्याम']),
    ];
  }

  return [
    {
      id: 'lat',
      label: 'लट्',
      english: 'Present',
      sutraRef: '3.2.123',
      rows: buildAtmRows(pada === 'P' ? pLat : latA, pada === 'P' ? pLat : latA, false, 'लट्', '3.2.123'),
    },
    {
      id: 'lot',
      label: 'लोट्',
      english: 'Imperative',
      sutraRef: '3.3.162',
      rows: buildAtmRows(pada === 'P' ? lotP : lotA, pada === 'P' ? lotP : lotA, false, 'लोट्', '3.3.162', 'lot'),
    },
    {
      id: 'lang',
      label: 'लङ्',
      english: 'Imperfect Past',
      sutraRef: '3.2.111',
      rows: buildAtmRows(pada === 'P' ? langP : langA, pada === 'P' ? langP : langA, true, 'लङ्', '3.2.111'),
    },
    {
      id: 'vidhiling',
      label: 'विधिलिङ्',
      english: 'Potential / Optative',
      sutraRef: '3.3.161',
      rows: buildAtmRows(pada === 'P' ? vidhiP : vidhiA, pada === 'P' ? vidhiP : vidhiA, false, 'विधिलिङ्', '3.3.161', 'vidhiling'),
    },
  ];
}

function buildNishthaStem(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  isSetRoot: boolean,
  ganaCode: DhatuGanaCode,
  anubandhaFlags: ReadonlyArray<string>,
): string {
  const irreg = IRREG_KRDANTA_OVERRIDES[rootDisplay];
  if (irreg?.kta) return irreg.kta.replace(/ः$/, '');

  // G10 curādi (णिच्): 7.3.86 guṇa/vṛddhi (respecting mit) + इटागम before णिच् deletion (चुर → चोरित, कथ → कथित)
  if (ganaCode === '10') {
    const nichRoot = applyVriddhiOrGunaForNich(rootPh, anubandhaFlags);
    return composeDevanagari([...nichRoot, 'इ', 'त', 'अ']);
  }

  let stemPh = [...rootPh];
  const last = stemPh[stemPh.length - 1] ?? '';
  const isCons = CONSONANTS.has(last);
  const isIdit = anubandhaFlags.includes('idit');
  const isOdit = anubandhaFlags.includes('odit') || ODIT_NISHTHA_DIRECT.has(rootDisplay);
  const isAnitD =
    last === 'द' && (anubandhaFlags.includes('anit') || ANIT_D_NISHTHA_DIRECT.has(rootDisplay));

  // 6.4.24 अनिदितां हल उपधायाः क्ङिति: drop penultimate nasal STRICTLY when !idit (मन्थ → मथित, स्कुदि → स्कुन्दित)
  if (!isIdit && isCons && stemPh.length >= 3) {
    const pen = stemPh[stemPh.length - 2] ?? '';
    if (pen === 'न' || pen === 'म' || pen === 'ञ' || pen === 'ण' || pen === 'ङ' || pen === 'ं') {
      stemPh = [...stemPh.slice(0, -2), last];
    }
  }

  // 8.2.45 ओदितश्च (त -> न on odit roots: लग् → लग्न, विज् → विग्न, हा → हान/हीन)
  if (isOdit) {
    if (last === 'आ') {
      return composeDevanagari([...stemPh, 'न', 'अ']);
    }
    if (last === 'ज') {
      return composeDevanagari([...stemPh.slice(0, -1), 'ग', 'न', 'अ']);
    }
    if (last === 'ग') {
      return composeDevanagari([...stemPh, 'न', 'अ']);
    }
    if (last === 'च') {
      return composeDevanagari([...stemPh.slice(0, -1), 'क', 'ण', 'अ']);
    }
  }

  // 8.2.42 रदाभ्यां निष्ठातो नः पूर्वस्य च दः (anit द-ending roots: भिद् → भिन्न, छिद् → छिन्न, तुद् → तुन्न)
  if (isAnitD) {
    return composeDevanagari([...stemPh.slice(0, -1), 'न', 'न', 'अ']);
  }

  return composeDevanagari(isSetRoot && isCons ? [...stemPh, 'इ', 'त', 'अ'] : [...stemPh, 'त', 'अ']);
}

function buildKrdantas(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  voice: DhatuSynthVoice,
  ganaCode: DhatuGanaCode,
  anubandhaFlags: ReadonlyArray<string> = [],
): ReadonlyArray<DhatuKrdantaItem> {
  if (voice === 'nich_kartari') {
    const nichRoot = applyVriddhiOrGunaForNich(rootPh, anubandhaFlags);
    const tumunNat = applyRootNatva(composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'उ', 'म']), rootPh.length);
    const ktva = composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'व', 'आ']);
    const tavya = composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'अ', 'व', 'य', 'अ', 'ः']);
    const tavyaF = composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'अ', 'व', 'य', 'आ']);
    // 6.4.51 णेरनिटि vs 6.4.56 ल्यपि लघुपूर्वात्: G10 mit roots with laghu penult retain अय् before य (प्रकथय्य, प्रश्रथय्य)
    const isLaghuMitLyap =
      ganaCode === '10' &&
      anubandhaFlags.includes('mit') &&
      nichRoot.length >= 3 &&
      CONSONANTS.has(nichRoot[nichRoot.length - 1] ?? '') &&
      (nichRoot[nichRoot.length - 2] === 'अ' ||
        nichRoot[nichRoot.length - 2] === 'इ' ||
        nichRoot[nichRoot.length - 2] === 'उ' ||
        nichRoot[nichRoot.length - 2] === 'ऋ') &&
      CONSONANTS.has(nichRoot[nichRoot.length - 3] ?? '');
    const lyap =
      ganaCode === '10' && !isLaghuMitLyap
        ? composeDevanagari(['प', 'र', 'अ', ...nichRoot, 'य', 'अ'])
        : composeDevanagari(['प', 'र', 'अ', ...nichRoot, 'अ', 'य', 'य', 'अ']);
    // 6.4.51 णेरनिटि: G10 curādi drops णिच् before य in ल्यप् (प्रतंस्य, प्रचोर्य) and before अनीयर् (चोरणीयः)
    const aniyarBase = ganaCode === '10' ? [...nichRoot] : [...nichRoot, 'अ', 'य'];
    const aniyarNat = applyRootNatva(composeDevanagari([...aniyarBase, 'अ', 'न', 'ई', 'य', 'अ', 'ः']), rootPh.length);
    const aniyarNatF = applyRootNatva(composeDevanagari([...aniyarBase, 'अ', 'न', 'ई', 'य', 'आ']), rootPh.length);
    const kta = composeDevanagari([...nichRoot, 'इ', 'त', 'अ', 'ः']);
    const shatr = composeDevanagari([...nichRoot, 'अ', 'य', 'अ', 'न', 'त']).replace(/न्त्$/, 'न्');
    return [
      { pratyaya: 'तुमुन् (Infinitive)', sutraId: '3.3.10', form: tumunNat.text, role: 'Causative infinitive' },
      { pratyaya: 'क्त्वा (Absolutive)', sutraId: '3.4.21', form: ktva, role: 'Having caused <verb>' },
      { pratyaya: 'ल्यप् (With उपसर्ग)', sutraId: '7.1.37', form: lyap, role: 'Prefixed absolutive' },
      { pratyaya: 'तव्यत्', sutraId: '3.1.96', form: `${tavya}, ${tavyaF}`, role: 'Potential participle' },
      { pratyaya: 'अनीयर्', sutraId: '3.1.96', form: `${aniyarNat.text}, ${aniyarNatF.text}`, role: 'Gerundive' },
      { pratyaya: 'क्त (Past passive)', sutraId: '3.2.102', form: kta, role: 'Past participle' },
      { pratyaya: 'शतृ (Present part.)', sutraId: '3.2.124', form: shatr, role: 'Causing <verb>' },
    ];
  }

  const last = rootPh[rootPh.length - 1] ?? '';
  const isCons = CONSONANTS.has(last);
  const isShortVowel = last === 'इ' || last === 'उ' || last === 'ऋ';
  const isVowelSet = SET_VOWEL_ROOTS.has(rootDisplay);
  const isSetRoot = isVowelSet || (isCons && !ANIT_CONSONANT_TUMUN.has(rootDisplay));
  const irreg = IRREG_KRDANTA_OVERRIDES[rootDisplay];

  // For pre-vocalic contexts (इट्-आगम / अनीयर् / शतृ): apply अयादि (6.1.78); for consonant contexts (अनिट् तुमुन्/तव्यत्): keep pure guṇa
  const gunVocalic = applyGunaToEndOrLaghu(rootPh, true, true);
  const gunPure = applyGunaToEndOrLaghu(rootPh, true, false);

  let tumunPh: ReadonlyArray<string>;
  let tavyaPh: ReadonlyArray<string>;
  let tavyaFemPh: ReadonlyArray<string>;
  if (irreg?.tumunStem) {
    const stemPh = decomposeDevanagari(irreg.tumunStem);
    tumunPh = [...stemPh, 'त', 'उ', 'म'];
    tavyaPh = [...stemPh, 'त', 'अ', 'व', 'य', 'अ', 'ः'];
    tavyaFemPh = [...stemPh, 'त', 'अ', 'व', 'य', 'आ'];
  } else if (last === 'आ') {
    tumunPh = [...rootPh, 'त', 'उ', 'म'];
    tavyaPh = [...rootPh, 'त', 'अ', 'व', 'य', 'अ', 'ः'];
    tavyaFemPh = [...rootPh, 'त', 'अ', 'व', 'य', 'आ'];
  } else if (isSetRoot) {
    // 7.2.35 आर्धधातुकस्येड्वलादेः + 7.3.84 + 6.1.78 (e.g., भू -> भव् + इ + तुम् = भवितुम्, पठ् -> पठितुम्)
    tumunPh = [...gunVocalic.ph, 'इ', 'त', 'उ', 'म'];
    tavyaPh = [...gunVocalic.ph, 'इ', 'त', 'अ', 'व', 'य', 'अ', 'ः'];
    tavyaFemPh = [...gunVocalic.ph, 'इ', 'त', 'अ', 'व', 'य', 'आ'];
  } else {
    // 7.2.10 एकाच उपदेशेऽनुदात्तात् (अनिट्): नी->नेतुम्, जि->जेतुम्, श्रु->श्रोतुम्, कृ->कर्तुम्
    tumunPh = [...gunPure.ph, 'त', 'उ', 'म'];
    tavyaPh = [...gunPure.ph, 'त', 'अ', 'व', 'य', 'अ', 'ः'];
    tavyaFemPh = [...gunPure.ph, 'त', 'अ', 'व', 'य', 'आ'];
  }

  const ktvaForm =
    irreg?.ktva ??
    composeDevanagari(isSetRoot && isCons ? [...rootPh, 'इ', 'त', 'व', 'आ'] : [...rootPh, 'त', 'व', 'आ']);

  // 6.1.71 ह्रस्वस्य पिति कृति तुक्; 6.4.51 णेरनिटि vs 6.4.56 ल्यपि लघुपूर्वात् on G10
  const firstRootPh = rootPh[0] ?? '';
  let lyapRaw: string;
  if (ganaCode === '10') {
    const base10 = applyVriddhiOrGunaForNich(rootPh, anubandhaFlags);
    const isLaghuMit =
      anubandhaFlags.includes('mit') &&
      base10.length >= 3 &&
      CONSONANTS.has(base10[base10.length - 1] ?? '') &&
      (base10[base10.length - 2] === 'अ' ||
        base10[base10.length - 2] === 'इ' ||
        base10[base10.length - 2] === 'उ' ||
        base10[base10.length - 2] === 'ऋ') &&
      CONSONANTS.has(base10[base10.length - 3] ?? '');
    lyapRaw = isLaghuMit
      ? composeDevanagari(['प', 'र', 'अ', ...base10, 'अ', 'य', 'य', 'अ'])
      : composeDevanagari(['प', 'र', 'अ', ...base10, 'य', 'अ']);
  } else if (firstRootPh === 'अ' || firstRootPh === 'आ') {
    const rest = rootPh.slice(1);
    lyapRaw = composeDevanagari(['प', 'र', 'आ', ...rest, ...(isShortVowel && !isCons ? ['त'] : []), 'य', 'अ']);
  } else if (firstRootPh === 'इ' || firstRootPh === 'ई' || firstRootPh === 'उ' || firstRootPh === 'ऊ' || firstRootPh === 'ऋ') {
    const coalesced = firstRootPh === 'इ' || firstRootPh === 'ई' ? 'ए' : firstRootPh === 'उ' || firstRootPh === 'ऊ' ? 'ओ' : 'अ';
    const extraR = firstRootPh === 'ऋ' ? ['र'] : [];
    const rest = rootPh.slice(1);
    lyapRaw = composeDevanagari(['प', 'र', coalesced, ...extraR, ...rest, ...(isShortVowel && !isCons ? ['त'] : []), 'य', 'अ']);
  } else {
    lyapRaw = isCons
      ? composeDevanagari(['प', 'र', 'अ', ...rootPh, 'य', 'अ'])
      : isShortVowel
        ? composeDevanagari(['प', 'र', 'अ', ...rootPh, 'त', 'य', 'अ'])
        : composeDevanagari(['प', 'र', 'अ', ...rootPh, 'य', 'अ']);
  }
  const lyapNat = applyRootNatva(lyapRaw, 2);

  // अनीयर् (3.1.96): masc + fem 1.1 (भवनीयः, भवनीया; दानीयः, दानीया) matching dhatuforms_krut.json
  const aniyarPh =
    last === 'आ'
      ? [...rootPh, 'न', 'ई', 'य', 'अ', 'ः']
      : [...gunVocalic.ph, 'अ', 'न', 'ई', 'य', 'अ', 'ः'];
  const aniyarFemPh =
    last === 'आ'
      ? [...rootPh, 'न', 'ई', 'य', 'आ']
      : [...gunVocalic.ph, 'अ', 'न', 'ई', 'य', 'आ'];

  const ktaForm = `${buildNishthaStem(rootDisplay, rootPh, isSetRoot, ganaCode, anubandhaFlags)}ः`;

  let shatrStem: ReadonlyArray<string>;
  if (BHVADI_SHAP_STEM_SUBSTITUTION[rootDisplay]) {
    shatrStem = BHVADI_SHAP_STEM_SUBSTITUTION[rootDisplay]!.slice(0, -1);
  } else if (ganaCode === '10') {
    shatrStem = [...applyVriddhiOrGunaForNich(rootPh), 'अ', 'य'];
  } else if (ganaCode === '04') {
    const trimmed = last === 'अ' ? rootPh.slice(0, -1) : rootPh;
    shatrStem = [...trimmed, 'य'];
  } else if (ganaCode === '06') {
    shatrStem = last === 'अ' ? rootPh.slice(0, -1) : rootPh;
  } else if (ganaCode === '08' && last === 'ऋ') {
    shatrStem = [...rootPh.slice(0, -1), 'उ', 'र', 'व'];
  } else if (ganaCode === '08') {
    shatrStem = [...rootPh, 'व'];
  } else if (ganaCode === '05') {
    shatrStem = isCons ? [...rootPh, 'न', 'उ', 'व'] : [...rootPh, 'न', 'व'];
  } else if (ganaCode === '09') {
    const baseNine = rootDisplay === 'ज्ञा' ? ['ज', 'आ'] : rootPh;
    shatrStem = [...baseNine, 'न'];
  } else if (ganaCode === '07' && isCons) {
    shatrStem = [...rootPh.slice(0, -1), 'न', last];
  } else if (last === 'आ') {
    shatrStem = rootPh;
  } else if (last === 'अ') {
    shatrStem = rootPh.slice(0, -1);
  } else {
    shatrStem = gunVocalic.ph;
  }
  const shatrRaw =
    ganaCode === '03' && last === 'आ'
      ? composeDevanagari([...buildAbhyasaReduplication(rootPh), ...rootPh.slice(0, -1), 'अ', 'त'])
      : composeDevanagari([...shatrStem, 'अ', 'न', 'त']).replace(/न्त्$/, 'न्');

  const tumunNat = applyRootNatva(composeDevanagari(tumunPh), rootPh.length);
  const aniyarNat = applyRootNatva(composeDevanagari(aniyarPh), rootPh.length);
  const aniyarFemNat = applyRootNatva(composeDevanagari(aniyarFemPh), rootPh.length);

  return [
    { pratyaya: 'तुमुन् (Infinitive)', sutraId: '3.3.10', form: tumunNat.text, role: 'To <verb>' },
    { pratyaya: 'क्त्वा (Absolutive)', sutraId: '3.4.21', form: ktvaForm, role: 'Having <verbed>' },
    { pratyaya: 'ल्यप् (Prefixed)', sutraId: '7.1.37', form: lyapNat.text, role: 'With upasarga' },
    { pratyaya: 'तव्यत्', sutraId: '3.1.96', form: `${composeDevanagari(tavyaPh)}, ${composeDevanagari(tavyaFemPh)}`, role: 'Should be <verbed>' },
    { pratyaya: 'अनीयर्', sutraId: '3.1.96', form: `${aniyarNat.text}, ${aniyarFemNat.text}`, role: 'Worthy of <verb>' },
    { pratyaya: 'क्त (Past passive)', sutraId: '3.2.102', form: ktaForm, role: 'Past participle' },
    { pratyaya: 'शतृ (Present part.)', sutraId: '3.2.124', form: shatrRaw, role: 'Doing <verb>' },
  ];
}

export interface DhatuGuardOptions {
  readonly baseKind?: BaseEntityKind;
  readonly morpheme?: PaninianMorpheme;
  readonly pratyayaKind?: PratyayaKind;
  readonly pratyayaName?: string;
  readonly manifestDhatuRoots?: ReadonlySet<string>;
  readonly rawAupadeshika?: string;
  readonly dhatuCode?: string;
}

/**
 * Generates Tiṅanta conjugations, Kṛdantas, and step-by-step Aṣṭādhyāyī Prakriyā
 * for ANY Sanskrit dhātu root across all 10 Gaṇas and 3 Voices.
 */
export function synthesizeDhatuParadigm(
  rawRoot: string,
  ganaCode: DhatuGanaCode = '01',
  pada: DhatuSynthPada = 'P',
  voice: DhatuSynthVoice = 'kartari',
  guardOptions?: DhatuGuardOptions,
): GeneratedDhatuParadigm {
  const parsed = parseDhatuAupadeshika(guardOptions?.rawAupadeshika ?? rawRoot, {
    code: guardOptions?.dhatuCode,
    ganaCode,
  });
  const root = guardOptions?.rawAupadeshika ? parsed.normalizedRoot : normalizeDhatuRoot(rawRoot);
  const effectiveBaseKind: BaseEntityKind =
    guardOptions?.baseKind ??
    guardOptions?.morpheme?.baseKind ??
    (ganaCode === '10' || voice === 'nich_kartari' ? 'SANADYANTA_DHATU' : 'DHATU');
  const mergedFlags = Array.from(
    new Set([...(guardOptions?.morpheme?.anubandhaFlags ?? []), ...parsed.anubandhaFlags]),
  );
  const mergedDeletedIts = Array.from(
    new Set([...(guardOptions?.morpheme?.deletedIts ?? []), ...parsed.deletedIts]),
  );
  const activeMorpheme: PaninianMorpheme =
    guardOptions?.morpheme
      ? {
          ...guardOptions.morpheme,
          anubandhaFlags: mergedFlags,
          deletedIts: mergedDeletedIts,
        }
      : createPaninianMorpheme({
          surfaceNfc: root,
          originalSlp1: guardOptions?.rawAupadeshika ?? '',
          anubandhaFlags: mergedFlags,
          deletedIts: mergedDeletedIts,
          baseKind: effectiveBaseKind,
          domain: 'PANINI_PRAKRIYA',
        });
  const check = validateMorphologicalAttachment({
    baseSurface: root,
    baseKind: effectiveBaseKind,
    morpheme: activeMorpheme,
    pratyayaKind: guardOptions?.pratyayaKind ?? 'TIN',
    pratyayaName: guardOptions?.pratyayaName ?? 'तिङ्',
    manifestDhatuRoots: guardOptions?.manifestDhatuRoots,
  });
  if (check.ok === 0) {
    throw new Error(`[CATEGORY_BOUNDARY] ${check.detail} (${check.sutraRef})`);
  }
  const rootPh = decomposeDevanagari(root);
  const gana = GANA_MAP[ganaCode];

  let lakaras: ReadonlyArray<DhatuSynthLakaraTable>;
  let angaDisplay = root;

  if (voice === 'karmani') {
    // 3.1.67 सार्वधातुके यक् + 7.4.28 रिङ् शयग्लिङ्क्षु (ऋ->रि) + 1.3.13 भावकर्मणोः (आत्मनेपद)
    const last = rootPh[rootPh.length - 1] ?? '';
    const karmaniStemPh =
      last === 'आ'
        ? [...rootPh.slice(0, -1), 'ई', 'य', 'अ']
        : last === 'इ' || last === 'उ'
          ? [...rootPh.slice(0, -1), last === 'इ' ? 'ई' : 'ऊ', 'य', 'अ']
          : last === 'ऋ'
            ? [...rootPh.slice(0, -1), 'र', 'इ', 'य', 'अ']
            : [...rootPh, 'य', 'अ'];
    angaDisplay = composeDevanagari(karmaniStemPh);
    lakaras = [
      ...conjugateThematic(root, rootPh.length, karmaniStemPh, 'A', '3.1.67', 'यक्', last === 'ऋ' ? ['1.3.13', '7.4.28'] : ['1.3.13']),
      buildLrutTable(root, rootPh, 'A', 'karmani'),
    ];
  } else if (voice === 'san_kartari') {
    const sanStemPh = buildSanDesiderativeStem(root, rootPh);
    angaDisplay = composeDevanagari(sanStemPh);
    lakaras = [
      ...conjugateThematic(root, rootPh.length, sanStemPh, pada, '3.1.7', 'सन् (इच्छायाम्)', ['6.1.9', '7.4.79']),
      buildLrutTable(root, rootPh, pada, 'kartari'),
    ];
  } else if (voice === 'yangluk_kartari') {
    const yangLukStemPh = buildYangLukStem(root, rootPh);
    angaDisplay = composeDevanagari(yangLukStemPh);
    lakaras = [
      ...buildYangLukTableSet(root, yangLukStemPh),
      buildLrutTable(root, rootPh, 'P', 'kartari'),
    ];
  } else if (voice === 'yang_karmani') {
    const yangStemPh = buildYangIntensiveStem(root, rootPh);
    angaDisplay = composeDevanagari(yangStemPh);
    lakaras = [
      ...conjugateThematic(root, rootPh.length, yangStemPh, 'A', '3.1.22', 'यङ् (पौनःपुन्ये)', ['6.1.9', '7.4.82', '1.3.12']),
      buildLrutTable(root, rootPh, 'A', 'karmani'),
    ];
  } else if (voice === 'nich_kartari' || ganaCode === '10') {
    const nichRoot = applyVriddhiOrGunaForNich(rootPh, mergedFlags);
    const stemPh = [...nichRoot, 'अ', 'य', 'अ'];
    angaDisplay = composeDevanagari(stemPh);
    lakaras = [
      ...conjugateThematic(
        root,
        rootPh.length,
        stemPh,
        pada,
        voice === 'nich_kartari' ? '3.1.26' : '3.1.25',
        'णिच् + शप्',
        ['7.3.84', '6.1.78'],
      ),
      buildLrutTable(root, rootPh, pada, 'nich_kartari'),
    ];
  } else if (ganaCode === '01') {
    const substStem = BHVADI_SHAP_STEM_SUBSTITUTION[root];
    const rLast01 = rootPh[rootPh.length - 1] ?? '';
    const gun = applyGunaToEndOrLaghu(rootPh, true, true);
    const trimmedGunPh = (gun.ph[gun.ph.length - 1] ?? '') === 'अ' ? gun.ph.slice(0, -1) : gun.ph;
    // 3.1.28 गुपूधूपविच्छिपणिपनिभ्य आयः (गोपायति, धूपायति, पणायति, पनायति, विच्छायति)
    const isGupadiAya = GUPADI_AYA_ROOTS.has(root);
    // 6.1.78 एचोऽयवायावः for ऐ-ending roots before शप् (ग्लै→ग्लायति, म्लै→म्लायति, द्यै→द्यायति, रै→रायति)
    const stemPh = isGupadiAya
      ? [...trimmedGunPh, 'आ', 'य', 'अ']
      : substStem ??
        (rLast01 === 'ऐ'
          ? [...rootPh.slice(0, -1), 'आ', 'य', 'अ']
          : rLast01 === 'आ'
            ? [...rootPh.slice(0, -1), 'अ']
            : [...trimmedGunPh, 'अ']);
    angaDisplay = composeDevanagari(stemPh);
    lakaras = [
      ...conjugateThematic(
        root,
        rootPh.length,
        stemPh,
        pada,
        isGupadiAya ? '3.1.28' : '3.1.68',
        isGupadiAya ? 'आय + शप्' : 'शप्',
        isGupadiAya ? ['3.1.28', '7.3.86'] : rLast01 === 'ऐ' ? ['6.1.78'] : gun.applied ? ['7.3.84'] : [],
      ),
      buildLrutTable(root, rootPh, pada, 'kartari'),
    ];
  } else if (ganaCode === '04') {
    const trimmedRoot = (rootPh[rootPh.length - 1] ?? '') === 'अ' ? rootPh.slice(0, -1) : [...rootPh];
    const divStem = [...trimmedRoot];
    const dLast = divStem[divStem.length - 1] ?? '';
    // 7.3.71 ओतः श्यनि (शो→श्यति, छो→छ्यति, सो→स्यति, दो→द्यति)
    if (dLast === 'ओ') {
      divStem.pop();
    } else if (divStem.length >= 3 && CONSONANTS.has(dLast) && (divStem[divStem.length - 2] === 'न' || divStem[divStem.length - 2] === 'ञ')) {
      // 6.4.24 अनिदितां हल उपधायाः क्ङिति (रन्ज्→रज्यति, भ्रन्श्→भ्रश्यति)
      divStem.splice(divStem.length - 2, 1);
    } else if (
      // 8.2.77 हलि च (इव/उव before य् → ईव/ऊव: दिव्→दीव्यति, सिव्→सीव्यति)
      divStem.length >= 2 &&
      divStem[divStem.length - 1] === 'व' &&
      (divStem[divStem.length - 2] === 'इ' || divStem[divStem.length - 2] === 'उ')
    ) {
      divStem[divStem.length - 2] = divStem[divStem.length - 2] === 'इ' ? 'ई' : 'ऊ';
    } else if (SHAMADI_DIRGHA_ROOTS.has(root)) {
      // 7.3.74 शमां अष्टानां दीर्घः श्यनि (शम्→शाम्यति, तम्→ताम्यति, दम्→दाम्यति, श्रम्→श्राम्यति, क्षम्→क्षाम्यति)
      if (divStem.length >= 2 && divStem[divStem.length - 2] === 'अ') {
        divStem[divStem.length - 2] = 'आ';
      }
    }
    const stemPh = [...divStem, 'य', 'अ'];
    angaDisplay = composeDevanagari(stemPh);
    lakaras = [
      ...conjugateThematic(root, rootPh.length, stemPh, pada, '3.1.69', 'श्यन्', ['8.2.77', '7.3.74']),
      buildLrutTable(root, rootPh, pada, 'kartari'),
    ];
  } else if (ganaCode === '06') {
    const trimmedRoot = (rootPh[rootPh.length - 1] ?? '') === 'अ' ? rootPh.slice(0, -1) : [...rootPh];
    // 6.4.77 अचि श्नुधातुभ्रुवां य्वोरियङुवङौ · 6.1.16 संप्रसारणम् · 7.1.59 शे मुचादीनाम्
    const tLast = trimmedRoot[trimmedRoot.length - 1] ?? '';
    const samp = G06_SAMPRASARANA_STEMS[root];
    let stemPh: string[];
    const extraG06: string[] = ['1.1.5'];
    if (samp) {
      stemPh = [...samp, 'अ'];
      extraG06.push('6.1.16');
    } else if (MUCADI_NUM_ROOTS.has(root)) {
      stemPh = [...insertNumBeforeFinalCons(trimmedRoot), 'अ'];
      extraG06.push('7.1.59', '8.4.58');
    } else if (tLast === 'उ' || tLast === 'ऊ') {
      stemPh = [...trimmedRoot.slice(0, -1), 'उ', 'व', 'अ'];
      extraG06.push('6.4.77');
    } else if (tLast === 'इ' || tLast === 'ई') {
      stemPh = [...trimmedRoot.slice(0, -1), 'इ', 'य', 'अ'];
      extraG06.push('6.4.77');
    } else if (tLast === 'ऋ') {
      stemPh = [...trimmedRoot.slice(0, -1), 'र', 'इ', 'य', 'अ'];
      extraG06.push('6.4.77');
    } else if (tLast === 'ॠ') {
      // 7.1.100 ॠत इद्धातोः (कॄ→किरति, गॄ→गिरति)
      stemPh = [...trimmedRoot.slice(0, -1), 'इ', 'र', 'अ'];
      extraG06.push('7.1.100');
    } else {
      stemPh = [...trimmedRoot, 'अ'];
    }
    angaDisplay = composeDevanagari(stemPh);
    lakaras = [
      ...conjugateThematic(root, rootPh.length, stemPh, pada, '3.1.77', 'श', extraG06),
      buildLrutTable(root, rootPh, pada, 'kartari'),
    ];
  } else {
    lakaras = [
      ...buildAthematicTableSet(root, rootPh, gana, pada),
      buildLrutTable(root, rootPh, pada, 'kartari'),
    ];
  }

  const effectiveKrdantaRootPh =
    voice === 'san_kartari'
      ? buildSanDesiderativeStem(root, rootPh).slice(0, -1)
      : voice === 'yang_karmani'
        ? buildYangIntensiveStem(root, rootPh).slice(0, -1)
        : rootPh;
  const effectiveKrdantaRoot =
    voice === 'san_kartari' || voice === 'yang_karmani'
      ? composeDevanagari(effectiveKrdantaRootPh)
      : root;
  const rawKrdantas = buildKrdantas(
    effectiveKrdantaRoot,
    effectiveKrdantaRootPh,
    ganaCode === '10' ? 'nich_kartari' : voice,
    voice === 'san_kartari' ? '01' : ganaCode,
    mergedFlags,
  );
  const fixKrdantaSurface = (item: DhatuKrdantaItem): DhatuKrdantaItem => {
    const itemMorpheme = createPaninianMorpheme({
      surfaceNfc: root,
      anubandhaFlags: mergedFlags,
      deletedIts: mergedDeletedIts,
      baseKind: effectiveBaseKind,
      domain: 'PANINI_PRAKRIYA',
    });
    const repaired = repairDhatuSurfaceHalant(item.form, itemMorpheme, root);
    return repaired.ok === 1 && repaired.surface !== item.form
      ? { ...item, form: repaired.surface }
      : item;
  };
  const krdantas = rawKrdantas.map(fixKrdantaSurface);
  const extendedKrdantas = buildExtendedKrdantas(
    effectiveKrdantaRoot,
    effectiveKrdantaRootPh,
    voice === 'san_kartari' ? '01' : ganaCode,
    effectiveBaseKind === 'SANADYANTA_DHATU' ? voice : 'kartari',
    mergedFlags,
  ).map(fixKrdantaSurface);

  const lrutForExt = lakaras.find((l) => l.id === 'lrut') ?? lakaras[lakaras.length - 1]!;
  const extendedLakaras = [
    ...buildExtendedLakaras(
      root,
      rootPh,
      pada,
      voice === 'karmani' || voice === 'yang_karmani' ? 'A' : pada,
      lrutForExt,
    ),
    buildLitTable(root, rootPh, ganaCode, voice === 'karmani' || voice === 'yang_karmani' ? 'A' : pada, mergedFlags),
  ];

  return {
    root,
    gana,
    pada: voice === 'karmani' || voice === 'yang_karmani' ? 'A' : pada,
    voice,
    angaDisplay,
    lakaras,
    krdantas,
    extendedLakaras,
    extendedKrdantas,
  };
}

// =============================================================================
// Extended Sanādi (सन्/यङ्), Extended Lakāras (लुट्/लृङ्/आशीर्लिङ्), 12 Kṛdantas, Upasarga-Gati & Nāmadhātu
// =============================================================================

function buildSanDesiderativeStem(rootDisplay: string, rootPh: ReadonlyArray<string>): ReadonlyArray<string> {
  // Canonical irregular सन् stems per 7.4.54–58 + 7.2.10
  const IRREG_SAN: Readonly<Record<string, string>> = {
    पा: 'पिपास', दा: 'दित्स', धा: 'धित्स', स्था: 'तिष्ठास', गा: 'जिगास',
    कृ: 'चिकीर्ष', हृ: 'जिहीर्ष', नी: 'निनीष', जि: 'जिगीष', श्रु: 'शुश्रूष',
    भू: 'बुभूष', गम्: 'जिगमिष', वच्: 'विवक्ष', दृश्: 'दिदृक्ष',
  };
  if (IRREG_SAN[rootDisplay]) return decomposeDevanagari(IRREG_SAN[rootDisplay]!);

  // 7.4.79 सन्यतः (अ/आ अभ्यास becomes इ; इ/उ remain) + इट् (7.2.35) + षत्व (8.3.59)
  const abhyasaRaw = buildAbhyasaReduplication(rootPh);
  const abhyasaV = abhyasaRaw[abhyasaRaw.length - 1] ?? 'अ';
  const sanAbhyasa =
    abhyasaV === 'उ' ? abhyasaRaw : [...abhyasaRaw.slice(0, -1), 'इ'];
  const last = rootPh[rootPh.length - 1] ?? '';
  const isCons = CONSONANTS.has(last);
  const isSet = SET_VOWEL_ROOTS.has(rootDisplay) || (isCons && !ANIT_CONSONANT_TUMUN.has(rootDisplay));
  if (isSet) {
    // इष् + अ -> षत्व (8.3.59)
    return [...sanAbhyasa, ...rootPh, 'इ', 'ष', 'अ'];
  }
  return [...sanAbhyasa, ...rootPh, 'स', 'अ'];
}

function buildYangIntensiveStem(rootDisplay: string, rootPh: ReadonlyArray<string>): ReadonlyArray<string> {
  const IRREG_YANG: Readonly<Record<string, string>> = {
    भू: 'बोभूय', कृ: 'चेक्रिय', दा: 'देदीय', स्था: 'तेष्ठीय', पा: 'पेपीय', गम्: 'जङ्गम्य', नी: 'नेनीय',
  };
  if (IRREG_YANG[rootDisplay]) return decomposeDevanagari(IRREG_YANG[rootDisplay]!);
  // 7.4.82 गुणो यङ्लुकोः + यक्
  const abh = buildAbhyasaReduplication(rootPh);
  const lastAbh = abh[abh.length - 1] ?? 'अ';
  const strengthened =
    lastAbh === 'अ' ? [...abh.slice(0, -1), 'आ'] : lastAbh === 'इ' ? [...abh.slice(0, -1), 'ए'] : [...abh.slice(0, -1), 'ओ'];
  return [...strengthened, ...rootPh, 'य', 'अ'];
}

function buildYangLukStem(rootDisplay: string, rootPh: ReadonlyArray<string>): ReadonlyArray<string> {
  const IRREG_YANGLUK: Readonly<Record<string, string>> = {
    भू: 'बोभू', कृ: 'चरीकृ', गम्: 'जङ्गम्', नी: 'नेनी', पा: 'पापा', दा: 'दादा',
  };
  if (IRREG_YANGLUK[rootDisplay]) return decomposeDevanagari(IRREG_YANGLUK[rootDisplay]!);
  const abh = buildAbhyasaReduplication(rootPh);
  const lastAbh = abh[abh.length - 1] ?? 'अ';
  const strengthened =
    lastAbh === 'अ' ? [...abh.slice(0, -1), 'आ'] : lastAbh === 'इ' ? [...abh.slice(0, -1), 'ए'] : [...abh.slice(0, -1), 'ओ'];
  return [...strengthened, ...rootPh];
}

function buildYangLukTableSet(
  rootDisplay: string,
  stemPh: ReadonlyArray<string>,
): ReadonlyArray<DhatuSynthLakaraTable> {
  const last = stemPh[stemPh.length - 1] ?? '';
  const strongPh =
    last === 'ऊ' || last === 'उ'
      ? [...stemPh.slice(0, -1), 'अ', 'व', 'ई']
      : last === 'ऋ'
        ? [...stemPh.slice(0, -1), 'अ', 'र', 'ई']
        : CONSONANTS.has(last)
          ? [...stemPh, 'ई']
          : stemPh;
  const beforeVowelPh =
    last === 'ऊ' || last === 'उ'
      ? [...stemPh.slice(0, -1), 'उ', 'व']
      : last === 'ई' || last === 'इ'
        ? [...stemPh.slice(0, -1), 'इ', 'य']
        : last === 'ऋ'
          ? [...stemPh.slice(0, -1), 'र']
          : stemPh;

  const strongForms: ReadonlyArray<string> = [
    `${composeDevanagari(strongPh)}ति`,
    `${composeDevanagari(stemPh)}तः`,
    composeDevanagari([...beforeVowelPh, 'अ', 'त', 'इ']),
    `${composeDevanagari(strongPh)}षि`,
    `${composeDevanagari(stemPh)}थः`,
    `${composeDevanagari(stemPh)}थ`,
    `${composeDevanagari(strongPh)}मि`,
    `${composeDevanagari(stemPh)}वः`,
    `${composeDevanagari(stemPh)}मः`,
  ];

  const latRows: DhatuSynthCell[] = strongForms.map((cleanSurf, idx) => {
    const pIdx = Math.floor(idx / 3);
    const vIdx = idx % 3;
    const nat = applyRootNatva(applySuffixShatva(cleanSurf), stemPh.length);
    return {
      purushaIndex: pIdx,
      vachanaIndex: vIdx,
      surface: nat.text,
      steps: [
        { stage: `${rootDisplay} + यङ्लुक् (अदादि · लुक्)`, sutras: ['3.1.22', '2.4.74'] },
        { stage: `${composeDevanagari(stemPh)} + ${vIdx === 0 && pIdx === 0 ? 'ईट् (7.3.94)' : 'सार्वधातुक'}`, sutras: ['7.4.82', '7.3.94'] },
        { stage: nat.text, sutras: ['3.4.78'] },
      ],
    };
  });

  const latTable: DhatuSynthLakaraTable = {
    id: 'lat',
    label: 'लट्',
    english: 'Present (यङ्लुक्)',
    sutraRef: '2.4.74',
    rows: [
      [latRows[0]!, latRows[1]!, latRows[2]!],
      [latRows[3]!, latRows[4]!, latRows[5]!],
      [latRows[6]!, latRows[7]!, latRows[8]!],
    ],
  };

  return [latTable];
}

function buildLitTable(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  ganaCode: DhatuGanaCode,
  pada: DhatuSynthPada,
  anubandhaFlags: ReadonlyArray<string>,
): DhatuSynthLakaraTable {
  // 3.2.115 परोक्षे लिट् + 3.1.35/36 आम्-लिट् + 6.1.8 लिटि धातोः + 3.4.81/82 + 7.2.115/116 + 7.3.86
  const last = rootPh[rootPh.length - 1] ?? '';
  const first = rootPh[0] ?? '';
  const isCons = CONSONANTS.has(last);
  const isHeavyVowelStart =
    ACH_SVARA.has(first) &&
    first !== 'अ' &&
    (rootPh.length >= 3 || first === 'आ' || first === 'ई' || first === 'ऊ' || first === 'ए' || first === 'ऐ' || first === 'ओ' || first === 'औ');
  const isAmLit =
    ganaCode === '10' ||
    (isHeavyVowelStart && rootDisplay !== 'अर्ज्' && rootDisplay !== 'ईक्ष्' && !rootDisplay.startsWith('ऋ') && rootDisplay !== 'इष्' && rootDisplay !== 'उष्');

  let p3Sg = '';
  let a3Sg = '';
  const litSutras: string[] = ['3.2.115'];

  const LIT_SPECIAL_3SG: Readonly<Record<string, readonly [string, string]>> = {
    भू: ['बभूव', 'बभूवे'],
    कृ: ['चकार', 'चक्रे'],
    हन्: ['जघान', 'जघ्ने'],
    गम्: ['जगाम', 'जग्मे'],
    वच्: ['उवाच', 'ऊचे'],
    वद्: ['उवाद', 'ऊदे'],
    वस्: ['उवास', 'ऊषे'],
    यज्: ['इयाज', 'ईजे'],
    विद्: ['विवेद', 'विविदे'],
    दृश्: ['ददर्श', 'ददृशे'],
    जि: ['जिगाय', 'जिग्ये'],
    अस्: ['आस', 'आसे'],
    अद्: ['आद', 'आदे'],
    प्रछ्: ['पप्रच्छ', 'पप्रच्छे'],
    प्रच्छ्: ['पप्रच्छ', 'पप्रच्छे'],
    दा: ['ददौ', 'ददे'],
    धा: ['दधौ', 'दधे'],
    स्था: ['तस्थौ', 'तस्थे'],
    पा: ['पपौ', 'पपे'],
    ज्ञा: ['जज्ञौ', 'जज्ञे'],
  };

  if (isAmLit) {
    // 3.1.35 कासप्रत्ययादाममन्त्रे लिटि / 3.1.36 इजादेश्च गुरुमतोऽनृच्छः
    const amStemPh =
      ganaCode === '10'
        ? [...applyVriddhiOrGunaForNich(rootPh, anubandhaFlags), 'अ', 'य']
        : rootPh[rootPh.length - 1] === 'अ'
          ? rootPh.slice(0, -1)
          : rootPh;
    const amStem = composeDevanagari([...amStemPh, 'आ']);
    p3Sg = `${amStem}ञ्चकार,${amStem}मास,${amStem}म्बभूव`;
    a3Sg = `${amStem}ञ्चक्रे,${amStem}मास,${amStem}म्बभूवे`;
    litSutras.push(ganaCode === '10' ? '3.1.35' : '3.1.36', '3.1.40');
  } else if (LIT_SPECIAL_3SG[rootDisplay]) {
    const [spP, spA] = LIT_SPECIAL_3SG[rootDisplay]!;
    p3Sg = spP;
    a3Sg = spA;
    litSutras.push('6.1.8', '3.4.82');
  } else {
    // 7.4.60 हलादिः शेषः + 7.4.61 शर्पूर्वाः खयः (स्पर्ध् → प, स्था → त, स्फुण्ड् → पु)
    let abhC = '';
    let abhV = 'अ';
    let firstVowelIdx = -1;
    for (let i = 0; i < rootPh.length; i += 1) {
      if (ACH_SVARA.has(rootPh[i]!)) {
        abhV = rootPh[i]!;
        firstVowelIdx = i;
        break;
      }
    }
    const initCons = firstVowelIdx > 0 ? rootPh.slice(0, firstVowelIdx) : [];
    if (initCons.length >= 2 && (initCons[0] === 'स' || initCons[0] === 'श' || initCons[0] === 'ष') && KHAR.has(initCons[1] ?? '')) {
      abhC = initCons[1]!;
    } else if (initCons.length >= 1) {
      abhC = initCons[0]!;
    }
    // 7.4.62 कुहोश्चुः FIRST, then 8.4.54 अभ्यासे चर् च (ख → च, घ → ज, क → च, ग → ज, ह → ज)
    const cuPlain = RETRO_STOP_TO_PLAIN[abhC] ?? abhC;
    const plainC = DEASPIRATE[cuPlain] ?? cuPlain;
    // 7.4.66 उरत्: ऋ / ॠ in अभ्यास becomes अ (चकर्ष, ननर्त, जजार, जझार)
    const shortV =
      abhV === 'आ' || abhV === 'ऐ' || abhV === 'ऋ' || abhV === 'ॠ' ? 'अ'
        : abhV === 'ई' || abhV === 'ए' ? 'इ'
          : abhV === 'ऊ' || abhV === 'ओ' ? 'उ'
            : abhV;
    const abhyasa: ReadonlyArray<string> = abhC ? [plainC, shortV] : [];

    // 7.4.62 कुहोश्चुः + 8.3.59 षत्वम् (इ/उ अभ्यास + स -> ष: सिषेव, सुषाव, तुष्टाव)
    let rootForLit: ReadonlyArray<string> = rootPh;
    if ((shortV === 'इ' || shortV === 'उ') && rootForLit[0] === 'स') {
      const nextR = rootForLit[1] ?? '';
      if (ACH_SVARA.has(nextR) || nextR === 'य' || nextR === 'व') {
        rootForLit = ['ष', ...rootForLit.slice(1)];
      } else if (nextR === 'त' || nextR === 'थ') {
        rootForLit = ['ष', nextR === 'त' ? 'ट' : 'ठ', ...rootForLit.slice(2)];
      }
    }

    if (last === 'आ' || last === 'ऐ' || last === 'ए' || last === 'ओ') {
      // 7.1.34 आत औ णलः
      p3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -1), 'औ']);
      a3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -1), 'ए']);
      litSutras.push('7.1.34');
    } else if (!isCons) {
      // 7.2.115 अचो ञ्णिति (इ/ई→आय्+अ, उ/ऊ→आव्+अ, ऋ/ॠ→आर्+अ)
      const vrEnd =
        last === 'इ' || last === 'ई'
          ? ['आ', 'य', 'अ']
          : last === 'उ' || last === 'ऊ'
            ? ['आ', 'व', 'अ']
            : last === 'ऋ' || last === 'ॠ'
              ? ['आ', 'र', 'अ']
              : [last];
      const weakV = last === 'ई' ? 'इ' : last === 'ऊ' ? 'उ' : last === 'ॠ' ? 'ऋ' : last;
      p3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -1), ...vrEnd]);
      a3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -1), weakV, 'ए']);
      litSutras.push('7.2.115');
    } else if (first === 'अ' && rootForLit.length === 2) {
      // 6.1.101 अकः सवर्णे दीर्घः (अद् -> आद, अत् -> आत)
      p3Sg = composeDevanagari(['आ', last, 'अ']);
      a3Sg = composeDevanagari(['आ', last, 'ए']);
      litSutras.push('6.1.101');
    } else if (first === 'इ' && rootForLit.length === 2) {
      // इष् -> इयेष
      p3Sg = composeDevanagari(['इ', 'य', 'ए', last, 'अ']);
      a3Sg = composeDevanagari(['इ', 'य', last, 'ए']);
    } else if (first === 'उ' && rootForLit.length === 2) {
      // उष् -> उवोष
      p3Sg = composeDevanagari(['उ', 'व', 'ओ', last, 'अ']);
      a3Sg = composeDevanagari(['उ', 'व', last, 'ए']);
    } else if ((first === 'अ' || first === 'ऋ') && rootForLit.length >= 3) {
      // 7.4.70 अत आदेः / ऋश्च (अर्द् -> आनर्द, ऋष् -> आनर्ष)
      p3Sg = composeDevanagari(['आ', 'न', ...(first === 'ऋ' ? ['अ', 'र'] : ['अ']), ...rootForLit.slice(1), 'अ']);
      a3Sg = composeDevanagari(['आ', 'न', ...(first === 'ऋ' ? ['अ', 'र'] : ['अ']), ...rootForLit.slice(1), 'ए']);
      litSutras.push('7.4.70');
    } else if (rootForLit.length >= 3 && CONSONANTS.has(rootForLit[rootForLit.length - 3] ?? '')) {
      const pen = rootForLit[rootForLit.length - 2] ?? '';
      if (pen === 'अ') {
        // 7.2.116 अत उपधायाः (पठ् -> पपाठ, तन् -> ततान)
        p3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -2), 'आ', last, 'अ']);
        // 6.4.120 अत एकहल्मध्येऽनादेशादेर्लिटि (यत् -> येते, दध् -> देधे, पच् -> पेचे)
        const isAnadeshaAdi =
          rootForLit.length === 3 &&
          plainC === rootForLit[0] &&
          rootForLit[0] !== 'व' &&
          rootForLit[0] !== 'श';
        a3Sg = isAnadeshaAdi
          ? composeDevanagari([rootForLit[0]!, 'ए', last, 'ए'])
          : composeDevanagari([...abhyasa, ...rootForLit, 'ए']);
        litSutras.push(isAnadeshaAdi ? '6.4.120' : '7.2.116');
      } else if (pen === 'इ' || pen === 'उ' || pen === 'ऋ') {
        // 7.3.86 पुगन्तलघूपधस्य च (रुध् -> रुरोध, तुद् -> तुतोद, भिद् -> बिभेद)
        const gun = decomposeDevanagari(GUNA_MAP[pen]!);
        p3Sg = composeDevanagari([...abhyasa, ...rootForLit.slice(0, -2), ...gun, last, 'अ']);
        a3Sg = composeDevanagari([...abhyasa, ...rootForLit, 'ए']);
        litSutras.push('7.3.86');
      } else {
        p3Sg = composeDevanagari([...abhyasa, ...rootForLit, 'अ']);
        a3Sg = composeDevanagari([...abhyasa, ...rootForLit, 'ए']);
      }
    } else {
      // Heavy penultimate syllable (चिन्त्, स्पर्ध्, रक्ष्, गाध्, बाध्)
      p3Sg = composeDevanagari([...abhyasa, ...rootForLit, 'अ']);
      a3Sg = composeDevanagari([...abhyasa, ...rootForLit, 'ए']);
    }
    litSutras.push('6.1.8', pada === 'P' ? '3.4.82' : '3.4.81');
  }

  const surf = pada === 'P' ? p3Sg : a3Sg;
  const makeCell = (pIdx: number, vIdx: number, text: string): DhatuSynthCell => ({
    purushaIndex: pIdx,
    vachanaIndex: vIdx,
    surface: text,
    steps: [{ stage: `${rootDisplay} + लिट् → ${text}`, sutras: litSutras }],
  });
  const base3 = surf.split(',')[0] ?? surf;
  return {
    id: 'lit',
    label: 'लिट्',
    english: 'Perfect (परोक्षे)',
    sutraRef: '3.2.115',
    rows: [
      [makeCell(0, 0, surf), makeCell(0, 1, `${base3}तुः`), makeCell(0, 2, `${base3}ुः`)],
      [makeCell(1, 0, `${base3}थ`), makeCell(1, 1, `${base3}थुः`), makeCell(1, 2, base3)],
      [makeCell(2, 0, surf), makeCell(2, 1, `${base3}व`), makeCell(2, 2, `${base3}म`)],
    ],
  };
}

function buildExtendedLakaras(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  pada: DhatuSynthPada,
  effectivePada: DhatuSynthPada,
  lrutTable: DhatuSynthLakaraTable,
): ReadonlyArray<DhatuSynthLakaraTable> {
  // 1. लुट् (3.1.33 स्यतासी लृलुटोः) — periphrastic future
  const tritaBase = buildKrdantaAgentStem(rootDisplay, rootPh);
  const lutRowsRaw = [
    [`${tritaBase}ता`, `${tritaBase}तारौ`, `${tritaBase}तारः`],
    [`${tritaBase}तासि`, `${tritaBase}तास्थः`, `${tritaBase}तास्थ`],
    [`${tritaBase}तास्मि`, `${tritaBase}तास्वः`, `${tritaBase}तास्मः`],
  ] as const;
  const lutTable: DhatuSynthLakaraTable = {
    id: 'lut',
    label: 'लुट्',
    english: 'Periphrastic Future',
    sutraRef: '3.1.33',
    rows: lutRowsRaw.map((row, rIdx) => [
      { purushaIndex: rIdx, vachanaIndex: 0, surface: row[0], steps: [{ stage: `${rootDisplay} + तास्`, sutras: ['3.1.33', '2.4.85'] }] },
      { purushaIndex: rIdx, vachanaIndex: 1, surface: row[1], steps: [{ stage: `${rootDisplay} + तास्`, sutras: ['3.1.33'] }] },
      { purushaIndex: rIdx, vachanaIndex: 2, surface: row[2], steps: [{ stage: `${rootDisplay} + तास्`, sutras: ['3.1.33'] }] },
    ]) as unknown as ReadonlyArray<readonly [DhatuSynthCell, DhatuSynthCell, DhatuSynthCell]>,
  };

  // 2. लृङ् (3.3.139 लिङनिमित्ते लृङ् क्रियातिपत्तौ — अट् + लृट् base + लङ् endings)
  const lrungRows = lrutTable.rows.map((row, rIdx) =>
    row.map((cell, cIdx) => {
      const noTi = cell.surface
        .replace(/ति$/, 'त्')
        .replace(/तः$/, 'ताम्')
        .replace(/न्ति$/, 'न्')
        .replace(/सि$/, 'ः')
        .replace(/थः$/, 'तम्')
        .replace(/थ$/, 'त')
        .replace(/ामि$/, 'म्')
        .replace(/आमि$/, 'अम्')
        .replace(/मि$/, 'म्')
        .replace(/वः$/, 'व')
        .replace(/मः$/, 'म');
      const atmLrungStem = cell.surface
        .replace(/न्ते$/, 'न्त')
        .replace(/यते$/, 'यत')
        .replace(/येते$/, 'येताम्')
        .replace(/से$/, 'थाः')
        .replace(/येथे$/, 'येथाम्')
        .replace(/ध्वे$/, 'ध्वम्')
        .replace(/ावहे$/, 'आवहि')
        .replace(/ामहे$/, 'आमहि');
      const augmented = joinWithAOrAtAugment(decomposeDevanagari(noTi));
      const augmentedAtm = joinWithAOrAtAugment(decomposeDevanagari(atmLrungStem));
      return {
        purushaIndex: rIdx,
        vachanaIndex: cIdx,
        surface: effectivePada === 'P' ? augmented : augmentedAtm,
        steps: [
          { stage: `${rootDisplay} + स्य (लृङ्)`, sutras: ['3.3.139'] },
          { stage: effectivePada === 'P' ? augmented : augmentedAtm, sutras: ['6.4.71'] },
        ],
      };
    }),
  ) as unknown as ReadonlyArray<readonly [DhatuSynthCell, DhatuSynthCell, DhatuSynthCell]>;
  const lrungTable: DhatuSynthLakaraTable = {
    id: 'lrung',
    label: 'लृङ्',
    english: 'Conditional',
    sutraRef: '3.3.139',
    rows: lrungRows,
  };

  // 3. आशीर्लिङ् (3.4.116 लिङाशिषि + यासुट् कित्)
  const last = rootPh[rootPh.length - 1] ?? '';
  const ashirBase =
    rootDisplay === 'दा' || rootDisplay === 'धा'
      ? [...rootPh.slice(0, -1), 'ए', 'य']
      : rootDisplay === 'स्था'
        ? [...rootPh.slice(0, -1), 'ए', 'य']
        : rootDisplay === 'कृ'
          ? [...rootPh.slice(0, -1), 'र', 'इ', 'य']
          : last === 'उ'
            ? [...rootPh.slice(0, -1), 'ऊ', 'य']
            : [...rootPh, 'य'];
  const ashirEndings: ReadonlyArray<ReadonlyArray<string>> = [
    ['आ', 'त'],
    ['आ', 'स', 'त', 'आ', 'म'],
    ['आ', 'स', 'उ', 'ः'],
    ['आ', 'ः'],
    ['आ', 'स', 'त', 'म'],
    ['आ', 'स', 'त'],
    ['आ', 'स', 'अ', 'म'],
    ['आ', 'स', 'व'],
    ['आ', 'स', 'म'],
  ];
  const ashirAtmEndings = [
    'षीष्ट',
    'षीयास्ताम्',
    'षीरन्',
    'षीष्ठाः',
    'षीयास्थाम्',
    'षीध्वम्',
    'षीय',
    'षीवहि',
    'षीमहि',
  ] as const;
  const rootAshirAtmStem =
    last === 'आ'
      ? `${composeDevanagari([...rootPh.slice(0, -1), 'आ'])}सी`
      : last === 'अ'
        ? composeDevanagari([...rootPh.slice(0, -1), 'इ'])
        : composeDevanagari(rootPh);
  const ashirRows: DhatuSynthCell[] = ashirEndings.map((end, idx) => {
    const pIdx = Math.floor(idx / 3);
    const vIdx = idx % 3;
    const surf = composeDevanagari([...ashirBase, ...end]);
    const atmEnd = ashirAtmEndings[idx]!;
    const atmSurf =
      last === 'आ'
        ? `${composeDevanagari(rootPh)}${atmEnd.replace(/^ष/, 'स')}`
        : `${rootAshirAtmStem}${last === 'अ' ? 'ष' + atmEnd.slice(1) : atmEnd}`;
    return {
      purushaIndex: pIdx,
      vachanaIndex: vIdx,
      surface: pada === 'P' ? surf : atmSurf,
      steps: [{ stage: pada === 'P' ? surf : atmSurf, sutras: ['3.4.116', pada === 'P' ? '3.4.104' : '3.4.102'] }],
    };
  });
  const ashirTable: DhatuSynthLakaraTable = {
    id: 'ashirling',
    label: 'आशीर्लिङ्',
    english: 'Benedictive',
    sutraRef: '3.4.116',
    rows: [
      [ashirRows[0]!, ashirRows[1]!, ashirRows[2]!],
      [ashirRows[3]!, ashirRows[4]!, ashirRows[5]!],
      [ashirRows[6]!, ashirRows[7]!, ashirRows[8]!],
    ],
  };

  return [lutTable, lrungTable, ashirTable];
}

function buildKrdantaAgentStem(rootDisplay: string, rootPh: ReadonlyArray<string>): string {
  const irreg = IRREG_KRDANTA_OVERRIDES[rootDisplay];
  if (irreg?.tumunStem) return irreg.tumunStem;
  const last = rootPh[rootPh.length - 1] ?? '';
  const isCons = CONSONANTS.has(last);
  const isSetRoot = SET_VOWEL_ROOTS.has(rootDisplay) || (isCons && !ANIT_CONSONANT_TUMUN.has(rootDisplay));
  if (last === 'आ') return rootDisplay;
  if (isSetRoot) {
    return composeDevanagari([...applyGunaToEndOrLaghu(rootPh, true, true).ph, 'इ']);
  }
  return composeDevanagari(applyGunaToEndOrLaghu(rootPh, true, false).ph);
}

function buildExtendedKrdantas(
  rootDisplay: string,
  rootPh: ReadonlyArray<string>,
  ganaCode: DhatuGanaCode,
  voice: DhatuSynthVoice,
  anubandhaFlags: ReadonlyArray<string> = [],
): ReadonlyArray<DhatuKrdantaItem> {
  const last = rootPh[rootPh.length - 1] ?? '';
  const isCons = CONSONANTS.has(last);
  const isSetRoot = SET_VOWEL_ROOTS.has(rootDisplay) || (isCons && !ANIT_CONSONANT_TUMUN.has(rootDisplay));

  // G10 (curādi णिच्) preserves णिच् + इटागम in तृच् (चोरयिता)
  const nichRoot = applyVriddhiOrGunaForNich(rootPh, anubandhaFlags);
  const agentBase = buildKrdantaAgentStem(rootDisplay, rootPh);
  const trchForm =
    ganaCode === '10'
      ? composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'आ'])
      : `${agentBase}ता`; // तृच् प्रथमा एकवचन (दातृ -> दाता, भू -> भविता, पठ् -> पठिता)

  const ktaStem = buildNishthaStem(rootDisplay, rootPh, isSetRoot, ganaCode, anubandhaFlags);
  const ktavatuForm = `${ktaStem}वान्`; // 3.2.102 क्तवतु

  // ण्वुल् (3.1.133): अचोऽञ्णिति वृद्धि (7.2.115) / उपधा वृद्धि (7.2.116) + युक् (7.3.33 आतो युक्) + अकः
  const nvulForm =
    voice === 'nich_kartari'
      ? applyRootNatva(composeDevanagari([...nichRoot, 'अ', 'य', 'इ', 'त', 'आ']), rootPh.length).text
      : last === 'आ'
        ? `${rootDisplay}यकः`
        : applyRootNatva(composeDevanagari([...nichRoot, 'अ', 'क', 'अ', 'ः']), rootPh.length).text;

  // ल्युट् (3.3.115 ल्युट् च + युवरनाकौ 7.1.1 -> अनम्)
  const gunVocalic = applyGunaToEndOrLaghu(rootPh, true, true);
  const lyutPh = last === 'आ' ? [...rootPh, 'न', 'अ', 'म'] : [...gunVocalic.ph, 'अ', 'न', 'अ', 'म'];
  const lyutForm = applyRootNatva(composeDevanagari(lyutPh), rootPh.length).text;

  // शानच् (3.2.124 + 7.2.82 आनो महः): पचमानः, वर्धमानः, कुर्वाणः
  const shanachBase =
    rootDisplay === 'कृ'
      ? 'कुर्वाणः'
      : last === 'आ'
        ? `${rootDisplay}नानः`
        : composeDevanagari([...gunVocalic.ph, 'अ', 'म', 'आ', 'न', 'अ', 'ः']);

  return [
    { pratyaya: 'क्तवतु (Active past)', sutraId: '3.2.102', form: ktavatuForm, role: 'Did <verb>' },
    { pratyaya: 'तृच् (Agent noun)', sutraId: '3.1.133', form: trchForm, role: 'Doer of <verb>' },
    { pratyaya: 'ण्वुल् (अकः · 7.1.1)', sutraId: '3.1.133', form: nvulForm, role: 'Agent / Maker' },
    { pratyaya: 'ल्युट् (अनम् · 7.1.1)', sutraId: '3.3.115', form: lyutForm, role: 'Act of <verbing>' },
    { pratyaya: 'शानच् (Ātmane part.)', sutraId: '3.2.124', form: shanachBase, role: 'Doing (Ātmane)' },
  ];
}

export interface UpasargaGatiItem {
  readonly prefix: string;
  readonly kind: 'UPASARGA' | 'GATI';
  readonly meaning: string;
  readonly sutraId: string;
}

export const UPASARGA_GATI_PREFIXES: ReadonlyArray<UpasargaGatiItem> = [
  { prefix: 'प्र', kind: 'UPASARGA', meaning: 'forward, forth, intense', sutraId: '1.4.59' },
  { prefix: 'परा', kind: 'UPASARGA', meaning: 'away, back, reversal', sutraId: '1.4.59' },
  { prefix: 'अप', kind: 'UPASARGA', meaning: 'off, away, detraction', sutraId: '1.4.59' },
  { prefix: 'सम्', kind: 'UPASARGA', meaning: 'together, thoroughly', sutraId: '1.4.59' },
  { prefix: 'अनु', kind: 'UPASARGA', meaning: 'after, along, following', sutraId: '1.4.59' },
  { prefix: 'अव', kind: 'UPASARGA', meaning: 'down, off, grasp', sutraId: '1.4.59' },
  { prefix: 'निः', kind: 'UPASARGA', meaning: 'out, without', sutraId: '1.4.59' },
  { prefix: 'दुः', kind: 'UPASARGA', meaning: 'hard, ill, difficult', sutraId: '1.4.59' },
  { prefix: 'वि', kind: 'UPASARGA', meaning: 'apart, diverse, special', sutraId: '1.4.59' },
  { prefix: 'आ', kind: 'UPASARGA', meaning: 'near, up to, reverse (आङ्)', sutraId: '1.4.59' },
  { prefix: 'नि', kind: 'UPASARGA', meaning: 'in, down, under', sutraId: '1.4.59' },
  { prefix: 'अधि', kind: 'UPASARGA', meaning: 'above, over, mastery', sutraId: '1.4.59' },
  { prefix: 'अपि', kind: 'UPASARGA', meaning: 'near, upon, cover', sutraId: '1.4.59' },
  { prefix: 'अति', kind: 'UPASARGA', meaning: 'beyond, excess', sutraId: '1.4.59' },
  { prefix: 'सु', kind: 'UPASARGA', meaning: 'well, good, easy', sutraId: '1.4.59' },
  { prefix: 'उत्', kind: 'UPASARGA', meaning: 'up, upwards, out', sutraId: '1.4.59' },
  { prefix: 'अभि', kind: 'UPASARGA', meaning: 'towards, facing', sutraId: '1.4.59' },
  { prefix: 'प्रति', kind: 'UPASARGA', meaning: 'back, towards, every', sutraId: '1.4.59' },
  { prefix: 'परि', kind: 'UPASARGA', meaning: 'around, completely', sutraId: '1.4.59' },
  { prefix: 'उप', kind: 'UPASARGA', meaning: 'near, subordinate', sutraId: '1.4.59' },
  { prefix: 'नमस्', kind: 'GATI', meaning: 'bowing / saluting (1.4.71)', sutraId: '1.4.60' },
  { prefix: 'पुरस्', kind: 'GATI', meaning: 'placing in front (1.4.67)', sutraId: '1.4.67' },
  { prefix: 'अलम्', kind: 'GATI', meaning: 'adorning / suffices (1.4.64)', sutraId: '1.4.64' },
  { prefix: 'आविः', kind: 'GATI', meaning: 'manifesting (1.4.72)', sutraId: '1.4.60' },
  { prefix: 'प्रादुः', kind: 'GATI', meaning: 'becoming visible', sutraId: '1.4.60' },
  { prefix: 'स्वी', kind: 'GATI', meaning: 'accepting (ऊर्यादि 1.4.61)', sutraId: '1.4.61' },
];

/**
 * Joins an Upasarga/Gati onto a conjugated verbal form using internal Sandhi
 * plus 8.4.14 (णत्व of न् after प्र/परा/निः/दुः) and उत्+स्था स-लोप (8.4.61).
 */
export function prefixVerbWithUpasargaOrGati(
  rawPrefix: string,
  rawVerbSurface: string,
): { readonly surface: string; readonly sutras: ReadonlyArray<string> } {
  const prefix = normalizePaninianScript(rawPrefix).text;
  const verb = normalizePaninianScript(rawVerbSurface).text;
  if (!prefix || !verb) return { surface: verb, sutras: [] };

  // 8.4.61 उदः स्थास्तम्भोः पूर्वस्य (उत् + स्था -> उत्तिष्ठति, उत्थानम्)
  let adjVerb = verb;
  const extra: string[] = [];
  if (prefix === 'उत्' && verb.startsWith('स्था')) {
    adjVerb = verb.replace(/^स्था/, 'था');
    extra.push('8.4.61');
  } else if (prefix === 'उत्' && verb.startsWith('तिष्ठ')) {
    extra.push('8.4.61');
  }

  // 8.4.14 उपसर्गस्य समासेऽनचः / नेर्गदनदपत (प्र/परा/निः/दुः + न -> ण, परि + नय -> परिणय)
  if ((prefix === 'प्र' || prefix === 'परा' || prefix === 'निः' || prefix === 'दुः' || prefix === 'परि') && adjVerb.startsWith('न')) {
    adjVerb = `ण${adjVerb.slice(1)}`;
    extra.push('8.4.14');
  }

  // 8.3.43 / नमस् + करोति / पुरस् + करोति
  if ((prefix === 'नमस्' || prefix === 'पुरस्') && adjVerb.startsWith('क')) {
    const joined = `${prefix}${adjVerb}`;
    return { surface: joined, sutras: ['1.4.60', '8.3.46', ...extra] };
  }

  const sandhi = synthesizeSandhi(prefix, adjVerb, { internalSamasa: true });
  return {
    surface: sandhi.joined,
    sutras: ['1.4.59', ...(sandhi.sutraRef ? [sandhi.sutraRef] : []), ...extra],
  };
}

export type NamadhatuPratyayaId = 'kyach' | 'kamyach' | 'kyang';

export interface NamadhatuResult {
  readonly nounStem: string;
  readonly pratyayaLabel: string;
  readonly sutraRef: string;
  readonly dhatuStem: string;
  readonly present3Sg: string;
  readonly present3Du: string;
  readonly present3Pl: string;
  readonly tumun: string;
  readonly morpheme: PaninianMorpheme;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

/**
 * Synthesizes Nāmadhātu (Denominative) verbs (`3.1.8–3.1.30`) directly from nouns.
 */
export function synthesizeNamadhatuParadigm(
  rawNounStem: string,
  pratyaya: NamadhatuPratyayaId = 'kyach',
): NamadhatuResult {
  const noun = normalizePaninianScript(rawNounStem).text || 'पुत्र';
  const ph = decomposeDevanagari(noun);
  const last = ph[ph.length - 1] ?? '';

  if (pratyaya === 'kamyach') {
    const dhatuStem = `${noun}काम्य`;
    const basePh = decomposeDevanagari(dhatuStem);
    const stemConsPh = basePh[basePh.length - 1] === 'अ' ? basePh.slice(0, -1) : basePh;
    const lat3Sg = composeDevanagari([...stemConsPh, 'अ', 'त', 'इ']);
    return {
      nounStem: noun,
      pratyayaLabel: 'काम्यच् (आत्मनः इच्छायाम्)',
      sutraRef: '3.1.9',
      dhatuStem: `${dhatuStem}त्`,
      present3Sg: lat3Sg,
      present3Du: composeDevanagari([...stemConsPh, 'अ', 'त', 'अ', 'ः']),
      present3Pl: composeDevanagari([...stemConsPh, 'अ', 'न', 'त', 'इ']),
      tumun: composeDevanagari([...stemConsPh, 'इ', 'त', 'उ', 'म']),
      morpheme: createPaninianMorpheme({ surfaceNfc: dhatuStem, baseKind: 'SANADYANTA_DHATU', domain: 'PANINI_PRAKRIYA' }),
      steps: [
        { stage: `${noun} + काम्यच् (पुत्रमिच्छति)`, sutras: ['3.1.9', '3.1.32'] },
        { stage: lat3Sg, sutras: ['3.1.68', '3.4.78'] },
      ],
    };
  }

  if (pratyaya === 'kyang') {
    // 3.1.11 कर्तुः क्यङ् सलोपश्च + 7.4.25 अकृत्सार्वधातुकयोर्दीर्घः
    const noFinalS = last === 'स' ? ph.slice(0, -1) : ph;
    const stemBase = (noFinalS[noFinalS.length - 1] === 'अ' || noFinalS[noFinalS.length - 1] === 'आ')
      ? [...noFinalS.slice(0, -1), 'आ', 'य']
      : [...noFinalS, 'य'];
    const dhatuStem = composeDevanagari(stemBase);
    return {
      nounStem: noun,
      pratyayaLabel: 'क्यङ् (उपमानादाचारे · आत्मनेपद)',
      sutraRef: '3.1.11',
      dhatuStem,
      present3Sg: composeDevanagari([...stemBase, 'अ', 'त', 'ए']),
      present3Du: composeDevanagari([...stemBase, 'ए', 'त', 'ए']),
      present3Pl: composeDevanagari([...stemBase, 'अ', 'न', 'त', 'ए']),
      tumun: composeDevanagari([...stemBase, 'इ', 'त', 'उ', 'म']),
      morpheme: createPaninianMorpheme({ surfaceNfc: dhatuStem, baseKind: 'SANADYANTA_DHATU', domain: 'PANINI_PRAKRIYA' }),
      steps: [
        { stage: `${noun} + क्यङ् (सलोपः + दीर्घः)`, sutras: ['3.1.11', '7.4.25'] },
        { stage: composeDevanagari([...stemBase, 'अ', 'त', 'ए']), sutras: ['1.3.12', '3.4.78'] },
      ],
    };
  }

  // क्यच् (3.1.8 सुप आत्मनः क्यच् + 7.4.33 क्यचि च अ→ई, 7.4.27 रीङ् ऋतः)
  const kyachBase =
    last === 'अ' || last === 'आ'
      ? [...ph.slice(0, -1), 'ई', 'य']
      : last === 'ऋ'
        ? [...ph.slice(0, -1), 'र', 'ई', 'य']
        : [...ph, 'य'];
  const dhatuStem = composeDevanagari(kyachBase);
  return {
    nounStem: noun,
    pratyayaLabel: 'क्यच् (आत्मन इच्छायाम्)',
    sutraRef: '3.1.8',
    dhatuStem,
    present3Sg: composeDevanagari([...kyachBase, 'अ', 'त', 'इ']),
    present3Du: composeDevanagari([...kyachBase, 'अ', 'त', 'अ', 'ः']),
    present3Pl: composeDevanagari([...kyachBase, 'अ', 'न', 'त', 'इ']),
    tumun: composeDevanagari([...kyachBase, 'इ', 'त', 'उ', 'म']),
    morpheme: createPaninianMorpheme({ surfaceNfc: dhatuStem, baseKind: 'SANADYANTA_DHATU', domain: 'PANINI_PRAKRIYA' }),
    steps: [
      { stage: `${noun} + क्यच् (क्यचि च इत्त्वम्)`, sutras: ['3.1.8', '7.4.33'] },
      { stage: composeDevanagari([...kyachBase, 'अ', 'त', 'इ']), sutras: ['3.1.68', '3.4.78'] },
    ],
  };
}
