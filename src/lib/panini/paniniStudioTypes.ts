/**
 * Shared types and deterministic bucketing helpers for Panini Knowledge Studio
 * static shards (`public/panini-data/`). Zero Node-only imports for browser safety.
 */

export const PANINI_DATA_SCHEMA_VERSION = '4.1.0';
export const DEVANAGARI_BUCKET_COUNT = 1;
export const DHATU_BUCKET_COUNT = 1;
export const PADANTA_BUCKET_COUNT = 4;

export function getDevanagariBucket(token: string): number {
  const clean = token.normalize('NFC').trim();
  if (clean.length === 0) return 0;
  const c0 = clean.charCodeAt(0);
  const c1 = clean.length > 1 ? clean.charCodeAt(1) : 0;
  return (c0 * 31 + c1) % DEVANAGARI_BUCKET_COUNT;
}

export function getPadantaBucket(token: string): number {
  const clean = token.normalize('NFC').trim();
  if (clean.length === 0) return 0;
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % PADANTA_BUCKET_COUNT;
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
    readonly padantaForms?: number;
    readonly commentaries?: number;
    readonly prakaranas?: number;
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
  readonly vy?: string;
  readonly sn?: string;
  readonly sk?: string;
  readonly lsk?: string;
}

export interface StudioShabdaBucket {
  readonly stems: ReadonlyArray<StudioShabdaRecord>;
  readonly reverse: Readonly<Record<string, ReadonlyArray<readonly [number, number, number]>>>;
}

export type DhatuVoiceKey =
  | 'shuddha_kartari'
  | 'shuddha_karmani'
  | 'nich_kartari'
  | 'nich_karmani';

export interface StudioDhatuIndexItem {
  readonly c: string;
  readonly d: string;
  readonly dn: string;
  readonly a: string;
  readonly an: string;
  readonly g: string;
  readonly k: 0 | 1;
  readonly mw: string;
  readonly pada?: 'P' | 'A' | 'U';
  readonly raw?: string;
  readonly voices?: ReadonlyArray<DhatuVoiceKey>;
}

export interface StudioDhatuGanaShard {
  readonly kartari: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly kartariA?: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly krut: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface StudioDhatuVoiceShard {
  readonly p?: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly a?: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly krut?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface StudioDhatuPrayogaItem {
  readonly formKey: string;
  readonly book: string;
  readonly num: string;
  readonly text: string;
  readonly external?: string;
}

export interface StudioDhatuPrayogaShard {
  readonly items: Readonly<Record<string, ReadonlyArray<StudioDhatuPrayogaItem>>>;
}

export interface StudioSutraCommentaryEntry {
  readonly tb?: string;
  readonly bh?: string;
  readonly pm?: string;
  readonly prm?: string;
  readonly su?: string;
  readonly lss?: string;
}

export type StudioSutraCommentaryShard = Readonly<Record<string, StudioSutraCommentaryEntry>>;

export interface StudioUpasargaEntry {
  readonly dhatu: string;
  readonly artha: string;
  readonly baseindex?: string;
  readonly examples: ReadonlyArray<string>;
}

export interface StudioUpasargaGroup {
  readonly num: number;
  readonly name: string;
  readonly data: ReadonlyArray<StudioUpasargaEntry>;
}

export interface StudioAkhyataVerbEntry {
  readonly form: string;
  readonly dhatu_id: string;
  readonly gati: string;
}

export interface StudioAkhyataMeaningGroup {
  readonly artha: string;
  readonly entries: ReadonlyArray<StudioAkhyataVerbEntry>;
}

export interface StudioAkhyataShloka {
  readonly num: string;
  readonly text: string;
  readonly verbs: ReadonlyArray<StudioAkhyataMeaningGroup>;
}

export interface StudioAkhyataVarga {
  readonly varga_id: string;
  readonly varga_name: string;
  readonly shlokas: ReadonlyArray<StudioAkhyataShloka>;
}

export interface StudioAkhyataKanda {
  readonly kanda_id: string;
  readonly kanda_name: string;
  readonly vargas: ReadonlyArray<StudioAkhyataVarga>;
}

export interface StudioMahabhashyaChunk {
  readonly adhikarana_id: number;
  readonly adhikarana_name: string;
  readonly chunk_id: number;
  readonly bhashya: string;
  readonly pradeep?: string;
  readonly uddyot?: string;
}

export interface StudioVakyapadiyaItem {
  readonly num: string;
  readonly id: string;
  readonly kanda: string;
  readonly samuddesh: string;
  readonly adhikaar: string;
  readonly text: string;
  readonly artha: string;
}

export interface StudioVakyapadiyaKandaShard {
  readonly kanda: string;
  readonly items: ReadonlyArray<StudioVakyapadiyaItem>;
  readonly swopajna: Readonly<Record<string, string>>;
}

export interface StudioBhushanasaraItem {
  readonly num: number;
  readonly section_id: string;
  readonly section: string;
  readonly kaarika_id: string;
  readonly prelude: string;
  readonly kaarika: string;
  readonly vyakhyaa: string;
}

export interface StudioLinganushasanaItem {
  readonly id: string;
  readonly adhikaar: string;
  readonly sutra: string;
  readonly sk: string;
}

export interface StudioSkLesson {
  readonly lessonid: number;
  readonly contents: string;
}

export interface StudioSkPrakarana {
  readonly id: number;
  readonly name: string;
  readonly lessons: ReadonlyArray<StudioSkLesson>;
}

export interface StudioSkaEntry {
  readonly a: string;
  readonly p: string;
  readonly n: string;
  readonly s: string;
  readonly ind: number;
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

export interface StudioCandrikaBundle {
  readonly upasarga: ReadonlyArray<StudioUpasargaGroup>;
  readonly akhyata: ReadonlyArray<StudioAkhyataKanda>;
}

export interface StudioShastraBundle {
  readonly mahabhashyam: ReadonlyArray<StudioMahabhashyaChunk>;
  readonly vakyapadeeyam: Readonly<Record<'1' | '2' | '3', StudioVakyapadiyaKandaShard>>;
  readonly bhushanasara: ReadonlyArray<StudioBhushanasaraItem>;
  readonly linganushasanam: ReadonlyArray<StudioLinganushasanaItem>;
}

export interface StudioSkCourseBundle {
  readonly syllabus: ReadonlyArray<StudioSkPrakarana>;
  readonly skaIndex: ReadonlyArray<StudioSkaEntry>;
}
