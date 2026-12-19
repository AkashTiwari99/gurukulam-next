/**
 * Deterministic Rule-Backed Sanskrit Abhyāsa (Active-Recall Drill) Generator.
 *
 * Generates verified exercises on-the-fly from Gurukulam's Pāṇinian engines
 * (Subanta, Dhātu, Sandhi, Samāsa, Taddhita) and includes step-by-step Aṣṭādhyāyī
 * sūtra explanations on every answer. Zero scraped databases.
 */

import { synthesizeDhatuParadigm, type DhatuGanaCode } from '@/lib/panini/paniniDhatuEngine';
import { synthesizeSamasa, synthesizeSandhi, type SamasaSubTypeId, type SamasaTypeId } from '@/lib/panini/paniniSandhiSamasaEngine';
import { synthesizeSubantaParadigm, type SubantaParadigmId } from '@/lib/panini/paniniSubantaEngine';
import { synthesizeTaddhitaForm, type TaddhitaPratyayaId } from '@/lib/panini/paniniTaddhitaEngine';

export type AbhyasaTopic = 'all' | 'subanta' | 'dhatu' | 'sandhi' | 'samasa' | 'taddhita';

export interface AbhyasaQuestion {
  readonly id: string;
  readonly topic: Exclude<AbhyasaTopic, 'all'>;
  readonly prompt: string;
  readonly subPrompt: string;
  readonly options: ReadonlyArray<string>;
  readonly correctAnswer: string;
  readonly sutraIds: ReadonlyArray<string>;
  readonly ruleExplanation: string;
}

const SUBANTA_PROMPTS: ReadonlyArray<{
  readonly stem: string;
  readonly paradigm: SubantaParadigmId;
  readonly vIdx: number;
  readonly nIdx: number;
  readonly label: string;
  readonly altStems?: ReadonlyArray<SubantaParadigmId>;
}> = [
  { stem: 'राम', paradigm: 'a_p', vIdx: 3, nIdx: 0, label: 'चतुर्थी एकवचन', altStems: ['sarva_p', 'a_n'] },
  { stem: 'सर्व', paradigm: 'sarva_p', vIdx: 3, nIdx: 0, label: 'चतुर्थी एकवचन (सर्वनाम)', altStems: ['a_p'] },
  { stem: 'सर्व', paradigm: 'sarva_p', vIdx: 5, nIdx: 2, label: 'षष्ठी बहुवचन (सर्वनाम · 7.1.52)', altStems: ['a_p'] },
  { stem: 'बालक', paradigm: 'a_p', vIdx: 2, nIdx: 0, label: 'तृतीया एकवचन' },
  { stem: 'राम', paradigm: 'a_p', vIdx: 5, nIdx: 2, label: 'षष्ठी बहुवचन (णत्व 8.4.2)' },
  { stem: 'हरि', paradigm: 'i_p', vIdx: 6, nIdx: 2, label: 'सप्तमी बहुवचन (षत्व 8.3.59)' },
  { stem: 'नदी', paradigm: 'ii_s', vIdx: 3, nIdx: 0, label: 'चतुर्थी एकवचन' },
  { stem: 'पितृ', paradigm: 'r_p_pitri', vIdx: 2, nIdx: 0, label: 'तृतीया एकवचन' },
];

const DHATU_PROMPTS: ReadonlyArray<{
  readonly root: string;
  readonly gana: DhatuGanaCode;
  readonly pada: 'P' | 'A';
  readonly lakaraIdx: number;
  readonly pIdx: number;
  readonly nIdx: number;
  readonly label: string;
}> = [
  { root: 'भू', gana: '01', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 2, label: 'लट् प्रथम बहुवचन' },
  { root: 'कृ', gana: '08', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 0, label: 'लट् प्रथम एकवचन' },
  { root: 'कृ', gana: '08', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 2, label: 'लट् प्रथम बहुवचन' },
  { root: 'कृ', gana: '08', pada: 'P', lakaraIdx: 3, pIdx: 0, nIdx: 0, label: 'विधिलिङ् प्रथम एकवचन' },
  { root: 'पठ्', gana: '01', pada: 'P', lakaraIdx: 4, pIdx: 0, nIdx: 0, label: 'लृट् प्रथम एकवचन' },
  { root: 'ज्ञा', gana: '09', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 0, label: 'लट् प्रथम एकवचन' },
  { root: 'स्था', gana: '01', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 0, label: 'लट् प्रथम एकवचन' },
  { root: 'गम्', gana: '01', pada: 'P', lakaraIdx: 0, pIdx: 0, nIdx: 0, label: 'लट् प्रथम एकवचन' },
];

const SANDHI_PROMPTS: ReadonlyArray<{ readonly w1: string; readonly w2: string; readonly distractors: ReadonlyArray<string> }> = [
  { w1: 'विद्या', w2: 'आलयः', distractors: ['विद्यलयः', 'विदयालयः', 'विद्यायलयः'] },
  { w1: 'महा', w2: 'ऋषिः', distractors: ['महार्षिः', 'महेषिः', 'महोरिषिः'] },
  { w1: 'तथा', w2: 'एव', distractors: ['तथेव', 'तथाएव', 'तथोव'] },
  { w1: 'इति', w2: 'अत्र', distractors: ['इतत्र', 'इत्यत्रा', 'इतीत्र'] },
  { w1: 'उत्', w2: 'हारः', distractors: ['उत्हारः', 'उद्हारः', 'उधारः'] },
  { w1: 'निः', w2: 'रोगः', distractors: ['निरोगः', 'निःरोगः', 'नीर्रोगः'] },
  { w1: 'रामः', w2: 'अयम्', distractors: ['राम अयम्', 'रामायम्', 'रामरयम्'] },
];

const SAMASA_PROMPTS: ReadonlyArray<{
  readonly type: SamasaTypeId;
  readonly subType: SamasaSubTypeId;
  readonly purva: string;
  readonly uttara: string;
  readonly distractors: ReadonlyArray<string>;
}> = [
  { type: 'tatpurusha', subType: 'standard', purva: 'राज्ञः', uttara: 'पुरुषः', distractors: ['राजन्पुरुषः', 'राज्ञपुरुषः', 'राजापुरुषः'] },
  { type: 'tatpurusha', subType: 'nanj', purva: 'न', uttara: 'अश्वः', distractors: ['अअश्वः', 'नश्वः', 'अनअश्वः'] },
  { type: 'karmadharaya', subType: 'standard', purva: 'महत्', uttara: 'देवः', distractors: ['महद्देवः', 'महतदेवः', 'महाद्देवः'] },
  { type: 'dvandva', subType: 'itaretara', purva: 'रामः', uttara: 'लक्ष्मणः', distractors: ['रामलक्ष्मणः', 'रामौलक्ष्मणौ', 'रामलक्ष्मणम्'] },
  { type: 'avyayibhava', subType: 'standard', purva: 'उप', uttara: 'कृष्ण', distractors: ['उपकृष्णः', 'उपकृष्णा', 'उपकृष्णौ'] },
];

const TADDHITA_PROMPTS: ReadonlyArray<{
  readonly stem: string;
  readonly pratyaya: TaddhitaPratyayaId;
  readonly distractors: ReadonlyArray<string>;
}> = [
  { stem: 'धर्म', pratyaya: 'thak', distractors: ['धर्मिकः', 'धार्मकः', 'धर्मीयः'] },
  { stem: 'शिव', pratyaya: 'an', distractors: ['शिवम्', 'शिवः', 'शैवकः'] },
  { stem: 'गङ्गा', pratyaya: 'dhak', distractors: ['गङ्गिकः', 'गङ्गेयः', 'गाङ्गः'] },
  { stem: 'धन', pratyaya: 'matup', distractors: ['धनमान्', 'धनवत्ः', 'धानी'] },
  { stem: 'देव', pratyaya: 'tva', distractors: ['देवता', 'दैवत्वम्', 'देवतः'] },
];

function deterministicShuffle(items: ReadonlyArray<string>, seed: number): ReadonlyArray<string> {
  const unique = [...new Set(items)];
  const arr = [...unique];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.abs((seed * 31 + i * 17) % (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates deterministic Abhyāsa drill deck from Gurukulam's Pāṇinian synthesis engines.
 */
export function generateAbhyasaDeck(topic: AbhyasaTopic = 'all', roundSeed = 1): ReadonlyArray<AbhyasaQuestion> {
  const deck: AbhyasaQuestion[] = [];

  if (topic === 'all' || topic === 'subanta') {
    SUBANTA_PROMPTS.forEach((p, idx) => {
      const res = synthesizeSubantaParadigm(p.stem, p.paradigm);
      const cellIdx = p.vIdx * 3 + p.nIdx;
      const cell = res.cells[cellIdx]!;
      const distractors = [
        ...(p.altStems?.map((altId) => synthesizeSubantaParadigm(p.stem, altId).cells[cellIdx]!.surface) ?? []),
        ...res.cells.map((c) => c.surface),
      ].filter((s, i, arr) => s !== cell.surface && arr.indexOf(s) === i);
      const sutras = [...new Set(cell.steps.flatMap((st) => st.sutras))];
      deck.push({
        id: `subanta-${idx}`,
        topic: 'subanta',
        prompt: `${p.stem} (${res.paradigm.sanskritName})`,
        subPrompt: `${p.label} रूपं चिनुत`,
        options: deterministicShuffle([cell.surface, ...distractors.slice(0, 3)], roundSeed + idx),
        correctAnswer: cell.surface,
        sutraIds: sutras,
        ruleExplanation: cell.steps.map((s) => s.stage).join(' → '),
      });
    });
  }

  if (topic === 'all' || topic === 'dhatu') {
    DHATU_PROMPTS.forEach((p, idx) => {
      const res = synthesizeDhatuParadigm(p.root, p.gana, p.pada, 'kartari');
      const lakara = res.lakaras[p.lakaraIdx]!;
      const cell = lakara.rows[p.pIdx]![p.nIdx]!;
      const siblings = lakara.rows.flat().map((c) => c.surface).filter((s) => s !== cell.surface);
      const sutras = [...new Set(cell.steps.flatMap((st) => st.sutras))];
      deck.push({
        id: `dhatu-${idx}`,
        topic: 'dhatu',
        prompt: `${p.root} (${res.gana.code} ${res.gana.sanskritName})`,
        subPrompt: `${p.label} रूपं चिनुत`,
        options: deterministicShuffle([cell.surface, ...siblings.slice(0, 3)], roundSeed + idx + 7),
        correctAnswer: cell.surface,
        sutraIds: sutras,
        ruleExplanation: cell.steps.map((s) => s.stage).join(' → '),
      });
    });
  }

  if (topic === 'all' || topic === 'sandhi') {
    SANDHI_PROMPTS.forEach((p, idx) => {
      const res = synthesizeSandhi(p.w1, p.w2);
      const matched = res.sutraRef.match(/[1-8]\.[1-4]\.[1-9][0-9]{0,2}/)?.[0];
      deck.push({
        id: `sandhi-${idx}`,
        topic: 'sandhi',
        prompt: `${p.w1} + ${p.w2}`,
        subPrompt: 'सन्धि-संहितां चिनुत',
        options: deterministicShuffle([res.joined, ...p.distractors], roundSeed + idx + 13),
        correctAnswer: res.joined,
        sutraIds: matched ? [matched] : ['1.4.109'],
        ruleExplanation: `${res.sutraRef} (${res.sutraText}): ${res.explanation}`,
      });
    });
  }

  if (topic === 'all' || topic === 'samasa') {
    SAMASA_PROMPTS.forEach((p, idx) => {
      const res = synthesizeSamasa({
        samasaType: p.type,
        subType: p.subType,
        purvaInput: p.purva,
        uttaraInput: p.uttara,
      });
      const sutras = [...new Set(res.steps.flatMap((st) => st.sutras))];
      deck.push({
        id: `samasa-${idx}`,
        topic: 'samasa',
        prompt: `${res.laukikaVigraha}`,
        subPrompt: `${res.samasaType.sanskritName} समस्तपदम्`,
        options: deterministicShuffle([res.samastaPada, ...p.distractors], roundSeed + idx + 19),
        correctAnswer: res.samastaPada,
        sutraIds: sutras.slice(0, 4),
        ruleExplanation: res.steps.map((s) => s.stage).join(' → '),
      });
    });
  }

  if (topic === 'all' || topic === 'taddhita') {
    TADDHITA_PROMPTS.forEach((p, idx) => {
      const res = synthesizeTaddhitaForm(p.stem, p.pratyaya);
      const ans = res.isAvyaya ? res.derivedStem : res.neuter !== '—' && p.pratyaya === 'tva' ? res.neuter : res.masculine;
      const sutras = [...new Set(res.steps.flatMap((st) => st.sutras))];
      deck.push({
        id: `taddhita-${idx}`,
        topic: 'taddhita',
        prompt: `${p.stem} + ${res.pratyaya.name}`,
        subPrompt: `${res.pratyaya.semanticMeaning}`,
        options: deterministicShuffle([ans, ...p.distractors], roundSeed + idx + 23),
        correctAnswer: ans,
        sutraIds: sutras.slice(0, 3),
        ruleExplanation: res.steps.map((s) => s.stage).join(' → '),
      });
    });
  }

  return deck;
}
