/**
 * src/lib/prosody/ShastraDrivenProsodyEngine.ts
 *
 * Shastra-Driven Sanskrit Prosody Engine (v6.1)
 * Pure, dependency-free, ES2020 strict TypeScript (zero `any`, zero `@ts-ignore`, zero `@/` aliases).
 *
 * Implements:
 * - Shiksha Phonetics: Yajnavalkya Matra Kala (1/2/3), Naradiya Pluta ('३'),
 *   Repha Krama-Dvitva normalization ('धर्म्म' -> 'धर्म'), and Yajnavalkya Avagraha ('ऽ' = 0).
 * - Pingala Chandas Shastra: Samyoga Guru ('संयोगे गुरु'), Padanta option ('पादान्तस्थं विकल्पेन'),
 *   Conjunct Apavada ('परेण लघौ वा' / G_OPT_L backtracking capped at k <= 4),
 *   Anushtubh Pathya + 4 Vipulas + Arsha odd-pada license,
 *   Upajati/Indravajra/Upendravajra Arsha Position 3/5 Guru license ('SHASTRA_LICENSE_APPLIED'),
 *   Vedic domain (Gayatri-Jagati + Nicrit/Bhurik/Virat/Svarat + Yan-Vyuha),
 *   and Matra Vrittas (Arya 12-18-12-15 / Giti 12-18-12-18).
 * - Paninian Yati Analyzer: STRICT_PADANTA, Ach/Visarga/Hal Sandhi, and Samasa Purvapada boundary checks.
 */

export type SyllableWeight = 'L' | 'G';
export type CorpusGenre = 'CLASSICAL' | 'ARSHA';
export type ProsodyDomain = 'ARSHA' | 'CLASSICAL' | 'VEDIC';
export type RuleCategory = 'SHIKSHA' | 'PINGALA' | 'ARSHA' | 'VEDIC' | 'PANINI';
export type RuleOutcome = 'APPLIED' | 'SHASTRA_LICENSE_APPLIED' | 'WARNING' | 'INFO';

export type ShastraRuleId =
  | 'SHIKSHA_MATRA_KALA'
  | 'SHIKSHA_PLUTA_NARADIYA'
  | 'SHIKSHA_REPHA_KRAMA_DVITVA'
  | 'SHIKSHA_AVAGRAHA_ZERO'
  | 'PINGALA_SAMYOGA_GURU'
  | 'PINGALA_PADANTA_GURU'
  | 'PINGALA_SAMYOGA_APAVADA'
  | 'ARSHA_UPAJATI_LICENSE'
  | 'PINGALA_ANUSHTUBH_PATHYA'
  | 'PINGALA_ANUSHTUBH_VIPULA'
  | 'ARSHA_ANUSHTUBH_LICENSE'
  | 'ARSHA_HYPERMETRIC_ODD_PADA'
  | 'VEDIC_CHANDAS_TOLERANCE'
  | 'VEDIC_YAN_VYUHA'
  | 'PINGALA_MATRA_ARYA_GITI'
  | 'PANINI_YATI_SANDHI_SAMASA';
import { isKnownPadantaOrStem } from '../panini/paniniKnowledgeLink';

export interface ShastraRuleDefinition {
  id: ShastraRuleId;
  title: string;
  sanskritSutra: string;
  source: string;
  category: RuleCategory;
  description: string;
}

export interface ShastraRuleTrace {
  ruleId: ShastraRuleId;
  title: string;
  sanskritSutra: string;
  source: string;
  category: RuleCategory;
  outcome: RuleOutcome;
  detail: string;
  padaIndex?: number;
  syllableIndex?: number;
}

export const SHASTRA_RULE_REGISTRY: Readonly<Record<ShastraRuleId, ShastraRuleDefinition>> = {
  SHIKSHA_MATRA_KALA: {
    id: 'SHIKSHA_MATRA_KALA',
    title: 'Matra Kala Classification',
    sanskritSutra: 'एकमात्रो भवेद्ध्रस्वो द्विमात्रो दीर्घ उच्यते । त्रिमात्रस्तु प्लुतो ज्ञेयो व्यञ्जनं चार्धमात्रकम् ॥',
    source: 'याज्ञवल्क्य-शिक्षा / पाणिनीय-शिक्षा',
    category: 'SHIKSHA',
    description: 'ह्रस्व (1 मात्रा = L), दीर्घ (2 मात्रा = G), प्लुत (3 मात्रा = G), तथा व्यञ्जन-हलन्त का पूर्व स्वर में संयोग।',
  },
  SHIKSHA_PLUTA_NARADIYA: {
    id: 'SHIKSHA_PLUTA_NARADIYA',
    title: 'Naradiya Pluta Vowel Marker',
    sanskritSutra: 'त्रिमात्रः प्लुतः स्वरान्तः "३" चिह्नेन ज्ञायते।',
    source: 'नारदीय-शिक्षा',
    category: 'SHIKSHA',
    description: 'स्वर के ठीक पश्चात् प्रयुक्त "३" को श्लोक-संख्या न मानकर ३-मात्रात्मक प्लुत गुरु (G) गिना जाता है।',
  },
  SHIKSHA_REPHA_KRAMA_DVITVA: {
    id: 'SHIKSHA_REPHA_KRAMA_DVITVA',
    title: 'Repha Krama-Dvitva Normalization',
    sanskritSutra: 'अचो रहाभ्यां द्वे (पा. ८.४.४६) — रेफात्परस्य व्यञ्जनस्य द्वित्व-वैकल्पिकता।',
    source: 'ऋक्प्रातिशाख्य / पाणिनीयाष्टाध्यायी ८.४.४६',
    category: 'SHIKSHA',
    description: 'धर्म्म → धर्म आदि रेफ-द्वित्व रूपों का मानकीकरण, जिससे अक्षर-गणना वा मात्रा प्रभावित न हो।',
  },
  SHIKSHA_AVAGRAHA_ZERO: {
    id: 'SHIKSHA_AVAGRAHA_ZERO',
    title: 'Avagraha Zero-Matra Rule',
    sanskritSutra: 'लुप्त-अकार-चिह्नम् "ऽ" अमत्रम् अक्षरशून्यं च भवति।',
    source: 'याज्ञवल्क्य-शिक्षा / पूर्वरूप-सन्धिः',
    category: 'SHIKSHA',
    description: 'अवग्रह "ऽ" की गणना 0 अक्षर एवं 0 मात्रा के रूप में होती है।',
  },
  PINGALA_SAMYOGA_GURU: {
    id: 'PINGALA_SAMYOGA_GURU',
    title: 'Samyoga Guru & Anusvara/Visarga',
    sanskritSutra: 'सानुस्वारश्च दीर्घश्च विसर्गो गुरुर् एव च । संयोगपरश्च यः पादान्तस्थोऽपि वा भवेत् ॥',
    source: 'पिङ्गल-छन्दःशास्त्रम् / श्रुतबोधः',
    category: 'PINGALA',
    description: 'अनुस्वार, विसर्ग, हलन्त अथवा परवर्ती संयुक्ताक्षर से युक्त ह्रस्व स्वर गुरु (G) होता है।',
  },
  PINGALA_PADANTA_GURU: {
    id: 'PINGALA_PADANTA_GURU',
    title: 'Padanta Optional Guru',
    sanskritSutra: 'पादान्तस्थं विकल्पेन लघु अपि गुरु गण्यते।',
    source: 'पिङ्गल-छन्दःशास्त्रम् १.१०',
    category: 'PINGALA',
    description: 'किसी भी पाद का अन्तिम ह्रस्व अक्षर आवश्यकतानुसार विकल्प से गुरु (G) माना जा सकता है।',
  },
  PINGALA_SAMYOGA_APAVADA: {
    id: 'PINGALA_SAMYOGA_APAVADA',
    title: 'Paratah Samyoga Laghu Exception (G_OPT_L)',
    sanskritSutra: 'परेण लघौ वा — प्र-ह्र-आदि-संयोगे परे पूर्वह्रस्वस्य लघुत्व-विकल्पः।',
    source: 'पिङ्गल-छन्दःशास्त्रम् / हलायुध-वृत्तिः',
    category: 'PINGALA',
    description: 'परवर्ती "प्र, ह्र, त्र, क्र, भ्र, द्र, श्ल, ह्ल" (रेफ/लकार संयोग) से पूर्व ह्रस्व अक्षर छन्दःसिद्धि हेतु विकल्प से लघु (L) रह सकता है।',
  },
  ARSHA_UPAJATI_LICENSE: {
    id: 'ARSHA_UPAJATI_LICENSE',
    title: 'Arsha Upajati Position 3/5 Guru License',
    sanskritSutra: 'आर्षे छन्दसि उपजाति-त्रिष्टुभोः तृतीय-पञ्चमाक्षरयोः गुरुत्व-विकल्पः।',
    source: 'महाभारत-गीता-रामायण आर्ष-छन्दःपरम्परा',
    category: 'ARSHA',
    description: 'रामायण, महाभारत तथा गीता आदि आर्ष ग्रन्थों में उपजाति के तृतीय वा पञ्चम अक्षर पर गुरु (G) मान्य है (SHASTRA_LICENSE_APPLIED)।',
  },
  PINGALA_ANUSHTUBH_PATHYA: {
    id: 'PINGALA_ANUSHTUBH_PATHYA',
    title: 'Anushtubh Pathya Cadence',
    sanskritSutra: 'श्लोके षष्ठं गुरु ज्ञेयं सर्वत्र लघु पञ्चमम् । द्विचतुष्पादयोर्ह्रस्वं सप्तमं दीर्घमन्ययोः ॥',
    source: 'पिङ्गल-छन्दःशास्त्रम् / वृत्तरत्नाकरः',
    category: 'PINGALA',
    description: 'सम पादों (2, 4) में 5-6-7 अक्षर L-G-L तथा विषम पादों (1, 3) में पथ्या L-G-G नियम।',
  },
  PINGALA_ANUSHTUBH_VIPULA: {
    id: 'PINGALA_ANUSHTUBH_VIPULA',
    title: 'Anushtubh Chatur-Vipula Rule',
    sanskritSutra: 'न-भ-म-र विपुलाः विषमपादेषु विकल्पेन अनुमन्यन्ते।',
    source: 'पिङ्गल-छन्दःशास्त्रम् ५.९-१८',
    category: 'PINGALA',
    description: 'अनुष्टुप् के विषम पादों में पथ्या के अतिरिक्त न (LLL), भ (GLL), म (GGG), र (GLG) विपुला रूप शास्त्रसम्मत हैं।',
  },
  ARSHA_ANUSHTUBH_LICENSE: {
    id: 'ARSHA_ANUSHTUBH_LICENSE',
    title: 'Arsha Epic Anushtubh Relaxation',
    sanskritSutra: 'आर्षे अनुष्टुप्छन्दसि वाल्मीकि-व्यास-प्रयोगानुसारेण विषमपाद-सौकर्यम्।',
    source: 'आर्ष-महाकाव्य-छन्दःशास्त्रम्',
    category: 'ARSHA',
    description: 'वाल्मीकि-रामायण एवं महाभारत में विषम पाद के अन्य आर्ष विपुला प्रयोग (यथा LLG/GGL) मान्य हैं।',
  },
  ARSHA_HYPERMETRIC_ODD_PADA: {
    id: 'ARSHA_HYPERMETRIC_ODD_PADA',
    title: 'Arsha Hypermetric Odd Pada (9-Syllable Initial L-L)',
    sanskritSutra:
      'आर्षे विषमपादे आदि-द्विलघु-संकोचेन नवाक्षर-अतिपादः (यथा रामायणम् ३.११.७२ अभिवादये त्वां भगवन्...)',
    source: 'आर्ष-छन्दः-परम्परा (वाल्मीकिरामायणम् / महाभारतम्)',
    category: 'ARSHA',
    description:
      'domain === ARSHA होने पर विषमपाद (१/३) में ९ अक्षर, आदि में L-L तथा अक्षर ६-७-८ (0-based 5-7) पर शुद्ध पथ्या/विपुला मान्य।',
  },
  VEDIC_CHANDAS_TOLERANCE: {
    id: 'VEDIC_CHANDAS_TOLERANCE',
    title: 'Vedic Nicrit / Bhurik / Virat / Svarat',
    sanskritSutra: 'निचृद् एकोनः, भुरिग् एकाधिकः, विराड् द्व्यूनः, स्वराड् द्व्यधिकः।',
    source: 'कात्यायन-सर्वानुक्रमणी / पिङ्गल-वैदिक-छन्दः',
    category: 'VEDIC',
    description: 'गायत्री (24) से जगती (48) तक वैदिक छन्दों में -1 (निचृत्), +1 (भुरिक्), -2 (विराट्), +2 (स्वराट्) अक्षर-भेद मान्य हैं।',
  },
  VEDIC_YAN_VYUHA: {
    id: 'VEDIC_YAN_VYUHA',
    title: 'Vedic Yan-Vyuha Syllabification',
    sanskritSutra: 'इको यणचि व्यूहः — छन्दःपूरणाय य्/व् स्थाने इय्/उव् विभागः।',
    source: 'ऋग्वेद-प्रातिशाख्यम् / वैदिक छन्दोव्यूहः',
    category: 'VEDIC',
    description: 'वैदिक मन्त्रों में अक्षर-संख्या पूरण हेतु यकार/वकार (जैसे "ण्यम्" → "णियम्") का स्वरव्यूह-विस्तार मान्य है।',
  },
  PINGALA_MATRA_ARYA_GITI: {
    id: 'PINGALA_MATRA_ARYA_GITI',
    title: 'Matra Vritta Arya & Giti',
    sanskritSutra: 'यस्याः पादे प्रथमे द्वादश मात्रास्तथा तृतीयेऽपि । अष्टादश द्वितीये चतुर्थके पञ्चदश साऽऽर्या ॥',
    source: 'पिङ्गल-छन्दःशास्त्रम् / वृत्तरत्नाकरः',
    category: 'PINGALA',
    description: 'आर्या (12-18-12-15) एवं गीति (12-18-12-18) मात्रिक छन्दों में पादान्त विकल्प सहित मात्रा-गणना।',
  },
  PANINI_YATI_SANDHI_SAMASA: {
    id: 'PANINI_YATI_SANDHI_SAMASA',
    title: 'Paninian Sandhi & Samasa Yati Rule',
    sanskritSutra: 'यतिः सर्वत्र पादान्ते सन्धि-समास-पूर्वपदयोश्च नित्यं न दुष्यति।',
    source: 'पाणिनीय-सन्धि-समास एवं छन्दोमञ्जरी यति-नियमः',
    category: 'PANINI',
    description: 'यति-स्थान पर स्पष्ट पदान्त (STRICT_PADANTA), अच्/विसर्ग/हल् सन्धि तथा समास-पूर्वपद विच्छेद मान्य हैं; केवल मध्य-पद भङ्ग पर YATI_WARNING दिया जाता है।',
  },
};

export interface ShikshaSyllable {
  text: string;
  weight: SyllableWeight;
  matra: 1 | 2 | 3;
  isPluta: boolean;
  hasAvagrahaAdjacent: boolean;
  /** True when Guru weight comes ONLY from following Repha/Lakara conjunct (परेण लघौ वा). */
  gOptL: boolean;
  /** True when the syllable ends on a Repha/Lakara conjunct onset or contains य/व after consonant for Vedic Vyuha. */
  hasYanVyuhaCandidate: boolean;
  lineIndex: number;
  charStart: number;
  charEnd: number;
}

export interface ShastraMeterValidationResult {
  isValid: boolean;
  detectedMeter: string;
  diagnosticLevel: 'NONE' | 'INFO_ARSHA_LICENSE' | 'ERROR';
  message: string;
  firedRules: ShastraRuleTrace[];
}

export type YatiBoundaryKind =
  | 'STRICT_PADANTA'
  | 'SANDHI_BOUNDARY'
  | 'SAMASA_BOUNDARY'
  | 'INTERNAL_BREAK';

export interface YatiWarning {
  code: 'YATI_WARNING';
  padaIndex: number;
  syllablePos: number;
  lineIndex: number;
  charStart: number;
  charEnd: number;
  snippet: string;
  meterName: string;
  expectedCaesura: number;
  boundaryKind: YatiBoundaryKind;
  message: string;
}

export interface YatiEvaluation {
  padaIndex: number;
  caesuraPos: number;
  boundaryKind: YatiBoundaryKind;
  isValid: boolean;
  detail: string;
}

export interface VedicAnalysisResult {
  meterName: string;
  meterSanskrit: string;
  baseSyllables: number;
  actualSyllables: number;
  vikriti: 'Exact' | 'Nicrit' | 'Bhurik' | 'Virat' | 'Svarat';
  vikritiSanskrit: string;
  delta: number;
  vyuhaCandidates: Array<{
    padaIndex: number;
    syllableIndex: number;
    text: string;
    expandedEstimate: number;
  }>;
  resolvedByVyuha: boolean;
}

export interface PadaResolution {
  resolvedPattern: string;
  usedPadantaGuru: boolean;
  flippedGOptLIndices: number[];
  firedRuleIds: ShastraRuleId[];
}

export interface NormalizedShikshaText {
  normalized: string;
  kramaDvitvaCount: number;
  avagrahaCount: number;
  plutaCount: number;
  /** For normalized index `k`, `origOffsets[k]` gives original UTF-16 index. Length is `normalized.length + 1`. */
  origOffsets: number[];
}

export interface SamavrittaSpec {
  name: string;
  sanskrit: string;
  syllablesPerPada: number;
  pattern: string;
  yatiPositions?: readonly number[];
}

export interface ArdhasamavrittaSpec {
  name: string;
  sanskrit: string;
  oddLength: number;
  oddPattern: string;
  evenLength: number;
  evenPattern: string;
}

export const SHASTRA_ARDHASAMAVRITTA_CATALOG: readonly ArdhasamavrittaSpec[] = [
  {
    name: 'Pushpitagra',
    sanskrit: 'पुष्पिताग्रा',
    oddLength: 12,
    oddPattern: 'LLLLLLGLGLGG', // न-न-र-य (विषम पाद: १२ अक्षराणि)
    evenLength: 13,
    evenPattern: 'LLLLGLLGLGLGG', // न-ज-ज-र-ग (सम पाद: १३ अक्षराणि)
  },
  {
    name: 'Aupacchandasika',
    sanskrit: 'औपच्छन्दसिकम्',
    oddLength: 11,
    oddPattern: 'LLGLLGLGLGG', // स-स-ज-ग-ग (विषम पाद: ११ अक्षराणि)
    evenLength: 12,
    evenPattern: 'LLGGLLGLGLGG', // स-भ-र-य (सम पाद: १२ अक्षराणि)
  },
  {
    name: 'Viyogini',
    sanskrit: 'वियोगिनी',
    oddLength: 10,
    oddPattern: 'LLGLLGLGLG', // स-स-ज-ग (विषम पाद: १० अक्षराणि)
    evenLength: 11,
    evenPattern: 'LLGGLLGLGLG', // स-भ-र-ल-ग (सम पाद: ११ अक्षराणि)
  },
  {
    name: 'Aparavaktra',
    sanskrit: 'अपरावक्त्रम्',
    oddLength: 11,
    oddPattern: 'LLLLLLGLGLG', // न-न-र-ल-ग (विषम पाद: ११ अक्षराणि)
    evenLength: 12,
    evenPattern: 'LLLLGLLGLGLG', // न-ज-ज-र (सम पाद: १२ अक्षराणि)
  },
  {
    name: 'Vegavati',
    sanskrit: 'वेगवती',
    oddLength: 10,
    oddPattern: 'LLGLLGLLGG', // स-स-स-ग (विषम पाद: १० अक्षराणि)
    evenLength: 11,
    evenPattern: 'GLLGLLGLLGG', // भ-भ-भ-ग-ग (सम पाद: ११ अक्षराणि)
  },
  {
    name: 'Ketumati',
    sanskrit: 'केतुमती',
    oddLength: 10,
    oddPattern: 'LLGLGLLLGG', // स-ज-स-ग (विषम पाद: १० अक्षराणि)
    evenLength: 10,
    evenPattern: 'GLLGLGLLLG', // भ-र-न-ग (सम पाद: १० अक्षराणि)
  },
  {
    name: 'Harinapluta',
    sanskrit: 'हरिणप्लुता',
    oddLength: 11,
    oddPattern: 'LLGLLGLLGLG', // स-स-स-ल-ग (विषम पाद: ११ अक्षराणि)
    evenLength: 12,
    evenPattern: 'LLLGLLGLLGLG', // न-भ-भ-र (सम पाद: १२ अक्षराणि)
  },
];

export const SHASTRA_SAMAVRITTA_CATALOG: readonly SamavrittaSpec[] = [
  { name: 'Tanumadhya', sanskrit: 'तनूमध्या', syllablesPerPada: 6, pattern: 'GGLLGG' },
  { name: 'Shashivadana', sanskrit: 'शशिवदना', syllablesPerPada: 6, pattern: 'LLLLGG' },
  { name: 'Pramanika', sanskrit: 'प्रमाणिका', syllablesPerPada: 8, pattern: 'LGLGLGLG' },
  { name: 'Vidyunmala', sanskrit: 'विद्युन्माला', syllablesPerPada: 8, pattern: 'GGGGGGGG', yatiPositions: [4] },
  { name: 'Bhujagashishubhrita', sanskrit: 'भुजगशिशुभृता', syllablesPerPada: 9, pattern: 'LLLLLLGGG', yatiPositions: [7] },
  { name: 'Rukmavati', sanskrit: 'रुक्मवती', syllablesPerPada: 10, pattern: 'GLLGGGLLGG' },
  { name: 'Matta', sanskrit: 'मत्ता', syllablesPerPada: 10, pattern: 'GGGGLLLLGG', yatiPositions: [4] },
  { name: 'Manorama', sanskrit: 'मनोरमा', syllablesPerPada: 10, pattern: 'LLLGLGLGLG' },
  { name: 'Indravajra', sanskrit: 'इन्द्रवज्रा', syllablesPerPada: 11, pattern: 'GGLGGLLGLGG' },
  { name: 'Upendravajra', sanskrit: 'उपेन्द्रवज्रा', syllablesPerPada: 11, pattern: 'LGLGGLLGLGG' },
  { name: 'Shalini', sanskrit: 'शालिनी', syllablesPerPada: 11, pattern: 'GGGGGLGGLGG', yatiPositions: [4] },
  { name: 'Rathoddhata', sanskrit: 'रथोद्धता', syllablesPerPada: 11, pattern: 'GLGLLLGLGLG' },
  { name: 'Svagata', sanskrit: 'स्वागता', syllablesPerPada: 11, pattern: 'GLGLLLGLLGG' },
  { name: 'Dodhaka', sanskrit: 'दोधकम्', syllablesPerPada: 11, pattern: 'GLLGLLGLLGG' },
  { name: 'Sumukhi', sanskrit: 'सुमुखी', syllablesPerPada: 11, pattern: 'LLLLGLLGLLG' },
  { name: 'Vamshastha', sanskrit: 'वंशस्थम्', syllablesPerPada: 12, pattern: 'LGLGGLLGLGLG' },
  { name: 'Indravamsha', sanskrit: 'इन्द्रवंशा', syllablesPerPada: 12, pattern: 'GGLGGLLGLGLG' },
  { name: 'Bhujangaprayata', sanskrit: 'भुजङ्गप्रयातम्', syllablesPerPada: 12, pattern: 'LGGLGGLGGLGG' },
  { name: 'Drutavilambita', sanskrit: 'द्रुतविलम्बितम्', syllablesPerPada: 12, pattern: 'LLLGLLGLLGLG' },
  { name: 'Totaka', sanskrit: 'तोटकम्', syllablesPerPada: 12, pattern: 'LLGLLGLLGLLG' },
  { name: 'Sragvini', sanskrit: 'स्रग्विणी', syllablesPerPada: 12, pattern: 'GLGGLGGLGGLG' },
  { name: 'Pramitakshara', sanskrit: 'प्रमिताक्षरा', syllablesPerPada: 12, pattern: 'LLGLGLLLGLLG' },
  { name: 'Priyamvada', sanskrit: 'प्रियंवदा', syllablesPerPada: 12, pattern: 'LLLGLLLGLGLG' },
  { name: 'Praharshini', sanskrit: 'प्रहर्षिणी', syllablesPerPada: 13, pattern: 'GGGLLLLGLGLGG', yatiPositions: [3] },
  { name: 'Ruchira', sanskrit: 'रुचिरा', syllablesPerPada: 13, pattern: 'LGLGLLLLGLGLG', yatiPositions: [4] },
  { name: 'Manjubhashini', sanskrit: 'मञ्जुभाषिणी', syllablesPerPada: 13, pattern: 'LLGLGLLLGLGLG', yatiPositions: [5] },
  { name: 'Vasantatilaka', sanskrit: 'वसन्ततिलका', syllablesPerPada: 14, pattern: 'GGLGLLLGLLGLGG', yatiPositions: [8] },
  { name: 'Malini', sanskrit: 'मालिनी', syllablesPerPada: 15, pattern: 'LLLLLLGGGLGGLGG', yatiPositions: [8] },
  { name: 'Panchachamara', sanskrit: 'पञ्चचामरम्', syllablesPerPada: 16, pattern: 'LGLGLGLGLGLGLGLG' },
  { name: 'Shikharini', sanskrit: 'शिखरिणी', syllablesPerPada: 17, pattern: 'LGGGGGLLLLLGGLLLG', yatiPositions: [6] },
  { name: 'Mandakranta', sanskrit: 'मन्दाक्रान्ता', syllablesPerPada: 17, pattern: 'GGGGLLLLLGGLGGLGG', yatiPositions: [4, 10] },
  { name: 'Harini', sanskrit: 'हरिणी', syllablesPerPada: 17, pattern: 'LLLLLGGGGGLGLLGLG', yatiPositions: [6, 10] },
  { name: 'Prithvi', sanskrit: 'पृथ्वी', syllablesPerPada: 17, pattern: 'LGLLLGLGLLLGLGGLG', yatiPositions: [8] },
  { name: 'Vamshapatrapatita', sanskrit: 'वंशपत्रपतितम्', syllablesPerPada: 17, pattern: 'GLLGLGLLLGLLLLLLG', yatiPositions: [10] },
  { name: 'Kusumitalatavellita', sanskrit: 'कुसुमितलतावेल्लिता', syllablesPerPada: 18, pattern: 'GGGGGLLLLLGGLGGLGG', yatiPositions: [5, 11] },
  { name: 'Shardulavikridita', sanskrit: 'शार्दूलविक्रीडितम्', syllablesPerPada: 19, pattern: 'GGGLLGLGLLLGGGLGGLG', yatiPositions: [12] },
  { name: 'Suvadana', sanskrit: 'सुवदना', syllablesPerPada: 20, pattern: 'GGGGLGGLLLLLLGGGLLLG', yatiPositions: [7, 14] },
  { name: 'Sragdhara', sanskrit: 'स्रग्धरा', syllablesPerPada: 21, pattern: 'GGGGLGGLLLLLLGGLGGLGG', yatiPositions: [7, 14] },
  { name: 'Mattakrida', sanskrit: 'मत्तक्रीडा', syllablesPerPada: 23, pattern: 'GGGGGGGGLLLLLLLLLLLLLLG', yatiPositions: [8, 13] },
];

export const YATI_CAESURA_MAP: Readonly<Record<string, readonly number[]>> = {
  Bhujagashishubhrita: [7],
  Matta: [4],
  Manjubhashini: [5],
  Vamshapatrapatita: [10],
  Kusumitalatavellita: [5, 11],
  Mandakranta: [4, 10],
  Shardulavikridita: [12],
  Suvadana: [7, 14],
  Sragdhara: [7, 14],
  Mattakrida: [8, 13],
  Malini: [8],
  Shikharini: [6],
  Vasantatilaka: [8],
};

export interface VedicChandasSpec {
  name: string;
  sanskrit: string;
  syllables: number;
  typicalPadas: number;
  padaPattern: readonly number[];
}

export const VEDIC_CHANDAS_CATALOG: readonly VedicChandasSpec[] = [
  { name: 'Gayatri', sanskrit: 'गायत्री', syllables: 24, typicalPadas: 3, padaPattern: [8, 8, 8] },
  { name: 'Ushnik', sanskrit: 'उष्णिक्', syllables: 28, typicalPadas: 3, padaPattern: [8, 8, 12] },
  { name: 'Anushtubh', sanskrit: 'अनुष्टुप् (वैदिक)', syllables: 32, typicalPadas: 4, padaPattern: [8, 8, 8, 8] },
  { name: 'Brihati', sanskrit: 'बृहती', syllables: 36, typicalPadas: 4, padaPattern: [8, 8, 12, 8] },
  { name: 'Pankti', sanskrit: 'पङ्क्तिः', syllables: 40, typicalPadas: 5, padaPattern: [8, 8, 8, 8, 8] },
  { name: 'Trishtubh', sanskrit: 'त्रिष्टुप्', syllables: 44, typicalPadas: 4, padaPattern: [11, 11, 11, 11] },
  { name: 'Jagati', sanskrit: 'जगती', syllables: 48, typicalPadas: 4, padaPattern: [12, 12, 12, 12] },
];

// Classical odd Anushtubh: Pathya (LGG) + 4 Vipulas (Na: LLL, Bha: GLL, Ma: GGG, Ra: GLG)
export const CLASSICAL_ANUSHTUBH_ODD: ReadonlySet<string> = new Set([
  'LGG',
  'LLL',
  'GLL',
  'GGG',
  'GLG',
]);

// Arsha epic additional odd-pada variants observed in Ramayana & Mahabharata (e.g. Sa-vipula LLG in 'मानिषाद', Ta-vipula GGL)
export const ARSHA_ANUSHTUBH_ODD_EXTRA: ReadonlySet<string> = new Set(['LLG', 'GGL', 'LGL']);

// --- Devanagari Unicode Helpers ---

const VIRAMA = '\u094D';
const NUKTA = '\u093C';
const ANUSVARA = '\u0902';
const VISARGA = '\u0903';
const CANDRABINDU = '\u0901';
const AVAGRAHA = '\u093D';
const OM_CHAR = '\u0950';
const PLUTA_THREE = '\u0969'; // देवनागरी '३'
const RA_CONSONANT = '\u0930'; // र
const LA_CONSONANT = '\u0932'; // ल
const YA_CONSONANT = '\u092F'; // य
const VA_CONSONANT = '\u0935'; // व

function isConsonant(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 0x0915 && code <= 0x0939) || (code >= 0x0958 && code <= 0x095f);
}

function isShortVowel(ch: string): boolean {
  return (
    ch === '\u0905' || // अ
    ch === '\u0907' || // इ
    ch === '\u0909' || // उ
    ch === '\u090B' || // ऋ
    ch === '\u090C' || // ऌ
    ch === '\u0904' || // ऄ
    ch === '\u090E' || // ऎ
    ch === '\u0912' // ऒ
  );
}

function isLongVowel(ch: string): boolean {
  return (
    ch === '\u0906' || // आ
    ch === '\u0908' || // ई
    ch === '\u090A' || // ऊ
    ch === '\u0960' || // ॠ
    ch === '\u0961' || // ॡ
    ch === '\u090F' || // ए
    ch === '\u0910' || // ऐ
    ch === '\u0913' || // ओ
    ch === '\u0914' || // औ
    ch === '\u090D' || // ऍ
    ch === '\u0911' || // ऑ
    ch === '\u0972' // ॲ
  );
}

function isIndependentVowel(ch: string): boolean {
  return isShortVowel(ch) || isLongVowel(ch);
}

function isShortMatra(ch: string): boolean {
  return (
    ch === '\u093F' || // ि
    ch === '\u0941' || // ु
    ch === '\u0943' || // ृ
    ch === '\u0962' || // ॢ
    ch === '\u0946' || // ॆ
    ch === '\u094A' // ॊ
  );
}

function isLongMatra(ch: string): boolean {
  return (
    ch === '\u093E' || // ा
    ch === '\u0940' || // ी
    ch === '\u0942' || // ू
    ch === '\u0944' || // ॄ
    ch === '\u0963' || // ॣ
    ch === '\u0947' || // े
    ch === '\u0948' || // ै
    ch === '\u094B' || // ो
    ch === '\u094C' || // ौ
    ch === '\u0945' || // ॅ
    ch === '\u0949' || // ॉ
    ch === '\u094E' || // ॎ
    ch === '\u094F' // ॏ
  );
}

function isMatra(ch: string): boolean {
  return isShortMatra(ch) || isLongMatra(ch);
}

function isZW(ch: string): boolean {
  return ch === '\u200C' || ch === '\u200D';
}

export function isVedicAccentChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 0x0951 && code <= 0x0954) || (code >= 0x1cd0 && code <= 0x1cff);
}

function isSyllableModifier(ch: string): boolean {
  return (
    ch === ANUSVARA ||
    ch === VISARGA ||
    ch === CANDRABINDU ||
    ch === '\u0900' ||
    isVedicAccentChar(ch) ||
    isZW(ch)
  );
}

function isSpaceOrZW(ch: string): boolean {
  return ch === ' ' || ch === '\t' || isZW(ch);
}

function skipNuktaAndZW(line: string, pos: number): number {
  let p = pos;
  while (p < line.length && (line[p] === NUKTA || isZW(line[p]))) {
    p++;
  }
  return p;
}

function skipZW(line: string, pos: number): number {
  let p = pos;
  while (p < line.length && isZW(line[p])) {
    p++;
  }
  return p;
}

function matchTerminalHalantCluster(line: string, pos: number): number {
  let p = pos;
  let matched = false;
  while (p < line.length && isConsonant(line[p])) {
    let q = skipNuktaAndZW(line, p + 1);
    if (q < line.length && line[q] === VIRAMA) {
      q = skipZW(line, q + 1);
      if (q < line.length && isConsonant(line[q])) {
        return matched ? p : -1;
      }
      matched = true;
      p = q;
    } else {
      return matched ? p : -1;
    }
  }
  if (!matched) return -1;
  if (p < line.length && isMatra(line[p])) return -1;
  return p;
}

interface ConjunctLookahead {
  hasConjunct: boolean;
  isRephaOrLakaraOnset: boolean;
}

function inspectFollowingConjunct(line: string, pos: number): ConjunctLookahead {
  let p = pos;
  while (p < line.length && (isSpaceOrZW(line[p]) || line[p] === AVAGRAHA)) {
    // Avagraha does not interrupt word/pada reading, though vowel before avagraha is already long.
    if (line[p] === AVAGRAHA) {
      return { hasConjunct: false, isRephaOrLakaraOnset: false };
    }
    p++;
  }
  if (p >= line.length || !isConsonant(line[p])) {
    return { hasConjunct: false, isRephaOrLakaraOnset: false };
  }
  const firstCons = line[p];
  p = skipNuktaAndZW(line, p + 1);
  if (p >= line.length || line[p] !== VIRAMA) {
    return { hasConjunct: false, isRephaOrLakaraOnset: false };
  }
  p = skipZW(line, p + 1);
  if (p >= line.length || !isConsonant(line[p])) {
    return { hasConjunct: false, isRephaOrLakaraOnset: false };
  }
  const secondCons = line[p];
  const afterSecond = skipNuktaAndZW(line, p + 1);
  const hasThirdConj =
    afterSecond < line.length &&
    line[afterSecond] === VIRAMA &&
    skipZW(line, afterSecond + 1) < line.length &&
    isConsonant(line[skipZW(line, afterSecond + 1)]);

  // परेण लघौ वा: C + ् + र / ल (when firstCons != र so pure Repha like धर्म्म/धर्म still forces Guru!)
  const isRephaOrLakara =
    !hasThirdConj &&
    firstCons !== RA_CONSONANT &&
    (secondCons === RA_CONSONANT || secondCons === LA_CONSONANT);

  return {
    hasConjunct: true,
    isRephaOrLakaraOnset: isRephaOrLakara,
  };
}

/**
 * Performs Repha Krama-Dvitva normalization (`र्([क-ह])्\1` -> `र्$1`) line-safely
 * while constructing an exact UTF-16 offset map back into `rawLine`.
 */
export function normalizeRephaKramaDvitvaLine(rawLine: string): {
  normalized: string;
  origOffsets: number[];
  kramaDvitvaCount: number;
} {
  let normalized = '';
  const origOffsets: number[] = [];
  let kramaDvitvaCount = 0;

  let i = 0;
  const n = rawLine.length;
  while (i < n) {
    // Match: र (0930) + ् (094D) + C + [Nukta?] + ् + C + [same Nukta?]
    if (
      rawLine[i] === RA_CONSONANT &&
      i + 1 < n &&
      rawLine[i + 1] === VIRAMA &&
      i + 2 < n &&
      isConsonant(rawLine[i + 2])
    ) {
      const c1Start = i + 2;
      let c1End = c1Start + 1;
      if (c1End < n && rawLine[c1End] === NUKTA) c1End++;
      if (c1End < n && rawLine[c1End] === VIRAMA) {
        const c2Start = c1End + 1;
        if (c2Start < n && rawLine[c2Start] === rawLine[c1Start]) {
          // Verify same nukta if present
          const c1Body = rawLine.slice(c1Start, c1End);
          const c2SliceEnd =
            rawLine[c1End - 1] === NUKTA && c2Start + 1 < n && rawLine[c2Start + 1] === NUKTA
              ? c2Start + 2
              : c2Start + 1;
          const c2Body = rawLine.slice(c2Start, c2SliceEnd);
          if (c1Body === c2Body) {
            // Emit 'र्' + C1 (without doubled second consonant)
            origOffsets.push(i, i + 1);
            normalized += RA_CONSONANT + VIRAMA;
            for (let k = c1Start; k < c1End; k++) {
              origOffsets.push(k);
              normalized += rawLine[k];
            }
            kramaDvitvaCount++;
            i = c2SliceEnd;
            continue;
          }
        }
      }
    }

    origOffsets.push(i);
    normalized += rawLine[i];
    i++;
  }
  origOffsets.push(n);
  return { normalized, origOffsets, kramaDvitvaCount };
}

export function normalizeRephaKramaDvitva(text: string): NormalizedShikshaText {
  const lines = text.split('\n');
  const normLines: string[] = [];
  const origOffsets: number[] = [];
  let kramaDvitvaCount = 0;
  let globalOrigBase = 0;

  for (let lIdx = 0; lIdx < lines.length; lIdx++) {
    const line = lines[lIdx];
    const res = normalizeRephaKramaDvitvaLine(line);
    normLines.push(res.normalized);
    kramaDvitvaCount += res.kramaDvitvaCount;
    for (let k = 0; k < res.normalized.length; k++) {
      origOffsets.push(globalOrigBase + res.origOffsets[k]);
    }
    if (lIdx < lines.length - 1) {
      origOffsets.push(globalOrigBase + line.length);
      globalOrigBase += line.length + 1;
    } else {
      origOffsets.push(globalOrigBase + line.length);
    }
  }

  let avagrahaCount = 0;
  let plutaCount = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === AVAGRAHA) avagrahaCount++;
    if (
      text[i] === PLUTA_THREE &&
      i > 0 &&
      (isIndependentVowel(text[i - 1]) ||
        isMatra(text[i - 1]) ||
        isSyllableModifier(text[i - 1]) ||
        isConsonant(text[i - 1]))
    ) {
      plutaCount++;
    }
  }

  return {
    normalized: normLines.join('\n'),
    kramaDvitvaCount,
    avagrahaCount,
    plutaCount,
    origOffsets,
  };
}

export interface ScanShikshaResult {
  syllables: ShikshaSyllable[];
  kramaDvitvaCount: number;
  avagrahaCount: number;
  plutaCount: number;
  hasVedicAccents: boolean;
  halantaMergedCount: number;
}

/**
 * Scans Sanskrit Devanagari text using Shiksha phonetic rules with exact original UTF-16 offsets.
 */
export function scanShikshaSyllables(rawText: string): ScanShikshaResult {
  if (!rawText) {
    return {
      syllables: [],
      kramaDvitvaCount: 0,
      avagrahaCount: 0,
      plutaCount: 0,
      hasVedicAccents: false,
      halantaMergedCount: 0,
    };
  }

  const rawLines = rawText.split('\n');
  const syllables: ShikshaSyllable[] = [];
  let kramaDvitvaCount = 0;
  let avagrahaCount = 0;
  let plutaCount = 0;
  let hasVedicAccents = false;
  let halantaMergedCount = 0;

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex++) {
    const rawLine = rawLines[lineIndex];
    const normRes = normalizeRephaKramaDvitvaLine(rawLine);
    kramaDvitvaCount += normRes.kramaDvitvaCount;
    const line = normRes.normalized;
    const offsets = normRes.origOffsets;
    const len = line.length;
    let i = 0;
    let sawAvagrahaJustBefore = false;

    const mapSpan = (startNorm: number, endNorm: number): { start: number; end: number } => {
      const s = offsets[Math.min(startNorm, offsets.length - 1)] ?? 0;
      const e = offsets[Math.min(endNorm, offsets.length - 1)] ?? rawLine.length;
      return { start: s, end: e };
    };

    const consumeModifiers = (pos: number): { pos: number; hasAnuVis: boolean } => {
      let p = pos;
      let hasAnuVis = false;
      while (p < len && (isSyllableModifier(line[p]) || line[p] === NUKTA)) {
        if (line[p] === ANUSVARA || line[p] === VISARGA) hasAnuVis = true;
        if (isVedicAccentChar(line[p])) hasVedicAccents = true;
        p++;
      }
      return { pos: p, hasAnuVis };
    };

    while (i < len) {
      const ch = line[i];

      if (ch === AVAGRAHA) {
        avagrahaCount++;
        sawAvagrahaJustBefore = true;
        i++;
        continue;
      }

      if (isVedicAccentChar(ch)) {
        hasVedicAccents = true;
      }

      // 1. Sacred syllable Om (ॐ)
      if (ch === OM_CHAR) {
        const start = i;
        i++;
        const mod1 = consumeModifiers(i);
        i = mod1.pos;
        const isPluta = i < len && line[i] === PLUTA_THREE;
        if (isPluta) {
          plutaCount++;
          i++;
          i = consumeModifiers(i).pos;
        }
        const codaEnd = matchTerminalHalantCluster(line, i);
        if (codaEnd !== -1) {
          i = consumeModifiers(codaEnd).pos;
        }
        const span = mapSpan(start, i);
        syllables.push({
          text: rawLine.slice(span.start, span.end),
          weight: 'G',
          matra: isPluta ? 3 : 2,
          isPluta,
          hasAvagrahaAdjacent: sawAvagrahaJustBefore,
          gOptL: false,
          hasYanVyuhaCandidate: false,
          lineIndex,
          charStart: span.start,
          charEnd: span.end,
        });
        sawAvagrahaJustBefore = false;
        continue;
      }

      // 2. Independent Vowel
      if (isIndependentVowel(ch)) {
        const start = i;
        const hasLong = isLongVowel(ch);
        let hasAnuVis = false;
        let hasCoda = false;
        let isPluta = false;
        i++;

        const mod1 = consumeModifiers(i);
        i = mod1.pos;
        if (mod1.hasAnuVis) hasAnuVis = true;

        if (i < len && line[i] === PLUTA_THREE) {
          isPluta = true;
          plutaCount++;
          i++;
          const modP = consumeModifiers(i);
          i = modP.pos;
          if (modP.hasAnuVis) hasAnuVis = true;
        }

        const codaEnd = matchTerminalHalantCluster(line, i);
        if (codaEnd !== -1) {
          hasCoda = true;
          halantaMergedCount++;
          const modC = consumeModifiers(codaEnd);
          i = modC.pos;
          if (modC.hasAnuVis) hasAnuVis = true;
          if (!isPluta && i < len && line[i] === PLUTA_THREE) {
            isPluta = true;
            plutaCount++;
            i = consumeModifiers(i + 1).pos;
          }
        }

        const look = inspectFollowingConjunct(line, i);
        const isHeavy = isPluta || hasLong || hasAnuVis || hasCoda || look.hasConjunct;
        const gOptL =
          !isPluta && !hasLong && !hasAnuVis && !hasCoda && look.hasConjunct && look.isRephaOrLakaraOnset;

        const span = mapSpan(start, i);
        syllables.push({
          text: rawLine.slice(span.start, span.end),
          weight: isHeavy ? 'G' : 'L',
          matra: isPluta ? 3 : isHeavy ? 2 : 1,
          isPluta,
          hasAvagrahaAdjacent: sawAvagrahaJustBefore,
          gOptL,
          hasYanVyuhaCandidate: false,
          lineIndex,
          charStart: span.start,
          charEnd: span.end,
        });
        sawAvagrahaJustBefore = false;
        continue;
      }

      // 3. Consonant (with optional conjunct onset + vowel/matra + Pluta + coda)
      if (isConsonant(ch)) {
        const start = i;
        let pos = i;
        let isStrayHalant = false;
        let hasYanVyuhaCandidate = false;
        let prevConsInOnset = false;

        while (pos < len && isConsonant(line[pos])) {
          const curCons = line[pos];
          if (prevConsInOnset && (curCons === YA_CONSONANT || curCons === VA_CONSONANT)) {
            hasYanVyuhaCandidate = true;
          }
          const afterCons = skipNuktaAndZW(line, pos + 1);
          if (afterCons < len && line[afterCons] === VIRAMA) {
            const afterVirama = skipZW(line, afterCons + 1);
            if (afterVirama < len && isConsonant(line[afterVirama])) {
              prevConsInOnset = true;
              pos = afterVirama;
              continue;
            }
            pos = afterVirama;
            isStrayHalant = true;
            break;
          }
          pos = afterCons;
          break;
        }

        if (isStrayHalant) {
          // Pure Halanta merges into preceding syllable as 'G' if directly adjacent
          const spanEndOrig = mapSpan(start, pos).end;
          const prevSyl = syllables[syllables.length - 1];
          if (
            prevSyl &&
            prevSyl.lineIndex === lineIndex &&
            rawLine.slice(prevSyl.charEnd, spanEndOrig).trim().length === 0
          ) {
            prevSyl.charEnd = spanEndOrig;
            prevSyl.text = rawLine.slice(prevSyl.charStart, spanEndOrig);
            prevSyl.weight = 'G';
            prevSyl.matra = prevSyl.isPluta ? 3 : 2;
            prevSyl.gOptL = false;
            halantaMergedCount++;
          }
          i = pos;
          sawAvagrahaJustBefore = false;
          continue;
        }

        let hasLong = false;
        let hasAnuVis = false;
        let hasCoda = false;
        let isPluta = false;

        while (pos < len && (isMatra(line[pos]) || line[pos] === NUKTA || isZW(line[pos]))) {
          if (isLongMatra(line[pos])) hasLong = true;
          pos++;
        }

        const mod1 = consumeModifiers(pos);
        pos = mod1.pos;
        if (mod1.hasAnuVis) hasAnuVis = true;

        // Naradiya Pluta '३' immediately after vowel/matra/anusvara/visarga/modifier
        if (pos < len && line[pos] === PLUTA_THREE) {
          isPluta = true;
          plutaCount++;
          pos++;
          const modP = consumeModifiers(pos);
          pos = modP.pos;
          if (modP.hasAnuVis) hasAnuVis = true;
        }

        const codaEnd = matchTerminalHalantCluster(line, pos);
        if (codaEnd !== -1) {
          hasCoda = true;
          halantaMergedCount++;
          const modC = consumeModifiers(codaEnd);
          pos = modC.pos;
          if (modC.hasAnuVis) hasAnuVis = true;
          if (!isPluta && pos < len && line[pos] === PLUTA_THREE) {
            isPluta = true;
            plutaCount++;
            pos = consumeModifiers(pos + 1).pos;
          }
        }

        const look = inspectFollowingConjunct(line, pos);
        const isHeavy = isPluta || hasLong || hasAnuVis || hasCoda || look.hasConjunct;
        const gOptL =
          !isPluta && !hasLong && !hasAnuVis && !hasCoda && look.hasConjunct && look.isRephaOrLakaraOnset;

        const span = mapSpan(start, pos);
        syllables.push({
          text: rawLine.slice(span.start, span.end),
          weight: isHeavy ? 'G' : 'L',
          matra: isPluta ? 3 : isHeavy ? 2 : 1,
          isPluta,
          hasAvagrahaAdjacent: sawAvagrahaJustBefore,
          gOptL,
          hasYanVyuhaCandidate,
          lineIndex,
          charStart: span.start,
          charEnd: span.end,
        });
        i = pos;
        sawAvagrahaJustBefore = false;
        continue;
      }

      i++;
    }
  }

  return {
    syllables,
    kramaDvitvaCount,
    avagrahaCount,
    plutaCount,
    hasVedicAccents,
    halantaMergedCount,
  };
}

// --- Pattern & Backtracking Resolvers (G_OPT_L <= 4, Padanta Guru) ---

export function patternOfSyllables(syls: readonly ShikshaSyllable[]): string {
  return syls.map((s) => s.weight).join('');
}

export function matraOfSyllables(syls: readonly ShikshaSyllable[], applyPadantaGuru = false): number {
  let sum = 0;
  for (let i = 0; i < syls.length; i++) {
    const s = syls[i];
    if (applyPadantaGuru && i === syls.length - 1 && s.matra === 1) {
      sum += 2;
    } else {
      sum += s.matra;
    }
  }
  return sum;
}

export interface ResolvedPadaMatch {
  matched: boolean;
  resolvedPattern: string;
  usedPadantaGuru: boolean;
  flippedGOptLIndices: number[];
}

/**
 * Resolves a single pada's L/G weights against `predicate(pattern)`, exploring:
 * 1. Base weights
 * 2. Padanta option (final short syllable -> 'G')
 * 3. `G_OPT_L` backtracking (`परेण लघौ वा`, capped at k <= 4 -> max 16 combinations)
 *    with and without Padanta option.
 */
export function resolvePadaWithBacktracking(
  syls: readonly ShikshaSyllable[],
  predicate: (pattern: string) => boolean,
  allowPadantaGuru = true
): ResolvedPadaMatch {
  const baseArr = syls.map((s) => s.weight);
  const basePat = baseArr.join('');
  if (predicate(basePat)) {
    return {
      matched: true,
      resolvedPattern: basePat,
      usedPadantaGuru: false,
      flippedGOptLIndices: [],
    };
  }

  const lastIdx = syls.length - 1;
  const canPadanta = allowPadantaGuru && lastIdx >= 0 && baseArr[lastIdx] === 'L';

  if (canPadanta) {
    const padArr = baseArr.slice();
    padArr[lastIdx] = 'G';
    const padPat = padArr.join('');
    if (predicate(padPat)) {
      return {
        matched: true,
        resolvedPattern: padPat,
        usedPadantaGuru: true,
        flippedGOptLIndices: [],
      };
    }
  }

  // Collect G_OPT_L positions capped at k <= 4
  const gOptIndices: number[] = [];
  for (let i = 0; i < syls.length && gOptIndices.length < 4; i++) {
    if (syls[i].gOptL && baseArr[i] === 'G') {
      gOptIndices.push(i);
    }
  }

  if (gOptIndices.length > 0) {
    const totalMasks = 1 << gOptIndices.length; // max 16
    // Order masks by popcount ascending (fewest licenses needed first)
    const masks: number[] = [];
    for (let m = 1; m < totalMasks; m++) masks.push(m);
    masks.sort((a, b) => popCount(a) - popCount(b));

    for (let mi = 0; mi < masks.length; mi++) {
      const mask = masks[mi];
      const cand = baseArr.slice();
      const flipped: number[] = [];
      for (let bit = 0; bit < gOptIndices.length; bit++) {
        if ((mask & (1 << bit)) !== 0) {
          const idx = gOptIndices[bit];
          cand[idx] = 'L';
          flipped.push(idx);
        }
      }
      const pat = cand.join('');
      if (predicate(pat)) {
        return {
          matched: true,
          resolvedPattern: pat,
          usedPadantaGuru: false,
          flippedGOptLIndices: flipped,
        };
      }
      if (canPadanta && !flipped.includes(lastIdx)) {
        const padCand = cand.slice();
        padCand[lastIdx] = 'G';
        const padPat = padCand.join('');
        if (predicate(padPat)) {
          return {
            matched: true,
            resolvedPattern: padPat,
            usedPadantaGuru: true,
            flippedGOptLIndices: flipped,
          };
        }
      }
    }
  }

  return {
    matched: false,
    resolvedPattern: basePat,
    usedPadantaGuru: false,
    flippedGOptLIndices: [],
  };
}

function popCount(n: number): number {
  let x = n;
  let c = 0;
  while (x > 0) {
    c += x & 1;
    x >>= 1;
  }
  return c;
}

// --- Upajati & Anushtubh Validators ---

export function matchesSamavrittaPattern(actual: string, expected: string): boolean {
  if (actual.length !== expected.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

export function isArshaUpajatiCadence(pattern: string): boolean {
  if (pattern.length !== 11) return false;
  // Fixed Arsha Trishtubh tail positions 6..10 (0-indexed 5..9): L L G L G, plus 2=G, 4=G, 11=G (or Padanta)
  return (
    pattern[1] === 'G' &&
    pattern[3] === 'G' &&
    pattern.slice(5, 10) === 'LLGLG' &&
    pattern[10] === 'G'
  );
}

export function isClassicalUpajatiPada(pattern: string): boolean {
  if (pattern.length !== 11) return false;
  return pattern.slice(1, 10) === 'GLGGLLGLG' && pattern[10] === 'G';
}

export function isJagatiUpajatiPada(pattern: string): boolean {
  // Vamshastha (LGLGGLLGLGLG) and Indravamsha (GGLGGLLGLGLG)
  return pattern.length === 12 && pattern.slice(1, 12) === 'GLGGLLGLGLG';
}

export function isValidArshaUpajati11Or12Pada(
  syls: readonly ShikshaSyllable[],
  domain: ProsodyDomain
): ResolvedPadaMatch {
  if (syls.length === 11) {
    return resolvePadaWithBacktracking(syls, (pat) =>
      domain === 'CLASSICAL' ? isClassicalUpajatiPada(pat) : isArshaUpajatiCadence(pat)
    );
  }
  if (syls.length === 12) {
    return resolvePadaWithBacktracking(syls, isJagatiUpajatiPada);
  }
  return {
    matched: false,
    resolvedPattern: syls.map((s) => s.weight).join(''),
    usedPadantaGuru: false,
    flippedGOptLIndices: [],
  };
}

export function validateUpajatiPadaShastra(
  syllables: readonly SyllableWeight[],
  domain: ProsodyDomain | CorpusGenre = 'ARSHA'
): ShastraMeterValidationResult {
  const firedRules: ShastraRuleTrace[] = [];
  if (syllables.length !== 11) {
    return {
      isValid: false,
      detectedMeter: 'Unknown',
      diagnosticLevel: 'ERROR',
      message: `अक्षरसंख्या-दोषः: ११ अक्षराणि अपेक्षितानि, परं ${syllables.length} प्राप्तानि।`,
      firedRules,
    };
  }

  const pat = syllables.join('');
  if (!isArshaUpajatiCadence(pat)) {
    return {
      isValid: false,
      detectedMeter: 'Non-Upajati',
      diagnosticLevel: 'ERROR',
      message: 'छन्दोभङ्गः: मुख्य-गण-विन्यासः (त-ज-ग-ग) न मिलति।',
      firedRules,
    };
  }

  const isPos3Guru = pat[2] === 'G';
  const isPos5Laghu = pat[4] === 'L';

  if (!isPos3Guru && !isPos5Laghu) {
    const subMeter = pat[0] === 'G' ? 'इन्द्रवज्रा (Indravajra)' : 'उपेन्द्रवज्रा (Upendravajra)';
    return {
      isValid: true,
      detectedMeter: `उपजातिः - ${subMeter}`,
      diagnosticLevel: 'NONE',
      message: 'सर्वथा शुद्धः पादः।',
      firedRules,
    };
  }

  if (domain === 'ARSHA' || domain === 'VEDIC') {
    const reg = SHASTRA_RULE_REGISTRY.ARSHA_UPAJATI_LICENSE;
    const reason = isPos3Guru
      ? 'तृतीयाक्षरे गुरुत्वम् (यथा गीता २.५.२)'
      : 'पञ्चमाक्षरे आर्ष-लघुत्व-विकल्पः';
    firedRules.push({
      ruleId: reg.id,
      title: reg.title,
      sanskritSutra: reg.sanskritSutra,
      source: reg.source,
      category: reg.category,
      outcome: 'SHASTRA_LICENSE_APPLIED',
      detail: `आर्ष-प्रयोगः स्वीकृतः — ${reason}`,
    });
    return {
      isValid: true,
      detectedMeter: 'आर्ष-उपजातिः (Arsha Upajati Variant)',
      diagnosticLevel: 'INFO_ARSHA_LICENSE',
      message:
        'शुद्धः आर्ष-प्रयोगः: तृतीयाक्षरे/पञ्चमाक्षरे गुरुत्व-विकल्पः आर्ष-काव्येषु छन्दःशास्त्रसम्मतम् अस्ति।',
      firedRules,
    };
  }

  return {
    isValid: false,
    detectedMeter: 'Upajati (Flawed)',
    diagnosticLevel: 'ERROR',
    message: 'लौकिक-काव्य-दोषः: तृतीयाक्षरे लघु (L) एवं पञ्चमाक्षरे गुरु (G) अपेक्षितम्।',
    firedRules,
  };
}

export interface AnushtubhCadenceCheck {
  valid: boolean;
  ruleId?: ShastraRuleId;
  outcome: RuleOutcome;
  cadenceKind: string;
}

export function evaluateAnushtubhCadence(
  pattern: string,
  isEvenPada: boolean,
  domain: ProsodyDomain
): AnushtubhCadenceCheck {
  if (pattern.length !== 8) {
    return { valid: false, outcome: 'WARNING', cadenceKind: 'invalid-length' };
  }
  const cad = pattern.slice(4, 7);
  if (isEvenPada) {
    return cad === 'LGL'
      ? { valid: true, ruleId: 'PINGALA_ANUSHTUBH_PATHYA', outcome: 'APPLIED', cadenceKind: 'Pathya Even (LGL)' }
      : { valid: false, outcome: 'WARNING', cadenceKind: cad };
  }

  if (cad === 'LGG') {
    return { valid: true, ruleId: 'PINGALA_ANUSHTUBH_PATHYA', outcome: 'APPLIED', cadenceKind: 'Pathya Odd (LGG)' };
  }
  if (CLASSICAL_ANUSHTUBH_ODD.has(cad)) {
    const vipulaNames: Readonly<Record<string, string>> = {
      LLL: 'Na-Vipula (न-विपुला)',
      GLL: 'Bha-Vipula (भ-विपुला)',
      GGG: 'Ma-Vipula (म-विपुला)',
      GLG: 'Ra-Vipula (र-विपुला)',
    };
    return {
      valid: true,
      ruleId: 'PINGALA_ANUSHTUBH_VIPULA',
      outcome: 'APPLIED',
      cadenceKind: vipulaNames[cad] ?? 'Vipula',
    };
  }
  if (domain === 'ARSHA' && ARSHA_ANUSHTUBH_ODD_EXTRA.has(cad)) {
    return {
      valid: true,
      ruleId: 'ARSHA_ANUSHTUBH_LICENSE',
      outcome: 'SHASTRA_LICENSE_APPLIED',
      cadenceKind: `Arsha Odd (${cad})`,
    };
  }
  return { valid: false, outcome: 'WARNING', cadenceKind: cad };
}

const CLASSICAL_ODD_VALID_CADENCES: ReadonlySet<string> = new Set([
  'LGG',
  'LLL',
  'GLL',
  'GGG',
  'GLG',
]);

export function isHypermetricArshaOddPattern(pattern: string): boolean {
  if (pattern.length !== 9) return false;
  if (pattern[0] !== 'L' || pattern[1] !== 'L') return false;
  // Shifted 2nd-4th syllables (indices 2, 3, 4) must not be Ja-gana (L-G-L)
  if (pattern.slice(2, 5) === 'LGL') return false;
  return CLASSICAL_ODD_VALID_CADENCES.has(pattern.slice(5, 8));
}

function areSyllablesInSameWord(
  a: ShikshaSyllable | undefined,
  b: ShikshaSyllable | undefined,
  lines?: readonly string[]
): boolean {
  if (!a || !b || a.lineIndex !== b.lineIndex) return false;
  if (a.charEnd === b.charStart) return true;
  if (!lines) return false;
  const between = (lines[a.lineIndex] ?? '').slice(a.charEnd, b.charStart);
  return !/[\s।॥,;:.!?'"()[\]-]/.test(between);
}

export interface HypermetricArshaOddCheck {
  valid: boolean;
  resolved: ResolvedPadaMatch;
  cadenceName?: string;
  initialPairText?: string;
}

export function evaluateHypermetricArshaOddPada(
  syls: readonly ShikshaSyllable[],
  lines?: readonly string[]
): HypermetricArshaOddCheck {
  const unresolved: ResolvedPadaMatch = {
    matched: false,
    resolvedPattern: patternOfSyllables(syls),
    usedPadantaGuru: false,
    flippedGOptLIndices: [],
  };
  if (syls.length !== 9) {
    return { valid: false, resolved: unresolved };
  }
  // Guard 1: Syllables 1 & 2 (indices 0 & 1) must belong to the same >=3-syllable word
  if (
    !areSyllablesInSameWord(syls[0], syls[1], lines) ||
    !areSyllablesInSameWord(syls[1], syls[2], lines)
  ) {
    return { valid: false, resolved: unresolved };
  }
  // Guard 2 & Cadence: Initial L-L, shifted indices 2..4 !== LGL, shifted 5..7 valid Pathya/Vipula
  const resolved = resolvePadaWithBacktracking(syls, isHypermetricArshaOddPattern, false);
  if (!resolved.matched) {
    return { valid: false, resolved };
  }
  const cad = resolved.resolvedPattern.slice(5, 8);
  const names: Readonly<Record<string, string>> = {
    LGG: 'Pathya Odd (पथ्या)',
    LLL: 'Na-Vipula (न-विपुला)',
    GLL: 'Bha-Vipula (भ-विपुला)',
    GGG: 'Ma-Vipula (म-विपुला)',
    GLG: 'Ra-Vipula (र-विपुला)',
  };
  return {
    valid: true,
    resolved,
    cadenceName: names[cad] ?? cad,
    initialPairText: `${syls[0]?.text ?? ''}-${syls[1]?.text ?? ''}`,
  };
}

// --- Auto-Pada Splitter ---

export function hasWordBoundaryBefore(lines: readonly string[], syl: ShikshaSyllable): boolean {
  const line = lines[syl.lineIndex];
  if (!line || syl.charStart === 0) return true;
  const prev = line[syl.charStart - 1];
  return prev === ' ' || prev === '\t' || prev === '।' || prev === '॥' || prev === ',';
}

function splitByDandasOnLine(
  lineText: string,
  lineSyls: readonly ShikshaSyllable[]
): ShikshaSyllable[][] {
  if (lineSyls.length === 0) return [];
  const dandaPositions: number[] = [];
  for (let i = 0; i < lineText.length; i++) {
    if (lineText[i] === '।' || lineText[i] === '॥') {
      dandaPositions.push(i);
    }
  }
  if (dandaPositions.length === 0) return [lineSyls.slice()];

  const groups: ShikshaSyllable[][] = [];
  let cur: ShikshaSyllable[] = [];
  let dIdx = 0;
  for (let s = 0; s < lineSyls.length; s++) {
    const syl = lineSyls[s];
    while (dIdx < dandaPositions.length && syl.charStart > dandaPositions[dIdx]) {
      if (cur.length > 0) {
        groups.push(cur);
        cur = [];
      }
      dIdx++;
    }
    cur.push(syl);
  }
  if (cur.length > 0) groups.push(cur);
  return groups;
}

function splitAtMatraTarget(
  syls: readonly ShikshaSyllable[],
  targetMatra: number,
  allowPadanta = true
): number | null {
  let sum = 0;
  let padantaFallback: number | null = null;
  for (let i = 0; i < syls.length - 1; i++) {
    sum += syls[i].matra;
    if (sum === targetMatra) return i + 1;
    if (allowPadanta && sum + 1 === targetMatra && syls[i].matra === 1 && padantaFallback === null) {
      padantaFallback = i + 1;
    }
    if (sum > targetMatra) return padantaFallback;
  }
  return padantaFallback;
}

function splitHemistichInTwo(
  lines: readonly string[],
  ls: readonly ShikshaSyllable[],
  targetHalf: number,
  isSecondHalf: boolean,
  domain: ProsodyDomain = 'ARSHA'
): ShikshaSyllable[][] {
  if (ls.length <= 1) return [ls.slice()];
  if (ls.length === 2 * targetHalf) {
    return [ls.slice(0, targetHalf), ls.slice(targetHalf)];
  }
  const candA = targetHalf;
  const candB = ls.length - targetHalf;
  if (candA <= 0 || candA >= ls.length || candB <= 0 || candB >= ls.length || candA === candB) {
    const mid = Math.floor(ls.length / 2);
    return [ls.slice(0, mid), ls.slice(mid)];
  }
  const score = (idx: number): number => {
    const first = ls.slice(0, idx);
    const second = ls.slice(idx);
    let sc = hasWordBoundaryBefore(lines, ls[idx]) ? 20 : 0;
    if (targetHalf === 8 || targetHalf === 9) {
      if (
        first.length === 8 &&
        resolvePadaWithBacktracking(
          first,
          (pat) => evaluateAnushtubhCadence(pat, false, domain).valid,
          false
        ).matched
      ) {
        sc += 3;
      } else if (
        domain === 'ARSHA' &&
        first.length === 9 &&
        second.length === 8 &&
        evaluateHypermetricArshaOddPada(first, lines).valid
      ) {
        sc += 5;
      }
      if (
        second.length === 8 &&
        resolvePadaWithBacktracking(
          second,
          (pat) => evaluateAnushtubhCadence(pat, true, domain).valid,
          false
        ).matched
      ) {
        sc += 4;
      }
      if (second.length === 8) sc += 0.2;
    } else if (isSecondHalf && second.length === targetHalf) {
      sc += 0.2;
    }
    return sc;
  };
  const cut = score(candA) >= score(candB) ? candA : candB;
  return [ls.slice(0, cut), ls.slice(cut)];
}

function expandCompoundSegments(
  lines: readonly string[],
  segments: readonly ShikshaSyllable[][],
  domain: ProsodyDomain
): ShikshaSyllable[][] | null {
  if (segments.length < 4) return null;

  // 1. Mixed 11/22 Trishtubh-family culaka or 12/24 Jagati-family culaka (e.g. [11, 11, 22, 22], [12, 12, 24, 24])
  for (const halfLen of [11, 12] as const) {
    const doubleLen = halfLen * 2;
    const allMatch = segments.every((s) => s.length === halfLen || s.length === doubleLen);
    const hasSingle = segments.some((s) => s.length === halfLen);
    const hasDouble = segments.some((s) => s.length === doubleLen);
    if (allMatch && hasSingle && hasDouble) {
      const expanded: ShikshaSyllable[][] = [];
      for (const seg of segments) {
        if (seg.length === doubleLen) {
          expanded.push(seg.slice(0, halfLen), seg.slice(halfLen));
        } else {
          expanded.push(seg);
        }
      }
      return expanded;
    }
  }

  // 2. Multi-shloka Anushtubh hemistichs ([16, 16, 16, 16], [16, 16, 16, 16, 16, 16], ...)
  if (
    segments.length % 2 === 0 &&
    segments.every((s) => s.length >= 14 && s.length <= 18) &&
    segments.filter((s) => s.length === 16).length >= Math.ceil(segments.length / 2)
  ) {
    // Preserve genuine 16-syllable Samavritta (e.g., Panchachamara) on 4-line verses
    if (segments.length === 4) {
      const samavritta16 = SHASTRA_SAMAVRITTA_CATALOG.filter((spec) => spec.syllablesPerPada === 16);
      const isSamavritta16 = samavritta16.some(
        (spec) =>
          segments.filter(
            (s) =>
              s.length === 16 &&
              resolvePadaWithBacktracking(s, (pat) => matchesSamavrittaPattern(pat, spec.pattern)).matched
          ).length >= 2
      );
      if (isSamavritta16) return null;
    }

    const expanded: ShikshaSyllable[][] = [];
    for (let i = 0; i < segments.length; i++) {
      const pair = splitHemistichInTwo(lines, segments[i], 8, i % 2 === 1, domain);
      expanded.push(pair[0], pair[1]);
    }
    return expanded;
  }

  return null;
}

export function splitIntoShastraPadas(
  input: string | readonly string[],
  syllables: readonly ShikshaSyllable[],
  domain: ProsodyDomain = 'ARSHA'
): ShikshaSyllable[][] {
  const lines = typeof input === 'string' ? input.split('\n') : input.slice();
  const byLine: ShikshaSyllable[][] = lines.map(() => []);
  for (let i = 0; i < syllables.length; i++) {
    const sp = syllables[i];
    if (sp.lineIndex >= 0 && sp.lineIndex < byLine.length) {
      byLine[sp.lineIndex].push(sp);
    }
  }

  // Expand lines containing mid-line dandas if any line has multiple clauses separated by '।'
  const segments: ShikshaSyllable[][] = [];
  for (let l = 0; l < lines.length; l++) {
    const lineSyls = byLine[l];
    if (lineSyls.length === 0) continue;
    const splitClauses = splitByDandasOnLine(lines[l], lineSyls);
    for (let c = 0; c < splitClauses.length; c++) {
      if (splitClauses[c].length > 0) segments.push(splitClauses[c]);
    }
  }

  if (segments.length === 0) return [];
  if (segments.length >= 4) {
    const expanded = expandCompoundSegments(lines, segments, domain);
    if (expanded) return expanded;
  }
  if (segments.length === 4) return segments;

  // Vedic tripada check (Gayatri 8+8+8 = 24 or Nicrit/Bhurik/Virat/Svarat 22..26, Ushnik 26..30)
  if (segments.length === 3) {
    const total = syllables.length;
    if (
      domain === 'VEDIC' ||
      (total >= 21 && total <= 30 && segments.every((s) => s.length >= 6 && s.length <= 13))
    ) {
      return segments;
    }
    const allHalfSized = segments.every((arr) => arr.length >= 12 && arr.length <= 20);
    if (allHalfSized && total >= 38 && total <= 56) {
      const padas: ShikshaSyllable[][] = [];
      for (const ls of segments) {
        const s = splitHemistichInTwo(lines, ls, 8, false, domain);
        padas.push(s[0], s[1]);
      }
      return padas;
    }
    let maxIdx = 0;
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].length > segments[maxIdx].length) maxIdx = i;
    }
    const avgOther =
      segments.reduce((acc, arr, idx) => (idx === maxIdx ? acc : acc + arr.length), 0) / 2;
    const padas: ShikshaSyllable[][] = [];
    for (let i = 0; i < segments.length; i++) {
      if (i === maxIdx) {
        const s = splitHemistichInTwo(lines, segments[i], Math.round(avgOther), false, domain);
        padas.push(s[0], s[1]);
      } else {
        padas.push(segments[i]);
      }
    }
    return padas;
  }

  if (segments.length === 2) {
    const l1 = segments[0];
    const l2 = segments[1];
    // Prevent Ardhasamavṛtta (Viyoginī 10+11 = 14+16 = 30 mātrās, Pushpitagra 12+13, Aupacchandasika 11+12)
    // from being misclassified as Gīti/Āryā when clean word boundaries & cadence match the syllable meter.
    const isViyoginiPair =
      l1.length === 21 &&
      l2.length === 21 &&
      hasWordBoundaryBefore(lines, l1[10]) &&
      hasWordBoundaryBefore(lines, l2[10]) &&
      resolvePadaWithBacktracking(
        l1.slice(0, 10),
        (pat) => pat.slice(0, 9) === 'LLGLLGLGL',
        false,
      ).matched;
    if (isViyoginiPair) {
      return [l1.slice(0, 10), l1.slice(10), l2.slice(0, 10), l2.slice(10)];
    }

    // Try Arya / Giti Matra partition (12+18 = 30 first half, 12+15 = 27 or 12+18 = 30 second half)
    const m1 = matraOfSyllables(l1, true);
    const m2 = matraOfSyllables(l2, true);
    const m1Strict = matraOfSyllables(l1, false);
    const m2Strict = matraOfSyllables(l2, false);
    if (
      (m1Strict === 30 || m1 === 30) &&
      (m2Strict === 27 || m2Strict === 30 || m2 === 27 || m2 === 30)
    ) {
      const c1 = splitAtMatraTarget(l1, 12, true);
      const c2 = splitAtMatraTarget(l2, 12, true);
      if (c1 !== null && c2 !== null) {
        return [l1.slice(0, c1), l1.slice(c1), l2.slice(0, c2), l2.slice(c2)];
      }
    }

    const total = l1.length + l2.length;
    if (total === 16) return [l1, l2];
    // Ardhasamavṛtta hemistich targets (Pushpitagra 12+13, Aupacchandasika 11+12, Viyogini 10+11)
    let targetHalf: number;
    if (l1.length === 25 && l2.length === 25) {
      targetHalf = 12;
    } else if (l1.length === 23 && l2.length === 23) {
      targetHalf = 11;
    } else if (l1.length === 21 && l2.length === 21) {
      targetHalf = 10;
    } else {
      targetHalf =
        Math.abs(l1.length - l2.length) <= 4
          ? Math.round((l1.length + l2.length) / 4)
          : Math.round(Math.min(l1.length, l2.length) / 2);
    }
    const p12 = splitHemistichInTwo(lines, l1, targetHalf, false, domain);
    const p34 = splitHemistichInTwo(lines, l2, targetHalf, true, domain);
    return [...p12, ...p34];
  }

  if (segments.length === 1) {
    const syls = segments[0];
    const n = syls.length;
    if (n < 12) return [syls];

    // Vedic tripada continuous split (22..26 -> ~8+8+8)
    if (domain === 'VEDIC' && n >= 22 && n <= 26) {
      const c1 = Math.min(8, Math.floor(n / 3));
      const c2 = Math.min(n - 6, c1 + 8);
      return [syls.slice(0, c1), syls.slice(c1, c2), syls.slice(c2)];
    }

    // Single-line Arya / Giti
    const tm = matraOfSyllables(syls, true);
    if (tm === 57 || tm === 60) {
      const c1 = splitAtMatraTarget(syls, 12, true);
      const c2 = c1 !== null ? splitAtMatraTarget(syls, 30, true) : null;
      const c3 = c2 !== null ? splitAtMatraTarget(syls, 42, true) : null;
      if (c1 !== null && c2 !== null && c3 !== null) {
        return [syls.slice(0, c1), syls.slice(c1, c2), syls.slice(c2, c3), syls.slice(c3)];
      }
    }

    if (n >= 45 && n <= 51) {
      const pSize = Math.round(n / 6);
      return [
        syls.slice(0, pSize),
        syls.slice(pSize, pSize * 2),
        syls.slice(pSize * 2, pSize * 3),
        syls.slice(pSize * 3, pSize * 4),
        syls.slice(pSize * 4, pSize * 5),
        syls.slice(pSize * 5),
      ];
    }

    if (n === 16) return [syls.slice(0, 8), syls.slice(8, 16)];
    if (n % 4 === 0 && n >= 28) {
      const q = n / 4;
      return [syls.slice(0, q), syls.slice(q, q * 2), syls.slice(q * 2, q * 3), syls.slice(q * 3)];
    }

    const candidates = [8, 11, 12, 13, 14, 15, 16, 17, 19, 21];
    let bestTarget = Math.round(n / 4);
    let bestDiff = 999;
    for (const c of candidates) {
      const diff = Math.abs(n - 4 * c);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestTarget = c;
      }
    }
    const snap = (approx: number, minIdx: number, maxIdx: number): number => {
      let best = Math.max(minIdx, Math.min(maxIdx, approx));
      let bestScore = -999;
      for (let idx = Math.max(minIdx, approx - 2); idx <= Math.min(maxIdx, approx + 2); idx++) {
        let s = -Math.abs(idx - approx);
        if (hasWordBoundaryBefore(lines, syls[idx])) s += 3;
        if (s > bestScore) {
          bestScore = s;
          best = idx;
        }
      }
      return best;
    };
    const b1 = snap(bestTarget, 2, n - 6);
    const b2 = snap(b1 + bestTarget, b1 + 2, n - 4);
    const b3 = snap(b2 + bestTarget, b2 + 2, n - 2);
    return [syls.slice(0, b1), syls.slice(b1, b2), syls.slice(b2, b3), syls.slice(b3)];
  }

  return segments;
}

// --- Vedic Chandas Analyzer (Nicrit/Bhurik/Virat/Svarat + Yan-Vyuha) ---

export function analyzeVedicMeter(padas: readonly ShikshaSyllable[][]): VedicAnalysisResult | null {
  const all = padas.reduce<ShikshaSyllable[]>((acc, p) => acc.concat(p), []);
  const total = all.length;
  if (total === 0) return null;

  const vyuhaCandidates: VedicAnalysisResult['vyuhaCandidates'] = [];
  for (let pIdx = 0; pIdx < padas.length; pIdx++) {
    for (let sIdx = 0; sIdx < padas[pIdx].length; sIdx++) {
      const s = padas[pIdx][sIdx];
      if (s.hasYanVyuhaCandidate) {
        vyuhaCandidates.push({
          padaIndex: pIdx,
          syllableIndex: sIdx,
          text: s.text,
          expandedEstimate: total + vyuhaCandidates.length + 1,
        });
      }
    }
  }

  // Pick closest Vedic Chandas within [-2, +2] tolerance
  let bestSpec: VedicChandasSpec | null = null;
  let bestAbsDelta = 99;
  for (const spec of VEDIC_CHANDAS_CATALOG) {
    const absD = Math.abs(total - spec.syllables);
    if (absD <= 2 && absD < bestAbsDelta) {
      bestAbsDelta = absD;
      bestSpec = spec;
    }
  }

  if (!bestSpec) return null;
  const delta = total - bestSpec.syllables;
  let vikriti: VedicAnalysisResult['vikriti'] = 'Exact';
  let vikritiSanskrit = '';
  if (delta === -1) {
    vikriti = 'Nicrit';
    vikritiSanskrit = 'निचृत्';
  } else if (delta === 1) {
    vikriti = 'Bhurik';
    vikritiSanskrit = 'भुरिक्';
  } else if (delta === -2) {
    vikriti = 'Virat';
    vikritiSanskrit = 'विराट्';
  } else if (delta === 2) {
    vikriti = 'Svarat';
    vikritiSanskrit = 'स्वराट्';
  }

  const resolvedByVyuha =
    delta < 0 && vyuhaCandidates.length >= Math.abs(delta);

  return {
    meterName: vikriti === 'Exact' ? `Vedic ${bestSpec.name}` : `Vedic ${vikriti} ${bestSpec.name}`,
    meterSanskrit:
      vikritiSanskrit.length > 0 ? `${vikritiSanskrit} ${bestSpec.sanskrit}` : bestSpec.sanskrit,
    baseSyllables: bestSpec.syllables,
    actualSyllables: total,
    vikriti,
    vikritiSanskrit,
    delta,
    vyuhaCandidates,
    resolvedByVyuha,
  };
}

// --- Paninian Sandhi / Samasa Yati Analyzer ---

const BOUND_SUFFIX_PREFIXES: readonly string[] = [
  'स्य',
  'स्यः',
  'णां',
  'नां',
  'नाम्',
  'एण',
  'एन',
  'आत्',
  'आन्',
  'आम्',
  'आनि',
  'एषु',
  'एभ्यः',
  'ओः',
  'न्ति',
  'त्तः',
  'ताम्',
  'तुम्',
  'त्वा',
  'यते',
  'न्ते',
  'महे',
  'वहे',
];

const SAMASA_PURVAPADA_SUFFIXES: readonly string[] = [
  'महा',
  'परम',
  'राज',
  'देव',
  'सर्व',
  'विश्व',
  'दिव्य',
  'नव',
  'पूर्ण',
  'बहु',
  'अल्प',
  'सत्',
  'सु',
  'निः',
  'निर्',
  'निस्',
  'दुः',
  'दुर्',
  'दुस्',
  'अति',
  'अधि',
  'अनु',
  'अप',
  'अभि',
  'अव',
  'आ',
  'उप',
  'परि',
  'प्र',
  'प्रति',
  'वि',
  'सम्',
  'अन्तर्',
  'पुनर्',
  'सह',
  'यथा',
  'तथा',
  'नाना',
  'कान्ता',
  'विरह',
  'गुरु',
  'लघु',
  'मनः',
  'तपः',
  'धर्म',
  'कर्म',
  'काल',
  'वन',
  'जल',
  'गिरि',
  'हरि',
  'रवि',
  'शशि',
  'निज',
  'स्व',
  'पर',
  'सद्',
  'प्रथम',
  'चरम',
];

const ACH_SANDHI_MATRAS_OR_VOWELS = /[आऐऔओईऊएाीूेैोौ]$/;

function stripModifierChars(s: string): string {
  return s.replace(/[\u0901\u0902\u0903\u0951-\u0954\u1CD0-\u1CFF\u200C\u200D]/g, '');
}

function getWordSpanAround(line: string, syl: ShikshaSyllable): { start: number; end: number } {
  let start = syl.charStart;
  while (start > 0 && !/[\s।॥,]/.test(line[start - 1])) start--;
  let end = syl.charEnd;
  while (end < line.length && !/[\s।॥,]/.test(line[end])) end++;
  return { start, end };
}

export function classifyYatiSplit(
  lines: readonly string[],
  syls: readonly ShikshaSyllable[],
  cutIndex: number
): { boundaryKind: YatiBoundaryKind; isValid: boolean; detail: string } {
  if (cutIndex <= 0 || cutIndex >= syls.length) {
    return { boundaryKind: 'STRICT_PADANTA', isValid: true, detail: 'पादान्त-विरामः' };
  }

  const prevSyl = syls[cutIndex - 1];
  const nextSyl = syls[cutIndex];

  // Cross-line or explicit whitespace/punctuation between prevSyl and nextSyl
  if (prevSyl.lineIndex !== nextSyl.lineIndex) {
    return { boundaryKind: 'STRICT_PADANTA', isValid: true, detail: 'STRICT_PADANTA (पङ्क्ति-विरामः)' };
  }

  const line = lines[prevSyl.lineIndex] ?? '';
  const gap = line.slice(prevSyl.charEnd, nextSyl.charStart);
  if (/[\s।॥,]/.test(gap)) {
    return { boundaryKind: 'STRICT_PADANTA', isValid: true, detail: 'STRICT_PADANTA (स्पष्ट पदान्तः)' };
  }

  // Same continuous token: inspect left & right fragments around cutIndex
  const wordSpan = getWordSpanAround(line, prevSyl);
  const leftText = line.slice(wordSpan.start, prevSyl.charEnd);
  const rightText = line.slice(nextSyl.charStart, wordSpan.end);
  const cleanLeft = stripModifierChars(leftText);
  const prevClean = stripModifierChars(prevSyl.text);

  // Paninian padanta/stem check: if leftText is a known padanta or stem,
  // treat the yati split as valid and suppress false YATI_WARNING
  const isKnownPadantaOrStemLeft = isKnownPadantaOrStem(cleanLeft);
  const nextClean = stripModifierChars(nextSyl.text);

  // 1. Bound suffix immediately on right -> clear internal break (Yati Bhanga)
  const startsWithBoundSuffix = BOUND_SUFFIX_PREFIXES.some(
    (suf) => rightText === suf || nextClean === suf || rightText.startsWith(suf + ' ')
  );
  if (startsWithBoundSuffix || (rightText.length <= 2 && /^(स्य|ति|तः|त्तः|न्ति)$/.test(nextClean))) {
    return {
      boundaryKind: 'INTERNAL_BREAK',
      isValid: false,
      detail: `विभक्ति/प्रत्यय-मध्य-विच्छेदः (${leftText}|${rightText}) — यतिभङ्ग-सूचना।`,
    };
  }

  // 2. Recognized Samasa Purvapada boundary (including Dvitiya/Aluk Anusvara-ended Purvapada e.g. शापेनास्तं|गमितमहिमा)
  const hasAnusvaraPurvapada =
    stripModifierChars(prevSyl.text) !== prevSyl.text &&
    prevSyl.text.endsWith(ANUSVARA) &&
    cleanLeft.length >= 4 &&
    rightText.length >= 3;

  const isSamasaPurvapada =
    hasAnusvaraPurvapada ||
    SAMASA_PURVAPADA_SUFFIXES.some(
      (p) =>
        cleanLeft.endsWith(p) &&
        (cleanLeft === p || cleanLeft.length >= p.length + 2) &&
        nextSyl.lineIndex === prevSyl.lineIndex &&
        rightText.length >= 3
    );
  if (isSamasaPurvapada) {
    return {
      boundaryKind: 'SAMASA_BOUNDARY',
      isValid: true,
      detail: `समास-पूर्वपद-यतिः (${leftText} + ${rightText})।`,
    };
  }

  // 3. Visarga / Hal / Ach Sandhi coalescence at juncture
  // 3a. Visarga-O or Repha sandhi at prevSyl, or assimilated Hal conjunct starting nextSyl
  const hasHalOrVisargaSandhi =
    prevClean.endsWith('ो') ||
    (/^[क-ह]्[क-ह]/.test(nextClean) && /^[नदजगबलशषस]्/.test(nextClean)) ||
    /र्$/.test(prevClean) ||
    nextClean.startsWith('र्');

  if (hasHalOrVisargaSandhi && cleanLeft.length >= 3 && rightText.length >= 3) {
    return {
      boundaryKind: 'SANDHI_BOUNDARY',
      isValid: true,
      detail: `विसर्ग/हल्-सन्धि-यतिः (${leftText} | ${rightText})।`,
    };
  }

  // 3b. Ach Sandhi (Guna / Vriddhi / Savarna Dirgha / Yan) where merged vowel spans prevSyl and opens a polysyllabic uttarapada
  const isCoalescedAch =
    ACH_SANDHI_MATRAS_OR_VOWELS.test(prevClean) &&
    (prevClean.endsWith('े') ||
      prevClean.endsWith('ै') ||
      prevClean.endsWith('ो') ||
      prevClean.endsWith('ौ') ||
      prevClean.endsWith('ा') ||
      prevClean.endsWith('ी') ||
      prevClean.endsWith('ू'));
  const isYanSandhi =
    (prevClean.endsWith('इ') || prevClean.endsWith('ि') || prevClean.endsWith('उ') || prevClean.endsWith('ु')) &&
    /^(?:[यवर]|[क-ह]्[यवर])/.test(nextClean);
  const hasAchSandhi =
    cleanLeft.length >= 3 && rightText.length >= 4 && (isCoalescedAch || isYanSandhi);

  if (hasAchSandhi) {
    return {
      boundaryKind: 'SANDHI_BOUNDARY',
      isValid: true,
      detail: `अच्-सन्धि-यतिः (${leftText} | ${rightText})।`,
    };
  }

  if (isKnownPadantaOrStemLeft && rightText.length >= 2) {
    return {
      boundaryKind: 'SAMASA_BOUNDARY',
      isValid: true,
      detail: `पदान्त/प्रातिपदिक-समास-यतिः (${leftText} | ${rightText})।`,
    };
  }

  // Otherwise true internal word/root split without Sandhi or Samasa license
  return {
    boundaryKind: 'INTERNAL_BREAK',
    isValid: false,
    detail: `पद-मध्य-यति-भङ्गः (${leftText}|${rightText}) — यतिस्थान पर पदान्त/सन्धि/समास अपेक्षित।`,
  };
}

export function analyzeYatiBoundaries(
  lines: readonly string[],
  padas: readonly ShikshaSyllable[][],
  meterName: string
): { evaluations: YatiEvaluation[]; warnings: YatiWarning[] } {
  const baseMeterName = meterName.replace(/\s*\(Arsha Variant\)$/, '').replace(/^Vedic\s+(?:Nicrit|Bhurik|Virat|Svarat)\s+/, '');
  const caesuras = YATI_CAESURA_MAP[baseMeterName];
  if (!caesuras || caesuras.length === 0) {
    return { evaluations: [], warnings: [] };
  }

  const evaluations: YatiEvaluation[] = [];
  const warnings: YatiWarning[] = [];

  for (let pIdx = 0; pIdx < padas.length; pIdx++) {
    const syls = padas[pIdx];
    for (let c = 0; c < caesuras.length; c++) {
      const cut = caesuras[c];
      if (cut >= syls.length) continue;
      const res = classifyYatiSplit(lines, syls, cut);
      evaluations.push({
        padaIndex: pIdx,
        caesuraPos: cut,
        boundaryKind: res.boundaryKind,
        isValid: res.isValid,
        detail: res.detail,
      });

      if (!res.isValid) {
        const prev = syls[cut - 1];
        const next = syls[cut];
        const anchorLine = prev.lineIndex;
        const start = prev.charStart;
        const end = next.lineIndex === anchorLine ? next.charEnd : prev.charEnd;
        const line = lines[anchorLine] ?? '';
        warnings.push({
          code: 'YATI_WARNING',
          padaIndex: pIdx,
          syllablePos: cut,
          lineIndex: anchorLine,
          charStart: start,
          charEnd: end,
          snippet: line.slice(start, end),
          meterName: baseMeterName,
          expectedCaesura: cut,
          boundaryKind: res.boundaryKind,
          message: `पाद ${pIdx + 1}, अक्षर ${cut} पर यति-सूचना (YATI_WARNING): ${res.detail}`,
        });
      }
    }
  }

  return { evaluations, warnings };
}

// --- Integrated Shastra-Driven Prosody Engine Class (v6.1) ---

export interface ShastraAnalysisInput {
  text: string | readonly string[];
  domain?: ProsodyDomain;
  genre?: CorpusGenre;
}

export interface ShastraPadaSummary {
  padaIndex: number;
  syllables: ShikshaSyllable[];
  rawPattern: string;
  resolvedPattern: string;
  matraCount: number;
  usedPadantaGuru: boolean;
  flippedGOptLIndices: number[];
  isValid: boolean;
  note?: string;
}

export type EngineReportSeverity =
  | 'NONE'
  | 'SHASTRA_LICENSE_APPLIED'
  | 'YATI_WARNING'
  | 'ERROR';

export interface ShastraEngineReport {
  version: '6.1';
  domain: ProsodyDomain;
  meterName: string;
  meterSanskrit?: string;
  meterCategory:
    | 'samavritta'
    | 'ardhasamavritta'
    | 'upajati'
    | 'anushtubh'
    | 'matra'
    | 'vedic'
    | 'unknown'
    | 'prose';
  isValid: boolean;
  severity: EngineReportSeverity;
  padas: ShastraPadaSummary[];
  firedShastraRules: ShastraRuleTrace[];
  yatiEvaluations: YatiEvaluation[];
  yatiWarnings: YatiWarning[];
  vedicAnalysis?: VedicAnalysisResult;
  kramaDvitvaCount: number;
  avagrahaCount: number;
  plutaCount: number;
}

function deriveReportSeverity(
  report: Omit<ShastraEngineReport, 'severity'>
): EngineReportSeverity {
  if (!report.isValid) return 'ERROR';
  if (report.yatiWarnings.length > 0) return 'YATI_WARNING';
  if (report.firedShastraRules.some((r) => r.outcome === 'SHASTRA_LICENSE_APPLIED')) {
    return 'SHASTRA_LICENSE_APPLIED';
  }
  return 'NONE';
}

function resolveEffectiveDomain(
  text: string,
  scan: ScanShikshaResult,
  options?: { domain?: ProsodyDomain; genre?: CorpusGenre }
): ProsodyDomain {
  if (options?.domain) return options.domain;
  if (options?.genre === 'CLASSICAL') return 'CLASSICAL';

  // Auto-detect Vedic domain when Vedic svaras (स्वरित/उदात्त/अनुदात्त) or attached Naradiya Pluta '३' appear
  if (scan.hasVedicAccents || scan.plutaCount > 0) {
    return 'VEDIC';
  }
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 3 && scan.syllables.length >= 21 && scan.syllables.length <= 29) {
    return 'VEDIC';
  }
  return options?.genre ?? 'ARSHA';
}

function addUniqueRuleTrace(
  traces: ShastraRuleTrace[],
  seen: Set<string>,
  ruleId: ShastraRuleId,
  outcome: RuleOutcome,
  detail: string,
  padaIndex?: number,
  syllableIndex?: number
): void {
  const key = `${ruleId}:${outcome}:${padaIndex ?? -1}:${syllableIndex ?? -1}`;
  if (seen.has(key)) return;
  seen.add(key);
  const def = SHASTRA_RULE_REGISTRY[ruleId];
  traces.push({
    ruleId,
    title: def.title,
    sanskritSutra: def.sanskritSutra,
    source: def.source,
    category: def.category,
    outcome,
    detail,
    ...(padaIndex !== undefined ? { padaIndex } : {}),
    ...(syllableIndex !== undefined ? { syllableIndex } : {}),
  });
}

export class ShastraDrivenProsodyEngine {
  readonly version = '6.1' as const;
  readonly registry = SHASTRA_RULE_REGISTRY;

  scan(text: string): ScanShikshaResult {
    return scanShikshaSyllables(text);
  }

  validateUpajatiPada(
    syllables: readonly SyllableWeight[],
    domain: ProsodyDomain | CorpusGenre = 'ARSHA'
  ): ShastraMeterValidationResult {
    return validateUpajatiPadaShastra(syllables, domain);
  }

  analyze(
    input: string | readonly string[],
    options?: { domain?: ProsodyDomain; genre?: CorpusGenre }
  ): ShastraEngineReport {
    const core = this.analyzeCore(input, options);
    return {
      ...core,
      severity: deriveReportSeverity(core),
    };
  }

  private analyzeCore(
    input: string | readonly string[],
    options?: { domain?: ProsodyDomain; genre?: CorpusGenre }
  ): Omit<ShastraEngineReport, 'severity'> {
    const joined = typeof input === 'string' ? input : input.join('\n');
    const lines = typeof input === 'string' ? input.split('\n') : input.slice();
    const scan = scanShikshaSyllables(joined);
    const domain = resolveEffectiveDomain(joined, scan, options);

    const traces: ShastraRuleTrace[] = [];
    const seen = new Set<string>();

    if (scan.syllables.length > 0) {
      addUniqueRuleTrace(
        traces,
        seen,
        'SHIKSHA_MATRA_KALA',
        'APPLIED',
        `${scan.syllables.length} अक्षराणि (${scan.halantaMergedCount} हलन्त-संयोग सहित)।`
      );
    }
    if (scan.kramaDvitvaCount > 0) {
      addUniqueRuleTrace(
        traces,
        seen,
        'SHIKSHA_REPHA_KRAMA_DVITVA',
        'APPLIED',
        `${scan.kramaDvitvaCount} रेफ-द्वित्व (यथा धर्म्म→धर्म) का मानकीकरण।`
      );
    }
    if (scan.avagrahaCount > 0) {
      addUniqueRuleTrace(
        traces,
        seen,
        'SHIKSHA_AVAGRAHA_ZERO',
        'APPLIED',
        `${scan.avagrahaCount} अवग्रह 'ऽ' (0 मात्रा / 0 अक्षर)।`
      );
    }
    if (scan.plutaCount > 0) {
      addUniqueRuleTrace(
        traces,
        seen,
        'SHIKSHA_PLUTA_NARADIYA',
        'APPLIED',
        `${scan.plutaCount} प्लुत '३' स्वर (3 मात्रा Guru) संरक्षित।`
      );
    }

    const dandaCount = (joined.match(/[।॥]/g) || []).length;
    if (scan.syllables.length > 100 || (joined.length > 400 && dandaCount < 6)) {
      return {
        version: '6.1',
        domain,
        meterName: 'Prose',
        meterSanskrit: 'गद्यम्',
        meterCategory: 'prose',
        isValid: true,
        padas: [],
        firedShastraRules: traces,
        yatiEvaluations: [],
        yatiWarnings: [],
        kramaDvitvaCount: scan.kramaDvitvaCount,
        avagrahaCount: scan.avagrahaCount,
        plutaCount: scan.plutaCount,
      };
    }

    const rawPadas = splitIntoShastraPadas(input, scan.syllables, domain);

    // 1. Vedic Analysis when domain === 'VEDIC'
    if (domain === 'VEDIC') {
      const vedic = analyzeVedicMeter(rawPadas);
      if (vedic) {
        if (vedic.delta !== 0) {
          addUniqueRuleTrace(
            traces,
            seen,
            'VEDIC_CHANDAS_TOLERANCE',
            'SHASTRA_LICENSE_APPLIED',
            `${vedic.vikritiSanskrit} (${vedic.delta > 0 ? '+' : ''}${vedic.delta} अक्षर): ${vedic.actualSyllables}/${vedic.baseSyllables}।`
          );
        } else {
          addUniqueRuleTrace(
            traces,
            seen,
            'VEDIC_CHANDAS_TOLERANCE',
            'APPLIED',
            `शुद्ध ${vedic.meterSanskrit}: ${vedic.actualSyllables} अक्षराणि।`
          );
        }
        if (vedic.vyuhaCandidates.length > 0) {
          addUniqueRuleTrace(
            traces,
            seen,
            'VEDIC_YAN_VYUHA',
            vedic.resolvedByVyuha ? 'SHASTRA_LICENSE_APPLIED' : 'INFO',
            `यण्-व्यूह सम्भावना: ${vedic.vyuhaCandidates.map((v) => v.text).join(', ')}।`
          );
        }
        const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => ({
          padaIndex: pIdx,
          syllables: syls,
          rawPattern: patternOfSyllables(syls),
          resolvedPattern: patternOfSyllables(syls),
          matraCount: matraOfSyllables(syls),
          usedPadantaGuru: false,
          flippedGOptLIndices: [],
          isValid: true,
        }));
        return {
          version: '6.1',
          domain,
          meterName: vedic.meterName,
          meterSanskrit: vedic.meterSanskrit,
          meterCategory: 'vedic',
          isValid: true,
          padas: padaSummaries,
          firedShastraRules: traces,
          yatiEvaluations: [],
          yatiWarnings: [],
          vedicAnalysis: vedic,
          kramaDvitvaCount: scan.kramaDvitvaCount,
          avagrahaCount: scan.avagrahaCount,
          plutaCount: scan.plutaCount,
        };
      }
    }

    // 2. Arya / Giti Matra Vritta Check
    if (rawPadas.length === 4) {
      const tryMatraTarget = (syls: readonly ShikshaSyllable[], target: number): ResolvedPadaMatch => {
        const direct = matraOfSyllables(syls, false);
        if (direct === target) {
          return {
            matched: true,
            resolvedPattern: patternOfSyllables(syls),
            usedPadantaGuru: false,
            flippedGOptLIndices: [],
          };
        }
        const pad = matraOfSyllables(syls, true);
        if (pad === target) {
          return {
            matched: true,
            resolvedPattern: patternOfSyllables(syls),
            usedPadantaGuru: true,
            flippedGOptLIndices: [],
          };
        }
        return {
          matched: false,
          resolvedPattern: patternOfSyllables(syls),
          usedPadantaGuru: false,
          flippedGOptLIndices: [],
        };
      };

      const m0 = tryMatraTarget(rawPadas[0], 12);
      const m1 = tryMatraTarget(rawPadas[1], 18);
      const m2 = tryMatraTarget(rawPadas[2], 12);
      const m3Arya = tryMatraTarget(rawPadas[3], 15);
      const m3Giti = tryMatraTarget(rawPadas[3], 18);

      if (m0.matched && m1.matched && m2.matched && (m3Arya.matched || m3Giti.matched)) {
        const isArya = m3Arya.matched;
        const m3 = isArya ? m3Arya : m3Giti;
        const resolvedArr = [m0, m1, m2, m3];
        addUniqueRuleTrace(
          traces,
          seen,
          'PINGALA_MATRA_ARYA_GITI',
          'APPLIED',
          isArya ? 'आर्या मात्रिक-विन्यासः (12-18-12-15)' : 'गीति मात्रिक-विन्यासः (12-18-12-18)'
        );
        const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
          const r = resolvedArr[pIdx];
          if (r.usedPadantaGuru) {
            addUniqueRuleTrace(
              traces,
              seen,
              'PINGALA_PADANTA_GURU',
              'APPLIED',
              `पाद ${pIdx + 1} अन्त्य लघु → गुरु विकल्पः।`,
              pIdx
            );
          }
          return {
            padaIndex: pIdx,
            syllables: syls,
            rawPattern: patternOfSyllables(syls),
            resolvedPattern: r.resolvedPattern,
            matraCount: matraOfSyllables(syls, r.usedPadantaGuru),
            usedPadantaGuru: r.usedPadantaGuru,
            flippedGOptLIndices: [],
            isValid: true,
          };
        });

        return {
          version: '6.1',
          domain,
          meterName: isArya ? 'Arya' : 'Giti',
          meterSanskrit: isArya ? 'आर्या' : 'गीतिः',
          meterCategory: 'matra',
          isValid: true,
          padas: padaSummaries,
          firedShastraRules: traces,
          yatiEvaluations: [],
          yatiWarnings: [],
          kramaDvitvaCount: scan.kramaDvitvaCount,
          avagrahaCount: scan.avagrahaCount,
          plutaCount: scan.plutaCount,
        };
      }
    }

    // 3A. Classical Ardhasamavritta (Pushpitagra, Aupacchandasika, Viyogini)
    if (rawPadas.length === 4 || rawPadas.length === 6) {
      let bestArdhaSpec: ArdhasamavrittaSpec | null = null;
      let bestArdhaMatched = -1;
      let bestArdhaExactLen = -1;

      for (const spec of SHASTRA_ARDHASAMAVRITTA_CATALOG) {
        let matched = 0;
        let exactLen = 0;
        for (let pIdx = 0; pIdx < rawPadas.length; pIdx++) {
          const p = rawPadas[pIdx];
          const expectedPat = pIdx % 2 === 0 ? spec.oddPattern : spec.evenPattern;
          if (p.length === expectedPat.length) {
            exactLen++;
            const r = resolvePadaWithBacktracking(p, (pat) =>
              matchesSamavrittaPattern(pat, expectedPat)
            );
            if (r.matched) matched++;
          }
        }
        if (
          matched > bestArdhaMatched ||
          (matched === bestArdhaMatched && exactLen > bestArdhaExactLen)
        ) {
          bestArdhaMatched = matched;
          bestArdhaExactLen = exactLen;
          bestArdhaSpec = spec;
        }
      }

      const minArdhaNeeded = rawPadas.length === 4 ? 3 : 5;
      const matchesAlternatingProfile =
        bestArdhaSpec !== null &&
        (bestArdhaMatched >= minArdhaNeeded ||
          (bestArdhaExactLen === rawPadas.length && bestArdhaMatched >= 2));

      if (bestArdhaSpec && matchesAlternatingProfile) {
        const spec = bestArdhaSpec;
        const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
          const expectedPat = pIdx % 2 === 0 ? spec.oddPattern : spec.evenPattern;
          const r =
            syls.length === expectedPat.length
              ? resolvePadaWithBacktracking(syls, (pat) => matchesSamavrittaPattern(pat, expectedPat))
              : {
                  matched: false,
                  resolvedPattern: patternOfSyllables(syls),
                  usedPadantaGuru: false,
                  flippedGOptLIndices: [],
                };

          if (r.usedPadantaGuru) {
            addUniqueRuleTrace(traces, seen, 'PINGALA_PADANTA_GURU', 'APPLIED', `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`, pIdx);
          }
          if (r.flippedGOptLIndices.length > 0) {
            addUniqueRuleTrace(
              traces,
              seen,
              'PINGALA_SAMYOGA_APAVADA',
              'APPLIED',
              `परेण लघौ वा: ${r.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
              pIdx,
              r.flippedGOptLIndices[0]
            );
          }

          return {
            padaIndex: pIdx,
            syllables: syls,
            rawPattern: patternOfSyllables(syls),
            resolvedPattern: r.resolvedPattern,
            matraCount: matraOfSyllables(syls, r.usedPadantaGuru),
            usedPadantaGuru: r.usedPadantaGuru,
            flippedGOptLIndices: r.flippedGOptLIndices,
            isValid: r.matched,
          };
        });

        return {
          version: '6.1',
          domain,
          meterName: spec.name,
          meterSanskrit: spec.sanskrit,
          meterCategory: 'ardhasamavritta',
          isValid: padaSummaries.every((p) => p.isValid),
          padas: padaSummaries,
          firedShastraRules: traces,
          yatiEvaluations: [],
          yatiWarnings: [],
          kramaDvitvaCount: scan.kramaDvitvaCount,
          avagrahaCount: scan.avagrahaCount,
          plutaCount: scan.plutaCount,
        };
      }
    }

    // 3B. Upajati Family (11-syl Trishtubh, 12-syl Jagati, and ARSHA 11/12 mix)
    if (rawPadas.length === 4 || rawPadas.length === 6) {
      const minUpajatiNeeded = rawPadas.length === 4 ? 3 : 5;

      // 3B-1. 11-syllable Indravajra / Upendravajra / Trishtubh Upajati
      if (
        rawPadas.every((p) => p.length === 11) &&
        rawPadas.filter((p) =>
          isArshaUpajatiCadence(resolvePadaWithBacktracking(p, isArshaUpajatiCadence).resolvedPattern)
        ).length >= minUpajatiNeeded
      ) {
        const upajatiResults = rawPadas.map((syls) =>
          resolvePadaWithBacktracking(syls, (pat) =>
            domain === 'CLASSICAL' ? isClassicalUpajatiPada(pat) : isArshaUpajatiCadence(pat)
          )
        );

        let indraCount = 0;
        let upendraCount = 0;
        let arshaCount = 0;
        const padaSummaries: ShastraPadaSummary[] = [];

        for (let pIdx = 0; pIdx < rawPadas.length; pIdx++) {
          const syls = rawPadas[pIdx];
          const res = upajatiResults[pIdx];
          if (res.matched) {
            if (res.usedPadantaGuru) {
              addUniqueRuleTrace(traces, seen, 'PINGALA_PADANTA_GURU', 'APPLIED', `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`, pIdx);
            }
            if (res.flippedGOptLIndices.length > 0) {
              addUniqueRuleTrace(
                traces,
                seen,
                'PINGALA_SAMYOGA_APAVADA',
                'APPLIED',
                `परेण लघौ वा: ${res.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
                pIdx,
                res.flippedGOptLIndices[0]
              );
            }
            const pat = res.resolvedPattern;
            if (!isClassicalUpajatiPada(pat) && isArshaUpajatiCadence(pat) && domain !== 'CLASSICAL') {
              arshaCount++;
              addUniqueRuleTrace(
                traces,
                seen,
                'ARSHA_UPAJATI_LICENSE',
                'SHASTRA_LICENSE_APPLIED',
                `पाद ${pIdx + 1}: तृतीयाक्षरे/पञ्चमाक्षरे आर्ष-गुरुत्वम् स्वीकृतम्।`,
                pIdx
              );
            } else if (pat[0] === 'G') {
              indraCount++;
            } else {
              upendraCount++;
            }
          }
          padaSummaries.push({
            padaIndex: pIdx,
            syllables: syls,
            rawPattern: patternOfSyllables(syls),
            resolvedPattern: res.resolvedPattern,
            matraCount: matraOfSyllables(syls, res.usedPadantaGuru),
            usedPadantaGuru: res.usedPadantaGuru,
            flippedGOptLIndices: res.flippedGOptLIndices,
            isValid: res.matched,
          });
        }

        const totalPadas = rawPadas.length;
        const meterName =
          arshaCount > 0
            ? 'Upajati (Arsha Variant)'
            : indraCount === totalPadas
            ? 'Indravajra'
            : upendraCount === totalPadas
            ? 'Upendravajra'
            : 'Upajati';
        const meterSanskrit =
          arshaCount > 0
            ? 'आर्ष-उपजातिः'
            : indraCount === totalPadas
            ? 'इन्द्रवज्रा'
            : upendraCount === totalPadas
            ? 'उपेन्द्रवज्रा'
            : 'उपजातिः';

        return {
          version: '6.1',
          domain,
          meterName,
          meterSanskrit,
          meterCategory: 'upajati',
          isValid: padaSummaries.every((p) => p.isValid),
          padas: padaSummaries,
          firedShastraRules: traces,
          yatiEvaluations: [],
          yatiWarnings: [],
          kramaDvitvaCount: scan.kramaDvitvaCount,
          avagrahaCount: scan.avagrahaCount,
          plutaCount: scan.plutaCount,
        };
      }

      // 3B-2. 12-syllable Jagati Upajati (Vamshastha + Indravamsha mix)
      if (rawPadas.every((p) => p.length === 12)) {
        const jagatiResults = rawPadas.map((syls) =>
          resolvePadaWithBacktracking(syls, isJagatiUpajatiPada)
        );
        const matchedJagati = jagatiResults.filter((r) => r.matched);
        const hasGStart = matchedJagati.some((r) => r.resolvedPattern[0] === 'G');
        const hasLStart = matchedJagati.some((r) => r.resolvedPattern[0] === 'L');
        if (matchedJagati.length >= minUpajatiNeeded && hasGStart && hasLStart) {
          const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
            const res = jagatiResults[pIdx];
            if (res.matched && res.usedPadantaGuru) {
              addUniqueRuleTrace(traces, seen, 'PINGALA_PADANTA_GURU', 'APPLIED', `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`, pIdx);
            }
            if (res.matched && res.flippedGOptLIndices.length > 0) {
              addUniqueRuleTrace(
                traces,
                seen,
                'PINGALA_SAMYOGA_APAVADA',
                'APPLIED',
                `परेण लघौ वा: ${res.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
                pIdx,
                res.flippedGOptLIndices[0]
              );
            }
            return {
              padaIndex: pIdx,
              syllables: syls,
              rawPattern: patternOfSyllables(syls),
              resolvedPattern: res.resolvedPattern,
              matraCount: matraOfSyllables(syls, res.usedPadantaGuru),
              usedPadantaGuru: res.usedPadantaGuru,
              flippedGOptLIndices: res.flippedGOptLIndices,
              isValid: res.matched,
            };
          });

          return {
            version: '6.1',
            domain,
            meterName: 'Upajati (Jagati)',
            meterSanskrit: 'उपजातिः (जगती)',
            meterCategory: 'upajati',
            isValid: padaSummaries.every((p) => p.isValid),
            padas: padaSummaries,
            firedShastraRules: traces,
            yatiEvaluations: [],
            yatiWarnings: [],
            kramaDvitvaCount: scan.kramaDvitvaCount,
            avagrahaCount: scan.avagrahaCount,
            plutaCount: scan.plutaCount,
          };
        }
      }

      // 3B-3. Arsha 11/12 Upajati (ONLY in ARSHA domain, ONLY when every pada strictly passes 11 or 12 gana)
      if (
        domain === 'ARSHA' &&
        rawPadas.every((p) => p.length === 11 || p.length === 12) &&
        rawPadas.some((p) => p.length === 11) &&
        rawPadas.some((p) => p.length === 12)
      ) {
        const arshaMixResults = rawPadas.map((syls) => isValidArshaUpajati11Or12Pada(syls, domain));
        if (arshaMixResults.every((r) => r.matched)) {
          addUniqueRuleTrace(
            traces,
            seen,
            'ARSHA_UPAJATI_LICENSE',
            'SHASTRA_LICENSE_APPLIED',
            'आर्ष-उपजातिः: ११-अक्षरी त्रिष्टुप् एवं १२-अक्षरी जगती पादानां शुद्ध-गण-मिश्रणम्।',
            undefined
          );
          const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
            const res = arshaMixResults[pIdx];
            if (res.usedPadantaGuru) {
              addUniqueRuleTrace(traces, seen, 'PINGALA_PADANTA_GURU', 'APPLIED', `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`, pIdx);
            }
            if (res.flippedGOptLIndices.length > 0) {
              addUniqueRuleTrace(
                traces,
                seen,
                'PINGALA_SAMYOGA_APAVADA',
                'APPLIED',
                `परेण लघौ वा: ${res.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
                pIdx,
                res.flippedGOptLIndices[0]
              );
            }
            return {
              padaIndex: pIdx,
              syllables: syls,
              rawPattern: patternOfSyllables(syls),
              resolvedPattern: res.resolvedPattern,
              matraCount: matraOfSyllables(syls, res.usedPadantaGuru),
              usedPadantaGuru: res.usedPadantaGuru,
              flippedGOptLIndices: res.flippedGOptLIndices,
              isValid: true,
              note: syls.length === 12 ? 'जगती-पादः (१२ अक्षराणि)' : 'त्रिष्टुप्-पादः (११ अक्षराणि)',
            };
          });

          return {
            version: '6.1',
            domain,
            meterName: 'Upajati (Arsha 11/12 Variant)',
            meterSanskrit: 'आर्ष-उपजातिः (११/१२ मिश्रिता)',
            meterCategory: 'upajati',
            isValid: true,
            padas: padaSummaries,
            firedShastraRules: traces,
            yatiEvaluations: [],
            yatiWarnings: [],
            kramaDvitvaCount: scan.kramaDvitvaCount,
            avagrahaCount: scan.avagrahaCount,
            plutaCount: scan.plutaCount,
          };
        }
      }
    }

    // 4. Classical Samavritta Catalog (4 or 6 padas, with Padanta & G_OPT_L backtracking + Paninian Yati)
    if (rawPadas.length === 4 || rawPadas.length === 6) {
      let bestSpec: SamavrittaSpec | null = null;
      let bestMatchedCount = -1;
      for (const spec of SHASTRA_SAMAVRITTA_CATALOG) {
        let count = 0;
        for (const p of rawPadas) {
          if (p.length !== spec.syllablesPerPada) continue;
          const r = resolvePadaWithBacktracking(p, (pat) => matchesSamavrittaPattern(pat, spec.pattern));
          if (r.matched) count++;
        }
        if (count > bestMatchedCount) {
          bestMatchedCount = count;
          bestSpec = spec;
        }
      }

      const minSamavrittaNeeded = rawPadas.length === 4 ? 3 : 5;
      if (
        bestSpec &&
        bestMatchedCount >= minSamavrittaNeeded &&
        (bestSpec.syllablesPerPada !== 8 || bestMatchedCount === rawPadas.length)
      ) {
        const spec = bestSpec;
        const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
          const r =
            syls.length === spec.syllablesPerPada
              ? resolvePadaWithBacktracking(syls, (pat) => matchesSamavrittaPattern(pat, spec.pattern))
              : {
                  matched: false,
                  resolvedPattern: patternOfSyllables(syls),
                  usedPadantaGuru: false,
                  flippedGOptLIndices: [],
                };

          if (r.usedPadantaGuru) {
            addUniqueRuleTrace(traces, seen, 'PINGALA_PADANTA_GURU', 'APPLIED', `पाद ${pIdx + 1} पादान्त-गुरु विकल्पः।`, pIdx);
          }
          if (r.flippedGOptLIndices.length > 0) {
            addUniqueRuleTrace(
              traces,
              seen,
              'PINGALA_SAMYOGA_APAVADA',
              'APPLIED',
              `परेण लघौ वा: ${r.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
              pIdx,
              r.flippedGOptLIndices[0]
            );
          }

          return {
            padaIndex: pIdx,
            syllables: syls,
            rawPattern: patternOfSyllables(syls),
            resolvedPattern: r.resolvedPattern,
            matraCount: matraOfSyllables(syls, r.usedPadantaGuru),
            usedPadantaGuru: r.usedPadantaGuru,
            flippedGOptLIndices: r.flippedGOptLIndices,
            isValid: r.matched,
          };
        });

        const yati = analyzeYatiBoundaries(lines, rawPadas, spec.name);
        if (yati.evaluations.length > 0) {
          addUniqueRuleTrace(
            traces,
            seen,
            'PANINI_YATI_SANDHI_SAMASA',
            yati.warnings.length > 0 ? 'WARNING' : 'APPLIED',
            yati.warnings.length > 0
              ? `${yati.warnings.length} यति-सूचना (YATI_WARNING) प्राप्त।`
              : `यति-परीक्षणम् शुद्धम् (${yati.evaluations.map((e) => e.boundaryKind).join(', ')})।`
          );
        }

        return {
          version: '6.1',
          domain,
          meterName: spec.name,
          meterSanskrit: spec.sanskrit,
          meterCategory: 'samavritta',
          isValid: padaSummaries.every((p) => p.isValid),
          padas: padaSummaries,
          firedShastraRules: traces,
          yatiEvaluations: yati.evaluations,
          yatiWarnings: yati.warnings,
          kramaDvitvaCount: scan.kramaDvitvaCount,
          avagrahaCount: scan.avagrahaCount,
          plutaCount: scan.plutaCount,
        };
      }
    }

    // 5. Anushtubh (2-pada half-shloka, 4-pada shloka, or 6+/even multi-shloka around 8 syllables per pada)
    const totalSyllableCount = scan.syllables.length;
    const isHalfAnushtubh =
      rawPadas.length === 2 &&
      totalSyllableCount >= 14 &&
      totalSyllableCount <= 18 &&
      rawPadas.every((p) => p.length >= 7 && p.length <= 9);
    const isStandardAnushtubh =
      rawPadas.length === 4 &&
      totalSyllableCount >= 26 &&
      totalSyllableCount <= 38 &&
      !rawPadas.every((p) => p.length >= 10);
    const isMultiShlokaAnushtubh =
      rawPadas.length >= 6 &&
      rawPadas.length % 2 === 0 &&
      totalSyllableCount >= rawPadas.length * 7 &&
      totalSyllableCount <= rawPadas.length * 9 + 2 &&
      totalSyllableCount / rawPadas.length <= 9.5;

    if (isHalfAnushtubh || isStandardAnushtubh || isMultiShlokaAnushtubh) {
      const padaSummaries: ShastraPadaSummary[] = rawPadas.map((syls, pIdx) => {
        const isEven = pIdx % 2 === 1;
        const r = resolvePadaWithBacktracking(
          syls,
          (pat) => evaluateAnushtubhCadence(pat, isEven, domain).valid,
          false
        );
        const check = evaluateAnushtubhCadence(r.resolvedPattern, isEven, domain);
        if (r.flippedGOptLIndices.length > 0) {
          addUniqueRuleTrace(
            traces,
            seen,
            'PINGALA_SAMYOGA_APAVADA',
            'APPLIED',
            `परेण लघौ वा: ${r.flippedGOptLIndices.map((idx) => syls[idx]?.text ?? '').join(', ')} लघु।`,
            pIdx,
            r.flippedGOptLIndices[0]
          );
        }
        if (check.valid && check.ruleId) {
          addUniqueRuleTrace(traces, seen, check.ruleId, check.outcome, `पाद ${pIdx + 1}: ${check.cadenceKind}`, pIdx);
        }

        return {
          padaIndex: pIdx,
          syllables: syls,
          rawPattern: patternOfSyllables(syls),
          resolvedPattern: r.resolvedPattern,
          matraCount: matraOfSyllables(syls),
          usedPadantaGuru: false,
          flippedGOptLIndices: r.flippedGOptLIndices,
          isValid: check.valid,
          note: check.cadenceKind,
        };
      });

      // Strict ARSHA_HYPERMETRIC_ODD_PADA: only when domain === 'ARSHA', even padas strictly have 8 syllables
      // and valid L-G-L cadence, and odd pada has 9 syllables with initial L-L.
      if (domain === 'ARSHA' && rawPadas.length >= 4 && rawPadas.length % 4 === 0) {
        for (let base = 0; base < rawPadas.length; base += 4) {
          const evenOk =
            rawPadas[base + 1].length === 8 &&
            rawPadas[base + 3].length === 8 &&
            padaSummaries[base + 1].isValid &&
            padaSummaries[base + 3].isValid;
          if (!evenOk) continue;

          for (const offset of [0, 2] as const) {
            const oddIdx = base + offset;
            const oddSyls = rawPadas[oddIdx];
            if (!padaSummaries[oddIdx].isValid && oddSyls.length === 9) {
              const hyper = evaluateHypermetricArshaOddPada(oddSyls, lines);
              if (hyper.valid) {
                if (hyper.resolved.flippedGOptLIndices.length > 0) {
                  addUniqueRuleTrace(
                    traces,
                    seen,
                    'PINGALA_SAMYOGA_APAVADA',
                    'APPLIED',
                    `परेण लघौ वा: ${hyper.resolved.flippedGOptLIndices
                      .map((idx) => oddSyls[idx]?.text ?? '')
                      .join(', ')} लघु।`,
                    oddIdx,
                    hyper.resolved.flippedGOptLIndices[0]
                  );
                }
                addUniqueRuleTrace(
                  traces,
                  seen,
                  'ARSHA_HYPERMETRIC_ODD_PADA',
                  'SHASTRA_LICENSE_APPLIED',
                  `पाद ${oddIdx + 1}: आर्ष-अतिपादः (नवाक्षर विषमपाद, आदि-द्विलघु '${hyper.initialPairText ?? ''}' [L-L], ${hyper.cadenceName ?? ''})।`,
                  oddIdx
                );
                padaSummaries[oddIdx] = {
                  ...padaSummaries[oddIdx],
                  resolvedPattern: hyper.resolved.resolvedPattern,
                  flippedGOptLIndices: hyper.resolved.flippedGOptLIndices,
                  isValid: true,
                  note: 'आर्ष-अतिपादः (नवाक्षर विषमपाद, आदि-द्विलघु-संकोचः)',
                };
              }
            }
          }
        }
      }

      const meterName =
        rawPadas.length === 2
          ? 'Anushtubh (Half-Shloka)'
          : rawPadas.length >= 6
          ? `Anushtubh (${rawPadas.length}-Pada)`
          : 'Anushtubh';

      return {
        version: '6.1',
        domain,
        meterName,
        meterSanskrit: 'अनुष्टुप्',
        meterCategory: 'anushtubh',
        isValid: padaSummaries.every((p) => p.isValid),
        padas: padaSummaries,
        firedShastraRules: traces,
        yatiEvaluations: [],
        yatiWarnings: [],
        kramaDvitvaCount: scan.kramaDvitvaCount,
        avagrahaCount: scan.avagrahaCount,
        plutaCount: scan.plutaCount,
      };
    }

    // 6. Fallback
    return {
      version: '6.1',
      domain,
      meterName: 'Unknown',
      meterCategory: 'unknown',
      isValid: false,
      padas: rawPadas.map((syls, pIdx) => ({
        padaIndex: pIdx,
        syllables: syls,
        rawPattern: patternOfSyllables(syls),
        resolvedPattern: patternOfSyllables(syls),
        matraCount: matraOfSyllables(syls),
        usedPadantaGuru: false,
        flippedGOptLIndices: [],
        isValid: false,
      })),
      firedShastraRules: traces,
      yatiEvaluations: [],
      yatiWarnings: [],
      kramaDvitvaCount: scan.kramaDvitvaCount,
      avagrahaCount: scan.avagrahaCount,
      plutaCount: scan.plutaCount,
    };
  }
}

export const shastraProsodyEngine = new ShastraDrivenProsodyEngine();
