import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DHATU_GANA_CURRICULUM,
  normalizeDhatuRoot,
  synthesizeDhatuParadigm,
} from '@/lib/panini/paniniDhatuEngine';

interface ShuddhaJson {
  readonly kartari: Record<string, ReadonlyArray<string>>;
  readonly kartariA: Record<string, ReadonlyArray<string>>;
}

interface VoiceJson {
  readonly p: Record<string, ReadonlyArray<string>>;
  readonly a: Record<string, ReadonlyArray<string>>;
}

const DATA_DIR = path.join(process.cwd(), 'public', 'panini-data');

function readJson<T>(fileName: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, fileName), 'utf8')) as T;
}

describe('paniniDhatuEngine', () => {
  it('provides a complete 10-Gana curriculum with valid sutras and sample roots', () => {
    expect(DHATU_GANA_CURRICULUM).toHaveLength(10);
    const codes = DHATU_GANA_CURRICULUM.map((g) => g.code);
    expect(codes).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);

    for (const gana of DHATU_GANA_CURRICULUM) {
      expect(gana.sutraId).toMatch(/^\d\.\d\.\d+$/);
      expect(gana.sampleRoots.length).toBeGreaterThanOrEqual(2);
      for (const sample of gana.sampleRoots) {
        const out = synthesizeDhatuParadigm(sample.root, gana.code, sample.pada, 'kartari');
        expect(out.lakaras).toHaveLength(5);
        expect(out.krdantas.length).toBeGreaterThanOrEqual(5);
        expect(out.lakaras[0].rows[0][0].surface.length).toBeGreaterThan(0);
      }
    }
  });

  it('normalizes Devanagari and SLP1/IAST input into clean halanta roots', () => {
    expect(normalizeDhatuRoot('पठ्')).toBe('पठ्');
    expect(normalizeDhatuRoot('पठ')).toBe('पठ्');
    expect(normalizeDhatuRoot('paṭh')).toBe('पठ्');
    expect(normalizeDhatuRoot('BU')).toBe('भू');
  });

  it('synthesizes Bhvadi (01), Tudadi (06), and Curadi (10) Kartari forms matching Vidyut reference data', () => {
    const shuddha = readJson<ShuddhaJson>('dhatu-shuddha.json');

    const pathOut = synthesizeDhatuParadigm('पठ्', '01', 'P', 'kartari');
    const latRefPath = shuddha.kartari['01.0381']?.[0]?.split(';') ?? [];
    const flatPath = pathOut.lakaras[0].rows.flat().map((c) => c.surface);
    expect(flatPath).toEqual(latRefPath);

    // Check Lrt, Lot, Lang, Vidhiling Prathama Ekavacana against shuddha.kartari indices
    const splitAlt = (s: string | undefined) => (s ?? '').split(';')[0]?.split(',') ?? [];
    expect(splitAlt(shuddha.kartari['01.0381']?.[4])).toContain(pathOut.lakaras[1].rows[0][0].surface); // लोट् पठतु
    expect(splitAlt(shuddha.kartari['01.0381']?.[5])).toContain(pathOut.lakaras[2].rows[0][0].surface); // लङ् अपठत्
    expect(splitAlt(shuddha.kartari['01.0381']?.[6])).toContain(pathOut.lakaras[3].rows[0][0].surface); // विधिलिङ् पठेत्
    expect(splitAlt(shuddha.kartari['01.0381']?.[3])).toContain(pathOut.lakaras[4].rows[0][0].surface); // लृट् पठिष्यति

    const bhuOut = synthesizeDhatuParadigm('भू', '01', 'P', 'kartari');
    expect(bhuOut.lakaras[0].rows.flat().map((c) => c.surface)).toEqual(
      shuddha.kartari['01.0001'][0].split(';'),
    );

    const likhOut = synthesizeDhatuParadigm('लिख्', '06', 'P', 'kartari');
    expect(likhOut.lakaras[0].rows.flat().map((c) => c.surface)).toEqual(
      shuddha.kartari['06.0092'][0].split(';'),
    );

    const curOut = synthesizeDhatuParadigm('चुर्', '10', 'P', 'kartari');
    expect(curOut.lakaras[0].rows.flat().map((c) => c.surface)).toEqual(
      shuddha.kartari['10.0001'][0].split(';'),
    );
  });

  it('handles Karmani (1.3.13 + यक् 3.1.67) and Nic Causative (3.1.26) against reference shards', () => {
    const karmani = readJson<VoiceJson>('dhatu-karmani.json');
    const nich = readJson<VoiceJson>('dhatu-nich-kartari.json');

    const pathKarmani = synthesizeDhatuParadigm('पठ्', '01', 'A', 'karmani');
    expect(pathKarmani.pada).toBe('A');
    expect(pathKarmani.lakaras[0].rows[0][0].surface).toBe('पठ्यते');
    expect(karmani.a['01.0381']?.[0]?.split(';')[0]?.split(',')).toContain(
      pathKarmani.lakaras[0].rows[0][0].surface,
    );

    const bhuKarmani = synthesizeDhatuParadigm('भू', '01', 'A', 'karmani');
    expect(bhuKarmani.lakaras[0].rows[0][0].surface).toBe('भूयते');

    const pathNich = synthesizeDhatuParadigm('पठ्', '01', 'P', 'nich_kartari');
    expect(pathNich.lakaras[0].rows[0][0].surface).toBe('पाठयति');
    expect(nich.p['01.0381']?.[0]?.split(';')[0]?.split(',')).toContain(
      pathNich.lakaras[0].rows[0][0].surface,
    );
  });

  it('applies आट् augment (6.4.72) on vowel-initial roots and णत्व (8.4.2)', () => {
    const iksh = synthesizeDhatuParadigm('ईक्ष्', '01', 'A', 'kartari');
    expect(iksh.lakaras[2].rows[0][0].surface).toBe('ऐक्षत'); // लङ् आट् + ईक्ष्

    const kri = synthesizeDhatuParadigm('क्री', '09', 'P', 'kartari');
    expect(kri.lakaras[0].rows[0][0].surface).toBe('क्रीणाति');

    const cur = synthesizeDhatuParadigm('चुर्', '10', 'P', 'kartari');
    expect(cur.lakaras[1].rows[2][0].surface).toBe('चोरयाणि'); // णत्व across r->y->aa->n

    // Step-by-step prakriya populated on every synthesized cell
    const steps = kri.lakaras[0].rows[0][0].steps;
    expect(steps.some((s) => s.sutras.includes('3.1.81'))).toBe(true);
    expect(steps.some((s) => s.sutras.includes('8.4.2'))).toBe(true);

    const jna = synthesizeDhatuParadigm('ज्ञा', '09', 'P', 'kartari');
    expect(jna.lakaras[0].rows[0][0].surface).toBe('जानाति');

    // Verify clean Devanagari vowel-joining in Kartari and Nich Krdantas (zero virama+vowel or doubled-y)
    const khelKartari = synthesizeDhatuParadigm('खेल', '01', 'P', 'kartari');
    expect(khelKartari.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('खेलितुम्');
    expect(khelKartari.krdantas.find((k) => k.pratyaya === 'तव्यत्')?.form).toBe('खेलितव्यः, खेलितव्या');

    const khelNich = synthesizeDhatuParadigm('खेल', '01', 'P', 'nich_kartari');
    expect(khelNich.krdantas.map((k) => k.form)).toEqual([
      'खेलयितुम्',
      'खेलयित्वा',
      'प्रखेलय्य',
      'खेलयितव्यः, खेलयितव्या',
      'खेलयनीयः, खेलयनीया',
      'खेलितः',
      'खेलयन्',
    ]);

    // Fundamental Pāṇinian सेट्/अनिट् + गुण/अयादि + तुक् checks across vowel & anit roots
    const bhu = synthesizeDhatuParadigm('भू', '01', 'P', 'kartari');
    expect(bhu.krdantas.map((k) => k.form)).toEqual([
      'भवितुम्',
      'भूत्वा',
      'प्रभूय',
      'भवितव्यः, भवितव्या',
      'भवनीयः, भवनीया',
      'भूतः',
      'भवन्',
    ]);
    expect(bhu.lakaras[4].rows[0][0].surface).toBe('भविष्यति');

    const ni = synthesizeDhatuParadigm('नी', '01', 'P', 'kartari');
    expect(ni.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('नेतुम्');
    expect(ni.krdantas.find((k) => k.pratyaya.startsWith('ल्यप्'))?.form).toBe('प्रणीय');
    expect(ni.lakaras[4].rows[0][0].surface).toBe('नेष्यति');

    const ji = synthesizeDhatuParadigm('जि', '01', 'P', 'kartari');
    expect(ji.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('जेतुम्');
    expect(ji.krdantas.find((k) => k.pratyaya.startsWith('ल्यप्'))?.form).toBe('प्रजित्य');

    const stha = synthesizeDhatuParadigm('स्था', '01', 'P', 'kartari');
    expect(stha.lakaras[0].rows[0][0].surface).toBe('तिष्ठति');
    expect(stha.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('स्थातुम्');
    expect(stha.krdantas.find((k) => k.pratyaya.startsWith('क्त्वा'))?.form).toBe('स्थित्वा');

    const gam = synthesizeDhatuParadigm('गम्', '01', 'P', 'kartari');
    expect(gam.lakaras[0].rows[0][0].surface).toBe('गच्छति');
    expect(gam.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('गन्तुम्');
    expect(gam.lakaras[4].rows[0][0].surface).toBe('गमिष्यति');

    // Tanādi (08): कृ (करोति/कुरुतः/कुर्वन्ति/करोषि/कुरुथ/कुर्वः/कुर्मः/कुर्यात्/कुर्वन्) + तन्
    const kriTan = synthesizeDhatuParadigm('कृ', '08', 'P', 'kartari');
    expect(kriTan.lakaras[0].rows.flat().map((c) => c.surface)).toEqual([
      'करोति',
      'कुरुतः',
      'कुर्वन्ति',
      'करोषि',
      'कुरुथः',
      'कुरुथ',
      'करोमि',
      'कुर्वः',
      'कुर्मः',
    ]);
    expect(kriTan.lakaras[1].rows.flat().map((c) => c.surface)).toEqual([
      'करोतु',
      'कुरुताम्',
      'कुर्वन्तु',
      'कुरु',
      'कुरुतम्',
      'कुरुत',
      'करवाणि',
      'करवाव',
      'करवाम',
    ]);
    expect(kriTan.lakaras[2].rows[0].map((c) => c.surface)).toEqual(['अकरोत्', 'अकुरुताम्', 'अकुर्वन्']);
    expect(kriTan.lakaras[3].rows[0].map((c) => c.surface)).toEqual(['कुर्यात्', 'कुर्याताम्', 'कुर्युः']);
    expect(kriTan.krdantas.find((k) => k.pratyaya.startsWith('तुमुन्'))?.form).toBe('कर्तुम्');
    expect(kriTan.krdantas.find((k) => k.pratyaya.startsWith('शतृ'))?.form).toBe('कुर्वन्');

    const tan = synthesizeDhatuParadigm('तन्', '08', 'P', 'kartari');
    expect(tan.lakaras[0].rows[0].map((c) => c.surface)).toEqual(['तनोति', 'तनुतः', 'तन्वन्ति']);
    expect(tan.lakaras[0].rows[1][0].surface).toBe('तनोषि');
    expect(tan.lakaras[1].rows[2][0].surface).toBe('तनवानि');
  });
});
