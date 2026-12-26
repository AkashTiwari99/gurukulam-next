/**
 * First-principles, Sūtra-driven Pāṇinian Subanta (Nominal Declension) Machine.
 *
 * Synthesizes all 24 declension forms (8 Vibhaktis × 3 Vachanas) and step-by-step
 * Aṣṭādhyāyī Prakriyā derivations for ANY Sanskrit prātipadika (stem), without
 * relying on pre-baked static dictionary tables, and performs verified reverse
 * morphological analysis on arbitrary inflected words.
 */

import {
  ACH_SVARA,
  CONSONANTS,
  IN_KU_SHATVA,
  NATVA_ALLOWED_INTERVENING,
  decomposeDevanagari,
} from '@/lib/grammar/devanagariPhonology';
import {
  createPaninianMorpheme,
  normalizePaninianScript,
  validateMorphologicalAttachment,
  type BaseEntityKind,
  type PaninianMorpheme,
  type PratyayaKind,
} from '@/lib/panini/paniniCategoryGuards';

export type SubantaParadigmId =
  | 'a_p'
  | 'a_n'
  | 'aa_s'
  | 'i_p'
  | 'i_s'
  | 'i_n'
  | 'ii_s'
  | 'ii_p'
  | 'ii_p_iyan'
  | 'u_p'
  | 'u_s'
  | 'u_n'
  | 'uu_s'
  | 'uu_p'
  | 'r_p_pitri'
  | 'r_p_datri'
  | 'r_s_matri'
  | 'matup_p'
  | 'matup_n'
  | 'shatr_p'
  | 't_p'
  | 'c_p'
  | 'j_p'
  | 'sh_p'
  | 'ss_p'
  | 'an_p'
  | 'an_n'
  | 'in_p'
  | 'in_n'
  | 'as_p'
  | 'iyasun'
  | 'as_n'
  | 'sarva_p'
  | 'sarva_s'
  | 'sarva_n';

export interface SubantaParadigmMeta {
  readonly id: SubantaParadigmId;
  readonly sanskritName: string;
  readonly exemplar: string;
  readonly linga: 'P' | 'S' | 'N';
  readonly endingDescription: string;
}

export interface PrakriyaDerivationStep {
  readonly stage: string;
  readonly sutras: ReadonlyArray<string>;
}

export interface GeneratedSubantaCell {
  readonly vibhaktiIndex: number; // 0..7 (प्रथमा..सम्बोधन)
  readonly vachanaIndex: number;  // 0..2 (एक/द्वि/बहु)
  readonly surface: string;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

export interface GeneratedSubantaParadigm {
  readonly stem: string;
  readonly paradigm: SubantaParadigmMeta;
  readonly cells: ReadonlyArray<GeneratedSubantaCell>; // 24 cells
  readonly rows: ReadonlyArray<readonly [GeneratedSubantaCell, GeneratedSubantaCell, GeneratedSubantaCell]>;
}

export interface ReverseSubantaAnalysis {
  readonly inputWord: string;
  readonly stem: string;
  readonly paradigm: SubantaParadigmMeta;
  readonly vibhaktiIndex: number;
  readonly vachanaIndex: number;
  readonly generated: GeneratedSubantaParadigm;
}

export const SUBANTA_PARADIGMS: ReadonlyArray<SubantaParadigmMeta> = [
  { id: 'a_p', sanskritName: 'अकारान्त पुंल्लिङ्ग', exemplar: 'रामवत्', linga: 'P', endingDescription: 'Ends in अ (m.)' },
  { id: 'a_n', sanskritName: 'अकारान्त नपुंसकलिङ्ग', exemplar: 'फलवत्', linga: 'N', endingDescription: 'Ends in अ (n.)' },
  { id: 'aa_s', sanskritName: 'आकारान्त स्त्रीलिङ्ग', exemplar: 'रमावत्', linga: 'S', endingDescription: 'Ends in आ (f.)' },
  { id: 'i_p', sanskritName: 'इकारान्त पुंल्लिङ्ग', exemplar: 'हरिवत्', linga: 'P', endingDescription: 'Ends in इ (m.)' },
  { id: 'i_s', sanskritName: 'इकारान्त स्त्रीलिङ्ग', exemplar: 'मतिवत्', linga: 'S', endingDescription: 'Ends in इ (f.)' },
  { id: 'i_n', sanskritName: 'इकारान्त नपुंसकलिङ्ग', exemplar: 'वारिवत्', linga: 'N', endingDescription: 'Ends in इ (n.)' },
  { id: 'ii_s', sanskritName: 'ईकारान्त स्त्रीलिङ्ग', exemplar: 'नदीवत्', linga: 'S', endingDescription: 'Ends in ई (f.)' },
  { id: 'ii_p', sanskritName: 'ईकारान्त पुंल्लिङ्ग', exemplar: 'अग्रणीवत् (1.4.4)', linga: 'P', endingDescription: 'Ends in ई (m.)' },
  { id: 'ii_p_iyan', sanskritName: 'ईकारान्त पुंल्लिङ्ग (इयङ्)', exemplar: 'सुधीवत् (6.4.77)', linga: 'P', endingDescription: 'Ends in ई (m. root-noun)' },
  { id: 'u_p', sanskritName: 'उकारान्त पुंल्लिङ्ग', exemplar: 'गुरुवत्', linga: 'P', endingDescription: 'Ends in उ (m.)' },
  { id: 'u_s', sanskritName: 'उकारान्त स्त्रीलिङ्ग', exemplar: 'धेनुवत्', linga: 'S', endingDescription: 'Ends in उ (f.)' },
  { id: 'u_n', sanskritName: 'उकारान्त नपुंसकलिङ्ग', exemplar: 'मधुवत्', linga: 'N', endingDescription: 'Ends in उ (n.)' },
  { id: 'uu_s', sanskritName: 'ऊकारान्त स्त्रीलिङ्ग', exemplar: 'वधूवत्', linga: 'S', endingDescription: 'Ends in ऊ (f.)' },
  { id: 'uu_p', sanskritName: 'ऊकारान्त पुंल्लिङ्ग (उवङ्)', exemplar: 'अग्निभूवत् (6.4.77)', linga: 'P', endingDescription: 'Ends in ऊ (m. root-noun)' },
  { id: 'r_p_pitri', sanskritName: 'ऋकारान्त पुंल्लिङ्ग', exemplar: 'पितृवत्', linga: 'P', endingDescription: 'Ends in ऋ (kinship m.)' },
  { id: 'r_p_datri', sanskritName: 'ऋकारान्त पुंल्लिङ्ग (तृच्)', exemplar: 'दातृवत्', linga: 'P', endingDescription: 'Ends in ऋ (agentive m.)' },
  { id: 'r_s_matri', sanskritName: 'ऋकारान्त स्त्रीलिङ्ग', exemplar: 'मातृवत्', linga: 'S', endingDescription: 'Ends in ऋ (f.)' },
  { id: 'matup_p', sanskritName: 'मतुप्/वतुप् पुंल्लिङ्ग', exemplar: 'भगवत्वत्', linga: 'P', endingDescription: 'Ends in मत्/वत् (m.)' },
  { id: 'matup_n', sanskritName: 'मतुप्/वतुप् नपुंसकलिङ्ग', exemplar: 'भगवत्वत् (नपुं)', linga: 'N', endingDescription: 'Ends in मत्/वत् (n.)' },
  { id: 'shatr_p', sanskritName: 'शतृ पुंल्लिङ्ग', exemplar: 'गच्छत्वत् (7.1.70)', linga: 'P', endingDescription: 'Present participle -अत् (m.)' },
  { id: 't_p', sanskritName: 'तकारान्त पुंल्लिङ्ग', exemplar: 'मरुत्वत्', linga: 'P', endingDescription: 'Ends in त्/द् (m.)' },
  { id: 'c_p', sanskritName: 'चकारान्त पुंल्लिङ्ग', exemplar: 'वाच्/अञ्च्वत् (8.2.30)', linga: 'P', endingDescription: 'Ends in च् (m.)' },
  { id: 'j_p', sanskritName: 'जकारान्त पुंल्लिङ्ग', exemplar: 'भाज्वत् (8.2.30)', linga: 'P', endingDescription: 'Ends in ज् (m.)' },
  { id: 'sh_p', sanskritName: 'शकारान्त पुंल्लिङ्ग', exemplar: 'दृश्वत् (8.2.36)', linga: 'P', endingDescription: 'Ends in श् (m.)' },
  { id: 'ss_p', sanskritName: 'षकारान्त पुंल्लिङ्ग', exemplar: 'गोरक्ष्वत् (8.4.41)', linga: 'P', endingDescription: 'Ends in ष् (m.)' },
  { id: 'an_p', sanskritName: 'नकारान्त पुंल्लिङ्ग', exemplar: 'आत्मन्वत् / राजन्वत्', linga: 'P', endingDescription: 'Ends in अन् (m.)' },
  { id: 'an_n', sanskritName: 'नकारान्त नपुंसकलिङ्ग', exemplar: 'कर्मन्वत् (नपुं)', linga: 'N', endingDescription: 'Ends in अन् (n.)' },
  { id: 'in_p', sanskritName: 'इनन्त पुंल्लिङ्ग', exemplar: 'योगिन्वत् / अज्ञानिन्वत्', linga: 'P', endingDescription: 'Ends in इन् (m.)' },
  { id: 'in_n', sanskritName: 'इनन्त नपुंसकलिङ्ग', exemplar: 'सारकिन्वत् (नपुं)', linga: 'N', endingDescription: 'Ends in इन् (n.)' },
  { id: 'as_p', sanskritName: 'सकारान्त पुंल्लिङ्ग', exemplar: 'अङ्गिरस्वत् (6.4.14)', linga: 'P', endingDescription: 'Ends in अस् (m.)' },
  { id: 'iyasun', sanskritName: 'ईयसुन् पुंल्लिङ्ग', exemplar: 'अणीयस्वत् (6.4.10)', linga: 'P', endingDescription: 'Comparative -ईयस् (m.)' },
  { id: 'as_n', sanskritName: 'सकारान्त नपुंसकलिङ्ग', exemplar: 'मनस्वत्', linga: 'N', endingDescription: 'Ends in अस् (n.)' },
  { id: 'sarva_p', sanskritName: 'सर्वनाम अकारान्त पुंल्लिङ्ग', exemplar: 'सर्ववत् (1.1.27)', linga: 'P', endingDescription: 'Sarvanāma in अ (m.)' },
  { id: 'sarva_s', sanskritName: 'सर्वनाम आकारान्त स्त्रीलिङ्ग', exemplar: 'सर्वावत् (1.1.27)', linga: 'S', endingDescription: 'Sarvanāma in आ (f.)' },
  { id: 'sarva_n', sanskritName: 'सर्वनाम अकारान्त नपुंसकलिङ्ग', exemplar: 'सर्ववत् (नपुं)', linga: 'N', endingDescription: 'Sarvanāma in अ (n.)' },
];

const PARADIGM_MAP: Readonly<Record<SubantaParadigmId, SubantaParadigmMeta>> = Object.fromEntries(
  SUBANTA_PARADIGMS.map((p) => [p.id, p]),
) as Readonly<Record<SubantaParadigmId, SubantaParadigmMeta>>;

const VIRAMA = '\u094D';
const VISARGA = '\u0903';
const ANUSVARA = '\u0902';

const SVARA_TO_MATRA: Readonly<Record<string, string>> = {
  'अ': '',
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

const NATVA_POST_ALLOWED: ReadonlySet<string> = new Set(['य', 'व', 'म', 'न']);

export function getParadigmMeta(id: SubantaParadigmId): SubantaParadigmMeta {
  return PARADIGM_MAP[id];
}

/**
 * Reconstructs NFC Devanagari text from decomposed phoneme sequence.
 */
export function composeDevanagari(phonemes: ReadonlyArray<string>): string {
  let out = '';
  for (let i = 0; i < phonemes.length; i += 1) {
    const ph = phonemes[i];
    if (!ph) continue;
    if (CONSONANTS.has(ph)) {
      const next = phonemes[i + 1];
      if (next !== undefined && SVARA_TO_MATRA[next] !== undefined) {
        out += ph + SVARA_TO_MATRA[next];
        i += 1;
      } else {
        out += ph + VIRAMA;
      }
    } else {
      out += ph;
    }
  }
  return out.normalize('NFC');
}

/**
 * Strips the final phoneme (typically the stem vowel or halanta consonant)
 * and returns the base phoneme array + stripped final phoneme.
 */
function splitStemBase(stem: string): { readonly basePhonemes: string[]; readonly finalPhoneme: string } {
  const phonemes = decomposeDevanagari(stem.normalize('NFC').trim());
  if (phonemes.length === 0) return { basePhonemes: [], finalPhoneme: '' };
  const finalPhoneme = phonemes[phonemes.length - 1] ?? '';
  return { basePhonemes: phonemes.slice(0, -1), finalPhoneme };
}

/**
 * Appends a Devanagari suffix (which may start with a vowel or consonant) onto a phoneme base.
 */
function joinPhonemes(basePhonemes: ReadonlyArray<string>, suffix: string): string {
  const suffixPhonemes = decomposeDevanagari(suffix);
  return composeDevanagari([...basePhonemes, ...suffixPhonemes]);
}

/**
 * Pāṇinian णत्व engine (8.4.1 रषाभ्यां नो णः समानपदे + 8.4.2 अट्कुप्वाङ्नुम्व्यवायेऽपि).
 * Applies `न -> ण` ONLY on the inflectional suffix region (`suffixStartIdx` onward)
 * when triggered by an earlier `र्` or `ष्` with only `अट् / कवर्ग / पवर्ग / आङ् / अनुस्वार`
 * intervening, and respects `8.4.37` (पदन्तस्य न: word-final `न्` never turns to `ण्`).
 */
function applyNatvaToSuffix(
  word: string,
  suffixPhonemeCount: number,
): { readonly text: string; readonly applied: boolean } {
  const phonemes = decomposeDevanagari(word);
  const suffixStart = Math.max(0, phonemes.length - suffixPhonemeCount);
  let trigger = false;
  let changed = false;
  const out = [...phonemes];

  for (let i = 0; i < phonemes.length; i += 1) {
    const ph = phonemes[i] ?? '';

    if (ph === 'र' || ph === 'ष' || ph === 'ऋ' || ph === 'ॠ') {
      trigger = true;
      continue;
    }

    if (i >= suffixStart && ph === 'न' && trigger) {
      const next = phonemes[i + 1];
      // 8.4.37 पदान्तस्य — word-final न् (no following vowel/य/व/म/न) never retroflexes
      const isNonFinal = next !== undefined && (ACH_SVARA.has(next) || NATVA_POST_ALLOWED.has(next));
      if (isNonFinal) {
        out[i] = 'ण';
        changed = true;
        trigger = false;
        continue;
      }
    }

    if (trigger && !NATVA_ALLOWED_INTERVENING.has(ph) && ph !== ANUSVARA) {
      trigger = false;
    }
  }

  return {
    text: changed ? composeDevanagari(out) : word,
    applied: changed,
  };
}

/**
 * Pāṇinian षत्व engine (8.3.59 आदेशप्रत्यययोः) for `7.3` (सुपि):
 * converts `सु` -> `षु` when immediately preceded by `इण्` or `कवर्ग`.
 */
function applySaptamiShatva(stemBeforeSu: string): { readonly suffix: 'षु' | 'सु'; readonly applied: boolean } {
  const phonemes = decomposeDevanagari(stemBeforeSu);
  const last = phonemes[phonemes.length - 1] ?? '';
  if (IN_KU_SHATVA.has(last)) {
    return { suffix: 'षु', applied: true };
  }
  return { suffix: 'सु', applied: false };
}

function makeSteps(
  stem: string,
  sup: string,
  transformations: ReadonlyArray<{ readonly stage: string; readonly sutras: ReadonlyArray<string> }>,
): ReadonlyArray<PrakriyaDerivationStep> {
  return [
    { stage: `${stem} + ${sup}`, sutras: ['4.1.2'] },
    ...transformations,
  ];
}

function buildCell(
  vibhaktiIndex: number,
  vachanaIndex: number,
  surface: string,
  steps: ReadonlyArray<PrakriyaDerivationStep>,
): GeneratedSubantaCell {
  return { vibhaktiIndex, vachanaIndex, surface, steps };
}

/**
 * Checks whether an `अन्`-ending stem undergoes `अल्लोपोऽनः` (6.4.134) in weak vowel cases
 * vs `न संयोगाद्वमन्तात्` (6.4.137, conjunct `म्`/`व्` before `अन्`, e.g. `आत्मन्`).
 */
function shouldDropAnVowelInWeakCases(stem: string): boolean {
  const ph = decomposeDevanagari(stem);
  // Expect [... , C, 'अ', 'न']
  if (ph.length < 4) return false;
  const cBeforeAn = ph[ph.length - 3] ?? '';
  const beforeC = ph[ph.length - 4] ?? '';
  // Conjunct containing म्/व् before अन् preserves अ (6.4.137: आत्मन्, यज्वन्)
  if ((cBeforeAn === 'म' || cBeforeAn === 'व') && CONSONANTS.has(beforeC)) {
    return false;
  }
  return CONSONANTS.has(cBeforeAn);
}

/**
 * Joins `ज` + `न` into `ज्ञ` cleanly (e.g. `राजन्` -> `राज्ञा`) or general `C + न`.
 */
function appendWeakAnCase(baseBeforeAn: ReadonlyArray<string>, caseVowel: string): string {
  return composeDevanagari([...baseBeforeAn, 'न', caseVowel]);
}

function synthesizeAkarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'अ' ? basePhonemes : decomposeDevanagari(stem);
  const s = composeDevanagari(rootBase.concat('अ'));

  const withNatva = (raw: string, suffixCount: number, baseSteps: PrakriyaDerivationStep[]) => {
    const nat = applyNatvaToSuffix(raw, suffixCount);
    const steps = nat.applied
      ? [...baseSteps, { stage: `${nat.text} (णत्वम्)`, sutras: ['8.4.2'] }]
      : baseSteps;
    return { text: nat.text, steps };
  };

  const ena = withNatva(joinPhonemes(rootBase, 'एन'), 2, [
    { stage: `${s} + इन`, sutras: ['7.1.12'] },
    { stage: joinPhonemes(rootBase, 'एन'), sutras: ['6.1.87'] },
  ]);
  const anam = withNatva(joinPhonemes(rootBase, 'आनाम्'), 4, [
    { stage: `${s} + नुट् + आम्`, sutras: ['7.1.54'] },
    { stage: joinPhonemes(rootBase, 'आनाम्'), sutras: ['6.4.3'] },
  ]);
  const eStem = joinPhonemes(rootBase, 'ए');
  const shatva = applySaptamiShatva(eStem);
  const eshu = `${eStem}${shatva.suffix}`;

  const abhyam = joinPhonemes(rootBase, 'आभ्याम्');
  const ebhyah = joinPhonemes(rootBase, 'एभ्यः');
  const ayoh = joinPhonemes(rootBase, 'अयोः');

  return [
    buildCell(0, 0, `${s}${VISARGA}`, makeSteps(s, 'सुँ', [{ stage: `${s} + रुँ`, sutras: ['8.2.66'] }, { stage: `${s}${VISARGA}`, sutras: ['8.3.15'] }])),
    buildCell(0, 1, joinPhonemes(rootBase, 'औ'), makeSteps(s, 'औ', [{ stage: joinPhonemes(rootBase, 'औ'), sutras: ['6.1.88'] }])),
    buildCell(0, 2, joinPhonemes(rootBase, 'आः'), makeSteps(s, 'जस्', [{ stage: joinPhonemes(rootBase, 'आः'), sutras: ['6.1.102', '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, joinPhonemes(rootBase, 'औ'), makeSteps(s, 'औट्', [{ stage: joinPhonemes(rootBase, 'औ'), sutras: ['6.1.88'] }])),
    buildCell(1, 2, joinPhonemes(rootBase, 'आन्'), makeSteps(s, 'शस्', [{ stage: joinPhonemes(rootBase, 'आन्'), sutras: ['6.1.102', '6.1.103'] }])),

    buildCell(2, 0, ena.text, makeSteps(s, 'टा', ena.steps)),
    buildCell(2, 1, abhyam, makeSteps(s, 'भ्याम्', [{ stage: abhyam, sutras: ['7.3.102'] }])),
    buildCell(2, 2, joinPhonemes(rootBase, 'ऐः'), makeSteps(s, 'भिस्', [{ stage: `${s} + ऐस्`, sutras: ['7.1.9'] }, { stage: joinPhonemes(rootBase, 'ऐः'), sutras: ['6.1.88', '8.2.66', '8.3.15'] }])),

    buildCell(3, 0, joinPhonemes(rootBase, 'आय'), makeSteps(s, 'ङे', [{ stage: `${s} + य`, sutras: ['7.1.13'] }, { stage: joinPhonemes(rootBase, 'आय'), sutras: ['7.3.102'] }])),
    buildCell(3, 1, abhyam, makeSteps(s, 'भ्याम्', [{ stage: abhyam, sutras: ['7.3.102'] }])),
    buildCell(3, 2, ebhyah, makeSteps(s, 'भ्यस्', [{ stage: ebhyah, sutras: ['7.3.103', '8.2.66', '8.3.15'] }])),

    buildCell(4, 0, `${joinPhonemes(rootBase, 'आद्')}-${joinPhonemes(rootBase, 'आत्')}`, makeSteps(s, 'ङसिँ', [{ stage: `${s} + आत्`, sutras: ['7.1.12'] }, { stage: `${joinPhonemes(rootBase, 'आद्')}-${joinPhonemes(rootBase, 'आत्')}`, sutras: ['6.1.101', '8.4.56'] }])),
    buildCell(4, 1, abhyam, makeSteps(s, 'भ्याम्', [{ stage: abhyam, sutras: ['7.3.102'] }])),
    buildCell(4, 2, ebhyah, makeSteps(s, 'भ्यस्', [{ stage: ebhyah, sutras: ['7.3.103', '8.2.66', '8.3.15'] }])),

    buildCell(5, 0, `${s}स्य`, makeSteps(s, 'ङस्', [{ stage: `${s}स्य`, sutras: ['7.1.12'] }])),
    buildCell(5, 1, ayoh, makeSteps(s, 'ओस्', [{ stage: ayoh, sutras: ['7.3.104', '8.2.66', '8.3.15'] }])),
    buildCell(5, 2, anam.text, makeSteps(s, 'आम्', anam.steps)),

    buildCell(6, 0, eStem, makeSteps(s, 'ङि', [{ stage: eStem, sutras: ['6.1.87'] }])),
    buildCell(6, 1, ayoh, makeSteps(s, 'ओस्', [{ stage: ayoh, sutras: ['7.3.104', '8.2.66', '8.3.15'] }])),
    buildCell(6, 2, eshu, makeSteps(s, 'सुप्', [{ stage: `${eStem} + सु`, sutras: ['7.3.103'] }, { stage: eshu, sutras: shatva.applied ? ['8.3.59'] : ['8.3.59'] }])),

    buildCell(7, 0, `हे ${s}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: s, sutras: ['6.1.69'] }])),
    buildCell(7, 1, `हे ${joinPhonemes(rootBase, 'औ')}`, makeSteps(s, 'औ', [{ stage: joinPhonemes(rootBase, 'औ'), sutras: ['6.1.88'] }])),
    buildCell(7, 2, `हे ${joinPhonemes(rootBase, 'आः')}`, makeSteps(s, 'जस्', [{ stage: joinPhonemes(rootBase, 'आः'), sutras: ['6.1.102'] }])),
  ];
}

function synthesizeAkarantaNapumsaka(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const masc = synthesizeAkarantaPullinga(stem);
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'अ' ? basePhonemes : decomposeDevanagari(stem);
  const s = composeDevanagari(rootBase.concat('अ'));

  const aniRaw = joinPhonemes(rootBase, 'आनि');
  const aniNat = applyNatvaToSuffix(aniRaw, 3);
  const aniSteps: PrakriyaDerivationStep[] = [
    { stage: `${s} + शि`, sutras: ['7.1.20'] },
    { stage: `${s} + नुम् + इ`, sutras: ['7.1.72'] },
    { stage: aniRaw, sutras: ['6.4.8'] },
    ...(aniNat.applied ? [{ stage: `${aniNat.text} (णत्वम्)`, sutras: ['8.4.2'] }] : []),
  ];

  const nomSg = buildCell(0, 0, `${s}म्`, makeSteps(s, 'सुँ', [{ stage: `${s} + अम्`, sutras: ['7.1.24'] }, { stage: `${s}म्`, sutras: ['6.1.107'] }]));
  const nomDu = buildCell(0, 1, joinPhonemes(rootBase, 'ए'), makeSteps(s, 'औ', [{ stage: `${s} + शी`, sutras: ['7.1.19'] }, { stage: joinPhonemes(rootBase, 'ए'), sutras: ['6.1.87'] }]));
  const nomPl = buildCell(0, 2, aniNat.text, makeSteps(s, 'जस्', aniSteps));

  const accSg = buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }]));
  const accDu = buildCell(1, 1, nomDu.surface, makeSteps(s, 'औट्', [{ stage: `${s} + शी`, sutras: ['7.1.19'] }, { stage: nomDu.surface, sutras: ['6.1.87'] }]));
  const accPl = buildCell(1, 2, aniNat.text, makeSteps(s, 'शस्', aniSteps));

  return [
    nomSg, nomDu, nomPl,
    accSg, accDu, accPl,
    ...masc.slice(6, 21),
    buildCell(7, 0, `हे ${s}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: s, sutras: ['7.1.24', '6.1.69'] }])),
    buildCell(7, 1, `हे ${nomDu.surface}`, nomDu.steps),
    buildCell(7, 2, `हे ${aniNat.text}`, nomPl.steps),
  ];
}

function synthesizeAakarantaStri(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'आ' || finalPhoneme === 'अ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'आ');
  const eForm = joinPhonemes(rootBase, 'ए');
  const aya = joinPhonemes(rootBase, 'अया');

  const anamRaw = `${s}नाम्`;
  const anamNat = applyNatvaToSuffix(anamRaw, 4);

  return [
    buildCell(0, 0, s, makeSteps(s, 'सुँ', [{ stage: s, sutras: ['6.1.68'] }])),
    buildCell(0, 1, eForm, makeSteps(s, 'औ', [{ stage: `${s} + शी`, sutras: ['7.1.18'] }, { stage: eForm, sutras: ['6.1.87'] }])),
    buildCell(0, 2, `${s}${VISARGA}`, makeSteps(s, 'जस्', [{ stage: `${s}${VISARGA}`, sutras: ['6.1.102', '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, eForm, makeSteps(s, 'औट्', [{ stage: `${s} + शी`, sutras: ['7.1.18'] }, { stage: eForm, sutras: ['6.1.87'] }])),
    buildCell(1, 2, `${s}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: `${s}${VISARGA}`, sutras: ['6.1.102', '8.2.66', '8.3.15'] }])),

    buildCell(2, 0, aya, makeSteps(s, 'टा', [{ stage: `${joinPhonemes(rootBase, 'ए')} + आ`, sutras: ['7.3.105'] }, { stage: aya, sutras: ['6.1.78'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, `${s}यै`, makeSteps(s, 'ङे', [{ stage: `${s} + याट् + ए`, sutras: ['7.3.113'] }, { stage: `${s}यै`, sutras: ['6.1.88'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, `${s}याः`, makeSteps(s, 'ङसिँ', [{ stage: `${s} + याट् + अस्`, sutras: ['7.3.113'] }, { stage: `${s}याः`, sutras: ['6.1.101', '8.2.66', '8.3.15'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, `${s}याः`, makeSteps(s, 'ङस्', [{ stage: `${s} + याट् + अस्`, sutras: ['7.3.113'] }, { stage: `${s}याः`, sutras: ['6.1.101', '8.2.66', '8.3.15'] }])),
    buildCell(5, 1, joinPhonemes(rootBase, 'अयोः'), makeSteps(s, 'ओस्', [{ stage: joinPhonemes(rootBase, 'अयोः'), sutras: ['7.3.105', '6.1.78'] }])),
    buildCell(5, 2, anamNat.text, makeSteps(s, 'आम्', [{ stage: `${s} + नुट् + आम्`, sutras: ['7.1.54'] }, ...(anamNat.applied ? [{ stage: `${anamNat.text} (णत्वम्)`, sutras: ['8.4.2'] }] : [])])),

    buildCell(6, 0, `${s}याम्`, makeSteps(s, 'ङि', [{ stage: `${s} + याट् + आम्`, sutras: ['7.3.113', '7.3.116'] }])),
    buildCell(6, 1, joinPhonemes(rootBase, 'अयोः'), makeSteps(s, 'ओस्', [{ stage: joinPhonemes(rootBase, 'अयोः'), sutras: ['7.3.105', '6.1.78'] }])),
    buildCell(6, 2, `${s}सु`, makeSteps(s, 'सुप्', [{ stage: `${s}सु`, sutras: ['4.1.2'] }])),

    buildCell(7, 0, `हे ${AMBARTHA_STEMS.has(s) ? joinPhonemes(rootBase, 'अ') : eForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: AMBARTHA_STEMS.has(s) ? joinPhonemes(rootBase, 'अ') : eForm, sutras: [AMBARTHA_STEMS.has(s) ? '7.3.107' : '7.3.106', '6.1.69'] }])),
    buildCell(7, 1, `हे ${eForm}`, makeSteps(s, 'औ', [{ stage: eForm, sutras: ['7.1.18', '6.1.87'] }])),
    buildCell(7, 2, `हे ${s}${VISARGA}`, makeSteps(s, 'जस्', [{ stage: `${s}${VISARGA}`, sutras: ['6.1.102'] }])),
  ];
}

function synthesizeIkaranta(stem: string, linga: 'P' | 'S' | 'N'): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'इ' || finalPhoneme === 'ई' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'इ');
  const longS = joinPhonemes(rootBase, 'ई');
  const yBase = [...rootBase, 'य'];
  const eStem = joinPhonemes(rootBase, 'ए');
  const shatva = applySaptamiShatva(s);

  const inam = applyNatvaToSuffix(`${longS}नाम्`, 4);
  const ina = applyNatvaToSuffix(`${s}ना`, 2);
  const ya = composeDevanagari([...yBase, 'आ']);
  const yai = composeDevanagari([...yBase, 'ऐ']);
  const yah = `${composeDevanagari([...yBase, 'आ'])}${VISARGA}`;
  const yoh = `${composeDevanagari([...yBase, 'ओ'])}${VISARGA}`;
  const yam = `${composeDevanagari([...yBase, 'आ'])}म्`;

  if (linga === 'N') {
    const ini = applyNatvaToSuffix(`${s}नी`, 2);
    const iini = applyNatvaToSuffix(`${longS}नि`, 3);
    const inaN = applyNatvaToSuffix(`${s}ना`, 2);
    const ineN = applyNatvaToSuffix(`${s}ने`, 2);
    const inahN = applyNatvaToSuffix(`${s}नः`, 3);
    const inohN = applyNatvaToSuffix(`${s}नोः`, 3);
    const iniLoc = applyNatvaToSuffix(`${s}नि`, 2);

    return [
      buildCell(0, 0, s, makeSteps(s, 'सुँ', [{ stage: s, sutras: ['7.1.23'] }])),
      buildCell(0, 1, ini.text, makeSteps(s, 'औ', [{ stage: `${s} + नुम् + ई`, sutras: ['7.1.19', '7.1.73'] }, ...(ini.applied ? [{ stage: ini.text, sutras: ['8.4.2'] }] : [])])),
      buildCell(0, 2, iini.text, makeSteps(s, 'जस्', [{ stage: `${s} + नुम् + इ`, sutras: ['7.1.20', '7.1.72'] }, { stage: iini.text, sutras: ['6.4.8', ...(iini.applied ? ['8.4.2'] : [])] }])),

      buildCell(1, 0, s, makeSteps(s, 'अम्', [{ stage: s, sutras: ['7.1.23'] }])),
      buildCell(1, 1, ini.text, makeSteps(s, 'औट्', [{ stage: ini.text, sutras: ['7.1.19', '7.1.73'] }])),
      buildCell(1, 2, iini.text, makeSteps(s, 'शस्', [{ stage: iini.text, sutras: ['7.1.20', '7.1.72', '6.4.8'] }])),

      buildCell(2, 0, inaN.text, makeSteps(s, 'टा', [{ stage: inaN.text, sutras: ['7.1.73', ...(inaN.applied ? ['8.4.2'] : [])] }])),
      buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(3, 0, ineN.text, makeSteps(s, 'ङे', [{ stage: ineN.text, sutras: ['7.1.73', ...(ineN.applied ? ['8.4.2'] : [])] }])),
      buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(4, 0, inahN.text, makeSteps(s, 'ङसिँ', [{ stage: inahN.text, sutras: ['7.1.73', ...(inahN.applied ? ['8.4.2'] : [])] }])),
      buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(5, 0, inahN.text, makeSteps(s, 'ङस्', [{ stage: inahN.text, sutras: ['7.1.73', ...(inahN.applied ? ['8.4.2'] : [])] }])),
      buildCell(5, 1, inohN.text, makeSteps(s, 'ओस्', [{ stage: inohN.text, sutras: ['7.1.73', ...(inohN.applied ? ['8.4.2'] : [])] }])),
      buildCell(5, 2, inam.text, makeSteps(s, 'आम्', [{ stage: `${longS} + नुट् + आम्`, sutras: ['7.1.54', '6.4.3'] }, ...(inam.applied ? [{ stage: inam.text, sutras: ['8.4.2'] }] : [])])),

      buildCell(6, 0, iniLoc.text, makeSteps(s, 'ङि', [{ stage: iniLoc.text, sutras: ['7.1.73', ...(iniLoc.applied ? ['8.4.2'] : [])] }])),
      buildCell(6, 1, inohN.text, makeSteps(s, 'ओस्', [{ stage: inohN.text, sutras: ['7.1.73'] }])),
      buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

      buildCell(7, 0, `हे ${s}-हे ${eStem}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: `${s} / ${eStem}`, sutras: ['7.3.108', '7.1.23'] }])),
      buildCell(7, 1, `हे ${ini.text}`, makeSteps(s, 'औ', [{ stage: ini.text, sutras: ['7.1.19', '7.1.73'] }])),
      buildCell(7, 2, `हे ${iini.text}`, makeSteps(s, 'जस्', [{ stage: iini.text, sutras: ['7.1.20', '7.1.72'] }])),
    ];
  }

  const ayas = joinPhonemes(rootBase, 'अयः');
  const aye = joinPhonemes(rootBase, 'अये');
  const eh = `${eStem}${VISARGA}`;
  const au = joinPhonemes(rootBase, 'औ');

  return [
    buildCell(0, 0, `${s}${VISARGA}`, makeSteps(s, 'सुँ', [{ stage: `${s}${VISARGA}`, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(0, 1, longS, makeSteps(s, 'औ', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(0, 2, ayas, makeSteps(s, 'जस्', [{ stage: `${eStem} + अस्`, sutras: ['7.3.109'] }, { stage: ayas, sutras: ['6.1.78'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, longS, makeSteps(s, 'औट्', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(1, 2, linga === 'P' ? `${longS}न्` : `${longS}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: linga === 'P' ? `${longS}न्` : `${longS}${VISARGA}`, sutras: ['6.1.102', linga === 'P' ? '6.1.103' : '6.1.104'] }])),

    buildCell(2, 0, linga === 'P' ? ina.text : ya, makeSteps(s, 'टा', [{ stage: linga === 'P' ? ina.text : ya, sutras: linga === 'P' ? ['7.3.120', ...(ina.applied ? ['8.4.2'] : [])] : ['6.1.77'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, linga === 'P' ? aye : `${aye}-${yai}`, makeSteps(s, 'ङे', [{ stage: linga === 'P' ? aye : `${aye}-${yai}`, sutras: linga === 'P' ? ['7.3.111', '6.1.78'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, linga === 'P' ? eh : `${eh}-${yah}`, makeSteps(s, 'ङसिँ', [{ stage: linga === 'P' ? eh : `${eh}-${yah}`, sutras: linga === 'P' ? ['7.3.111', '6.1.110'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, linga === 'P' ? eh : `${eh}-${yah}`, makeSteps(s, 'ङस्', [{ stage: linga === 'P' ? eh : `${eh}-${yah}`, sutras: linga === 'P' ? ['7.3.111', '6.1.110'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(5, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77'] }])),
    buildCell(5, 2, inam.text, makeSteps(s, 'आम्', [{ stage: `${longS} + नुट् + आम्`, sutras: ['7.1.54', '6.4.3'] }, ...(inam.applied ? [{ stage: inam.text, sutras: ['8.4.2'] }] : [])])),

    buildCell(6, 0, linga === 'P' ? au : `${au}-${yam}`, makeSteps(s, 'ङि', [{ stage: linga === 'P' ? au : `${au}-${yam}`, sutras: linga === 'P' ? ['7.3.119'] : ['7.3.119', '7.3.117'] }])),
    buildCell(6, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77'] }])),
    buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

    buildCell(7, 0, `हे ${eStem}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: eStem, sutras: ['7.3.108', '6.1.69'] }])),
    buildCell(7, 1, `हे ${longS}`, makeSteps(s, 'औ', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(7, 2, `हे ${ayas}`, makeSteps(s, 'जस्', [{ stage: ayas, sutras: ['7.3.109', '6.1.78'] }])),
  ];
}

function synthesizeIikarantaStri(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ई' || finalPhoneme === 'इ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ई');
  const shortS = joinPhonemes(rootBase, 'इ');
  const yBase = [...rootBase, 'य'];
  const yau = composeDevanagari([...yBase, 'औ']);
  const yah = `${composeDevanagari([...yBase, 'आ'])}${VISARGA}`;
  const yas = `${composeDevanagari([...yBase, 'अ'])}${VISARGA}`;
  const ya = composeDevanagari([...yBase, 'आ']);
  const yai = composeDevanagari([...yBase, 'ऐ']);
  const yoh = `${composeDevanagari([...yBase, 'ओ'])}${VISARGA}`;
  const yam = `${composeDevanagari([...yBase, 'आ'])}म्`;
  const inam = applyNatvaToSuffix(`${s}नाम्`, 4);
  const shatva = applySaptamiShatva(s);

  return [
    buildCell(0, 0, s, makeSteps(s, 'सुँ', [{ stage: s, sutras: ['6.1.68'] }])),
    buildCell(0, 1, yau, makeSteps(s, 'औ', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(0, 2, yas, makeSteps(s, 'जस्', [{ stage: yas, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, yau, makeSteps(s, 'औट्', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(1, 2, `${s}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: `${s}${VISARGA}`, sutras: ['6.1.102', '8.2.66', '8.3.15'] }])),

    buildCell(2, 0, ya, makeSteps(s, 'टा', [{ stage: ya, sutras: ['6.1.77'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, yai, makeSteps(s, 'ङे', [{ stage: `${s} + आट् + ए`, sutras: ['7.3.112'] }, { stage: yai, sutras: ['6.1.88', '6.1.77'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, yah, makeSteps(s, 'ङसिँ', [{ stage: `${s} + आट् + अस्`, sutras: ['7.3.112'] }, { stage: yah, sutras: ['6.1.90', '6.1.77'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, yah, makeSteps(s, 'ङस्', [{ stage: yah, sutras: ['7.3.112', '6.1.77'] }])),
    buildCell(5, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77'] }])),
    buildCell(5, 2, inam.text, makeSteps(s, 'आम्', [{ stage: `${s} + नुट् + आम्`, sutras: ['7.1.54'] }, ...(inam.applied ? [{ stage: inam.text, sutras: ['8.4.2'] }] : [])])),

    buildCell(6, 0, yam, makeSteps(s, 'ङि', [{ stage: yam, sutras: ['7.3.116', '7.3.112', '6.1.77'] }])),
    buildCell(6, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77'] }])),
    buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

    buildCell(7, 0, `हे ${shortS}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: shortS, sutras: ['7.3.107', '6.1.69'] }])),
    buildCell(7, 1, `हे ${yau}`, makeSteps(s, 'औ', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(7, 2, `हे ${yas}`, makeSteps(s, 'जस्', [{ stage: yas, sutras: ['6.1.77'] }])),
  ];
}

function synthesizeUkaranta(stem: string, linga: 'P' | 'S' | 'N'): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'उ' || finalPhoneme === 'ऊ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'उ');
  const longS = joinPhonemes(rootBase, 'ऊ');
  const vBase = [...rootBase, 'व'];
  const oStem = joinPhonemes(rootBase, 'ओ');
  const shatva = applySaptamiShatva(s);

  const unam = applyNatvaToSuffix(`${longS}नाम्`, 4);
  const una = applyNatvaToSuffix(`${s}ना`, 2);
  const va = composeDevanagari([...vBase, 'आ']);
  const vai = composeDevanagari([...vBase, 'ऐ']);
  const vah = `${composeDevanagari([...vBase, 'आ'])}${VISARGA}`;
  const voh = `${composeDevanagari([...vBase, 'ओ'])}${VISARGA}`;
  const vam = `${composeDevanagari([...vBase, 'आ'])}म्`;

  if (linga === 'N') {
    const uni = applyNatvaToSuffix(`${s}नी`, 2);
    const uuni = applyNatvaToSuffix(`${longS}नि`, 3);
    const unaN = applyNatvaToSuffix(`${s}ना`, 2);
    const uneN = applyNatvaToSuffix(`${s}ने`, 2);
    const unahN = applyNatvaToSuffix(`${s}नः`, 3);
    const unohN = applyNatvaToSuffix(`${s}नोः`, 3);
    const uniLoc = applyNatvaToSuffix(`${s}नि`, 2);

    return [
      buildCell(0, 0, s, makeSteps(s, 'सुँ', [{ stage: s, sutras: ['7.1.23'] }])),
      buildCell(0, 1, uni.text, makeSteps(s, 'औ', [{ stage: uni.text, sutras: ['7.1.19', '7.1.73', ...(uni.applied ? ['8.4.2'] : [])] }])),
      buildCell(0, 2, uuni.text, makeSteps(s, 'जस्', [{ stage: uuni.text, sutras: ['7.1.20', '7.1.72', '6.4.8', ...(uuni.applied ? ['8.4.2'] : [])] }])),

      buildCell(1, 0, s, makeSteps(s, 'अम्', [{ stage: s, sutras: ['7.1.23'] }])),
      buildCell(1, 1, uni.text, makeSteps(s, 'औट्', [{ stage: uni.text, sutras: ['7.1.19', '7.1.73'] }])),
      buildCell(1, 2, uuni.text, makeSteps(s, 'शस्', [{ stage: uuni.text, sutras: ['7.1.20', '7.1.72', '6.4.8'] }])),

      buildCell(2, 0, unaN.text, makeSteps(s, 'टा', [{ stage: unaN.text, sutras: ['7.1.73'] }])),
      buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(3, 0, uneN.text, makeSteps(s, 'ङे', [{ stage: uneN.text, sutras: ['7.1.73'] }])),
      buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(4, 0, unahN.text, makeSteps(s, 'ङसिँ', [{ stage: unahN.text, sutras: ['7.1.73'] }])),
      buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
      buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

      buildCell(5, 0, unahN.text, makeSteps(s, 'ङस्', [{ stage: unahN.text, sutras: ['7.1.73'] }])),
      buildCell(5, 1, unohN.text, makeSteps(s, 'ओस्', [{ stage: unohN.text, sutras: ['7.1.73'] }])),
      buildCell(5, 2, unam.text, makeSteps(s, 'आम्', [{ stage: unam.text, sutras: ['7.1.54', '6.4.3', ...(unam.applied ? ['8.4.2'] : [])] }])),

      buildCell(6, 0, uniLoc.text, makeSteps(s, 'ङि', [{ stage: uniLoc.text, sutras: ['7.1.73'] }])),
      buildCell(6, 1, unohN.text, makeSteps(s, 'ओस्', [{ stage: unohN.text, sutras: ['7.1.73'] }])),
      buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

      buildCell(7, 0, `हे ${s}-हे ${oStem}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: `${s} / ${oStem}`, sutras: ['7.3.108', '7.1.23'] }])),
      buildCell(7, 1, `हे ${uni.text}`, makeSteps(s, 'औ', [{ stage: uni.text, sutras: ['7.1.19', '7.1.73'] }])),
      buildCell(7, 2, `हे ${uuni.text}`, makeSteps(s, 'जस्', [{ stage: uuni.text, sutras: ['7.1.20', '7.1.72'] }])),
    ];
  }

  const avah = joinPhonemes(rootBase, 'अवः');
  const ave = joinPhonemes(rootBase, 'अवे');
  const oh = `${oStem}${VISARGA}`;
  const au = joinPhonemes(rootBase, 'औ');

  return [
    buildCell(0, 0, `${s}${VISARGA}`, makeSteps(s, 'सुँ', [{ stage: `${s}${VISARGA}`, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(0, 1, longS, makeSteps(s, 'औ', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(0, 2, avah, makeSteps(s, 'जस्', [{ stage: `${oStem} + अस्`, sutras: ['7.3.109'] }, { stage: avah, sutras: ['6.1.78'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, longS, makeSteps(s, 'औट्', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(1, 2, linga === 'P' ? `${longS}न्` : `${longS}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: linga === 'P' ? `${longS}न्` : `${longS}${VISARGA}`, sutras: ['6.1.102', linga === 'P' ? '6.1.103' : '6.1.104'] }])),

    buildCell(2, 0, linga === 'P' ? una.text : va, makeSteps(s, 'टा', [{ stage: linga === 'P' ? una.text : va, sutras: linga === 'P' ? ['7.3.120', ...(una.applied ? ['8.4.2'] : [])] : ['6.1.77'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, linga === 'P' ? ave : `${ave}-${vai}`, makeSteps(s, 'ङे', [{ stage: linga === 'P' ? ave : `${ave}-${vai}`, sutras: linga === 'P' ? ['7.3.111', '6.1.78'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, linga === 'P' ? oh : `${oh}-${vah}`, makeSteps(s, 'ङसिँ', [{ stage: linga === 'P' ? oh : `${oh}-${vah}`, sutras: linga === 'P' ? ['7.3.111', '6.1.110'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, linga === 'P' ? oh : `${oh}-${vah}`, makeSteps(s, 'ङस्', [{ stage: linga === 'P' ? oh : `${oh}-${vah}`, sutras: linga === 'P' ? ['7.3.111', '6.1.110'] : ['7.3.111', '1.4.6', '7.3.112'] }])),
    buildCell(5, 1, voh, makeSteps(s, 'ओस्', [{ stage: voh, sutras: ['6.1.77'] }])),
    buildCell(5, 2, unam.text, makeSteps(s, 'आम्', [{ stage: unam.text, sutras: ['7.1.54', '6.4.3', ...(unam.applied ? ['8.4.2'] : [])] }])),

    buildCell(6, 0, linga === 'P' ? au : `${au}-${vam}`, makeSteps(s, 'ङि', [{ stage: linga === 'P' ? au : `${au}-${vam}`, sutras: linga === 'P' ? ['7.3.119'] : ['7.3.119', '7.3.117'] }])),
    buildCell(6, 1, voh, makeSteps(s, 'ओस्', [{ stage: voh, sutras: ['6.1.77'] }])),
    buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

    buildCell(7, 0, `हे ${oStem}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: oStem, sutras: ['7.3.108', '6.1.69'] }])),
    buildCell(7, 1, `हे ${longS}`, makeSteps(s, 'औ', [{ stage: longS, sutras: ['6.1.102'] }])),
    buildCell(7, 2, `हे ${avah}`, makeSteps(s, 'जस्', [{ stage: avah, sutras: ['7.3.109', '6.1.78'] }])),
  ];
}

function synthesizeUukarantaStri(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ऊ' || finalPhoneme === 'उ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ऊ');
  const shortS = joinPhonemes(rootBase, 'उ');
  const vBase = [...rootBase, 'व'];
  const vau = composeDevanagari([...vBase, 'औ']);
  const vas = `${composeDevanagari([...vBase, 'अ'])}${VISARGA}`;
  const va = composeDevanagari([...vBase, 'आ']);
  const vai = composeDevanagari([...vBase, 'ऐ']);
  const vah = `${composeDevanagari([...vBase, 'आ'])}${VISARGA}`;
  const voh = `${composeDevanagari([...vBase, 'ओ'])}${VISARGA}`;
  const vam = `${composeDevanagari([...vBase, 'आ'])}म्`;
  const unam = applyNatvaToSuffix(`${s}नाम्`, 4);
  const shatva = applySaptamiShatva(s);

  return [
    buildCell(0, 0, `${s}${VISARGA}`, makeSteps(s, 'सुँ', [{ stage: `${s}${VISARGA}`, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(0, 1, vau, makeSteps(s, 'औ', [{ stage: vau, sutras: ['6.1.77'] }])),
    buildCell(0, 2, vas, makeSteps(s, 'जस्', [{ stage: vas, sutras: ['6.1.77'] }])),

    buildCell(1, 0, `${s}म्`, makeSteps(s, 'अम्', [{ stage: `${s}म्`, sutras: ['6.1.107'] }])),
    buildCell(1, 1, vau, makeSteps(s, 'औट्', [{ stage: vau, sutras: ['6.1.77'] }])),
    buildCell(1, 2, `${s}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: `${s}${VISARGA}`, sutras: ['6.1.102'] }])),

    buildCell(2, 0, va, makeSteps(s, 'टा', [{ stage: va, sutras: ['6.1.77'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, vai, makeSteps(s, 'ङे', [{ stage: vai, sutras: ['7.3.112', '6.1.88', '6.1.77'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, vah, makeSteps(s, 'ङसिँ', [{ stage: vah, sutras: ['7.3.112', '6.1.90', '6.1.77'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, vah, makeSteps(s, 'ङस्', [{ stage: vah, sutras: ['7.3.112', '6.1.77'] }])),
    buildCell(5, 1, voh, makeSteps(s, 'ओस्', [{ stage: voh, sutras: ['6.1.77'] }])),
    buildCell(5, 2, unam.text, makeSteps(s, 'आम्', [{ stage: unam.text, sutras: ['7.1.54', ...(unam.applied ? ['8.4.2'] : [])] }])),

    buildCell(6, 0, vam, makeSteps(s, 'ङि', [{ stage: vam, sutras: ['7.3.116', '7.3.112', '6.1.77'] }])),
    buildCell(6, 1, voh, makeSteps(s, 'ओस्', [{ stage: voh, sutras: ['6.1.77'] }])),
    buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

    buildCell(7, 0, `हे ${shortS}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: shortS, sutras: ['7.3.107', '6.1.69'] }])),
    buildCell(7, 1, `हे ${vau}`, makeSteps(s, 'औ', [{ stage: vau, sutras: ['6.1.77'] }])),
    buildCell(7, 2, `हे ${vas}`, makeSteps(s, 'जस्', [{ stage: vas, sutras: ['6.1.77'] }])),
  ];
}

function synthesizeRkaranta(stem: string, variant: 'pitri' | 'datri' | 'matri'): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ऋ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ऋ');
  const longR = joinPhonemes(rootBase, 'ॠ');
  const strongVowel = variant === 'datri' ? 'आ' : 'अ';
  const nomSg = joinPhonemes(rootBase, 'आ');
  const strongAu = composeDevanagari([...rootBase, 'र', 'औ']);
  const strongArAu = joinPhonemes(rootBase, `${strongVowel}रौ`);
  const strongArAh = `${joinPhonemes(rootBase, `${strongVowel}र`)}${VISARGA}`;
  const strongArAm = `${joinPhonemes(rootBase, `${strongVowel}र`)}म्`;
  const ra = composeDevanagari([...rootBase, 'र', 'आ']);
  const re = composeDevanagari([...rootBase, 'र', 'ए']);
  const uh = joinPhonemes(rootBase, 'उः');
  const roh = `${composeDevanagari([...rootBase, 'र', 'ओ'])}${VISARGA}`;
  const ari = joinPhonemes(rootBase, 'अरि');
  const vocSg = `${joinPhonemes(rootBase, 'अ')}${VISARGA}`;
  const rNam = applyNatvaToSuffix(`${longR}नाम्`, 4);
  const shatva = applySaptamiShatva(s);
  const strongSutras = variant === 'datri' ? ['7.3.110', '6.4.11'] : ['7.3.110'];

  void strongAu;
  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['7.1.94', '6.1.68'] }])),
    buildCell(0, 1, strongArAu, makeSteps(s, 'औ', [{ stage: strongArAu, sutras: strongSutras }])),
    buildCell(0, 2, strongArAh, makeSteps(s, 'जस्', [{ stage: strongArAh, sutras: [...strongSutras, '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, strongArAm, makeSteps(s, 'अम्', [{ stage: strongArAm, sutras: strongSutras }])),
    buildCell(1, 1, strongArAu, makeSteps(s, 'औट्', [{ stage: strongArAu, sutras: strongSutras }])),
    buildCell(1, 2, variant === 'matri' ? `${longR}${VISARGA}` : `${longR}न्`, makeSteps(s, 'शस्', [{ stage: variant === 'matri' ? `${longR}${VISARGA}` : `${longR}न्`, sutras: ['6.1.102', variant === 'matri' ? '6.1.104' : '6.1.103'] }])),

    buildCell(2, 0, ra, makeSteps(s, 'टा', [{ stage: ra, sutras: ['6.1.77'] }])),
    buildCell(2, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(2, 2, `${s}भिः`, makeSteps(s, 'भिस्', [{ stage: `${s}भिः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(3, 0, re, makeSteps(s, 'ङे', [{ stage: re, sutras: ['6.1.77'] }])),
    buildCell(3, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(3, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(4, 0, uh, makeSteps(s, 'ङसिँ', [{ stage: uh, sutras: ['6.1.111'] }])),
    buildCell(4, 1, `${s}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${s}भ्याम्`, sutras: ['4.1.2'] }])),
    buildCell(4, 2, `${s}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${s}भ्यः`, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(5, 0, uh, makeSteps(s, 'ङस्', [{ stage: uh, sutras: ['6.1.111'] }])),
    buildCell(5, 1, roh, makeSteps(s, 'ओस्', [{ stage: roh, sutras: ['6.1.77'] }])),
    buildCell(5, 2, rNam.text, makeSteps(s, 'आम्', [{ stage: rNam.text, sutras: ['7.1.54', '6.4.3', ...(rNam.applied ? ['8.4.2'] : [])] }])),

    buildCell(6, 0, ari, makeSteps(s, 'ङि', [{ stage: ari, sutras: ['7.3.110'] }])),
    buildCell(6, 1, roh, makeSteps(s, 'ओस्', [{ stage: roh, sutras: ['6.1.77'] }])),
    buildCell(6, 2, `${s}${shatva.suffix}`, makeSteps(s, 'सुप्', [{ stage: `${s}${shatva.suffix}`, sutras: ['8.3.59'] }])),

    buildCell(7, 0, `हे ${vocSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: vocSg, sutras: ['7.3.108', '8.2.24', '8.3.15'] }])),
    buildCell(7, 1, `हे ${strongArAu}`, makeSteps(s, 'औ', [{ stage: strongArAu, sutras: strongSutras }])),
    buildCell(7, 2, `हे ${strongArAh}`, makeSteps(s, 'जस्', [{ stage: strongArAh, sutras: strongSutras }])),
  ];
}

function synthesizeMatupPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'त' || finalPhoneme === 'द' ? basePhonemes : decomposeDevanagari(stem);
  const s = composeDevanagari([...rootBase, 'त']);
  // Strong stem inserts न् before त्, and 1.1 lengthens preceding अ -> आ (`भगवान्`, `श्रीमान्`)
  const withoutLastA =
    rootBase[rootBase.length - 1] === 'अ' ? rootBase.slice(0, -1) : rootBase;
  const nomSg = composeDevanagari([...withoutLastA, 'आ', 'न']);
  const ntBase = [...rootBase, 'न', 'त'];
  const dBase = [...rootBase, 'द'];
  const tBase = [...rootBase, 'त'];

  const ntau = composeDevanagari([...ntBase, 'औ']);
  const ntah = `${composeDevanagari([...ntBase, 'अ'])}${VISARGA}`;
  const ntam = `${composeDevanagari([...ntBase, 'अ'])}म्`;
  const tah = `${composeDevanagari([...tBase, 'अ'])}${VISARGA}`;
  const ta = composeDevanagari([...tBase, 'आ']);
  const te = composeDevanagari([...tBase, 'ए']);
  const toh = `${composeDevanagari([...tBase, 'ओ'])}${VISARGA}`;
  const tam = `${composeDevanagari([...tBase, 'आ'])}म्`;
  const ti = composeDevanagari([...tBase, 'इ']);
  const dbhyam = `${composeDevanagari(dBase)}भ्याम्`;
  const dbhih = `${composeDevanagari(dBase)}भिः`;
  const dbhyah = `${composeDevanagari(dBase)}भ्यः`;
  const tsu = `${composeDevanagari(tBase)}सु`;
  const vocSg = composeDevanagari([...ntBase.slice(0, -1)]);

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: `${composeDevanagari([...rootBase, 'न', 'त'])} + स्`, sutras: ['7.1.70'] }, { stage: nomSg, sutras: ['6.4.14', '6.1.68', '8.2.23'] }])),
    buildCell(0, 1, ntau, makeSteps(s, 'औ', [{ stage: ntau, sutras: ['7.1.70'] }])),
    buildCell(0, 2, ntah, makeSteps(s, 'जस्', [{ stage: ntah, sutras: ['7.1.70', '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, ntam, makeSteps(s, 'अम्', [{ stage: ntam, sutras: ['7.1.70'] }])),
    buildCell(1, 1, ntau, makeSteps(s, 'औट्', [{ stage: ntau, sutras: ['7.1.70'] }])),
    buildCell(1, 2, tah, makeSteps(s, 'शस्', [{ stage: tah, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(2, 0, ta, makeSteps(s, 'टा', [{ stage: ta, sutras: ['4.1.2'] }])),
    buildCell(2, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(2, 2, dbhih, makeSteps(s, 'भिस्', [{ stage: dbhih, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(3, 0, te, makeSteps(s, 'ङे', [{ stage: te, sutras: ['4.1.2'] }])),
    buildCell(3, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(3, 2, dbhyah, makeSteps(s, 'भ्यस्', [{ stage: dbhyah, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(4, 0, tah, makeSteps(s, 'ङसिँ', [{ stage: tah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(4, 2, dbhyah, makeSteps(s, 'भ्यस्', [{ stage: dbhyah, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(5, 0, tah, makeSteps(s, 'ङस्', [{ stage: tah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, toh, makeSteps(s, 'ओस्', [{ stage: toh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, tam, makeSteps(s, 'आम्', [{ stage: tam, sutras: ['4.1.2'] }])),

    buildCell(6, 0, ti, makeSteps(s, 'ङि', [{ stage: ti, sutras: ['4.1.2'] }])),
    buildCell(6, 1, toh, makeSteps(s, 'ओस्', [{ stage: toh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, tsu, makeSteps(s, 'सुप्', [{ stage: tsu, sutras: ['8.4.55'] }])),

    buildCell(7, 0, `हे ${vocSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: vocSg, sutras: ['7.1.70', '6.1.68', '8.2.23'] }])),
    buildCell(7, 1, `हे ${ntau}`, makeSteps(s, 'औ', [{ stage: ntau, sutras: ['7.1.70'] }])),
    buildCell(7, 2, `हे ${ntah}`, makeSteps(s, 'जस्', [{ stage: ntah, sutras: ['7.1.70'] }])),
  ];
}

function synthesizeTakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'त' || finalPhoneme === 'द' ? basePhonemes : decomposeDevanagari(stem);
  const cChar = finalPhoneme === 'द' ? 'द' : 'त';
  const s = composeDevanagari([...rootBase, cChar]);
  const dForm = composeDevanagari([...rootBase, 'द']);
  const tForm = composeDevanagari([...rootBase, 'त']);
  const nomSg = `${dForm}-${tForm}`;
  const cBase = [...rootBase, cChar];

  const au = composeDevanagari([...cBase, 'औ']);
  const ah = `${composeDevanagari([...cBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...cBase, 'अ'])}म्`;
  const a = composeDevanagari([...cBase, 'आ']);
  const e = composeDevanagari([...cBase, 'ए']);
  const oh = `${composeDevanagari([...cBase, 'ओ'])}${VISARGA}`;
  const aam = `${composeDevanagari([...cBase, 'आ'])}म्`;
  const i = composeDevanagari([...cBase, 'इ']);
  const dbhyam = `${dForm}भ्याम्`;
  const dbhih = `${dForm}भिः`;
  const dbhyah = `${dForm}भ्यः`;
  const tsu = `${tForm}सु`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['6.1.68', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),

    buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
    buildCell(2, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(2, 2, dbhih, makeSteps(s, 'भिस्', [{ stage: dbhih, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
    buildCell(3, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(3, 2, dbhyah, makeSteps(s, 'भ्यस्', [{ stage: dbhyah, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(4, 0, ah, makeSteps(s, 'ङसिँ', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, dbhyam, makeSteps(s, 'भ्याम्', [{ stage: dbhyam, sutras: ['8.2.39'] }])),
    buildCell(4, 2, dbhyah, makeSteps(s, 'भ्यस्', [{ stage: dbhyah, sutras: ['8.2.39', '8.2.66', '8.3.15'] }])),

    buildCell(5, 0, ah, makeSteps(s, 'ङस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),

    buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
    buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, tsu, makeSteps(s, 'सुप्', [{ stage: tsu, sutras: ['8.4.55'] }])),

    buildCell(7, 0, `हे ${dForm}-हे ${tForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['6.1.68', '8.2.39', '8.4.56'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

const AN_SAU_CA_SHORT_STEMS: ReadonlySet<string> = new Set([
  'अर्यमन्', 'पूषन्', 'श्वन्', 'युवन्', 'मघवन्', 'अपूषन्',
]);

function synthesizeNakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const ph = decomposeDevanagari(stem);
  const endsWithAn = ph.length >= 2 && ph[ph.length - 1] === 'न' && ph[ph.length - 2] === 'अ';
  const beforeAn = endsWithAn ? ph.slice(0, -2) : ph;
  const anBase = [...beforeAn, 'अ', 'न'];
  const s = composeDevanagari(anBase);
  const nomSg = composeDevanagari([...beforeAn, 'आ']);
  // 6.4.12 इन्हन्पूषार्यम्णां शौ (अर्यमन्/पूषन् keep short अ in 1.2/1.3/2.1/2.2, lengthen only in 1.1)
  const isSauCaShort =
    AN_SAU_CA_SHORT_STEMS.has(s) ||
    s.endsWith('अर्यमन्') ||
    s.endsWith('पूषन्');
  const strongBase = [...beforeAn, isSauCaShort ? 'अ' : 'आ', 'न'];
  const bhyamBase = composeDevanagari([...beforeAn, 'अ']);

  const natv = (raw: string, sufLen: number): string => applyNatvaToSuffix(raw, sufLen).text;
  const au = natv(composeDevanagari([...strongBase, 'औ']), 2);
  const ahStrong = `${natv(composeDevanagari([...strongBase, 'अ']), 2)}${VISARGA}`;
  const amStrong = `${natv(composeDevanagari([...strongBase, 'अ']), 2)}म्`;

  const dropA = shouldDropAnVowelInWeakCases(s);
  const weakSutras = dropA ? ['6.4.134'] : ['6.4.137'];

  const weakForm = (vowel: string): string =>
    natv(dropA ? appendWeakAnCase(beforeAn, vowel) : composeDevanagari([...anBase, vowel]), 2);

  const shas = `${weakForm('अ')}${VISARGA}`;
  const ta = weakForm('आ');
  const nge = weakForm('ए');
  const ohs = `${weakForm('ओ')}${VISARGA}`;
  const aam = `${weakForm('आ')}म्`;
  const loc = dropA
    ? `${weakForm('इ')}-${natv(composeDevanagari([...anBase, 'इ']), 2)}`
    : weakForm('इ');

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['6.4.8', '6.1.68', '8.2.7'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['6.4.8'] }])),
    buildCell(0, 2, ahStrong, makeSteps(s, 'जस्', [{ stage: ahStrong, sutras: ['6.4.8', '8.2.66', '8.3.15'] }])),

    buildCell(1, 0, amStrong, makeSteps(s, 'अम्', [{ stage: amStrong, sutras: ['6.4.8'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['6.4.8'] }])),
    buildCell(1, 2, shas, makeSteps(s, 'शस्', [{ stage: shas, sutras: [...weakSutras, '8.2.66', '8.3.15'] }])),

    buildCell(2, 0, ta, makeSteps(s, 'टा', [{ stage: ta, sutras: weakSutras }])),
    buildCell(2, 1, `${bhyamBase}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${bhyamBase}भ्याम्`, sutras: ['8.2.7'] }])),
    buildCell(2, 2, `${bhyamBase}भिः`, makeSteps(s, 'भिस्', [{ stage: `${bhyamBase}भिः`, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),

    buildCell(3, 0, nge, makeSteps(s, 'ङे', [{ stage: nge, sutras: weakSutras }])),
    buildCell(3, 1, `${bhyamBase}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${bhyamBase}भ्याम्`, sutras: ['8.2.7'] }])),
    buildCell(3, 2, `${bhyamBase}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${bhyamBase}भ्यः`, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),

    buildCell(4, 0, shas, makeSteps(s, 'ङसिँ', [{ stage: shas, sutras: weakSutras }])),
    buildCell(4, 1, `${bhyamBase}भ्याम्`, makeSteps(s, 'भ्याम्', [{ stage: `${bhyamBase}भ्याम्`, sutras: ['8.2.7'] }])),
    buildCell(4, 2, `${bhyamBase}भ्यः`, makeSteps(s, 'भ्यस्', [{ stage: `${bhyamBase}भ्यः`, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),

    buildCell(5, 0, shas, makeSteps(s, 'ङस्', [{ stage: shas, sutras: weakSutras }])),
    buildCell(5, 1, ohs, makeSteps(s, 'ओस्', [{ stage: ohs, sutras: weakSutras }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: weakSutras }])),

    buildCell(6, 0, loc, makeSteps(s, 'ङि', [{ stage: loc, sutras: weakSutras }])),
    buildCell(6, 1, ohs, makeSteps(s, 'ओस्', [{ stage: ohs, sutras: weakSutras }])),
    buildCell(6, 2, `${bhyamBase}सु`, makeSteps(s, 'सुप्', [{ stage: `${bhyamBase}सु`, sutras: ['8.2.7'] }])),

    buildCell(7, 0, `हे ${s}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: s, sutras: ['6.1.69', '8.2.7'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['6.4.8'] }])),
    buildCell(7, 2, `हे ${ahStrong}`, makeSteps(s, 'जस्', [{ stage: ahStrong, sutras: ['6.4.8'] }])),
  ];
}

function synthesizeInkarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 6.4.13 सौ च (इन् → ईन् in nom sg) + 8.2.7 नलोपः प्रातिपदिकान्तस्य (ईन् → ई; भ्याम्/भिः/भ्यः/सु drops न्)
  const ph = decomposeDevanagari(stem);
  const hasInEnd = ph.length >= 2 && ph[ph.length - 1] === 'न' && ph[ph.length - 2] === 'इ';
  const baseBeforeIn = hasInEnd ? ph.slice(0, -2) : ph;
  const s = composeDevanagari([...baseBeforeIn, 'इ', 'न']);
  const nomSg = composeDevanagari([...baseBeforeIn, 'ई']);
  const iBase = composeDevanagari([...baseBeforeIn, 'इ']);
  const inBase = `${composeDevanagari([...baseBeforeIn, 'इ', 'न'])}`;
  const natv = (raw: string, sufLen: number): string => applyNatvaToSuffix(raw, sufLen).text;
  const inau = natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'औ']), 2);
  const inah = `${natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'अ']), 2)}${VISARGA}`;
  const inam = `${natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'अ']), 2)}म्`;
  const ina = natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'आ']), 2);
  const ine = natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'ए']), 2);
  const inoh = `${natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'ओ']), 2)}${VISARGA}`;
  const inaam = `${natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'आ']), 2)}म्`;
  const ini = natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'इ']), 2);
  const inBhyam = `${iBase}भ्याम्`;
  const inBhih = `${iBase}भिः`;
  const inBhyah = `${iBase}भ्यः`;
  const inSu = `${iBase}षु`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: `${nomSg}न्`, sutras: ['6.4.13', '6.1.68'] }, { stage: nomSg, sutras: ['8.2.7'] }])),
    buildCell(0, 1, inau, makeSteps(s, 'औ', [{ stage: inau, sutras: ['4.1.2'] }])),
    buildCell(0, 2, inah, makeSteps(s, 'जस्', [{ stage: inah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, inam, makeSteps(s, 'अम्', [{ stage: inam, sutras: ['4.1.2'] }])),
    buildCell(1, 1, inau, makeSteps(s, 'औट्', [{ stage: inau, sutras: ['4.1.2'] }])),
    buildCell(1, 2, inah, makeSteps(s, 'शस्', [{ stage: inah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(2, 0, ina, makeSteps(s, 'टा', [{ stage: ina, sutras: ['4.1.2'] }])),
    buildCell(2, 1, inBhyam, makeSteps(s, 'भ्याम्', [{ stage: inBhyam, sutras: ['8.2.7'] }])),
    buildCell(2, 2, inBhih, makeSteps(s, 'भिस्', [{ stage: inBhih, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),
    buildCell(3, 0, ine, makeSteps(s, 'ङे', [{ stage: ine, sutras: ['4.1.2'] }])),
    buildCell(3, 1, inBhyam, makeSteps(s, 'भ्याम्', [{ stage: inBhyam, sutras: ['8.2.7'] }])),
    buildCell(3, 2, inBhyah, makeSteps(s, 'भ्यस्', [{ stage: inBhyah, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),
    buildCell(4, 0, inah, makeSteps(s, 'ङसिँ', [{ stage: inah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, inBhyam, makeSteps(s, 'भ्याम्', [{ stage: inBhyam, sutras: ['8.2.7'] }])),
    buildCell(4, 2, inBhyah, makeSteps(s, 'भ्यस्', [{ stage: inBhyah, sutras: ['8.2.7', '8.2.66', '8.3.15'] }])),
    buildCell(5, 0, inah, makeSteps(s, 'ङस्', [{ stage: inah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, inoh, makeSteps(s, 'ओस्', [{ stage: inoh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, inaam, makeSteps(s, 'आम्', [{ stage: inaam, sutras: ['4.1.2'] }])),
    buildCell(6, 0, ini, makeSteps(s, 'ङि', [{ stage: ini, sutras: ['4.1.2'] }])),
    buildCell(6, 1, inoh, makeSteps(s, 'ओस्', [{ stage: inoh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, inSu, makeSteps(s, 'सुप्', [{ stage: inSu, sutras: ['8.2.7', '8.3.59'] }])),
    buildCell(7, 0, `हे ${inBase}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: inBase, sutras: ['8.2.8'] }])),
    buildCell(7, 1, `हे ${inau}`, makeSteps(s, 'औ', [{ stage: inau, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${inah}`, makeSteps(s, 'जस्', [{ stage: inah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeIikarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 1.4.4 नेयङुवङ्स्थानावस्त्री (non-nadī masculine ई stems: अग्रणीः, अग्रण्यौ, अग्रण्यः)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ई' || finalPhoneme === 'इ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ई');
  const yBase = composeDevanagari([...rootBase, 'य']);
  const ya = composeDevanagari([...rootBase, 'य', 'आ']);
  const ye = composeDevanagari([...rootBase, 'य', 'ए']);
  const yau = composeDevanagari([...rootBase, 'य', 'औ']);
  const yah = `${composeDevanagari([...rootBase, 'य', 'अ'])}${VISARGA}`;
  const yam = `${composeDevanagari([...rootBase, 'य', 'अ'])}म्`;
  const yoh = `${composeDevanagari([...rootBase, 'य', 'ओ'])}${VISARGA}`;
  const yaam = `${composeDevanagari([...rootBase, 'य', 'आ'])}म्`;
  const bhyam = `${s}भ्याम्`;
  const bhih = `${s}भिः`;
  const bhyah = `${s}भ्यः`;
  const su = `${s}षु`;
  const nomSg = `${s}${VISARGA}`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['1.4.4', '8.2.66', '8.3.15'] }])),
    buildCell(0, 1, yau, makeSteps(s, 'औ', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(0, 2, yah, makeSteps(s, 'जस्', [{ stage: yah, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(1, 0, `${yam}-${s}म्`, makeSteps(s, 'अम्', [{ stage: `${yam} / ${s}म्`, sutras: ['6.1.77', '6.1.107'] }])),
    buildCell(1, 1, yau, makeSteps(s, 'औट्', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(1, 2, yah, makeSteps(s, 'शस्', [{ stage: yah, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(2, 0, ya, makeSteps(s, 'टा', [{ stage: ya, sutras: ['6.1.77'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(3, 0, ye, makeSteps(s, 'ङे', [{ stage: ye, sutras: ['6.1.77'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 0, yah, makeSteps(s, 'ङसिँ', [{ stage: yah, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 0, yah, makeSteps(s, 'ङस्', [{ stage: yah, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 2, `${yaam}-${s}णाम्-${s}नाम्`, makeSteps(s, 'आम्', [{ stage: yaam, sutras: ['6.1.77'] }])),
    buildCell(6, 0, `${yaam}-${s}-${composeDevanagari([...rootBase, 'य', 'इ'])}`, makeSteps(s, 'ङि', [{ stage: yaam, sutras: ['7.3.116', '6.1.77'] }])),
    buildCell(6, 1, yoh, makeSteps(s, 'ओस्', [{ stage: yoh, sutras: ['6.1.77', '8.2.66', '8.3.15'] }])),
    buildCell(6, 2, su, makeSteps(s, 'सुप्', [{ stage: su, sutras: ['8.3.59'] }])),
    buildCell(7, 0, `हे ${nomSg}-हे ${joinPhonemes(rootBase, 'इ')}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: `${yBase}→${nomSg}`, sutras: ['1.4.4', '8.2.66', '8.3.15'] }])),
    buildCell(7, 1, `हे ${yau}`, makeSteps(s, 'औ', [{ stage: yau, sutras: ['6.1.77'] }])),
    buildCell(7, 2, `हे ${yah}`, makeSteps(s, 'जस्', [{ stage: yah, sutras: ['6.1.77'] }])),
  ];
}

function synthesizeMatupNapumsaka(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // नपुंसकलिङ्ग मतुप्/वतुप्: अष्ठीवद्-अष्ठीवत्, अष्ठीवती, अष्ठीवन्ति (7.1.70, 7.1.72)
  const masc = synthesizeMatupPullinga(stem);
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'त' || finalPhoneme === 'द' ? basePhonemes : decomposeDevanagari(stem);
  const tBase = composeDevanagari([...rootBase, 'त']);
  const dBase = composeDevanagari([...rootBase, 'द']);
  const nomSg = `${dBase}-${tBase}`;
  const nomDu = `${composeDevanagari([...rootBase, 'त', 'ई'])}`;
  const nomPl = `${composeDevanagari([...rootBase, 'न', 'त', 'इ'])}`;
  const s = composeDevanagari([...rootBase, 'त']);
  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['7.1.23', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, nomDu, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(0, 2, nomPl, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.70', '7.1.72'] }])),
    buildCell(1, 0, nomSg, makeSteps(s, 'अम्', [{ stage: nomSg, sutras: ['7.1.23', '8.2.39', '8.4.56'] }])),
    buildCell(1, 1, nomDu, makeSteps(s, 'औट्', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(1, 2, nomPl, makeSteps(s, 'शस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.70', '7.1.72'] }])),
    ...masc.slice(6, 21),
    buildCell(7, 0, `हे ${dBase}-हे ${tBase}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['7.1.23', '8.2.39', '8.4.56'] }])),
    buildCell(7, 1, `हे ${nomDu}`, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(7, 2, `हे ${nomPl}`, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.70', '7.1.72'] }])),
  ];
}

function synthesizeIikarantaIyanPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 6.4.77 अचि श्नुधातुभ्रुवां य्वोरियङुवङौ (धी/भी/श्री/ह्री compounds: सुधीः, सुधियौ, सुधियः, सुधियम्, सुधियि, सुधीषु)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ई' || finalPhoneme === 'इ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ई');
  const iyBase = [...rootBase, 'इ', 'य'];
  const iyau = composeDevanagari([...iyBase, 'औ']);
  const iyah = `${composeDevanagari([...iyBase, 'अ'])}${VISARGA}`;
  const iyam = `${composeDevanagari([...iyBase, 'अ'])}म्`;
  const iya = composeDevanagari([...iyBase, 'आ']);
  const iye = composeDevanagari([...iyBase, 'ए']);
  const iyoh = `${composeDevanagari([...iyBase, 'ओ'])}${VISARGA}`;
  const iyaam = `${composeDevanagari([...iyBase, 'आ'])}म्`;
  const iyi = composeDevanagari([...iyBase, 'इ']);
  const bhyam = `${s}भ्याम्`;
  const bhih = `${s}भिः`;
  const bhyah = `${s}भ्यः`;
  const su = `${s}षु`;
  const nomSg = `${s}${VISARGA}`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['1.4.4', '8.2.66', '8.3.15'] }])),
    buildCell(0, 1, iyau, makeSteps(s, 'औ', [{ stage: iyau, sutras: ['6.4.77'] }])),
    buildCell(0, 2, iyah, makeSteps(s, 'जस्', [{ stage: iyah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(1, 0, iyam, makeSteps(s, 'अम्', [{ stage: iyam, sutras: ['6.4.77'] }])),
    buildCell(1, 1, iyau, makeSteps(s, 'औट्', [{ stage: iyau, sutras: ['6.4.77'] }])),
    buildCell(1, 2, iyah, makeSteps(s, 'शस्', [{ stage: iyah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(2, 0, iya, makeSteps(s, 'टा', [{ stage: iya, sutras: ['6.4.77'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(3, 0, iye, makeSteps(s, 'ङे', [{ stage: iye, sutras: ['6.4.77'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 0, iyah, makeSteps(s, 'ङसिँ', [{ stage: iyah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 0, iyah, makeSteps(s, 'ङस्', [{ stage: iyah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 1, iyoh, makeSteps(s, 'ओस्', [{ stage: iyoh, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 2, iyaam, makeSteps(s, 'आम्', [{ stage: iyaam, sutras: ['6.4.77'] }])),
    buildCell(6, 0, iyi, makeSteps(s, 'ङि', [{ stage: iyi, sutras: ['6.4.77'] }])),
    buildCell(6, 1, iyoh, makeSteps(s, 'ओस्', [{ stage: iyoh, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(6, 2, su, makeSteps(s, 'सुप्', [{ stage: su, sutras: ['8.3.59'] }])),
    buildCell(7, 0, `हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(7, 1, `हे ${iyau}`, makeSteps(s, 'औ', [{ stage: iyau, sutras: ['6.4.77'] }])),
    buildCell(7, 2, `हे ${iyah}`, makeSteps(s, 'जस्', [{ stage: iyah, sutras: ['6.4.77'] }])),
  ];
}

function synthesizeShatrPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 7.1.70 उगिदचां सर्वनामस्थानेऽधातोः (शतृ present participle: गच्छन्, गच्छन्तौ, गच्छन्तः, गच्छतः; short अ in 1.1)
  const mat = synthesizeMatupPullinga(stem);
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'त' || finalPhoneme === 'द' ? basePhonemes : decomposeDevanagari(stem);
  const s = composeDevanagari([...rootBase, 'त']);
  const nomSg = composeDevanagari([...rootBase, 'न']);
  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: `${nomSg}त्`, sutras: ['7.1.70'] }, { stage: nomSg, sutras: ['6.1.68', '8.2.23'] }])),
    ...mat.slice(1, 21),
    buildCell(7, 0, `हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['7.1.70', '8.2.23'] }])),
    mat[22]!,
    mat[23]!,
  ];
}

function synthesizeUukarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 6.4.77 अचि श्नुधातुभ्रुवां य्वोरियङुवङौ (अग्निभूः, अग्निभुवौ, अग्निभुवः, अग्निभुवम्, अग्निभूषु)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ऊ' || finalPhoneme === 'उ' ? basePhonemes : decomposeDevanagari(stem);
  const s = joinPhonemes(rootBase, 'ऊ');
  const uvBase = [...rootBase, 'उ', 'व'];
  const uvau = composeDevanagari([...uvBase, 'औ']);
  const uvah = `${composeDevanagari([...uvBase, 'अ'])}${VISARGA}`;
  const uvam = `${composeDevanagari([...uvBase, 'अ'])}म्`;
  const uva = composeDevanagari([...uvBase, 'आ']);
  const uve = composeDevanagari([...uvBase, 'ए']);
  const uvoh = `${composeDevanagari([...uvBase, 'ओ'])}${VISARGA}`;
  const uvaam = `${composeDevanagari([...uvBase, 'आ'])}म्`;
  const uvi = composeDevanagari([...uvBase, 'इ']);
  const bhyam = `${s}भ्याम्`;
  const bhih = `${s}भिः`;
  const bhyah = `${s}भ्यः`;
  const su = `${s}षु`;
  const nomSg = `${s}${VISARGA}`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(0, 1, uvau, makeSteps(s, 'औ', [{ stage: uvau, sutras: ['6.4.77'] }])),
    buildCell(0, 2, uvah, makeSteps(s, 'जस्', [{ stage: uvah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(1, 0, uvam, makeSteps(s, 'अम्', [{ stage: uvam, sutras: ['6.4.77'] }])),
    buildCell(1, 1, uvau, makeSteps(s, 'औट्', [{ stage: uvau, sutras: ['6.4.77'] }])),
    buildCell(1, 2, uvah, makeSteps(s, 'शस्', [{ stage: uvah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(2, 0, uva, makeSteps(s, 'टा', [{ stage: uva, sutras: ['6.4.77'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(3, 0, uve, makeSteps(s, 'ङे', [{ stage: uve, sutras: ['6.4.77'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 0, uvah, makeSteps(s, 'ङसिँ', [{ stage: uvah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['4.1.2'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 0, uvah, makeSteps(s, 'ङस्', [{ stage: uvah, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 1, uvoh, makeSteps(s, 'ओस्', [{ stage: uvoh, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(5, 2, uvaam, makeSteps(s, 'आम्', [{ stage: uvaam, sutras: ['6.4.77'] }])),
    buildCell(6, 0, uvi, makeSteps(s, 'ङि', [{ stage: uvi, sutras: ['6.4.77'] }])),
    buildCell(6, 1, uvoh, makeSteps(s, 'ओस्', [{ stage: uvoh, sutras: ['6.4.77', '8.2.66', '8.3.15'] }])),
    buildCell(6, 2, su, makeSteps(s, 'सुप्', [{ stage: su, sutras: ['8.3.59'] }])),
    buildCell(7, 0, `हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(7, 1, `हे ${uvau}`, makeSteps(s, 'औ', [{ stage: uvau, sutras: ['6.4.77'] }])),
    buildCell(7, 2, `हे ${uvah}`, makeSteps(s, 'जस्', [{ stage: uvah, sutras: ['6.4.77'] }])),
  ];
}

function synthesizeInkarantaNapumsaka(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // नपुंसकलिङ्ग इन्-अन्त: अतिसारकि, अतिसारकिणी, अतिसारकीणि (7.1.23, 7.1.19, 7.1.20, 7.1.72, 6.4.8, 8.4.2)
  const masc = synthesizeInkarantaPullinga(stem);
  const ph = decomposeDevanagari(stem);
  const hasInEnd = ph.length >= 2 && ph[ph.length - 1] === 'न' && ph[ph.length - 2] === 'इ';
  const baseBeforeIn = hasInEnd ? ph.slice(0, -2) : ph;
  const s = composeDevanagari([...baseBeforeIn, 'इ', 'न']);
  const natv = (raw: string, sufLen: number): string => applyNatvaToSuffix(raw, sufLen).text;
  const nomSg = composeDevanagari([...baseBeforeIn, 'इ']);
  const nomDu = natv(composeDevanagari([...baseBeforeIn, 'इ', 'न', 'ई']), 2);
  const nomPl = natv(composeDevanagari([...baseBeforeIn, 'ई', 'न', 'इ']), 2);

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['7.1.23', '8.2.7'] }])),
    buildCell(0, 1, nomDu, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(0, 2, nomPl, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72', '6.4.8', '8.4.2'] }])),
    buildCell(1, 0, nomSg, makeSteps(s, 'अम्', [{ stage: nomSg, sutras: ['7.1.23', '8.2.7'] }])),
    buildCell(1, 1, nomDu, makeSteps(s, 'औट्', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(1, 2, nomPl, makeSteps(s, 'शस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72', '6.4.8', '8.4.2'] }])),
    ...masc.slice(6, 21),
    buildCell(7, 0, `हे ${s}-हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: `${s} / ${nomSg}`, sutras: ['8.2.7', '8.2.8'] }])),
    buildCell(7, 1, `हे ${nomDu}`, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(7, 2, `हे ${nomPl}`, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72', '6.4.8', '8.4.2'] }])),
  ];
}

function synthesizeIyasunPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 6.4.10 सान्तमहतः संयोगस्य + 7.1.70 उगिदचां सर्वनामस्थानेऽधातोः + 8.2.23 संयोगान्तस्य लोपः (अणीयान्, अणीयांसौ, अणीयांसः)
  const neut = synthesizeSakarantaNapumsaka(stem);
  const ph = decomposeDevanagari(stem);
  const hasAsEnd = ph.length >= 2 && ph[ph.length - 1] === 'स' && ph[ph.length - 2] === 'अ';
  const beforeAs = hasAsEnd ? ph.slice(0, -2) : ph;
  const s = composeDevanagari([...beforeAs, 'अ', 'स']);
  const nomSg = composeDevanagari([...beforeAs, 'आ', 'न']);
  const vocSg = composeDevanagari([...beforeAs, 'अ', 'न']);
  const strongBase = [...beforeAs, 'आ', ANUSVARA, 'स'];
  const au = composeDevanagari([...strongBase, 'औ']);
  const ah = `${composeDevanagari([...strongBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...strongBase, 'अ'])}म्`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: `${nomSg}स्`, sutras: ['7.1.70', '6.4.10'] }, { stage: nomSg, sutras: ['6.1.68', '8.2.23'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['7.1.70', '6.4.10', '8.3.24'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['7.1.70', '6.4.10', '8.3.24', '8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['7.1.70', '6.4.10', '8.3.24'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['7.1.70', '6.4.10', '8.3.24'] }])),
    buildCell(1, 2, `${composeDevanagari([...beforeAs, 'अ', 'स', 'अ'])}${VISARGA}`, makeSteps(s, 'शस्', [{ stage: `${composeDevanagari([...beforeAs, 'अ', 'स', 'अ'])}${VISARGA}`, sutras: ['8.2.66', '8.3.15'] }])),
    ...neut.slice(6, 21),
    buildCell(7, 0, `हे ${vocSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: vocSg, sutras: ['7.1.70', '6.1.68', '8.2.23'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['7.1.70', '6.4.10'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['7.1.70', '6.4.10'] }])),
  ];
}

function synthesizeCakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 8.2.30 चोः कुः + 8.2.39 झलां जशोऽन्ते + 8.4.56 वावसाने; 7.1.70 उगिदचां नुम् for -अच्/-अञ्च् stems
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'च' ? basePhonemes : decomposeDevanagari(stem);
  const isAnchStem = rootBase.length >= 2 && rootBase[rootBase.length - 1] === 'अ' && !stem.endsWith('वाच्') && !stem.endsWith('ऋच्') && !stem.endsWith('प्राच्');
  const s = composeDevanagari([...rootBase, 'च']);
  const gForm = composeDevanagari([...rootBase, 'ग']);
  const kForm = composeDevanagari([...rootBase, 'क']);
  const bhyam = `${gForm}भ्याम्`;
  const bhih = `${gForm}भिः`;
  const bhyah = `${gForm}भ्यः`;
  const ksu = `${kForm}षु`;

  if (isAnchStem) {
    // 7.1.70 नुम्: अन्वङ्, अन्वञ्चौ, अन्वञ्चः, अन्वञ्चम्, अन्वग्भ्याम्, अन्वक्षु
    const ngForm = composeDevanagari([...rootBase, 'ङ']);
    const nchBase = [...rootBase, 'ञ', 'च'];
    const au = composeDevanagari([...nchBase, 'औ']);
    const ah = `${composeDevanagari([...nchBase, 'अ'])}${VISARGA}`;
    const am = `${composeDevanagari([...nchBase, 'अ'])}म्`;
    const weakAh = `${composeDevanagari([...rootBase, 'च', 'अ'])}${VISARGA}`;
    const a = composeDevanagari([...rootBase, 'च', 'आ']);
    const e = composeDevanagari([...rootBase, 'च', 'ए']);
    const oh = `${composeDevanagari([...rootBase, 'च', 'ओ'])}${VISARGA}`;
    const aam = `${composeDevanagari([...rootBase, 'च', 'आ'])}म्`;
    const i = composeDevanagari([...rootBase, 'च', 'इ']);

    return [
      buildCell(0, 0, ngForm, makeSteps(s, 'सुँ', [{ stage: `${ngForm}क्`, sutras: ['7.1.70', '8.2.30'] }, { stage: ngForm, sutras: ['6.1.68', '8.2.23'] }])),
      buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['7.1.70', '8.4.58'] }])),
      buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['7.1.70', '8.4.58', '8.2.66', '8.3.15'] }])),
      buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['7.1.70', '8.4.58'] }])),
      buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['7.1.70', '8.4.58'] }])),
      buildCell(1, 2, weakAh, makeSteps(s, 'शस्', [{ stage: weakAh, sutras: ['8.2.66', '8.3.15'] }])),
      buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
      buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
      buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
      buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
      buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
      buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
      buildCell(4, 0, weakAh, makeSteps(s, 'ङसिँ', [{ stage: weakAh, sutras: ['8.2.66', '8.3.15'] }])),
      buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
      buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
      buildCell(5, 0, weakAh, makeSteps(s, 'ङस्', [{ stage: weakAh, sutras: ['8.2.66', '8.3.15'] }])),
      buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
      buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),
      buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
      buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
      buildCell(6, 2, ksu, makeSteps(s, 'सुप्', [{ stage: ksu, sutras: ['8.2.30', '8.4.55', '8.3.59'] }])),
      buildCell(7, 0, `हे ${ngForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: ngForm, sutras: ['7.1.70', '8.2.30', '8.2.23'] }])),
      buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['7.1.70'] }])),
      buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['7.1.70'] }])),
    ];
  }

  const cBase = [...rootBase, 'च'];
  const nomSg = `${gForm}-${kForm}`;
  const au = composeDevanagari([...cBase, 'औ']);
  const ah = `${composeDevanagari([...cBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...cBase, 'अ'])}म्`;
  const a = composeDevanagari([...cBase, 'आ']);
  const e = composeDevanagari([...cBase, 'ए']);
  const oh = `${composeDevanagari([...cBase, 'ओ'])}${VISARGA}`;
  const aam = `${composeDevanagari([...cBase, 'आ'])}म्`;
  const i = composeDevanagari([...cBase, 'इ']);

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['8.2.30', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(4, 0, ah, makeSteps(s, 'ङसिँ', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(5, 0, ah, makeSteps(s, 'ङस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),
    buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
    buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, ksu, makeSteps(s, 'सुप्', [{ stage: ksu, sutras: ['8.2.30', '8.4.55', '8.3.59'] }])),
    buildCell(7, 0, `हे ${gForm}-हे ${kForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['8.2.30', '8.2.39', '8.4.56'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeShakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 8.2.36 व्रश्चभ्रस्ज...शां षः + 7.1.89 / 8.2.62 (दृश् → अदृग्-अदृक्, अदृशौ, अदृशः, अदृग्भ्याम्, अदृक्षु)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'श' ? basePhonemes : decomposeDevanagari(stem);
  const shBase = [...rootBase, 'श'];
  const s = composeDevanagari(shBase);
  const isDrik = rootBase.length >= 2 && rootBase[rootBase.length - 1] === 'ऋ' && rootBase[rootBase.length - 2] === 'द';
  const gForm = composeDevanagari([...rootBase, isDrik ? 'ग' : 'ड']);
  const kForm = composeDevanagari([...rootBase, isDrik ? 'क' : 'ट']);
  const nomSg = isDrik ? `${gForm}-${composeDevanagari([...rootBase, 'ख'])}-${kForm}` : `${gForm}-${kForm}`;
  const bhyam = `${gForm}भ्याम्`;
  const bhih = `${gForm}भिः`;
  const bhyah = `${gForm}भ्यः`;
  const locPl = isDrik ? `${kForm}षु` : `${kForm}सु-${kForm}त्सु`;
  const au = composeDevanagari([...shBase, 'औ']);
  const ah = `${composeDevanagari([...shBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...shBase, 'अ'])}म्`;
  const a = composeDevanagari([...shBase, 'आ']);
  const e = composeDevanagari([...shBase, 'ए']);
  const oh = `${composeDevanagari([...shBase, 'ओ'])}${VISARGA}`;
  const aam = `${composeDevanagari([...shBase, 'आ'])}म्`;
  const i = composeDevanagari([...shBase, 'इ']);

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(4, 0, ah, makeSteps(s, 'ङसिँ', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: [isDrik ? '8.2.62' : '8.2.36', '8.2.39'] }])),
    buildCell(5, 0, ah, makeSteps(s, 'ङस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),
    buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
    buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, locPl, makeSteps(s, 'सुप्', [{ stage: locPl, sutras: ['8.2.36', '8.4.55', '8.3.59'] }])),
    buildCell(7, 0, isDrik ? `हे ${gForm}-हे ${composeDevanagari([...rootBase, 'ख'])}-हे ${kForm}` : `हे ${gForm}-हे ${kForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['8.2.36', '8.4.56'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeSshakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 8.4.41 ष्टुना ष्टुः + 8.2.39 + 8.4.56 (गोरक्ष् → गोरड्-गोरट्, गोरक्षौ, गोरक्षः, गोरट्सु-गोरट्त्सु)
  // 8.2.66 ससजुषो रुः for -उष् / -इष् / -ईर्ष् stems (चिकीर्ष् → चिकीः, जगच्चक्षुष् → जगच्चक्षुः)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ष' ? basePhonemes : decomposeDevanagari(stem);
  const ssBase = [...rootBase, 'ष'];
  const s = composeDevanagari(ssBase);
  const pen = rootBase[rootBase.length - 1] ?? '';
  const isRuStem = pen === 'उ' || pen === 'र';
  const rBase = pen === 'र' ? composeDevanagari(rootBase) : composeDevanagari([...rootBase, 'र']);
  const nomSg = isRuStem
    ? `${composeDevanagari(pen === 'र' ? rootBase.slice(0, -1) : rootBase)}${VISARGA}`
    : `${composeDevanagari([...rootBase.slice(0, pen === 'क' ? -1 : undefined), 'ड'])}-${composeDevanagari([...rootBase.slice(0, pen === 'क' ? -1 : undefined), 'ट'])}`;
  // Note: for गोरक्ष् (क+ष), 8.2.23 drops final ष before पदान्त/झल् giving गोरक् OR 8.2.36+8.4.41 gives गोरट्/गोरड्!
  const consStem = pen === 'क' ? rootBase.slice(0, -1) : rootBase;
  const dForm = composeDevanagari([...consStem, 'ड']);
  const tForm = composeDevanagari([...consStem, 'ट']);
  const bhyam = isRuStem ? `${rBase}भ्याम्` : `${dForm}भ्याम्`;
  const bhih = isRuStem ? `${rBase}भिः` : `${dForm}भिः`;
  const bhyah = isRuStem ? `${rBase}भ्यः` : `${dForm}भ्यः`;
  const locPl = isRuStem
    ? pen === 'र'
      ? `${composeDevanagari(ssBase)}ु`
      : `${composeDevanagari(rootBase)}${VISARGA}षु-${composeDevanagari([...rootBase, 'ष', 'ष', 'उ'])}`
    : `${tForm}सु-${tForm}त्सु`;
  const au = composeDevanagari([...ssBase, 'औ']);
  const ah = `${composeDevanagari([...ssBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...ssBase, 'अ'])}म्`;
  const a = composeDevanagari([...ssBase, 'आ']);
  const e = composeDevanagari([...ssBase, 'ए']);
  const oh = `${composeDevanagari([...ssBase, 'ओ'])}${VISARGA}`;
  const aam = `${composeDevanagari([...ssBase, 'आ'])}म्`;
  const i = composeDevanagari([...ssBase, 'इ']);
  const vocSg = isRuStem ? `हे ${nomSg}` : `हे ${dForm}-हे ${tForm}`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(4, 0, ah, makeSteps(s, 'ङसिँ', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.2.39'] }])),
    buildCell(5, 0, ah, makeSteps(s, 'ङस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),
    buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
    buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, locPl, makeSteps(s, 'सुप्', [{ stage: locPl, sutras: ['8.4.41', '8.3.36', '8.3.59'] }])),
    buildCell(7, 0, vocSg, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: [isRuStem ? '8.2.66' : '8.4.41', '8.4.56'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeJakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 8.2.30 चोः कुः + 8.2.39 झलां जशोऽन्ते + 8.4.56 वावसाने (अतिशक्तिभाग्-अतिशक्तिभाक्, भाजौ, भाजः, भाक्षु)
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'ज' ? basePhonemes : decomposeDevanagari(stem);
  const jBase = [...rootBase, 'ज'];
  const s = composeDevanagari(jBase);
  const gForm = composeDevanagari([...rootBase, 'ग']);
  const kForm = composeDevanagari([...rootBase, 'क']);
  const nomSg = `${gForm}-${kForm}`;
  const au = composeDevanagari([...jBase, 'औ']);
  const ah = `${composeDevanagari([...jBase, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...jBase, 'अ'])}म्`;
  const a = composeDevanagari([...jBase, 'आ']);
  const e = composeDevanagari([...jBase, 'ए']);
  const oh = `${composeDevanagari([...jBase, 'ओ'])}${VISARGA}`;
  const aam = `${composeDevanagari([...jBase, 'आ'])}म्`;
  const i = composeDevanagari([...jBase, 'इ']);
  const bhyam = `${gForm}भ्याम्`;
  const bhih = `${gForm}भिः`;
  const bhyah = `${gForm}भ्यः`;
  const ksu = `${kForm}षु`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['8.2.30', '8.2.39', '8.4.56'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(2, 0, a, makeSteps(s, 'टा', [{ stage: a, sutras: ['4.1.2'] }])),
    buildCell(2, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(2, 2, bhih, makeSteps(s, 'भिस्', [{ stage: bhih, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(3, 0, e, makeSteps(s, 'ङे', [{ stage: e, sutras: ['4.1.2'] }])),
    buildCell(3, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(3, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(4, 0, ah, makeSteps(s, 'ङसिँ', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, bhyam, makeSteps(s, 'भ्याम्', [{ stage: bhyam, sutras: ['8.2.30', '8.2.39'] }])),
    buildCell(4, 2, bhyah, makeSteps(s, 'भ्यस्', [{ stage: bhyah, sutras: ['8.2.30', '8.2.39', '8.2.66', '8.3.15'] }])),
    buildCell(5, 0, ah, makeSteps(s, 'ङस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, aam, makeSteps(s, 'आम्', [{ stage: aam, sutras: ['4.1.2'] }])),
    buildCell(6, 0, i, makeSteps(s, 'ङि', [{ stage: i, sutras: ['4.1.2'] }])),
    buildCell(6, 1, oh, makeSteps(s, 'ओस्', [{ stage: oh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, ksu, makeSteps(s, 'सुप्', [{ stage: ksu, sutras: ['8.2.30', '8.4.55', '8.3.59'] }])),
    buildCell(7, 0, `हे ${gForm}-हे ${kForm}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['8.2.30', '8.2.39', '8.4.56'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeNakarantaNapumsaka(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // नपुंसकलिङ्ग अन्-अन्त: अकृष्णकर्म, अकृष्णकर्मणी-अकृष्णकर्मनी, अकृष्णकर्माणि (8.2.7, 6.4.8, 8.4.2)
  const masc = synthesizeNakarantaPullinga(stem);
  const ph = decomposeDevanagari(stem);
  const endsWithAn = ph.length >= 2 && ph[ph.length - 1] === 'न' && ph[ph.length - 2] === 'अ';
  const beforeAn = endsWithAn ? ph.slice(0, -2) : ph;
  const anBase = [...beforeAn, 'अ', 'न'];
  const s = composeDevanagari(anBase);
  const natv = (raw: string, sufLen: number): string => applyNatvaToSuffix(raw, sufLen).text;
  const nomSg = composeDevanagari([...beforeAn, 'अ']);
  const dropA = shouldDropAnVowelInWeakCases(s);
  const duWeak = natv(dropA ? appendWeakAnCase(beforeAn, 'ई') : composeDevanagari([...anBase, 'ई']), 2);
  const duFull = natv(composeDevanagari([...anBase, 'ई']), 2);
  const nomDu = dropA ? `${duWeak}-${duFull}` : duFull;
  const nomPl = natv(composeDevanagari([...beforeAn, 'आ', 'न', 'इ']), 2);
  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['7.1.23', '8.2.7'] }])),
    buildCell(0, 1, nomDu, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(0, 2, nomPl, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '6.4.8', '8.4.2'] }])),
    buildCell(1, 0, nomSg, makeSteps(s, 'अम्', [{ stage: nomSg, sutras: ['7.1.23', '8.2.7'] }])),
    buildCell(1, 1, nomDu, makeSteps(s, 'औट्', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(1, 2, nomPl, makeSteps(s, 'शस्', [{ stage: nomPl, sutras: ['7.1.20', '6.4.8', '8.4.2'] }])),
    ...masc.slice(6, 21),
    buildCell(7, 0, `हे ${s}-हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['8.2.7', '8.2.8'] }])),
    buildCell(7, 1, `हे ${nomDu}`, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19', '8.4.2'] }])),
    buildCell(7, 2, `हे ${nomPl}`, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '6.4.8', '8.4.2'] }])),
  ];
}

function synthesizeSakarantaPullinga(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  // 6.4.14 अत्वसन्तस्य चाधातोः (अङ्गिराः, अङ्गिरसौ, अङ्गिरसः; इस्/उस्: वेधाः/विद्वस् style fallback)
  const neut = synthesizeSakarantaNapumsaka(stem);
  const ph = decomposeDevanagari(stem);
  const lastPh = ph[ph.length - 1] ?? '';
  const vowelPh = ph.length >= 2 ? (ph[ph.length - 2] ?? 'अ') : 'अ';
  const hasSakaraEnd = lastPh === 'स' && (vowelPh === 'अ' || vowelPh === 'इ' || vowelPh === 'उ');
  const rootBeforeVowel = hasSakaraEnd ? ph.slice(0, -2) : ph;
  const stemVowel = hasSakaraEnd ? vowelPh : 'अ';
  const isInUk = stemVowel === 'इ' || stemVowel === 'उ';
  const weakCons = isInUk ? 'ष' : 'स';
  const s = composeDevanagari([...rootBeforeVowel, stemVowel, 'स']);
  const nomSg = stemVowel === 'अ'
    ? `${composeDevanagari([...rootBeforeVowel, 'आ'])}${VISARGA}`
    : `${composeDevanagari([...rootBeforeVowel, stemVowel])}${VISARGA}`;
  const au = composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'औ']);
  const ah = `${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'अ'])}${VISARGA}`;
  const am = `${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'अ'])}म्`;
  const vocSg = `${composeDevanagari([...rootBeforeVowel, stemVowel])}${VISARGA}`;
  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: stemVowel === 'अ' ? ['6.4.14', '8.2.66', '8.3.15'] : ['8.2.66', '8.3.15'] }])),
    buildCell(0, 1, au, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(0, 2, ah, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(1, 0, am, makeSteps(s, 'अम्', [{ stage: am, sutras: ['4.1.2'] }])),
    buildCell(1, 1, au, makeSteps(s, 'औट्', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(1, 2, ah, makeSteps(s, 'शस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
    ...neut.slice(6, 21),
    buildCell(7, 0, `हे ${vocSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: vocSg, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(7, 1, `हे ${au}`, makeSteps(s, 'औ', [{ stage: au, sutras: ['4.1.2'] }])),
    buildCell(7, 2, `हे ${ah}`, makeSteps(s, 'जस्', [{ stage: ah, sutras: ['8.2.66', '8.3.15'] }])),
  ];
}

function synthesizeSakarantaNapumsaka(stem: string): ReadonlyArray<GeneratedSubantaCell> {
  const ph = decomposeDevanagari(stem);
  const lastPh = ph[ph.length - 1] ?? '';
  const vowelPh = ph.length >= 2 ? (ph[ph.length - 2] ?? 'अ') : 'अ';
  const hasSakaraEnd = lastPh === 'स' && (vowelPh === 'अ' || vowelPh === 'इ' || vowelPh === 'उ');
  const rootBeforeVowel = hasSakaraEnd ? ph.slice(0, -2) : ph;
  const stemVowel = hasSakaraEnd ? vowelPh : 'अ';
  const sBase = [...rootBeforeVowel, stemVowel, 'स'];
  const s = composeDevanagari(sBase);

  const nomSg = `${composeDevanagari([...rootBeforeVowel, stemVowel])}${VISARGA}`;
  const isInUk = stemVowel === 'इ' || stemVowel === 'उ';
  const weakCons = isInUk ? 'ष' : 'स';
  const longStemVowel = stemVowel === 'अ' ? 'आ' : stemVowel === 'इ' ? 'ई' : 'ऊ';

  const nomDu = composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'ई']);
  const nomPl = `${composeDevanagari([...rootBeforeVowel, longStemVowel])}${ANUSVARA}${isInUk ? 'षि' : 'सि'}`;
  const sa = composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'आ']);
  const se = composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'ए']);
  const sah = `${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'अ'])}${VISARGA}`;
  const soh = `${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'ओ'])}${VISARGA}`;
  const sam = `${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'आ'])}म्`;
  const si = composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, 'इ']);

  const obhyam = isInUk
    ? `${composeDevanagari([...rootBeforeVowel, stemVowel, 'र'])}भ्याम्`
    : `${composeDevanagari([...rootBeforeVowel, 'ओ'])}भ्याम्`;
  const obhih = isInUk
    ? `${composeDevanagari([...rootBeforeVowel, stemVowel, 'र'])}भिः`
    : `${composeDevanagari([...rootBeforeVowel, 'ओ'])}भिः`;
  const obhyah = isInUk
    ? `${composeDevanagari([...rootBeforeVowel, stemVowel, 'र'])}भ्यः`
    : `${composeDevanagari([...rootBeforeVowel, 'ओ'])}भ्यः`;
  const ssu = `${nomSg}सु-${composeDevanagari([...rootBeforeVowel, stemVowel, weakCons, weakCons, 'उ'])}`;

  return [
    buildCell(0, 0, nomSg, makeSteps(s, 'सुँ', [{ stage: nomSg, sutras: ['7.1.23', '8.2.66', '8.3.15'] }])),
    buildCell(0, 1, nomDu, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(0, 2, nomPl, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72', '6.4.10', '8.3.24'] }])),

    buildCell(1, 0, nomSg, makeSteps(s, 'अम्', [{ stage: nomSg, sutras: ['7.1.23', '8.2.66', '8.3.15'] }])),
    buildCell(1, 1, nomDu, makeSteps(s, 'औट्', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(1, 2, nomPl, makeSteps(s, 'शस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72', '6.4.10'] }])),

    buildCell(2, 0, sa, makeSteps(s, 'टा', [{ stage: sa, sutras: ['4.1.2'] }])),
    buildCell(2, 1, obhyam, makeSteps(s, 'भ्याम्', [{ stage: obhyam, sutras: ['8.2.66', '6.1.114', '6.1.87'] }])),
    buildCell(2, 2, obhih, makeSteps(s, 'भिस्', [{ stage: obhih, sutras: ['8.2.66', '6.1.114', '6.1.87', '8.3.15'] }])),

    buildCell(3, 0, se, makeSteps(s, 'ङे', [{ stage: se, sutras: ['4.1.2'] }])),
    buildCell(3, 1, obhyam, makeSteps(s, 'भ्याम्', [{ stage: obhyam, sutras: ['8.2.66', '6.1.114', '6.1.87'] }])),
    buildCell(3, 2, obhyah, makeSteps(s, 'भ्यस्', [{ stage: obhyah, sutras: ['8.2.66', '6.1.114', '6.1.87', '8.3.15'] }])),

    buildCell(4, 0, sah, makeSteps(s, 'ङसिँ', [{ stage: sah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(4, 1, obhyam, makeSteps(s, 'भ्याम्', [{ stage: obhyam, sutras: ['8.2.66', '6.1.114', '6.1.87'] }])),
    buildCell(4, 2, obhyah, makeSteps(s, 'भ्यस्', [{ stage: obhyah, sutras: ['8.2.66', '6.1.114', '6.1.87', '8.3.15'] }])),

    buildCell(5, 0, sah, makeSteps(s, 'ङस्', [{ stage: sah, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 1, soh, makeSteps(s, 'ओस्', [{ stage: soh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(5, 2, sam, makeSteps(s, 'आम्', [{ stage: sam, sutras: ['4.1.2'] }])),

    buildCell(6, 0, si, makeSteps(s, 'ङि', [{ stage: si, sutras: ['4.1.2'] }])),
    buildCell(6, 1, soh, makeSteps(s, 'ओस्', [{ stage: soh, sutras: ['8.2.66', '8.3.15'] }])),
    buildCell(6, 2, ssu, makeSteps(s, 'सुप्', [{ stage: ssu, sutras: ['8.2.66', '8.3.15', '8.3.36'] }])),

    buildCell(7, 0, `हे ${nomSg}`, makeSteps(s, 'सुँ (सम्बुद्धि)', [{ stage: nomSg, sutras: ['7.1.23', '8.2.66', '8.3.15'] }])),
    buildCell(7, 1, `हे ${nomDu}`, makeSteps(s, 'औ', [{ stage: nomDu, sutras: ['7.1.19'] }])),
    buildCell(7, 2, `हे ${nomPl}`, makeSteps(s, 'जस्', [{ stage: nomPl, sutras: ['7.1.20', '7.1.72'] }])),
  ];
}

const AMBARTHA_STEMS: ReadonlySet<string> = new Set(['अक्का', 'अम्बा', 'अल्ला']);

const SARVANAMA_OPTIONAL_JAS_STEMS: ReadonlySet<string> = new Set([
  'पूर्व', 'पर', 'अवर', 'दक्षिण', 'उत्तर', 'अपर', 'अधर', 'स्व', 'अन्तर',
]);

const SARVANAMA_STEMS: ReadonlySet<string> = new Set([
  'सर्व', 'विश्व', 'उभ', 'उभय', 'अन्य', 'अन्यतर', 'इतर', 'त्व', 'नेम', 'सम', 'सिम',
  ...SARVANAMA_OPTIONAL_JAS_STEMS,
]);

function synthesizeSarvanamaAkaranta(
  stem: string,
  linga: 'P' | 'S' | 'N',
): ReadonlyArray<GeneratedSubantaCell> {
  const { basePhonemes, finalPhoneme } = splitStemBase(stem);
  const rootBase = finalPhoneme === 'अ' || finalPhoneme === 'आ' ? basePhonemes : decomposeDevanagari(stem);
  const mascStem = joinPhonemes(rootBase, 'अ');

  if (linga === 'S') {
    const baseFem = synthesizeAakarantaStri(joinPhonemes(rootBase, 'आ'));
    const s = joinPhonemes(rootBase, 'आ');
    const yaForm = joinPhonemes(rootBase, 'अया');
    const asm = `${s}साम्`;
    const syai = `${mascStem}स्यै`;
    const syah = `${mascStem}स्याः`;
    const syam = `${mascStem}स्याम्`;

    return [
      ...baseFem.slice(0, 6),
      buildCell(2, 0, yaForm, baseFem[6]!.steps),
      baseFem[7]!,
      baseFem[8]!,
      buildCell(3, 0, syai, makeSteps(s, 'ङे', [{ stage: `${s} + स्याट् + ए (ह्रस्वः)`, sutras: ['1.1.27', '7.3.114'] }, { stage: syai, sutras: ['6.1.88'] }])),
      baseFem[10]!,
      baseFem[11]!,
      buildCell(4, 0, syah, makeSteps(s, 'ङसिँ', [{ stage: `${s} + स्याट् + अस्`, sutras: ['1.1.27', '7.3.114'] }, { stage: syah, sutras: ['6.1.101', '8.2.66', '8.3.15'] }])),
      baseFem[13]!,
      baseFem[14]!,
      buildCell(5, 0, syah, makeSteps(s, 'ङस्', [{ stage: `${s} + स्याट् + अस्`, sutras: ['1.1.27', '7.3.114'] }, { stage: syah, sutras: ['6.1.101', '8.2.66', '8.3.15'] }])),
      baseFem[16]!,
      buildCell(5, 2, asm, makeSteps(s, 'आम्', [{ stage: `${s} + सुट् + आम्`, sutras: ['1.1.27', '7.1.52'] }])),
      buildCell(6, 0, syam, makeSteps(s, 'ङि', [{ stage: `${s} + स्याट् + आम्`, sutras: ['1.1.27', '7.3.114', '7.3.116'] }])),
      baseFem[19]!,
      baseFem[20]!,
      ...baseFem.slice(21),
    ];
  }

  const baseMasc = synthesizeAkarantaPullinga(mascStem);
  const eStem = joinPhonemes(rootBase, 'ए');
  // 1.1.34 पूर्वपरावरदक्षिणोत्तरापराधराणि व्यवस्थायामसंज्ञायाम् (optional जस्: अधराः / अधरे)
  const jasSurface = SARVANAMA_OPTIONAL_JAS_STEMS.has(mascStem)
    ? `${joinPhonemes(rootBase, 'आः')}-${eStem}`
    : eStem;
  const esham = `${eStem}षाम्`;
  const smai = `${mascStem}स्मै`;
  const smat = `${mascStem}स्मात्`;
  const smin = `${mascStem}स्मिन्`;

  const cells: GeneratedSubantaCell[] = [
    baseMasc[0]!,
    baseMasc[1]!,
    buildCell(0, 2, jasSurface, makeSteps(mascStem, 'जस्', [{ stage: `${mascStem} + शी`, sutras: ['1.1.27', '7.1.17'] }, { stage: jasSurface, sutras: SARVANAMA_OPTIONAL_JAS_STEMS.has(mascStem) ? ['1.1.34', '6.1.87'] : ['6.1.87'] }])),
    ...baseMasc.slice(3, 9),
    buildCell(3, 0, smai, makeSteps(mascStem, 'ङे', [{ stage: `${mascStem} + स्मै`, sutras: ['1.1.27', '7.1.14'] }])),
    baseMasc[10]!,
    baseMasc[11]!,
    buildCell(4, 0, smat, makeSteps(mascStem, 'ङसिँ', [{ stage: `${mascStem} + स्मात्`, sutras: ['1.1.27', '7.1.15'] }])),
    baseMasc[13]!,
    baseMasc[14]!,
    baseMasc[15]!,
    baseMasc[16]!,
    buildCell(5, 2, esham, makeSteps(mascStem, 'आम्', [{ stage: `${mascStem} + सुट् + आम्`, sutras: ['1.1.27', '7.1.52'] }, { stage: esham, sutras: ['7.3.103', '8.3.59'] }])),
    buildCell(6, 0, smin, makeSteps(mascStem, 'ङि', [{ stage: `${mascStem} + स्मिन्`, sutras: ['1.1.27', '7.1.15'] }])),
    baseMasc[19]!,
    baseMasc[20]!,
    baseMasc[21]!,
    baseMasc[22]!,
    buildCell(7, 2, `हे ${jasSurface}`, makeSteps(mascStem, 'जस् (सम्बोधन)', [{ stage: `हे ${jasSurface}`, sutras: SARVANAMA_OPTIONAL_JAS_STEMS.has(mascStem) ? ['1.1.34', '7.1.17'] : ['7.1.17'] }])),
  ];

  if (linga === 'N') {
    const neut = synthesizeAkarantaNapumsaka(mascStem);
    return [
      neut[0]!, neut[1]!, neut[2]!,
      neut[3]!, neut[4]!, neut[5]!,
      ...cells.slice(6, 21),
      neut[21]!, neut[22]!, neut[23]!,
    ];
  }

  return cells;
}

/**
 * Normalizes user-entered stem input (e.g., strips a casual nominative `ः` on अकारान्त words
 * like `बालकः` -> `बालक`, or normalizes NFC).
 */
export function normalizePratipadikaInput(rawStem: string): string {
  const clean = normalizePaninianScript(rawStem).text;
  if (!clean) return '';
  if (clean.endsWith(VISARGA) && clean.length > 1) {
    return clean.slice(0, -1);
  }
  return clean;
}

/**
 * Infers the most likely Pāṇinian paradigm class from a Devanagari prātipadika's final phoneme.
 */
export function inferParadigmFromStem(rawStem: string): SubantaParadigmId {
  const stem = normalizePratipadikaInput(rawStem);
  if (!stem) return 'a_p';
  if (SARVANAMA_STEMS.has(stem)) return 'sarva_p';
  const ph = decomposeDevanagari(stem);
  const last = ph[ph.length - 1] ?? '';
  const prev = ph[ph.length - 2] ?? '';

  if (last === 'आ') return 'aa_s';
  if (last === 'इ') return 'i_p';
  if (last === 'ई') return 'ii_s';
  if (last === 'उ') return 'u_p';
  if (last === 'ऊ') return 'uu_s';
  if (last === 'ऋ') {
    const kinshipShort = new Set(['पितृ', 'भ्रातृ', 'जामातृ', 'देवृ', 'नृ']);
    return kinshipShort.has(stem) ? 'r_p_pitri' : 'r_p_datri';
  }
  if (last === 'ज') return 'j_p';
  if (last === 'च') return 'c_p';
  if (last === 'श') return 'sh_p';
  if (last === 'ष') return 'ss_p';
  if (last === 'न' && prev === 'अ') return 'an_p';
  if (last === 'न' && prev === 'इ') return 'in_p';
  if (last === 'स' && prev === 'अ') {
    const beforeA = ph[ph.length - 3] ?? '';
    const beforeY = ph[ph.length - 4] ?? '';
    if (beforeA === 'य' && beforeY === 'ई') return 'iyasun';
    return 'as_n';
  }
  if ((last === 'त' || last === 'द') && prev === 'अ') {
    const beforeA = ph[ph.length - 3] ?? '';
    if (beforeA === 'म' || beforeA === 'व') return 'matup_p';
    return 't_p';
  }
  if (last === 'त' || last === 'द') return 't_p';
  return 'a_p';
}

export interface SubantaGuardOptions {
  readonly baseKind?: BaseEntityKind;
  readonly morpheme?: PaninianMorpheme;
  readonly pratyayaKind?: PratyayaKind;
  readonly pratyayaName?: string;
  readonly manifestNominalStems?: ReadonlySet<string>;
}

/**
 * Generates all 24 declension forms + Prakriyā derivations for ANY Sanskrit prātipadika.
 */
export function synthesizeSubantaParadigm(
  rawStem: string,
  paradigmId?: SubantaParadigmId,
  guardOptions?: SubantaGuardOptions,
): GeneratedSubantaParadigm {
  const stem = normalizePratipadikaInput(rawStem) || 'राम';
  const expectedBaseKind = guardOptions?.baseKind ?? guardOptions?.morpheme?.baseKind ?? 'PRATIPADIKA';
  const morpheme =
    guardOptions?.morpheme ??
    createPaninianMorpheme({
      surfaceNfc: stem,
      baseKind: expectedBaseKind,
      domain: 'PANINI_PRAKRIYA',
    });
  const check = validateMorphologicalAttachment({
    baseSurface: stem,
    baseKind: expectedBaseKind,
    morpheme,
    pratyayaKind: guardOptions?.pratyayaKind ?? 'SUP',
    pratyayaName: guardOptions?.pratyayaName ?? 'सुप्',
    manifestNominalStems: guardOptions?.manifestNominalStems,
  });
  if (check.ok === 0) {
    throw new Error(`[CATEGORY_BOUNDARY] ${check.detail} (${check.sutraRef})`);
  }
  const resolvedId = paradigmId ?? inferParadigmFromStem(stem);
  const meta = getParadigmMeta(resolvedId);

  let cells: ReadonlyArray<GeneratedSubantaCell>;
  switch (resolvedId) {
    case 'a_p':
      cells = synthesizeAkarantaPullinga(stem);
      break;
    case 'a_n':
      cells = synthesizeAkarantaNapumsaka(stem);
      break;
    case 'aa_s':
      cells = synthesizeAakarantaStri(stem);
      break;
    case 'i_p':
      cells = synthesizeIkaranta(stem, 'P');
      break;
    case 'i_s':
      cells = synthesizeIkaranta(stem, 'S');
      break;
    case 'i_n':
      cells = synthesizeIkaranta(stem, 'N');
      break;
    case 'ii_s':
      cells = synthesizeIikarantaStri(stem);
      break;
    case 'ii_p':
      cells = synthesizeIikarantaPullinga(stem);
      break;
    case 'ii_p_iyan':
      cells = synthesizeIikarantaIyanPullinga(stem);
      break;
    case 'u_p':
      cells = synthesizeUkaranta(stem, 'P');
      break;
    case 'u_s':
      cells = synthesizeUkaranta(stem, 'S');
      break;
    case 'u_n':
      cells = synthesizeUkaranta(stem, 'N');
      break;
    case 'uu_s':
      cells = synthesizeUukarantaStri(stem);
      break;
    case 'uu_p':
      cells = synthesizeUukarantaPullinga(stem);
      break;
    case 'r_p_pitri':
      cells = synthesizeRkaranta(stem, 'pitri');
      break;
    case 'r_p_datri':
      cells = synthesizeRkaranta(stem, 'datri');
      break;
    case 'r_s_matri':
      cells = synthesizeRkaranta(stem, 'matri');
      break;
    case 'matup_p':
      cells = synthesizeMatupPullinga(stem);
      break;
    case 'matup_n':
      cells = synthesizeMatupNapumsaka(stem);
      break;
    case 'shatr_p':
      cells = synthesizeShatrPullinga(stem);
      break;
    case 't_p':
      cells = synthesizeTakarantaPullinga(stem);
      break;
    case 'c_p':
      cells = synthesizeCakarantaPullinga(stem);
      break;
    case 'j_p':
      cells = synthesizeJakarantaPullinga(stem);
      break;
    case 'sh_p':
      cells = synthesizeShakarantaPullinga(stem);
      break;
    case 'ss_p':
      cells = synthesizeSshakarantaPullinga(stem);
      break;
    case 'an_p':
      cells = synthesizeNakarantaPullinga(stem);
      break;
    case 'an_n':
      cells = synthesizeNakarantaNapumsaka(stem);
      break;
    case 'in_p':
      cells = synthesizeInkarantaPullinga(stem);
      break;
    case 'in_n':
      cells = synthesizeInkarantaNapumsaka(stem);
      break;
    case 'as_p':
      cells = synthesizeSakarantaPullinga(stem);
      break;
    case 'iyasun':
      cells = synthesizeIyasunPullinga(stem);
      break;
    case 'as_n':
      cells = synthesizeSakarantaNapumsaka(stem);
      break;
    case 'sarva_p':
      cells = synthesizeSarvanamaAkaranta(stem, 'P');
      break;
    case 'sarva_s':
      cells = synthesizeSarvanamaAkaranta(stem, 'S');
      break;
    case 'sarva_n':
      cells = synthesizeSarvanamaAkaranta(stem, 'N');
      break;
  }

  const rows: Array<readonly [GeneratedSubantaCell, GeneratedSubantaCell, GeneratedSubantaCell]> = [];
  for (let r = 0; r < 8; r += 1) {
    rows.push([cells[r * 3]!, cells[r * 3 + 1]!, cells[r * 3 + 2]!]);
  }

  return {
    stem,
    paradigm: meta,
    cells,
    rows,
  };
}

interface SuffixRule {
  readonly suffix: string;
  readonly stemSuffix: string;
  readonly paradigms: ReadonlyArray<SubantaParadigmId>;
}

const REVERSE_SUFFIX_RULES: ReadonlyArray<SuffixRule> = [
  // Multi-char endings first for clean longest-match priority; vowel-initial suffixes restore 'अ' on ajanta stems
  { suffix: 'आभ्याम्', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'आभ्याम्', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'एभ्यः', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'एभ्यः', stemSuffix: 'त', paradigms: ['t_p', 'matup_p'] },
  { suffix: 'आनाम्', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'आणाम्', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'आनाम्', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आणाम्', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आनि', stemSuffix: 'अ', paradigms: ['a_n'] },
  { suffix: 'आणि', stemSuffix: 'अ', paradigms: ['a_n'] },
  { suffix: 'आत्', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'आद्', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'आय', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'एषु', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'अयोः', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'अयोः', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आन्', stemSuffix: 'अ', paradigms: ['a_p'] },
  { suffix: 'एन', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'एण', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'स्य', stemSuffix: '', paradigms: ['a_p', 'a_n'] },
  { suffix: 'अया', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आयाः', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आयै', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आयाम्', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आभिः', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आभ्यः', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'आसु', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'ऐः', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'औ', stemSuffix: 'अ', paradigms: ['a_p'] },
  { suffix: 'आः', stemSuffix: 'अ', paradigms: ['a_p'] },
  { suffix: 'आः', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'ए', stemSuffix: 'अ', paradigms: ['a_p', 'a_n'] },
  { suffix: 'ए', stemSuffix: 'आ', paradigms: ['aa_s'] },
  { suffix: 'म्', stemSuffix: '', paradigms: ['a_p', 'a_n', 'aa_s', 'i_p', 'i_s', 'ii_s', 'u_p', 'u_s', 'uu_s'] },
  { suffix: 'ः', stemSuffix: '', paradigms: ['a_p', 'i_p', 'i_s', 'u_p', 'u_s', 'uu_s'] },

  // इ / ई / उ / ऊ / ऋ / हलन्त endings
  { suffix: 'इभ्याम्', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'इभिः', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'इभ्यः', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'इषु', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'इना', stemSuffix: 'इ', paradigms: ['i_p', 'i_n'] },
  { suffix: 'इणा', stemSuffix: 'इ', paradigms: ['i_p', 'i_n'] },
  { suffix: 'ईनाम्', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'ईणाम्', stemSuffix: 'इ', paradigms: ['i_p', 'i_s', 'i_n'] },
  { suffix: 'ईनाम्', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'ईणाम्', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'ईभ्याम्', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'ईभिः', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'ईभ्यः', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'ईषु', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'याः', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'यै', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'याम्', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'यौ', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'यः', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'या', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'योः', stemSuffix: 'ई', paradigms: ['ii_s'] },
  { suffix: 'अये', stemSuffix: 'इ', paradigms: ['i_p', 'i_s'] },
  { suffix: 'अयः', stemSuffix: 'इ', paradigms: ['i_p', 'i_s'] },
  { suffix: 'ईन्', stemSuffix: 'इ', paradigms: ['i_p'] },
  { suffix: 'उभ्याम्', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'उभिः', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'उभ्यः', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'उषु', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'उना', stemSuffix: 'उ', paradigms: ['u_p', 'u_n'] },
  { suffix: 'उणा', stemSuffix: 'उ', paradigms: ['u_p', 'u_n'] },
  { suffix: 'ऊनाम्', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'ऊणाम्', stemSuffix: 'उ', paradigms: ['u_p', 'u_s', 'u_n'] },
  { suffix: 'अवे', stemSuffix: 'उ', paradigms: ['u_p', 'u_s'] },
  { suffix: 'अवः', stemSuffix: 'उ', paradigms: ['u_p', 'u_s'] },
  { suffix: 'ऊन्', stemSuffix: 'उ', paradigms: ['u_p'] },
  { suffix: 'दभ्याम्', stemSuffix: 'त्', paradigms: ['matup_p', 't_p'] },
  { suffix: 'द्भ्याम्', stemSuffix: 'त्', paradigms: ['matup_p', 't_p'] },
  { suffix: 'द्भिः', stemSuffix: 'त्', paradigms: ['matup_p', 't_p'] },
  { suffix: 'द्भ्यः', stemSuffix: 'त्', paradigms: ['matup_p', 't_p'] },
  { suffix: 'त्सु', stemSuffix: 'त्', paradigms: ['matup_p', 't_p'] },
  { suffix: 'न्तः', stemSuffix: 'त्', paradigms: ['matup_p'] },
  { suffix: 'न्तौ', stemSuffix: 'त्', paradigms: ['matup_p'] },
  { suffix: 'न्तम्', stemSuffix: 'त्', paradigms: ['matup_p'] },
  { suffix: 'ओभ्याम्', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'ओभिः', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'ओभ्यः', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असी', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'आंसि', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असा', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असे', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असः', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असोः', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असाम्', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'असि', stemSuffix: 'अस्', paradigms: ['as_n'] },
  { suffix: 'उषा', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'उषे', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'उषः', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'उषी', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'ऊंषि', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'उर्भ्याम्', stemSuffix: 'उस्', paradigms: ['as_n'] },
  { suffix: 'इषा', stemSuffix: 'इस्', paradigms: ['as_n'] },
  { suffix: 'इषी', stemSuffix: 'इस्', paradigms: ['as_n'] },
  { suffix: 'ईंषि', stemSuffix: 'इस्', paradigms: ['as_n'] },
  { suffix: 'ऋभ्याम्', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'ऋभिः', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'ऋभ्यः', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'ऋषु', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'अरो', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_s_matri'] },
  { suffix: 'अरौ', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_s_matri'] },
  { suffix: 'अरः', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_s_matri'] },
  { suffix: 'त्रा', stemSuffix: 'तृ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'त्रे', stemSuffix: 'तृ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'त्रोः', stemSuffix: 'तृ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'अरि', stemSuffix: 'ऋ', paradigms: ['r_p_pitri', 'r_p_datri', 'r_s_matri'] },
  { suffix: 'आरौ', stemSuffix: 'ऋ', paradigms: ['r_p_datri'] },
  { suffix: 'आरः', stemSuffix: 'ऋ', paradigms: ['r_p_datri'] },
  { suffix: 'आनौ', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'आनः', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'आनम्', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'अभिः', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'अभ्यः', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'अभ्याम्', stemSuffix: 'अन्', paradigms: ['an_p'] },
  { suffix: 'स्मै', stemSuffix: 'अ', paradigms: ['sarva_p', 'sarva_n'] },
  { suffix: 'स्मात्', stemSuffix: 'अ', paradigms: ['sarva_p', 'sarva_n'] },
  { suffix: 'स्मिन्', stemSuffix: 'अ', paradigms: ['sarva_p', 'sarva_n'] },
  { suffix: 'एषाम्', stemSuffix: 'अ', paradigms: ['sarva_p', 'sarva_n'] },
  { suffix: 'आसाम्', stemSuffix: 'अ', paradigms: ['sarva_s'] },
  { suffix: 'स्यै', stemSuffix: 'अ', paradigms: ['sarva_s'] },
  { suffix: 'स्याः', stemSuffix: 'अ', paradigms: ['sarva_s'] },
  { suffix: 'स्याम्', stemSuffix: 'अ', paradigms: ['sarva_s'] },
];

function stripDevanagariSuffix(word: string, suffix: string): string | null {
  const wPh = decomposeDevanagari(word);
  const sPh = decomposeDevanagari(suffix);
  if (wPh.length <= sPh.length) return null;
  for (let i = 0; i < sPh.length; i += 1) {
    if (wPh[wPh.length - sPh.length + i] !== sPh[i]) return null;
  }
  return composeDevanagari(wPh.slice(0, wPh.length - sPh.length));
}

/**
 * Deterministically reverse-analyzes ANY unknown inflected Devanagari form by
 * stripping candidate `सुप्` endings, reconstructing candidate prātipadikas,
 * and verifying exact round-trip synthesis against `synthesizeSubantaParadigm`.
 */
export function analyzeUnknownSubantaForm(
  rawWord: string,
  limit = 6,
): ReadonlyArray<ReverseSubantaAnalysis> {
  const word = rawWord.normalize('NFC').trim();
  if (!word) return [];

  const results: ReverseSubantaAnalysis[] = [];
  const seen = new Set<string>();

  const tryCandidate = (stemCandidate: string, paradigmId: SubantaParadigmId): void => {
    if (!stemCandidate || stemCandidate.length === 0) return;
    const key = `${stemCandidate}:${paradigmId}`;
    if (seen.has(key)) return;

    const morpheme = createPaninianMorpheme({
      surfaceNfc: stemCandidate,
      baseKind: 'PRATIPADIKA',
      domain: 'PANINI_PRAKRIYA',
    });
    const generated = synthesizeSubantaParadigm(stemCandidate, paradigmId, {
      baseKind: 'PRATIPADIKA',
      morpheme,
      pratyayaKind: 'SUP',
    });
    for (const cell of generated.cells) {
      const variants = cell.surface.split('-').map((v) => v.replace(/^हे\s+/, '').trim());
      if (variants.includes(word)) {
        seen.add(key);
        results.push({
          inputWord: word,
          stem: generated.stem,
          paradigm: generated.paradigm,
          vibhaktiIndex: cell.vibhaktiIndex,
          vachanaIndex: cell.vachanaIndex,
          generated,
        });
        break;
      }
    }
  };

  for (const rule of REVERSE_SUFFIX_RULES) {
    const stripped = stripDevanagariSuffix(word, rule.suffix);
    if (stripped === null) continue;
    const stemCandidate = rule.stemSuffix
      ? composeDevanagari([...decomposeDevanagari(stripped), ...decomposeDevanagari(rule.stemSuffix)])
      : stripped;
    for (const pid of rule.paradigms) {
      tryCandidate(stemCandidate, pid);
      if (results.length >= limit) return results;
    }
  }

  return results;
}
