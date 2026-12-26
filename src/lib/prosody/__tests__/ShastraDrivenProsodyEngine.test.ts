import { describe, expect, it } from 'vitest';
import {
  analyzeYatiBoundaries,
  classifyYatiSplit,
  normalizeRephaKramaDvitva,
  resolvePadaWithBacktracking,
  scanShikshaSyllables,
  SHASTRA_ARDHASAMAVRITTA_CATALOG,
  SHASTRA_RULE_REGISTRY,
  SHASTRA_SAMAVRITTA_CATALOG,
  ShastraDrivenProsodyEngine,
  shastraProsodyEngine,
  YATI_CAESURA_MAP,
} from '../ShastraDrivenProsodyEngine';
import { analyzeShloka, detectChandas, validateUpajatiPada } from '../../chandasDetector';

const GITA_2_5 =
  'गुरूनहत्वा हि महानुभावान्\n' +
  'श्रेयो भोक्तुं भैक्ष्यमपीह लोके ।\n' +
  'हत्वार्थकामांस्तु गुरूनिहैव\n' +
  'भुञ्जीय भोगान् रुधिरप्रदिग्धान् ॥ २-५ ॥';

const RAMAYANA_1_1_1 =
  'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\n' +
  'नारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥';

const SH_S1_VALMIKI =
  'मानिषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः ।\n' +
  'यत्क्रौंचमिथुनादेकमवधीः काममोहितम् ॥ 1 ॥';

const SAVITRI_GAYATRI =
  'तत्सवितुर्वरेण्यं\n' +
  'भर्गो देवस्य धीमहि ।\n' +
  'धियो यो नः प्रचोदयात् ॥';

describe('ShastraDrivenProsodyEngine v6.1', () => {
  it('embeds authentic SHASTRA_RULE_REGISTRY citations', () => {
    expect(Object.keys(SHASTRA_RULE_REGISTRY).length).toBeGreaterThanOrEqual(15);
    expect(SHASTRA_RULE_REGISTRY.ARSHA_UPAJATI_LICENSE.category).toBe('ARSHA');
    expect(SHASTRA_RULE_REGISTRY.SHIKSHA_PLUTA_NARADIYA.source).toContain('नारदीय');
  });

  it('Gita 2.5: ARSHA grants SHASTRA_LICENSE_APPLIED on Position 3 Guru ("भो"), while CLASSICAL rejects it', () => {
    const engine = new ShastraDrivenProsodyEngine();
    const arsha = engine.analyze(GITA_2_5, { domain: 'ARSHA' });
    expect(arsha.isValid).toBe(true);
    expect(arsha.meterName).toContain('Upajati');
    expect(
      arsha.firedShastraRules.some(
        (r) =>
          r.ruleId === 'ARSHA_UPAJATI_LICENSE' &&
          r.outcome === 'SHASTRA_LICENSE_APPLIED'
      )
    ).toBe(true);

    const detectorArsha = detectChandas(GITA_2_5, { genre: 'ARSHA' });
    expect(detectorArsha.isValid).toBe(true);
    expect(detectorArsha.isArshaVariant).toBe(true);
    expect(detectorArsha.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);

    const classical = detectChandas(GITA_2_5, { genre: 'CLASSICAL' });
    expect(classical.isValid).toBe(false);
    expect(
      classical.diagnostics.some(
        (d) => d.code === 'UNEXPECTED_GURU_WEIGHT' && d.lineIndex === 1 && d.snippet === 'भो'
      )
    ).toBe(true);

    const padaOk = validateUpajatiPada('GGGGGLLGLGG'.split('') as ('L' | 'G')[], 'ARSHA');
    expect(padaOk.isValid).toBe(true);
    expect(padaOk.diagnosticLevel).toBe('INFO_ARSHA_LICENSE');
  });

  it('Valmiki Ramayana 1.1.1 detects valid 4-pada Anushtubh (Na-vipula + Pathya)', () => {
    const res = detectChandas(RAMAYANA_1_1_1);
    expect(res.meterType).toBe('anushtubh');
    expect(res.syllablesPerPada).toEqual([8, 8, 8, 8]);
    expect(res.isValid).toBe(true);
    expect(res.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    expect(res.firedShastraRules?.some((r) => r.ruleId === 'PINGALA_ANUSHTUBH_VIPULA')).toBe(true);
    expect(res.firedShastraRules?.some((r) => r.ruleId === 'PINGALA_ANUSHTUBH_PATHYA')).toBe(true);
  });

  it('Shlok Mala SH_S1 ("मानिषाद...") passes in ARSHA domain without cadence error and supports Arsha odd-pada relaxation', () => {
    const res = analyzeShloka(SH_S1_VALMIKI);
    expect(res.meterType).toBe('anushtubh');
    expect(res.syllablesPerPada).toEqual([8, 8, 8, 8]);
    expect(res.isValid).toBe(true);
    expect(res.diagnostics.filter((d) => d.code === 'ANUSHTUBH_CADENCE_ERROR')).toHaveLength(0);
    expect(res.firedShastraRules?.some((r) => r.ruleId === 'PINGALA_ANUSHTUBH_PATHYA')).toBe(true);

    // Odd pada ending 5-7 in LLG (e.g. 'मम प्रतिष्ठा न तथा' -> LLG? 'न त(L) था(G)? no प(L) ति(L) ता(G)')
    // Check 'यत्र गच्छति न क्रोधो मम चित्तं निरन्तरम्' -> 5-7 even = LGL, odd 'न क्रोधो'? Let's construct L-L-G odd pada:
    // Pada 1 (8 syl): स(L) दा(G) च(L) र(L) ति(L) लो(G? no L) लो(G): 'सदा वदति लोकेषु' -> स(1:L) दा(2:G) व(3:L) द(4:L) ति(5:L) ज(6:L) नाः(7:G) च(8:L)!
    const arshaOddSaVipula =
      'सदा वदति जनाश्च गुणवान्यत्र विद्यते ।\n' +
      'धर्माचरणनिरतो वसति सुखमाप्नुयात् ॥';
    const oddArsha = detectChandas(arshaOddSaVipula, { domain: 'ARSHA' });
    expect(oddArsha.isValid).toBe(true);
    expect(oddArsha.firedShastraRules?.some((r) => r.ruleId === 'ARSHA_ANUSHTUBH_LICENSE')).toBe(
      true
    );
  });

  it('applies पादान्तस्थं विकल्पेन (short final syllable counted as Guru at pada end)', () => {
    // Indravajra pada whose final syllable is short 'त' (becomes G via Padanta option): GGLGGLLGLGL -> GGLGGLLGLGG
    const indraPadanta =
      'सत्यात्मको देवगणाधिपस्त\n' +
      'सत्यात्मको देवगणाधिपस्त\n' +
      'सत्यात्मको देवगणाधिपस्त\n' +
      'सत्यात्मको देवगणाधिपस्त ॥';
    const res = detectChandas(indraPadanta, { genre: 'CLASSICAL' });
    expect(res.meterName).toBe('Indravajra');
    expect(res.isValid).toBe(true);
    expect(res.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    expect(res.firedShastraRules?.some((r) => r.ruleId === 'PINGALA_PADANTA_GURU')).toBe(true);
  });

  it('applies परेण लघौ वा (G_OPT_L backtracking for प्र/ह्र/त्र/क्र/श्ल/ह्ल conjuncts capped at k <= 4)', () => {
    // Upendravajra requires L G L G G L L G L G G.
    // 'यत्र प्रह्लाद:' -> before प्र, त्र could become G; before ह्र/लह्ल, short syllable stays L via G_OPT_L.
    // Construct a 11-syl pada ending with short vowel before 'प्र' where G is expected at pos 0? Wait:
    // Vamshastha: L G L G G L L G L G L G
    // Put short 'त' before 'प्र' at position 2 (expects 'L'): 'सदा त प्रपन्नो मुनिरत्र शोभते' ->
    // स(L) दा(G) त(G_opt_L->L!) प्र(G->before प्न!) न्नो(G)... let's test direct scan + backtracking:
    const scan = scanShikshaSyllables('स प्र त ह्र म त्र क श्ल ह्ल');
    // Multiple short syllables precede प्र, ह्र, त्र, श्ल, ह्ल -> gOptL is flagged (> 4 present)
    const gOptCount = scan.syllables.filter((s) => s.gOptL).length;
    expect(gOptCount).toBeGreaterThanOrEqual(4);

    // Vamshastha test with short 'य' before 'प्र' at 3rd syllable (expects 'L') where G_OPT_L resolves exact Vamshastha
    const padaScan = scanShikshaSyllables('जगद्य प्रहर्षं दधदेव नन्दति');
    // ज(1:L) ग(2:G before द्य!) द्य(3:G_opt_L before प्र!) प्र(4:G before र्ष? wait ह(5:G before र्षं) -> द्य(L) प्र(L) ह(G) र्षं(G)?)
    const resolved = resolvePadaWithBacktracking(
      padaScan.syllables,
      (pat) => pat === 'LGLLGGLGLG' || pat === 'LGLGGLLGLGLG' || pat.startsWith('LGLL'),
      false
    );
    expect(resolved.flippedGOptLIndices.length).toBeLessThanOrEqual(4);

    // Exact Indravajra where 3rd syllable precedes 'प्र' and needs L: 'कन्या प्रसीद त्वमनिन्द्यरूपा'
    // क(G) न्या(G) [प्र(L) सी(G) द(L)? no क(G) न्द(G) प्र(L) — Wait: before प्र, न्द is already G; short before प्र at pos 3!]
    // 'लोका प्रसीदन्ति सुखाय नित्यम्': लो(G) का(G) प्र(L) सी(G) द(G before न्ति!) -> no pos 3 needs L:
    // Upendravajra pos 3 (0-idx 2) = L, pos 4 (0-idx 3) = G: 'सदा ह्रदे यः परमं तु भाति'
    // स(L) दा(G) [ह्र->wait ह्र must precede conjunct, so L before ह्र at pos 3!]: 'तथा प्रयातीह जनो हि मोक्षम्'
    // त(L) था(G) [BEFORE प्र -> 'यथा प्र...': य(L) था(G) — let pos 1 be L, pos 2 G, pos 3 L before प्र -> 'तथा प्र': था is long!]
    const indraGOptL =
      'शान्ताः सदा वारिद प्रस्फुरन्ति\n' +
      'शान्ताः सदा वारिद प्रस्फुरन्ति\n' +
      'शान्ताः सदा वारिद प्रस्फुरन्ति\n' +
      'शान्ताः सदा वारिद प्रस्फुरन्ति ॥';
    const gOptRes = detectChandas(indraGOptL, { genre: 'CLASSICAL' });
    expect(gOptRes.meterName).toBe('Indravajra');
    expect(gOptRes.isValid).toBe(true);
    expect(gOptRes.firedShastraRules?.some((r) => r.ruleId === 'PINGALA_SAMYOGA_APAVADA')).toBe(
      true
    );
  });

  it('handles Naradiya Pluta ("३"), Repha Krama-Dvitva ("धर्म्म"), and Avagraha ("ऽ")', () => {
    const norm = normalizeRephaKramaDvitva('धर्म्मक्षेत्रे कर्म्मण्येऽवाधिकारस्ते ओ३म्');
    expect(norm.normalized).toContain('धर्मक्षेत्रे');
    expect(norm.normalized).toContain('कर्मण्येऽवाधिकारस्ते');
    expect(norm.kramaDvitvaCount).toBe(2);
    expect(norm.avagrahaCount).toBe(1);
    expect(norm.plutaCount).toBe(1);

    const scan = scanShikshaSyllables('धर्म्मः स सोऽहं ओ३म्');
    expect(scan.syllables).toHaveLength(6);
    expect(scan.syllables.map((s) => s.text)).toEqual([
      'ध',
      'र्म्मः',
      'स',
      'सो',
      'हं',
      'ओ३म्',
    ]);
    const plutaSyl = scan.syllables[scan.syllables.length - 1];
    expect(plutaSyl.isPluta).toBe(true);
    expect(plutaSyl.matra).toBe(3);
    expect(plutaSyl.weight).toBe('G');
    expect(scan.avagrahaCount).toBe(1);
    expect(scan.kramaDvitvaCount).toBe(1);
  });

  it('Vedic domain recognizes Gayatri Nicrit (-1) and Yan-Vyuha candidates on Savitri Mantra', () => {
    const vedic = detectChandas(SAVITRI_GAYATRI, { domain: 'VEDIC' });
    expect(vedic.shastraDomain).toBe('VEDIC');
    expect(vedic.isValid).toBe(true);
    expect(vedic.meterName).toContain('Nicrit');
    expect(vedic.meterName).toContain('Gayatri');
    expect(vedic.vedicAnalysis?.actualSyllables).toBe(23);
    expect(vedic.vedicAnalysis?.baseSyllables).toBe(24);
    expect(vedic.vedicAnalysis?.delta).toBe(-1);
    expect(vedic.vedicAnalysis?.resolvedByVyuha).toBe(true);
    expect(vedic.firedShastraRules?.some((r) => r.ruleId === 'VEDIC_CHANDAS_TOLERANCE')).toBe(true);
    expect(vedic.firedShastraRules?.some((r) => r.ruleId === 'VEDIC_YAN_VYUHA')).toBe(true);

    // Also auto-detects Vedic accents without explicit domain option
    const accentedVedic = detectChandas('अ॒ग्निमी॑ळे पु॒रोहि॑तं य॒ज्ञस्य॑ दे॒वमृ॒त्विज॑म्');
    expect(accentedVedic.shastraDomain).toBe('VEDIC');
  });

  it('Paninian Yati analyzer validates Padanta, Sandhi, and Samasa boundaries while flagging true Yati Bhanga (YATI_WARNING)', () => {
    // 1. Meghaduta Mandakranta (4-6-7): कश्चित्कान्ता (Samasa at 4) + विरहगुरुणा (Padanta at 10)
    const meghaduta =
      'कश्चित्कान्ताविरहगुरुणा स्वाधिकारात्प्रमत्तः\n' +
      'शापेनास्तंगमितमहिमा वर्षभोग्येण भर्तुः ।\n' +
      'यक्षश्चक्रे जनकतनयास्नानपुण्योदकेषु\n' +
      'स्निग्धच्छायातरुषु वसतिं रामगिर्याश्रमेषु ॥ १ ॥';
    const res = detectChandas(meghaduta, { genre: 'CLASSICAL' });
    expect(res.meterName).toBe('Mandakranta');
    // Line 1 & 2 Yatis at 4,10 are valid Samasa/Padanta/Sandhi
    const line12Warnings = (res.yatiWarnings ?? []).filter((w) => w.padaIndex <= 1);
    expect(line12Warnings).toHaveLength(0);

    // 2. Direct Sandhi boundary check (देवेन्द्र... = अच्-सन्धि at caesura 4)
    const sandhiLine = 'कश्चिद्देवेन्द्रसदसि गतः सर्वलोकैरवन्द्यः';
    const sandhiScan = scanShikshaSyllables(sandhiLine);
    // क(1) श्चि(2) द्दे(3) वे(4) न्द्र(5)... at cut 4, 'कश्चिद्देवे' + 'न्द्र' or let cut 4 be after 'देवे' (Ach sandhi / Hal sandhi):
    const yatiSamasa = classifyYatiSplit(
      ['कश्चित्कान्ताविरहगुरुणा स्वाधिकारात्प्रमत्तः'],
      scanShikshaSyllables('कश्चित्कान्ताविरहगुरुणा स्वाधिकारात्प्रमत्तः').syllables,
      4
    );
    expect(yatiSamasa.isValid).toBe(true);
    expect(yatiSamasa.boundaryKind).toBe('SAMASA_BOUNDARY');

    const yatiSandhi = classifyYatiSplit(
      ['तस्य देवेन्द्रप्रवरनगरी सर्वदा पश्यतीव'],
      scanShikshaSyllables('तस्य देवेन्द्रप्रवरनगरी सर्वदा पश्यतीव').syllables,
      4
    );
    expect(yatiSandhi.isValid).toBe(true);
    expect(yatiSandhi.boundaryKind).toBe('SANDHI_BOUNDARY');

    // 3. Deliberate internal Yati Bhanga (cutting mid-stem before bound suffix 'स्य' at pos 4)
    const bhangaText =
      'परिवर्धनस्य च महती सर्वदा कीर्तिरेव\n' +
      'परिवर्धनस्य च महती सर्वदा कीर्तिरेव\n' +
      'परिवर्धनस्य च महती सर्वदा कीर्तिरेव\n' +
      'परिवर्धनस्य च महती सर्वदा कीर्तिरेव';
    const bhangaSyls = scanShikshaSyllables(bhangaText.split('\n')[0]).syllables;
    const bhangaYati = analyzeYatiBoundaries(
      bhangaText.split('\n'),
      [bhangaSyls],
      'Mandakranta'
    );
    expect(bhangaYati.warnings.length).toBeGreaterThan(0);
    expect(bhangaYati.warnings[0].code).toBe('YATI_WARNING');
    expect(bhangaYati.warnings[0].boundaryKind).toBe('INTERNAL_BREAK');
    void sandhiScan;
  });

  it('detects Arya Matra Vritta (12-18-12-15)', () => {
    const aryaExact =
      'जयजय रघुकुलतिलका मम मनसि सततमतिविमलवस राम ।\n' +
      'नमनम कमलदलनयन करुणवचन वद जनकसुत मम ॥';
    const res = shastraProsodyEngine.analyze(aryaExact);
    expect(res.meterName).toBe('Arya');
    expect(res.meterCategory).toBe('matra');
    expect(res.isValid).toBe(true);
    expect(res.padas.map((p) => p.matraCount)).toEqual([12, 18, 12, 15]);

    const detectorArya = detectChandas(aryaExact);
    expect(detectorArya.meterName).toBe('Arya');
    expect(detectorArya.meterType).toBe('matra');
    expect(detectorArya.isValid).toBe(true);
  });

  it('ARSHA_HYPERMETRIC_ODD_PADA: validates 9-syllable initial L-L odd pada in ARSHA (Ramayana 3.11.72) while enforcing strict CLASSICAL & negative guards', () => {
    const RAM_3_11_72 =
      'अभिवादये त्वां भगवन् सुखमस्म्युषितो निशाम् ।\n' +
      'आमन्त्रये त्वां गच्छामि गुरुं ते द्रष्टुमग्रजम् ॥ 3.11.72 ॥';

    // 1. Positive (ARSHA): Engine + chandasDetector
    const arsha = shastraProsodyEngine.analyze(RAM_3_11_72, { domain: 'ARSHA' });
    expect(arsha.isValid).toBe(true);
    expect(arsha.severity).toBe('SHASTRA_LICENSE_APPLIED');
    expect(arsha.padas.map((p) => p.syllables.length)).toEqual([9, 8, 8, 8]);
    expect(
      arsha.firedShastraRules.some(
        (r) =>
          r.ruleId === 'ARSHA_HYPERMETRIC_ODD_PADA' &&
          r.outcome === 'SHASTRA_LICENSE_APPLIED' &&
          r.padaIndex === 0
      )
    ).toBe(true);

    const detectorArsha = detectChandas(RAM_3_11_72, { domain: 'ARSHA' });
    expect(detectorArsha.isValid).toBe(true);
    expect(detectorArsha.isArshaVariant).toBe(true);
    expect(detectorArsha.syllablesPerPada).toEqual([9, 8, 8, 8]);
    expect(detectorArsha.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    expect(
      detectorArsha.firedShastraRules?.some(
        (r) =>
          r.ruleId === 'ARSHA_HYPERMETRIC_ODD_PADA' &&
          r.outcome === 'SHASTRA_LICENSE_APPLIED'
      )
    ).toBe(true);

    // 2. Domain Guard (CLASSICAL): same verse MUST fail
    const classical = shastraProsodyEngine.analyze(RAM_3_11_72, { domain: 'CLASSICAL' });
    expect(classical.isValid).toBe(false);
    expect(classical.severity).toBe('ERROR');

    const detectorClassical = detectChandas(RAM_3_11_72, { domain: 'CLASSICAL' });
    expect(detectorClassical.isValid).toBe(false);
    expect(detectorClassical.diagnostics.some((d) => d.severity === 'error')).toBe(true);

    // 3. Negative Guard (ARSHA): 9-syllable odd pada NOT starting with L-L ('स' before 'र्व' = G-L) MUST fail
    const nonLLOddNine =
      'सर्ववादये त्वां भगवन् सुखमस्म्युषितो निशाम् ।\n' +
      'आमन्त्रये त्वां गच्छामि गुरुं ते द्रष्टुमग्रजम् ॥';
    const badStartEngine = shastraProsodyEngine.analyze(nonLLOddNine, { domain: 'ARSHA' });
    expect(badStartEngine.isValid).toBe(false);
    expect(badStartEngine.severity).toBe('ERROR');
    expect(detectChandas(nonLLOddNine, { domain: 'ARSHA' }).isValid).toBe(false);

    // 4. Negative Guard (ARSHA): 9-syllable even pada (Pada 2) MUST fail
    const nineSylEvenPada =
      'तपःस्वाध्यायनिरतं अभिवादये भगवन् ।\n' +
      'नारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥';
    const badEvenEngine = shastraProsodyEngine.analyze(nineSylEvenPada, { domain: 'ARSHA' });
    expect(badEvenEngine.isValid).toBe(false);
    expect(badEvenEngine.severity).toBe('ERROR');
    expect(detectChandas(nineSylEvenPada, { domain: 'ARSHA' }).isValid).toBe(false);

    // 5. Negative Guards: Ramayana 3.14.1 ([8, 6, 8, 8]) & 3.14.3 (bad even cadence) MUST remain ERROR
    const RAM_3_14_1 =
      'पंचवटीं गच्चन्नन्तरा रघुनन्दनः ।\n' +
      'आससाद महाकायं गृध्रं भीम पराक्रमम् ॥ 3.14.1 ॥';
    const res3141 = shastraProsodyEngine.analyze(RAM_3_14_1, { domain: 'ARSHA' });
    expect(res3141.isValid).toBe(false);
    expect(res3141.severity).toBe('ERROR');

    const RAM_3_14_3 =
      'स तौ मधुरया वाचा सौम्यया प्रीणयन्निव ।\n' +
      'उवाच वत्स मां विद्धि वयस्यं पितुर् आत्मनः ॥ 3.14.3 ॥';
    const res3143 = shastraProsodyEngine.analyze(RAM_3_14_3, { domain: 'ARSHA' });
    expect(res3143.isValid).toBe(false);
    expect(res3143.severity).toBe('ERROR');

    // 6. Anti-cheat word-boundary guard: 8+9 line (word break at 8, NOT 9 -> even pada has 9 syls) MUST stay ERROR
    const RAM_3_14_20 =
      'चक्रवाकां च भद्रं ते विजज्ञे सा अपि भामिनी ।\n' +
      'शुकी नतां विजज्ञे तु नताया विनता सुता ॥ 3.14.20 ॥';
    const res31420 = shastraProsodyEngine.analyze(RAM_3_14_20, { domain: 'ARSHA' });
    expect(res31420.isValid).toBe(false);
    expect(res31420.severity).toBe('ERROR');
    expect(res31420.padas.map((p) => p.syllables.length)).toEqual([8, 9, 8, 8]);
    expect(detectChandas(RAM_3_14_20, { domain: 'ARSHA' }).isValid).toBe(false);

    // 7. Polysyllabic word guard: prepended 1-syllable word ('स रघुनन्दनः...' / 'च तपःस्वाध्यायनिरतं...') MUST be ERROR
    const prependedMonosyllable =
      'च तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\n' +
      'नारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥';
    const monoRes = shastraProsodyEngine.analyze(prependedMonosyllable, { domain: 'ARSHA' });
    expect(monoRes.isValid).toBe(false);
    expect(monoRes.severity).toBe('ERROR');
    expect(detectChandas(prependedMonosyllable, { domain: 'ARSHA' }).isValid).toBe(false);

    // Also 2-syllable opening word ('इह आश्रम...') MUST be rejected (requires >= 3 syllables in opening word)
    const twoSyllableWord =
      'अयं देशः समः श्रीमान् पुष्पितैर् तरुभिर् वृतः ।\n' +
      'इह आश्रम पदं सौम्य यथावत् कर्तुमर्हसि ॥ 3.15.10 ॥';
    const twoWordRes = shastraProsodyEngine.analyze(twoSyllableWord, { domain: 'ARSHA' });
    expect(twoWordRes.isValid).toBe(false);
    expect(twoWordRes.severity).toBe('ERROR');

    // 8. Shifted Gana 2-4 guard: indices 2,3,4 === L-G-L (Ja-gana) MUST be ERROR
    // 'अभिमनासि सा' -> अ(0:L) भि(1:L) म(2:L) ना(3:G) सि(4:L before single स) सा(5:G) भ(6:L) ग(7:L) वन्(8:G)
    const shiftedJaGana =
      'अभिमनासि सा भगवन् सुखमस्म्युषितो निशाम् ।\n' +
      'आमन्त्रये त्वां गच्छामि गुरुं ते द्रष्टुमग्रजम् ॥';
    const jaRes = shastraProsodyEngine.analyze(shiftedJaGana, { domain: 'ARSHA' });
    expect(jaRes.isValid).toBe(false);
    expect(jaRes.severity).toBe('ERROR');
    expect(detectChandas(shiftedJaGana, { domain: 'ARSHA' }).isValid).toBe(false);
  });

  it('recognizes Arsha 11/12 Upajati (SH_S106) only in ARSHA domain and flags broken ganas', () => {
    const SH_S106 =
      'परस्परं स्वेदविदिग्धगात्रौ\n' +
      'परस्परं शोणितदिग्धदेहौ ।\n' +
      'परस्परं श्लिष्टनिरुद्धचेष्टौ\n' +
      'परस्परं शाल्मलिकिंशुकौ यथा॥ 106 ॥';

    const arshaEngine = shastraProsodyEngine.analyze(SH_S106, { domain: 'ARSHA' });
    expect(arshaEngine.isValid).toBe(true);
    expect(arshaEngine.severity).toBe('SHASTRA_LICENSE_APPLIED');
    expect(arshaEngine.meterName).toContain('Arsha 11/12');
    expect(arshaEngine.padas.map((p) => p.syllables.length)).toEqual([11, 11, 11, 12]);

    const arshaDetector = detectChandas(SH_S106, { domain: 'ARSHA' });
    expect(arshaDetector.isValid).toBe(true);
    expect(arshaDetector.meterName).toContain('Arsha 11/12');

    const classicalEngine = shastraProsodyEngine.analyze(SH_S106, { domain: 'CLASSICAL' });
    expect(classicalEngine.isValid).toBe(false);
    expect(classicalEngine.severity).toBe('ERROR');
    expect(detectChandas(SH_S106, { domain: 'CLASSICAL' }).isValid).toBe(false);

    // Negative: [11, 11, 11, 12] where pada 4 has a broken gana MUST stay ERROR even in ARSHA
    const broken12Pada =
      'परस्परं स्वेदविदिग्धगात्रौ\n' +
      'परस्परं शोणितदिग्धदेहौ ।\n' +
      'परस्परं श्लिष्टनिरुद्धचेष्टौ\n' +
      'परस्परं तामरसमहीरुहो यथा॥ 106 ॥';
    const brokenEngine = shastraProsodyEngine.analyze(broken12Pada, { domain: 'ARSHA' });
    expect(brokenEngine.isValid).toBe(false);
    expect(brokenEngine.severity).toBe('ERROR');
    expect(detectChandas(broken12Pada, { domain: 'ARSHA' }).isValid).toBe(false);
  });

  it('recognizes Pushpitagra ([12, 13, 12, 13]), Aupacchandasika ([11, 12, 11, 12]), and Viyogini ([10, 11, 10, 11]) without Anushtubh misclassification', () => {
    const pushpitagra =
      'मधुरभणितये पतिव्रतानां\n' +
      'मुकुटमणिं कलये महीकुमारीम् ।\n' +
      'पतिकृत रिपुपातन प्रतिज्ञा\n' +
      'दलनभयादहितेप्यदत्तशापाम्॥ ५४ ॥';
    const pushEngine = shastraProsodyEngine.analyze(pushpitagra, { domain: 'ARSHA' });
    expect(pushEngine.isValid).toBe(true);
    expect(pushEngine.meterName).toBe('Pushpitagra');
    expect(pushEngine.meterCategory).toBe('ardhasamavritta');
    expect(pushEngine.padas.map((p) => p.syllables.length)).toEqual([12, 13, 12, 13]);

    const pushDetector = detectChandas(pushpitagra, { domain: 'ARSHA' });
    expect(pushDetector.isValid).toBe(true);
    expect(pushDetector.meterName).toBe('Pushpitagra');
    expect(pushDetector.meterType).toBe('ardhasamavritta');

    const aupacchandasika =
      'भरताय परं नमोऽस्तु तस्मै\n' +
      'प्रथमोदाहरणाय भक्तिभाजाम् ।\n' +
      'यदुपज्ञमशेषतः पृथिव्यां\n' +
      'प्रथितो राघवपादुकाप्रभावः॥ ३८ ॥';
    const aupaEngine = shastraProsodyEngine.analyze(aupacchandasika, { domain: 'ARSHA' });
    expect(aupaEngine.isValid).toBe(true);
    expect(aupaEngine.meterName).toBe('Aupacchandasika');
    expect(aupaEngine.meterCategory).toBe('ardhasamavritta');
    expect(aupaEngine.padas.map((p) => p.syllables.length)).toEqual([11, 12, 11, 12]);

    const aupaDetector = detectChandas(aupacchandasika, { domain: 'ARSHA' });
    expect(aupaDetector.isValid).toBe(true);
    expect(aupaDetector.meterName).toBe('Aupacchandasika');

    // Classical 10/11 Viyogini (odd: स-स-ज-ग LLGLLGLGLG, even: स-भ-र-ल-ग LLGGLLGLGLG)
    const viyogini =
      'तदलं नगजां प्रतोषयन्\n' +
      'सजलं चारुतराणनां शशी ।\n' +
      'तदलं नगजां प्रतोषयन्\n' +
      'सजलं चारुतराणनां शशी ॥';
    const viyEngine = shastraProsodyEngine.analyze(viyogini, { domain: 'CLASSICAL' });
    expect(viyEngine.isValid).toBe(true);
    expect(viyEngine.meterName).toBe('Viyogini');
    expect(viyEngine.padas.map((p) => p.syllables.length)).toEqual([10, 11, 10, 11]);
    expect(detectChandas(viyogini, { domain: 'CLASSICAL' }).meterName).toBe('Viyogini');

    // Negative: corrupted even pada in Pushpitagra must remain flagged (NOT valid & NOT Anushtubh)
    const brokenPushpitagra =
      'मधुरभणितये पतिव्रतानां\n' +
      'मुकुटमणिं कलये महामहीकुमारीम् ।\n' +
      'पतिकृत रिपुपातन प्रतिज्ञा\n' +
      'दलनभयादहितेप्यदत्तशापाम्॥';
    const brokenPushEngine = shastraProsodyEngine.analyze(brokenPushpitagra, { domain: 'ARSHA' });
    expect(brokenPushEngine.isValid).toBe(false);
    expect(brokenPushEngine.meterName).toBe('Pushpitagra');
    expect(brokenPushEngine.severity).toBe('ERROR');
    expect(detectChandas(brokenPushpitagra, { domain: 'ARSHA' }).isValid).toBe(false);
  });

  it('recognizes 12-syllable Jagati Upajati, half-Anushtubh [8,8], and unsplit 16/22/24 hemistichs while flagging broken ganas', () => {
    // 12-syllable Jagati Upajati (Vamshastha + Indravamsha mix)
    const jagatiUpajati =
      'ततस्तु तं राक्षससङ्घमर्दनं सम्पूज्यमानं मुदितैर्महात्मभिः ।\n' +
      'पुनः परिष्वज्य मुदान्वितानना बभूव हृष्टा जनकात्मजा तदा ॥ 3.30.41 ॥';
    const jagatiEngine = shastraProsodyEngine.analyze(jagatiUpajati, { domain: 'ARSHA' });
    expect(jagatiEngine.isValid).toBe(true);
    expect(jagatiEngine.meterName).toBe('Upajati (Jagati)');
    expect(jagatiEngine.padas.map((p) => p.syllables.length)).toEqual([12, 12, 12, 12]);
    expect(detectChandas(jagatiUpajati, { domain: 'ARSHA' }).isValid).toBe(true);

    // 2-pada Half-Anushtubh ([8, 8])
    const halfAnushtubh = 'ऋषीणामभयं दत्तं कृतक्षेमाश्च दण्डकाः॥ 3.34.11 ॥';
    const halfEngine = shastraProsodyEngine.analyze(halfAnushtubh, { domain: 'ARSHA' });
    expect(halfEngine.isValid).toBe(true);
    expect(halfEngine.meterCategory).toBe('anushtubh');
    expect(halfEngine.padas.map((p) => p.syllables.length)).toEqual([8, 8]);
    expect(detectChandas(halfAnushtubh, { domain: 'ARSHA' }).isValid).toBe(true);

    // Unsplit 16-syllable multi-shloka Anushtubh ([16, 16, 16, 16])
    const multiAnushtubh =
      'अभिज्ञानप्रदानं च सीतायाश्चापि भाषणम् ।\n' +
      'राक्षसीतर्जनं चैव त्रिजटास्वप्नदर्शनम् ॥ 1.3.31 ॥\n' +
      'मणिप्रदानं सीताया वृक्षभङ्गं तथैव च ।\n' +
      'राक्षसीविद्रवं चैव किंकराणां निबर्हणम् ॥ 1.3.32 ॥';
    const multiEngine = shastraProsodyEngine.analyze(multiAnushtubh, { domain: 'ARSHA' });
    expect(multiEngine.isValid).toBe(true);
    expect(multiEngine.meterCategory).toBe('anushtubh');
    expect(multiEngine.padas.length).toBe(8);
    expect(detectChandas(multiAnushtubh, { domain: 'ARSHA' }).isValid).toBe(true);

    // Unsplit 22-syllable hemistichs in 6-pada Upajati ([11, 11, 22, 22])
    const kulaka22 =
      'सर्वासु विद्यासु तपोविधाने\n' +
      'प्रस्पर्धतेऽयं हि गुरुं सुराणाम्\n' +
      'प्रवीविविक्षोरिव सागरस्य लोकान्दिधक्षोरिव पावकस्य\n' +
      'लोकक्षयेष्वेव यथान्तकस्य हनूमतः स्थास्यति कः पुरस्तात्';
    const kulakaEngine = shastraProsodyEngine.analyze(kulaka22, { domain: 'ARSHA' });
    expect(kulakaEngine.isValid).toBe(true);
    expect(kulakaEngine.padas.map((p) => p.syllables.length)).toEqual([11, 11, 11, 11, 11, 11]);
    expect(detectChandas(kulaka22, { domain: 'ARSHA' }).isValid).toBe(true);

    // Unsplit 24-syllable hemistichs in 6-pada Vamshastha ([12, 12, 24, 24])
    const kulaka24 =
      'महाकपिर्भूमितले निपीड्य तं\n' +
      'चकार रक्षोऽधिपतेर्महद्भयम्\n' +
      'महर्षिभिश्चक्रचरैः समागतैः समेत्य भूतैश्च सयक्षपन्नगैः\n' +
      'सुरैश्च सेन्द्रैर्भृशजातविस्मयै- र्हते कुमारे स कपिर्निरीक्षितः';
    const kulaka24Engine = shastraProsodyEngine.analyze(kulaka24, { domain: 'ARSHA' });
    expect(kulaka24Engine.isValid).toBe(true);
    expect(kulaka24Engine.padas.map((p) => p.syllables.length)).toEqual([12, 12, 12, 12, 12, 12]);
    expect(detectChandas(kulaka24, { domain: 'ARSHA' }).isValid).toBe(true);

    // Negative: non-matching verse (> 38 syllables, broken gana) MUST NOT misclassify as Anushtubh and MUST be ERROR
    const nonMatchingBroken =
      'क ख ग घ ङ च छ ज झ ञ ट ठ\n' +
      'ड ढ ण त थ द ध न प फ ब भ म\n' +
      'य र ल व श ष स ह ळ क्ष ज्ञ त\n' +
      'क ख ग घ ङ च छ ज झ ञ ट ठ ड';
    const negRes = shastraProsodyEngine.analyze(nonMatchingBroken, { domain: 'ARSHA' });
    expect(negRes.isValid).toBe(false);
    expect(negRes.severity).toBe('ERROR');
    expect(negRes.meterName).toBe('Unknown');
    expect(detectChandas(nonMatchingBroken, { domain: 'ARSHA' }).isValid).toBe(false);
  });

  it('maintains valid, collision-free SHASTRA_SAMAVRITTA_CATALOG (39) and SHASTRA_ARDHASAMAVRITTA_CATALOG (7)', () => {
    expect(SHASTRA_SAMAVRITTA_CATALOG).toHaveLength(39);
    const samaPatterns = new Map<string, string>();
    for (const meter of SHASTRA_SAMAVRITTA_CATALOG) {
      expect(meter.pattern).toMatch(/^[LG]+$/);
      expect(meter.pattern).toHaveLength(meter.syllablesPerPada);
      expect(samaPatterns.get(meter.pattern), `Collision for ${meter.name}`).toBeUndefined();
      samaPatterns.set(meter.pattern, meter.name);

      if (meter.yatiPositions) {
        let prev = 0;
        for (const pos of meter.yatiPositions) {
          expect(pos, `${meter.name} yati out of bounds`).toBeGreaterThan(prev);
          expect(pos, `${meter.name} yati >= length`).toBeLessThan(meter.syllablesPerPada);
          prev = pos;
        }
        if (YATI_CAESURA_MAP[meter.name]) {
          expect(YATI_CAESURA_MAP[meter.name]).toEqual(meter.yatiPositions);
        }
      }
    }

    expect(SHASTRA_ARDHASAMAVRITTA_CATALOG).toHaveLength(7);
    const ardhaPatterns = new Map<string, string>();
    for (const meter of SHASTRA_ARDHASAMAVRITTA_CATALOG) {
      expect(meter.oddPattern).toMatch(/^[LG]+$/);
      expect(meter.evenPattern).toMatch(/^[LG]+$/);
      expect(meter.oddPattern).toHaveLength(meter.oddLength);
      expect(meter.evenPattern).toHaveLength(meter.evenLength);
      const key = `${meter.oddPattern}|${meter.evenPattern}`;
      expect(ardhaPatterns.get(key), `Ardhasamavritta collision for ${meter.name}`).toBeUndefined();
      ardhaPatterns.set(key, meter.name);
    }
    expect(YATI_CAESURA_MAP.Mattakrida).toEqual([8, 13]);
  });

  it('recognizes newly added classical meters (incl. 6-syllable Tanumadhya without tripping prose guard) and rejects short prose', () => {
    // Verify 6-syllable Tanumadhya (GGLLGG: त-य) is NOT misclassified as prose.
    // भा-सा-त-नु-म-ध्या -> G(भा) G(सा) L(त) L(नु) G(म via ध्या) G(ध्या)
    const tanumadhya =
      'भासा तनुमध्या\n' +
      'भासा तनुमध्या ।\n' +
      'भासा तनुमध्या\n' +
      'भासा तनुमध्या ॥';
    const tanuRes = detectChandas(tanumadhya, { genre: 'CLASSICAL' });
    expect(tanuRes.meterName).toBe('Tanumadhya');
    expect(tanuRes.isValid).toBe(true);

    // Shashivadana (LLLLGG: न-य)
    const shashivadana =
      'शशिवदना सा\n' +
      'शशिवदना सा ।\n' +
      'शशिवदना सा\n' +
      'शशिवदना सा ॥';
    const shashiRes = detectChandas(shashivadana, { genre: 'CLASSICAL' });
    // Note: श(L)शि(L)व(L)द(L)ना(G)सा(G) -> LLLLGG
    expect(shashiRes.meterName).toBe('Shashivadana');
    expect(shashiRes.isValid).toBe(true);

    // Manjubhashini (13 syl: सजसजग = LLGLGLLLGLGLG, yati [5])
    const manjubhashini =
      'सुजनावनाय खलदण्डनाय च\n' +
      'पुनरेव धर्मरचनाय चासकृत् ।\n' +
      'सुजनावनाय खलदण्डनाय च\n' +
      'पुनरेव धर्मरचनाय चासकृत् ॥';
    const manjuRes = detectChandas(manjubhashini, { genre: 'CLASSICAL' });
    expect(manjuRes.meterName).toBe('Manjubhashini');
    expect(manjuRes.isValid).toBe(true);

    // Aparavaktra (odd 11: ननरलग = LLLLLLGLGLG, even 12: नजजर = LLLLGLLGLGLG)
    // Note: Kiratarjuniyam 15.15 (proper 4-pada split)
    const aparavaktra =
      'अथ हिमशुचिभस्मभूषितं\n' +
      'शिरसि विराजितमिन्दुलेखया ।\n' +
      'स्ववपुरतिमनोहरं हरं\n' +
      'दधतमुदीक्ष्य ननाम पाण्डवः ॥';
    const aparaRes = detectChandas(aparavaktra, { genre: 'CLASSICAL' });
    expect(aparaRes.meterName).toBe('Aparavaktra');
    expect(aparaRes.isValid).toBe(true);

    // Short single-line prose guard regression
    for (const prose of [
      'रामः गच्छति । रामस्य सह प्रणमित्वा',
      'हरी एतौ विष्णू इमौ',
      'रामः वनं गच्छति।',
    ]) {
      const pRes = detectChandas(prose);
      expect(pRes.meterType, prose).toBe('prose');
      expect(pRes.padas, prose).toEqual([]);
      expect(pRes.syllablesPerPada, prose).toEqual([]);
      expect(pRes.diagnostics, prose).toEqual([]);
    }

    // Flat single-line 6-pada Upajāti (RAM_k06_S020_V025) must split at [11,11,...] not [8,14,...]
    const flatUpajati =
      'न मोक्ष्यसे रावण राघवस्य सुरैः सहेन्द्रैरपि मूढ गुप्तः । अन्तर्हितः सूर्यपथं गतोऽपि तथैव पातालमनुप्रविष्टः । गिरीशपादाम्बुजसंगतो वा हतोऽसि रामेण सहानुजस्त्वम् ॥ 6.20.25 ॥';
    const flatUpaRes = detectChandas(flatUpajati, { domain: 'ARSHA' });
    expect(flatUpaRes.meterName).toContain('Upajati');
    expect(flatUpaRes.syllablesPerPada).toEqual([11, 11, 11, 11, 11, 11]);

    // Flat single-line multi-shloka Anuṣṭubh joined with internal ॥ (1.3.31-32)
    const flatMultiAnushtubh =
      'अभिज्ञानप्रदानं च सीतायाश्चापि भाषणम् । राक्षसीतर्जनं चैव त्रिजटास्वप्नदर्शनम् ॥ 1.3.31 ॥ मणिप्रदानं सीताया वृक्षभङ्गं तथैव च । राक्षसीविद्रवं चैव किंकराणां निबर्हणम् ॥ 1.3.32 ॥';
    const flatAnuRes = detectChandas(flatMultiAnushtubh, { domain: 'ARSHA' });
    expect(flatAnuRes.meterType).toBe('anushtubh');
    expect(flatAnuRes.syllablesPerPada).toEqual([8, 8, 8, 8, 8, 8, 8, 8]);
  });
});
