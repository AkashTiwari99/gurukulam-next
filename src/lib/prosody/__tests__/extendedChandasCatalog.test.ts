import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildGanaSpans,
  classifyVedicSyllableTotal,
  findExtendedMeterMetadata,
  matchExtendedChandas,
  setExtendedChandasCatalog,
  toDevanagariNumeral,
  type ExtendedChandasCatalog,
} from '../extendedChandasCatalog';
import {
  scanShikshaSyllables,
  SHASTRA_ARDHASAMAVRITTA_CATALOG,
  SHASTRA_SAMAVRITTA_CATALOG,
} from '../ShastraDrivenProsodyEngine';

const CATALOG_PATH = path.join(process.cwd(), 'public', 'chandas-data', 'meters.json');

function loadFixture(): ExtendedChandasCatalog {
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8')) as ExtendedChandasCatalog;
}

describe('extendedChandasCatalog (Phase 1 clean-room shard)', () => {
  afterEach(() => {
    setExtendedChandasCatalog(null);
  });

  it('verifies SHA-256 integrity, counts, zero collisions, and inline core parity', () => {
    const catalog = loadFixture();
    const { sha256, ...body } = catalog;
    const recomputed = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    expect(recomputed).toBe(sha256);

    expect(catalog.counts.samavritta).toBe(79);
    expect(catalog.counts.ardhasamavritta).toBe(10);
    expect(catalog.counts.vishamavritta).toBe(3);
    expect(catalog.counts.matravritta).toBe(7);
    expect(catalog.counts.jatis).toBe(27);
    expect(catalog.counts.vedic).toBe(14);
    expect(catalog.counts.vedicSubtypes).toBe(4);
    expect(catalog.counts.bhashaMatra).toBe(8);
    expect(catalog.counts.savaiya).toBe(4);
    expect(catalog.counts.aksharaBridges).toBe(1);

    // Every Samavṛtta key equals entry.pattern and matches length
    for (const [key, entry] of Object.entries(catalog.samavrittaByPattern)) {
      expect(key).toBe(entry.pattern);
      expect(entry.pattern).toMatch(/^[LG]+$/);
      expect(entry.pattern).toHaveLength(entry.syllablesPerPada);
      expect(entry.source.length).toBeGreaterThan(0);
    }

    // Inline core parity (39 Samavṛtta + 7 Ardhasamavṛtta)
    for (const core of SHASTRA_SAMAVRITTA_CATALOG) {
      const hit = catalog.samavrittaByPattern[core.pattern];
      expect(hit?.primaryName, core.name).toBe(core.name);
      expect(hit?.core, core.name).toBe(true);
    }
    for (const core of SHASTRA_ARDHASAMAVRITTA_CATALOG) {
      const hit = catalog.ardhasamavrittaByPattern[`${core.oddPattern}|${core.evenPattern}`];
      expect(hit?.primaryName, core.name).toBe(core.name);
      expect(hit?.core, core.name).toBe(true);
    }

    // Verified alias records
    const narkutakaEntry = Object.values(catalog.samavrittaByPattern).find(
      (e) => e.primaryName === 'Narkutaka'
    );
    expect(narkutakaEntry?.aliases.some((a) => a.name === 'Kokilaka')).toBe(true);
    expect(
      catalog.samavrittaByPattern['GLLGGGLLGG']?.aliases.some((a) => a.name === 'Champakamala')
    ).toBe(true);
    expect(
      catalog.samavrittaByPattern['LLLLLLLLLLLLLLG']?.aliases.some(
        (a) => a.name === 'Manigunanikara'
      )
    ).toBe(true);
  });

  it('matches extended Samavṛtta, Ardhasamavṛtta, Viṣamavṛtta, and Mātrāvṛtta with pādānta-guru and strict exactness', () => {
    const catalog = loadFixture();
    setExtendedChandasCatalog(catalog);

    // Samavṛtta: Vaishvadevi (ममयय = GGGGGGLGGLGG)
    const vaishvadevi = 'GGGGGGLGGLGG';
    const vMatch = matchExtendedChandas([vaishvadevi, vaishvadevi, vaishvadevi, vaishvadevi]);
    expect(vMatch?.category).toBe('samavritta');
    expect(vMatch?.primaryName).toBe('Vaishvadevi');
    expect(vMatch?.yati).toEqual([5]);

    // Pādānta-guru L -> G on terminal syllable still matches exact
    const vaishvadeviPadanta = `${vaishvadevi.slice(0, -1)}L`;
    expect(
      matchExtendedChandas([vaishvadevi, vaishvadeviPadanta, vaishvadevi, vaishvadevi])
        ?.primaryName
    ).toBe('Vaishvadevi');

    // Strict exact-match: 1 internal flip MUST return null (no fuzzy pollution)
    const corrupted = `L${vaishvadevi.slice(1)}`;
    expect(matchExtendedChandas([corrupted, corrupted, corrupted, corrupted])).toBeNull();

    // Ardhasamavṛtta: Upachitraka (odd: सससलग = LLGLLGLLGLG, even: भभभगग = GLLGLLGLLGG)
    const upa = matchExtendedChandas([
      'LLGLLGLLGLG',
      'GLLGLLGLLGG',
      'LLGLLGLLGLG',
      'GLLGLLGLLGG',
    ]);
    expect(upa?.category).toBe('ardhasamavritta');
    expect(upa?.primaryName).toBe('Upachitraka');

    // Viṣamavṛtta: Udgata (सजसल / नसजग / भनजलग / सजसजग)
    const udgataSpec = catalog.vishamavritta.find((v) => v.primaryName === 'Udgata')!;
    const udgata = matchExtendedChandas(udgataSpec.patterns);
    expect(udgata?.category).toBe('vishamavritta');
    expect(udgata?.primaryName).toBe('Udgata');
    // Pādānta-guru L->G still matches exact on Udgata pada 1 (ends in L)
    const udgataPadanta = [...udgataSpec.patterns];
    udgataPadanta[0] = `${udgataPadanta[0]!.slice(0, -1)}G`;
    expect(matchExtendedChandas(udgataPadanta)).toBeNull();
    const udgataWithFinalL = [...udgataSpec.patterns];
    udgataWithFinalL[1] = `${udgataWithFinalL[1]!.slice(0, -1)}L`;
    expect(matchExtendedChandas(udgataWithFinalL)?.primaryName).toBe('Udgata');

    // Mātrāvṛtta: Giti [12, 18, 12, 18]
    const giti = matchExtendedChandas([
      'GGGGGG', // 12
      'GGGGGGGGG', // 18
      'GGGGGG', // 12
      'GGGGGGGGG', // 18
    ]);
    expect(giti?.category).toBe('matravritta');
    expect(giti?.primaryName).toBe('Giti');
  });

  it('builds exact gaṇa spans and Devanagari numerals and resolves alias metadata', () => {
    expect(toDevanagariNumeral(19)).toBe('१९');
    expect(buildGanaSpans('मसजसततग', 19)).toEqual([
      { label: 'म', span: 3 },
      { label: 'स', span: 3 },
      { label: 'ज', span: 3 },
      { label: 'स', span: 3 },
      { label: 'त', span: 3 },
      { label: 'त', span: 3 },
      { label: 'ग', span: 1 },
    ]);

    const catalog = loadFixture();
    const meta = findExtendedMeterMetadata('Champakamala', catalog);
    expect(meta?.primaryName).toBe('Rukmavati');
    expect(findExtendedMeterMetadata('Kokilaka', catalog)?.primaryName).toBe('Narkutaka');
  });

  it('classifies Vedic meters (incl. atichandas & subtypes), Savaiyā, Kavitta, and Bhāṣā Mātrā bridges with end-cadence guards', () => {
    const catalog = loadFixture();
    setExtendedChandasCatalog(catalog);

    // Vedic core + upabhedas + atichandas caveat
    expect(classifyVedicSyllableTotal(24, catalog)?.label).toBe('Gayatri');
    expect(classifyVedicSyllableTotal(23, catalog)?.labelSanskrit).toBe('निचृत् गायत्री');
    expect(classifyVedicSyllableTotal(25, catalog)?.labelSanskrit).toBe('भुरिक् गायत्री');
    expect(classifyVedicSyllableTotal(42, catalog)?.label).toBe('Virat Trishtubh');
    expect(classifyVedicSyllableTotal(50, catalog)?.label).toBe('Svarat Jagati');
    const ati = classifyVedicSyllableTotal(52, catalog);
    expect(ati?.meter.atichandas).toBe(true);
    expect(ati?.recitationCaveat).toBeTruthy();

    // Savaiyā exact pattern matching (Mattagayanda = 7 bha + 2 ga = 23 syl)
    const mattagayanda = 'GLL'.repeat(7) + 'GG';
    const savMatch = matchExtendedChandas([mattagayanda, mattagayanda, mattagayanda, mattagayanda]);
    expect(savMatch?.category).toBe('savaiya');
    expect(savMatch?.primaryName).toBe('Mattagayanda Savaiya');

    // Akṣara bridge: Manaharana Ghanakshari (Kavitta) = 31 akṣaras ending G
    const kavitta = 'L'.repeat(30) + 'G';
    const kavMatch = matchExtendedChandas([kavitta, kavitta, kavitta, kavitta]);
    expect(kavMatch?.category).toBe('akshara_bridge');
    expect(kavMatch?.primaryName).toContain('Manaharana');
    expect(matchExtendedChandas(['L'.repeat(31), 'L'.repeat(31), 'L'.repeat(31), 'L'.repeat(31)])).toBeNull();

    // Dohā [13, 11, 13, 11] with even charaṇa ending GL
    const doha13 = 'GGGGGG' + 'L'; // 13
    const doha11 = 'GGGG' + 'GL'; // 11 ending GL
    expect(matchExtendedChandas([doha13, doha11, doha13, doha11])?.primaryName).toBe('Doha');
    // Negative: even charaṇa ending LG fails Dohā's GL cadence rule
    const dohaBadEven = 'GGGGLG'; // 11 ending LG
    expect(matchExtendedChandas([doha13, dohaBadEven, doha13, dohaBadEven])).toBeNull();

    // Soraṭhā [11, 13, 11, 13] with odd charaṇa ending GL
    expect(matchExtendedChandas([doha11, doha13, doha11, doha13])?.primaryName).toBe('Soratha');

    // Caupāī [16, 16, 16, 16] forbidding GL and LGL endings
    // Note: GGGGGGGG is Vidyunmala (Samavṛtta takes strict priority over Bhāṣā Mātrā)
    expect(matchExtendedChandas(['GGGGGGGG', 'GGGGGGGG', 'GGGGGGGG', 'GGGGGGGG'])?.primaryName).toBe('Vidyunmala');
    const chaupaiGood = 'GGGGGLLGG'; // 5*2 + 2 + 4 = 16 mātrās ending GG
    expect(matchExtendedChandas([chaupaiGood, chaupaiGood, chaupaiGood, chaupaiGood])?.primaryName).toBe('Chaupai');
    const chaupaiBad = 'GGGGGG' + 'L' + 'GL'; // 16? 12+1+2+1=16 ending LGL
    expect(matchExtendedChandas([chaupaiBad, chaupaiBad, chaupaiBad, chaupaiBad])).toBeNull();

    // Barvai [12, 7, 12, 7] ending L
    const barvai12 = 'GGGGG' + 'LL'; // 12 ending L
    const barvai7 = 'GGG' + 'L'; // 7 ending L
    expect(matchExtendedChandas([barvai12, barvai7, barvai12, barvai7])?.primaryName).toBe('Barvai');

    // Real attested Hindi fixtures through scanShikshaSyllables -> matchExtendedChandas
    const scanPat = (line: string) =>
      scanShikshaSyllables(line)
        .syllables.map((s) => s.weight)
        .join('');
    const tulsidasDoha = [
      'श्रीगुरु चरन सरोज रज',
      'निज मनु मुकुरु सुधारि',
      'बरनउँ रघुबर बिमल जसु',
      'जो दायकु फल चारि',
    ].map(scanPat);
    expect(matchExtendedChandas(tulsidasDoha)?.primaryName).toBe('Doha');

    const tulsidasSoratha = [
      'जो सुमिरत सिधि होइ',
      'गननायक करिबर बदन',
      'करउ अनुग्रह सोइ',
      'बुद्धि रासि सुभ गुन सदन',
    ].map(scanPat);
    expect(matchExtendedChandas(tulsidasSoratha)?.primaryName).toBe('Soratha');
  });
});
