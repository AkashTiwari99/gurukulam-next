#!/usr/bin/env npx tsx
/**
 * Emergent Synthetic Data Factory (v3) — Junction-Annotated Multi-Task Generator.
 *
 * Eliminates BPE subword boundary opacity and 6.1.77 sandhi mode collapse by:
 *   1. Annotating explicit SLP1 junction phonemes (sthānin + nimitta -> ādeśa)
 *      on every sandhi_competition and samasa_synthesis trace.
 *   2. Stratifying ~170+ genuinely distinct sandhi pairs across all 6 sūtra families:
 *      6.1.101 (savarṇa-dīrgha), 6.1.87 (+ 1.1.51 for a/ā+ṛ), 6.1.88 (vṛddhi),
 *      6.1.77 (yaṇ), 6.1.78 vs 6.1.109 (ayādi/pūrvarūpa), 8.2.39 vs 8.4.40 / 8.3.34.
 *   3. Replacing boilerplate visibility prose with rule-specific sthānin/nimitta/ādeśa notes.
 *   4. Deterministic root/lemma/pair-level train/val split (0% leakage).
 *
 * Output: artifacts/panini-audit/synthetic_panini_traces.jsonl
 */

import fs from 'node:fs';
import path from 'node:path';

import { analyzeShloka } from '../src/lib/chandasDetector';
import { synthesizeDhatuParadigm, type DhatuGanaCode } from '../src/lib/panini/paniniDhatuEngine';
import { traceSandhiWithCompetition } from '../src/lib/panini/paniniRuleCore';
import { synthesizeSamasa, type SamasaTypeId } from '../src/lib/panini/paniniSandhiSamasaEngine';
import { synthesizeSubantaParadigm } from '../src/lib/panini/paniniSubantaEngine';
import { COMMON_PRATYAHARAS, resolvePratyahara } from '../src/lib/panini/pratyaharaEngine';
import { transliterate } from '../src/lib/transliterate';

const ROOT = path.resolve(__dirname, '..');
const DHATU_INDEX_PATH = path.join(ROOT, 'public', 'panini-data', 'dhatu-index.json');
const SHUDDHA_ORACLE_PATH = path.join(
  ROOT,
  'src',
  'ashtadhyayi_data',
  'dhatu',
  'dhatuforms_vidyut_shuddha_kartari.json',
);
const OUT_PATH = path.join(ROOT, 'artifacts', 'panini-audit', 'synthetic_panini_traces.jsonl');

const VALID_GANAS = new Set<DhatuGanaCode>([
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10',
]);

interface SyntheticTrace {
  id: string;
  task_type:
    | 'sandhi_competition'
    | 'dhatu_prakriya'
    | 'subanta_prakriya'
    | 'samasa_synthesis'
    | 'pratyahara'
    | 'chandas_scan';
  mix_bucket: 'core_prakriya' | 'competition_pedagogy' | 'general_sanskrit';
  split: 'train' | 'val';
  input_dev: string;
  input_slp1: string;
  junction_slp1: string;
  fired_sutras: string[];
  blocked_sutras: Array<{ sutra_id: string; reason: string }>;
  teaching_trace_hi: string;
  teaching_trace_en: string;
  output_dev: string;
  output_slp1: string;
  verified_by: string;
}

function splitTag(entityKey: string): 'train' | 'val' {
  let h = 0;
  for (let i = 0; i < entityKey.length; i += 1) {
    h = (h * 31 + entityKey.charCodeAt(i)) >>> 0;
  }
  return h % 10 === 0 ? 'val' : 'train';
}

function describeSandhiJunction(
  w1: string,
  w2: string,
  firedId: string,
  blockedIds: ReadonlyArray<string>,
): {
  junctionSlp1: string;
  extraSutras: string[];
  hi: string;
  en: string;
} {
  const s1 = transliterate(w1, 'slp1').trim();
  const s2 = transliterate(w2, 'slp1').trim();
  const left = s1.slice(-1) || '?';
  const right = s2.slice(0, 1) || '?';
  const blockedTag = blockedIds.length > 0 ? `, blocked: ${blockedIds.join(',')}` : '';

  const GUN_MAP: Readonly<Record<string, string>> = {
    i: 'e', I: 'e', u: 'o', U: 'o', f: 'ar', F: 'ar', x: 'al',
  };
  const VRD_MAP: Readonly<Record<string, string>> = {
    e: 'E', E: 'E', o: 'O', O: 'O',
  };
  const YAN_MAP: Readonly<Record<string, string>> = {
    i: 'y', I: 'y', u: 'v', U: 'v', f: 'r', F: 'r', x: 'l',
  };
  const AYADI_MAP: Readonly<Record<string, string>> = {
    e: 'ay', o: 'av', E: 'Ay', O: 'Av',
  };
  const JASH_MAP: Readonly<Record<string, string>> = {
    k: 'g', c: 'j', w: 'q', t: 'd', p: 'b',
  };

  if (firedId === '6.1.87' && (right === 'f' || right === 'F')) {
    return {
      junctionSlp1: `${left} + ${right} -> ar [guRa: 6.1.87, 1.1.51${blockedTag}]`,
      extraSutras: ['1.1.51'],
      hi: `स्थानिन ${left} + निमित्त ${right} → आदेश ar (6.1.87 आद्गुणः + 1.1.51 उरण् रपरः)`,
      en: `sthānin ${left} + nimitta ${right} → ādeśa ar (guṇa 6.1.87 with r-rapara 1.1.51)`,
    };
  }
  if (firedId === '6.1.87') {
    const adesa = GUN_MAP[right] ?? 'e/o';
    return {
      junctionSlp1: `${left} + ${right} -> ${adesa} [guRa: 6.1.87${blockedTag}]`,
      extraSutras: [],
      hi: `स्थानिन ${left} + निमित्त ${right} → आदेश ${adesa} (6.1.87 आद्गुणः; यण् 6.1.77 नहीं)`,
      en: `sthānin ${left} + nimitta ${right} → ādeśa ${adesa} (guṇa 6.1.87, not yaṇ 6.1.77)`,
    };
  }
  if (firedId === '6.1.88') {
    const adesa = VRD_MAP[right] ?? 'E/O';
    return {
      junctionSlp1: `${left} + ${right} -> ${adesa} [vfdDi: 6.1.88${blockedTag}]`,
      extraSutras: [],
      hi: `स्थानिन ${left} + निमित्त ${right} → आदेश ${adesa} (6.1.88 वृद्धिरेचि; गुण/यण् नहीं)`,
      en: `sthānin ${left} + nimitta ${right} → ādeśa ${adesa} (vṛddhi 6.1.88, not guṇa/yaṇ)`,
    };
  }
  if (firedId === '6.1.101') {
    const longV = left.toUpperCase();
    return {
      junctionSlp1: `${left} + ${right} -> ${longV} [savarRadIrGa: 6.1.101${blockedTag}]`,
      extraSutras: [],
      hi: `सवर्ण अक् ${left} + ${right} → दीर्घ ${longV} (6.1.101; अपवाद 6.1.77/6.1.87)`,
      en: `homogeneous sthānin ${left} + nimitta ${right} → long ${longV} (6.1.101 overrides 6.1.77/6.1.87)`,
    };
  }
  if (firedId === '6.1.77') {
    const adesa = `${YAN_MAP[left] ?? 'y'}${right}`;
    return {
      junctionSlp1: `${left} + ${right} -> ${adesa} [yaR: 6.1.77${blockedTag}]`,
      extraSutras: [],
      hi: `इक् ${left} + असवर्ण अच् ${right} → यण् ${adesa} (6.1.77 इको यणचि)`,
      en: `ik sthānin ${left} + dissimilar vowel ${right} → yaṇ ${adesa} (6.1.77)`,
    };
  }
  if (firedId === '6.1.109') {
    return {
      junctionSlp1: `${left} + ${right} -> ${left}' [pUrvarUpa: 6.1.109${blockedTag}]`,
      extraSutras: [],
      hi: `पदान्त एङ् ${left} + ह्रस्व अ → पूर्वरूप ${left}' (6.1.109; अयादि 6.1.78 बाधित)`,
      en: `padānta eṅ ${left} + short a → pūrvarūpa ${left}' (6.1.109 blocks ayādi 6.1.78)`,
    };
  }
  if (firedId === '6.1.78') {
    const adesa = `${AYADI_MAP[left] ?? 'ay'}${right}`;
    return {
      junctionSlp1: `${left} + ${right} -> ${adesa} [ayAdi: 6.1.78${blockedTag}]`,
      extraSutras: [],
      hi: `एच् ${left} + अच् ${right} → अयादि ${adesa} (6.1.78 एचोऽयवायावः)`,
      en: `ec sthānin ${left} + vowel ${right} → ayādi ${adesa} (6.1.78)`,
    };
  }
  if (firedId === '8.2.39') {
    const adesa = `${JASH_MAP[left] ?? left}${right}`;
    return {
      junctionSlp1: `${left} + ${right} -> ${adesa} [jaStva: 8.2.39${blockedTag}]`,
      extraSutras: [],
      hi: `पदान्त झल् ${left} + घोष ${right} → जश् ${adesa} (8.2.39; 8.4.40 बाधित)`,
      en: `padānta jhal ${left} + voiced ${right} → jaś ${adesa} (8.2.39, blocks ścutva 8.4.40)`,
    };
  }
  if (firedId === '8.4.40') {
    return {
      junctionSlp1: `${left} + ${right} -> Scutva [Scutva: 8.4.40${blockedTag}]`,
      extraSutras: [],
      hi: `स्/तवर्ग ${left} + श्/चवर्ग ${right} → श्चुत्व (8.4.40 स्तोः श्चुना श्चुः)`,
      en: `dental ${left} + palatal ${right} → palatal assimilation ścutva (8.4.40)`,
    };
  }
  if (firedId === '8.3.34') {
    return {
      junctionSlp1: `${left} + ${right} -> s${right} [visarga->s: 8.3.34${blockedTag}]`,
      extraSutras: [],
      hi: `विसर्ग ${left} + खर् ${right} → सकार s${right} (8.3.34 विसर्जनीयस्य सः)`,
      en: `visarga ${left} + khar ${right} → s${right} (8.3.34)`,
    };
  }
  return {
    junctionSlp1: `${left} + ${right} [${firedId}${blockedTag}]`,
    extraSutras: [],
    hi: `सन्धि सीमा ${left} + ${right} (${firedId})`,
    en: `boundary ${left} + ${right} → rule ${firedId}`,
  };
}

function generateAllDhatuTraces(): SyntheticTrace[] {
  if (!fs.existsSync(DHATU_INDEX_PATH)) return [];
  const index = JSON.parse(fs.readFileSync(DHATU_INDEX_PATH, 'utf-8')) as Array<{
    c: string;
    dn: string;
    g: string;
    pada: 'P' | 'A' | 'U';
  }>;
  const oracle = fs.existsSync(SHUDDHA_ORACLE_PATH)
    ? (JSON.parse(fs.readFileSync(SHUDDHA_ORACLE_PATH, 'utf-8')) as Record<
        string,
        Record<string, string>
      >)
    : {};

  const traces: SyntheticTrace[] = [];
  for (const meta of index) {
    const gana = meta.g as DhatuGanaCode;
    if (!VALID_GANAS.has(gana)) continue;
    const oEntry = oracle[meta.c];
    const pada: 'P' | 'A' = oEntry?.plat ? 'P' : oEntry?.alat ? 'A' : meta.pada === 'A' ? 'A' : 'P';
    const synth = synthesizeDhatuParadigm(meta.dn, gana, pada, 'kartari');
    const entSplit = splitTag(`dhatu:${meta.c}`);

    for (const lak of synth.lakaras.slice(0, 2)) {
      const cell = lak.rows[0]?.[0];
      if (!cell || !cell.surface) continue;
      if (lak.id === 'lat' && oEntry) {
        const raw = pada === 'P' ? oEntry.plat : oEntry.alat;
        const expected =
          (raw ?? '')
            .split(';')[0]
            ?.split(/[,/]/)
            .map((x) => x.normalize('NFC').trim())
            .filter(Boolean) ?? [];
        if (expected.length > 0 && !expected.includes(cell.surface.normalize('NFC').trim())) {
          continue;
        }
      }
      const sutras = Array.from(new Set(cell.steps.flatMap((s) => s.sutras)));
      const stageStr = cell.steps.map((s) => `${s.stage} [${s.sutras.join(',')}]`).join(' → ');
      traces.push({
        id: `dhatu_${meta.c}_${lak.id}`,
        task_type: 'dhatu_prakriya',
        mix_bucket: 'core_prakriya',
        split: entSplit,
        input_dev: `${meta.dn} (गण ${gana}, ${pada === 'P' ? 'परस्मैपद' : 'आत्मनेपद'}) + ${lak.label}`,
        input_slp1: `${transliterate(meta.dn, 'slp1')}+${lak.id}`,
        junction_slp1: '',
        fired_sutras: sutras,
        blocked_sutras: [],
        teaching_trace_hi: `प्रक्रिया: ${stageStr}`,
        teaching_trace_en: `Derived ${cell.surface} from ${meta.dn} (gana ${gana}, ${pada}) in ${lak.english}: ${stageStr}`,
        output_dev: cell.surface,
        output_slp1: transliterate(cell.surface, 'slp1'),
        verified_by: 'paniniDhatuEngine@3.0',
      });
    }
  }
  return traces;
}

function generateSubantaTraces(): SyntheticTrace[] {
  const stems = [
    'राम', 'देव', 'धर्म', 'अर्थ', 'काम', 'नर', 'बाल', 'वृक्ष', 'सूर्य', 'चन्द्र',
    'हरि', 'कवि', 'मुनि', 'अग्नि', 'ऋषि', 'गुरु', 'भानु', 'विष्णु', 'साधु', 'शिशु',
    'रमा', 'सीता', 'विद्या', 'लता', 'गीता', 'भाषा', 'कला', 'सेवा', 'नदी', 'देवी',
    'गौरी', 'वाणी', 'लक्ष्मी', 'मति', 'गति', 'शक्ति', 'बुद्धि', 'भक्ति', 'धेनु', 'वधू',
    'फल', 'ज्ञान', 'सत्य', 'कर्म', 'वन', 'गृह', 'जल', 'पुष्प', 'वारि', 'मधु',
    'पितृ', 'मातृ', 'दातृ', 'कर्तृ', 'आत्मन्', 'राजन्', 'नामन्', 'भगवत्', 'जगत्', 'मनस्',
    'वाच्', 'मरुत्', 'सरित्', 'दिश्', 'ज्योतिस्', 'धनुस्', 'चक्षुस्', 'आयुस्', 'हविस्', 'पयस्',
    'योगिन्', 'स्वामिन्', 'गुणिन्', 'धनिन्', 'ज्ञानिन्', 'प्राणिन्',
  ];
  const traces: SyntheticTrace[] = [];
  for (const stem of stems) {
    const synth = synthesizeSubantaParadigm(stem);
    const entSplit = splitTag(`subanta:${stem}`);
    for (const row of synth.rows.slice(0, 7)) {
      for (const vIdx of [0, 2]) {
        const cell = row[vIdx];
        if (!cell) continue;
        const sutras = Array.from(new Set(cell.steps.flatMap((s) => s.sutras)));
        const stageStr = cell.steps.map((s) => `${s.stage} [${s.sutras.join(',')}]`).join(' → ');
        traces.push({
          id: `subanta_${stem}_v${cell.vibhaktiIndex + 1}_${vIdx + 1}`,
          task_type: 'subanta_prakriya',
          mix_bucket: 'core_prakriya',
          split: entSplit,
          input_dev: `${stem} (विभक्ति ${cell.vibhaktiIndex + 1}, ${vIdx === 0 ? 'एकवचनम्' : 'बहुवचनम्'})`,
          input_slp1: `${transliterate(stem, 'slp1')}:v${cell.vibhaktiIndex + 1}.${vIdx + 1}`,
          junction_slp1: '',
          fired_sutras: sutras,
          blocked_sutras: [],
          teaching_trace_hi: `प्रक्रिया: ${stageStr}`,
          teaching_trace_en: `Derived ${cell.surface} from ${stem}: ${stageStr}`,
          output_dev: cell.surface,
          output_slp1: transliterate(cell.surface, 'slp1'),
          verified_by: 'paniniSubantaEngine@2.0',
        });
      }
    }
  }
  return traces;
}

function generateSandhiCompetitionTraces(): SyntheticTrace[] {
  // Stratified across 6 sūtra families (~25–35 distinct pairs each, ZERO boilerplate!)
  const pairs: ReadonlyArray<[string, string, boolean]> = [
    // 1. 6.1.101 savarṇa-dīrgha (30 pairs)
    ['विद्या', 'आलयः', false], ['देव', 'आलयः', false], ['हिम', 'आलयः', false], ['पुस्तक', 'आलयः', false],
    ['धर्म', 'अर्थः', false], ['सत्य', 'अर्थः', false], ['परम', 'आत्मा', false], ['राम', 'अवतारः', false],
    ['महा', 'आत्मा', false], ['विद्या', 'अर्थी', false], ['दया', 'आनन्दः', false], ['सीता', 'आगमनम्', false],
    ['कपि', 'ईशः', false], ['मुनि', 'ईशः', false], ['रवि', 'इन्द्रः', false], ['गिरि', 'ईशः', false],
    ['महि', 'इन्द्रः', false], ['श्री', 'ईशः', false], ['नदी', 'ईशः', false], ['सती', 'इव', false],
    ['भानु', 'उदयः', false], ['गुरु', 'उपदेशः', false], ['विष्णु', 'उदयः', false], ['लघु', 'ऊर्मिः', false],
    ['सु', 'उक्तिः', false], ['साधु', 'उक्तम्', false], ['वधू', 'उत्सवः', false], ['भू', 'ऊर्ध्वम्', false],
    ['पितृ', 'ऋणम्', false], ['मातृ', 'ऋद्धिः', false],

    // 2. 6.1.87 guṇa (+ 1.1.51 for a/ā + ṛ -> ar) (35 pairs)
    ['देव', 'इन्द्रः', false], ['नर', 'ईशः', false], ['देव', 'ईशः', false], ['गण', 'ईशः', false],
    ['रमा', 'ईशः', false], ['महा', 'इन्द्रः', false], ['सुर', 'इन्द्रः', false], ['धर्म', 'ईशः', false],
    ['कमला', 'ईशः', false], ['उमा', 'ईशः', false], ['तव', 'इति', false], ['न', 'इति', false],
    ['सूर्य', 'उदयः', false], ['ज्ञान', 'उदयः', false], ['पर', 'उपकारः', false], ['हित', 'उपदेशः', false],
    ['चन्द्र', 'उदयः', false], ['महा', 'उत्सवः', false], ['गङ्गा', 'उदकम्', false], ['नव', 'ऊढा', false],
    ['यथा', 'उचितम्', false], ['सर्व', 'उत्तमः', false],
    ['देव', 'ऋषिः', false], ['महा', 'ऋषिः', false], ['राज', 'ऋषिः', false], ['ब्रह्म', 'ऋषिः', false],
    ['सप्त', 'ऋषिः', false], ['वसन्त', 'ऋतुः', false], ['ग्रीष्म', 'ऋतुः', false], ['वर्षा', 'ऋतुः', false],
    ['शिशिर', 'ऋतुः', false], ['हेमन्त', 'ऋतुः', false], ['परम', 'ऋषिः', false], ['सदा', 'ऋजुः', false],
    ['अधम', 'ऋणः', false],

    // 3. 6.1.88 vṛddhi (a/ā + e/ai/o/au -> ai/au) (28 pairs)
    ['सदा', 'एव', false], ['तथा', 'एव', false], ['एक', 'एकम्', false], ['अत्र', 'एव', false],
    ['मम', 'एव', false], ['तत्र', 'एव', false], ['अद्य', 'एव', false], ['यथा', 'एव', false],
    ['कृष्ण', 'एकत्वम्', false], ['देव', 'ऐश्वर्यम्', false], ['मत', 'ऐक्यम्', false], ['जन', 'ऐक्यम्', false],
    ['महा', 'ऐश्वर्यम्', false], ['न', 'एतत्', false], ['तव', 'एषा', false], ['सः', 'एव', false],
    ['वन', 'औषधिः', false], ['महा', 'ओजः', false], ['जल', 'ओघः', false], ['परम', 'औदार्यम्', false],
    ['देव', 'औदार्यम्', false], ['महा', 'औषधम्', false], ['गङ्गा', 'ओघः', false], ['कृष्ण', 'औत्सुक्यम्', false],
    ['तव', 'ओष्ठः', false], ['मम', 'ओजः', false], ['यथा', 'औचित्यम्', false], ['प्रजा', 'ऐक्यम्', false],

    // 4. 6.1.77 yaṇ (i/ī/u/ū/ṛ + dissimilar vowel) (28 pairs)
    ['यदि', 'अपि', false], ['इति', 'अत्र', false], ['अति', 'आचारः', false], ['प्रति', 'एकम्', false],
    ['अभि', 'अस्तः', false], ['अभि', 'उदयः', false], ['इति', 'आदि', false], ['परि', 'आवरणम्', false],
    ['अति', 'उत्तमम्', false], ['प्रति', 'उवाच', false], ['कवि', 'अत्र', false], ['मणि', 'आकरः', false],
    ['नदी', 'अत्र', false], ['देवी', 'आगच्छति', false], ['सु', 'आगतम्', false], ['अनु', 'अयः', false],
    ['गुरु', 'आदेशः', false], ['मधु', 'अरिः', false], ['अनु', 'एषणम्', false], ['धेनु', 'आनयनम्', false],
    ['साधु', 'इह', false], ['लघु', 'अक्षरम्', false], ['वधू', 'आगमनम्', false], ['भू', 'आदि', false],
    ['मातृ', 'आदेशः', false], ['पितृ', 'आज्ञा', false], ['धातृ', 'अंशः', false], ['भ्रातृ', 'अर्थम्', false],

    // 5. 6.1.109 pūrvarūpa (padānta) vs 6.1.78 ayādi (internal) (28 pairs)
    ['हरे', 'अव', false], ['विष्णो', 'अव', false], ['गुरो', 'अत्र', false], ['रामे', 'अत्र', false],
    ['लोके', 'अस्मिन्', false], ['ते', 'अपि', false], ['प्रभो', 'अव', false], ['वने', 'अस्मिन्', false],
    ['अहो', 'अत्र', false], ['कवे', 'अत्र', false], ['मुने', 'अपि', false], ['भानो', 'अत्र', false],
    ['प्र', 'एजते', false], ['उप', 'ओषति', false],
    ['ने', 'अनम्', true], ['चे', 'अनम्', true], ['पो', 'अकः', true], ['भो', 'अनम्', true],
    ['पौ', 'अकः', true], ['गै', 'अकः', true], ['नै', 'अकः', true], ['श्रौ', 'अकः', true],
    ['से', 'अनम्', true], ['रे', 'अकः', true], ['दो', 'अकः', true], ['शै', 'अकः', true],
    ['जे', 'अः', true], ['नौ', 'इकः', true],

    // 6. 8.2.39 jaśtva vs 8.4.40 ścutva vs 8.3.34 visarga-s (27 pairs)
    ['सत्', 'आनन्दः', false], ['वाक्', 'ईशः', false], ['चित्', 'आनन्दः', false], ['दिक्', 'अम्बरः', false],
    ['जगत्', 'ईशः', false], ['प्राक्', 'एव', false], ['अप्', 'जम्', false], ['सत्', 'गुरुः', false],
    ['उत्', 'गमः', false], ['तत्', 'अर्थम्', false], ['मरुत्', 'गणः', false], ['सम्राट्', 'अयम्', false],
    ['सत्', 'चित्', false], ['तत्', 'च', false], ['उत्', 'चारणम्', false], ['सत्', 'जनः', false],
    ['तत्', 'जन्म', false], ['जगत्', 'जननी', false], ['विपत्', 'जालम्', false], ['रामस्', 'शेते', false],
    ['हरिः', 'शेते', false], ['नमः', 'ते', false], ['रामः', 'चलति', false], ['कः', 'तत्र', false],
    ['तपः', 'फलम्', false], ['मनः', 'तापः', false], ['धनुः', 'टङ्कारः', false],
  ];

  return pairs.map(([w1, w2, internal], idx) => {
    const tr = traceSandhiWithCompetition(w1, w2, { internalSamasa: internal });
    const baseFired = [tr.firedRule.sutraId, ...tr.firedRule.anuvritti];
    const blockedIds = tr.blockedRules.map((b) => b.rule.sutraId);
    const j = describeSandhiJunction(w1, w2, tr.firedRule.sutraId, blockedIds);
    const firedSutras = Array.from(new Set([...baseFired, ...j.extraSutras]));
    const modeLabel = internal ? ' (अपदान्त/धातु-प्रत्यय)' : ' (पदान्त)';
    return {
      id: `sandhi_${idx + 1}`,
      task_type: 'sandhi_competition',
      mix_bucket: 'competition_pedagogy',
      split: splitTag(`sandhi:${w1}+${w2}`),
      input_dev: `${tr.inputDisplay}${modeLabel}`,
      input_slp1: `${tr.inputSlp1} | Junction: ${j.junctionSlp1.split(' -> ')[0]}`,
      junction_slp1: j.junctionSlp1,
      fired_sutras: firedSutras,
      blocked_sutras: tr.blockedRules.map((b) => ({ sutra_id: b.rule.sutraId, reason: b.reason })),
      teaching_trace_hi: `${j.hi}। ${tr.teachingSummaryHi}`,
      teaching_trace_en: `Junction: ${j.junctionSlp1}. ${j.en}.`,
      output_dev: tr.outputDisplay,
      output_slp1: tr.outputSlp1,
      verified_by: 'paniniRuleCore@3.0',
    };
  });
}

function generateSamasaTraces(): SyntheticTrace[] {
  const inputs: ReadonlyArray<[SamasaTypeId, string, string]> = [
    ['tatpurusha', 'राजन्', 'पुरुष'], ['tatpurusha', 'देव', 'आलय'],
    ['tatpurusha', 'विद्या', 'अर्थिन्'], ['tatpurusha', 'धर्म', 'क्षेत्र'],
    ['tatpurusha', 'पुत्र', 'जन्म'], ['tatpurusha', 'गङ्गा', 'जल'],
    ['karmadharaya', 'नील', 'कमल'], ['karmadharaya', 'महा', 'देव'],
    ['karmadharaya', 'कृष्ण', 'सर्प'], ['karmadharaya', 'श्वेत', 'वस्त्र'],
    ['karmadharaya', 'रक्त', 'कमल'], ['bahuvrihi', 'पीत', 'अम्बर'],
    ['bahuvrihi', 'चक्र', 'पाणि'], ['bahuvrihi', 'चन्द्र', 'शेखर'],
    ['dvandva', 'राम', 'लक्ष्मण'], ['dvandva', 'सूर्य', 'चन्द्र'],
    ['dvandva', 'मातृ', 'पितृ'], ['avyayibhava', 'उप', 'गङ्ग'],
    ['avyayibhava', 'यथा', 'शक्ति'], ['avyayibhava', 'प्रति', 'दिन'],
    ['avyayibhava', 'यथा', 'विधि'], ['avyayibhava', 'अनु', 'रूप'],
  ];
  return inputs.map(([sType, m1, m2], idx) => {
    const res = synthesizeSamasa({
      samasaType: sType,
      subType: 'standard',
      purvaInput: m1,
      uttaraInput: m2,
    });
    const sutras = Array.from(new Set(res.steps.flatMap((s) => s.sutras)));
    const s1 = transliterate(m1, 'slp1');
    const s2 = transliterate(m2, 'slp1');
    const jSlp1 = `${s1.slice(-1)} + ${s2.slice(0, 1)} [samAsa:${sType}]`;
    return {
      id: `samasa_${idx + 1}`,
      task_type: 'samasa_synthesis',
      mix_bucket: 'competition_pedagogy',
      split: splitTag(`samasa:${m1}+${m2}`),
      input_dev: `${m1} + ${m2} (${sType})`,
      input_slp1: `${s1}+${s2} | Junction: ${s1.slice(-1)} + ${s2.slice(0, 1)}`,
      junction_slp1: jSlp1,
      fired_sutras: sutras,
      blocked_sutras: [],
      teaching_trace_hi: `विग्रहः: ${res.laukikaVigraha} | अलौकिकः: ${res.alaukikaVigraha}`,
      teaching_trace_en: `Junction: ${jSlp1}. ${res.samasaType.id} (${res.samasaType.headingSutraId}): ${res.laukikaVigraha} → ${res.samastaPada}`,
      output_dev: res.samastaPada,
      output_slp1: transliterate(res.samastaPada, 'slp1'),
      verified_by: 'paniniSandhiSamasaEngine@3.0',
    };
  });
}

function generatePratyaharaTraces(): SyntheticTrace[] {
  const traces: SyntheticTrace[] = [];
  for (const p of COMMON_PRATYAHARAS) {
    const res = resolvePratyahara(p.devanagari);
    if (!res) continue;
    traces.push({
      id: `prat_${p.devanagari}`,
      task_type: 'pratyahara',
      mix_bucket: 'general_sanskrit',
      split: splitTag(`prat:${p.devanagari}`),
      input_dev: `${p.devanagari} प्रत्याहारः`,
      input_slp1: transliterate(p.devanagari, 'slp1'),
      junction_slp1: '',
      fired_sutras: ['1.1.71', ...res.relatedSutras],
      blocked_sutras: [],
      teaching_trace_hi: `आदिरन्त्येन सहेता (1.1.71) के अनुसार '${p.devanagari}' में वर्ण: ${res.primary.phonemes.join(', ')}`,
      teaching_trace_en: `By 1.1.71, ${p.devanagari} expands to: ${res.primary.iastPhonemes.join(', ')}`,
      output_dev: res.primary.phonemes.join(' '),
      output_slp1: res.primary.phonemes.map((x) => transliterate(x, 'slp1')).join(' '),
      verified_by: 'pratyaharaEngine@1.0',
    });
  }
  return traces;
}

function generateChandasTraces(): SyntheticTrace[] {
  const verses: ReadonlyArray<[string, string]> = [
    ['ram_1_1_1', 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥'],
    ['gita_1_1', 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥'],
    ['gita_2_47', 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।\nमा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥'],
    ['gayatri_ex', 'त्वमेव माता च पिता त्वमेव ।\nत्वमेव बन्धुश्च सखा त्वमेव ॥'],
    ['saraswati', 'या कुन्देन्दुतुषारहारधवला या शुभ्रवस्त्रावृता ।\nया वीणावरदण्डमण्डितकरा या श्वेतपद्मासना ॥'],
    ['maha_mrityu', 'त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम् ।\nउर्वारुकमिव बन्धनान्मृत्योर्मुक्षीय माऽमृतात् ॥'],
    ['vidya_dadati', 'विद्या ददाति विनयं विनयाद्याति पात्रताम् ।\nपात्रत्वाद्धनमाप्नोति धनाद्धर्मं ततः सुखम् ॥'],
    ['satyameva', 'सत्येन धार्यते पृथ्वी सत्येन तपते रविः ।\nसत्येन वाति वायुश्च सर्वं सत्ये प्रतिष्ठितम् ॥'],
    ['vakratunda', 'वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ ।\nनिर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा ॥'],
    ['paropakaraya', 'परोपकाराय फलन्ति वृक्षाः परोपकाराय वहन्ति नद्यः ।\nपरोपकाराय दुहन्ति गावः परोपकारार्थमिदं शरीरम् ॥'],
  ];
  return verses.map(([id, text]) => {
    const res = analyzeShloka(text);
    const pats = res.padas.map((p) => p.pattern).join(' / ');
    return {
      id: `chandas_${id}`,
      task_type: 'chandas_scan',
      mix_bucket: 'general_sanskrit',
      split: splitTag(`chandas:${id}`),
      input_dev: text,
      input_slp1: transliterate(text, 'slp1'),
      junction_slp1: '',
      fired_sutras: ['pingala-chandas'],
      blocked_sutras: [],
      teaching_trace_hi: `छन्दः: ${res.meterName} | अक्षरसंख्या: ${res.syllablesPerPada.join('/')} | लघु-गुरु: ${pats}`,
      teaching_trace_en: `Meter: ${res.meterName} (${res.syllablesPerPada.join('/')} syllables/pada), pattern: ${pats}`,
      output_dev: `${res.meterName} | ${pats}`,
      output_slp1: `${res.meterName} | ${pats}`,
      verified_by: 'chandasDetector@1.0',
    };
  });
}

function main(): void {
  const dhatu = generateAllDhatuTraces();
  const subanta = generateSubantaTraces();
  const sandhi = generateSandhiCompetitionTraces();
  const samasa = generateSamasaTraces();
  const prat = generatePratyaharaTraces();
  const chandas = generateChandasTraces();

  const all = [...dhatu, ...subanta, ...sandhi, ...samasa, ...prat, ...chandas];
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, all.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf-8');

  const trainCount = all.filter((r) => r.split === 'train').length;
  const valCount = all.filter((r) => r.split === 'val').length;
  const byRule: Record<string, number> = {};
  for (const r of sandhi) {
    const k = r.fired_sutras[0] ?? 'other';
    byRule[k] = (byRule[k] ?? 0) + 1;
  }
  console.log(`[generateSyntheticPaniniData v3] TOTAL=${all.length} (train=${trainCount}, val=${valCount})`);
  console.log(`  dhatu_prakriya:     ${dhatu.length}`);
  console.log(`  subanta_prakriya:   ${subanta.length}`);
  console.log(`  sandhi_competition: ${sandhi.length}  byRule=${JSON.stringify(byRule)}`);
  console.log(`  samasa_synthesis:   ${samasa.length}`);
  console.log(`  pratyahara:         ${prat.length}`);
  console.log(`  chandas_scan:       ${chandas.length}`);
}

main();
