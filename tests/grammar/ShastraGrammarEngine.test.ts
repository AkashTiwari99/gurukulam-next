import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ACH_SVARA,
  ASH,
  HASH,
  IN_PRATYAHARA,
  JASH,
  JHAL,
  JHAY,
  KHAR,
  NGAM,
} from '@/lib/grammar/devanagariPhonology';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';
import { hydrateExtendedFromShards } from '@/lib/panini/paniniKnowledgeLink';
import type { PaniniDataManifest } from '@/lib/panini/paniniStudioTypes';
import { resolvePratyahara } from '@/lib/panini/pratyaharaEngine';

const engine = new ShastraGrammarEngine();

beforeAll(() => {
  const studioDir = path.resolve(process.cwd(), 'public/panini-data');
  const manifest = JSON.parse(fs.readFileSync(path.join(studioDir, 'manifest.json'), 'utf-8')) as PaniniDataManifest;
  const refRaw: unknown = JSON.parse(fs.readFileSync(path.join(studioDir, 'studio-reference.json'), 'utf-8'));
  const padantaBuckets = Object.keys(manifest.shards)
    .filter((k) => /^padanta-b\d+\.json$/.test(k))
    .map((rel) => JSON.parse(fs.readFileSync(path.join(studioDir, rel), 'utf-8')) as unknown);
  hydrateExtendedFromShards(refRaw, padantaBuckets);
});

describe('ShastraGrammarEngine — पाणिनीय नियम एवं False-Positive रक्षक', () => {
  it('अच्-सन्धि: सवर्णदीर्घ, गुण, वृद्धि, यण्, पूर्वरूप, पररूप, अयादि पकड़ता है', () => {
    expect(engine.auditVerse('t1', 'राम अत्र').defects.some((d) => d.ruleId === 'AC_SAVARNA_DIRGHA')).toBe(true);
    expect(engine.auditVerse('t2', 'इति अत्र').defects.some((d) => d.ruleId === 'AC_YAN')).toBe(true);
    expect(engine.auditVerse('t3', 'हरे अव').defects.some((d) => d.ruleId === 'AC_PURVARUPA')).toBe(true);
    expect(engine.auditVerse('t4', 'प्र एजते').defects.some((d) => d.ruleId === 'AC_PARARUPA')).toBe(true);
    expect(engine.auditVerse('t5', 'तस्मै इदम्').defects.some((d) => d.ruleId === 'AC_AYADI')).toBe(true);
  });

  it('विसर्ग-सन्धि: सः लोप (6.1.132), उत्व (6.1.114), लोप (8.3.17), रत्व (8.2.66), सत्व (8.3.34)', () => {
    expect(engine.auditVerse('v1', 'सः गच्छति').defects.some((d) => d.ruleId === 'VISARGA_SAH_LOPAH')).toBe(true);
    expect(engine.auditVerse('v2', 'रामः गच्छति').defects.some((d) => d.ruleId === 'VISARGA_UTVA')).toBe(true);
    expect(engine.auditVerse('v3', 'देवाः गच्छन्ति').defects.some((d) => d.ruleId === 'VISARGA_LOPA')).toBe(true);
    expect(engine.auditVerse('v4', 'मुनिः अयम्').defects.some((d) => d.ruleId === 'VISARGA_RATVA')).toBe(true);
    expect(
      engine
        .auditVerse('v5', 'रामः च')
        .defects.some((d) => d.ruleId === 'VISARGA_SATVA' && d.severity === 'WARNING')
    ).toBe(true);
  });

  it('हल्-सन्धि: तोर्लि (8.4.60), श्चुत्व (8.4.40), ष्टुत्व (8.4.41), ङमुडागम (8.3.32), छत्व (8.4.63), जश्त्व/चर्त्व', () => {
    expect(engine.auditVerse('h1', 'तत् लयः').defects.some((d) => d.ruleId === 'HAL_TORLI')).toBe(true);
    expect(
      engine
        .auditVerse('h2', 'सत् चित्')
        .defects.some((d) => d.ruleId === 'HAL_SHCHUTVA' && d.severity === 'WARNING')
    ).toBe(true);
    expect(engine.auditVerse('h3', 'तत् टीका').defects.some((d) => d.ruleId === 'HAL_SHTUTVA')).toBe(true);
    expect(engine.auditVerse('h4', 'तस्मिन् इति').defects.some((d) => d.ruleId === 'HAL_NGAMUDAGAMA')).toBe(true);
    expect(engine.auditVerse('h5', 'तत् शिवः').defects.some((d) => d.ruleId === 'HAL_CHHATVA_OPT')).toBe(true);
    expect(engine.auditVerse('h6', 'वाक् ईशः').defects.some((d) => d.ruleId === 'HAL_JASHTVA')).toBe(true);
    expect(engine.auditVerse('h7', 'सद् कारः').defects.some((d) => d.ruleId === 'HAL_CHARTVA')).toBe(true);
    expect(engine.auditVerse('h8', 'हरिम् वन्दे').defects.some((d) => d.ruleId === 'HAL_MO_ANUSVARA')).toBe(true);
  });

  it('समानपद णत्व (8.4.1) एवं षत्व (8.3.59), तथा पदान्त न् पर णत्व निषेध (8.4.37)', () => {
    expect(engine.auditVerse('n1', 'रामेन').defects.some((d) => d.ruleId === 'INTRA_NATVA')).toBe(true);
    expect(engine.auditVerse('n2', 'रामान्').defects.some((d) => d.ruleId === 'INTRA_NATVA')).toBe(false);
    expect(engine.auditVerse('n3', 'नदीसु').defects.some((d) => d.ruleId === 'INTRA_SHATVA')).toBe(true);
    expect(engine.auditVerse('n4', 'करिस्यति').defects.some((d) => d.ruleId === 'INTRA_SHATVA')).toBe(true);
  });

  it('कारक व कृदन्त संकेत: क्त्वा/ल्यप् (7.1.37) एवं सहयुक्तेऽप्रधाने (2.3.19)', () => {
    const ktvaDefects = engine.auditVerse('k1', 'प्रणमित्वा').defects;
    expect(ktvaDefects.some((d) => d.ruleId === 'MORPH_KTVA_LYAP' && d.severity === 'ARSHA_NOTE')).toBe(true);
    expect(engine.auditVerse('k2', 'रामस्य सह').defects.some((d) => d.ruleId === 'KARAKA_SAHA_TRITIYA')).toBe(true);
  });

  it('False-Positive रक्षक: प्रगृह्य (6.1.125), शाकल्य/विसर्ग-लोप विवृति (8.3.19) तथा पादान्त सन्धि-अभाव शुद्ध मानता है', () => {
    expect(engine.auditVerse('fp1', 'हरी एतौ').defects).toHaveLength(0);
    expect(engine.auditVerse('fp2', 'विष्णू इमौ').defects).toHaveLength(0);
    expect(engine.auditVerse('fp3', 'देवा अपि').defects).toHaveLength(0);
    expect(engine.auditVerse('fp4', 'राम इति').defects).toHaveLength(0);
    expect(engine.auditVerse('fp5', 'धर्मक्षेत्रे कुरुक्षेत्रे।\nअत्र शूराः').defects).toHaveLength(0);
  });

  it('Phase 2 प्रतिगमन परीक्षण: णत्व/षत्व/क्त्वा अपवाद एवं 8-अक्षर अनुष्टुप् अर्धाली पादान्त सन्धि-मुक्ति', () => {
    // 1. त्रिपादी 8.3.24 (झलि) एवं समास उत्तरपद पर INTRA_NATVA = 0
    for (const word of ['कुर्वन्ति', 'रमन्ते', 'भ्रान्त', 'रघुनन्दन', 'रामनाम']) {
      expect(
        engine.auditVerse(`natva-fp-${word}`, word).defects.some((d) => d.ruleId === 'INTRA_NATVA')
      ).toBe(false);
    }

    // 2. मध्य-शब्द स+उ पर INTRA_SHATVA = 0
    for (const word of ['कुसुम', 'रविसुतः', 'मुनिसुख']) {
      expect(
        engine.auditVerse(`shatva-fp-${word}`, word).defects.some((d) => d.ruleId === 'INTRA_SHATVA')
      ).toBe(false);
    }

    // 3. अनुपसर्ग क्त्वा एवं -त्व संज्ञा पर MORPH_KTVA_LYAP = 0
    for (const word of ['विदित्वा', 'सुप्त्वा', 'प्रीत्वा', 'प्रभुत्वा']) {
      expect(
        engine.auditVerse(`ktva-fp-${word}`, word).defects.some((d) => d.ruleId === 'MORPH_KTVA_LYAP')
      ).toBe(false);
    }

    // 4. अनुष्टुप् 8-अक्षरी अर्धाली पादान्त सीमा पर सन्धि-दोष शून्य
    expect(
      engine.auditVerse('anu-half-1', 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्।').defects
    ).toHaveLength(0);
    expect(
      engine
        .auditVerse('anu-half-2', 'तपःस्वाध्यायनिरता अतिथिं वाग्विदां वरम्।')
        .defects.some((d) => d.ruleId === 'AC_SAVARNA_DIRGHA')
    ).toBe(false);
  });

  it('Phase 3 सन्धि-सुझावक: सटीक suggestedText निर्माण एवं applyDefectSuggestion सुरक्षा', () => {
    const cases: ReadonlyArray<readonly [string, string, string]> = [
      ['इति अत्र', 'AC_YAN', 'इत्यत्र'],
      ['रामः गच्छति', 'VISARGA_UTVA', 'रामो गच्छति'],
      ['रामः अपि', 'VISARGA_UTVA', 'रामोऽपि'],
      ['तत् लयः', 'HAL_TORLI', 'तल्लयः'],
      ['तस्मिन् इति', 'HAL_NGAMUDAGAMA', 'तस्मिन्निति'],
      ['तत् शिवः', 'HAL_CHHATVA_OPT', 'तच्छिवः'],
      ['वाक् ईशः', 'HAL_JASHTVA', 'वागीशः'],
      ['हरिम् वन्दे', 'HAL_MO_ANUSVARA', 'हरिं वन्दे'],
    ];

    for (const [input, expectedRuleId, expectedSuggestion] of cases) {
      const audit = engine.auditVerse(`sug-${expectedRuleId}`, input);
      const hit = audit.defects.find((d) => d.ruleId === expectedRuleId);
      expect(hit?.suggestedText).toBe(expectedSuggestion);
    }

    // applyDefectSuggestion: सटीक स्पैन पर प्रतिस्थापन व स्टेल स्पैन पर सुरक्षित no-op
    const raw = 'तत्र रामः गच्छति वनम्।';
    const audit = engine.auditVerse('apply-test', raw);
    const utvaDefect = audit.defects.find((d) => d.ruleId === 'VISARGA_UTVA');
    expect(utvaDefect).toBeDefined();
    if (utvaDefect && utvaDefect.suggestedText !== undefined) {
      const updated = applyDefectSuggestion(
        raw,
        utvaDefect.span,
        utvaDefect.matchedText,
        utvaDefect.suggestedText
      );
      expect(updated).toBe('तत्र रामो गच्छति वनम्।');

      // Stale/mismatched text must no-op cleanly
      const unchanged = applyDefectSuggestion(
        'अन्यः पाठः गच्छति।',
        utvaDefect.span,
        utvaDefect.matchedText,
        utvaDefect.suggestedText
      );
      expect(unchanged).toBe('अन्यः पाठः गच्छति।');
    }
  });

  it('N0–N3 प्रतिगमन परीक्षण: ZWJ, कारक (2.3.16/2.3.19), समास णत्व, बहु-उपसर्ग ल्यप्, अयादि 8.3.19 एवं दीर्घ छन्द पादान्त', () => {
    // 1. RAM_k03_S010_V016: ZWJ (\u200D) must not split कात्स्‍न्‍‍र्येन into 'र्येन'
    const zwjVerse =
      'रक्ष नस्त्वं सह भ्रात्रा त्वन्नाथा हि वयं वने ।\nमया चैतद्वचः श्रुत्वा कात्स्\u200dन्\u200d\u200dर्येन परिपालनम्॥ 3.10.16 ॥';
    expect(
      engine.auditVerse('RAM_k03_S010_V016', zwjVerse).defects.some((d) => d.matchedText === 'र्येन')
    ).toBe(false);

    // 2. RAM_k07_S010_V040 / RAM_k07_S067_V024: Shashthi plural -आनां before स्वस्ति must not fire
    expect(
      engine
        .auditVerse(
          'RAM_k07_S010_V040',
          'लोकानां स्वस्ति चैवं स्याद्भवेदस्य च संमतिः ।\nएवमुक्तः सुरैर्ब्रह्माचिन्तयत्पद्मसंभवः  ॥  7.10.40  ॥ '
        )
        .defects.some((d) => d.ruleId === 'KARAKA_NAMAH_CHATURTHI')
    ).toBe(false);
    expect(
      engine
        .auditVerse(
          'RAM_k07_S067_V024',
          'लोकानां स्वस्ति चैवं स्यात्कृते कर्मणि च त्वया ।\nएतत्ते सर्वमाख्यातं लवणस्य दुरात्मनः  ॥  7.67.24  ॥ '
        )
        .defects.some((d) => d.ruleId === 'KARAKA_NAMAH_CHATURTHI')
    ).toBe(false);

    // 3. KARAKA_SAHA_TRITIYA false positives: post-positional / finite verbs
    for (const [id, text] of [
      ['RAM_k03_S011_V094', 'आगताः स्माश्रमपदं सौमित्रे प्रविशाग्रतः ।\nनिवेदयेह मां प्राप्तमृषये सह सीतया ॥ 3.11.94 ॥'],
      ['RAM_k03_S041_V012', 'ये तीक्ष्णमन्त्राः सचिवा भुज्यन्ते सह तेन वै ।\nविषमेषु रथाः शीघ्रं मन्दसारथयो यथा॥ 3.41.12 ॥'],
      ['RAM_k02_S106_V035', 'तमृत्विजो नैगमयूथवल्लभास्तथा विसंज्ञाश्श्रुकलाश्च मातरः ।\nतथा ब्रुवाणं भरतं प्रतुष्टुवुः प्रणम्य रामं च ययाचिरे सह ॥ 2.106.35 ॥'],
    ] as const) {
      expect(
        engine.auditVerse(id, text).defects.some((d) => d.ruleId === 'KARAKA_SAHA_TRITIYA')
      ).toBe(false);
    }

    // 4. RAM_k02_S014_V065: AC_AYADI suggests 8.3.19 spaced hiatus form at WARNING severity
    const ayadiAudit = engine.auditVerse(
      'RAM_k02_S014_V065',
      'व व्यक्तं रामाभिषेकार्थे इहायस्यति धर्मराट् ।\nइति सूतो मतिं कृत्वा हर्षेण महता पुनः ॥ 2.14.65 ॥'
    );
    const ayadiDefect = ayadiAudit.defects.find((d) => d.ruleId === 'AC_AYADI');
    expect(ayadiDefect?.severity).toBe('WARNING');
    expect(ayadiDefect?.suggestedText).toBe('रामाभिषेकार्थ इहायस्यति');

    // 5. Compound natva false positives: शरवेगेन, शरभङ्गेन (and anusvara jhal 8.3.24)
    expect(
      engine
        .auditVerse('RAM_k03_S038_V020', 'रामस्य शरवेगेन निरस्तो भ्रान्तचेतनः॥ 3.38.20 ॥')
        .defects.some((d) => d.ruleId === 'INTRA_NATVA')
    ).toBe(false);
    expect(
      engine
        .auditVerse('RAM_k03_S005_V011', 'सह सम्भाषमाणे तु शरभङ्गेन वासवे॥ 3.05.11 ॥')
        .defects.some((d) => d.ruleId === 'INTRA_NATVA')
    ).toBe(false);

    // 6. Multi-upasarga MORPH_KTVA_LYAP (7.1.37)
    expect(
      engine
        .auditVerse('multi-up-1', 'समुपगत्वा वनम्')
        .defects.some((d) => d.ruleId === 'MORPH_KTVA_LYAP' && d.severity === 'ARSHA_NOTE')
    ).toBe(true);
    expect(
      engine
        .auditVerse('multi-up-2', 'प्रत्युपकृत्वा मित्रम्')
        .defects.some((d) => d.ruleId === 'MORPH_KTVA_LYAP' && d.severity === 'ARSHA_NOTE')
    ).toBe(true);

    // 7. RAM_k01_M18: quote/comma boundaries & long-meter pada breaks suppress false inter-pada sandhi
    const mangalaPath = path.resolve(process.cwd(), 'content/ramayana/mangala_shloka.json');
    const mangalaData = JSON.parse(fs.readFileSync(mangalaPath, 'utf-8')) as {
      verses: Array<{ id: string; text: string }>;
    };
    const m18 = mangalaData.verses.find((v) => v.id === 'RAM_k01_M18');
    expect(m18).toBeDefined();
    if (m18) {
      expect(engine.auditVerse('RAM_k01_M18', m18.text).defects).toHaveLength(0);
    }

    // Long meters: 14-syllable (28 total), 19-syllable (38 total), 21-syllable (42 total) internal pada splits
    // 14+14 = 28 syllables with hiatus at syllable 14 ('नारायणाय अ...' / 'महात्मना अत्र')
    const vasantaHalf =
      'क क क क क क क क क क क क क ता अ क क क क क क क क क क क क क म् ।';
    expect(
      engine.auditVerse('meter-14', vasantaHalf).defects.some((d) => d.ruleId === 'AC_SAVARNA_DIRGHA')
    ).toBe(false);
    // 19+19 = 38 syllables (Shardulavikridita) split at 19
    const shardulaHalf =
      'क क क क क क क क क क क क क क क क क क ता अ क क क क क क क क क क क क क क क क क क म् ।';
    expect(
      engine.auditVerse('meter-19', shardulaHalf).defects.some((d) => d.ruleId === 'AC_SAVARNA_DIRGHA')
    ).toBe(false);
    // 21+21 = 42 syllables (Sragdhara) split at 21
    const sragdharaHalf =
      'क क क क क क क क क क क क क क क क क क क क ता अ क क क क क क क क क क क क क क क क क क क क म् ।';
    expect(
      engine.auditVerse('meter-21', sragdharaHalf).defects.some((d) => d.ruleId === 'AC_SAVARNA_DIRGHA')
    ).toBe(false);

    // 8. वा शरि (8.3.36): visarga before श/ष/स is optionally preserved (no VISARGA_SATVA defect)
    expect(
      engine.auditVerse('va-shari', 'रामः शेते अत्र').defects.some((d) => d.ruleId === 'VISARGA_SATVA')
    ).toBe(false);
  });

  it('N3 प्रत्याहार समता परीक्षण: devanagariPhonology सेट्स और pratyaharaEngine (1.1.71) में पूर्ण समता', () => {
    const expandLongVowels = (phonemes: readonly string[]): Set<string> => {
      const out = new Set(phonemes);
      if (out.has('अ')) out.add('आ');
      if (out.has('इ')) out.add('ई');
      if (out.has('उ')) out.add('ऊ');
      if (out.has('ऋ')) out.add('ॠ');
      return out;
    };

    const cases: ReadonlyArray<readonly [ReadonlySet<string>, string, boolean, boolean]> = [
      [KHAR, 'खर्', false, false],
      [HASH, 'हश्', false, false],
      [ASH, 'अश्', false, true],
      [JHAL, 'झल्', false, false],
      [JASH, 'जश्', false, false],
      [JHAY, 'झय्', false, false],
      [NGAM, 'ङम्', false, false],
      [IN_PRATYAHARA, 'इण्', true, true],
    ];

    for (const [hardcoded, query, useAlternate, withLongVowels] of cases) {
      const resolved = resolvePratyahara(query);
      expect(resolved).not.toBeNull();
      const interp = useAlternate ? resolved?.alternate : resolved?.primary;
      expect(interp).not.toBeNull();
      const expected = withLongVowels
        ? expandLongVowels(interp?.phonemes ?? [])
        : new Set(interp?.phonemes ?? []);
      expect(hardcoded.size).toBe(expected.size);
      for (const ph of expected) {
        expect(hardcoded.has(ph)).toBe(true);
      }
    }

    // Sanity: 'ह', 'य', 'व', 'ल' are present in IN_PRATYAHARA (1.1.71 लण्)
    for (const semi of ['ह', 'य', 'व', 'ल']) {
      expect(IN_PRATYAHARA.has(semi)).toBe(true);
    }
    expect(ACH_SVARA.size).toBe(13);
  });
});
