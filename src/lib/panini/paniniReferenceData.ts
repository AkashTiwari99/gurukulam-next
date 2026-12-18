/**
 * Verified static Paninian reference data:
 * 1. Karaka & Vibhakti practical helper
 * 2. Ashtadhyayi visibility zones (Sapadasaptadhyayi / Abhiya / Tripadi) & Adhikara spans
 * 3. Deterministic Daily Panini Micro-Quiz (3 seeded questions per day)
 */

import { MAHESVARA_SUTRAS, resolvePratyahara } from './pratyaharaEngine';

export interface KarakaGuideItem {
  readonly id: string;
  readonly vibhakti: string;
  readonly karaka: string;
  readonly hindiCue: string;
  readonly englishCue: string;
  readonly sutraRef: string;
  readonly sutraText: string;
  readonly exampleSanskrit: string;
  readonly exampleGloss: string;
}

export const KARAKA_GUIDES: ReadonlyArray<KarakaGuideItem> = [
  {
    id: 'prathama',
    vibhakti: 'प्रथमा (1st — Nominative)',
    karaka: 'प्रातिपदिकार्थ / उक्त-कर्ता',
    hindiCue: 'कर्ता (ने / विषय)',
    englishCue: 'Subject / Predicate noun',
    sutraRef: '2.3.46',
    sutraText: 'प्रातिपदिकार्थलिङ्गपरिमाणवचनमात्रे प्रथमा',
    exampleSanskrit: 'रामः वनं गच्छति।',
    exampleGloss: 'Rama (subject) goes to the forest.',
  },
  {
    id: 'dvitiya',
    vibhakti: 'द्वितीया (2nd — Accusative)',
    karaka: 'कर्म कारक / उपपद (प्रति, विना, उभयतः)',
    hindiCue: 'को / की ओर (प्रति)',
    englishCue: 'Direct object / towards / without',
    sutraRef: '2.3.2',
    sutraText: 'कर्मणि द्वितीया (अभितः परितः समया निकषा हा प्रतियोगेऽपि)',
    exampleSanskrit: 'छात्रः विद्यालयं प्रति गच्छति।',
    exampleGloss: 'The student goes towards the school.',
  },
  {
    id: 'tritiya',
    vibhakti: 'तृतीया (3rd — Instrumental)',
    karaka: 'करण कारक / सहयोग (सह, साकम्, सार्धम्)',
    hindiCue: 'से / के द्वारा / के साथ',
    englishCue: 'By means of / with (accompanied by)',
    sutraRef: '2.3.18 / 2.3.19',
    sutraText: 'कर्तृकरणयोस्तृतीया • सहयुक्तेऽप्रधाने',
    exampleSanskrit: 'रामेण सह लक्ष्मणः अगच्छत्।',
    exampleGloss: 'Lakshmana went with Rama.',
  },
  {
    id: 'chaturthi',
    vibhakti: 'चतुर्थी (4th — Dative)',
    karaka: 'सम्प्रदान / नमः-स्वस्ति-स्वाहा योग',
    hindiCue: 'के लिए / को (दान, नमस्कार)',
    englishCue: 'For / to (recipient, salutation)',
    sutraRef: '2.3.13 / 2.3.16',
    sutraText: 'चतुर्थी सम्प्रदाने • नमःस्वस्तिस्वाहास्वधालंवषड्योगाच्च',
    exampleSanskrit: 'गुरवे नमः। निर्धनाय धनं ददाति।',
    exampleGloss: 'Salutations to the Guru. Gives wealth to the poor.',
  },
  {
    id: 'panchami',
    vibhakti: 'पञ्चमी (5th — Ablative)',
    karaka: 'अपादान (अलग होना / भय / रक्षा)',
    hindiCue: 'से (पृथक् होना / डर / कारण)',
    englishCue: 'From (separation / fear / source)',
    sutraRef: '2.3.28 / 1.4.25',
    sutraText: 'अपादाने पञ्चमी • भीत्रार्थानां भयहेतुः',
    exampleSanskrit: 'वृक्षात् पर्णं पतति। चौरात् बिभेति।',
    exampleGloss: 'A leaf falls from the tree. Fears the thief.',
  },
  {
    id: 'shashthi',
    vibhakti: 'षष्ठी (6th — Genitive)',
    karaka: 'सम्बन्ध (शेषे षष्ठी)',
    hindiCue: 'का / के / की',
    englishCue: 'Of / belonging to (possession/relation)',
    sutraRef: '2.3.50',
    sutraText: 'षष्ठी शेषे',
    exampleSanskrit: 'दशरथस्य पुत्रः रामः।',
    exampleGloss: 'Rama, son of Dasharatha.',
  },
  {
    id: 'saptami',
    vibhakti: 'सप्तमी (7th — Locative)',
    karaka: 'अधिकरण कारक',
    hindiCue: 'में / पर',
    englishCue: 'In / on / at (location or time)',
    sutraRef: '2.3.36',
    sutraText: 'सप्तम्यधिकरणे च',
    exampleSanskrit: 'गङ्गायां स्नाति। वृक्षे खगः वसति।',
    exampleGloss: 'Bathes in the Ganga. A bird lives on the tree.',
  },
  {
    id: 'sambodhana',
    vibhakti: 'सम्बोधन (Vocative)',
    karaka: 'आमन्त्रित / सम्बोधन',
    hindiCue: 'हे / अरे (पुकारना)',
    englishCue: 'O! (direct address)',
    sutraRef: '2.3.47',
    sutraText: 'सम्बोधने च',
    exampleSanskrit: 'हे राम, पाहि माम्।',
    exampleGloss: 'O Rama, protect me.',
  },
];

export interface AdhikaraSpan {
  readonly headerSutraId: string;
  readonly headerText: string;
  readonly startComposite: number;
  readonly endComposite: number;
}

const MAJOR_ADHIKARA_SPANS: ReadonlyArray<AdhikaraSpan> = [
  { headerSutraId: '1.3.1', headerText: 'भूवादयो धातवः / आत्मनेपद-परस्मैपद अधिकार', startComposite: 13001, endComposite: 13093 },
  { headerSutraId: '1.4.1', headerText: 'आ कडारादेका संज्ञा (1.4.1–2.2.38)', startComposite: 14001, endComposite: 22038 },
  { headerSutraId: '1.4.23', headerText: 'कारके (1.4.23–1.4.55)', startComposite: 14023, endComposite: 14055 },
  { headerSutraId: '2.1.1', headerText: 'समर्थः पदविधिः / प्राक् कडारात् समासः', startComposite: 21001, endComposite: 22038 },
  { headerSutraId: '2.3.1', headerText: 'अनभिहिते (विभक्ति अधिकारः)', startComposite: 23001, endComposite: 23073 },
  { headerSutraId: '3.1.1', headerText: 'प्रत्ययः (3.1.1–5.4.160)', startComposite: 31001, endComposite: 54160 },
  { headerSutraId: '3.1.91', headerText: 'धातोः (कृत्-तिङ् अधिकारः)', startComposite: 31091, endComposite: 34117 },
  { headerSutraId: '4.1.1', headerText: 'ङ्याप्प्रातिपदिकात् (सुप्-तद्धित अधिकारः)', startComposite: 41001, endComposite: 54160 },
  { headerSutraId: '6.1.72', headerText: 'संहितायाम् (सन्धि अधिकारः)', startComposite: 61072, endComposite: 61157 },
  { headerSutraId: '6.4.1', headerText: 'अङ्गस्य (6.4.1–7.4.97)', startComposite: 64001, endComposite: 74097 },
  { headerSutraId: '8.1.16', headerText: 'पदस्य (8.1.16–8.3.54)', startComposite: 81016, endComposite: 83054 },
  { headerSutraId: '8.2.1', headerText: 'पूर्वत्रासिद्धम् (त्रिपादी अधिकारः)', startComposite: 82001, endComposite: 84068 },
];

export type VisibilityZone = 'SAPADASAPTADHYAYI' | 'ABHIYA' | 'TRIPADI';

export interface SutraStructuralMeta {
  readonly visibilityZone: VisibilityZone;
  readonly visibilityLabel: string;
  readonly adhikaras: ReadonlyArray<AdhikaraSpan>;
}

function toCompositeNumber(sutraId: string): number {
  const parts = sutraId.split('.').map(Number);
  if (parts.length !== 3) return 0;
  return (parts[0] ?? 0) * 10000 + (parts[1] ?? 0) * 1000 + (parts[2] ?? 0);
}

export function getSutraStructuralMeta(sutraId: string): SutraStructuralMeta {
  const comp = toCompositeNumber(sutraId);
  let visibilityZone: VisibilityZone = 'SAPADASAPTADHYAYI';
  let visibilityLabel = 'सपादसप्ताध्यायी (1.1.1–8.1.74)';

  if (comp >= 82001) {
    visibilityZone = 'TRIPADI';
    visibilityLabel = 'त्रिपादी — पूर्वत्रासिद्धम् (8.2.1–8.4.68)';
  } else if (comp >= 64022 && comp <= 64175) {
    visibilityZone = 'ABHIYA';
    visibilityLabel = 'आभीयम् — असिद्धवदत्राभात् (6.4.22–6.4.175)';
  }

  const adhikaras = MAJOR_ADHIKARA_SPANS.filter(
    (span) => comp >= span.startComposite && comp <= span.endComposite,
  );

  return { visibilityZone, visibilityLabel, adhikaras };
}

export interface SthanaGuideItem {
  readonly id: string;
  readonly place: string;
  readonly mnemonic: string;
  readonly letters: ReadonlyArray<string>;
  readonly sutraRef: string;
  readonly sandhiInsight: string;
}

export const STHANA_PRAYATNA_GUIDES: ReadonlyArray<SthanaGuideItem> = [
  {
    id: 'kanthya',
    place: 'कण्ठ्य (Velar / Glottal)',
    mnemonic: 'अकुहविसर्जनीयानां कण्ठः',
    letters: ['अ', 'आ', 'क', 'ख', 'ग', 'घ', 'ङ', 'ह', 'ः'],
    sutraRef: '1.1.9',
    sandhiInsight: 'Homorganic (सवर्ण) vowels अ/आ share the throat, so अ + अ → आ via अकः सवर्णे दीर्घः (6.1.101).',
  },
  {
    id: 'talavya',
    place: 'तालव्य (Palatal)',
    mnemonic: 'इचुयशानां तालु',
    letters: ['इ', 'ई', 'च', 'छ', 'ज', 'झ', 'ञ', 'य', 'श'],
    sutraRef: '6.1.77',
    sandhiInsight: 'इ/ई and य् share the palate (तालु), explaining इको यणचि (इ → य्) and श्चुत्व (8.4.40).',
  },
  {
    id: 'murdhanya',
    place: 'मूर्धन्य (Retroflex)',
    mnemonic: 'ऋटुरषाणां मूर्धा',
    letters: ['ऋ', 'ॠ', 'ट', 'ठ', 'ड', 'ढ', 'ण', 'र', 'ष'],
    sutraRef: '8.4.2',
    sandhiInsight: 'र/ष/ऋ sit at the retroflex roof (मूर्धा), pulling dental न → ण in णत्व (8.4.1–8.4.2) and ष्टुत्व (8.4.41).',
  },
  {
    id: 'dantya',
    place: 'दन्त्य (Dental)',
    mnemonic: 'ऌतुलसानां दन्ताः',
    letters: ['ऌ', 'त', 'थ', 'द', 'ध', 'न', 'ल', 'स'],
    sutraRef: '8.4.40',
    sandhiInsight: 'Dental स् and त-वर्ग shift cleanly to palatal श्/च-वर्ग or retroflex ष्/ट-वर्ग on contact.',
  },
  {
    id: 'oshthya',
    place: 'ओष्ठ्य (Labial)',
    mnemonic: 'उपूपध्मानीयानाम् ओष्ठौ',
    letters: ['उ', 'ऊ', 'प', 'फ', 'ब', 'भ', 'म'],
    sutraRef: '6.1.78',
    sandhiInsight: 'उ/ऊ share labial closure, shifting to labio-dental व् (यण्) or गुण ओ (अ + उ → ओ).',
  },
  {
    id: 'joint',
    place: 'कण्ठतालु / कण्ठोष्ठ / दन्तोष्ठ',
    mnemonic: 'एदैतोः कण्ठतालु · ओदौतोः कण्ठोष्ठम् · वकारस्य दन्तोष्ठम्',
    letters: ['ए', 'ऐ', 'ओ', 'औ', 'व'],
    sutraRef: '6.1.87',
    sandhiInsight: 'Diphthongs fuse two articulation places: अ + इ → ए (6.1.87 आद्गुणः) and अ + उ → ओ.',
  },
];

export interface FundamentalsTreeLeaf {
  readonly id: string;
  readonly title: string;
  readonly sanskritLabel: string;
  readonly summary: string;
  readonly techniquePoints: ReadonlyArray<string>;
  readonly keySutras: ReadonlyArray<string>;
  readonly targetMode?: 'word' | 'dhatu' | 'sandhi' | 'pratyahara' | 'shastra' | 'course';
  readonly targetLabel?: string;
}

export interface FundamentalsTreeBranch {
  readonly id: string;
  readonly title: string;
  readonly sanskritLabel: string;
  readonly subtitle: string;
  readonly items: ReadonlyArray<FundamentalsTreeLeaf>;
}

export const PANINI_FUNDAMENTALS_TREE: ReadonlyArray<FundamentalsTreeBranch> = [
  {
    id: 'foundations',
    title: '1. Phonetics, Māheśvara Sūtras & Pratyāhāras',
    sanskritLabel: 'वर्णसमाम्नायः शिक्षा प्रत्याहारश्च',
    subtitle: 'Sound classes, place of articulation, and shorthand notation underlying the entire grammar.',
    items: [
      {
        id: 'maheshvara-14',
        title: '14 Māheśvara Sūtrāṇi & Akṣarasamāmnāya',
        sanskritLabel: 'अइउण् … हल् (१४ सूत्राणि)',
        summary: 'Orders all Sanskrit vowels, semivowels, nasals, voiced/voiceless stops, and sibilants so any natural phonological class becomes a contiguous span.',
        techniquePoints: [
          '1–4 (अच्): Vowels arranged simple -> guṇa -> vṛddhi.',
          '5–6 (यण्): Semivowels ह य व र ल; two ण् markers (अइउण् vs लण्) disambiguated per tradition.',
          '7–14 (हल्): Nasal stops -> voiced aspirates -> voiced unaspirates -> voiceless -> spirants.',
        ],
        keySutras: ['1.1.71', '1.1.69', '8.4.68'],
        targetMode: 'pratyahara',
        targetLabel: 'Open Pratyāhāra & Śikṣā Lab',
      },
      {
        id: 'pratyahara-tech',
        title: 'Pratyāhāra Compression Technique',
        sanskritLabel: 'आदिरन्त्येन सहेता',
        summary: 'Pairs any initial letter with a following final it-consonant to denote all intervening phonemes while skipping intermediate it-markers.',
        techniquePoints: [
          'इक् (इ उ ऋ ऌ) triggers यण् (य् व् र् ल्) cleanly in 6.1.77 इको यणचि.',
          'अल् covers every phoneme; झल् groups non-nasal stops + sibilants for consonant sandhi.',
          'Dual णकार rule: 1.1.69 अणुदित्सवर्णस्य uses later लण्; all other rules use earlier अइउण्.',
        ],
        keySutras: ['1.1.71', '1.1.70', '1.1.69'],
        targetMode: 'pratyahara',
        targetLabel: 'Try 2-Click Pratyāhāra Builder',
      },
      {
        id: 'shiksha-uccarana',
        title: 'Pāṇinīya Śikṣā & Sthāna-Prayatna',
        sanskritLabel: 'उच्चारणस्थानानि तुल्यास्यप्रयत्नम्',
        summary: 'Defines homogeneity (सावर्ण्य) by matching articulatory place (स्थान) and intra-oral effort (आभ्यन्तरप्रयत्न), governing vowel coalescence and stop assimilation.',
        techniquePoints: [
          'कण्ठ्य (अ क ह ः), तालव्य (इ च य श), मूर्धन्य (ऋ ट र ष), दन्त्य (ऌ त ल स), ओष्ठ्य (उ प).',
          'ह्रस्व अ is विवृत during derivation so it pairs with आ, then restored to संवृत at 8.4.68.',
        ],
        keySutras: ['1.1.9', '1.1.10', '6.1.101'],
        targetMode: 'pratyahara',
        targetLabel: 'Explore Articulation & 60 Śikṣā Verses',
      },
    ],
  },
  {
    id: 'techniques',
    title: '2. Sixfold Sūtra Architecture & Derivation Techniques',
    sanskritLabel: 'षड्विधसूत्राणि अनुवृत्तिः असिद्धकाण्डम्',
    subtitle: 'How Pāṇini encodes inheritance, rule-ordering zones, conflict precedence, and ghost-state markers.',
    items: [
      {
        id: 'sadvidha-sutra',
        title: 'Six Types of Sūtras (Ṣaḍvidha Sūtra Taxonomy)',
        sanskritLabel: 'संज्ञा परिभाषा विधिः नियमोऽतिदेशोऽधिकारः',
        summary: 'Every Aṣṭādhyāyī aphorism acts as either a technical definition, metarule, transformation rule, restriction, analogical extension, or domain header.',
        techniquePoints: [
          'संज्ञा (Definition): 1.1.1 वृद्धिरादैच्, 1.1.2 अदेङ् गुणः.',
          'परिभाषा (Metarule): 1.1.49 षष्ठी स्थानेयोगा (genitive = "in place of"), 1.1.50 स्थानेऽन्तरतमः.',
          'विधि (Operation): 6.1.77 इको यणचि | नियम (Restriction) | अतिदेश (Extension): 1.1.56 | अधिकार (Header): 3.1.1.',
        ],
        keySutras: ['1.1.1', '1.1.49', '1.1.50', '1.1.56', '6.1.77'],
      },
      {
        id: 'anuvritti-adhikara',
        title: 'Anuvṛtti (Inheritance) & Adhikāra (Scope Headers)',
        sanskritLabel: 'अनुवृत्ति-अधिकार-सञ्चारः',
        summary: 'Instead of repeating words across rules, Pāṇini carries terms downward via anuvṛtti from prior sūtras and frames blocks under adhikāra headings marked by svarita.',
        techniquePoints: [
          '1.3.1 भूवादयो धातवः anchors dhātu rules; 3.1.1 प्रत्ययः + 3.1.2 परश्च govern suffix placement across Adhyāyas 3–5.',
          '6.1.72 संहितायाम् sets the continuous sandhi context across Paadas 6.1–6.3.',
        ],
        keySutras: ['1.3.1', '1.3.11', '3.1.1', '6.1.72'],
      },
      {
        id: 'three-zones-precedence',
        title: 'Visibility Zones (Tripādī / Ābhīya) & Conflict Resolution',
        sanskritLabel: 'सपादसप्ताध्यायी · आभीय · त्रिपादी',
        summary: 'Defines which rules can see prior outputs and resolves collisions between competing applicable operations.',
        techniquePoints: [
          'Sapādasaptādhyāyī (1.1.1–8.1.74): Mutually visible; conflicts resolve via पूर्व-पर-नित्य-अन्तरङ्ग-अपवाद (1.4.2 विप्रतिषेधे परं कार्यम्).',
          'Ābhīya (6.4.22–6.4.175 असिद्धवदत्राभात्): Rules within this zone are mutually invisible.',
          'Tripādī (8.2.1–8.4.68 पूर्वत्रासिद्धम्): Strictly unidirectional; later rules see earlier outputs, never vice versa.',
        ],
        keySutras: ['1.4.2', '6.4.22', '8.2.1', '8.4.2'],
      },
      {
        id: 'it-anubandha',
        title: 'It-Markers (Anubandha Ghost State)',
        sanskritLabel: 'इत्संज्ञा (१.३.२–१.३.९ तस्य लोपः)',
        summary: 'Tag letters attached to affixes and roots are deleted before speech output (1.3.9), yet leave morphological instructions behind (1.1.62 प्रत्ययलक्षणम्).',
        techniquePoints: [
          'क्/ङ्-it affixes (क्त, क्त्वा, ङित्-लकार) block guṇa and vṛddhi via 1.1.5 क्क्ङिति च.',
          'ञ्/ण्-it affixes trigger vṛddhi via 7.2.115 अचो ञ्णिति.',
          'ट्/क् augments attach before/after the stem via 1.1.46 आद्यन्तौ टकितौ.',
        ],
        keySutras: ['1.3.2', '1.3.9', '1.1.5', '1.1.46', '1.1.62'],
      },
    ],
  },
  {
    id: 'prakriyas',
    title: '3. Core Operational Grammars (Prakriyā Machines)',
    sanskritLabel: 'सन्धि-सुबन्त-तिङन्त-कृदन्त-प्रक्रियाः',
    subtitle: 'First-principles morphological and phonological pipelines implemented live in Panini Studio.',
    items: [
      {
        id: 'sandhi-engine',
        title: 'Sandhi Joining & Inverse Splitting',
        sanskritLabel: 'संहितायां सन्धिप्रक्रिया',
        summary: 'Computes vowel (यण्, गुण, वृद्धि, दीर्घ, पूर्वरूप), consonant (श्चुत्व, ष्टुत्व, जश्त्व, अनुनासिक, णत्व), and visarga transformations with step-by-step sūtras.',
        techniquePoints: [
          'यण् 6.1.77 (इ/उ/ऋ + असवर्ण अच् -> य्/व्/र्) & अयादि 6.1.78 (ए/ऐ/ओ/औ -> अय्/आय्/अव्/आव्).',
          'णत्व 8.4.2 turns न -> ण across अट्-कु-पु-आङ्-नुम् interveners after र/ष.',
        ],
        keySutras: ['6.1.77', '6.1.87', '6.1.88', '6.1.101', '8.4.40', '8.4.2'],
        targetMode: 'sandhi',
        targetLabel: 'Open Sandhi & Kāraka Lab',
      },
      {
        id: 'subanta-machine',
        title: 'Subanta Nominal Declension & Kāraka System',
        sanskritLabel: 'सुबन्त-कारक-प्रक्रिया (२१ प्रत्ययाः)',
        summary: 'Attaches the 21 सुप् endings across 8 vibhaktis and 3 vacanas to any Devanagari stem using phonological stem-ending rules and णत्व/षत्व propagation.',
        techniquePoints: [
          '4.1.2 स्वौजसमौट्… defines the 3×7 case-number matrix from any prātipadika.',
          'Kāraka relations (2.3.*) map syntactic roles (कर्ता, कर्म, करण, सम्प्रदान, अपादान, अधिकरण) to vibhakti forms.',
        ],
        keySutras: ['4.1.2', '1.2.45', '2.3.2', '2.3.13', '2.3.18', '7.3.102'],
        targetMode: 'word',
        targetLabel: 'Open Subanta Synthesizer',
      },
      {
        id: 'tinanta-krdanta',
        title: 'Tiṅanta 10-Gaṇa Verbs & Kṛdanta Participles',
        sanskritLabel: 'तिङन्त-दशगण-कृदन्त-प्रक्रिया',
        summary: 'Combines 10 Gaṇa vikaraṇas (शप् through णिच्), 18 Tiṅ suffixes across लट्/लोट्/लङ्/विधिलिङ्/लृट्, Karmaṇi यक् (3.1.67), and Kṛdantas.',
        techniquePoints: [
          'कर्तरि शप् (3.1.68) vs दिवादि श्यन् (3.1.69) vs रुधादि श्नम् infix (3.1.78) vs क्र्यादि श्ना (3.1.81).',
          'लङ् adds उदात्त अट्/आट् augment via 6.4.71–6.4.72; क्त्वा vs ल्यप् controlled by 7.1.37.',
        ],
        keySutras: ['3.1.68', '3.1.67', '3.1.78', '3.4.78', '6.4.71', '7.1.37'],
        targetMode: 'dhatu',
        targetLabel: 'Open 10-Gaṇa Dhātu Synthesizer',
      },
    ],
  },
  {
    id: 'shastras-files',
    title: '4. Classical Śāstras, Textbooks & Lexicon Files',
    sanskritLabel: 'शास्त्रग्रन्थ-पाठ्यक्रम-कोशसङ्ग्रहः',
    subtitle: 'Direct learning access to all classical commentaries and pedagogical corpora bundled in Gurukulam.',
    items: [
      {
        id: 'mahabhashya-file',
        title: 'Patañjali’s Mahābhāṣya (Paspaśāhnika & Āhnikas)',
        sanskritLabel: 'महाभाष्यम् (प्रदीप-उद्योत-सहितम्)',
        summary: 'Patañjali’s foundational dialogue on why grammar is studied, word-meaning permanence, and philosophical defense of Pāṇini and Kātyāyana’s Vārttikas.',
        techniquePoints: [
          'Includes Bhāṣya chunks paired with Kaiyaṭa’s Pradīpa and Nāgeśa’s Uddyota.',
          'Also indexed per-sūtra under Bhāṣya commentary tabs in the Aṣṭādhyāyī Tree.',
        ],
        keySutras: ['1.1.1', '1.1.21', '1.4.2'],
        targetMode: 'shastra',
        targetLabel: 'Read Mahābhāṣya in Śāstra Tab',
      },
      {
        id: 'vakyapadiya-bhushana',
        title: 'Vākyapadīyam & Vaiyākaraṇabhūṣaṇasāra',
        sanskritLabel: 'वाक्यपदीयम् · भूषणसारः',
        summary: 'Bhartṛhari’s 3-Kāṇḍa philosophy of Śabda-Brahman, Sphoṭa, and sentence holism alongside Kauṇḍabhaṭṭa’s 73-verse semantic synthesis.',
        techniquePoints: [
          'Vākyapadīyam Kāṇḍa 1 (Brahmakāṇḍa) with Svopajñavṛtti, Kāṇḍa 2 (Vākyakāṇḍa), Kāṇḍa 3 (Padakāṇḍa).',
          'Bhūṣaṇasāra defines Dhātu-artha (व्यापार vs फल), Tiṅ-artha, and Kāraka ontology.',
        ],
        keySutras: ['1.4.23', '3.1.26'],
        targetMode: 'shastra',
        targetLabel: 'Read Vākyapadīyam & Bhūṣaṇasāra',
      },
      {
        id: 'sk-course-linga',
        title: 'Siddhānta Kaumudī (91 Prakaraṇas) & Liṅgānuśāsanam',
        sanskritLabel: 'सिद्धान्तकौमुदी-पाठ्यक्रमः लिङ्गानुशासनम्',
        summary: 'Bhaṭṭoji Dīkṣita’s thematic rearrangement of all ~3,983 sūtras into step-by-step prakaraṇas with Bālamanoramā commentary, plus 189 gender rules.',
        techniquePoints: [
          'Topic-by-topic learning path from संज्ञा -> परिभाषा -> सन्धि -> सुबन्त -> तिङन्त -> कृदन्त -> समास.',
          'All 6,481 Kaumudī sūtra-topic cross-references indexed with clickable links.',
        ],
        keySutras: ['1.1.1', '2.1.1', '4.1.3'],
        targetMode: 'course',
        targetLabel: 'Open 91-Prakaraṇa SK Course',
      },
      {
        id: 'candrika-kavya',
        title: 'Upasargārtha Candrikā & Kāvya Prayogas (514 Sūtras)',
        sanskritLabel: 'उपसर्गार्थचन्द्रिका काव्यप्रयोगाश्च',
        summary: 'Semantic shifts induced by the 22 Sanskrit preverbs (प्रादयः, 236 roots) plus classical illustrations from Kālidāsa’s Raghuvaṃśam and epics.',
        techniquePoints: [
          'Shows how प्र, परा, अनु, उत्, वि shift both meaning and परस्मैपद/आत्मनेपद voice (1.3.19–1.3.71).',
          'Classical Kāvya examples appear inline under each sūtra inside the Aṣṭādhyāyī Tree.',
        ],
        keySutras: ['1.4.58', '1.4.59', '1.3.19', '1.3.30'],
        targetMode: 'dhatu',
        targetLabel: 'Open Dhātu & Candrikā Explorer',
      },
    ],
  },
];

export interface DailyQuizQuestion {
  readonly id: string;
  readonly category: 'PRATYAHARA' | 'KARAKA' | 'SANDHI';
  readonly prompt: string;
  readonly options: ReadonlyArray<string>;
  readonly correctIndex: number;
  readonly explanation: string;
}

const PRATYAHARA_POOL = ['अच्', 'इक्', 'यण्', 'एङ्', 'एच्', 'जश्', 'खर्', 'शल्'] as const;
const SANDHI_POOL: ReadonlyArray<{
  readonly prompt: string;
  readonly options: ReadonlyArray<string>;
  readonly correctIndex: number;
  readonly explanation: string;
}> = [
  {
    prompt: '“इति + अत्र = इत्यत्र” में कौन-सा पाणिनीय सूत्र प्रवृत्त होता है?',
    options: ['6.1.101 अकः सवर्णे दीर्घः', '6.1.77 इको यणचि', '6.1.87 आद्गुणः', '6.1.78 एचोऽयवायावः'],
    correctIndex: 1,
    explanation: 'इक् (इ) के बाद असवर्ण अच् (अ) आने पर यण् (य्) आदेश होता है (6.1.77)।',
  },
  {
    prompt: '“तथा + एव = तथैव” किस सूत्र से सिद्ध होता है?',
    options: ['6.1.88 वृद्धिरेचि', '6.1.87 आद्गुणः', '6.1.109 एङः पदान्तादति', '8.4.60 तोर्लि'],
    correctIndex: 0,
    explanation: 'अ/आ के बाद एच् (ए/ऐ/ओ/औ) होने पर वृद्धि एकादेश होता है (6.1.88)।',
  },
  {
    prompt: '“तत् + लयः = तल्लयः” किस सन्धि नियम का उदाहरण है?',
    options: ['8.4.40 स्तोः श्चुना श्चुः', '8.4.60 तोर्लि', '8.2.39 झलां जशोऽन्ते', '8.3.23 मोऽनुस्वारः'],
    correctIndex: 1,
    explanation: 'तवर्ग (त्) के बाद लकार आने पर परसवर्ण ल् आदेश होता है (8.4.60 तोर्लि)।',
  },
  {
    prompt: '“वाक् + ईशः = वागीशः” में किस सूत्र से क् → ग् होता है?',
    options: ['8.4.55 खरि च', '8.2.39 झलां जशोऽन्ते', '6.1.114 हशि च', '8.4.63 शश्छोऽटि'],
    correctIndex: 1,
    explanation: 'पदान्त झल् (क्) के स्थान पर जश् (ग्) आदेश होता है (8.2.39)।',
  },
];

function hashDateSeed(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDailyPaniniQuiz(dateKey?: string): ReadonlyArray<DailyQuizQuestion> {
  const key = dateKey ?? new Date().toISOString().slice(0, 10);
  const seed = hashDateSeed(key);

  // Q1: Deterministic Pratyahara count/membership
  const pToken = PRATYAHARA_POOL[seed % PRATYAHARA_POOL.length] ?? 'अच्';
  const resolved = resolvePratyahara(pToken);
  const count = resolved?.primary.phonemes.length ?? 9;
  const q1Options = [
    `${count} वर्ण (${resolved?.primary.phonemes.slice(0, 4).join(', ')}…)`,
    `${count + 2} वर्ण`,
    `${Math.max(2, count - 2)} वर्ण`,
    `${count + 5} वर्ण`,
  ];
  const q1Correct = seed % 4;
  const q1Shuffled = [...q1Options];
  [q1Shuffled[0], q1Shuffled[q1Correct]] = [q1Shuffled[q1Correct]!, q1Shuffled[0]!];

  // Q2: Karaka / Vibhakti
  const kIdx = (seed >> 3) % KARAKA_GUIDES.length;
  const targetKaraka = KARAKA_GUIDES[kIdx]!;
  const distractor1 = KARAKA_GUIDES[(kIdx + 1) % KARAKA_GUIDES.length]!;
  const distractor2 = KARAKA_GUIDES[(kIdx + 3) % KARAKA_GUIDES.length]!;
  const distractor3 = KARAKA_GUIDES[(kIdx + 5) % KARAKA_GUIDES.length]!;
  const kOpts = [
    targetKaraka.vibhakti,
    distractor1.vibhakti,
    distractor2.vibhakti,
    distractor3.vibhakti,
  ];
  const q2Correct = (seed >> 5) % 4;
  [kOpts[0], kOpts[q2Correct]] = [kOpts[q2Correct]!, kOpts[0]!];

  // Q3: Sandhi rule
  const sItem = SANDHI_POOL[(seed >> 7) % SANDHI_POOL.length]!;

  return [
    {
      id: `q-pratyahara-${key}`,
      category: 'PRATYAHARA',
      prompt: `माहेश्वर सूत्र (${MAHESVARA_SUTRAS[0]?.sutra}…) के अनुसार “${pToken}” प्रत्याहार में कितने वर्ण आते हैं?`,
      options: q1Shuffled,
      correctIndex: q1Correct,
      explanation: `${pToken} प्रत्याहार में ${count} वर्ण हैं: ${resolved?.primary.phonemes.join(', ') ?? ''}।`,
    },
    {
      id: `q-karaka-${key}`,
      category: 'KARAKA',
      prompt: `वाक्य में “${targetKaraka.hindiCue}” (${targetKaraka.englishCue}) के अर्थ में कौन-सी विभक्ति प्रयुक्त होती है?`,
      options: kOpts,
      correctIndex: q2Correct,
      explanation: `${targetKaraka.sutraRef} (${targetKaraka.sutraText}) — उदाहरण: ${targetKaraka.exampleSanskrit}`,
    },
    {
      id: `q-sandhi-${key}`,
      category: 'SANDHI',
      prompt: sItem.prompt,
      options: sItem.options,
      correctIndex: sItem.correctIndex,
      explanation: sItem.explanation,
    },
  ];
}
