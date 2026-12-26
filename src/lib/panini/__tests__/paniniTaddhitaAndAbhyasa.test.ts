import { describe, expect, it } from 'vitest';

import { generateAbhyasaDeck } from '@/lib/panini/paniniAbhyasaEngine';
import {
  prefixVerbWithUpasargaOrGati,
  synthesizeDhatuParadigm,
  synthesizeNamadhatuParadigm,
} from '@/lib/panini/paniniDhatuEngine';
import { synthesizeSubantaParadigm } from '@/lib/panini/paniniSubantaEngine';
import { synthesizeTaddhitaForm } from '@/lib/panini/paniniTaddhitaEngine';

describe('Sarvanama (1.1.27) & Sankhya Synthesis', () => {
  it('synthesizes sarva_p masculine pronoun declension per 7.1.14, 7.1.15, 7.1.17, 7.1.52', () => {
    const res = synthesizeSubantaParadigm('सर्व', 'sarva_p');
    expect(res.rows[0]?.[2]?.surface).toBe('सर्वे');
    expect(res.rows[3]?.[0]?.surface).toBe('सर्वस्मै');
    expect(res.rows[4]?.[0]?.surface).toBe('सर्वस्मात्');
    expect(res.rows[5]?.[2]?.surface).toBe('सर्वेषाम्');
    expect(res.rows[6]?.[0]?.surface).toBe('सर्वस्मिन्');
  });

  it('synthesizes sarva_s feminine and sarva_n neuter pronoun declensions', () => {
    const fem = synthesizeSubantaParadigm('सर्व', 'sarva_s');
    expect(fem.rows[3]?.[0]?.surface).toBe('सर्वस्यै');
    expect(fem.rows[4]?.[0]?.surface).toBe('सर्वस्याः');
    expect(fem.rows[5]?.[2]?.surface).toBe('सर्वासाम्');
    expect(fem.rows[6]?.[0]?.surface).toBe('सर्वस्याम्');

    const neut = synthesizeSubantaParadigm('सर्व', 'sarva_n');
    expect(neut.rows[0]?.[0]?.surface).toBe('सर्वम्');
    expect(neut.rows[0]?.[2]?.surface).toBe('सर्वाणि');
    expect(neut.rows[3]?.[0]?.surface).toBe('सर्वस्मै');
  });
});

describe('Sanadi, Namadhatu, Upasarga/Gati, Extended Lakaras & 12 Krdantas', () => {
  it('synthesizes सन् (3.1.7) desiderative and यङ् (3.1.22) intensive voices', () => {
    const sanBhu = synthesizeDhatuParadigm('भू', '01', 'P', 'san_kartari');
    expect(sanBhu.lakaras[0]?.rows[0]?.[0]?.surface).toBe('बुभूषति');

    const sanPath = synthesizeDhatuParadigm('पठ्', '01', 'P', 'san_kartari');
    expect(sanPath.lakaras[0]?.rows[0]?.[0]?.surface).toBe('पिपठिषति');

    const sanKr = synthesizeDhatuParadigm('कृ', '08', 'P', 'san_kartari');
    expect(sanKr.lakaras[0]?.rows[0]?.[0]?.surface).toBe('चिकीर्षति');

    const yangBhu = synthesizeDhatuParadigm('भू', '01', 'A', 'yang_karmani');
    expect(yangBhu.lakaras[0]?.rows[0]?.[0]?.surface).toBe('बोभूयते');
  });

  it('preserves default 5 lakaras and 7 krdantas while exposing extendedLakaras (लुट्/लृङ्/आशीर्लिङ्) and 5 extendedKrdantas', () => {
    const res = synthesizeDhatuParadigm('भू', '01', 'P', 'kartari');
    expect(res.lakaras).toHaveLength(5);
    expect(res.krdantas).toHaveLength(7);
    expect(res.extendedLakaras?.map((l) => l.id)).toEqual(['lut', 'lrung', 'ashirling', 'lit']);
    expect(res.extendedKrdantas).toHaveLength(5);
    expect(res.extendedLakaras?.[0]?.rows[0]?.[0]?.surface).toBe('भविता');
    expect(res.extendedLakaras?.[1]?.rows[0]?.[0]?.surface).toBe('अभविष्यत्');
    expect(res.extendedLakaras?.[1]?.rows[2]?.[0]?.surface).toBe('अभविष्यम्');
    expect(res.extendedLakaras?.[2]?.rows[0]?.[0]?.surface).toBe('भूयात्');
    expect(res.extendedKrdantas?.map((k) => k.form)).toEqual(['भूतवान्', 'भविता', 'भावकः', 'भवनम्', 'भवमानः']);
  });

  it('applies Upasarga and Gati sandhi rules (8.4.14 णत्व, 8.4.61, गति-कृ)', () => {
    const natva = prefixVerbWithUpasargaOrGati('प्र', 'नमति');
    expect(natva.surface).toBe('प्रणमति');
    expect(natva.sutras).toContain('8.4.14');

    const utStha = prefixVerbWithUpasargaOrGati('उत्', 'तिष्ठति');
    expect(utStha.surface).toBe('उत्तिष्ठति');

    const gati = prefixVerbWithUpasargaOrGati('नमस्', 'करोति');
    expect(gati.surface).toBe('नमस्करोति');
  });

  it('synthesizes Namadhatu forms (क्यच्, काम्यच्, क्यङ्)', () => {
    const kyach = synthesizeNamadhatuParadigm('पुत्र', 'kyach');
    expect(kyach.present3Sg).toBe('पुत्रीयति');
    expect(kyach.present3Du).toBe('पुत्रीयतः');
    expect(synthesizeNamadhatuParadigm('यशस्', 'kamyach').present3Sg).toBe('यशस्काम्यति');
    expect(synthesizeNamadhatuParadigm('कृष्ण', 'kyang').present3Sg).toBe('कृष्णायते');
  });
});

describe('Taddhita (4.1.76 - 5.4) Synthesis & Category Guard', () => {
  it('synthesizes canonical taddhita derivatives accurately', () => {
    expect(synthesizeTaddhitaForm('धर्म', 'thak').derivedStem).toBe('धार्मिक');
    expect(synthesizeTaddhitaForm('धर्म', 'thak').masculine).toBe('धार्मिकः');
    expect(synthesizeTaddhitaForm('शिव', 'an').masculine).toBe('शैवः');
    expect(synthesizeTaddhitaForm('गङ्गा', 'dhak').masculine).toBe('गाङ्गेयः');
    expect(synthesizeTaddhitaForm('धन', 'matup').masculine).toBe('धनवान्');
    expect(synthesizeTaddhitaForm('बुद्धि', 'matup').masculine).toBe('बुद्धिमान्');
    expect(synthesizeTaddhitaForm('गुरु', 'tva').neuter).toBe('गुरुत्वम्');
    expect(synthesizeTaddhitaForm('सर्व', 'tral').masculine).toBe('सर्वत्र');
  });

  it('blocks DHATU bases from receiving Taddhita pratyayas (1.4.14 / category boundary)', () => {
    expect(() => synthesizeTaddhitaForm('पठ्', 'thak', 'DHATU')).toThrowError(/CATEGORY_BOUNDARY|rejected|TADDHITA/i);
  });
});

describe('Abhyasa Active-Recall Drills Generator', () => {
  it('produces multi-topic drills with options containing the verified answer and sutra explanations', () => {
    const deck = generateAbhyasaDeck('all', 1);
    expect(deck.length).toBeGreaterThanOrEqual(8);
    for (const q of deck) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.options).toContain(q.correctAnswer);
      expect(q.sutraIds.length).toBeGreaterThan(0);
      expect(q.ruleExplanation.trim().length).toBeGreaterThan(10);
    }
  });
});
