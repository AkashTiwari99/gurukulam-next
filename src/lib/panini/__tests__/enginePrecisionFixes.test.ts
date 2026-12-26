import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { detectChandas } from '@/lib/chandasDetector';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { decomposeDevanagari, tokenizeVerse } from '@/lib/grammar/devanagariPhonology';
import { checkInterWordSandhi } from '@/lib/grammar/sandhiAndOrthographyRules';
import { auditGeneratedFormsAgainstManifest } from '@/lib/panini/paniniCategoryGuards';
import { synthesizeDhatuParadigm } from '@/lib/panini/paniniDhatuEngine';
import { analyzeKtvaLyapCandidate, hydrateExtendedFromShards } from '@/lib/panini/paniniKnowledgeLink';
import { synthesizeSamasa, synthesizeSandhi } from '@/lib/panini/paniniSandhiSamasaEngine';
import { analyzeSanskritSentence, numberToSanskrit } from '@/lib/panini/paniniShabdabodhaEngine';
import type { PaniniDataManifest } from '@/lib/panini/paniniStudioTypes';
import { synthesizeSubantaParadigm } from '@/lib/panini/paniniSubantaEngine';
import { synthesizeTaddhitaForm } from '@/lib/panini/paniniTaddhitaEngine';
import { resolvePratyahara } from '@/lib/panini/pratyaharaEngine';
import { classifyYatiSplit, scanShikshaSyllables } from '@/lib/prosody/ShastraDrivenProsodyEngine';

beforeAll(() => {
  const studioDir = path.resolve(process.cwd(), 'public/panini-data');
  const manifest = JSON.parse(
    fs.readFileSync(path.join(studioDir, 'manifest.json'), 'utf-8'),
  ) as PaniniDataManifest;
  const refRaw: unknown = JSON.parse(
    fs.readFileSync(path.join(studioDir, 'studio-reference.json'), 'utf-8'),
  );
  const padantaBuckets = Object.keys(manifest.shards)
    .filter((k) => /^padanta-b\d+\.json$/.test(k))
    .map((rel) => JSON.parse(fs.readFileSync(path.join(studioDir, rel), 'utf-8')) as unknown);
  hydrateExtendedFromShards(refRaw, padantaBuckets);
});

describe('Engine Precision, Boundary & Overlap Fixes', () => {
  it('handles Nukta/Vedic virama decomposition and CRLF spans without drift', () => {
    expect(decomposeDevanagari('क़्')).toEqual(['क']);
    const crlfVerse = 'रामः वनम्\r\nगच्छति';
    const toks = tokenizeVerse(crlfVerse);
    const last = toks[toks.length - 1]!;
    expect(last.surface).toBe('गच्छति');
    expect(crlfVerse.slice(last.start, last.end)).toBe('गच्छति');
  });

  it('prevents nominal -तुम false positives and conflicting HAL_SANDHI triggers', () => {
    const engine = new ShastraGrammarEngine();
    const audit = engine.auditVerse('nom-tum', 'हेतुम पश्यति');
    expect(audit.defects.some((d) => d.ruleId === 'MORPH_HALANT_TUMUN')).toBe(false);

    const manifestSummary = auditGeneratedFormsAgainstManifest([
      {
        form: 'हेतुम्',
        baseSurface: 'हेतु',
        baseKind: 'PRATIPADIKA',
        pratyayaKind: 'SUP',
        pratyayaName: 'अम्',
        category: 'SUP',
      },
    ]);
    expect(manifestSummary.ok).toBe(1);

    const toks = tokenizeVerse('तत् लयः');
    const sandhiDefects = checkInterWordSandhi(toks[0]!, toks[1]!);
    expect(sandhiDefects.map((d) => d.ruleId)).toEqual(['HAL_TORLI']);

    const punahToks = tokenizeVerse('पुनः अपि');
    const punahDefects = checkInterWordSandhi(punahToks[0]!, punahToks[1]!);
    expect(punahDefects.some((d) => d.ruleId === 'VISARGA_UTVA')).toBe(false);
    expect(punahDefects.some((d) => d.ruleId === 'VISARGA_RATVA')).toBe(true);
  });

  it('applies 8.4.43, 8.4.63, रु-visarga, 8.3.17, Samāsa Dvandva/Na-lopa, and Pratyāhāra IAST folding', () => {
    expect(synthesizeSandhi('पुनः', 'अपि').joined).toBe('पुनरपि');
    expect(synthesizeSandhi('भोः', 'देवाः').joined).toBe('भो देवाः');
    expect(synthesizeSandhi('तत्', 'षट्').joined).not.toBe('तट्षट्');
    expect(synthesizeSandhi('वाक्', 'शूरः').joined).toBe('वाक्छूरः');

    expect(
      synthesizeSamasa({
        samasaType: 'dvandva',
        subType: 'itaretara',
        purvaInput: 'रामः',
        uttaraInput: 'सीता',
      }).samastaPada,
    ).toBe('रामसीते');
    expect(
      synthesizeSamasa({
        samasaType: 'dvandva',
        subType: 'itaretara',
        purvaInput: 'रामः',
        uttaraInput: 'राजन्',
      }).samastaPada,
    ).toBe('रामराजानौ');
    expect(
      synthesizeSamasa({
        samasaType: 'tatpurusha',
        purvaInput: 'शशिन्',
        uttaraInput: 'मुखम्',
      }).samastaPada,
    ).toBe('शशिमुखम्');

    expect(resolvePratyahara('śal')?.primary.name).toBe('शल्');
  });

  it('synthesizes -इस्/-उस् Subanta, Atmanepada/Sanādi/Kṛdanta Dhātu, and Taddhita rules accurately', () => {
    const dhanus = synthesizeSubantaParadigm('धनुस्', 'as_n');
    expect(dhanus.rows[0]![0].surface).toBe('धनुः');
    expect(dhanus.rows[0]![1].surface).toBe('धनुषी');
    expect(dhanus.rows[0]![2].surface).toBe('धनूंषि');
    expect(dhanus.rows[2]![1].surface).toBe('धनुर्भ्याम्');

    const kri9 = synthesizeDhatuParadigm('क्री', '09', 'P');
    expect(kri9.lakaras.find((l) => l.id === 'lang')!.rows[0]![2].surface).toBe('अक्रीणन्');

    // Step 1 pure Pāṇinian regressions: G09 (7.3.80/8.4.39/8.4.41/6.1.16), G02 (8.2.31/8.2.36/7.4.21), G01 (6.1.78), G04 (6.4.24), G06 (7.1.100), Subanta in_p (6.4.13/8.2.7)
    expect(synthesizeDhatuParadigm('मीञ्', '09', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('मीनाति');
    expect(synthesizeDhatuParadigm('क्षीष्', '09', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('क्षीणाति');
    expect(synthesizeDhatuParadigm('मृड', '09', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('मृड्णाति');
    expect(synthesizeDhatuParadigm('क्षुभ', '09', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('क्षुभ्नाति');
    expect(synthesizeDhatuParadigm('ग्रह', '09', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('गृह्णाति');
    expect(synthesizeDhatuParadigm('लिह', '02', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('लेढि');
    expect(synthesizeDhatuParadigm('मृजू', '02', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('मार्ष्टि');
    expect(synthesizeDhatuParadigm('शीङ्', '02', 'A').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('शेते');
    expect(synthesizeDhatuParadigm('तृह', '07', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('तृणेढि');
    expect(synthesizeDhatuParadigm('ग्लै', '01', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('ग्लायति');
    expect(synthesizeDhatuParadigm('रन्ज', '04', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('रज्यति');
    expect(synthesizeDhatuParadigm('कॄ', '06', 'P').lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('किरति');
    const yogin = synthesizeSubantaParadigm('योगिन्');
    expect(yogin.rows[0]![0].surface).toBe('योगी');
    expect(yogin.rows[7]![0].surface).toBe('हे योगिन्');
    expect(synthesizeSubantaParadigm('अज्ञानिन्').rows[0]![0].surface).toBe('अज्ञानी');

    // N2.2 systemic Subanta & Kṛdanta rule checks
    expect(synthesizeSubantaParadigm('अङ्गिरस्', 'as_p').rows[0]![0].surface).toBe('अङ्गिराः');
    expect(synthesizeSubantaParadigm('अतिनिर्हारिन्', 'in_p').rows[0]![1].surface).toBe('अतिनिर्हारिणौ');
    expect(synthesizeSubantaParadigm('अग्रणी', 'ii_p').rows[0]![0].surface).toBe('अग्रणीः');
    expect(synthesizeSubantaParadigm('अतिवक्तृ').rows[0]![1].surface).toBe('अतिवक्तारौ');
    expect(synthesizeSubantaParadigm('अकृष्णकर्मन्', 'an_n').rows[0]![0].surface).toBe('अकृष्णकर्म');
    expect(synthesizeSubantaParadigm('अष्ठीवत्', 'matup_n').rows[0]![0].surface).toBe('अष्ठीवद्-अष्ठीवत्');
    expect(synthesizeSubantaParadigm('अतिशक्तिभाज्').rows[0]![0].surface).toBe('अतिशक्तिभाग्-अतिशक्तिभाक्');
    expect(synthesizeDhatuParadigm('भू', '01', 'P').krdantas.find((k) => k.pratyaya.startsWith('अनीयर्'))!.form).toBe('भवनीयः, भवनीया');
    expect(synthesizeDhatuParadigm('तसि', '10', 'P').krdantas.find((k) => k.pratyaya.startsWith('ल्यप्'))!.form).toBe('प्रतंस्य');
    expect(synthesizeDhatuParadigm('चुर', '10', 'P').extendedKrdantas!.find((k) => k.pratyaya.startsWith('तृच्'))!.form).toBe('चोरयिता');
    expect(synthesizeDhatuParadigm('चुर', '10', 'P').krdantas.find((k) => k.pratyaya.startsWith('अनीयर्'))!.form).toBe('चोरणीयः, चोरणीया');
    expect(synthesizeDhatuParadigm('स्कुदि', '01', 'A').krdantas.find((k) => k.pratyaya.startsWith('क्त '))!.form).toBe('स्कुन्दितः');
    expect(synthesizeDhatuParadigm('कुर्द', '01', 'A').krdantas.find((k) => k.pratyaya.startsWith('क्त '))!.form).toBe('कूर्दितः');

    const rudh7 = synthesizeDhatuParadigm('रुध्', '07', 'P');
    expect(rudh7.lakaras.find((l) => l.id === 'lang')!.rows[0]![0].surface).toBe('अरुणत्');
    expect(rudh7.lakaras.find((l) => l.id === 'lang')!.rows[0]![2].surface).toBe('अरुन्धन्');

    const as2 = synthesizeDhatuParadigm('अस्', '02', 'P');
    expect(as2.lakaras.find((l) => l.id === 'lat')!.rows[0]![2].surface).toBe('सन्ति');
    expect(as2.lakaras.find((l) => l.id === 'lat')!.rows[1]![0].surface).toBe('असि');

    const bhuSan = synthesizeDhatuParadigm('भू', '01', 'P', 'san_kartari');
    expect(bhuSan.krdantas.find((k) => k.pratyaya.includes('तुमुन्'))!.form).toBe('बुभूषितुम्');

    const aap5 = synthesizeDhatuParadigm('आप्', '05', 'P');
    expect(aap5.krdantas.find((k) => k.pratyaya.includes('ल्यप्'))!.form).toBe('प्राप्य');
    expect(synthesizeDhatuParadigm('इक्', '02', 'P').lakaras.find((l) => l.id === 'lot')!.rows[0]![0].surface).toBe('एतु');
    expect(synthesizeDhatuParadigm('कृ', '08', 'P').krdantas.find((k) => k.pratyaya.includes('ल्यप्'))!.form).toBe('प्रकृत्य');
    expect(synthesizeDhatuParadigm('स्था', '01', 'P').krdantas.find((k) => k.pratyaya.includes('ल्यप्'))!.form).toBe('प्रस्थाय');
    expect(synthesizeDhatuParadigm('दा', '03', 'P').krdantas.find((k) => k.pratyaya.includes('ल्यप्'))!.form).toBe('प्रदाय');

    const krKarmani = synthesizeDhatuParadigm('कृ', '08', 'P', 'karmani');
    expect(krKarmani.lakaras.find((l) => l.id === 'lat')!.rows[0]![0].surface).toBe('क्रियते');

    const nrt4 = synthesizeDhatuParadigm('नृत्', '04', 'P');
    expect(nrt4.krdantas.find((k) => k.pratyaya.includes('शतृ'))!.form).toBe('नृत्यन्');

    expect(synthesizeTaddhitaForm('महत्', 'iyasun').masculine).toBe('महीयान्');
    expect(synthesizeTaddhitaForm('बाल', 'kan').feminine).toBe('बालिका');
    expect(synthesizeTaddhitaForm('तेजस्', 'tva').neuter).toBe('तेजस्त्वम्');
    expect(synthesizeTaddhitaForm('राजन्', 'tva').neuter).toBe('राजत्वम्');
    expect(synthesizeTaddhitaForm('तेजस्', 'matup').masculine).toBe('तेजस्वान्');
    expect(synthesizeTaddhitaForm('पटु', 'chvi').masculine).toBe('पटूभवति');
    expect(synthesizeTaddhitaForm('पितृ', 'an').masculine).toBe('पैत्रः');
    expect(synthesizeTaddhitaForm('व्याकरण', 'an').masculine).toBe('वैयाकरणः');
  });

  it('fixes नञ्-क्त्वा अन्-, Saṅkhyā Sandhi, ल्यप् in Shabdabodha, and Prosody Yati/Ardhasamavṛtta', () => {
    expect(analyzeKtvaLyapCandidate('अनीक्षित्वा')).toBe('VALID_NAN_KTVA');

    const bigNum = numberToSanskrit('10000002');
    expect(bigNum.sanskritWord).not.toContain('ेो');
    expect(bigNum.sanskritWord).toBe('द्व्युत्तरकोटिः');
    expect(numberToSanskrit('1000000002').sanskritWord).toBe('द्व्युत्तरशतकोटिः');
    expect(numberToSanskrit(102).sanskritWord).toBe('द्व्युत्तरशतम्');

    const sent = analyzeSanskritSentence('सः प्रणम्य गुरवे नमः इति वदति');
    expect(sent.words.find((w) => w.surface === 'प्रणम्य')?.pos).toBe('KRIDANTA');
    expect(sent.words.find((w) => w.surface === 'गुरवे')?.vibhaktiIndex).toBe(3);

    const scanYan = scanShikshaSyllables('भवतित्यत्र');
    expect(classifyYatiSplit(['भवतित्यत्र'], scanYan.syllables, 3).boundaryKind).toBe('SANDHI_BOUNDARY');

    // Verify Ardhasamavritta Viyogini (10+11 / 10+11) doesn't mis-split 11+10
    const viyoginiSample = 'अयि पश्यति माधवो वनम् कुसुमाढ्यं सुमनोहरं मुदा\nस तु गच्छति मन्दमन्दकम् नलिनीतीरमुदारचेतनः';
    const report = detectChandas(viyoginiSample);
    expect(report.padas.map((p) => p.syllableCount)).toEqual([10, 11, 10, 11]);
  });
});
