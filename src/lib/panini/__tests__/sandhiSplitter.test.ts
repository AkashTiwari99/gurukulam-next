import { describe, expect, it } from 'vitest';
import { getDailyPaniniQuiz, getSutraStructuralMeta, KARAKA_GUIDES } from '../paniniReferenceData';
import { joinSandhiWords, splitSandhiWord } from '../sandhiSplitter';

describe('sandhiSplitter & paniniReferenceData', () => {
  it('joins two words deterministically via ShastraGrammarEngine', () => {
    const res = joinSandhiWords('इति', 'अत्र');
    expect(res.joined).toBe('इत्यत्र');
    expect(res.sutraRef).toContain('6.1.77');
  });

  it('splits Sandhi words and ranks attested pairs first', () => {
    const attested = new Set(['तथा', 'एव', 'इति', 'अत्र', 'रामः', 'अयम्']);
    const tathaiva = splitSandhiWord('तथैव', (w) => attested.has(w));
    expect(tathaiva.some((c) => c.left === 'तथा' && c.right === 'एव' && c.attestedBoth)).toBe(true);

    const ityatra = splitSandhiWord('इत्यत्र', (w) => attested.has(w));
    expect(ityatra.some((c) => c.left === 'इति' && c.right === 'अत्र' && c.attestedBoth)).toBe(true);

    const ramoyam = splitSandhiWord('रामोऽयम्', (w) => attested.has(w));
    expect(ramoyam.some((c) => c.left === 'रामः' && c.right === 'अयम्' && c.attestedBoth)).toBe(true);

    const pratyekam = splitSandhiWord('प्रत्येकम्');
    expect(pratyekam[0]).toMatchObject({ left: 'प्रति', right: 'एकम्', attestedBoth: true });
    expect(pratyekam.some((c) => /^[\u093E-\u094D\u093D]/.test(c.right))).toBe(false);

    const vagishah = splitSandhiWord('वागीशः');
    expect(vagishah[0]).toMatchObject({ left: 'वाक्', right: 'ईशः', attestedBoth: true });

    const tathaivaDefault = splitSandhiWord('तथैव');
    expect(tathaivaDefault[0]).toMatchObject({ left: 'तथा', right: 'एव', attestedBoth: true });
  });

  it('provides structural metadata (Tripadi/Adhikara) and deterministic daily quiz', () => {
    expect(getSutraStructuralMeta('8.2.66').visibilityZone).toBe('TRIPADI');
    expect(getSutraStructuralMeta('6.4.24').visibilityZone).toBe('ABHIYA');
    expect(getSutraStructuralMeta('6.1.77').adhikaras.some((a) => a.headerSutraId === '6.1.72')).toBe(true);
    expect(KARAKA_GUIDES.length).toBe(8);

    const q1 = getDailyPaniniQuiz('2026-12-10');
    const q2 = getDailyPaniniQuiz('2026-12-10');
    expect(q1).toEqual(q2);
    expect(q1.length).toBe(3);
  });
});
