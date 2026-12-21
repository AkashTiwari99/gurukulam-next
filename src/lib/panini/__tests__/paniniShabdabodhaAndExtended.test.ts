import { describe, expect, it } from 'vitest';

import { synthesizeDhatuParadigm } from '@/lib/panini/paniniDhatuEngine';
import {
  analyzeSanskritSentence,
  detectShabdaAlankara,
  numberToSanskrit,
} from '@/lib/panini/paniniShabdabodhaEngine';
import { TADDHITA_CATALOG, synthesizeTaddhitaForm } from '@/lib/panini/paniniTaddhitaEngine';

describe('Panini Shabdabodha, Karaka-Akanksha, Anvaya, Alankara & Sankhyakara', () => {
  it('analyzes Sanskrit sentence into Padaccheda, Karaka groups, Akanksha chain, and prose Anvaya', () => {
    const res = analyzeSanskritSentence('वाग्देव्यै नमः । रामो वनं गच्छति ॥');
    expect(res.words.length).toBeGreaterThanOrEqual(5);
    expect(res.rootVerb?.surface).toBe('गच्छति');

    const karakaRoles = res.karakaGroups.map((g) => g.role);
    expect(karakaRoles).toContain('KRIYA');
    expect(karakaRoles).toContain('SAMPRADANA');
    expect(karakaRoles).toContain('KARMA');

    expect(res.akankshaChain.length).toBeGreaterThanOrEqual(2);
    expect(res.anvayaSentence).toContain('गच्छति');
    expect(res.aksharaSummary.totalAksharas).toBeGreaterThan(5);
    expect(res.aksharaSummary.totalSvaras).toBeGreaterThan(5);
  });

  it('detects Vrttyanuprasa and Chekanuprasa Shabda Alankaras deterministically', () => {
    const res = detectShabdaAlankara('कः कस्य कमलं करिष्यति कदाचिदपि करुणाकरः');
    expect(res.some((a) => a.type === 'वृत्त्यनुप्रासः')).toBe(true);
    expect(res.some((a) => a.type === 'छेकानुप्रासः')).toBe(true);
  });

  it('converts numbers into Paninian Sanskrit forms via ankanam vamato gatih', () => {
    expect(numberToSanskrit(0).sanskritWord).toBe('शून्यम्');
    expect(numberToSanskrit(108).sanskritWord).toBe('अष्टोत्तरशतम्');
    expect(numberToSanskrit(2026).sanskritWord).toBe('षड्विंशत्युत्तरद्विसहस्रम्');
    expect(numberToSanskrit('१२').sanskritWord).toBe('द्वादश');
  });
});

describe('Extended 23 Taddhitas & Yangluk (2.4.74)', () => {
  it('supports 23 Taddhita pratyayas including comparison degrees, chvi, itach, and sati', () => {
    expect(TADDHITA_CATALOG).toHaveLength(23);
    expect(synthesizeTaddhitaForm('लघु', 'tarap').masculine).toBe('लघुतरः');
    expect(synthesizeTaddhitaForm('लघु', 'tamap').masculine).toBe('लघुतमः');
    expect(synthesizeTaddhitaForm('गुरु', 'iyasun').masculine).toBe('गरीयान्');
    expect(synthesizeTaddhitaForm('गुरु', 'ishthan').masculine).toBe('गरिष्ठः');
    expect(synthesizeTaddhitaForm('तारका', 'itach').masculine).toBe('तारकितः');
    expect(synthesizeTaddhitaForm('बाल', 'kan').masculine).toBe('बालकः');
    expect(synthesizeTaddhitaForm('दन्त', 'yat').masculine).toBe('दन्त्यः');
    expect(synthesizeTaddhitaForm('शुक्ल', 'chvi').derivedStem).toBe('शुक्ली');
    expect(synthesizeTaddhitaForm('अग्नि', 'sati').derivedStem).toBe('अग्निसात्');
    expect(synthesizeTaddhitaForm('राम', 'vati').derivedStem).toBe('रामवत्');
  });

  it('synthesizes यङ्लुक् (yangluk_kartari · 2.4.74) intensive Parasmaipada forms', () => {
    const bhu = synthesizeDhatuParadigm('भू', '01', 'P', 'yangluk_kartari');
    expect(bhu.lakaras[0]?.rows[0]?.[0]?.surface).toBe('बोभवीति');
    expect(bhu.lakaras[0]?.rows[0]?.[1]?.surface).toBe('बोभूतः');
    expect(bhu.lakaras[0]?.rows[0]?.[2]?.surface).toBe('बोभुवति');

    const path = synthesizeDhatuParadigm('पठ्', '01', 'P', 'yangluk_kartari');
    expect(path.lakaras[0]?.rows[0]?.[0]?.surface).toBe('पापठीति');
  });
});
