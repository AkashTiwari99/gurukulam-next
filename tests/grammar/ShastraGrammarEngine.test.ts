import { describe, expect, it } from 'vitest';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';

const engine = new ShastraGrammarEngine();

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
});
