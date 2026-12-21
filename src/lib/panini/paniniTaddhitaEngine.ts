/**
 * First-principles Aṣṭādhyāyī Taddhita (तद्धितान्त · 4.1.76 – 5.4) Synthesizer.
 *
 * Applies आदिवृद्धिः (7.2.117 / 7.2.118), भ-संज्ञा अन्त्य-लोप (6.4.148 यस्येति च),
 * ठस्येकः (7.3.50), आयनेयीनीयियः (7.1.2), मतुपो वत्वम् (8.2.9), and भावप्रत्यय (5.1.119)
 * strictly to Prātipadika stems (`validateMorphologicalAttachment`).
 */

import { ACH_SVARA, CONSONANTS, decomposeDevanagari } from '@/lib/grammar/devanagariPhonology';
import {
  createPaninianMorpheme,
  normalizePaninianScript,
  validateMorphologicalAttachment,
  type BaseEntityKind,
} from '@/lib/panini/paniniCategoryGuards';
import { composeDevanagari, type PrakriyaDerivationStep } from '@/lib/panini/paniniSubantaEngine';

export type TaddhitaPratyayaId =
  | 'an'
  | 'thak'
  | 'dhak'
  | 'tva'
  | 'tal'
  | 'matup'
  | 'ini'
  | 'mayat'
  | 'tasil'
  | 'tral'
  | 'da'
  | 'thal'
  | 'tarap'
  | 'tamap'
  | 'iyasun'
  | 'ishthan'
  | 'vati'
  | 'itach'
  | 'kan'
  | 'yat'
  | 'nyat'
  | 'chvi'
  | 'sati';

export interface TaddhitaMeta {
  readonly id: TaddhitaPratyayaId;
  readonly name: string;
  readonly sutraId: string;
  readonly sutraText: string;
  readonly semanticMeaning: string;
  readonly sampleStems: ReadonlyArray<string>;
}

export const TADDHITA_CATALOG: ReadonlyArray<TaddhitaMeta> = [
  { id: 'an', name: 'अण् (अ)', sutraId: '4.1.83', sutraText: 'प्राग्दीव्यतोऽण्', semanticMeaning: 'अपत्य / भक्त / तत्कृत (e.g. शिव → शैवः)', sampleStems: ['शिव', 'विष्णु', 'मनु', 'पृथु', 'रघु'] },
  { id: 'thak', name: 'ठक् (इक)', sutraId: '7.3.50', sutraText: 'ठस्येकः (आदिवृद्धिः 7.2.118)', semanticMeaning: 'तत्र भव / तत्प्रयोजन (धर्म → धार्मिकः)', sampleStems: ['धर्म', 'वेद', 'इतिहास', 'समाज', 'नीति'] },
  { id: 'dhak', name: 'ढक् (एय)', sutraId: '4.1.120', sutraText: 'स्त्रीभ्यो ढक् (आयनेयीनीयियः 7.1.2)', semanticMeaning: 'अपत्य (गङ्गा → गाङ्गेयः, कुन्ती → कौन्तेयः)', sampleStems: ['गङ्गा', 'कुन्ती', 'राधा', 'विनता'] },
  { id: 'tva', name: 'त्व (त्वम्)', sutraId: '5.1.119', sutraText: 'तस्य भावस्त्वतलौ', semanticMeaning: 'भावार्थ (देव → देवत्वम्)', sampleStems: ['देव', 'मनुष्य', 'गुरु', 'मित्र'] },
  { id: 'tal', name: 'तल् (ता)', sutraId: '5.1.119', sutraText: 'तस्य भावस्त्वतलौ (स्त्रीलिङ्गम्)', semanticMeaning: 'भावार्थ स्त्री० (गुरु → गुरुता)', sampleStems: ['देव', 'गुरु', 'लघु', 'सुन्दर'] },
  { id: 'matup', name: 'मतुप् (वान् / मान्)', sutraId: '5.2.94', sutraText: 'तदस्यास्त्यस्मिन्निति मतुप् (8.2.9)', semanticMeaning: 'तद्वान् / मतुपो वत्वम् (धन → धनवान्)', sampleStems: ['धन', 'बल', 'बुद्धि', 'श्री', 'ज्ञान'] },
  { id: 'ini', name: 'इनि (ई)', sutraId: '5.2.115', sutraText: 'अत इनिठनौ', semanticMeaning: 'अस्त्यर्थ पुं० (धन → धनी)', sampleStems: ['धन', 'बल', 'ज्ञान', 'सुख'] },
  { id: 'mayat', name: 'मयट् (मयम्)', sutraId: '4.3.143', sutraText: 'मयड्वैतयोर्भाषायाम्', semanticMeaning: 'तत्प्रकृत / विकार (स्वर्ण → स्वर्णमयम्)', sampleStems: ['स्वर्ण', 'काष्ठ', 'आनन्द', 'तेजस्'] },
  { id: 'tasil', name: 'तसिल् (तः)', sutraId: '5.3.7', sutraText: 'पञ्चम्यास्तसिल्', semanticMeaning: 'पञ्चम्यर्थ अव्यय (ग्राम → ग्रामतः)', sampleStems: ['ग्राम', 'सर्व', 'अन्य', 'नगर'] },
  { id: 'tral', name: 'त्रल् (त्र)', sutraId: '5.3.10', sutraText: 'सप्तम्यास्त्रल्', semanticMeaning: 'स्थान-सप्तमी अव्यय (सर्व → सर्वत्र)', sampleStems: ['सर्व', 'अन्य', 'एक', 'यद्'] },
  { id: 'da', name: 'दा', sutraId: '5.3.15', sutraText: 'सर्वैकान्यकिंयत्तदः काले दा', semanticMeaning: 'कालवाचक अव्यय (सर्व → सर्वदा)', sampleStems: ['सर्व', 'एक', 'तद्', 'यद्'] },
  { id: 'thal', name: 'थाल् (था)', sutraId: '5.3.23', sutraText: 'प्रकारवचने थाल्', semanticMeaning: 'प्रकारवाचक अव्यय (सर्व → सर्वथा)', sampleStems: ['सर्व', 'अन्य', 'तद्', 'यद्'] },
  { id: 'tarap', name: 'तरप् (तर)', sutraId: '5.3.57', sutraText: 'द्विवचनविभज्योपपदे तरबीयसुनौ', semanticMeaning: 'तुलना / द्वयोर्मध्ये अतिशयः (लघु → लघुतरः)', sampleStems: ['लघु', 'गुरु', 'प्रिय', 'उच्च'] },
  { id: 'tamap', name: 'तमप् (तम)', sutraId: '5.3.55', sutraText: 'अतिशायने तमबिष्ठनौ', semanticMeaning: 'सर्वोत्कृष्ट-अतिशयः (लघु → लघुतमः)', sampleStems: ['लघु', 'गुरु', 'प्रिय', 'श्रेष्ठ'] },
  { id: 'iyasun', name: 'ईयसुन् (ईयान्)', sutraId: '5.3.57', sutraText: 'द्विवचनविभज्योपपदे तरबीयसुनौ (टेः लोपः)', semanticMeaning: 'तुलना-ईयसुन् (लघु → लघीयान्, गुरु → गरीयान्)', sampleStems: ['लघु', 'गुरु', 'प्रिय', 'पटु'] },
  { id: 'ishthan', name: 'इष्ठन् (इष्ठ)', sutraId: '5.3.55', sutraText: 'अतिशायने तमबिष्ठनौ (टेः लोपः)', semanticMeaning: 'सर्वोच्च-इष्ठन् (लघु → लघिष्ठः, गुरु → गरिष्ठः)', sampleStems: ['लघु', 'गुरु', 'प्रिय', 'पटु'] },
  { id: 'vati', name: 'वति (वत्)', sutraId: '5.1.115', sutraText: 'तेन तुल्यं क्रिया चेद्वतिः', semanticMeaning: 'समानार्थ-अव्यय (राम → रामवत्, सूर्य → सूर्यवत्)', sampleStems: ['राम', 'सूर्य', 'गुरु', 'सिंह'] },
  { id: 'itach', name: 'इतच् (इत)', sutraId: '5.2.36', sutraText: 'तदस्य सञ्जातं तारकादिभ्य इतच्', semanticMeaning: 'जातार्थ-विशेषणम् (तारका → तारकितः, पल्लव → पल्लवितः)', sampleStems: ['तारका', 'पल्लव', 'पुष्प', 'कण्टक'] },
  { id: 'kan', name: 'कन् (क)', sutraId: '5.3.70', sutraText: 'प्रागिवात्कः (अल्पार्थे / स्वार्थे)', semanticMeaning: 'अल्पार्थक / स्वार्थिक (बाल → बालकः, अश्व → अश्वकः)', sampleStems: ['बाल', 'अश्व', 'पुत्र', 'वृक्ष'] },
  { id: 'yat', name: 'यत् (य)', sutraId: '5.1.6', sutraText: 'शरीरावयवाद्यत् (तत्र भवम्)', semanticMeaning: 'तत्र भवम् / योग्यम् (दन्त → दन्त्यः, कण्ठ → कण्ठ्यः)', sampleStems: ['दन्त', 'कण्ठ', 'तालु', 'ओष्ठ'] },
  { id: 'nyat', name: 'ण्यत् (य + आदिवृद्धिः)', sutraId: '5.1.26', sutraText: 'शताच्च ठन्यतावशते', semanticMeaning: 'भव/योग्य + आदिवृद्धिः (न्याय → न्याय्यः, सेना → सैन्यः)', sampleStems: ['न्याय', 'सेना', 'चातुर्मास', 'लोक'] },
  { id: 'chvi', name: 'च्वि (ई-भावः)', sutraId: '5.4.50', sutraText: 'अभूततद्भावे कृभ्वस्तियोगे संपद्यकर्तरि च्विः', semanticMeaning: 'अभूततद्भाव-प्रयोगः (शुक्ल → शुक्ली + कृ/भू/अस्)', sampleStems: ['शुक्ल', 'कृष्ण', 'नव', 'एक'] },
  { id: 'sati', name: 'साति (सात्)', sutraId: '5.4.52', sutraText: 'विभाषा साति कार्त्स्न्ये', semanticMeaning: 'सम्पूर्णतया परिणमनम् (अग्नि → अग्निसात्, भस्म → भस्मसात्)', sampleStems: ['अग्नि', 'भस्म', 'राजा', 'आत्मन्'] },
];

const ADIVRDDHI_MAP: Readonly<Record<string, ReadonlyArray<string>>> = {
  अ: ['आ'], आ: ['आ'],
  इ: ['ऐ'], ई: ['ऐ'], ए: ['ऐ'], ऐ: ['ऐ'],
  उ: ['औ'], ऊ: ['औ'], ओ: ['औ'], औ: ['औ'],
  ऋ: ['आ', 'र'], ॠ: ['आ', 'र'],
};

const MASC_TO_AV_BASE: Readonly<Record<string, string>> = {
  मनु: 'मानव', विष्णु: 'वैष्णव', पृथु: 'पार्थव', रघु: 'राघव', वसदेव: 'वासुदेव', कुरु: 'कौरव',
};

function applyAdiVriddhi(ph: ReadonlyArray<string>): { readonly ph: ReadonlyArray<string>; readonly applied: boolean } {
  for (let i = 0; i < ph.length; i += 1) {
    const ch = ph[i] ?? '';
    if (ACH_SVARA.has(ch)) {
      // 7.3.3 न य्वाभ्यां पदान्ताभ्यां पूर्वौ तु ताभ्यामैच् (e.g., व्याकरण -> वैयाकरण)
      if (i >= 2 && (ph[i - 1] === 'य' || ph[i - 1] === 'व') && CONSONANTS.has(ph[i - 2] ?? '')) {
        const aich = ph[i - 1] === 'य' ? 'ऐ' : 'औ';
        return {
          ph: [...ph.slice(0, i - 1), aich, ph[i - 1]!, ...ph.slice(i)],
          applied: true,
        };
      }
      const replacement = ADIVRDDHI_MAP[ch];
      if (!replacement) return { ph, applied: false };
      return {
        ph: [...ph.slice(0, i), ...replacement, ...ph.slice(i + 1)],
        applied: true,
      };
    }
  }
  return { ph, applied: false };
}

function dropBhaFinalVowel(ph: ReadonlyArray<string>): ReadonlyArray<string> {
  // 6.4.148 यस्येति च (drops final अ/आ/इ/ई before तद्धित अ/इ/ए; ऋ -> र् via 6.1.77)
  const last = ph[ph.length - 1] ?? '';
  if (last === 'अ' || last === 'आ' || last === 'इ' || last === 'ई') {
    return ph.slice(0, -1);
  }
  if (last === 'ऋ' || last === 'ॠ') {
    return [...ph.slice(0, -1), 'र'];
  }
  return ph;
}

export interface TaddhitaSynthesisResult {
  readonly stem: string;
  readonly pratyaya: TaddhitaMeta;
  readonly derivedStem: string;
  readonly masculine: string;
  readonly feminine: string;
  readonly neuter: string;
  readonly isAvyaya: boolean;
  readonly steps: ReadonlyArray<PrakriyaDerivationStep>;
}

/**
 * Synthesizes Taddhita derivative forms from ANY Sanskrit Prātipadika using Aṣṭādhyāyī rules.
 */
export function synthesizeTaddhitaForm(
  rawStem: string,
  pratyayaId: TaddhitaPratyayaId = 'thak',
  baseKind: BaseEntityKind = 'PRATIPADIKA',
): TaddhitaSynthesisResult {
  const stem = normalizePaninianScript(rawStem).text.replace(/ः$/, '') || 'धर्म';
  const meta = TADDHITA_CATALOG.find((t) => t.id === pratyayaId) ?? TADDHITA_CATALOG[0]!;

  const morpheme = createPaninianMorpheme({
    surfaceNfc: stem,
    baseKind,
    domain: 'PANINI_PRAKRIYA',
  });
  const check = validateMorphologicalAttachment({
    baseSurface: stem,
    baseKind,
    morpheme,
    pratyayaKind: 'TADDHITA',
    pratyayaName: meta.name,
  });
  if (check.ok === 0) {
    throw new Error(`[CATEGORY_BOUNDARY] ${check.detail} (${check.sutraRef})`);
  }

  const ph = decomposeDevanagari(stem);
  const last = ph[ph.length - 1] ?? '';
  const penult = ph[ph.length - 2] ?? '';
  const steps: PrakriyaDerivationStep[] = [
    { stage: `${stem} + ${meta.name}`, sutras: ['4.1.76', meta.sutraId] },
  ];

  if (pratyayaId === 'an') {
    if (MASC_TO_AV_BASE[stem]) {
      const b = MASC_TO_AV_BASE[stem]!;
      steps.push({ stage: `आदिवृद्धिः + ओर्गुणः (6.4.146) → ${b}`, sutras: ['7.2.117', '6.4.146', '6.1.78'] });
      return { stem, pratyaya: meta, derivedStem: b, masculine: `${b}ः`, feminine: `${b}ी`, neuter: `${b}म्`, isAvyaya: false, steps };
    }
    const vrd = applyAdiVriddhi(ph);
    steps.push({ stage: `आदिवृद्धिः (7.2.117)`, sutras: ['7.2.117'] });
    const bha = last === 'उ' || last === 'ऊ'
      ? [...vrd.ph.slice(0, -1), 'अ', 'व']
      : dropBhaFinalVowel(vrd.ph);
    const derived = composeDevanagari([...bha, 'अ']);
    steps.push({ stage: `यस्येति च / अवादेशः → ${derived}`, sutras: ['6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ी`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'thak') {
    const vrd = applyAdiVriddhi(ph);
    const bha = dropBhaFinalVowel(vrd.ph);
    const derived = composeDevanagari([...bha, 'इ', 'क', 'अ']);
    steps.push({ stage: `ठस्येकः (7.3.50) + आदिवृद्धिः → ${derived}`, sutras: ['7.3.50', '7.2.118', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived.slice(0, -1)}की`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'dhak') {
    const vrd = applyAdiVriddhi(ph);
    const bha = dropBhaFinalVowel(vrd.ph);
    const derived = composeDevanagari([...bha, 'ए', 'य', 'अ']);
    steps.push({ stage: `ढ → एय (7.1.2) + आदिवृद्धिः → ${derived}`, sutras: ['7.1.2', '7.2.118', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ी`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'tva') {
    // 8.2.7 नलोपः प्रातिपदिकान्तस्य (राजन् -> राजत्वम्); सकारान्त (तेजस् -> तेजस्त्वम्) सुरक्षित
    const cleanBase = last === 'न' ? ph.slice(0, -1) : ph;
    const derived = composeDevanagari([...cleanBase, 'त', 'व', 'अ']);
    steps.push({ stage: `${stem} + त्व → ${derived}म् (नित्यं नपुंसकम्)`, sutras: last === 'न' ? ['5.1.119', '8.2.7'] : ['5.1.119'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: '—', feminine: '—', neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'tal') {
    const cleanBase = last === 'न' ? ph.slice(0, -1) : ph;
    const derived = composeDevanagari([...cleanBase, 'त', 'आ']);
    steps.push({ stage: `${stem} + तल् → ${derived} (नित्यं स्त्रीलिङ्गम्)`, sutras: last === 'न' ? ['5.1.119', '8.2.7'] : ['5.1.119'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: '—', feminine: derived, neuter: '—', isAvyaya: false, steps };
  }

  if (pratyayaId === 'matup') {
    // 8.2.9 मादुपधायाश्च मतोर्वोऽयवादिभ्यः (अ/आ अन्त्य या उपधा, अथवा म-उपधा -> वत्; इ/ई/उ -> मत्)
    const usesVat =
      last === 'अ' ||
      last === 'आ' ||
      penult === 'म' ||
      (CONSONANTS.has(last) && (penult === 'अ' || penult === 'आ'));
    const suf = usesVat ? ['व', 'त'] : ['म', 'त'];
    const baseNeut = composeDevanagari([...ph, ...suf]);
    const mascNom = composeDevanagari([...ph, usesVat ? 'व' : 'म', 'आ', 'न']);
    const femNom = composeDevanagari([...ph, usesVat ? 'व' : 'म', 'त', 'ई']);
    steps.push({
      stage: usesVat ? `मादुपधायाश्च मतोर्वः → ${mascNom}` : `मतुप् → ${mascNom}`,
      sutras: usesVat ? ['5.2.94', '8.2.9'] : ['5.2.94'],
    });
    return { stem, pratyaya: meta, derivedStem: baseNeut, masculine: mascNom, feminine: femNom, neuter: baseNeut, isAvyaya: false, steps };
  }

  if (pratyayaId === 'ini') {
    const bha = dropBhaFinalVowel(ph);
    const derived = composeDevanagari([...bha, 'इ', 'न']);
    const masc = composeDevanagari([...bha, 'ई']);
    const fem = composeDevanagari([...bha, 'इ', 'न', 'ई']);
    const neut = composeDevanagari([...bha, 'इ']);
    steps.push({ stage: `${stem} + इन् → ${masc}`, sutras: ['5.2.115', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: masc, feminine: fem, neuter: neut, isAvyaya: false, steps };
  }

  if (pratyayaId === 'mayat') {
    const adjPh = last === 'स' && penult === 'अ' ? [...ph.slice(0, -2), 'ओ'] : ph;
    const derived = composeDevanagari([...adjPh, 'म', 'य', 'अ']);
    steps.push({ stage: `${stem} + मयट् → ${derived}म्`, sutras: ['4.3.143'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ी`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'tarap' || pratyayaId === 'tamap') {
    const suf = pratyayaId === 'tarap' ? 'तर' : 'तम';
    const derived = `${stem}${suf}`;
    steps.push({ stage: `${stem} + ${suf} → ${derived}ः`, sutras: [meta.sutraId] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ा`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'iyasun' || pratyayaId === 'ishthan') {
    const IRREG_COMP: Readonly<Record<string, readonly [string, string]>> = {
      गुरु: ['गरीयस्', 'गरिष्ठ'],
      प्रिय: ['प्रेयस्', 'प्रेष्ठ'],
      बहु: ['भूयस्', 'भूयिष्ठ'],
      प्रशस्य: ['श्रेयस्', 'श्रेष्ठ'],
    };
    const preset = IRREG_COMP[stem];
    // 6.4.155 टेः — delete the full final टि (from the last vowel onward, 1.1.64 अचोऽन्त्यादि टि)
    let tiIdx = ph.length - 1;
    while (tiIdx > 0 && !ACH_SVARA.has(ph[tiIdx] ?? '')) tiIdx -= 1;
    const baseWithoutTi = ph.slice(0, tiIdx);
    const baseRoot = preset
      ? (pratyayaId === 'iyasun' ? preset[0] : preset[1])
      : composeDevanagari([
          ...baseWithoutTi,
          ...(pratyayaId === 'iyasun' ? ['ई', 'य', 'अ', 'स'] : ['इ', 'ष', 'ठ', 'अ']),
        ]);
    if (pratyayaId === 'iyasun') {
      const mascNom = baseRoot.replace(/यस्$/, 'यान्');
      const femNom = baseRoot.replace(/यस्$/, 'यसी');
      const neutNom = baseRoot.replace(/यस्$/, 'यः');
      steps.push({ stage: `टेः लोपः (6.4.155) + ईयसुन् → ${mascNom}`, sutras: ['5.3.57', '6.4.155'] });
      return { stem, pratyaya: meta, derivedStem: baseRoot, masculine: mascNom, feminine: femNom, neuter: neutNom, isAvyaya: false, steps };
    }
    steps.push({ stage: `टेः लोपः (6.4.155) + इष्ठन् → ${baseRoot}ः`, sutras: ['5.3.55', '6.4.155'] });
    return { stem, pratyaya: meta, derivedStem: baseRoot, masculine: `${baseRoot}ः`, feminine: `${baseRoot}ा`, neuter: `${baseRoot}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'itach') {
    const bha = dropBhaFinalVowel(ph);
    const derived = composeDevanagari([...bha, 'इ', 'त', 'अ']);
    steps.push({ stage: `यस्येति च (6.4.148) + इतच् → ${derived}ः`, sutras: ['5.2.36', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ा`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'kan') {
    const derived = `${stem}क`;
    // 7.3.44 प्रत्ययस्थात् कात् पूर्वस्यात इदाप्यसुपः: बालक -> बालिका
    const femDerived = last === 'अ' ? composeDevanagari([...ph.slice(0, -1), 'इ', 'क', 'आ']) : `${derived}ा`;
    steps.push({ stage: `${stem} + कन् → ${derived}ः (${femDerived})`, sutras: last === 'अ' ? ['5.3.70', '7.3.44'] : ['5.3.70'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: femDerived, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'yat') {
    const bha = last === 'उ' ? [...ph.slice(0, -1), 'अ', 'व'] : dropBhaFinalVowel(ph);
    const derived = composeDevanagari([...bha, 'य', 'अ']);
    steps.push({ stage: `यस्येति च / ओर्गुणः → ${derived}ः`, sutras: ['5.1.6', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ा`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'nyat') {
    const vrd = applyAdiVriddhi(ph);
    const bha = dropBhaFinalVowel(vrd.ph);
    const derived = composeDevanagari([...bha, 'य', 'अ']);
    steps.push({ stage: `आदिवृद्धिः (7.2.117) + ण्यत् → ${derived}ः`, sutras: ['5.1.26', '7.2.117', '6.4.148'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}ः`, feminine: `${derived}ा`, neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'chvi') {
    // 7.4.32 अस्य च्वौ (अ/आ -> ई), 7.4.26 च्वौ च (ह्रस्व इ/उ -> दीर्घ ई/ऊ)
    let baseClean = last === 'न' ? ph.slice(0, -1) : ph;
    const endCh = baseClean[baseClean.length - 1] ?? '';
    let chviVowel = 'ई';
    if (endCh === 'उ' || endCh === 'ऊ') chviVowel = 'ऊ';
    if (ACH_SVARA.has(endCh)) baseClean = baseClean.slice(0, -1);
    const derived = composeDevanagari([...baseClean, chviVowel]);
    steps.push({
      stage: chviVowel === 'ऊ' ? `च्वौ च (7.4.26 उ→ऊ) → ${derived} (कृ/भू/अस् योगे)` : `अस्य च्वौ (7.4.32 अ→ई) → ${derived} (कृ/भू/अस् योगे)`,
      sutras: chviVowel === 'ऊ' ? ['5.4.50', '7.4.26'] : ['5.4.50', '7.4.32'],
    });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: `${derived}भवति`, feminine: `${derived}करोति`, neuter: `${derived}स्यात्`, isAvyaya: true, steps };
  }

  if (pratyayaId === 'sati' || pratyayaId === 'vati') {
    const suf = pratyayaId === 'sati' ? 'सात्' : 'वत्';
    const avyaya = `${stem.replace(/न्$/, '').replace(/ा$/, 'अ')}${suf}`;
    steps.push({ stage: `${avyaya} (अव्ययसंज्ञा · 1.1.38)`, sutras: [meta.sutraId, '1.1.38'] });
    return { stem, pratyaya: meta, derivedStem: avyaya, masculine: avyaya, feminine: avyaya, neuter: avyaya, isAvyaya: true, steps };
  }

  // Avyaya Taddhitas (1.1.38 तद्धितश्चासर्वविभक्तिः): तसिल्, त्रल्, दा, थाल्
  const normalizedBase = stem === 'तद्' ? 'त' : stem === 'यद्' ? 'य' : stem;
  const suffixStr =
    pratyayaId === 'tasil' ? 'तः' : pratyayaId === 'tral' ? 'त्र' : pratyayaId === 'da' ? 'दा' : 'था';
  const avyaya = `${normalizedBase}${suffixStr}`;
  steps.push({ stage: `${avyaya} (अव्ययसंज्ञा · 1.1.38)`, sutras: [meta.sutraId, '1.1.38'] });
  return { stem, pratyaya: meta, derivedStem: avyaya, masculine: avyaya, feminine: avyaya, neuter: avyaya, isAvyaya: true, steps };
}
