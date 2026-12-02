import { normalizeSanskritForSearch } from './sanskritQueryNormalizer';
import type {
  CompactShlokaTuple,
  SearchIndexManifest,
  SearchShardFilter,
  SearchShardId,
  ShlokaSearchHit,
} from './searchIndexTypes';

const ALL_SHARD_IDS: readonly SearchShardId[] = [
  'bala',
  'ayodhya',
  'aranya',
  'kishkindha',
  'sundara',
  'yuddha',
  'uttara',
  'shlok-mala',
];

const shardCache = new Map<SearchShardId, readonly CompactShlokaTuple[]>();
const shardInFlight = new Map<SearchShardId, Promise<readonly CompactShlokaTuple[]>>();
let manifestCache: SearchIndexManifest | null = null;
let manifestInFlight: Promise<SearchIndexManifest> | null = null;

function getBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH || '';
}

export async function loadSearchManifest(): Promise<SearchIndexManifest> {
  if (manifestCache) return manifestCache;
  if (manifestInFlight) return manifestInFlight;

  const url = `${getBasePath()}/search-index/manifest.json`;
  manifestInFlight = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as SearchIndexManifest;
      manifestCache = data;
      return data;
    })
    .finally(() => {
      manifestInFlight = null;
    });

  return manifestInFlight;
}

export async function loadSearchShard(
  shardId: SearchShardId
): Promise<readonly CompactShlokaTuple[]> {
  const cached = shardCache.get(shardId);
  if (cached) return cached;

  const pending = shardInFlight.get(shardId);
  if (pending) return pending;

  const url = `${getBasePath()}/search-index/${shardId}.json`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const tuples = (await res.json()) as readonly CompactShlokaTuple[];
      shardCache.set(shardId, tuples);
      return tuples;
    })
    .catch(() => [] as readonly CompactShlokaTuple[])
    .finally(() => {
      shardInFlight.delete(shardId);
    });

  shardInFlight.set(shardId, promise);
  return promise;
}

export function scoreAndFilterShardTuples(
  shardId: SearchShardId,
  tuples: readonly CompactShlokaTuple[],
  rawQuery: string,
  limit = 25
): ShlokaSearchHit[] {
  const normQuery = normalizeSanskritForSearch(rawQuery);
  if (!normQuery || normQuery.length < 2) return [];

  const tokens = normQuery.split(' ').filter(Boolean);
  const joinedQuery = tokens.join('');
  if (!joinedQuery) return [];

  const hits: ShlokaSearchHit[] = [];

  for (let i = 0; i < tuples.length; i++) {
    const tuple = tuples[i];
    if (!tuple) continue;
    const [verseId, displayRef, routeSegment, shlokaNumber, previewText, normText] = tuple;

    const allTokensMatch = tokens.every((tok) => normText.includes(tok));
    let compactJoined: string | null = null;
    let matchedCompact = false;
    if (!allTokensMatch && joinedQuery.length >= 2) {
      compactJoined = normText.replace(/\s+/g, '');
      matchedCompact = compactJoined.includes(joinedQuery);
    }

    if (!allTokensMatch && !matchedCompact) continue;

    let score = 0;
    let firstMatchIdx = normText.length;

    if (normText.startsWith(normQuery)) {
      score += 140;
      firstMatchIdx = 0;
    } else {
      const phraseIdx = normText.indexOf(normQuery);
      if (phraseIdx >= 0) {
        score += 90;
        firstMatchIdx = phraseIdx;
      }
    }

    if (tokens.length > 0) {
      let wordBoundaryHits = 0;
      for (const tok of tokens) {
        const idx = normText.indexOf(tok);
        if (idx >= 0) {
          if (idx < firstMatchIdx) firstMatchIdx = idx;
          if (idx === 0 || normText[idx - 1] === ' ') {
            wordBoundaryHits++;
          }
          score += 15;
        }
      }
      score += wordBoundaryHits * 12;
    }

    if (matchedCompact && compactJoined) {
      if (compactJoined.startsWith(joinedQuery)) score += 60;
      else score += 30;
    }

    score -= Math.min(20, firstMatchIdx * 0.1);

    const href = `/books/${routeSegment}/#shloka-${shlokaNumber}`;
    hits.push({
      shardId,
      verseId,
      displayRef,
      routeSegment,
      shlokaNumber,
      href,
      previewText,
      normalizedText: normText,
      score,
    });
  }

  hits.sort((a, b) => b.score - a.score || a.verseId.localeCompare(b.verseId));
  return hits.slice(0, limit);
}

/**
 * Searches one or all Kanda/collection shards lazily with caching and ranking.
 */
export async function searchShlokas(
  query: string,
  shardFilter: SearchShardFilter = 'ALL',
  limit = 25
): Promise<ShlokaSearchHit[]> {
  const normQuery = normalizeSanskritForSearch(query);
  if (!normQuery || normQuery.length < 2) return [];

  const targetShards: readonly SearchShardId[] =
    shardFilter === 'ALL' ? ALL_SHARD_IDS : [shardFilter];

  const shardTupleLists = await Promise.all(targetShards.map((id) => loadSearchShard(id)));
  const combined: ShlokaSearchHit[] = [];

  for (let i = 0; i < targetShards.length; i++) {
    const sId = targetShards[i];
    const tuples = shardTupleLists[i];
    if (!sId || !tuples) continue;
    combined.push(...scoreAndFilterShardTuples(sId, tuples, query, limit));
  }

  combined.sort((a, b) => b.score - a.score || a.verseId.localeCompare(b.verseId));
  return combined.slice(0, limit);
}

export function clearSearchIndexCache(): void {
  shardCache.clear();
  shardInFlight.clear();
  manifestCache = null;
  manifestInFlight = null;
}
