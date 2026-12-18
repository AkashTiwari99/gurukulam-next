import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  analyzeUnknownSubantaForm,
  inferParadigmFromStem,
  synthesizeSubantaParadigm,
  type SubantaParadigmId,
} from '../paniniSubantaEngine';
import { type StudioShabdaBucket } from '../paniniStudioTypes';

let cachedShabdaBucket: StudioShabdaBucket | null = null;

function loadReferenceShabda(stem: string, linga: 'P' | 'S' | 'N'): ReadonlyArray<string> {
  if (!cachedShabdaBucket) {
    const filePath = path.resolve(process.cwd(), 'public', 'panini-data', 'shabda-forms.json');
    cachedShabdaBucket = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StudioShabdaBucket;
  }
  const rec = cachedShabdaBucket.stems.find((s) => s.w === stem && s.l === linga);
  if (!rec) throw new Error(`Missing reference record for ${stem} (${linga})`);
  const cells = rec.f.split(';');
  if (rec.o === 1) {
    // Reorder data2 sambodhana-first layout into standard 1..7 + Sambodhana
    return [
      ...cells.slice(0, 3),
      ...cells.slice(6, 24),
      ...cells.slice(3, 6),
    ];
  }
  return cells;
}

describe('Pāṇinian Subanta Synthesis & Reverse Analysis Machine', () => {
  it('synthesizes arbitrary unseen अकारान्त पुंल्लिङ्ग (रामवत्) words with exact णत्व & षत्व', () => {
    const akash = synthesizeSubantaParadigm('आकाश', 'a_p');
    expect(akash.cells[0]?.surface).toBe('आकाशः');
    expect(akash.cells[6]?.surface).toBe('आकाशेन'); // श् is palatal, no णत्व
    expect(akash.cells[17]?.surface).toBe('आकाशानाम्');
    expect(akash.cells[20]?.surface).toBe('आकाशेषु');

    const balaka = synthesizeSubantaParadigm('बालकः', 'a_p'); // strips casual visarga
    expect(balaka.stem).toBe('बालक');
    expect(balaka.cells[0]?.surface).toBe('बालकः');
    expect(balaka.cells[6]?.surface).toBe('बालकेन');
    expect(balaka.cells[7]?.surface).toBe('बालकाभ्याम्');
    expect(balaka.cells[11]?.surface).toBe('बालकेभ्यः');
    expect(balaka.cells[15]?.surface).toBe('बालकस्य');
    expect(balaka.cells[20]?.surface).toBe('बालकेषु');

    const prakalpa = synthesizeSubantaParadigm('प्रकल्प', 'a_p');
    expect(prakalpa.cells[6]?.surface).toBe('प्रकल्पेन'); // ल् blocks णत्व from प्र!
    expect(prakalpa.cells[6]?.steps.some((s) => s.sutras.includes('7.1.12'))).toBe(true);

    const pushpa = synthesizeSubantaParadigm('पुष्प', 'a_n');
    expect(pushpa.cells[2]?.surface).toBe('पुष्पाणि'); // ष् + प् (पवर्ग allowed by 8.4.2) -> णत्व
    expect(pushpa.cells[6]?.surface).toBe('पुष्पेण');

    const sanganaka = synthesizeSubantaParadigm('सङ्गणक', 'a_p');
    expect(sanganaka.cells[6]?.surface).toBe('सङ्गणकेन');
    expect(sanganaka.cells[20]?.surface).toBe('सङ्गणकेषु');
  });

  it('infers paradigm classes from raw Devanagari endings', () => {
    expect(inferParadigmFromStem('बालक')).toBe('a_p');
    expect(inferParadigmFromStem('बालकः')).toBe('a_p');
    expect(inferParadigmFromStem('गङ्गा')).toBe('aa_s');
    expect(inferParadigmFromStem('कवि')).toBe('i_p');
    expect(inferParadigmFromStem('लेखनी')).toBe('ii_s');
    expect(inferParadigmFromStem('भानु')).toBe('u_p');
    expect(inferParadigmFromStem('वधू')).toBe('uu_s');
    expect(inferParadigmFromStem('दातृ')).toBe('r_p_pitri');
    expect(inferParadigmFromStem('श्रीमत्')).toBe('matup_p');
    expect(inferParadigmFromStem('मरुत्')).toBe('t_p');
    expect(inferParadigmFromStem('आत्मन्')).toBe('an_p');
    expect(inferParadigmFromStem('मनस्')).toBe('as_n');
  });

  it('reverse-analyzes unknown inflected words not in static dictionary', () => {
    const hits1 = analyzeUnknownSubantaForm('सङ्गणकेभ्यः');
    expect(hits1.some((h) => h.stem === 'सङ्गणक' && h.paradigm.id === 'a_p' && h.vibhaktiIndex === 3 && h.vachanaIndex === 2)).toBe(true);

    const hits2 = analyzeUnknownSubantaForm('गङ्गायाम्');
    expect(hits2.some((h) => h.stem === 'गङ्गा' && h.paradigm.id === 'aa_s' && h.vibhaktiIndex === 6 && h.vachanaIndex === 0)).toBe(true);

    const hits3 = analyzeUnknownSubantaForm('लेखन्याः');
    expect(hits3.some((h) => h.stem === 'लेखनी' && h.paradigm.id === 'ii_s' && h.vachanaIndex === 0)).toBe(true);

    const hits4 = analyzeUnknownSubantaForm('श्रीमद्भ्याम्');
    expect(hits4.some((h) => h.stem === 'श्रीमत्' && h.paradigm.id === 'matup_p' && h.vachanaIndex === 1)).toBe(true);
  });

  const referenceCases: ReadonlyArray<{
    readonly stem: string;
    readonly linga: 'P' | 'S' | 'N';
    readonly paradigm: SubantaParadigmId;
  }> = [
    { stem: 'राम', linga: 'P', paradigm: 'a_p' },
    { stem: 'आकाश', linga: 'P', paradigm: 'a_p' },
    { stem: 'कृष्ण', linga: 'P', paradigm: 'a_p' },
    { stem: 'पुष्प', linga: 'N', paradigm: 'a_n' },
    { stem: 'फल', linga: 'N', paradigm: 'a_n' },
    { stem: 'रमा', linga: 'S', paradigm: 'aa_s' },
    { stem: 'हरि', linga: 'P', paradigm: 'i_p' },
    { stem: 'कवि', linga: 'P', paradigm: 'i_p' },
    { stem: 'मति', linga: 'S', paradigm: 'i_s' },
    { stem: 'वारि', linga: 'N', paradigm: 'i_n' },
    { stem: 'नदी', linga: 'S', paradigm: 'ii_s' },
    { stem: 'गुरु', linga: 'P', paradigm: 'u_p' },
    { stem: 'धेनु', linga: 'S', paradigm: 'u_s' },
    { stem: 'मधु', linga: 'N', paradigm: 'u_n' },
    { stem: 'वधू', linga: 'S', paradigm: 'uu_s' },
    { stem: 'पितृ', linga: 'P', paradigm: 'r_p_pitri' },
    { stem: 'दातृ', linga: 'P', paradigm: 'r_p_datri' },
    { stem: 'मातृ', linga: 'S', paradigm: 'r_s_matri' },
    { stem: 'मरुत्', linga: 'P', paradigm: 't_p' },
    { stem: 'सुहृद्', linga: 'P', paradigm: 't_p' },
    { stem: 'भगवत्', linga: 'P', paradigm: 'matup_p' },
    { stem: 'आत्मन्', linga: 'P', paradigm: 'an_p' },
    { stem: 'मनस्', linga: 'N', paradigm: 'as_n' },
  ];

  it.each(referenceCases)(
    'matches all 24 attested cells in raw shabda reference for $stem ($linga / $paradigm)',
    ({ stem, linga, paradigm }) => {
      const expected = loadReferenceShabda(stem, linga);
      const generated = synthesizeSubantaParadigm(stem, paradigm);
      const actual = generated.cells.map((c) => c.surface);
      expect(actual).toEqual(expected);
    },
  );
});
