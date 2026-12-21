/**
 * src/lib/panini/paniniKnowledgeLink.ts
 *
 * Paninian Knowledge Link — deterministic O(1) lookup facade over the compiled
 * Paninian knowledge artifacts. Strict TypeScript (zero `any`, zero
 * `@ts-ignore`, zero `@/` aliases, zero `node:*` imports for browser safety).
 * All Devanagari strings are NFC-normalized.
 */

import type {
  PadantaBucketArtifact,
  PaniniKnowledgeExtendedArtifact,
  StudioReferenceArtifact,
  VriddhaPathaRuleRecord,
} from './paniniTypes';
import coreArtifact from './generated/paniniKnowledgeCore';

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

export const DEFAULT_EXTENDED_PATH: string = '';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type PragrhyaStatus =
  | 'DUAL_PRAGRHYA'
  | 'SINGULAR_IU_NON_PRAGRHYA'
  | 'UNKNOWN';

export type KtvaLyapResult =
  | 'VALID_UNPREFIXED_KTVA'
  | 'VALID_NAN_KTVA'
  | 'PREFIXED_KTVA_DEFECT'
  | 'NOMINAL_OR_UNKNOWN';

export interface VibhaktiSupport {
  readonly isTritiya: boolean;
  readonly isChaturthi: boolean;
  readonly isExclusiveWrongCase: boolean;
}

export interface SutraPrayogaItem {
  readonly word: string;
  readonly text: string;
  readonly loc: string;
  readonly ref?: string;
  readonly pada?: string;
  readonly url?: string;
}

export interface SutraKnowledgeEntry {
  readonly sutra_id: string;
  readonly composite_id: string;
  readonly rule_key: string;
  readonly sutra_nfc: string;
  readonly kaumudi_nfc: string;
  readonly english_arth: string;
  readonly prayogas: ReadonlyArray<SutraPrayogaItem>;
}

export interface EnrichedSutraKnowledge extends SutraKnowledgeEntry {
  readonly kashika_nfc: string | null;
}

export interface SutraIndexEntry {
  readonly composite_id: string;
  readonly sutra_id?: string;
  readonly rule_key?: string;
  readonly sutra_nfc?: string;
  readonly kaumudi_nfc?: string;
  readonly english_arth?: string;
  readonly prayogas?: ReadonlyArray<SutraPrayogaItem>;
}

export interface CorePaniniKnowledge {
  readonly schema_version: string;
  readonly generated_at: string;
  readonly stats: Readonly<Record<string, number>>;
  readonly pragrhya_duals: ReadonlyArray<string>;
  readonly singular_iu_non_pragrhya: ReadonlyArray<string>;
  readonly ktva_base_forms: ReadonlyArray<string>;
  readonly lyap_forms?: ReadonlyArray<string>;
  readonly subanta_stems: string | ReadonlyArray<string>;
  readonly sutra_knowledge: Readonly<Record<string, SutraIndexEntry>>;
}

export interface ExtendedPaniniKnowledge {
  readonly schema_version: string;
  readonly generated_at: string;
  readonly tritiya_forms: ReadonlyArray<string>;
  readonly chaturthi_forms: ReadonlyArray<string>;
  readonly padanta_forms: ReadonlyArray<string>;
  readonly sutra_knowledge?: Readonly<Record<string, SutraKnowledgeEntry>>;
  readonly kashika_notes: Readonly<Record<string, string>>;
  readonly maheshvara_sutras: ReadonlyArray<{
    readonly id: string;
    readonly sutra: string;
    readonly kashika: string;
    readonly vyakhya: string;
  }>;
  readonly shiksha_rules: ReadonlyArray<{
    readonly id: string;
    readonly text: string;
    readonly pc?: string;
    readonly anvaya?: string;
    readonly artha: string;
    readonly tatparya?: string;
  }>;
  readonly vriddha_patha?: ReadonlyArray<VriddhaPathaRuleRecord>;
}

/* ------------------------------------------------------------------ */
/* NFC Normalization & Core Hydration                                 */
/* ------------------------------------------------------------------ */

function nfc(s: string): string {
  return s.normalize('NFC');
}

function cleanLookupToken(surface: string): string {
  return nfc(surface.trim()).replace(/[।॥,.;:!?'"‘’“”()[\]]+/g, '');
}

function toNormalizedList(raw: string | ReadonlyArray<string> | undefined): ReadonlyArray<string> {
  if (raw === undefined) return [];
  if (typeof raw === 'string') {
    return raw
      .split(/[\r\n,]+/)
      .map((item) => nfc(item.trim()))
      .filter((item) => item.length > 0);
  }
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => nfc(item.trim()));
}

const core = coreArtifact as unknown as CorePaniniKnowledge;

const PRAGRHYA_DUALS: ReadonlySet<string> = new Set(toNormalizedList(core.pragrhya_duals));
const SINGULAR_IU_NON_PRAGRHYA: ReadonlySet<string> = new Set(
  toNormalizedList(core.singular_iu_non_pragrhya),
);
const KTVA_BASE_FORMS: ReadonlySet<string> = new Set(toNormalizedList(core.ktva_base_forms));
const LYAP_FORMS: ReadonlySet<string> = new Set(toNormalizedList(core.lyap_forms));
const SUBANTA_STEMS: ReadonlySet<string> = new Set(toNormalizedList(core.subanta_stems));

/**
 * Canonical sutra key normalizer: "6.1.101" | "11001" | "PANINI_1_1_1" -> "6.1.101".
 */
export function normalizeSutraKey(sutraOrRuleId: string): string {
  const s = sutraOrRuleId.trim();
  if (/^[1-8]\.[1-4]\.[1-9][0-9]{0,2}$/.test(s)) return s;
  if (/^[1-8][1-4][0-9]{3}$/.test(s)) {
    return `${s.charAt(0)}.${s.charAt(1)}.${String(parseInt(s.slice(2), 10))}`;
  }
  const m = s.match(/^PANINI_([1-8])_([1-4])_([1-9][0-9]{0,2})$/);
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  return s;
}

/**
 * Lookup a sutra's composite_id from the core index.
 */
export function getSutraCompositeId(sutraOrRuleId: string): string | null {
  const key = normalizeSutraKey(sutraOrRuleId);
  const entry = core.sutra_knowledge[key];
  return entry !== undefined ? entry.composite_id : null;
}

/* ------------------------------------------------------------------ */
/* Extended Artifact (Lazy Browser Fetch + Sync Hydration)            */
/* ------------------------------------------------------------------ */

let extendedCache: ExtendedPaniniKnowledge | null = null;
let extendedPromise: Promise<ExtendedPaniniKnowledge | null> | null = null;
let padantaPromise: Promise<void> | null = null;
let tritiyaSet: Set<string> | null = null;
let chaturthiSet: Set<string> | null = null;
let padantaSet: Set<string> | null = null;

function validateExtended(value: unknown): ExtendedPaniniKnowledge {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Extended panini knowledge artifact is not an object');
  }
  const obj = value as Record<string, unknown>;
  const required: ReadonlyArray<string> = [
    'schema_version',
    'generated_at',
    'tritiya_forms',
    'chaturthi_forms',
    'padanta_forms',
    'kashika_notes',
    'maheshvara_sutras',
    'shiksha_rules',
  ];
  for (const key of required) {
    if (!(key in obj)) throw new Error(`Missing required property: ${key}`);
  }
  return obj as unknown as ExtendedPaniniKnowledge;
}

function validateReference(value: unknown): StudioReferenceArtifact {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Studio reference artifact is not an object');
  }
  const obj = value as Record<string, unknown>;
  for (const key of ['schema_version', 'generated_at', 'kashika_notes', 'maheshvara_sutras', 'shiksha_rules']) {
    if (!(key in obj)) throw new Error(`Missing required reference property: ${key}`);
  }
  return obj as unknown as StudioReferenceArtifact;
}

function validatePadantaBucket(value: unknown): PadantaBucketArtifact {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Padanta bucket artifact is not an object');
  }
  const obj = value as Record<string, unknown>;
  for (const key of ['tritiya', 'chaturthi', 'padanta']) {
    if (!Array.isArray(obj[key])) throw new Error(`Invalid padanta bucket property: ${key}`);
  }
  return obj as unknown as PadantaBucketArtifact;
}

export function hydrateExtendedArtifact(rawPayload: unknown): ExtendedPaniniKnowledge {
  const validated = validateExtended(rawPayload);
  extendedCache = validated;
  tritiyaSet = new Set(validated.tritiya_forms.map(nfc));
  chaturthiSet = new Set(validated.chaturthi_forms.map(nfc));
  padantaSet = new Set(validated.padanta_forms.map(nfc));
  return validated;
}

export function hydrateExtendedFromShards(
  rawRef: unknown,
  rawBuckets: ReadonlyArray<unknown> = [],
): ExtendedPaniniKnowledge {
  const ref = validateReference(rawRef);
  const nextTritiya = new Set<string>();
  const nextChaturthi = new Set<string>();
  const nextPadanta = new Set<string>();

  for (const rawBucket of rawBuckets) {
    const b = validatePadantaBucket(rawBucket);
    for (const f of b.tritiya) nextTritiya.add(nfc(f));
    for (const f of b.chaturthi) nextChaturthi.add(nfc(f));
    for (const f of b.padanta) nextPadanta.add(nfc(f));
  }

  tritiyaSet = nextTritiya;
  chaturthiSet = nextChaturthi;
  padantaSet = nextPadanta;

  const combined: ExtendedPaniniKnowledge = {
    schema_version: ref.schema_version,
    generated_at: ref.generated_at,
    tritiya_forms: rawBuckets.length > 0 ? [...nextTritiya] : [],
    chaturthi_forms: rawBuckets.length > 0 ? [...nextChaturthi] : [],
    padanta_forms: rawBuckets.length > 0 ? [...nextPadanta] : [],
    kashika_notes: ref.kashika_notes,
    maheshvara_sutras: ref.maheshvara_sutras,
    shiksha_rules: ref.shiksha_rules,
    vriddha_patha: ref.vriddha_patha,
  };
  extendedCache = combined;
  return combined;
}

export function isExtendedPaniniKnowledgeLoaded(): boolean {
  return extendedCache !== null;
}

export function isPadantaFormsLoaded(): boolean {
  return padantaSet !== null && padantaSet.size > 0;
}

export async function loadExtendedPaniniKnowledge(
  basePath?: string,
  options?: { readonly includePadanta?: boolean },
): Promise<ExtendedPaniniKnowledge | null> {
  const includePadanta = options?.includePadanta ?? false;
  if (typeof fetch !== 'function') return extendedCache;

  const envDataUrl = (process.env.NEXT_PUBLIC_PANINI_DATA_URL ?? '').trim();
  const envBasePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  const runtimeBase =
    envBasePath.length > 0
      ? envBasePath
      : typeof window !== 'undefined' && window.location.pathname.startsWith('/gurukulam-next')
        ? '/gurukulam-next'
        : DEFAULT_EXTENDED_PATH;
  const rawDataBase =
    basePath ??
    (envDataUrl.length > 0 ? envDataUrl : `${runtimeBase.replace(/\/+$/, '')}/panini-data`);
  const cleanDataBase = rawDataBase.replace(/\/+$/, '');

  const loadRef = async (): Promise<ExtendedPaniniKnowledge | null> => {
    if (extendedCache !== null) return extendedCache;
    if (extendedPromise !== null) return extendedPromise;

    extendedPromise = (async () => {
      try {
        const res = await fetch(`${cleanDataBase}/studio-reference.json`);
        if (res.ok) {
          const parsed: unknown = await res.json();
          const ref = validateReference(parsed);
          const refOnly: ExtendedPaniniKnowledge = {
            schema_version: ref.schema_version,
            generated_at: ref.generated_at,
            tritiya_forms: tritiyaSet ? [...tritiyaSet] : [],
            chaturthi_forms: chaturthiSet ? [...chaturthiSet] : [],
            padanta_forms: padantaSet ? [...padantaSet] : [],
            kashika_notes: ref.kashika_notes,
            maheshvara_sutras: ref.maheshvara_sutras,
            shiksha_rules: ref.shiksha_rules,
            vriddha_patha: ref.vriddha_patha,
          };
          extendedCache = refOnly;
          return refOnly;
        }
        return null;
      } catch {
        return null;
      } finally {
        extendedPromise = null;
      }
    })();

    return extendedPromise;
  };

  const loadedRef = await loadRef();
  if (!loadedRef || !includePadanta || isPadantaFormsLoaded()) {
    return loadedRef;
  }

  if (padantaPromise === null) {
    padantaPromise = (async () => {
      try {
        const manifestRes = await fetch(`${cleanDataBase}/manifest.json`);
        if (!manifestRes.ok) return;
        const manifest = (await manifestRes.json()) as {
          readonly shards?: Readonly<Record<string, { readonly path: string }>>;
        };
        const padantaPaths = Object.keys(manifest.shards ?? {}).filter((k) =>
          /^padanta-b\d+\.json$/.test(k),
        );
        if (padantaPaths.length === 0) return;

        const buckets = await Promise.all(
          padantaPaths.map(async (relPath) => {
            const bRes = await fetch(`${cleanDataBase}/${relPath}`);
            if (!bRes.ok) return null;
            return (await bRes.json()) as unknown;
          }),
        );
        const validBuckets = buckets.filter((b): b is unknown => b !== null);
        if (validBuckets.length > 0) {
          const nextT = new Set<string>(tritiyaSet ?? []);
          const nextC = new Set<string>(chaturthiSet ?? []);
          const nextP = new Set<string>(padantaSet ?? []);
          for (const rawB of validBuckets) {
            const b = validatePadantaBucket(rawB);
            for (const f of b.tritiya) nextT.add(nfc(f));
            for (const f of b.chaturthi) nextC.add(nfc(f));
            for (const f of b.padanta) nextP.add(nfc(f));
          }
          tritiyaSet = nextT;
          chaturthiSet = nextC;
          padantaSet = nextP;
        }
      } catch {
        // Fallback gracefully to core + rules if offline
      } finally {
        padantaPromise = null;
      }
    })();
  }

  await padantaPromise;
  return extendedCache;
}

/* ------------------------------------------------------------------ */
/* Rule 1: Pragrhya dual vs. singular discrimination (1.1.11-1.1.15)  */
/* ------------------------------------------------------------------ */

const PRAGRHYA_NIPATA_LEXICON: ReadonlySet<string> = new Set(
  ['अमी', 'अमू', 'अहो', 'उताहो', 'आहो', 'नो', 'अथो'].map(nfc),
);

export function lookupPragrhyaStatus(surface: string): PragrhyaStatus {
  const s = cleanLookupToken(surface);
  if (s.length === 0) return 'UNKNOWN';
  if (PRAGRHYA_NIPATA_LEXICON.has(s) || PRAGRHYA_DUALS.has(s)) {
    return 'DUAL_PRAGRHYA';
  }
  if (SINGULAR_IU_NON_PRAGRHYA.has(s)) {
    return 'SINGULAR_IU_NON_PRAGRHYA';
  }
  return 'UNKNOWN';
}

/* ------------------------------------------------------------------ */
/* Rule 2: Ktva / Lyap analysis (7.1.37)                              */
/* ------------------------------------------------------------------ */

const NON_NAN_UPASARGAS: ReadonlyArray<string> = [
  'प्रति',
  'परि',
  'अभि',
  'अति',
  'अधि',
  'अपि',
  'अनु',
  'अव',
  'अप',
  'परा',
  'प्र',
  'सम्',
  'सं',
  'निस्',
  'निर्',
  'दुस्',
  'दुर्',
  'वि',
  'आ',
  'नि',
  'सु',
  'उत्',
  'उद्',
  'उप',
].map(nfc);

const RETROFLEX_TRIGGER_UPASARGAS: ReadonlySet<string> = new Set(
  ['प्र', 'परा', 'परि', 'निर्', 'दुर्'].map(nfc),
);

const NOMINAL_TTVA_EXCLUSIONS: ReadonlySet<string> = new Set(
  [
    'सत्त्वा',
    'तत्त्वा',
    'विदित्वा',
    'वित्त्वा',
    'सुप्त्वा',
    'सुत्वा',
    'प्रीत्वा',
    'प्रोत्वा',
    'प्रभुत्वा',
    'विभुत्वा',
    'निजत्वा',
    'लघुत्वा',
    'सुखत्वा',
  ].map(nfc),
);

function isKtvaBaseForm(form: string): boolean {
  // dhatuforms_krut lists anit 'नत्वा' for णम्; include epic/poetic set-variant 'नमित्वा' (8.4.14 प्र + नमित्वा -> प्रणमित्वा)
  return KTVA_BASE_FORMS.has(form) || form === 'नमित्वा';
}

const UPASARGA_MATRA_TO_SVARA: Readonly<Record<string, string>> = {
  '\u093E': 'आ',
  '\u093F': 'इ',
  '\u0940': 'ई',
  '\u0941': 'उ',
  '\u0942': 'ऊ',
  '\u0943': 'ऋ',
  '\u0947': 'ए',
  '\u094B': 'ओ',
};

function pushCandidate(out: string[], candidate: string): void {
  if (candidate.length > 2 && candidate.endsWith('त्वा')) {
    out.push(candidate);
  }
}

function pushVowelMergedRest(out: string[], after: string): void {
  const head = after.charAt(0);
  const svara = UPASARGA_MATRA_TO_SVARA[head];
  if (svara !== undefined) {
    pushCandidate(out, `${svara}${after.slice(1)}`);
  } else if (head !== '\u094D' && head >= '\u0915' && head <= '\u0939') {
    pushCandidate(out, `अ${after}`);
  }
}

function stripOneUpasargaCandidates(word: string): ReadonlyArray<string> {
  const candidates: string[] = [];

  for (const up of NON_NAN_UPASARGAS) {
    if (word.startsWith(up) && word.length > up.length + 2) {
      const rest = word.slice(up.length);
      pushCandidate(candidates, rest);
      if (RETROFLEX_TRIGGER_UPASARGAS.has(up) && rest.startsWith('ण')) {
        pushCandidate(candidates, `न${rest.slice(1)}`);
      }
      if ((up === 'वि' || up === 'परि' || up === 'अभि' || up === 'प्रति') && rest.startsWith('ी')) {
        pushCandidate(candidates, `इ${rest.slice(1)}`);
      }
      if (up === 'आ') {
        pushCandidate(candidates, `अ${rest}`);
      }
      // Guna/Vrddhi coalescence from अ-ending upasarga + vowel-initial root (e.g., प्र + उक्त्वा = प्रोक्त्वा)
      if (up === 'प्र' || up === 'परा' || up === 'अप' || up === 'अव' || up === 'उप') {
        const altPrefix = up === 'परा' ? up.slice(0, -1) : up;
        const firstMatra = rest[0] ?? '';
        if (firstMatra === '\u094B') {
          pushCandidate(candidates, `उ${rest.slice(1)}`);
          pushCandidate(candidates, `ऊ${rest.slice(1)}`);
        } else if (firstMatra === '\u0947') {
          pushCandidate(candidates, `इ${rest.slice(1)}`);
          pushCandidate(candidates, `ई${rest.slice(1)}`);
        }
        if (altPrefix !== up && word.startsWith(altPrefix) && word.length > altPrefix.length + 2) {
          pushVowelMergedRest(candidates, word.slice(altPrefix.length));
        }
      }
    }

    // Consonant-final or yaṇ (इ->्य, उ->्व) upasarga fused with vowel-initial stem/upasarga
    const mergedPrefix = up.endsWith('\u094D')
      ? up.slice(0, -1)
      : up.endsWith('\u093F')
        ? `${up.slice(0, -1)}\u094Dय`
        : up.endsWith('\u0941')
          ? `${up.slice(0, -1)}\u094Dव`
          : null;
    if (mergedPrefix !== null && word.startsWith(mergedPrefix) && word.length > mergedPrefix.length + 2) {
      pushVowelMergedRest(candidates, word.slice(mergedPrefix.length));
    }
  }

  return candidates;
}

export function analyzeKtvaLyapCandidate(surface: string): KtvaLyapResult {
  const s = cleanLookupToken(surface);
  if (!s.endsWith('त्वा')) return 'NOMINAL_OR_UNKNOWN';
  if (SUBANTA_STEMS.has(s) || NOMINAL_TTVA_EXCLUSIONS.has(s)) {
    return 'NOMINAL_OR_UNKNOWN';
  }
  if (isKtvaBaseForm(s)) {
    return 'VALID_UNPREFIXED_KTVA';
  }

  // Strip up to 3 stacked upasargas (e.g., सम् + उप + गत्वा, प्रति + उप + कृत्वा)
  const visited = new Set<string>([s]);
  let frontier: string[] = [s];
  for (let depth = 0; depth < 3 && frontier.length > 0; depth += 1) {
    const nextFrontier: string[] = [];
    for (const current of frontier) {
      for (const candidate of stripOneUpasargaCandidates(current)) {
        if (isKtvaBaseForm(candidate)) {
          return 'PREFIXED_KTVA_DEFECT';
        }
        if (!visited.has(candidate)) {
          visited.add(candidate);
          nextFrontier.push(candidate);
        }
      }
    }
    frontier = nextFrontier;
  }

  if (s.startsWith('अन्') && s.length > 4 && KTVA_BASE_FORMS.has(s.slice(3))) {
    return 'VALID_NAN_KTVA';
  }
  // Handle अन्- + vowel-initial क्त्वा where न् merges with initial vowel matra (e.g. अनीक्षित्वा -> अन् + ईक्षित्वा, अनित्वा -> अन् + इत्वा)
  if (s.startsWith('अन') && !s.startsWith('अन्') && s.length > 3) {
    const afterNa = s.slice(2);
    const vowelHead = afterNa[0] !== undefined ? UPASARGA_MATRA_TO_SVARA[afterNa[0]] : undefined;
    if (vowelHead !== undefined && KTVA_BASE_FORMS.has(`${vowelHead}${afterNa.slice(1)}`)) {
      return 'VALID_NAN_KTVA';
    }
    if (afterNa[0] !== '\u094D' && KTVA_BASE_FORMS.has(`अ${afterNa}`)) {
      return 'VALID_NAN_KTVA';
    }
  }
  if (s.startsWith('अ') && !s.startsWith('अन्') && s.length > 3 && KTVA_BASE_FORMS.has(s.slice(1))) {
    return 'VALID_NAN_KTVA';
  }

  return 'NOMINAL_OR_UNKNOWN';
}

export function isVerifiedLyapForm(surface: string): boolean {
  const s = cleanLookupToken(surface);
  return s.length > 0 && LYAP_FORMS.has(s);
}

/* ------------------------------------------------------------------ */
/* Rule 3: Syncretism-safe karaka support (2.3.19 / 2.3.16)          */
/* ------------------------------------------------------------------ */

export function getVibhaktiSupport(
  surface: string,
  ext?: ExtendedPaniniKnowledge,
): VibhaktiSupport | null {
  if (ext !== undefined && extendedCache === null) {
    hydrateExtendedArtifact(ext);
  }
  if (tritiyaSet === null || chaturthiSet === null || padantaSet === null) {
    return null;
  }

  const s = cleanLookupToken(surface);
  if (s.length === 0) return null;

  const mNorm = s.replace(/ं$/, 'म्');
  const isTritiya = tritiyaSet.has(s) || tritiyaSet.has(mNorm);
  const isChaturthi = chaturthiSet.has(s) || chaturthiSet.has(mNorm);

  if (isTritiya || isChaturthi) {
    return { isTritiya, isChaturthi, isExclusiveWrongCase: false };
  }

  const isKnownPadanta = padantaSet.has(s) || padantaSet.has(mNorm);
  if (!isKnownPadanta) return null;

  return { isTritiya: false, isChaturthi: false, isExclusiveWrongCase: true };
}

/* ------------------------------------------------------------------ */
/* Rule 4: Samasa boundary whitelisting for natva (8.4.1 / 8.4.2)     */
/* ------------------------------------------------------------------ */

export function isKnownSubantaStem(surface: string): boolean {
  const s = cleanLookupToken(surface);
  return s.length > 0 && SUBANTA_STEMS.has(s);
}

export function isExactPadantaForm(surface: string): boolean {
  const s = cleanLookupToken(surface);
  return s.length > 0 && padantaSet !== null && padantaSet.has(s);
}

export function isLikelySamasaCompound(stemCandidate: string): boolean {
  const s = cleanLookupToken(stemCandidate);
  if (s.length < 4 || SUBANTA_STEMS.has(s)) {
    return false;
  }
  return isSamasaCompoundOfKnownStems(s);
}

/* ------------------------------------------------------------------ */
/* Rule 5: Yati padanta + stem + sandhi split check                   */
/* ------------------------------------------------------------------ */

const REVERSE_SANDHI: ReadonlyArray<readonly [string, string]> = [
  ['द्', 'त्'],
  ['ं', 'म्'],
  ['ो', 'ः'],
  ['ो', 'अस्'],
].map(([a, b]) => [nfc(a), nfc(b)] as const);

const COMMON_VIBHAKTI_ENDINGS: ReadonlyArray<string> = [
  'ाणाम्',
  'ानाम्',
  'ेषु',
  'ात्',
  'स्य',
  'ाः',
  'ान्',
  'ेन',
  'ाय',
  'म्',
  'ः',
  'े',
].map(nfc);

const SAMASA_ALLOMORPH_TO_STEM: Readonly<Record<string, string>> = {
  महा: 'महत्',
  राजा: 'राजन्',
  सत्: 'सत्',
  बृहत्: 'बृहत्',
  अयन: 'अयन',
};

function hasDirectPadantaOrStem(token: string): boolean {
  if (SUBANTA_STEMS.has(token)) return true;
  if (padantaSet !== null && padantaSet.has(token)) return true;
  return false;
}

function isKnownSamasaPart(part: string): boolean {
  if (hasDirectPadantaOrStem(part)) return true;
  const mapped = SAMASA_ALLOMORPH_TO_STEM[part];
  if (mapped !== undefined && (mapped === part || hasDirectPadantaOrStem(mapped))) {
    return true;
  }
  return false;
}

function stripToCandidateStem(token: string): string {
  for (const ending of COMMON_VIBHAKTI_ENDINGS) {
    if (token.endsWith(ending) && token.length > ending.length + 2) {
      return token.slice(0, -ending.length);
    }
  }
  return token;
}

function isSamasaCompoundOfKnownStems(stem: string): boolean {
  for (let splitIdx = 2; splitIdx <= stem.length - 2; splitIdx += 1) {
    const left = stem.slice(0, splitIdx);
    const right = stem.slice(splitIdx);
    const rightDental = right.replace(/ण/g, 'न');

    if (
      isKnownSamasaPart(left) &&
      (isKnownSamasaPart(right) || isKnownSamasaPart(rightDental))
    ) {
      return true;
    }

    if (left.endsWith('ा')) {
      const leftShortA = `${left.slice(0, -1)}अ`;
      const rightWithA = `अ${right}`;
      const rightWithADental = `अ${rightDental}`;
      if (
        (isKnownSamasaPart(left) || isKnownSamasaPart(leftShortA)) &&
        (isKnownSamasaPart(rightWithA) || isKnownSamasaPart(rightWithADental))
      ) {
        return true;
      }
    }

    if (right.startsWith('ा') && right.length >= 3) {
      const rightShortA = `अ${right.slice(1)}`;
      const rightShortADental = `अ${rightDental.slice(1)}`;
      const leftWithAa = `${left}ा`;
      if (
        (isKnownSamasaPart(left) || isKnownSamasaPart(leftWithAa)) &&
        (isKnownSamasaPart(rightShortA) || isKnownSamasaPart(rightShortADental))
      ) {
        return true;
      }
    }
  }
  return false;
}

export function isKnownPadantaOrStem(fragment: string): boolean {
  const f = cleanLookupToken(fragment);
  if (f.length === 0) return false;
  if (hasDirectPadantaOrStem(f)) return true;

  for (const [from, to] of REVERSE_SANDHI) {
    if (f.endsWith(from)) {
      const repaired = `${f.slice(0, -from.length)}${to}`;
      if (hasDirectPadantaOrStem(repaired)) return true;
    }
  }

  const stem = stripToCandidateStem(f);
  if (stem !== f && hasDirectPadantaOrStem(stem)) return true;
  if (isSamasaCompoundOfKnownStems(stem)) return true;

  return false;
}

/* ------------------------------------------------------------------ */
/* Rule 6: Sutra knowledge lookup                                     */
/* ------------------------------------------------------------------ */

export function getSutraKnowledge(sutraOrRuleId: string): EnrichedSutraKnowledge | null {
  const key = normalizeSutraKey(sutraOrRuleId);
  const coreEntry = core.sutra_knowledge[key];
  const extEntry = extendedCache?.sutra_knowledge?.[key];

  if (coreEntry === undefined && extEntry === undefined) {
    return null;
  }

  const compositeId = extEntry?.composite_id ?? coreEntry?.composite_id ?? '';
  const kashikaNfc =
    extendedCache !== null && Object.prototype.hasOwnProperty.call(extendedCache.kashika_notes, key)
      ? (extendedCache.kashika_notes[key] ?? null)
      : null;

  return {
    sutra_id: extEntry?.sutra_id ?? coreEntry?.sutra_id ?? key,
    composite_id: compositeId,
    rule_key: extEntry?.rule_key ?? coreEntry?.rule_key ?? `PANINI_${key.replace(/\./g, '_')}`,
    sutra_nfc: extEntry?.sutra_nfc ?? coreEntry?.sutra_nfc ?? '',
    kaumudi_nfc: extEntry?.kaumudi_nfc ?? coreEntry?.kaumudi_nfc ?? '',
    english_arth: extEntry?.english_arth ?? coreEntry?.english_arth ?? '',
    prayogas: extEntry?.prayogas ?? coreEntry?.prayogas ?? [],
    kashika_nfc: kashikaNfc,
  };
}
