export type SearchShardId =
  | 'bala'
  | 'ayodhya'
  | 'aranya'
  | 'kishkindha'
  | 'sundara'
  | 'yuddha'
  | 'uttara'
  | 'shlok-mala';

export type SearchShardFilter = 'ALL' | SearchShardId;

export interface SearchShardMeta {
  readonly id: SearchShardId;
  readonly label: string;
  readonly file: string;
  readonly count: number;
  readonly byteSize: number;
}

export interface SearchIndexManifest {
  readonly version: number;
  readonly generatedAt: string;
  readonly totalVerses: number;
  readonly shards: readonly SearchShardMeta[];
}

/**
 * Compact verse tuple stored per shard JSON:
 * [verseId, displayRef, routeSegment, shlokaNumber, previewText, normalizedText]
 */
export type CompactShlokaTuple = readonly [
  verseId: string,
  displayRef: string,
  routeSegment: string,
  shlokaNumber: string,
  previewText: string,
  normalizedText: string,
];

export interface ShlokaSearchHit {
  readonly shardId: SearchShardId;
  readonly verseId: string;
  readonly displayRef: string;
  readonly routeSegment: string;
  readonly shlokaNumber: string;
  readonly href: string;
  readonly previewText: string;
  readonly normalizedText: string;
  readonly score: number;
}
