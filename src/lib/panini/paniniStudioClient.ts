/**
 * Lazy-loaded, IndexedDB-cached client for Panini Knowledge Studio static shards
 * (`public/panini-data/`) and Ramayana grammar corpus examples (`public/grammar-audits.json`).
 *
 * - Supports `NEXT_PUBLIC_PANINI_DATA_URL` override, falling back to `${NEXT_PUBLIC_BASE_PATH}/panini-data`.
 * - Verifies shard SHA-256 against `manifest.json` on cache hits.
 * - Wraps all IndexedDB access in `try/catch` so Safari Private Mode / quota errors
 *   gracefully degrade to the in-memory Map cache.
 * - Zero `@types/node` dependencies (`globalThis`-safe env lookup).
 */

import { approximateLatinToDevanagari } from '../search/sanskritQueryNormalizer';
import { normalizeSutraKey } from './paniniKnowledgeLink';
import {
  getDevanagariBucket,
  getDhatuBucket,
  type DhatuVoiceKey,
  type PaniniDataManifest,
  type StudioAkhyataKanda,
  type StudioBhushanasaraItem,
  type StudioDhatuGanaShard,
  type StudioDhatuIndexItem,
  type StudioDhatuPrayogaItem,
  type StudioDhatuPrayogaShard,
  type StudioDhatuVoiceShard,
  type StudioLinganushasanaItem,
  type StudioMahabhashyaChunk,
  type StudioPrakriyaBucket,
  type StudioPrakriyaEntry,
  type StudioShabdaBucket,
  type StudioShabdaRecord,
  type StudioSkPrakarana,
  type StudioSkaEntry,
  type StudioSutraCommentaryEntry,
  type StudioSutraCommentaryShard,
  type StudioSutraDetail,
  type StudioSutraIndexItem,
  type StudioUpasargaGroup,
  type StudioVakyapadiyaKandaShard,
} from './paniniStudioTypes';

export interface ShabdaIndexEntry {
  readonly w: string;
  readonly l: string;
  readonly g: string;
  readonly b: number;
  readonly i: number;
}

export interface ReverseShabdaMatch {
  readonly stem: StudioShabdaRecord;
  readonly cellIndex: number;
  readonly vibhaktiIndex: number; // 0..7
  readonly vachanaIndex: number;  // 0..2
}

export interface ShabdaLookupResult {
  readonly queryDevanagari: string;
  readonly stemMatches: ReadonlyArray<StudioShabdaRecord>;
  readonly reverseMatches: ReadonlyArray<ReverseShabdaMatch>;
}

export interface CorpusSutraExample {
  readonly verseId: string;
  readonly matchedText: string;
  readonly explanation: string;
  readonly ruleId: string;
  readonly kandaSlug: string;
  readonly sargaNumber: string;
  readonly routeHref?: string;
}

interface StoredShardRecord {
  readonly key: string;
  readonly sha256: string;
  readonly data: unknown;
}

interface GrammarAuditDefect {
  readonly ruleId: string;
  readonly sutraRef: string;
  readonly matchedText: string;
  readonly explanationDevanagari: string;
}

interface GrammarAuditsPayload {
  readonly auditsByVerseId?: Readonly<
    Record<
      string,
      {
        readonly verseId: string;
        readonly defects?: ReadonlyArray<GrammarAuditDefect>;
      }
    >
  >;
}

const IDB_NAME = 'gurukulam-panini-v1';
const IDB_STORE = 'shards';
const IDB_VERSION = 1;

const memoryCache = new Map<string, unknown>();
const inflightRequests = new Map<string, Promise<unknown>>();
let manifestPromise: Promise<PaniniDataManifest | null> | null = null;
let cachedManifest: PaniniDataManifest | null = null;
let cachedGrammarAudits: GrammarAuditsPayload | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;

function readPublicEnv(key: string): string {
  const maybeProcess = (
    globalThis as { readonly process?: { readonly env?: Readonly<Record<string, string | undefined>> } }
  ).process;
  return maybeProcess?.env?.[key] ?? '';
}

function getBasePath(): string {
  return readPublicEnv('NEXT_PUBLIC_BASE_PATH').replace(/\/+$/, '');
}

export function getPaniniDataBaseUrl(): string {
  const override = readPublicEnv('NEXT_PUBLIC_PANINI_DATA_URL').replace(/\/+$/, '');
  if (override.length > 0) return override;
  return `${getBasePath()}/panini-data`;
}

function openPaniniDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise !== null) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'key' });
          }
        } catch {
          // Ignore upgrade errors in restricted browsers
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

async function readShardFromIdb(key: string, expectedSha256: string): Promise<unknown | null> {
  try {
    const db = await openPaniniDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => {
          const rec = req.result as StoredShardRecord | undefined;
          if (rec && rec.sha256 === expectedSha256 && rec.data !== undefined) {
            resolve(rec.data);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

async function writeShardToIdb(key: string, sha256: string, data: unknown): Promise<void> {
  try {
    const db = await openPaniniDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put({ key, sha256, data } satisfies StoredShardRecord);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore quota / private mode failures
  }
}

export async function loadStudioManifest(): Promise<PaniniDataManifest | null> {
  if (cachedManifest !== null) return cachedManifest;
  if (manifestPromise !== null) return manifestPromise;
  if (typeof fetch !== 'function') return null;

  manifestPromise = (async () => {
    try {
      const res = await fetch(`${getPaniniDataBaseUrl()}/manifest.json`);
      if (!res.ok) return null;
      const parsed = (await res.json()) as PaniniDataManifest;
      cachedManifest = parsed;
      return parsed;
    } catch {
      return null;
    } finally {
      manifestPromise = null;
    }
  })();

  return manifestPromise;
}

async function fetchVerifiedShard<T>(relPath: string): Promise<T | null> {
  const memHit = memoryCache.get(relPath);
  if (memHit !== undefined) return memHit as T;

  const inflight = inflightRequests.get(relPath);
  if (inflight !== undefined) return (await inflight) as T | null;

  const loader = (async (): Promise<T | null> => {
    if (typeof fetch !== 'function') return null;
    const manifest = await loadStudioManifest();
    const expectedSha = manifest?.shards[relPath]?.sha256 ?? '';

    if (expectedSha.length > 0) {
      const idbHit = await readShardFromIdb(relPath, expectedSha);
      if (idbHit !== null) {
        memoryCache.set(relPath, idbHit);
        return idbHit as T;
      }
    }

    try {
      const res = await fetch(`${getPaniniDataBaseUrl()}/${relPath}`);
      if (!res.ok) return null;
      const parsed = (await res.json()) as T;
      memoryCache.set(relPath, parsed);
      if (expectedSha.length > 0) {
        void writeShardToIdb(relPath, expectedSha, parsed);
      }
      return parsed;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(relPath);
    }
  })();

  inflightRequests.set(relPath, loader);
  return loader;
}

export function normalizePhoneticInput(raw: string): string {
  const trimmed = raw.normalize('NFC').trim();
  if (trimmed.length === 0) return '';
  if (/[\u0900-\u097F]/.test(trimmed)) return trimmed;
  if (/^[0-9.]+$/.test(trimmed) || /^PANINI_/i.test(trimmed)) return trimmed;
  return approximateLatinToDevanagari(trimmed).normalize('NFC').trim();
}

export async function searchSutras(
  rawQuery: string,
  adhyayaFilter = 'ALL',
  limit = 40,
): Promise<ReadonlyArray<StudioSutraIndexItem>> {
  const index = await fetchVerifiedShard<ReadonlyArray<StudioSutraIndexItem>>('sutras-index.json');
  if (!index) return [];

  const qRaw = rawQuery.trim();
  const qNormId = normalizeSutraKey(qRaw);
  const qDev = normalizePhoneticInput(qRaw);
  const qLower = qRaw.toLowerCase();

  const matches: StudioSutraIndexItem[] = [];
  for (const item of index) {
    if (adhyayaFilter !== 'ALL' && !item.id.startsWith(`${adhyayaFilter}.`)) continue;
    if (qRaw.length === 0) {
      matches.push(item);
    } else if (
      item.id === qNormId ||
      item.id.startsWith(qRaw) ||
      (qDev.length > 0 && item.s.includes(qDev)) ||
      item.e.toLowerCase().includes(qLower)
    ) {
      matches.push(item);
    }
    if (matches.length >= limit) break;
  }
  return matches;
}

export async function loadSutraDetail(sutraId: string): Promise<StudioSutraDetail | null> {
  const norm = normalizeSutraKey(sutraId);
  const adhyaya = norm.split('.')[0];
  if (!adhyaya || !/^[1-8]$/.test(adhyaya)) return null;
  const shard = await fetchVerifiedShard<Readonly<Record<string, StudioSutraDetail>>>(
    `sutras-a${adhyaya}.json`,
  );
  return shard?.[norm] ?? null;
}

export async function loadSutraCommentary(
  sutraId: string,
): Promise<StudioSutraCommentaryEntry | null> {
  const norm = normalizeSutraKey(sutraId);
  const parts = norm.split('.');
  const adhyaya = parts[0];
  const pada = parts[1];
  if (!adhyaya || !pada || !/^[1-8]$/.test(adhyaya) || !/^[1-4]$/.test(pada)) {
    return null;
  }
  const shard = await fetchVerifiedShard<StudioSutraCommentaryShard>(
    `commentaries-a${adhyaya}-p${pada}.json`,
  );
  return shard?.[norm] ?? null;
}

export async function searchShabdaIndex(
  rawQuery: string,
  limit = 25,
): Promise<ReadonlyArray<ShabdaIndexEntry>> {
  const index = await fetchVerifiedShard<ReadonlyArray<ShabdaIndexEntry>>('shabda-index.json');
  if (!index) return [];
  const qDev = normalizePhoneticInput(rawQuery);
  const qLower = rawQuery.trim().toLowerCase();
  if (!qDev && !qLower) return index.slice(0, limit);

  const exact: ShabdaIndexEntry[] = [];
  const prefix: ShabdaIndexEntry[] = [];
  const partial: ShabdaIndexEntry[] = [];

  for (const item of index) {
    if (item.w === qDev) exact.push(item);
    else if (qDev.length > 0 && item.w.startsWith(qDev)) prefix.push(item);
    else if (
      (qDev.length > 0 && item.w.includes(qDev)) ||
      (qLower.length >= 3 && item.g.toLowerCase().includes(qLower))
    ) {
      partial.push(item);
    }
    if (exact.length + prefix.length >= limit) break;
  }
  return [...exact, ...prefix, ...partial].slice(0, limit);
}

export async function lookupShabda(rawQuery: string): Promise<ShabdaLookupResult> {
  const queryDevanagari = normalizePhoneticInput(rawQuery);
  if (queryDevanagari.length === 0) {
    return { queryDevanagari: '', stemMatches: [], reverseMatches: [] };
  }

  const altM = queryDevanagari.replace(/ं$/, 'म्');
  const revBucketIdx = getDevanagariBucket(queryDevanagari);
  const altBucketIdx = getDevanagariBucket(altM);

  const [stemHits, reverseBucket, altReverseBucket] = await Promise.all([
    searchShabdaIndex(queryDevanagari, 8),
    fetchVerifiedShard<StudioShabdaBucket>(`shabda-b${revBucketIdx}.json`),
    altM !== queryDevanagari && altBucketIdx !== revBucketIdx
      ? fetchVerifiedShard<StudioShabdaBucket>(`shabda-b${altBucketIdx}.json`)
      : Promise.resolve(null),
  ]);

  // Fetch buckets for top stem hits
  const neededBuckets = [...new Set(stemHits.map((h) => h.b))];
  const loadedBuckets = new Map<number, StudioShabdaBucket>();
  if (reverseBucket) loadedBuckets.set(revBucketIdx, reverseBucket);
  if (altReverseBucket) loadedBuckets.set(altBucketIdx, altReverseBucket);

  await Promise.all(
    neededBuckets.map(async (b) => {
      if (!loadedBuckets.has(b)) {
        const shard = await fetchVerifiedShard<StudioShabdaBucket>(`shabda-b${b}.json`);
        if (shard) loadedBuckets.set(b, shard);
      }
    }),
  );

  const stemMatches: StudioShabdaRecord[] = [];
  for (const hit of stemHits) {
    const rec = loadedBuckets.get(hit.b)?.stems[hit.i];
    if (rec) stemMatches.push(rec);
  }

  const reverseMatches: ReverseShabdaMatch[] = [];
  const revCoords =
    reverseBucket?.reverse[queryDevanagari] ??
    (altM !== queryDevanagari ? loadedBuckets.get(altBucketIdx)?.reverse[altM] : undefined) ??
    [];
  const extraRevBuckets = [...new Set(revCoords.map((c) => c[0]))].filter(
    (b) => !loadedBuckets.has(b),
  );
  await Promise.all(
    extraRevBuckets.map(async (b) => {
      const shard = await fetchVerifiedShard<StudioShabdaBucket>(`shabda-b${b}.json`);
      if (shard) loadedBuckets.set(b, shard);
    }),
  );

  for (const [stemBucket, stemIdx, cellIdx] of revCoords) {
    const rec = loadedBuckets.get(stemBucket)?.stems[stemIdx];
    if (!rec) continue;
    const rawRow = Math.floor(cellIdx / 3);
    let vibhaktiIndex = rawRow;
    if (rec.o === 1) {
      // data2 sambodhana-first layout: row 1 is sambodhana(7), rows 2..7 map to 1..6
      if (rawRow === 1) vibhaktiIndex = 7;
      else if (rawRow >= 2 && rawRow <= 7) vibhaktiIndex = rawRow - 1;
    }
    reverseMatches.push({
      stem: rec,
      cellIndex: cellIdx,
      vibhaktiIndex,
      vachanaIndex: cellIdx % 3,
    });
  }

  return { queryDevanagari, stemMatches, reverseMatches };
}

export async function loadPrakriyaForWord(
  stemWord: string,
  targetForm?: string,
): Promise<ReadonlyArray<StudioPrakriyaEntry>> {
  const cleanWord = stemWord.normalize('NFC').trim();
  if (!cleanWord) return [];
  const shard = await fetchVerifiedShard<StudioPrakriyaBucket>(
    `prakriya-b${getDevanagariBucket(cleanWord)}.json`,
  );
  if (!shard) return [];
  return shard.items.filter(
    (it) => it.w === cleanWord && (targetForm === undefined || it.f === targetForm),
  );
}

export async function searchDhatuIndex(
  rawQuery: string,
  ganaFilter = 'ALL',
  limit = 30,
): Promise<ReadonlyArray<StudioDhatuIndexItem>> {
  const index = await fetchVerifiedShard<ReadonlyArray<StudioDhatuIndexItem>>('dhatu-index.json');
  if (!index) return [];

  const qRaw = rawQuery.trim();
  const qDev = normalizePhoneticInput(qRaw);
  const qLower = qRaw.toLowerCase();
  const matches: StudioDhatuIndexItem[] = [];

  for (const item of index) {
    if (ganaFilter !== 'ALL' && item.g !== ganaFilter) continue;
    if (qRaw.length === 0) {
      matches.push(item);
    } else if (
      item.c.startsWith(qRaw) ||
      item.dn.includes(qDev) ||
      item.an.includes(qDev) ||
      item.d.toLowerCase().includes(qLower) ||
      item.mw.toLowerCase().includes(qLower)
    ) {
      matches.push(item);
    }
    if (matches.length >= limit) break;
  }
  return matches;
}

export async function loadDhatuForms(code: string): Promise<{
  readonly kartari: ReadonlyArray<string>;
  readonly kartariA: ReadonlyArray<string>;
  readonly krut: Readonly<Record<string, string>>;
} | null> {
  const shard = await fetchVerifiedShard<StudioDhatuGanaShard>(
    `dhatu-b${getDhatuBucket(code)}.json`,
  );
  if (!shard) return null;
  return {
    kartari: shard.kartari[code] ?? [],
    kartariA: shard.kartariA?.[code] ?? [],
    krut: shard.krut[code] ?? {},
  };
}

const VOICE_SHARD_PREFIX: Readonly<Record<Exclude<DhatuVoiceKey, 'shuddha_kartari'>, string>> = {
  shuddha_karmani: 'dhatu-karmani',
  nich_kartari: 'dhatu-nich-kartari',
  nich_karmani: 'dhatu-nich-karmani',
  yang_karmani: 'dhatu-yang',
  yangluk_kartari: 'dhatu-yangluk-kartari',
  yangluk_karmani: 'dhatu-yangluk-karmani',
};

export async function loadDhatuVoiceForms(
  code: string,
  voice: DhatuVoiceKey,
): Promise<{
  readonly p: ReadonlyArray<string>;
  readonly a: ReadonlyArray<string>;
  readonly krut: Readonly<Record<string, string>>;
} | null> {
  if (voice === 'shuddha_kartari') {
    const base = await loadDhatuForms(code);
    if (!base) return null;
    return { p: base.kartari, a: base.kartariA, krut: base.krut };
  }
  const prefix = VOICE_SHARD_PREFIX[voice];
  const shard = await fetchVerifiedShard<StudioDhatuVoiceShard>(
    `${prefix}-b${getDhatuBucket(code)}.json`,
  );
  if (!shard) return null;
  return {
    p: shard.p?.[code] ?? [],
    a: shard.a?.[code] ?? [],
    krut: shard.krut?.[code] ?? {},
  };
}

export async function loadDhatuPrayogas(
  code: string,
): Promise<ReadonlyArray<StudioDhatuPrayogaItem>> {
  const shard = await fetchVerifiedShard<StudioDhatuPrayogaShard>(
    `dhatu-prayogas-b${getDhatuBucket(code)}.json`,
  );
  return shard?.items[code] ?? [];
}

export async function loadUpasargaCandrika(): Promise<ReadonlyArray<StudioUpasargaGroup>> {
  const [part1, part2] = await Promise.all([
    fetchVerifiedShard<ReadonlyArray<StudioUpasargaGroup>>('candrika-upasarga-1.json'),
    fetchVerifiedShard<ReadonlyArray<StudioUpasargaGroup>>('candrika-upasarga-2.json'),
  ]);
  return [...(part1 ?? []), ...(part2 ?? [])];
}

export async function loadAkhyataCandrika(): Promise<ReadonlyArray<StudioAkhyataKanda>> {
  return (await fetchVerifiedShard<ReadonlyArray<StudioAkhyataKanda>>('candrika-akhyata.json')) ?? [];
}

export async function loadMahabhashyam(): Promise<ReadonlyArray<StudioMahabhashyaChunk>> {
  return (await fetchVerifiedShard<ReadonlyArray<StudioMahabhashyaChunk>>('shastra-mahabhashyam.json')) ?? [];
}

export async function loadVakyapadiyaKanda(
  kanda: '1' | '2' | '3',
): Promise<StudioVakyapadiyaKandaShard | null> {
  return fetchVerifiedShard<StudioVakyapadiyaKandaShard>(`shastra-vakyapadeeyam-k${kanda}.json`);
}

export async function loadBhushanasara(): Promise<ReadonlyArray<StudioBhushanasaraItem>> {
  return (await fetchVerifiedShard<ReadonlyArray<StudioBhushanasaraItem>>('shastra-bhushanasara.json')) ?? [];
}

export async function loadLinganushasanam(): Promise<ReadonlyArray<StudioLinganushasanaItem>> {
  return (await fetchVerifiedShard<ReadonlyArray<StudioLinganushasanaItem>>('shastra-linganushasanam.json')) ?? [];
}

export async function loadSkCourseData(): Promise<{
  readonly syllabus: ReadonlyArray<StudioSkPrakarana>;
  readonly skaIndex: ReadonlyArray<StudioSkaEntry>;
}> {
  const [syllabus, skaIndex] = await Promise.all([
    fetchVerifiedShard<ReadonlyArray<StudioSkPrakarana>>('course-sk-syllabus.json'),
    fetchVerifiedShard<ReadonlyArray<StudioSkaEntry>>('course-ska-index.json'),
  ]);
  return {
    syllabus: syllabus ?? [],
    skaIndex: skaIndex ?? [],
  };
}

const KANDA_SLUG_MAP: Readonly<Record<string, string>> = {
  '1': 'balakanda',
  '2': 'ayodhyakanda',
  '3': 'aranyakanda',
  '4': 'kishkindhakanda',
  '5': 'sundarakanda',
  '6': 'yuddhakanda',
  '7': 'uttarakanda',
};

function resolveCorpusVerseRoute(verseId: string): {
  readonly kandaSlug: string;
  readonly sargaNumber: string;
  readonly routeHref: string;
} {
  const ramMatch = /^RAM_k0*([1-7])_(?:S0*(\d+)|M\d+)/i.exec(verseId);
  if (ramMatch) {
    const kandaSlug = KANDA_SLUG_MAP[ramMatch[1] ?? ''] ?? 'balakanda';
    const sargaNumber = ramMatch[2] ?? '1';
    return {
      kandaSlug,
      sargaNumber,
      routeHref: ramMatch[2]
        ? `/books/ramayana/${kandaSlug}/${sargaNumber}`
        : '/books/ramayana',
    };
  }
  const dotParts = verseId.split('.');
  if (dotParts.length >= 2 && KANDA_SLUG_MAP[dotParts[0] ?? '']) {
    const kandaSlug = KANDA_SLUG_MAP[dotParts[0] ?? ''] ?? 'balakanda';
    const sargaNumber = dotParts[1] ?? '1';
    return {
      kandaSlug,
      sargaNumber,
      routeHref: `/books/ramayana/${kandaSlug}/${sargaNumber}`,
    };
  }
  return {
    kandaSlug: 'balakanda',
    sargaNumber: '1',
    routeHref: '/library',
  };
}

export async function loadCorpusExamplesForSutra(
  sutraId: string,
  limit = 6,
): Promise<ReadonlyArray<CorpusSutraExample>> {
  if (typeof fetch !== 'function') return [];
  if (cachedGrammarAudits === null) {
    try {
      const res = await fetch(`${getBasePath()}/grammar-audits.json`);
      if (!res.ok) return [];
      cachedGrammarAudits = (await res.json()) as GrammarAuditsPayload;
    } catch {
      return [];
    }
  }

  const byVerse = cachedGrammarAudits.auditsByVerseId;
  if (!byVerse) return [];
  const normId = normalizeSutraKey(sutraId);
  const sutraBoundaryRe = new RegExp(`(^|[^0-9.])${normId.replace(/\./g, '\\.')}([^0-9]|$)`);
  const examples: CorpusSutraExample[] = [];

  for (const audit of Object.values(byVerse)) {
    const match = audit.defects?.find((d) => sutraBoundaryRe.test(d.sutraRef));
    if (!match) continue;
    const { kandaSlug, sargaNumber, routeHref } = resolveCorpusVerseRoute(audit.verseId);
    examples.push({
      verseId: audit.verseId,
      matchedText: match.matchedText,
      explanation: match.explanationDevanagari,
      ruleId: match.ruleId,
      kandaSlug,
      sargaNumber,
      routeHref,
    });
    if (examples.length >= limit) break;
  }

  return examples;
}
