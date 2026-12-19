/**
 * First-principles Aṣṭādhyāyī Taddhita (तद्धितान्त · 4.1.76 – 5.4) Synthesizer.
 *
 * Applies आदिवृद्धिः (7.2.117 / 7.2.118), भ-संज्ञा अन्त्य-लोप (6.4.148 यस्येति च),
 * ठस्येकः (7.3.50), आयनेयीनीयियः (7.1.2), मतुपो वत्वम् (8.2.9), and भावप्रत्यय (5.1.119)
 * strictly to Prātipadika stems (`validateMorphologicalAttachment`).
 */

import { ACH_SVARA, decomposeDevanagari } from '@/lib/grammar/devanagariPhonology';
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
  | 'thal';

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
  // 6.4.148 यस्येति च (drops final अ/आ/इ/ई before तद्धित अ/इ/ए)
  const last = ph[ph.length - 1] ?? '';
  if (last === 'अ' || last === 'आ' || last === 'इ' || last === 'ई') {
    return ph.slice(0, -1);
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
    const cleanBase = last === 'स' ? ph.slice(0, -1) : ph;
    const derived = composeDevanagari([...cleanBase, 'त', 'व', 'अ']);
    steps.push({ stage: `${stem} + त्व → ${derived}म् (नित्यं नपुंसकम्)`, sutras: ['5.1.119'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: '—', feminine: '—', neuter: `${derived}म्`, isAvyaya: false, steps };
  }

  if (pratyayaId === 'tal') {
    const derived = composeDevanagari([...ph, 'त', 'आ']);
    steps.push({ stage: `${stem} + तल् → ${derived} (नित्यं स्त्रीलिङ्गम्)`, sutras: ['5.1.119'] });
    return { stem, pratyaya: meta, derivedStem: derived, masculine: '—', feminine: derived, neuter: '—', isAvyaya: false, steps };
  }

  if (pratyayaId === 'matup') {
    // 8.2.9 मादुपधायाश्च मतोर्वोऽयवादिभ्यः (अ/आ ending or म-upadhā uses वत्; इ/ई/उ uses मत्)
    const usesVat = last === 'अ' || last === 'आ' || penult === 'म';
    const suf = usesVat ? ['व', 'त'] : ['म', 'त'];
    const baseNeut = composeDevanagari([...ph, ...suf]);
    const mascNom = usesVat ? `${stem}वान्` : `${stem}मान्`;
    const femNom = usesVat ? `${stem}वती` : `${stem}मती`;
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

  // Avyaya Taddhitas (1.1.38 तद्धितश्चासर्वविभक्तिः): तसिल्, त्रल्, दा, थाल्
  const normalizedBase = stem === 'तद्' ? 'त' : stem === 'यद्' ? 'य' : stem;
  const suffixStr =
    pratyayaId === 'tasil' ? 'तः' : pratyayaId === 'tral' ? 'त्र' : pratyayaId === 'da' ? 'दा' : 'था';
  const avyaya = `${normalizedBase}${suffixStr}`;
  steps.push({ stage: `${avyaya} (अव्ययसंज्ञा · 1.1.38)`, sutras: [meta.sutraId, '1.1.38'] });
  return { stem, pratyaya: meta, derivedStem: avyaya, masculine: avyaya, feminine: avyaya, neuter: avyaya, isAvyaya: true, steps };
}
