import type { VyakaranaDefect, WordToken } from './vyakaranaTypes';
import {
  analyzeKtvaLyapCandidate,
  getVibhaktiSupport,
  isVerifiedLyapForm,
} from '@/lib/panini/paniniKnowledgeLink';

const EXCLUDED_KTVA_WORDS: ReadonlySet<string> = new Set([
  'विदित्वा',
  'वित्त्वा',
  'सुप्त्वा',
  'सुत्वा',
  'प्रीत्वा',
  'प्रोत्वा',
  'सत्त्वा',
  'तत्त्वा',
  'प्रभुत्वा',
  'विभुत्वा',
  'निजत्वा',
  'लघुत्वा',
  'सुखत्वा',
]);

const SAHA_YOGA_AVYAYAS: ReadonlySet<string> = new Set(['सह', 'साकम्', 'सार्धम्', 'समम्']);
const NAMAH_YOGA_AVYAYAS: ReadonlySet<string> = new Set(['नमः', 'स्वस्ति', 'स्वाहा', 'स्वधा', 'वषट्']);

const FINITE_VERB_ENDING_RE = /(?:न्ते|[िइ]रे|ति|न्ति)$/;
const TRITIYA_PRONOUNS: ReadonlySet<string> = new Set([
  'तेन',
  'तया',
  'मया',
  'त्वया',
  'अनेन',
  'अनया',
  'येन',
  'यया',
  'केन',
  'कया',
]);
const LIKELY_TRITIYA_SUFFIX_RE = /(?:ेन|ेण|िणा|िना|ाभ्याम्|ाभ्यां|भिः|[ैऐ]ः|या|मया)$/;
const OBLIQUE_CASE_FOR_SAHA_RE = /(?:स्य|स्यः|ाय|ात्|े)$/;

const SHASHTHI_PLURAL_RE = /(?:[आईऊऋाीूृ][नण]ाम्|[आईऊऋाीूृ][नण]ां|(?:[ेए]षा|आसा)[म्ं])$/;
const PRATHAMA_M_PRONOUNS: ReadonlySet<string> = new Set([
  'अहम्',
  'अहं',
  'त्वम्',
  'त्वं',
  'वयम्',
  'वयं',
  'यूयम्',
  'यूयं',
]);
const UNAMBIGUOUS_DVITIYA_RE =
  /^(?!.*(?:ता|ना|णा|षा|सा)[म्ं]$).+(?:[^ाीूृेैोौ्]|[िुइउ])(?:म्|ं)$/;

function isLikelyTritiyaToken(surface: string): boolean {
  const nextSupport = getVibhaktiSupport(surface);
  if (nextSupport !== null) {
    return nextSupport.isTritiya;
  }
  return TRITIYA_PRONOUNS.has(surface) || LIKELY_TRITIYA_SUFFIX_RE.test(surface);
}

/**
 * सुबन्त-तिङन्त एवं कारक/अन्वय संकेत (O(w)):
 * काव्य में पदक्रम स्वतंत्र होने के कारण ये संकेत WARNING / ARSHA_NOTE के रूप में चिह्नित किए जाते हैं।
 */
export function checkMorphologyAndKarakaCues(tokens: readonly WordToken[]): VyakaranaDefect[] {
  const defects: VyakaranaDefect[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === undefined) continue;

    // 1. समासेऽनञ्पूर्वे क्त्वो ल्यप् (7.1.37): उपसर्गपूर्वक धातु में 'त्वा' के स्थान पर 'य' (ल्यप्)
    if (
      tok.surface.endsWith('त्वा') &&
      tok.surface.length > 4 &&
      !EXCLUDED_KTVA_WORDS.has(tok.surface) &&
      !tok.surface.startsWith('अ') &&
      !isVerifiedLyapForm(tok.surface)
    ) {
      const ktvaResult = analyzeKtvaLyapCandidate(tok.surface);
      if (ktvaResult === 'PREFIXED_KTVA_DEFECT') {
        defects.push({
          domain: 'VYAKARANA',
          ruleId: 'MORPH_KTVA_LYAP',
          sutraRef: 'अष्टाध्यायी 7.1.37',
          sutraText: 'समासेऽनञ्पूर्वे क्त्वो ल्यप्',
          category: 'MORPHOLOGY_KARAKA',
          severity: 'ARSHA_NOTE',
          matchedText: tok.surface,
          explanationDevanagari: `उपसर्गपूर्वक '${tok.surface}' में क्त्वा ('त्वा') आर्ष-प्रयोग संभावित है; लौकिक में ल्यप् ('य') अपेक्षित है।`,
          span: { start: tok.start, end: tok.end, padaIndex: tok.padaIndex },
          isArshaCandidate: true,
        });
      }
    }

    // 2. सहयुक्तेऽप्रधाने (2.3.19): सह/साकम्/सार्धम् के ठीक पूर्व पद में तृतीया संकेत
    if (SAHA_YOGA_AVYAYAS.has(tok.surface) && i > 0) {
      const next = tokens[i + 1];
      const nextHasTritiya =
        next !== undefined && next.padaIndex === tok.padaIndex && isLikelyTritiyaToken(next.surface);

      const prev = tokens[i - 1];
      if (
        !nextHasTritiya &&
        prev !== undefined &&
        prev.padaIndex === tok.padaIndex &&
        !prev.isInternalPadaEnd &&
        !FINITE_VERB_ENDING_RE.test(prev.surface) &&
        !isLikelyTritiyaToken(prev.surface) &&
        OBLIQUE_CASE_FOR_SAHA_RE.test(prev.surface)
      ) {
        const support = getVibhaktiSupport(prev.surface);
        const isWrongCase =
          support === null || (!support.isTritiya && support.isExclusiveWrongCase);
        if (isWrongCase) {
          defects.push({
            domain: 'VYAKARANA',
            ruleId: 'KARAKA_SAHA_TRITIYA',
            sutraRef: 'अष्टाध्यायी 2.3.19',
            sutraText: 'सहयुक्तेऽप्रधाने',
            category: 'MORPHOLOGY_KARAKA',
            severity: 'WARNING',
            matchedText: `${prev.surface} ${tok.surface}`,
            explanationDevanagari: `'${tok.surface}' के योग में पूर्वपद '${prev.surface}' में तृतीया विभक्ति अपेक्षित है; अन्वय जाँचें।`,
            span: { start: prev.start, end: tok.end, padaIndex: tok.padaIndex },
            isArshaCandidate: false,
          });
        }
      }
    }

    // 3. नमःस्वस्तिस्वाहास्वधालंवषड्योगाच्च (2.3.16): चतुर्थी विभक्ति संकेत
    if (NAMAH_YOGA_AVYAYAS.has(tok.surface) && i > 0) {
      const prev = tokens[i - 1];
      if (
        prev !== undefined &&
        prev.padaIndex === tok.padaIndex &&
        !prev.isInternalPadaEnd &&
        /(म्|ं)$/.test(prev.surface) &&
        !prev.surface.endsWith('भ्याम्') &&
        !SHASHTHI_PLURAL_RE.test(prev.surface) &&
        !PRATHAMA_M_PRONOUNS.has(prev.surface)
      ) {
        const support = getVibhaktiSupport(prev.surface);
        const isWrongDvitiya =
          support !== null
            ? !support.isChaturthi && support.isExclusiveWrongCase
            : UNAMBIGUOUS_DVITIYA_RE.test(prev.surface);
        if (isWrongDvitiya) {
          defects.push({
            domain: 'VYAKARANA',
            ruleId: 'KARAKA_NAMAH_CHATURTHI',
            sutraRef: 'अष्टाध्यायी 2.3.16',
            sutraText: 'नमःस्वस्तिस्वाहास्वधालंवषड्योगाच्च',
            category: 'MORPHOLOGY_KARAKA',
            severity: 'WARNING',
            matchedText: `${prev.surface} ${tok.surface}`,
            explanationDevanagari: `'${tok.surface}' के योग में चतुर्थी विभक्ति अपेक्षित है; '${prev.surface}' के अन्वय की जाँच करें।`,
            span: { start: prev.start, end: tok.end, padaIndex: tok.padaIndex },
            isArshaCandidate: false,
          });
        }
      }
    }
  }

  return defects;
}
