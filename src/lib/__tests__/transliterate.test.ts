import { describe, expect, it } from 'vitest';

import {
  SUPPORTED_SCRIPTS,
  romanSchemeToDevanagari,
  transliterate,
} from '@/lib/transliterate';

describe('transliterate multi-script engine', () => {
  const samples = [
    'वृद्धिरादैच्',
    'इको यणचि',
    'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः',
    'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्',
    'अग्निमीळे पुरोहितम्',
  ];

  it('supports all 13 primary, scholarly, and Indic scripts', () => {
    const ids = SUPPORTED_SCRIPTS.map((s) => s.id);
    expect(ids).toContain('slp1');
    expect(ids).toContain('hk');
    expect(ids).toContain('itrans');
    expect(ids).toContain('grantha');
    expect(ids).toContain('sharada');
    expect(ids).toHaveLength(13);
  });

  it('losslessly round-trips Devanagari -> SLP1 -> Devanagari (NFC)', () => {
    for (const s of samples) {
      const slp1 = transliterate(s, 'slp1');
      const back = romanSchemeToDevanagari(slp1, 'slp1');
      expect(back).toBe(s.normalize('NFC'));
    }
  });

  it('losslessly round-trips Devanagari -> HK -> Devanagari (NFC)', () => {
    for (const s of samples) {
      const hk = transliterate(s, 'hk');
      const back = romanSchemeToDevanagari(hk, 'hk');
      expect(back).toBe(s.normalize('NFC'));
    }
  });

  it('losslessly round-trips Devanagari -> ITRANS -> Devanagari (NFC)', () => {
    for (const s of samples) {
      const itrans = transliterate(s, 'itrans');
      const back = romanSchemeToDevanagari(itrans, 'itrans');
      expect(back).toBe(s.normalize('NFC'));
    }
  });

  it('losslessly round-trips Devanagari -> IAST -> Devanagari (NFC)', () => {
    for (const s of samples) {
      const iast = transliterate(s, 'iast');
      const back = romanSchemeToDevanagari(iast, 'iast');
      expect(back).toBe(s.normalize('NFC'));
    }
  });

  it('produces valid Grantha and Sharada Unicode code points', () => {
    const grantha = transliterate('धर्मः', 'grantha');
    const sharada = transliterate('धर्मः', 'sharada');
    expect(grantha.codePointAt(0)).toBeGreaterThanOrEqual(0x11300);
    expect(sharada.codePointAt(0)).toBeGreaterThanOrEqual(0x11180);
  });

  it('keeps dandas unshifted in Indic scripts', () => {
    const te = transliterate('धर्मः। सत्यम्॥', 'telugu');
    expect(te).toContain('।');
    expect(te).toContain('॥');
  });
});
