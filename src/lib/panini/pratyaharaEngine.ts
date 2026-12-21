/**
 * Deterministic Paninian Maheshvara Sutra & Pratyahara Resolver (Ashtadhyayi 1.1.71).
 * Zero runtime JSON dependencies; supports Devanagari, IAST, and casual Roman queries.
 */

export interface MaheshvaraSutraDef {
  readonly index: number; // 1..14
  readonly sutra: string;
  readonly phonemes: ReadonlyArray<string>;
  readonly itMarker: string;
  readonly iastLabel: string;
}

export const MAHESVARA_SUTRAS: ReadonlyArray<MaheshvaraSutraDef> = [
  { index: 1, sutra: 'अइउण्', phonemes: ['अ', 'इ', 'उ'], itMarker: 'ण्', iastLabel: 'a i u ṇ' },
  { index: 2, sutra: 'ऋऌक्', phonemes: ['ऋ', 'ऌ'], itMarker: 'क्', iastLabel: 'ṛ ḷ k' },
  { index: 3, sutra: 'एओङ्', phonemes: ['ए', 'ओ'], itMarker: 'ङ्', iastLabel: 'e o ṅ' },
  { index: 4, sutra: 'ऐऔच्', phonemes: ['ऐ', 'औ'], itMarker: 'च्', iastLabel: 'ai au c' },
  { index: 5, sutra: 'हयवरट्', phonemes: ['ह', 'य', 'व', 'र'], itMarker: 'ट्', iastLabel: 'ha ya va ra ṭ' },
  { index: 6, sutra: 'लण्', phonemes: ['ल'], itMarker: 'ण्', iastLabel: 'la ṇ' },
  { index: 7, sutra: 'ञमङणनम्', phonemes: ['ञ', 'म', 'ङ', 'ण', 'न'], itMarker: 'म्', iastLabel: 'ña ma ṅa ṇa na m' },
  { index: 8, sutra: 'झभञ्', phonemes: ['झ', 'भ'], itMarker: 'ञ्', iastLabel: 'jha bha ñ' },
  { index: 9, sutra: 'घढधष्', phonemes: ['घ', 'ढ', 'ध'], itMarker: 'ष्', iastLabel: 'gha ḍha dha ṣ' },
  { index: 10, sutra: 'जबगडदश्', phonemes: ['ज', 'ब', 'ग', 'ड', 'द'], itMarker: 'श्', iastLabel: 'ja ba ga ḍa da ś' },
  { index: 11, sutra: 'खफछठथचटतव्', phonemes: ['ख', 'फ', 'छ', 'ठ', 'थ', 'च', 'ट', 'त'], itMarker: 'व्', iastLabel: 'kha pha cha ṭha tha ca ṭa ta v' },
  { index: 12, sutra: 'कपय्', phonemes: ['क', 'प'], itMarker: 'य्', iastLabel: 'ka pa y' },
  { index: 13, sutra: 'शषसर्', phonemes: ['श', 'ष', 'स'], itMarker: 'र्', iastLabel: 'śa ṣa sa r' },
  { index: 14, sutra: 'हल्', phonemes: ['ह'], itMarker: 'ल्', iastLabel: 'ha l' },
];

const PHONEME_TO_IAST: Readonly<Record<string, string>> = {
  अ: 'a', इ: 'i', उ: 'u', ऋ: 'ṛ', ऌ: 'ḷ', ए: 'e', ओ: 'o', ऐ: 'ai', औ: 'au',
  ह: 'h', य: 'y', व: 'v', र: 'r', ल: 'l',
  ञ: 'ñ', म: 'm', ङ: 'ṅ', ण: 'ṇ', न: 'n',
  झ: 'jh', भ: 'bh', घ: 'gh', ढ: 'ḍh', ध: 'dh',
  ज: 'j', ब: 'b', ग: 'g', ड: 'ḍ', द: 'd',
  ख: 'kh', फ: 'ph', छ: 'ch', ठ: 'ṭh', थ: 'th', च: 'c', ट: 'ṭ', त: 't',
  क: 'k', प: 'p', श: 'ś', ष: 'ṣ', स: 's',
};

const ROMAN_PRATYAHARA_ALIASES: Readonly<Record<string, string>> = {
  ac: 'अच्', ach: 'अच्',
  hal: 'हल्',
  al: 'अल्',
  an: 'अण्',
  ak: 'अक्',
  ik: 'इक्',
  uk: 'उक्',
  yan: 'यण्',
  en: 'एङ्', eng: 'एङ्',
  ec: 'एच्', ech: 'एच्',
  aic: 'ऐच्', aich: 'ऐच्',
  in: 'इण्',
  at: 'अट्',
  ash: 'अश्',
  hash: 'हश्',
  val: 'वल्',
  ral: 'रल्',
  jhal: 'झल्',
  jash: 'जश्',
  jhash: 'झष्',
  khar: 'खर्',
  car: 'चर्', char: 'चर्',
  shar: 'शर्',
  shal: 'शल्',
  yam: 'यम्',
  jhay: 'झय्',
  khay: 'खय्',
  yay: 'यय्',
  may: 'मय्',
};

export interface PratyaharaPreset {
  readonly devanagari: string;
  readonly label: string;
  readonly sutras: ReadonlyArray<string>;
}

export const COMMON_PRATYAHARAS: ReadonlyArray<PratyaharaPreset> = [
  { devanagari: 'अच्', label: 'All vowels (9)', sutras: ['1.1.71', '6.1.77', '6.1.101'] },
  { devanagari: 'हल्', label: 'All consonants (33 unique, 34 slots)', sutras: ['1.2.10', '8.4.40', '8.4.65'] },
  { devanagari: 'अल्', label: 'All phonemes (43 slots)', sutras: ['1.1.52', '1.1.55'] },
  { devanagari: 'अक्', label: 'Simple vowels (5)', sutras: ['6.1.101'] },
  { devanagari: 'इक्', label: 'i, u, ṛ, ḷ', sutras: ['1.1.3', '6.1.77'] },
  { devanagari: 'यण्', label: 'Semivowels (y, v, r, l)', sutras: ['6.1.77'] },
  { devanagari: 'एङ्', label: 'Guna vowels (e, o)', sutras: ['1.1.2', '6.1.94', '6.1.109'] },
  { devanagari: 'एच्', label: 'Diphthongs (e, o, ai, au)', sutras: ['6.1.78'] },
  { devanagari: 'अण्', label: 'Dual-ṇ disambiguation', sutras: ['1.1.51', '1.1.69', '6.3.111'] },
  { devanagari: 'जश्', label: 'Voiced unaspirated stops', sutras: ['8.2.39', '8.4.53'] },
  { devanagari: 'झल्', label: 'Non-nasal stops & sibilants', sutras: ['8.2.26', '8.2.39', '8.4.53'] },
  { devanagari: 'खर्', label: 'Voiceless stops & sibilants', sutras: ['8.3.15', '8.4.55'] },
  { devanagari: 'शल्', label: 'Sibilants + h', sutras: ['3.1.45', '8.3.34'] },
];

export interface PratyaharaInterpretation {
  readonly name: string;
  readonly startSutraIndex: number;
  readonly startPhonemeIndex: number;
  readonly endSutraIndex: number;
  readonly phonemes: ReadonlyArray<string>;
  readonly iastPhonemes: ReadonlyArray<string>;
  readonly disambiguationNote: string | null;
}

export interface PratyaharaResolution {
  readonly query: string;
  readonly primary: PratyaharaInterpretation;
  readonly alternate: PratyaharaInterpretation | null;
  readonly relatedSutras: ReadonlyArray<string>;
}

const PRESET_SUTRAS_MAP: Readonly<Record<string, ReadonlyArray<string>>> = Object.fromEntries(
  COMMON_PRATYAHARAS.map((p) => [p.devanagari, p.sutras]),
);

const IAST_FOLD_MAP: Readonly<Record<string, string>> = {
  ā: 'a',
  ī: 'i',
  ū: 'u',
  ṛ: 'r',
  ṝ: 'r',
  ḷ: 'l',
  ṃ: 'm',
  ṁ: 'm',
  ḥ: 'h',
  ṅ: 'n',
  ñ: 'n',
  ṇ: 'n',
  ṭ: 't',
  ḍ: 'd',
  ś: 'sh',
  ṣ: 'sh',
};

function normalizePratyaharaInput(raw: string): string {
  const trimmed = raw.normalize('NFC').trim();
  if (trimmed.length === 0) return '';
  const folded = trimmed
    .toLowerCase()
    .replace(/[āīūṛṝḷṃṁḥṅñṇṭḍśṣ]/g, (ch) => IAST_FOLD_MAP[ch] ?? ch);
  const lower = folded.replace(/[^a-z]/g, '');
  if (lower.length > 0 && ROMAN_PRATYAHARA_ALIASES[lower] !== undefined) {
    return ROMAN_PRATYAHARA_ALIASES[lower];
  }
  return trimmed.replace(/[।॥\s]+/g, '');
}

function collectSpan(
  name: string,
  startSutraIdx: number,
  startPhonemeIdx: number,
  endSutraIdx: number,
  note: string | null,
): PratyaharaInterpretation {
  const phonemes: string[] = [];
  for (let sIdx = startSutraIdx; sIdx <= endSutraIdx; sIdx += 1) {
    const sutra = MAHESVARA_SUTRAS[sIdx];
    if (!sutra) continue;
    const pStart = sIdx === startSutraIdx ? startPhonemeIdx : 0;
    for (let p = pStart; p < sutra.phonemes.length; p += 1) {
      const ph = sutra.phonemes[p];
      if (ph !== undefined) phonemes.push(ph);
    }
  }
  return {
    name,
    startSutraIndex: startSutraIdx + 1,
    startPhonemeIndex: startPhonemeIdx,
    endSutraIndex: endSutraIdx + 1,
    phonemes,
    iastPhonemes: phonemes.map((ph) => PHONEME_TO_IAST[ph] ?? ph),
    disambiguationNote: note,
  };
}

/**
 * Resolves any Paninian Pratyahara per 1.1.71 (`आदिरन्त्येन सहेता`).
 * Returns null if the token does not form a valid Maheshvara Sutra span.
 */
export function resolvePratyahara(rawQuery: string): PratyaharaResolution | null {
  const normalized = normalizePratyaharaInput(rawQuery);
  if (normalized.length < 2) return null;

  // Strip trailing virama (e.g. 'अच्' -> adi='अ', it='च्')
  const withoutTrailingHalanta = normalized.endsWith('्')
    ? normalized.slice(0, -1)
    : normalized;
  if (withoutTrailingHalanta.length !== 2) return null;

  const adi = withoutTrailingHalanta.charAt(0);
  const itMarker = `${withoutTrailingHalanta.charAt(1)}्`;
  const canonicalName = `${adi}${itMarker}`;

  let startSutraIdx = -1;
  let startPhonemeIdx = -1;
  for (let i = 0; i < MAHESVARA_SUTRAS.length; i += 1) {
    const pIdx = MAHESVARA_SUTRAS[i]?.phonemes.indexOf(adi) ?? -1;
    if (pIdx >= 0) {
      startSutraIdx = i;
      startPhonemeIdx = pIdx;
      break;
    }
  }
  if (startSutraIdx < 0) return null;

  const matchingItSutras: number[] = [];
  for (let i = startSutraIdx; i < MAHESVARA_SUTRAS.length; i += 1) {
    if (MAHESVARA_SUTRAS[i]?.itMarker === itMarker) {
      matchingItSutras.push(i);
    }
  }
  if (matchingItSutras.length === 0) return null;

  const firstEnd = matchingItSutras[0]!;
  const secondEnd = matchingItSutras[1];

  const isDualNa = itMarker === 'ण्' && matchingItSutras.length >= 2 && secondEnd !== undefined;
  const primaryNote = isDualNa
    ? '1.1.51 (उरण् रपरः) एवं 6.3.111 आदि सूत्रों में पूर्व णकार (अइउण्) से गृहीत।'
    : null;
  const altNote = isDualNa
    ? '1.1.69 (अणुदित्सवर्णस्य चाप्रत्ययः) एवं इण्-प्रत्याहार में पर णकार (लण्) तक गृहीत।'
    : null;

  const primary = collectSpan(canonicalName, startSutraIdx, startPhonemeIdx, firstEnd, primaryNote);
  const alternate = isDualNa
    ? collectSpan(`${canonicalName} (परेण णकारेण)`, startSutraIdx, startPhonemeIdx, secondEnd, altNote)
    : null;

  return {
    query: canonicalName,
    primary,
    alternate,
    relatedSutras: PRESET_SUTRAS_MAP[canonicalName] ?? ['1.1.71'],
  };
}
