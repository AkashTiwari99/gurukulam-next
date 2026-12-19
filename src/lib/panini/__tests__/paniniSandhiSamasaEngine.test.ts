import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SAMASA_CATALOG,
  synthesizeSamasa,
  synthesizeSandhi,
} from '@/lib/panini/paniniSandhiSamasaEngine';
import { joinSandhiWords, splitSandhiWord } from '@/lib/panini/sandhiSplitter';

describe('paniniSandhiSamasaEngine & Ashtadhyayi rules', () => {
  it('synthesizes Vowel (अच्), Consonant (हल्), Visarga, and Pragrhya Sandhi accurately', () => {
    expect(synthesizeSandhi('विद्या', 'आलयः').joined).toBe('विद्यालयः');
    expect(synthesizeSandhi('महा', 'ऋषिः').joined).toBe('महर्षिः');
    expect(synthesizeSandhi('तथा', 'एव').joined).toBe('तथैव');
    expect(synthesizeSandhi('इति', 'अत्र').joined).toBe('इत्यत्र');
    expect(synthesizeSandhi('प्र', 'एजते').joined).toBe('प्रेजते');
    expect(synthesizeSandhi('हरे', 'अव').joined).toBe('हरेऽव');
    expect(synthesizeSandhi('हरी', 'एतौ').joined).toBe('हरी एतौ');

    // Hal & Visarga Sandhi
    expect(synthesizeSandhi('उत्', 'हारः').joined).toBe('उद्धारः');
    expect(synthesizeSandhi('तत्', 'शिवः').joined).toBe('तच्छिवः');
    expect(synthesizeSandhi('तत्', 'लयः').joined).toBe('तल्लयः');
    expect(synthesizeSandhi('वाक्', 'ईशः').joined).toBe('वागीशः');
    expect(synthesizeSandhi('वाक्', 'मयः').joined).toBe('वाङ्मयः');
    expect(synthesizeSandhi('निः', 'रोगः').joined).toBe('नीरोगः');
    expect(synthesizeSandhi('निः', 'मलः').joined).toBe('निर्मलः');
    expect(synthesizeSandhi('नमः', 'ते').joined).toBe('नमस्ते');
    expect(synthesizeSandhi('रामः', 'अयम्').joined).toBe('रामोऽयम्');
    expect(synthesizeSandhi('देवाः', 'नमन्ति').joined).toBe('देवा नमन्ति');

    // Unified joinSandhiWords & reverse splitter stay synced
    expect(joinSandhiWords('महा', 'ऋषिः').joined).toBe('महर्षिः');
    expect(splitSandhiWord('तथैव').some((c) => c.left === 'तथा' && c.right === 'एव')).toBe(true);
    expect(splitSandhiWord('जगदीशः').length).toBeGreaterThan(0);
  });

  it('synthesizes all 6 Samasa classes with 8.2.7, 6.3.46, 6.3.73-74, and internal Sandhi', () => {
    expect(SAMASA_CATALOG).toHaveLength(6);

    const rajapurusha = synthesizeSamasa({
      samasaType: 'tatpurusha',
      purvaInput: 'राज्ञः',
      uttaraInput: 'पुरुषः',
    });
    expect(rajapurusha.samastaPada).toBe('राजपुरुषः');
    expect(rajapurusha.outputMorpheme.baseKind).toBe('SAMASA_STEM');
    expect(rajapurusha.steps.some((s) => s.sutras.includes('8.2.7'))).toBe(true);

    const anashva = synthesizeSamasa({
      samasaType: 'tatpurusha',
      subType: 'nanj',
      purvaInput: 'न',
      uttaraInput: 'अश्वः',
    });
    expect(anashva.samastaPada).toBe('अनश्वः');
    expect(anashva.steps.some((s) => s.sutras.includes('6.3.74'))).toBe(true);

    const abrahmana = synthesizeSamasa({
      samasaType: 'tatpurusha',
      subType: 'nanj',
      purvaInput: 'न',
      uttaraInput: 'ब्राह्मणः',
    });
    expect(abrahmana.samastaPada).toBe('अब्राह्मणः');

    const mahadeva = synthesizeSamasa({
      samasaType: 'karmadharaya',
      purvaInput: 'महत्',
      uttaraInput: 'देवः',
    });
    expect(mahadeva.samastaPada).toBe('महादेवः');
    expect(mahadeva.steps.some((s) => s.sutras.includes('6.3.46'))).toBe(true);

    const nilotpala = synthesizeSamasa({
      samasaType: 'karmadharaya',
      purvaInput: 'नीलम्',
      uttaraInput: 'उत्पल',
    });
    expect(nilotpala.samastaPada).toBe('नीलोत्पलम्');

    const triloka = synthesizeSamasa({
      samasaType: 'dvigu',
      purvaInput: 'त्रि',
      uttaraInput: 'लोक',
    });
    expect(triloka.samastaPada).toBe('त्रिलोकम्');

    const ramalakshmanau = synthesizeSamasa({
      samasaType: 'dvandva',
      subType: 'itaretara',
      purvaInput: 'रामः',
      uttaraInput: 'लक्ष्मणः',
    });
    expect(ramalakshmanau.samastaPada).toBe('रामलक्ष्मणौ');

    const pitambara = synthesizeSamasa({
      samasaType: 'bahuvrihi',
      purvaInput: 'पीत',
      uttaraInput: 'अम्बर',
    });
    expect(pitambara.samastaPada).toBe('पीताम्बरः');

    const upakrishnam = synthesizeSamasa({
      samasaType: 'avyayibhava',
      purvaInput: 'उप',
      uttaraInput: 'कृष्ण',
    });
    expect(upakrishnam.samastaPada).toBe('उपकृष्णम्');

    const nirmakshikam = synthesizeSamasa({
      samasaType: 'avyayibhava',
      purvaInput: 'निः',
      uttaraInput: 'मक्षिक',
    });
    expect(nirmakshikam.samastaPada).toBe('निर्मक्षिकम्');
  });

  it('guarantees all 3,983 Ashtadhyayi sutras (including 8.4.68) have non-empty titles in sutras-index.json', () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), 'public', 'panini-data', 'sutras-index.json'),
      'utf8',
    );
    const sutras = JSON.parse(raw) as ReadonlyArray<{ readonly id: string; readonly s: string }>;
    expect(sutras).toHaveLength(3983);
    const emptyTitles = sutras.filter((item) => !item.s || item.s.trim().length === 0);
    expect(emptyTitles).toEqual([]);
    const last = sutras.find((item) => item.id === '8.4.68');
    expect(last?.s).toBe('अ अ');
  });
});
