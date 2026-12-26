/**
 * src/lib/prosody/extendedChandasCatalog.ts
 *
 * Clean-room async loader and strict exact-match lookup for the generated
 * `public/chandas-data/meters.json` shard.
 *
 * Design invariants:
 * - Zero breaking changes to synchronous `detectChandas()` (hot core stays inline).
 * - Strict exact-match only (with Pingala `pādānta-guru` L→G optionality at pāda end);
 *   no fuzzy/near-match pollution across rare extended meters.
 * - Priority order: Samavṛtta -> Ardhasamavṛtta -> Viṣamavṛtta -> Mātrāvṛtta.
 */

export interface ExtendedMeterAlias {
  readonly name: string;
  readonly sanskrit: string;
  readonly tradition: string;
}

export interface ExtendedSamavrittaEntry {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly pattern: string;
  readonly yati: readonly number[];
  readonly jati: string;
  readonly source: string;
  readonly core: boolean;
  readonly aliases: readonly ExtendedMeterAlias[];
}

export interface ExtendedArdhasamavrittaEntry {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly oddLength: number;
  readonly oddGana: string;
  readonly oddPattern: string;
  readonly evenLength: number;
  readonly evenGana: string;
  readonly evenPattern: string;
  readonly source: string;
  readonly core: boolean;
  readonly aliases: readonly ExtendedMeterAlias[];
}

export interface ExtendedVishamavrittaEntry {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly ganaPerPada: readonly string[];
  readonly patterns: readonly string[];
  readonly lengths: readonly number[];
  readonly source: string;
  readonly aliases: readonly ExtendedMeterAlias[];
}

export interface ExtendedMatravrittaEntry {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly matras: readonly number[];
  readonly source: string;
  readonly aliases: readonly ExtendedMeterAlias[];
}

export interface ExtendedJatiEntry {
  readonly syllables: number;
  readonly name: string;
  readonly sanskrit: string;
}

export interface ExtendedVedicSubtypeEntry {
  readonly delta: number;
  readonly name: string;
  readonly sanskrit: string;
  readonly source: string;
}

export interface ExtendedVedicEntry {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllables: number;
  readonly typicalPadas: number;
  readonly padaPattern: readonly number[];
  readonly atichandas: boolean;
  readonly source: string;
  readonly recitationCaveat?: string;
}

export type BhashaEndRule =
  | 'NONE'
  | 'EVEN_END_GL'
  | 'ODD_END_GL'
  | 'CHAUPAI_NO_GL_OR_LGL'
  | 'ALL_END_GG_OR_LL'
  | 'ALL_END_LG'
  | 'ALL_END_L';

export interface ExtendedBhashaMatraEntry {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly matras: readonly number[];
  readonly endRule: BhashaEndRule;
  readonly yati: readonly number[];
  readonly source: string;
}

export interface ExtendedSavaiyaEntry {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly pattern: string;
  readonly yati: readonly number[];
  readonly source: string;
}

export interface ExtendedAksharaBridgeEntry {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly yati: readonly number[];
  readonly endWeight: 'L' | 'G';
  readonly source: string;
}

export interface VedicSyllableClassification {
  readonly meter: ExtendedVedicEntry;
  readonly subtype: ExtendedVedicSubtypeEntry | null;
  readonly delta: number;
  readonly labelSanskrit: string;
  readonly label: string;
  readonly recitationCaveat?: string;
}

export interface ExtendedChandasCatalog {
  readonly schemaVersion: number;
  readonly provenance: string;
  readonly sha256: string;
  readonly counts: {
    readonly jatis: number;
    readonly samavritta: number;
    readonly ardhasamavritta: number;
    readonly vishamavritta: number;
    readonly matravritta: number;
    readonly vedic?: number;
    readonly vedicSubtypes?: number;
    readonly bhashaMatra?: number;
    readonly savaiya?: number;
    readonly aksharaBridges?: number;
  };
  readonly jatis: readonly ExtendedJatiEntry[];
  readonly samavrittaByPattern: Readonly<Record<string, ExtendedSamavrittaEntry>>;
  readonly ardhasamavrittaByPattern: Readonly<Record<string, ExtendedArdhasamavrittaEntry>>;
  readonly vishamavritta: readonly ExtendedVishamavrittaEntry[];
  readonly matravritta: readonly ExtendedMatravrittaEntry[];
  readonly vedicSubtypes?: readonly ExtendedVedicSubtypeEntry[];
  readonly vedic?: readonly ExtendedVedicEntry[];
  readonly bhashaMatra?: readonly ExtendedBhashaMatraEntry[];
  readonly savaiyaByPattern?: Readonly<Record<string, ExtendedSavaiyaEntry>>;
  readonly aksharaBridges?: readonly ExtendedAksharaBridgeEntry[];
}

export type ExtendedMeterCategory =
  | 'samavritta'
  | 'ardhasamavritta'
  | 'vishamavritta'
  | 'matravritta'
  | 'savaiya'
  | 'akshara_bridge'
  | 'bhasha_matra';

export interface ExtendedMeterMatch {
  readonly category: ExtendedMeterCategory;
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly gana?: string;
  readonly ganaPerPada?: readonly string[];
  readonly yati?: readonly number[];
  readonly jati?: string;
  readonly source: string;
  readonly aliases: readonly ExtendedMeterAlias[];
  readonly expectedPatterns: readonly string[];
}

export interface ExtendedMeterMetadata {
  readonly category: ExtendedMeterCategory;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly gana?: string;
  readonly ganaPerPada?: readonly string[];
  readonly yati?: readonly number[];
  readonly jati?: string;
  readonly source: string;
  readonly aliases: readonly ExtendedMeterAlias[];
}

let cachedCatalog: ExtendedChandasCatalog | null = null;
let inflightLoad: Promise<ExtendedChandasCatalog | null> | null = null;

/** Injects a pre-parsed catalog (used by unit tests and CLI tooling). */
export function setExtendedChandasCatalog(catalog: ExtendedChandasCatalog | null): void {
  cachedCatalog = catalog;
  inflightLoad = null;
}

/** Returns the synchronously cached catalog, or null if not yet loaded. */
export function getCachedExtendedChandasCatalog(): ExtendedChandasCatalog | null {
  return cachedCatalog;
}

/** Lazily fetches `/chandas-data/meters.json` once in browser environments. */
export async function loadExtendedChandasCatalog(): Promise<ExtendedChandasCatalog | null> {
  if (cachedCatalog) return cachedCatalog;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  if (inflightLoad) return inflightLoad;

  inflightLoad = fetch('/chandas-data/meters.json', { cache: 'force-cache' })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ExtendedChandasCatalog;
      if (
        !data ||
        typeof data !== 'object' ||
        !data.samavrittaByPattern ||
        !data.ardhasamavrittaByPattern
      ) {
        return null;
      }
      cachedCatalog = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightLoad = null;
    });

  return inflightLoad;
}

/** Checks exact pattern equality permitting Pingala's `pādānta-guru` (terminal L -> G). */
function matchesWithPadantaGuru(actual: string, expected: string): boolean {
  if (actual.length !== expected.length || actual.length === 0) return false;
  if (actual === expected) return true;
  if (actual.slice(0, -1) !== expected.slice(0, -1)) return false;
  return actual.endsWith('L') && expected.endsWith('G');
}

/** Generates canonical candidate pattern keys with terminal `L` toggled to `G`. */
function terminalGuruCandidates(pattern: string): readonly string[] {
  if (pattern.length > 0 && pattern.endsWith('L')) {
    return [pattern, `${pattern.slice(0, -1)}G`];
  }
  return [pattern];
}

function patternMatraSum(pattern: string): number {
  let sum = 0;
  for (const ch of pattern) {
    sum += ch === 'G' ? 2 : 1;
  }
  return sum;
}

function matchesBhashaEndRule(padaPatterns: readonly string[], rule: BhashaEndRule): boolean {
  switch (rule) {
    case 'NONE':
      return true;
    case 'EVEN_END_GL':
      return padaPatterns[1]!.endsWith('GL') && padaPatterns[3]!.endsWith('GL');
    case 'ODD_END_GL':
      return padaPatterns[0]!.endsWith('GL') && padaPatterns[2]!.endsWith('GL');
    case 'CHAUPAI_NO_GL_OR_LGL':
      return padaPatterns.every((p) => !p.endsWith('GL') && !p.endsWith('LGL'));
    case 'ALL_END_GG_OR_LL':
      return padaPatterns.every((p) => p.endsWith('GG') || p.endsWith('LL'));
    case 'ALL_END_LG':
      return padaPatterns.every((p) => p.endsWith('LG'));
    case 'ALL_END_L':
      return padaPatterns.every((p) => p.endsWith('L'));
  }
}

/**
 * Classifies a Vedic total syllable count against canonical Vedic meters (24–48)
 * and atichandas (52–76), including Nichrit (-1), Bhurik (+1), Virat (-2), and Svarat (+2).
 */
export function classifyVedicSyllableTotal(
  totalSyllables: number,
  catalog: ExtendedChandasCatalog | null = cachedCatalog
): VedicSyllableClassification | null {
  const vedicList = catalog?.vedic;
  if (!vedicList || vedicList.length === 0) return null;
  const subtypes = catalog?.vedicSubtypes ?? [];

  // Prefer canonical core Vedic meters (24–48) before atichandas (52–76) on equidistant ±2 ties.
  for (const atichandasPass of [false, true] as const) {
    for (const delta of [0, -1, 1, -2, 2] as const) {
      const target = totalSyllables - delta;
      const meter = vedicList.find(
        (v) => v.atichandas === atichandasPass && v.syllables === target
      );
      if (!meter) continue;
      const subtype = delta === 0 ? null : (subtypes.find((s) => s.delta === delta) ?? null);
      return {
        meter,
        subtype,
        delta,
        labelSanskrit: subtype ? `${subtype.sanskrit} ${meter.sanskrit}` : meter.sanskrit,
        label: subtype ? `${subtype.name} ${meter.name}` : meter.name,
        recitationCaveat: meter.recitationCaveat,
      };
    }
  }
  return null;
}

/**
 * Performs strict exact-match lookup over the extended catalog.
 * Priority: Samavṛtta -> Savaiyā -> Ardhasamavṛtta -> Viṣamavṛtta -> Akṣara bridge -> Sanskrit Mātrāvṛtta -> Bhāṣā Mātrā.
 */
export function matchExtendedChandas(
  padaPatterns: readonly string[],
  catalog: ExtendedChandasCatalog | null = cachedCatalog
): ExtendedMeterMatch | null {
  if (!catalog || padaPatterns.length === 0) return null;

  // 1. Samavṛtta (all pādas share identical length and pattern, permitting final L->G)
  if (padaPatterns.length === 2 || padaPatterns.length === 4) {
    const first = padaPatterns[0]!;
    for (const candidate of terminalGuruCandidates(first)) {
      const entry = catalog.samavrittaByPattern[candidate];
      if (!entry) continue;
      if (padaPatterns.every((p) => matchesWithPadantaGuru(p, entry.pattern))) {
        return {
          category: 'samavritta',
          id: entry.id,
          primaryName: entry.primaryName,
          sanskrit: entry.sanskrit,
          gana: entry.gana,
          yati: entry.yati,
          jati: entry.jati,
          source: entry.source,
          aliases: entry.aliases,
          expectedPatterns: padaPatterns.map(() => entry.pattern),
        };
      }
    }

    // 1b. Savaiyā varṇa bridges (exact gaṇa pattern, e.g. Mattagayanda, Madira, Durmila, Kirita)
    if (catalog.savaiyaByPattern) {
      for (const candidate of terminalGuruCandidates(first)) {
        const entry = catalog.savaiyaByPattern[candidate];
        if (!entry) continue;
        if (padaPatterns.every((p) => matchesWithPadantaGuru(p, entry.pattern))) {
          return {
            category: 'savaiya',
            id: entry.id,
            primaryName: entry.primaryName,
            sanskrit: entry.sanskrit,
            gana: entry.gana,
            yati: entry.yati,
            source: entry.source,
            aliases: [],
            expectedPatterns: padaPatterns.map(() => entry.pattern),
          };
        }
      }
    }
  }

  // 2. Ardhasamavṛtta (odd padas match oddPattern, even padas match evenPattern)
  if (padaPatterns.length === 4) {
    const oddCandidates = terminalGuruCandidates(padaPatterns[0]!);
    const evenCandidates = terminalGuruCandidates(padaPatterns[1]!);
    for (const o of oddCandidates) {
      for (const e of evenCandidates) {
        const entry = catalog.ardhasamavrittaByPattern[`${o}|${e}`];
        if (!entry) continue;
        if (
          matchesWithPadantaGuru(padaPatterns[0]!, entry.oddPattern) &&
          matchesWithPadantaGuru(padaPatterns[2]!, entry.oddPattern) &&
          matchesWithPadantaGuru(padaPatterns[1]!, entry.evenPattern) &&
          matchesWithPadantaGuru(padaPatterns[3]!, entry.evenPattern)
        ) {
          return {
            category: 'ardhasamavritta',
            id: entry.id,
            primaryName: entry.primaryName,
            sanskrit: entry.sanskrit,
            ganaPerPada: [entry.oddGana, entry.evenGana, entry.oddGana, entry.evenGana],
            source: entry.source,
            aliases: entry.aliases,
            expectedPatterns: [
              entry.oddPattern,
              entry.evenPattern,
              entry.oddPattern,
              entry.evenPattern,
            ],
          };
        }
      }
    }
  }

  // 3. Viṣamavṛtta (exact 4-pada sequence with pādānta-guru)
  if (padaPatterns.length === 4) {
    for (const entry of catalog.vishamavritta) {
      if (
        entry.patterns.length === 4 &&
        entry.patterns.every((expected, idx) => matchesWithPadantaGuru(padaPatterns[idx]!, expected))
      ) {
        return {
          category: 'vishamavritta',
          id: entry.id,
          primaryName: entry.primaryName,
          sanskrit: entry.sanskrit,
          ganaPerPada: entry.ganaPerPada,
          source: entry.source,
          aliases: entry.aliases,
          expectedPatterns: entry.patterns,
        };
      }
    }
  }

  // 3b. Akṣara bridges (e.g. Manaharaṇa Ghanākṣarī / Kavitta: 31 akṣaras ending G)
  if (padaPatterns.length === 4 && catalog.aksharaBridges) {
    for (const entry of catalog.aksharaBridges) {
      if (
        padaPatterns.every(
          (p) => p.length === entry.syllablesPerPada && p.endsWith(entry.endWeight)
        )
      ) {
        return {
          category: 'akshara_bridge',
          id: entry.id,
          primaryName: entry.name,
          sanskrit: entry.sanskrit,
          yati: entry.yati,
          source: entry.source,
          aliases: [],
          expectedPatterns: [],
        };
      }
    }
  }

  // 4. Mātrāvṛtta (checked strictly AFTER all vṛttas to avoid false-positive swallowing)
  if (padaPatterns.length === 4) {
    const actualMatras = padaPatterns.map(patternMatraSum);
    for (const entry of catalog.matravritta) {
      const ok = entry.matras.every((target, idx) => {
        const diff = target - actualMatras[idx]!;
        return diff === 0 || (diff === 1 && padaPatterns[idx]!.endsWith('L'));
      });
      if (ok) {
        return {
          category: 'matravritta',
          id: entry.id,
          primaryName: entry.primaryName,
          sanskrit: entry.sanskrit,
          source: entry.source,
          aliases: entry.aliases,
          expectedPatterns: [],
        };
      }
    }

    // 5. Prākṛta / Hindi Bhāṣā Mātrā bridges (strict exact matras + classical end-cadence rule)
    if (catalog.bhashaMatra) {
      for (const entry of catalog.bhashaMatra) {
        if (
          entry.matras.every((target, idx) => actualMatras[idx] === target) &&
          matchesBhashaEndRule(padaPatterns, entry.endRule)
        ) {
          return {
            category: 'bhasha_matra',
            id: entry.id,
            primaryName: entry.name,
            sanskrit: entry.sanskrit,
            yati: entry.yati,
            source: entry.source,
            aliases: [],
            expectedPatterns: [],
          };
        }
      }
    }
  }

  return null;
}

/** Looks up rich metadata (gana, yati, jati, aliases, source) by meter display name. */
export function findExtendedMeterMetadata(
  meterName: string,
  catalog: ExtendedChandasCatalog | null = cachedCatalog
): ExtendedMeterMetadata | null {
  if (!catalog || !meterName) return null;
  const normalized = meterName.trim().toLowerCase();

  for (const entry of Object.values(catalog.samavrittaByPattern)) {
    if (
      entry.primaryName.toLowerCase() === normalized ||
      entry.aliases.some((a) => a.name.toLowerCase() === normalized)
    ) {
      return {
        category: 'samavritta',
        primaryName: entry.primaryName,
        sanskrit: entry.sanskrit,
        gana: entry.gana,
        yati: entry.yati,
        jati: entry.jati,
        source: entry.source,
        aliases: entry.aliases,
      };
    }
  }

  for (const entry of Object.values(catalog.ardhasamavrittaByPattern)) {
    if (
      entry.primaryName.toLowerCase() === normalized ||
      entry.aliases.some((a) => a.name.toLowerCase() === normalized)
    ) {
      return {
        category: 'ardhasamavritta',
        primaryName: entry.primaryName,
        sanskrit: entry.sanskrit,
        ganaPerPada: [entry.oddGana, entry.evenGana, entry.oddGana, entry.evenGana],
        source: entry.source,
        aliases: entry.aliases,
      };
    }
  }

  for (const entry of catalog.vishamavritta) {
    if (
      entry.primaryName.toLowerCase() === normalized ||
      entry.aliases.some((a) => a.name.toLowerCase() === normalized)
    ) {
      return {
        category: 'vishamavritta',
        primaryName: entry.primaryName,
        sanskrit: entry.sanskrit,
        ganaPerPada: entry.ganaPerPada,
        source: entry.source,
        aliases: entry.aliases,
      };
    }
  }

  for (const entry of catalog.matravritta) {
    if (
      entry.primaryName.toLowerCase() === normalized ||
      entry.aliases.some((a) => a.name.toLowerCase() === normalized)
    ) {
      return {
        category: 'matravritta',
        primaryName: entry.primaryName,
        sanskrit: entry.sanskrit,
        source: entry.source,
        aliases: entry.aliases,
      };
    }
  }

  return null;
}

/** Splits a gaṇa formula string (e.g., `मसजसततग`) into displayable spans covering syllable count. */
export function buildGanaSpans(
  gana: string | undefined,
  syllableCount: number
): readonly { readonly label: string; readonly span: number }[] {
  if (!gana) return [];
  const spans: { label: string; span: number }[] = [];
  let total = 0;
  for (const ch of gana) {
    const span = ch === 'ल' || ch === 'ग' ? 1 : 3;
    if (total + span > syllableCount) break;
    spans.push({ label: ch, span });
    total += span;
  }
  return total === syllableCount ? spans : [];
}

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'] as const;

export function toDevanagariNumeral(num: number): string {
  return String(num)
    .split('')
    .map((d) => {
      const idx = Number(d);
      return Number.isInteger(idx) && idx >= 0 && idx <= 9 ? DEVANAGARI_DIGITS[idx]! : d;
    })
    .join('');
}
