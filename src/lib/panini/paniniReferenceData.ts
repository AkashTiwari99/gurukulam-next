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
