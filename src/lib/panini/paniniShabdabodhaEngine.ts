/**
 * First-principles Pāṇinian Śābdabodha, Kāraka-Ākāṅkṣā, Anvaya,
 * Varṇa-Vinyāsa, Śabdālaṅkāra & Saṅkhyākāra Engine (100% Deterministic).
 *
 * Uses Aṣṭādhyāyī rules (`1.4.23–1.4.55` Kāraka, `2.3.*` Vibhakti,
 * `1.4.56–1.4.60` Avyaya/Upasarga, `अङ्कानां वामतो गतिः` Saṅkhyā)
 * and Pāṇinian phonology without external AI APIs or scraped corpora.
 */

import {
  ACH_SVARA,
  CONSONANTS,
  decomposeDevanagari,
} from '@/lib/grammar/devanagariPhonology';
import { normalizePaninianScript } from '@/lib/panini/paniniCategoryGuards';
import { synthesizeSandhi } from '@/lib/panini/paniniSandhiSamasaEngine';
import { analyzeUnknownSubantaForm } from '@/lib/panini/paniniSubantaEngine';
import { patternOfSyllables, scanShikshaSyllables } from '@/lib/prosody/ShastraDrivenProsodyEngine';

export type ShabdabodhaPos = 'TIN' | 'SUBANTA' | 'KRIDANTA' | 'AVYAYA';

export type KarakaRoleId =
  | 'KRIYA'
  | 'KARTA'
  | 'KARMA'
  | 'KARANA'
  | 'SAMPRADANA'
  | 'APADANA'
  | 'SAMBANDHA'
  | 'ADHIKARANA'
  | 'SAMBODHANA'
  | 'AVYAYA';

export interface AksharaWordBreakdown {
  readonly surface: string;
  readonly phonemes: ReadonlyArray<string>;
  readonly aksharaCount: number;
  readonly svaraCount: number;
  readonly vyanjanaCount: number;
  readonly laghuGuru: string;
}

export interface ShabdabodhaTokenAnalysis {
  readonly index: number;
  readonly surface: string;
  readonly baseGuess: string;
  readonly pos: ShabdabodhaPos;
  readonly vibhaktiIndex: number | null; // 0..7
  readonly vachanaIndex: number | null; // 0..2
  readonly linga: 'P' | 'S' | 'N' | null;
  readonly karakaRole: KarakaRoleId;
  readonly karakaLabel: string;
  readonly grammarTag: string;
  readonly sutraRefs: ReadonlyArray<string>;
  readonly akshara: AksharaWordBreakdown;
}

export interface KarakaDependencyGroup {
  readonly role: KarakaRoleId;
  readonly sanskritLabel: string;
  readonly englishLabel: string;
  readonly sutraRef: string;
  readonly words: ReadonlyArray<ShabdabodhaTokenAnalysis>;
}

export interface AkankshaStep {
  readonly stepNumber: number;
  readonly question: string;
  readonly karakaLabel: string;
  readonly answerWords: ReadonlyArray<string>;
  readonly sutraRef: string;
}

export interface AlankaraMatch {
  readonly type: 'छेकानुप्रासः' | 'वृत्त्यनुप्रासः' | 'अन्त्यानुप्रासः' | 'यमकम्';
  readonly english: string;
  readonly evidence: string;
  readonly explanation: string;
}

export interface SankhyaSynthesisResult {
  readonly inputDigits: string;
  readonly devanagariDigits: string;
  readonly sanskritWord: string;
  readonly neuterOrOrdinalHint: string;
  readonly breakdownSteps: ReadonlyArray<string>;
}

export interface ShabdabodhaAnalysis {
  readonly rawInput: string;
  readonly padacchedaTokens: ReadonlyArray<string>;
  readonly words: ReadonlyArray<ShabdabodhaTokenAnalysis>;
  readonly rootVerb: ShabdabodhaTokenAnalysis | null;
  readonly karakaGroups: ReadonlyArray<KarakaDependencyGroup>;
  readonly akankshaChain: ReadonlyArray<AkankshaStep>;
  readonly anvayaSentence: string;
  readonly aksharaSummary: {
    readonly totalAksharas: number;
    readonly totalSvaras: number;
    readonly totalVyanjanas: number;
    readonly totalVarnas: number;
    readonly laghuGuruPattern: string;
  };
  readonly alankaras: ReadonlyArray<AlankaraMatch>;
  readonly detectedNumbers: ReadonlyArray<SankhyaSynthesisResult>;
}

const KNOWN_AVYAYAS: Readonly<Record<string, { readonly meaning: string; readonly upapadaVibhakti?: number; readonly sutra: string }>> = {
  च: { meaning: 'चार्थे समुच्चयः', sutra: '1.4.57' },
  एव: { meaning: 'अवधारणार्थकम् अव्ययम्', sutra: '1.4.57' },
  तु: { meaning: 'भेदद्योतकम् अव्ययम्', sutra: '1.4.57' },
  अपि: { meaning: 'अपि सम्भावने / समुच्चये', sutra: '1.4.57' },
  हि: { meaning: 'हेत्वर्थकम् अव्ययम्', sutra: '1.4.57' },
  न: { meaning: 'निषेधार्थकम् अव्ययम्', sutra: '1.4.57' },
  मा: { meaning: 'माङ् निषेधे', sutra: '3.3.175' },
  नमः: { meaning: 'नमःस्वस्तिस्वाहास्वधालंवषड्योगाच्च (चतुर्थ्यपेक्षा)', upapadaVibhakti: 3, sutra: '2.3.16' },
  स्वस्ति: { meaning: 'चतुर्थ्युपपदयोगः', upapadaVibhakti: 3, sutra: '2.3.16' },
  सह: { meaning: 'सहयुक्तेऽप्रधाने (तृतीयापेक्षा)', upapadaVibhakti: 2, sutra: '2.3.19' },
  साकम्: { meaning: 'सहार्थे तृतीया', upapadaVibhakti: 2, sutra: '2.3.19' },
  विना: { meaning: 'पृथग्विनानानाभिस्तृतीयान्यतरस्याम् (२/३/५)', upapadaVibhakti: 1, sutra: '2.3.32' },
  सर्वत्र: { meaning: 'सप्तम्यन्तः तद्धिताव्ययम् (त्रल्)', sutra: '5.3.10' },
  यत्र: { meaning: 'स्थानवाचकम् अव्ययम् (त्रल्)', sutra: '5.3.10' },
  तत्र: { meaning: 'स्थानवाचकम् अव्ययम् (त्रल्)', sutra: '5.3.10' },
  कुत्र: { meaning: 'प्रश्नार्थक-स्थान-अव्ययम्', sutra: '5.3.13' },
  यदा: { meaning: 'कालवाचकम् अव्ययम् (दा)', sutra: '5.3.15' },
  तदा: { meaning: 'कालवाचकम् अव्ययम् (दा)', sutra: '5.3.15' },
  सर्वदा: { meaning: 'कालवाचकम् अव्ययम् (दा)', sutra: '5.3.15' },
  सदा: { meaning: 'कालवाचकम् अव्ययम्', sutra: '5.3.15' },
  तथा: { meaning: 'प्रकारवाचकम् अव्ययम् (थाल्)', sutra: '5.3.23' },
  यथा: { meaning: 'प्रकारवाचकम् अव्ययम् (थाल्)', sutra: '5.3.23' },
  एवम्: { meaning: 'प्रकारवाचकम् अव्ययम्', sutra: '1.1.37' },
  अद्य: { meaning: 'अद्यतन-काल-अव्ययम्', sutra: '5.3.22' },
  श्वः: { meaning: 'भविष्यत्-काल-अव्ययम्', sutra: '1.1.37' },
  ह्यः: { meaning: 'भूत-काल-अव्ययम्', sutra: '1.1.37' },
  अत्र: { meaning: 'इदं + त्रल् (सप्तम्यर्थम्)', sutra: '5.3.10' },
  किम्: { meaning: 'प्रश्नार्थक-अव्ययम् / सर्वनाम', sutra: '1.1.27' },
};

const KNOWN_TINANTA_VERBS: Readonly<Record<string, { readonly dhatu: string; readonly lakara: string; readonly tag: string; readonly sutras: ReadonlyArray<string> }>> = {
  अस्ति: { dhatu: 'अस् (अदादि 02)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '2.4.72', '3.4.78'] },
  सन्ति: { dhatu: 'अस् (अदादि 02)', lakara: 'लट्', tag: 'लट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.2.123', '6.4.111'] },
  असि: { dhatu: 'अस् (अदादि 02)', lakara: 'लट्', tag: 'लट् मध्यम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.4.78'] },
  अस्मि: { dhatu: 'अस् (अदादि 02)', lakara: 'लट्', tag: 'लट् उत्तम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.4.78'] },
  आसीत्: { dhatu: 'अस् (अदादि 02)', lakara: 'लङ्', tag: 'लङ् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.111', '7.3.96'] },
  अकुर्वत: { dhatu: 'कृ (तनादि 08)', lakara: 'लङ्', tag: 'लङ् प्रथम बहुवचन आत्मनेपदी', sutras: ['3.2.111', '3.1.79', '6.4.71'] },
  करोति: { dhatu: 'कृ (तनादि 08)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.79', '7.3.84'] },
  कुर्वन्ति: { dhatu: 'कृ (तनादि 08)', lakara: 'लट्', tag: 'लट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.2.123', '6.4.110'] },
  गच्छति: { dhatu: 'गम् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '7.3.77', '3.1.68'] },
  गच्छन्ति: { dhatu: 'गम् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.2.123', '7.3.77'] },
  भवति: { dhatu: 'भू (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.68', '7.3.84', '6.1.78'] },
  भवन्ति: { dhatu: 'भू (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.2.123', '3.1.68'] },
  भवेत्: { dhatu: 'भू (भ्वादि 01)', lakara: 'विधिलिङ्', tag: 'विधिलिङ् प्रथम एकवचन', sutras: ['3.3.161', '3.4.103'] },
  पठति: { dhatu: 'पठ् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.68'] },
  लिखति: { dhatu: 'लिख् (तुदादि 06)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.77'] },
  वदति: { dhatu: 'वद् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.68'] },
  तिष्ठति: { dhatu: 'ष्ठा (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '7.3.78'] },
  पश्यति: { dhatu: 'दृश् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '7.3.78'] },
  ददाति: { dhatu: 'दा (जुहोत्यादि 03)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '2.4.75'] },
  कथयति: { dhatu: 'कथ् (चुरादि 10)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '3.1.25'] },
  नमति: { dhatu: 'णम् (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '6.1.65'] },
  जयति: { dhatu: 'जि (भ्वादि 01)', lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.123', '7.3.84', '6.1.78'] },
  // Classical Liṭ (Perfect, 3.2.115 परोक्षे लिट् + 6.1.8 लिटि धातोरनभ्यासस्य)
  परिपप्रच्छ: { dhatu: 'परि+प्रच्छ् (तुदादि 06)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '7.4.59'] },
  पप्रच्छ: { dhatu: 'प्रच्छ् (तुदादि 06)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8'] },
  जगाम: { dhatu: 'गम् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '7.4.62'] },
  उवाच: { dhatu: 'वच् (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.15', '6.1.8'] },
  प्रोवाच: { dhatu: 'प्र+वच् (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.15', '6.1.87'] },
  ऊचुः: { dhatu: 'वच् (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.2.115', '6.1.15'] },
  बभूव: { dhatu: 'भू (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.4.88', '7.4.73'] },
  चकार: { dhatu: 'कृ (तनादि 08)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '7.2.115'] },
  ददर्श: { dhatu: 'दृश् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '7.3.86'] },
  तस्थौ: { dhatu: 'स्था (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '7.1.34'] },
  ददौ: { dhatu: 'दा (जुहोत्यादि 03)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '7.1.34'] },
  ययौ: { dhatu: 'या (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '7.1.34'] },
  पपात: { dhatu: 'पत् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8'] },
  शुश्राव: { dhatu: 'श्रु (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '7.2.115'] },
  जग्राह: { dhatu: 'ग्रह् (क्र्यादि 09)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8'] },
  जज्ञे: { dhatu: 'जन् (दिवादि 04)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन आत्मनेपदी', sutras: ['3.2.115', '6.1.8', '6.4.98'] },
  मेने: { dhatu: 'मन् (दिवादि 04)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन आत्मनेपदी', sutras: ['3.2.115', '6.4.120'] },
  बभाषे: { dhatu: 'भाष् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन आत्मनेपदी', sutras: ['3.2.115', '6.1.8'] },
  चचार: { dhatu: 'चर् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8'] },
  ननाम: { dhatu: 'णम् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8', '6.1.65'] },
  जघान: { dhatu: 'हन् (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '7.3.55'] },
  ररक्ष: { dhatu: 'रक्ष् (भ्वादि 01)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.2.115', '6.1.8'] },
  आह: { dhatu: 'ब्रू (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.4.84'] },
  प्राह: { dhatu: 'प्र+ब्रू (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम एकवचन परस्मैपदी', sutras: ['3.4.84'] },
  आहुः: { dhatu: 'ब्रू (अदादि 02)', lakara: 'लिट्', tag: 'लिट् प्रथम बहुवचन परस्मैपदी', sutras: ['3.4.84'] },
};

const TINANTA_SUFFIX_RULES: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly lakara: string;
  readonly tag: string;
  readonly sutra: string;
}> = [
  { pattern: /(?:िष्यति|ष्यति|स्यति)$/, lakara: 'लृट्', tag: 'लृट् प्रथम एकवचन परस्मैपदी', sutra: '3.3.13' },
  { pattern: /(?:िष्यन्ति|ष्यन्ति|स्यन्ति)$/, lakara: 'लृट्', tag: 'लृट् प्रथम बहुवचन परस्मैपदी', sutra: '3.3.13' },
  { pattern: /(?:ति)$/, lakara: 'लट्', tag: 'लट् प्रथम एकवचन परस्मैपदी', sutra: '3.2.123' },
  { pattern: /(?:न्ति)$/, lakara: 'लट्', tag: 'लट् प्रथम बहुवचन परस्मैपदी', sutra: '3.2.123' },
  { pattern: /(?:सि)$/, lakara: 'लट्', tag: 'लट् मध्यम एकवचन परस्मैपदी', sutra: '3.2.123' },
  { pattern: /(?:मि)$/, lakara: 'लट्', tag: 'लट् उत्तम एकवचन परस्मैपदी', sutra: '3.2.123' },
  { pattern: /(?:वः|मः)$/, lakara: 'लट्', tag: 'लट् उत्तम द्विवचन/बहुवचन', sutra: '3.2.123' },
  { pattern: /(?:न्ते)$/, lakara: 'लट्', tag: 'लट् प्रथम बहुवचन आत्मनेपदी', sutra: '3.2.123' },
  { pattern: /(?:्यते|ते)$/, lakara: 'लट् / कर्मणि', tag: 'तिङन्त आत्मनेपदी (एकवचन)', sutra: '3.4.78' },
  { pattern: /(?:तु|न्ताम्)$/, lakara: 'लोट्', tag: 'लोट् आज्ञार्थ-तिङन्तम्', sutra: '3.3.162' },
  { pattern: /(?:ेत्|ेयुः)$/, lakara: 'विधिलिङ्', tag: 'विधिलिङ् तिङन्तम्', sutra: '3.3.161' },
];

const VIBHAKTI_SHORT_LABELS: ReadonlyArray<string> = [
  'प्रथमा',
  'द्वितीया',
  'तृतीया',
  'चतुर्थी',
  'पञ्चमी',
  'षष्ठी',
  'सप्तमी',
  'सम्बोधनम्',
];

const VACHANA_SHORT_LABELS: ReadonlyArray<string> = ['एकवचनम्', 'द्विवचनम्', 'बहुवचनम्'];

const KARAKA_META: Readonly<
  Record<
    KarakaRoleId,
    { readonly sanskrit: string; readonly english: string; readonly sutra: string; readonly questionWord: string }
  >
> = {
  KRIYA: { sanskrit: 'क्रियापदम् (तिङन्तम्)', english: 'Root Verb / Predicate', sutra: '3.4.78', questionWord: '' },
  SAMBODHANA: { sanskrit: 'सम्बोधनम्', english: 'Vocative Address', sutra: '2.3.47', questionWord: 'कम् प्रति?' },
  ADHIKARANA: { sanskrit: 'अधिकरणम् (सप्तमी)', english: 'Locative (Place / Time)', sutra: '1.4.45 / 2.3.36', questionWord: 'कुत्र / कस्मिन्?' },
  KARTA: { sanskrit: 'कर्ता (प्रथमा)', english: 'Agent / Subject', sutra: '1.4.54 / 2.3.46', questionWord: 'कः / के?' },
  APADANA: { sanskrit: 'अपादानम् (पञ्चमी)', english: 'Ablative (Source / Separation)', sutra: '1.4.24 / 2.3.28', questionWord: 'कस्मात्?' },
  SAMPRADANA: { sanskrit: 'सम्प्रदानम् (चतुर्थी)', english: 'Recipient / Beneficiary', sutra: '1.4.32 / 2.3.13', questionWord: 'कस्मै / काभ्यः?' },
  KARANA: { sanskrit: 'करणम् (तृतीया)', english: 'Instrument / Means', sutra: '1.4.42 / 2.3.18', questionWord: 'केन / कया?' },
  SAMBANDHA: { sanskrit: 'सम्बन्धः (षष्ठी)', english: 'Genitive / Possessive', sutra: '2.3.50', questionWord: 'कस्य / केषाम्?' },
  KARMA: { sanskrit: 'कर्म (द्वितीया)', english: 'Object / Patient', sutra: '1.4.49 / 2.3.2', questionWord: 'किम् / कम्?' },
  AVYAYA: { sanskrit: 'अव्ययम् / निपातः', english: 'Indeclinable / Particle', sutra: '1.1.37', questionWord: 'कथम्?' },
};

function computeAksharaWord(surface: string): AksharaWordBreakdown {
  const phonemes = decomposeDevanagari(surface);
  let svaraCount = 0;
  let vyanjanaCount = 0;
  for (const ph of phonemes) {
    if (ACH_SVARA.has(ph)) svaraCount += 1;
    else if (CONSONANTS.has(ph)) vyanjanaCount += 1;
  }
  const syls = scanShikshaSyllables(surface).syllables;
  const laghuGuru = patternOfSyllables(syls) || '—';
  return {
    surface,
    phonemes,
    aksharaCount: syls.length || svaraCount,
    svaraCount,
    vyanjanaCount,
    laghuGuru,
  };
}

function vibhaktiToKaraka(vibhaktiIdx: number): KarakaRoleId {
  switch (vibhaktiIdx) {
    case 0: return 'KARTA';
    case 1: return 'KARMA';
    case 2: return 'KARANA';
    case 3: return 'SAMPRADANA';
    case 4: return 'APADANA';
    case 5: return 'SAMBANDHA';
    case 6: return 'ADHIKARANA';
    case 7: return 'SAMBODHANA';
    default: return 'KARTA';
  }
}

function analyzeSingleWord(word: string, index: number): ShabdabodhaTokenAnalysis {
  const clean = normalizePaninianScript(word).text;
  const akshara = computeAksharaWord(clean);

  // 1. Known Avyaya / Upapada
  const avyaya = KNOWN_AVYAYAS[clean];
  if (avyaya) {
    return {
      index,
      surface: clean,
      baseGuess: clean,
      pos: 'AVYAYA',
      vibhaktiIndex: null,
      vachanaIndex: null,
      linga: null,
      karakaRole: 'AVYAYA',
      karakaLabel: avyaya.meaning,
      grammarTag: 'अव्ययम् (अलिङ्गम्)',
      sutraRefs: [avyaya.sutra],
      akshara,
    };
  }

  // 2. Known or rule-matched Tiṅanta Verb
  const knownVerb = KNOWN_TINANTA_VERBS[clean];
  if (knownVerb) {
    return {
      index,
      surface: clean,
      baseGuess: knownVerb.dhatu,
      pos: 'TIN',
      vibhaktiIndex: null,
      vachanaIndex: null,
      linga: null,
      karakaRole: 'KRIYA',
      karakaLabel: KARAKA_META.KRIYA.sanskrit,
      grammarTag: `${knownVerb.dhatu} · ${knownVerb.tag}`,
      sutraRefs: knownVerb.sutras,
      akshara,
    };
  }

  for (const rule of TINANTA_SUFFIX_RULES) {
    if (rule.pattern.test(clean) && clean.length >= 3) {
      return {
        index,
        surface: clean,
        baseGuess: clean.replace(rule.pattern, ''),
        pos: 'TIN',
        vibhaktiIndex: null,
        vachanaIndex: null,
        linga: null,
        karakaRole: 'KRIYA',
        karakaLabel: KARAKA_META.KRIYA.sanskrit,
        grammarTag: rule.tag,
        sutraRefs: [rule.sutra, '3.4.78'],
        akshara,
      };
    }
  }

  // 3. Kṛdanta Avyaya (तुमुन् / क्त्वा / ल्यप्)
  if (/तुम्$/.test(clean) && clean.length >= 4) {
    return {
      index,
      surface: clean,
      baseGuess: clean.replace(/तुम्$/, ''),
      pos: 'KRIDANTA',
      vibhaktiIndex: null,
      vachanaIndex: null,
      linga: null,
      karakaRole: 'AVYAYA',
      karakaLabel: 'तुमुन्-अव्ययम् (तादर्थ्ये)',
      grammarTag: 'कृदन्तम् · तुमुन् (हेत्वर्थे)',
      sutraRefs: ['3.3.10', '1.1.39'],
      akshara,
    };
  }
  if (/त्वा$/.test(clean) && clean.length >= 4) {
    return {
      index,
      surface: clean,
      baseGuess: clean.replace(/त्वा$/, ''),
      pos: 'KRIDANTA',
      vibhaktiIndex: null,
      vachanaIndex: null,
      linga: null,
      karakaRole: 'AVYAYA',
      karakaLabel: 'क्त्वा-अव्ययम् (पूर्वकालः)',
      grammarTag: 'कृदन्तम् · क्त्वा (समानकर्तृकयोः)',
      sutraRefs: ['3.4.21', '1.1.40'],
      akshara,
    };
  }
  if (
    /(?:त्य|य)$/.test(clean) &&
    clean.length >= 4 &&
    /^(?:प्र|परा|अप|सम्|अनु|अव|निस्|निर्|दुस्|दुर्|वि|आ|नि|अधि|अपि|अति|सु|उत्|उद्|अभि|प्रति|परि|उप)/.test(clean)
  ) {
    return {
      index,
      surface: clean,
      baseGuess: clean.replace(/(?:त्य|य)$/, ''),
      pos: 'KRIDANTA',
      vibhaktiIndex: null,
      vachanaIndex: null,
      linga: null,
      karakaRole: 'AVYAYA',
      karakaLabel: 'ल्यप्-अव्ययम् (उपसर्गपूर्वकालः)',
      grammarTag: 'कृदन्तम् · ल्यप् (समासेऽनञ्पूर्वे क्त्वो ल्यप्)',
      sutraRefs: ['7.1.37', '1.1.40'],
      akshara,
    };
  }

  // 4. Special high-frequency Subanta pronouns / forms before reverse fallback
  const SUBANTA_OVERRIDES: Readonly<Record<string, { readonly stem: string; readonly v: number; readonly n: number; readonly linga: 'P' | 'S' | 'N'; readonly sutra: string }>> = {
    सः: { stem: 'तद्', v: 0, n: 0, linga: 'P', sutra: '7.2.106' },
    ते: { stem: 'तद्', v: 0, n: 2, linga: 'P', sutra: '7.1.17' },
    अहम्: { stem: 'अस्मद्', v: 0, n: 0, linga: 'P', sutra: '7.2.86' },
    वयम्: { stem: 'अस्मद्', v: 0, n: 2, linga: 'P', sutra: '7.2.86' },
    त्वम्: { stem: 'युष्मद्', v: 0, n: 0, linga: 'P', sutra: '7.2.94' },
    यत्: { stem: 'यद्', v: 0, n: 0, linga: 'N', sutra: '7.1.24' },
    तत्: { stem: 'तद्', v: 0, n: 0, linga: 'N', sutra: '7.1.24' },
    अस्माकम्: { stem: 'अस्मद्', v: 5, n: 2, linga: 'P', sutra: '7.1.52' },
    युष्माकम्: { stem: 'युष्मद्', v: 5, n: 2, linga: 'P', sutra: '7.1.52' },
    सञ्जय: { stem: 'सञ्जय', v: 7, n: 0, linga: 'P', sutra: '2.3.47' },
    पार्थ: { stem: 'पार्थ', v: 7, n: 0, linga: 'P', sutra: '2.3.47' },
    अर्जुन: { stem: 'अर्जुन', v: 7, n: 0, linga: 'P', sutra: '2.3.47' },
    कौन्तेय: { stem: 'कौन्तेय', v: 7, n: 0, linga: 'P', sutra: '2.3.47' },
    युयुत्सवः: { stem: 'युयुत्सु', v: 0, n: 2, linga: 'P', sutra: '7.3.109' },
    मामकाः: { stem: 'मामक', v: 0, n: 2, linga: 'P', sutra: '7.1.17' },
    पाण्डवाः: { stem: 'पाण्डव', v: 0, n: 2, linga: 'P', sutra: '7.1.17' },
    समवेताः: { stem: 'समवेत', v: 0, n: 2, linga: 'P', sutra: '3.2.102' },
    वाग्देव्यै: { stem: 'वाग्देवी', v: 3, n: 0, linga: 'S', sutra: '7.3.112' },
    मम: { stem: 'अस्मद्', v: 5, n: 0, linga: 'P', sutra: '7.2.96' },
    तव: { stem: 'युष्मद्', v: 5, n: 0, linga: 'P', sutra: '7.2.96' },
  };
  const ov = SUBANTA_OVERRIDES[clean];
  if (ov) {
    const role = vibhaktiToKaraka(ov.v);
    return {
      index,
      surface: clean,
      baseGuess: ov.stem,
      pos: 'SUBANTA',
      vibhaktiIndex: ov.v,
      vachanaIndex: ov.n,
      linga: ov.linga,
      karakaRole: role,
      karakaLabel: KARAKA_META[role].sanskrit,
      grammarTag: `${ov.stem} · ${VIBHAKTI_SHORT_LABELS[ov.v]} ${VACHANA_SHORT_LABELS[ov.n]}`,
      sutraRefs: [ov.sutra, '4.1.2'],
      akshara,
    };
  }

  // 5. General Pāṇinian Reverse Subanta Analyzer
  const rev = analyzeUnknownSubantaForm(clean)[0];
  if (rev) {
    const role = vibhaktiToKaraka(rev.vibhaktiIndex);
    const cell = rev.generated.rows[rev.vibhaktiIndex]?.[rev.vachanaIndex];
    const sutras = [...new Set(cell?.steps.flatMap((s) => s.sutras) ?? ['4.1.2'])].slice(0, 3);
    return {
      index,
      surface: clean,
      baseGuess: rev.stem,
      pos: 'SUBANTA',
      vibhaktiIndex: rev.vibhaktiIndex,
      vachanaIndex: rev.vachanaIndex,
      linga: rev.paradigm.linga,
      karakaRole: role,
      karakaLabel: KARAKA_META[role].sanskrit,
      grammarTag: `${rev.stem} (${rev.paradigm.sanskritName}) · ${VIBHAKTI_SHORT_LABELS[rev.vibhaktiIndex]} ${VACHANA_SHORT_LABELS[rev.vachanaIndex]}`,
      sutraRefs: sutras,
      akshara,
    };
  }

  // 6. Phonological fallback heuristics for sandhi-repaired or unfamiliar words
  if (/(?:म्|ं)$/.test(clean) && clean.length >= 3) {
    return {
      index,
      surface: clean,
      baseGuess: clean.replace(/(?:म्|ं)$/, ''),
      pos: 'SUBANTA',
      vibhaktiIndex: 1,
      vachanaIndex: 0,
      linga: 'N',
      karakaRole: 'KARMA',
      karakaLabel: KARAKA_META.KARMA.sanskrit,
      grammarTag: 'सुबन्तम् · द्वितीया / नपुंसक-प्रथमा एकवचनम्',
      sutraRefs: ['2.3.2', '4.1.2'],
      akshara,
    };
  }

  return {
    index,
    surface: clean,
    baseGuess: clean,
    pos: 'SUBANTA',
    vibhaktiIndex: 0,
    vachanaIndex: 0,
    linga: 'P',
    karakaRole: 'KARTA',
    karakaLabel: KARAKA_META.KARTA.sanskrit,
    grammarTag: 'सुबन्तम् / प्रातिपदिकम् (प्रथमा)',
    sutraRefs: ['1.2.45', '2.3.46'],
    akshara,
  };
}

/**
 * Deterministic Śabdālaṅkāra detector (`अनुप्रासः` & `यमकम्`) driven by Pāṇinian phoneme arrays.
 */
export function detectShabdaAlankara(rawText: string): ReadonlyArray<AlankaraMatch> {
  const clean = normalizePaninianScript(rawText).text;
  if (!clean) return [];

  const matches: AlankaraMatch[] = [];
  const padas = clean
    .split(/[।॥\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  // 1. अन्त्यानुप्रासः (Matching trailing akṣaras across pādas)
  if (padas.length >= 2) {
    const tails = padas.map((p) => {
      const ph = decomposeDevanagari(p).filter((c) => ACH_SVARA.has(c) || CONSONANTS.has(c));
      return ph.slice(-4).join('');
    });
    for (let i = 0; i < tails.length - 1; i += 1) {
      if (tails[i] && tails[i]!.length >= 3 && tails[i] === tails[i + 1]) {
        matches.push({
          type: 'अन्त्यानुप्रासः',
          english: 'End-Rhyme Alliteration',
          evidence: `पाद ${i + 1} एवं ${i + 2}`,
          explanation: 'पादयोः अन्ते समान-वर्ण-समुदायस्य आवृत्तिः (अन्त्यानुप्रासः)।',
        });
        break;
      }
    }
  }

  // 2. वृत्त्यनुप्रासः (Repeated single consonant >= 4 times across line)
  const consonants = decomposeDevanagari(clean).filter((c) => CONSONANTS.has(c));
  const freq = new Map<string, number>();
  for (const c of consonants) {
    freq.set(c, (freq.get(c) ?? 0) + 1);
  }
  const topCons = [...freq.entries()]
    .filter(([, count]) => count >= 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  if (topCons.length > 0) {
    matches.push({
      type: 'वृत्त्यनुप्रासः',
      english: 'Vṛttyanuprāsa (Consonant Resonance)',
      evidence: topCons.map(([c, n]) => `${c}् (${n}×)`).join(', '),
      explanation: 'एकस्य वा अनेकस्य व्यञ्जनस्य असकृत् (बहुवारम्) आवृत्तिः वृत्त्यनुप्रासः।',
    });
  }

  // 3. छेकानुप्रासः (Adjacent consonant pairs repeating)
  const pairFreq = new Map<string, number>();
  for (let i = 0; i < consonants.length - 1; i += 1) {
    const pair = `${consonants[i]}्+${consonants[i + 1]}्`;
    pairFreq.set(pair, (pairFreq.get(pair) ?? 0) + 1);
  }
  const chekaPairs = [...pairFreq.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  if (chekaPairs.length > 0) {
    matches.push({
      type: 'छेकानुप्रासः',
      english: 'Chekānuprāsa (Paired Consonant Echo)',
      evidence: chekaPairs.map(([p, n]) => `${p} (${n}×)`).join(', '),
      explanation: 'व्यञ्जन-युग्मानां सकृत् वा पुनः आवृत्तिः छेकानुप्रासः (साहित्यदर्पणे)।',
    });
  }

  // 4. यमकम् (Repeated multi-akshara sequence >= 3 syllables / >= 5 decomposed phonemes)
  const rawWords = clean
    .replace(/[।॥,.;!?]/g, ' ')
    .split(/\s+/)
    .filter((w) => computeAksharaWord(w).aksharaCount >= 3);
  const wordSeen = new Map<string, number>();
  for (const w of rawWords) {
    const stem = w.replace(/(?:ः|म्)$/, '');
    if (decomposeDevanagari(stem).length >= 5) {
      wordSeen.set(stem, (wordSeen.get(stem) ?? 0) + 1);
    }
  }
  const yamakas = [...wordSeen.entries()].filter(([, c]) => c >= 2).slice(0, 2);
  if (yamakas.length > 0) {
    matches.push({
      type: 'यमकम्',
      english: 'Yamaka (Twin Phonetic Sequence)',
      evidence: yamakas.map(([s, n]) => `${s}… (${n}×)`).join(', '),
      explanation: 'समान-अक्षर-समुदायस्य पुनरावृत्तिः (भिन्नार्थकत्वे यमकम्)।',
    });
  }

  return matches;
}

// =============================================================================
// Saṅkhyākāra (अङ्कानां वामतो गतिः): 0 .. Parārdha Number-to-Sanskrit Synthesizer
// =============================================================================

const SANSKRIT_1_TO_99: ReadonlyArray<string> = [
  'शून्यम्', 'एकम्', 'द्वे', 'त्रीणि', 'चत्वारि', 'पञ्च', 'षट्', 'सप्त', 'अष्ट', 'नव',
  'दश', 'एकादश', 'द्वादश', 'त्रयोदश', 'चतुर्दश', 'पञ्चदश', 'षोडश', 'सप्तदश', 'अष्टादश', 'नवदश',
  'विंशतिः', 'एकविंशतिः', 'द्वाविंशतिः', 'त्रयोविंशतिः', 'चतुर्विंशतिः', 'पञ्चविंशतिः', 'षड्विंशतिः', 'सप्तविंशतिः', 'अष्टाविंशतिः', 'नवविंशतिः',
  'त्रिंशत्', 'एकत्रिंशत्', 'द्वात्रिंशत्', 'त्रयस्त्रिंशत्', 'चतुस्त्रिंशत्', 'पञ्चत्रिंशत्', 'षट्त्रिंशत्', 'सप्तत्रिंशत्', 'अष्टात्रिंशत्', 'नवत्रिंशत्',
  'चत्वारिंशत्', 'एकचत्वारिंशत्', 'द्विचत्वारिंशत्', 'त्रिचत्वारिंशत्', 'चतुश्चत्वारिंशत्', 'पञ्चचत्वारिंशत्', 'षट्चत्वारिंशत्', 'सप्तचत्वारिंशत्', 'अष्टचत्वारिंशत्', 'नवचत्वारिंशत्',
  'पञ्चाशत्', 'एकपञ्चाशत्', 'द्विपञ्चाशत्', 'त्रिपञ्चाशत्', 'चतुःपञ्चाशत्', 'पञ्चपञ्चाशत्', 'षट्पञ्चाशत्', 'सप्तपञ्चाशत्', 'अष्टपञ्चाशत्', 'नवपञ्चाशत्',
  'षष्टिः', 'एकषष्टिः', 'द्विषष्टिः', 'त्रिषष्टिः', 'चतुःषष्टिः', 'पञ्चषष्टिः', 'षट्षष्टिः', 'सप्तषष्टिः', 'अष्टषष्टिः', 'नवषष्टिः',
  'सप्ततिः', 'एकसप्ततिः', 'द्विसप्ततिः', 'त्रिसप्ततिः', 'चतुःसप्ततिः', 'पञ्चसप्ततिः', 'षट्सप्ततिः', 'सप्तसप्ततिः', 'अष्टसप्ततिः', 'नवसप्ततिः',
  'अशीतिः', 'एकाशीतिः', 'द्व्यशीतिः', 'त्र्यशीतिः', 'चतुरशीतिः', 'पञ्चाशीतिः', 'षडशीतिः', 'सप्ताशीतिः', 'अष्टाशीतिः', 'नवाशीतिः',
  'नवतिः', 'एकनवतिः', 'द्विनवतिः', 'त्रिनवतिः', 'चतुर्नवतिः', 'पञ्चनवतिः', 'षण्णवतिः', 'सप्तनवतिः', 'अष्टनवतिः', 'नवनवतिः',
];

const STEM_FOR_COMPOUND: Readonly<Record<number, string>> = {
  1: 'एक', 2: 'द्वि', 3: 'त्रि', 4: 'चतुर्', 5: 'पञ्च', 6: 'षट्', 7: 'सप्त', 8: 'अष्ट', 9: 'नव',
};

const SCALE_UNITS: ReadonlyArray<{ readonly size: number; readonly unit: string; readonly dualUnit: string; readonly label: string }> = [
  { size: 7, unit: 'कोटिः', dualUnit: 'कोटि', label: 'कोटि (10^7)' },
  { size: 5, unit: 'लक्षम्', dualUnit: 'लक्ष', label: 'लक्ष (10^5)' },
  { size: 3, unit: 'सहस्रम्', dualUnit: 'सहस्र', label: 'सहस्र (10^3)' },
  { size: 2, unit: 'शतम्', dualUnit: 'शत', label: 'शत (10^2)' },
];

const ASCII_TO_DEV_DIGIT: Readonly<Record<string, string>> = {
  '0': '०', '1': '१', '2': '२', '3': '३', '4': '४', '5': '५', '6': '६', '7': '७', '8': '८', '9': '९',
};
const DEV_TO_ASCII_DIGIT: Readonly<Record<string, string>> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

function toDevanagariDigits(ascii: string): string {
  return ascii.replace(/[0-9]/g, (d) => ASCII_TO_DEV_DIGIT[d] ?? d);
}

function toAsciiDigits(raw: string): string {
  return raw.replace(/[०-९]/g, (d) => DEV_TO_ASCII_DIGIT[d] ?? d).replace(/[^0-9]/g, '');
}

function under100Stem(n: number): string {
  if (n <= 9) return STEM_FOR_COMPOUND[n] ?? '';
  const word = SANSKRIT_1_TO_99[n] ?? String(n);
  return word.replace(/(?:ः|म्)$/, '');
}

function scaleCompound(count: number, unitObj: { readonly unit: string; readonly dualUnit: string }): string {
  if (count === 1) return unitObj.unit;
  return `${under100Stem(count)}${unitObj.unit}`;
}

function joinWithUttara(lowerStem: string, upperWord: string): string {
  // Simple Sandhi with उत्तर (6.1.87 / 6.1.77 / 8.2.39)
  const sandhi = synthesizeSandhi(lowerStem, 'उत्तर');
  const joinedUttara = sandhi.joined;
  const upperPh = upperWord;
  return `${joinedUttara}${upperPh}`;
}

/**
 * Converts a non-negative integer (0..99,99,99,999+) into Pāṇinian Sanskrit words (`अङ्कानां वामतो गतिः`).
 */
export function numberToSanskrit(rawInput: string | number): SankhyaSynthesisResult {
  const ascii = toAsciiDigits(String(rawInput)).replace(/^0+(?=\d)/, '') || '0';
  const devDigits = toDevanagariDigits(ascii);
  const steps: string[] = [];

  if (ascii.length > 9) {
    // Handle अर्बुद+ tiers cleanly via positional Sanskrit decomposition & proper उत्तर Sandhi
    const highDigits = ascii.slice(0, ascii.length - 7);
    const lowNum = Number(ascii.slice(-7));
    const highWord = numberToSanskrit(highDigits).sanskritWord.replace(/(?:ः|म्)$/, '');
    const lowStem =
      lowNum > 0
        ? lowNum < 100
          ? under100Stem(lowNum)
          : numberToSanskrit(lowNum).sanskritWord.replace(/(?:ः|म्)$/, '')
        : '';
    const word = lowStem ? joinWithUttara(lowStem, `${highWord}कोटिः`) : `${highWord}कोटिः`;
    steps.push(`अङ्कानां वामतो गतिः (${devDigits}) → ${word}`);
    return {
      inputDigits: ascii,
      devanagariDigits: devDigits,
      sanskritWord: word,
      neuterOrOrdinalHint: `${word} (कोटि-परिमाणम्)`,
      breakdownSteps: steps,
    };
  }

  let rem = Number(ascii);
  if (!Number.isFinite(rem) || rem < 0) rem = 0;
  if (rem < 100) {
    const w = SANSKRIT_1_TO_99[rem] ?? String(rem);
    steps.push(`शुद्धसंख्या (${devDigits}) → ${w}`);
    return {
      inputDigits: ascii,
      devanagariDigits: devDigits,
      sanskritWord: w,
      neuterOrOrdinalHint: rem === 1 ? 'एकः (पुं.) / एका (स्त्री.) / एकम् (नपुं.)' : w,
      breakdownSteps: steps,
    };
  }

  const parts: string[] = [];
  for (const sc of SCALE_UNITS) {
    const divisor = 10 ** sc.size;
    if (rem >= divisor) {
      const q = Math.floor(rem / divisor);
      rem %= divisor;
      const chunkWord = q < 100 ? scaleCompound(q, sc) : `${numberToSanskrit(q).sanskritWord.replace(/(?:ः|म्)$/, '')}${sc.unit}`;
      steps.push(`${toDevanagariDigits(String(q))} × ${sc.label} = ${chunkWord}`);
      parts.push(chunkWord);
    }
  }
  if (rem > 0) {
    const remWord = rem < 10 ? under100Stem(rem) : (SANSKRIT_1_TO_99[rem] ?? String(rem));
    steps.push(`अवशिष्टम् (${toDevanagariDigits(String(rem))}) = ${SANSKRIT_1_TO_99[rem] ?? remWord}`);
    parts.push(remWord);
  }

  // अङ्कानां वामतो गतिः: assemble lowest-to-highest with उत्तर Sandhi
  const reversed = [...parts].reverse();
  let combined = reversed[0]!;
  for (let i = 1; i < reversed.length; i += 1) {
    const lowerClean = combined.replace(/(?:ः|म्)$/, '');
    combined = joinWithUttara(lowerClean, reversed[i]!);
  }
  steps.push(`अङ्कानां वामतो गतिः + सन्धिः → ${combined}`);

  return {
    inputDigits: ascii,
    devanagariDigits: devDigits,
    sanskritWord: combined,
    neuterOrOrdinalHint: `प्रथमा एकवचनम्: ${combined}`,
    breakdownSteps: steps,
  };
}

/**
 * Analyzes ANY Sanskrit sentence or Śloka deterministically across:
 * Padaccheda, Morphology, Kāraka Dependency Tree, Ākāṅkṣā Chain, Anvaya, Varṇa-Vinyāsa & Alaṅkāra.
 */
export function analyzeSanskritSentence(rawText: string): ShabdabodhaAnalysis {
  const norm = normalizePaninianScript(rawText).text;
  const numberMatches = norm.match(/[0-9०-९]{1,9}/g) ?? [];
  const detectedNumbers = [...new Set(numberMatches)].map((n) => numberToSanskrit(n));

  const cleanedForWords = norm
    .replace(/[।॥,.;!?'"()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawTokens = cleanedForWords ? cleanedForWords.split(' ') : [];
  const words: ShabdabodhaTokenAnalysis[] = rawTokens.map((tok, i) => analyzeSingleWord(tok, i));

  // Upapada Vibhakti context refinement (नमः चतुर्थी 2.3.16, सह/साकम्/सार्धम् तृतीया 2.3.19)
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i]!;
    if (w.surface === 'नमः' && i > 0 && words[i - 1]!.pos === 'SUBANTA') {
      const prev = words[i - 1]!;
      if (prev.vibhaktiIndex !== 3 && /(?:ाय|ये|वे|यै|भ्यः)$/.test(prev.surface)) {
        words[i - 1] = {
          ...prev,
          vibhaktiIndex: 3,
          karakaRole: 'SAMPRADANA',
          karakaLabel: 'उपपद-चतुर्थी (नमः योगे · 2.3.16)',
          sutraRefs: ['2.3.16', ...prev.sutraRefs],
        };
      }
    } else if (
      (w.surface === 'सह' || w.surface === 'साकम्' || w.surface === 'सार्धम्') &&
      i > 0 &&
      words[i - 1]!.pos === 'SUBANTA'
    ) {
      const prev = words[i - 1]!;
      if (prev.vibhaktiIndex !== 2 && /(?:ेन|ेण|या|आभ्याम्|ऐः|भिः)$/.test(prev.surface)) {
        words[i - 1] = {
          ...prev,
          vibhaktiIndex: 2,
          karakaRole: 'KARANA',
          karakaLabel: 'सहार्थे तृतीया (2.3.19)',
          sutraRefs: ['2.3.19', ...prev.sutraRefs],
        };
      }
    }
  }

  const rootVerb = words.find((w) => w.pos === 'TIN') ?? null;

  const KARAKA_ORDER: ReadonlyArray<KarakaRoleId> = [
    'KRIYA',
    'SAMBODHANA',
    'ADHIKARANA',
    'KARTA',
    'APADANA',
    'SAMPRADANA',
    'KARANA',
    'SAMBANDHA',
    'KARMA',
    'AVYAYA',
  ];

  const karakaGroups: KarakaDependencyGroup[] = [];
  for (const role of KARAKA_ORDER) {
    const grouped = words.filter((w) => w.karakaRole === role);
    if (grouped.length > 0) {
      const meta = KARAKA_META[role];
      karakaGroups.push({
        role,
        sanskritLabel: meta.sanskrit,
        englishLabel: meta.english,
        sutraRef: meta.sutra,
        words: grouped,
      });
    }
  }

  // Interactive Ākāṅkṣā-Kramaḥ starting from governing Kriyāpada
  const akankshaChain: AkankshaStep[] = [];
  const verbSurface = rootVerb?.surface ?? 'वर्तते (अध्याहृत-क्रिया)';
  let stepNum = 1;
  akankshaChain.push({
    stepNumber: stepNum++,
    question: `वाक्यस्य मुख्यं क्रियापदं किम्?`,
    karakaLabel: 'क्रियापदम्',
    answerWords: [verbSurface],
    sutraRef: '3.4.78',
  });

  const EXPECTANCY_ORDER: ReadonlyArray<KarakaRoleId> = [
    'KARTA',
    'KARMA',
    'KARANA',
    'SAMPRADANA',
    'APADANA',
    'ADHIKARANA',
    'SAMBANDHA',
    'SAMBODHANA',
  ];
  for (const role of EXPECTANCY_ORDER) {
    const matched = words.filter((w) => w.karakaRole === role);
    if (matched.length > 0) {
      const meta = KARAKA_META[role];
      akankshaChain.push({
        stepNumber: stepNum++,
        question: `${meta.questionWord} (${verbSurface} इति क्रियायाम्)`,
        karakaLabel: meta.sanskrit,
        answerWords: matched.map((m) => m.surface),
        sutraRef: meta.sutra,
      });
    }
  }

  // Ordered Prose Anvaya clause-by-clause (preserves sentence boundaries । / ॥)
  const ANVAYA_ORDER: ReadonlyArray<KarakaRoleId> = [
    'SAMBODHANA',
    'ADHIKARANA',
    'KARTA',
    'APADANA',
    'SAMPRADANA',
    'KARANA',
    'SAMBANDHA',
    'KARMA',
    'AVYAYA',
    'KRIYA',
  ];
  const clausesRaw = norm
    .split(/[।॥\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  let cursor = 0;
  const orderedClauses: string[] = [];
  for (const clauseText of clausesRaw) {
    const clauseWordsRaw = clauseText
      .replace(/[,.;!?'"()[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    const clauseSlice = words.slice(cursor, cursor + clauseWordsRaw.length);
    cursor += clauseWordsRaw.length;
    const ordered = ANVAYA_ORDER.flatMap((role) =>
      clauseSlice.filter((w) => w.karakaRole === role).map((w) => w.surface),
    );
    if (ordered.length > 0) {
      orderedClauses.push(`${ordered.join(' ')} ।`);
    }
  }
  const anvayaSentence = orderedClauses.join(' ');

  // Akṣara summary
  const syls = scanShikshaSyllables(norm).syllables;
  let totalSvaras = 0;
  let totalVyanjanas = 0;
  let totalVarnas = 0;
  for (const w of words) {
    totalSvaras += w.akshara.svaraCount;
    totalVyanjanas += w.akshara.vyanjanaCount;
    totalVarnas += w.akshara.phonemes.length;
  }

  return {
    rawInput: rawText,
    padacchedaTokens: rawTokens,
    words,
    rootVerb,
    karakaGroups,
    akankshaChain,
    anvayaSentence,
    aksharaSummary: {
      totalAksharas: syls.length || totalSvaras,
      totalSvaras,
      totalVyanjanas,
      totalVarnas,
      laghuGuruPattern: patternOfSyllables(syls),
    },
    alankaras: detectShabdaAlankara(norm),
    detectedNumbers,
  };
}
