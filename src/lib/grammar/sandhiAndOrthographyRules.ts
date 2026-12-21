import {
  ACH_SVARA,
  ASH,
  AT_PRATYAHARA,
  CHAVARGA,
  ECH_SVARA,
  EN_SVARA,
  HASH,
  HRASVA_SVARA,
  IK_SVARA,
  IN_KU_SHATVA,
  JHAL,
  JHAY,
  KHAR,
  NATVA_ALLOWED_INTERVENING,
  NGAM,
  SAVARNA_GROUP,
  TAVARGA,
  TAVARGA_RETRO,
} from './devanagariPhonology';
import {
  isArshaHiatusCandidate,
  isPragrhyaWord,
  isValidShakalyaOrVisargaLopaHiatus,
} from './falsePositiveGuards';
import {
  isExactPadantaForm,
  isKnownSubantaStem,
  isLikelySamasaCompound,
} from '../panini/paniniKnowledgeLink';
import { suggestSandhiCorrection } from './sandhiAutoSuggester';
import type { VyakaranaDefect, WordToken } from './vyakaranaTypes';

const REPHA_VISARGA_AVYAYAS: ReadonlySet<string> = new Set([
  'पुनः',
  'प्रातः',
  'अन्तः',
  'स्वः',
  'अहः',
]);

const BHO_VISARGA_PREFIXES: ReadonlySet<string> = new Set([
  'भोः',
  'भगोः',
  'अघोः',
]);

const UPASARGAS_A_ENDING: ReadonlySet<string> = new Set([
  'प्र', 'परा', 'अप', 'अव', 'उप',
]);

const NATVA_POST_ALLOWED: ReadonlySet<string> = new Set(['य', 'व', 'म', 'न']);
const NATVA_ALLOWED_SUFFIX_RE =
  /(?:ेन|ानाम्|ानम्|ानि|ीनाम्|ूनाम्|ृणाम्|ृनाम्|इना|उना|इनी|उनी|ीनि|ूनि|मान[ःम्ा]?|नीय[ःम्ा]?|अनीय[ःम्ा]?|इन[ःम्ा]?)$/;
const COMPOUND_N_SECOND_MEMBERS = [
  'नाम',
  'नाथ',
  'नन्दन',
  'नित्य',
  'नर',
  'नृप',
  'नदी',
  'नगर',
  'नाश',
  'निधि',
  'निभ',
  'नेत्र',
  'निवास',
  'नयन',
  'निर्मल',
  'नाद',
] as const;
const FUTURE_SHATVA_SUFFIX_RE =
  /(?:स्यति|स्यते|स्यन्ति|स्यन्ते|स्यसि|स्यसे|स्यथ|स्यामि|स्यामः|स्यावः|स्यत्)$/;

/**
 * पद-युग्म (prev, next) के मध्य अच्, हल् एवं विसर्ग सन्धि नियमों की O(1) जाँच।
 */
export function checkInterWordSandhi(
  prev: WordToken,
  next: WordToken
): VyakaranaDefect[] {
  // पादान्त (स्पष्ट दण्ड अथवा अर्धाली मध्य पादान्त) पर सन्धि विवक्षाधीन होती है — False Positive से बचाव
  if (prev.padaIndex !== next.padaIndex || prev.isInternalPadaEnd) {
    return [];
  }

  const defects: VyakaranaDefect[] = [];
  const span = {
    start: prev.start,
    end: next.end,
    padaIndex: prev.padaIndex,
  };
  const pairText = `${prev.surface} ${next.surface}`;

  // =========================================================================
  // 1. अच्-सन्धि (स्वर सन्धि)
  // =========================================================================
  if (ACH_SVARA.has(prev.lastPhoneme) && ACH_SVARA.has(next.firstPhoneme)) {
    // प्रगृह्य (6.1.125) तथा शाकल्य/विसर्ग-लोप (8.3.17, 8.3.19) रक्षक
    if (isPragrhyaWord(prev) || isValidShakalyaOrVisargaLopaHiatus(prev, next)) {
      return defects;
    }

    const arsha = isArshaHiatusCandidate(prev, next);

    // 1.1 सवर्णदीर्घ: अकः सवर्णे दीर्घः (6.1.101)
    const g1 = SAVARNA_GROUP[prev.lastPhoneme];
    const g2 = SAVARNA_GROUP[next.firstPhoneme];
    if (g1 !== undefined && g1 === g2) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_SAVARNA_DIRGHA',
        sutraRef: 'अष्टाध्यायी 6.1.101',
        sutraText: 'अकः सवर्णे दीर्घः',
        category: 'SVARA_SANDHI',
        severity: arsha ? 'ARSHA_NOTE' : 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `सवर्ण स्वरों (${prev.lastPhoneme} + ${next.firstPhoneme}) के मध्य सवर्णदीर्घ सन्धि अपेक्षित है।`,
        span,
        isArshaCandidate: arsha,
      });
    }
    // 1.2 पररूप: एङि पररूपम् (6.1.94) — उपसर्ग + ए/ओ-आदि धातु
    else if (UPASARGAS_A_ENDING.has(prev.surface) && EN_SVARA.has(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_PARARUPA',
        sutraRef: 'अष्टाध्यायी 6.1.94',
        sutraText: 'एङि पररूपम्',
        category: 'SVARA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `अवर्णान्त उपसर्ग (${prev.surface}) के बाद ए/ओ आने पर पररूप सन्धि अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 1.3 गुण: आद्गुणः (6.1.87)
    else if (
      (prev.lastPhoneme === 'अ' || prev.lastPhoneme === 'आ') &&
      IK_SVARA.has(next.firstPhoneme)
    ) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_GUNA',
        sutraRef: 'अष्टाध्यायी 6.1.87',
        sutraText: 'आद्गुणः',
        category: 'SVARA_SANDHI',
        severity: arsha ? 'ARSHA_NOTE' : 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `अ/आ के बाद ${next.firstPhoneme} आने पर गुण सन्धि अपेक्षित है।`,
        span,
        isArshaCandidate: arsha,
      });
    }
    // 1.4 वृद्धि: वृद्धिरेचि (6.1.88)
    else if (
      (prev.lastPhoneme === 'अ' || prev.lastPhoneme === 'आ') &&
      ECH_SVARA.has(next.firstPhoneme)
    ) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_VRDDHI',
        sutraRef: 'अष्टाध्यायी 6.1.88',
        sutraText: 'वृद्धिरेचि',
        category: 'SVARA_SANDHI',
        severity: arsha ? 'ARSHA_NOTE' : 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `अ/आ के बाद एच् (${next.firstPhoneme}) आने पर वृद्धि सन्धि अपेक्षित है।`,
        span,
        isArshaCandidate: arsha,
      });
    }
    // 1.5 यण्: इको यणचि (6.1.77)
    else if (IK_SVARA.has(prev.lastPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_YAN',
        sutraRef: 'अष्टाध्यायी 6.1.77',
        sutraText: 'इको यणचि',
        category: 'SVARA_SANDHI',
        severity: arsha ? 'ARSHA_NOTE' : 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `इक् (${prev.lastPhoneme}) के बाद असवर्ण स्वर (${next.firstPhoneme}) आने पर यण् सन्धि अपेक्षित है।`,
        span,
        isArshaCandidate: arsha,
      });
    }
    // 1.6 पूर्वरूप: एङः पदान्तादति (6.1.109)
    else if (EN_SVARA.has(prev.lastPhoneme) && next.firstPhoneme === 'अ') {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_PURVARUPA',
        sutraRef: 'अष्टाध्यायी 6.1.109',
        sutraText: 'एङः पदान्तादति',
        category: 'SVARA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `पदान्त ${prev.lastPhoneme} के बाद ह्रस्व 'अ' आने पर पूर्वरूप (अवग्रह 'ऽ') अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 1.7 अयादि / लोपः शाकल्यस्य (6.1.78 / 8.3.19)
    else if (ECH_SVARA.has(prev.lastPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'AC_AYADI',
        sutraRef: 'अष्टाध्यायी 6.1.78 / 8.3.19',
        sutraText: 'एचोऽयवायावः / लोपः शाकल्यस्य',
        category: 'SVARA_SANDHI',
        severity: arsha ? 'ARSHA_NOTE' : 'WARNING',
        matchedText: pairText,
        explanationDevanagari: `एच् (${prev.lastPhoneme}) के बाद स्वर आने पर लोपः शाकल्यस्य (8.3.19) द्वारा य्/व्-लोप (विवृति) अथवा अयादि आदेश अपेक्षित है।`,
        span,
        isArshaCandidate: arsha,
      });
    }
  }

  // =========================================================================
  // 2. विसर्ग-सन्धि
  // =========================================================================
  if (prev.lastPhoneme === '\u0903') {
    const preVisarga = prev.prevLastPhoneme;

    // 2.1 एतत्तदोः सुलोपोऽकोरनञ्समासे हलि (6.1.132): सः/एषः + हल् -> स/एष
    if ((prev.surface === 'सः' || prev.surface === 'एषः') && !ACH_SVARA.has(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'VISARGA_SAH_LOPAH',
        sutraRef: 'अष्टाध्यायी 6.1.132',
        sutraText: 'एतत्तदोः सुलोपोऽकोरनञ्समासे हलि',
        category: 'VISARGA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        suggestedText: `${prev.surface.slice(0, -1)} ${next.surface}`,
        explanationDevanagari: `हल् (${next.firstPhoneme}) परे रहने पर '${prev.surface}' के विसर्ग का लोप अनिवार्य है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 2.2 भोभगोअघोअपूर्वस्य योऽशि (8.3.17): भोः/भगोः/अघोः + अश् -> विसर्ग-लोप (य् लोप)
    else if (BHO_VISARGA_PREFIXES.has(prev.surface) && ASH.has(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'VISARGA_LOPA',
        sutraRef: 'अष्टाध्यायी 8.3.17',
        sutraText: 'भोभगोअघोअपूर्वस्य योऽशि',
        category: 'VISARGA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        suggestedText: `${prev.surface.slice(0, -1)} ${next.surface}`,
        explanationDevanagari: `'${prev.surface}' के बाद अश् (${next.firstPhoneme}) आने पर विसर्ग/यकार का लोप अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 2.3 विसर्ग उत्व: अतो रोरप्लुतादप्लुते (6.1.113) एवं हशि च (6.1.114) — पुनः/प्रातः आदि रु-अव्ययों को छोड़कर
    else if (
      preVisarga === 'अ' &&
      !REPHA_VISARGA_AVYAYAS.has(prev.surface) &&
      (next.firstPhoneme === 'अ' || HASH.has(next.firstPhoneme))
    ) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'VISARGA_UTVA',
        sutraRef: next.firstPhoneme === 'अ' ? 'अष्टाध्यायी 6.1.113' : 'अष्टाध्यायी 6.1.114',
        sutraText: next.firstPhoneme === 'अ' ? 'अतो रोरप्लुतादप्लुते' : 'हशि च',
        category: 'VISARGA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `अकारोत्तर विसर्ग के बाद ${next.firstPhoneme} आने पर उत्व-गुण (ओ) अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 2.4 विसर्ग लोप: भोभगोअघोअपूर्वस्य योऽशि (8.3.17) + 8.3.19
    else if (
      (preVisarga === 'आ' && ASH.has(next.firstPhoneme)) ||
      (preVisarga === 'अ' && !REPHA_VISARGA_AVYAYAS.has(prev.surface) && ACH_SVARA.has(next.firstPhoneme) && next.firstPhoneme !== 'अ')
    ) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'VISARGA_LOPA',
        sutraRef: 'अष्टाध्यायी 8.3.17 / 8.3.19',
        sutraText: 'भोभगोअघोअपूर्वस्य योऽशि / लोपः शाकल्यस्य',
        category: 'VISARGA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        suggestedText: `${prev.surface.slice(0, -1)} ${next.surface}`,
        explanationDevanagari: `${preVisarga}ः के बाद ${next.firstPhoneme} आने पर विसर्ग का लोप अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 2.5 विसर्ग रत्व: ससजुषो रुः (8.2.66) एवं रो रि (8.3.14) — पुनः/प्रातः आदि रु-अव्ययों सहित
    else if (
      (REPHA_VISARGA_AVYAYAS.has(prev.surface) || (preVisarga !== 'अ' && preVisarga !== 'आ')) &&
      ASH.has(next.firstPhoneme)
    ) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: next.firstPhoneme === 'र' ? 'VISARGA_RO_RI' : 'VISARGA_RATVA',
        sutraRef: next.firstPhoneme === 'र' ? 'अष्टाध्यायी 8.3.14 / 6.3.111' : 'अष्टाध्यायी 8.2.66',
        sutraText: next.firstPhoneme === 'र' ? 'रो रि / ढ्रलोपे पूर्वस्य दीर्घोऽणः' : 'ससजुषो रुः',
        category: 'VISARGA_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari:
          next.firstPhoneme === 'र'
            ? `रेफ परे रहने पर विसर्ग-रेफ का लोप और पूर्व अण्-स्वर का दीर्घ अपेक्षित है।`
            : `अ/आ से भिन्न स्वरोत्तर विसर्ग के बाद अश् (${next.firstPhoneme}) आने पर रेफ (र्) अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
    // 2.5 वा शरि (8.3.36): श्/ष्/स् परे रहने पर विसर्ग वैकल्पिक रूप से यथावत् रहता है (दोष नहीं)
    else if ('शषस'.includes(next.firstPhoneme)) {
      // वा शरि (8.3.36) preserves visarga optionally before śar ('श', 'ष', 'स')
    }
    // 2.6 विसर्ग सत्व + श्चुत्व/ष्टुत्व: विसर्जनीयस्य सः (8.3.34) — मुद्रित पदच्छेद शैली हेतु WARNING
    else if ('चछटठतथ'.includes(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'VISARGA_SATVA',
        sutraRef: 'अष्टाध्यायी 8.3.34',
        sutraText: 'विसर्जनीयस्य सः',
        category: 'VISARGA_SANDHI',
        severity: 'WARNING',
        matchedText: pairText,
        explanationDevanagari: `विसर्ग के बाद '${next.firstPhoneme}' आने पर सत्व/श्चुत्व/ष्टुत्व (श्/ष्/स्) अपेक्षित है (पदच्छेद शैली में वैकल्पिक)।`,
        span,
        isArshaCandidate: false,
      });
    }
  }

  // =========================================================================
  // 3. हल्-सन्धि (व्यञ्जन सन्धि — विशिष्ट सूत्र प्रबलता क्रमेण)
  // =========================================================================
  let matchedSpecificHalSandhi = false;

  // 3.1 तोर्लि (8.4.60): तवर्ग + ल् -> ल्
  if (TAVARGA.has(prev.lastPhoneme) && next.firstPhoneme === 'ल') {
    matchedSpecificHalSandhi = true;
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_TORLI',
      sutraRef: 'अष्टाध्यायी 8.4.60',
      sutraText: 'तोर्लि',
      category: 'HAL_SANDHI',
      severity: 'ERROR',
      matchedText: pairText,
      explanationDevanagari: `पदान्त तवर्ग (${prev.lastPhoneme}्) के बाद 'ल' आने पर परसवर्ण लकार आदेश अपेक्षित है।`,
      span,
      isArshaCandidate: false,
    });
  }

  // 3.2 श्चुत्व: स्तोः श्चुना श्चुः (8.4.40) — मुद्रित पदच्छेद (e.g. तान् शरान्) हेतु WARNING
  if ((prev.lastPhoneme === 'स' || TAVARGA.has(prev.lastPhoneme)) && (next.firstPhoneme === 'श' || CHAVARGA.has(next.firstPhoneme))) {
    matchedSpecificHalSandhi = true;
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_SHCHUTVA',
      sutraRef: 'अष्टाध्यायी 8.4.40',
      sutraText: 'स्तोः श्चुना श्चुः',
      category: 'HAL_SANDHI',
      severity: 'WARNING',
      matchedText: pairText,
      explanationDevanagari: `स्/तवर्ग (${prev.lastPhoneme}्) के बाद श्/चवर्ग (${next.firstPhoneme}) आने पर श्चुत्व अपेक्षित है (पदच्छेद शैली में वैकल्पिक)।`,
      span,
      isArshaCandidate: false,
    });
  }

  // 3.3 ष्टुत्व: ष्टुना ष्टुः (8.4.41) — पदान्त टवर्ग निषेध (8.4.42) एवं 'तोः षि' (8.4.43) छोड़कर
  if (
    (prev.lastPhoneme === 'स' || TAVARGA.has(prev.lastPhoneme)) &&
    TAVARGA_RETRO.has(next.firstPhoneme)
  ) {
    matchedSpecificHalSandhi = true;
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_SHTUTVA',
      sutraRef: 'अष्टाध्यायी 8.4.41',
      sutraText: 'ष्टुना ष्टुः',
      category: 'HAL_SANDHI',
      severity: 'ERROR',
      matchedText: pairText,
      explanationDevanagari: `स्/तवर्ग (${prev.lastPhoneme}्) के बाद टवर्ग (${next.firstPhoneme}) आने पर ष्टुत्व अपेक्षित है।`,
      span,
      isArshaCandidate: false,
    });
  }

  // 3.4 ङमुडागम: ङमो ह्रस्वादचि ङमुण्नित्यम् (8.3.32)
  if (
    NGAM.has(prev.lastPhoneme) &&
    HRASVA_SVARA.has(prev.prevLastPhoneme) &&
    ACH_SVARA.has(next.firstPhoneme)
  ) {
    matchedSpecificHalSandhi = true;
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_NGAMUDAGAMA',
      sutraRef: 'अष्टाध्यायी 8.3.32',
      sutraText: 'ङमो ह्रस्वादचि ङमुण्नित्यम्',
      category: 'HAL_SANDHI',
      severity: 'ERROR',
      matchedText: pairText,
      explanationDevanagari: `ह्रस्व स्वरोत्तर पदान्त '${prev.lastPhoneme}्' के बाद स्वर (${next.firstPhoneme}) आने पर नित्य ङमुडागम (द्वित्व) अपेक्षित है।`,
      span,
      isArshaCandidate: false,
    });
  }

  // 3.5 छत्व: शश्छोऽटि (8.4.63) — वैकल्पिक होने से WARNING
  if (
    JHAY.has(prev.lastPhoneme) &&
    next.firstPhoneme === 'श' &&
    next.phonemes.length >= 2 &&
    AT_PRATYAHARA.has(next.phonemes[1] ?? '')
  ) {
    matchedSpecificHalSandhi = true;
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_CHHATVA_OPT',
      sutraRef: 'अष्टाध्यायी 8.4.63',
      sutraText: 'शश्छोऽटि',
      category: 'HAL_SANDHI',
      severity: 'WARNING',
      matchedText: pairText,
      explanationDevanagari: `झय् (${prev.lastPhoneme}्) के बाद श्+अट् होने पर वैकल्पिक छत्व (छ्) संभव है।`,
      span,
      isArshaCandidate: false,
    });
  }

  // 3.6 जश्त्व (8.2.39) एवं चर्त्व (8.4.55) — विशिष्ट श्चुत्व/ष्टुत्व/तोर्लि/छत्व बाधित न होने पर
  if (!matchedSpecificHalSandhi && JHAL.has(prev.lastPhoneme)) {
    const isHardStop = 'कचटतप'.includes(prev.lastPhoneme);
    const isSoftStop = 'गजडदब'.includes(prev.lastPhoneme);

    if (isHardStop && ASH.has(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'HAL_JASHTVA',
        sutraRef: 'अष्टाध्यायी 8.2.39',
        sutraText: 'झलां जशोऽन्ते',
        category: 'HAL_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `अश् (${next.firstPhoneme}) परे रहने पर पदान्त अघोष झल् (${prev.lastPhoneme}्) का जश्त्व (तृतीय वर्ण) अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    } else if (isSoftStop && KHAR.has(next.firstPhoneme)) {
      defects.push({
        domain: 'VYAKARANA',
        ruleId: 'HAL_CHARTVA',
        sutraRef: 'अष्टाध्यायी 8.4.55',
        sutraText: 'खरि च',
        category: 'HAL_SANDHI',
        severity: 'ERROR',
        matchedText: pairText,
        explanationDevanagari: `खर् (${next.firstPhoneme}) परे रहने पर जश् (${prev.lastPhoneme}्) का चर्त्व (प्रथम वर्ण) अपेक्षित है।`,
        span,
        isArshaCandidate: false,
      });
    }
  }

  // 3.7 मोऽनुस्वारः (8.3.23): पदान्त म् + हल् -> अनुस्वार
  if (prev.lastPhoneme === 'म' && !ACH_SVARA.has(next.firstPhoneme)) {
    defects.push({
      domain: 'VYAKARANA',
      ruleId: 'HAL_MO_ANUSVARA',
      sutraRef: 'अष्टाध्यायी 8.3.23',
      sutraText: 'मोऽनुस्वारः',
      category: 'HAL_SANDHI',
      severity: 'ERROR',
      matchedText: pairText,
      explanationDevanagari: `हल् (${next.firstPhoneme}) परे रहने पर पदान्त 'म्' को अनुस्वार ('ं') अपेक्षित है।`,
      span,
      isArshaCandidate: false,
    });
  }

  return defects.map((d) => {
    const suggestion = d.suggestedText ?? suggestSandhiCorrection(d.ruleId, prev, next);
    return suggestion !== undefined ? { ...d, suggestedText: suggestion } : d;
  });
}

/**
 * समानपद णत्व (8.4.1, 8.4.2; पदान्त निषेध 8.4.37) एवं षत्व (8.3.59) की O(k) जाँच।
 */
export function checkIntraWordNatvaShatva(token: WordToken): VyakaranaDefect[] {
  const defects: VyakaranaDefect[] = [];
  const p = token.phonemes;

  // 1. णत्व: रषाभ्यां नो णः समानपदे (8.4.1) + अट्कुप्वाङ्नुम्व्यवायेऽपि (8.4.2) + त्रिपादी 8.3.24 निषेध
  const natvaSuffixMatch = NATVA_ALLOWED_SUFFIX_RE.exec(token.surface);
  let natvaTriggerActive = false;
  let seenNaCount = 0;

  for (let i = 0; i < p.length; i++) {
    const ph = p[i];
    if (ph === undefined) continue;

    if (ph === 'र' || ph === 'ष' || ph === 'ऋ' || ph === 'ॠ') {
      natvaTriggerActive = true;
      continue;
    }

    if (ph === 'न') {
      // Find corresponding 'न' char offset in token.surface (1-to-1 with phonemes 'न')
      seenNaCount++;
      let nCharPos = -1;
      let count = 0;
      for (let c = 0; c < token.surface.length; c++) {
        if (token.surface[c] === 'न') {
          count++;
          if (count === seenNaCount) {
            nCharPos = c;
            break;
          }
        }
      }

      if (natvaTriggerActive) {
        // पदान्त न् पर णत्व निषेध (पदान्तस्य 8.4.37) — e.g., रामान्, नरान्
        const isPadantaN = i === p.length - 1;
        const postPh = p[i + 1] ?? '';
        // 8.3.24 (नश्चापदान्तस्य झलि): झल् परे रहने पर नकार को अनुस्वार होता है, णत्व नहीं (e.g., कुर्वन्ति, रमन्ते, भ्रान्त)
        const postAllowedForNatva = ACH_SVARA.has(postPh) || NATVA_POST_ALLOWED.has(postPh);
        const isCompoundMemberAtN =
          nCharPos >= 0 &&
          COMPOUND_N_SECOND_MEMBERS.some((member) =>
            member === 'नाम'
              ? token.surface.startsWith('नाम', nCharPos) && !token.surface.startsWith('नाम्', nCharPos)
              : token.surface.startsWith(member, nCharPos)
          );
        const inVerifiedSuffix =
          natvaSuffixMatch !== null && nCharPos >= natvaSuffixMatch.index;
        const stemCandidate =
          natvaSuffixMatch !== null ? token.surface.slice(0, natvaSuffixMatch.index) : '';
        const natvaFixedSurface =
          nCharPos >= 0
            ? `${token.surface.slice(0, nCharPos)}ण${token.surface.slice(nCharPos + 1)}`
            : '';
        const isConfirmedSamanapada =
          stemCandidate.length > 0 &&
          !isLikelySamasaCompound(stemCandidate) &&
          (isKnownSubantaStem(stemCandidate) || isExactPadantaForm(natvaFixedSurface));

        if (
          !isPadantaN &&
          postAllowedForNatva &&
          inVerifiedSuffix &&
          !isCompoundMemberAtN &&
          isConfirmedSamanapada
        ) {
          defects.push({
            domain: 'VYAKARANA',
            ruleId: 'INTRA_NATVA',
            sutraRef: 'अष्टाध्यायी 8.4.1 / 8.4.2',
            sutraText: 'रषाभ्यां नो णः समानपदे / अट्कुप्वाङ्नुम्व्यवायेऽपि',
            category: 'NATVA_SHATVA',
            severity: 'WARNING', // समास/विभक्ति-सीमा में अपवाद (क्षुभ्नादि 8.4.39) संभव
            matchedText: token.surface,
            explanationDevanagari: `समानपद में ऋ/र्/ष् के अनन्तर अव्यवहित 'न' के स्थान पर 'ण' (णत्व) की समीक्षा अपेक्षित है।`,
            span: { start: token.start, end: token.end, padaIndex: token.padaIndex },
            isArshaCandidate: false,
          });
          natvaTriggerActive = false;
          continue;
        }
      }
      if (!NATVA_ALLOWED_INTERVENING.has(ph)) {
        natvaTriggerActive = false;
      }
      continue;
    }

    // 8.3.24 (नश्चापदान्तस्य झलि): झल् परे अनुस्वार णत्व-व्यवधान नहीं बन सकता
    if (ph === '\u0902') {
      if (JHAL.has(p[i + 1] ?? '')) {
        natvaTriggerActive = false;
      }
      continue;
    }

    if (natvaTriggerActive && !NATVA_ALLOWED_INTERVENING.has(ph)) {
      natvaTriggerActive = false;
    }
  }

  // 2. षत्व: आदेशप्रत्यययोः (8.3.59) — इण्/कवर्ग + पदान्त सप्तमी 'सु' अथवा तिङन्त भविष्यत् 'स्यति/स्यते...'
  for (let i = 1; i < p.length - 1; i++) {
    const prevPh = p[i - 1];
    const currPh = p[i];
    const nextPh = p[i + 1];

    if (prevPh !== undefined && IN_KU_SHATVA.has(prevPh) && currPh === 'स') {
      const isLocativeSu = nextPh === 'उ' && i + 1 === p.length - 1;
      const isFutureSya = nextPh === 'य' && FUTURE_SHATVA_SUFFIX_RE.test(token.surface);

      if (isLocativeSu || isFutureSya) {
        // e.g., नदीसु -> नदीषु, करिस्यति -> करिष्यति
        defects.push({
          domain: 'VYAKARANA',
          ruleId: 'INTRA_SHATVA',
          sutraRef: 'अष्टाध्यायी 8.3.59',
          sutraText: 'आदेशप्रत्यययोः',
          category: 'NATVA_SHATVA',
          severity: 'WARNING',
          matchedText: token.surface,
          explanationDevanagari: `इण्/कवर्ग (${prevPh}) के अनन्तर प्रत्यय-सकार ('स${nextPh}') के स्थान पर मूर्धन्य 'ष' (षत्व) अपेक्षित है।`,
          span: { start: token.start, end: token.end, padaIndex: token.padaIndex },
          isArshaCandidate: false,
        });
        break;
      }
    }
  }

  return defects;
}
