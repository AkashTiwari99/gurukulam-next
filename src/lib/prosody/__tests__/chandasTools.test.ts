import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ExtendedChandasCatalog } from '../extendedChandasCatalog';
import {
  computePatternEditDiff,
  getJatiLabel,
  identifyPatternName,
  normalizeChandasInput,
  pingalaMeruRow,
  pingalaNashta,
  pingalaPrastara,
  pingalaSankhya,
  pingalaUddishta,
} from '../chandasTools';

describe('chandasTools (edit-diff, Pingala combinatorics, multi-script input)', () => {
  it('computes exact Levenshtein edit-ops for core meter mismatches', () => {
    const exact = computePatternEditDiff('GGLGGLLGLGG', 'GGLGGLLGLGG');
    expect(exact.distance).toBe(0);
    expect(exact.similarity).toBe(1);

    const toggle = computePatternEditDiff('LGLGGLLGLGG', 'GGLGGLLGLGG');
    expect(toggle.distance).toBe(1);
    expect(toggle.ops[0]).toEqual({ kind: 'TOGGLE', pos: 1, actual: 'L', expected: 'G' });
    expect(toggle.summary).toContain('1: L→G');

    const del = computePatternEditDiff('GGGLGGLLGLGG', 'GGLGGLLGLGG');
    expect(del.distance).toBe(1);
    expect(del.ops.some((o) => o.kind === 'DELETE')).toBe(true);

    const ins = computePatternEditDiff('GGLGGLLGLG', 'GGLGGLLGLGG');
    expect(ins.distance).toBe(1);
    expect(ins.ops.some((o) => o.kind === 'INSERT')).toBe(true);
  });

  it('proves exact Pingala Saṅkhyā, Naṣṭa <-> Uddiṣṭa bijection, Prastāra, and Meru row', () => {
    for (let n = 1; n <= 8; n++) {
      const total = pingalaSankhya(n);
      expect(total).toBe(2 ** n);
      expect(pingalaNashta(n, 1)).toBe('G'.repeat(n));
      expect(pingalaNashta(n, total)).toBe('L'.repeat(n));

      for (let i = 1; i <= total; i++) {
        const pat = pingalaNashta(n, i);
        expect(pat).toHaveLength(n);
        expect(pingalaUddishta(pat)).toBe(i);
      }
    }

    // Meru row matches actual Laghu-count histogram of Prastāra(6)
    const rows = pingalaPrastara(6);
    expect(rows).toHaveLength(64);
    const meru = pingalaMeruRow(6);
    expect(meru.reduce((a, b) => a + b, 0)).toBe(64);
    const hist = new Array<number>(7).fill(0);
    for (const r of rows) {
      const laghus = [...r.pattern].filter((c) => c === 'L').length;
      hist[laghus] = (hist[laghus] ?? 0) + 1;
    }
    expect(meru).toEqual(hist);
  });

  it('normalizes Devanagari and auto-detected/explicit scholarly Roman schemes cleanly', () => {
    const dev = 'तपःस्वाध्यायनिरतं';
    const dRes = normalizeChandasInput(dev, 'auto');
    expect(dRes.wasConverted).toBe(false);
    expect(dRes.detectedScheme).toBe('devanagari');
    expect(dRes.devanagari).toBe(dev);

    const iast = normalizeChandasInput('dharmakṣetre kurukṣetre', 'auto');
    expect(iast.wasConverted).toBe(true);
    expect(iast.detectedScheme).toBe('iast');
    expect(iast.devanagari).toContain('धर्मक्षेत्रे');

    const hk = normalizeChandasInput('rAmaH gacchati', 'hk');
    expect(hk.wasConverted).toBe(true);
    expect(hk.detectedScheme).toBe('hk');
    expect(hk.devanagari).toContain('रामः');
  });

  it('identifies named Samavṛtta/Savaiyā meters and jāti labels from Pingala patterns', () => {
    const catalog = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'public', 'chandas-data', 'meters.json'), 'utf-8')
    ) as ExtendedChandasCatalog;

    expect(identifyPatternName('GGLLGG', catalog)?.sanskrit).toBe('तनूमध्या');
    expect(identifyPatternName('LGLGLGLG', catalog)?.primaryName).toBe('Pramanika');
    expect(identifyPatternName('GLL'.repeat(7) + 'GG', catalog)?.primaryName).toBe(
      'Mattagayanda Savaiya'
    );
    expect(identifyPatternName('GLLG', catalog)).toBeNull();
    expect(getJatiLabel(4, catalog)).toBe('प्रतिष्ठा');
    expect(getJatiLabel(19, catalog)).toBe('अतिधृतिः');
    expect(getJatiLabel(31, catalog)).toBe('दण्डकः');
  });
});
