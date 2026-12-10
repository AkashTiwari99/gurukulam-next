/**
 * Shared types and deterministic bucketing helpers for Panini Knowledge Studio
 * static shards (`public/panini-data/`). Zero Node-only imports for browser safety.
 */

export const PANINI_DATA_SCHEMA_VERSION = '2.0.0';
export const DEVANAGARI_BUCKET_COUNT = 16;
export const DHATU_BUCKET_COUNT = 8;

export function getDevanagariBucket(token: string): number {
  const clean = token.normalize('NFC').trim();
  if (clean.length === 0) return 0;
  const c0 = clean.charCodeAt(0);
  const c1 = clean.length > 1 ? clean.charCodeAt(1) : 0;
  return (c0 * 31 + c1) % DEVANAGARI_BUCKET_COUNT;
}

export function getDhatuBucket(code: string): number {
  const num = parseInt(code.replace('.', ''), 10);
  return Number.isFinite(num) ? Math.abs(num) % DHATU_BUCKET_COUNT : 0;
}

export interface ShardMeta {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface PaniniDataManifest {
  readonly schemaVersion: string;
  readonly generatedAt: string;
  readonly counts: {
    readonly sutras: number;
    readonly shabdas: number;
    readonly dhatus: number;
    readonly prakriyas: number;
  };
  readonly shards: Readonly<Record<string, ShardMeta>>;
}

export interface StudioSutraIndexItem {
  readonly id: string;
  readonly s: string;
  readonly e: string;
  readonly p: number;
}

export interface StudioSutraPrayoga {
  readonly word: string;
  readonly text: string;
  readonly loc: string;
  readonly ref?: string;
  readonly pada?: string;
}

export interface StudioSutraDetail {
  readonly s: string;
  readonly k: string;
  readonly l: string;
  readonly ks: string;
  readonly e: string;
  readonly pr: ReadonlyArray<StudioSutraPrayoga>;
  readonly refs: ReadonlyArray<string>;
}

export interface StudioShabdaRecord {
  readonly w: string;
  readonly l: string;
  readonly g: string;
  readonly f: string;
  readonly mw: string;
  readonly ap: string;
  readonly o: 0 | 1;
}

export interface StudioShabdaBucket {
  readonly stems: ReadonlyArray<StudioShabdaRecord>;
  readonly reverse: Readonly<Record<string, ReadonlyArray<readonly [number, number, number]>>>;
}

export interface StudioDhatuIndexItem {
  readonly c: string;
  readonly d: string;
  readonly dn: string;
  readonly a: string;
  readonly an: string;
  readonly g: string;
  readonly k: 0 | 1;
  readonly mw: string;
}

export interface StudioDhatuGanaShard {
  readonly kartari: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly krut: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface StudioPrakriyaStep {
  readonly s: string;
  readonly r: ReadonlyArray<string>;
}

export interface StudioPrakriyaEntry {
  readonly f: string;
  readonly w: string;
  readonly v: string;
  readonly n: string;
  readonly st: ReadonlyArray<StudioPrakriyaStep>;
}

export interface StudioPrakriyaBucket {
  readonly items: ReadonlyArray<StudioPrakriyaEntry>;
}
