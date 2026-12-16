import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEVANAGARI_BUCKET_COUNT,
  DHATU_BUCKET_COUNT,
  PADANTA_BUCKET_COUNT,
  getDevanagariBucket,
  getDhatuBucket,
  getPadantaBucket,
  PANINI_DATA_SCHEMA_VERSION,
  type DhatuVoiceKey,
  type PaniniDataManifest,
  type ShardMeta,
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
  type StudioSutraDetail,
  type StudioSutraIndexItem,
  type StudioSutraPrayoga,
  type StudioUpasargaGroup,
  type StudioVakyapadiyaItem,
  type StudioVakyapadiyaKandaShard,
} from '../src/lib/panini/paniniStudioTypes';
import type {
  MaheshvaraSutraRecord,
  PadantaBucketArtifact,
  PaniniKnowledgeCoreArtifact,
  ShikshaRuleRecord,
  StudioReferenceArtifact,
  SutraKnowledgeEntry,
  SutraPrayogaItem,
  VriddhaPathaRuleRecord,
} from '../src/lib/panini/paniniTypes';

const REPO_ROOT = process.cwd();
const DATA_DIR = path.join(REPO_ROOT, 'src', 'ashtadhyayi_data');
const CORE_OUT = path.join(REPO_ROOT, 'src', 'lib', 'panini', 'generated', 'paniniKnowledgeCore.json');
const CORE_TS_OUT = path.join(REPO_ROOT, 'src', 'lib', 'panini', 'generated', 'paniniKnowledgeCore.ts');
const EXTENDED_OUT = path.join(REPO_ROOT, 'public', 'panini-knowledge-extended.json');
const STUDIO_DATA_DIR = path.join(REPO_ROOT, 'public', 'panini-data');
const STUDIO_MANIFEST_OUT = path.join(STUDIO_DATA_DIR, 'manifest.json');
const CORE_MAX_BYTES = 400 * 1024;
const SHARD_MAX_BYTES = 2.5 * 1024 * 1024;

interface ShabdaEntry {
  readonly word: string;
  readonly forms: string;
  readonly linga: string;
  readonly artha?: string;
  readonly artha_hin?: string;
  readonly artha_eng?: string;
  readonly vyutpatti?: string;
  readonly shabda_notes?: string;
  readonly sk?: string;
  readonly lsk?: string;
}

interface RawPrakriyaEntry {
  readonly form: string;
  readonly word: string;
  readonly vibhakti: string;
  readonly vachan: string;
  readonly steps: ReadonlyArray<{
    readonly step: string;
    readonly sutras: ReadonlyArray<string>;
  }>;
}

const SLP1_VOWELS: Readonly<Record<string, readonly [string, string]>> = {
  a: ['अ', ''],
  A: ['आ', 'ा'],
  i: ['इ', 'ि'],
  I: ['ई', 'ी'],
  u: ['उ', 'ु'],
  U: ['ऊ', 'ू'],
  f: ['ऋ', 'ृ'],
  F: ['ॠ', 'ॄ'],
  x: ['ऌ', 'ॢ'],
  X: ['ॡ', 'ॣ'],
  e: ['ए', 'े'],
  E: ['ऐ', 'ै'],
  o: ['ओ', 'ो'],
  O: ['औ', 'ौ'],
};

const SLP1_CONSONANTS: Readonly<Record<string, string>> = {
  k: 'क', K: 'ख', g: 'ग', G: 'घ', N: 'ङ',
  c: 'च', C: 'छ', j: 'ज', J: 'झ', Y: 'ञ',
  w: 'ट', W: 'ठ', q: 'ड', Q: 'ढ', R: 'ण',
  t: 'त', T: 'थ', d: 'द', D: 'ध', n: 'न',
  p: 'प', P: 'फ', b: 'ब', B: 'भ', m: 'म',
  y: 'य', r: 'र', l: 'ल', v: 'व',
  S: 'श', z: 'ष', s: 'स', h: 'ह',
  L: 'ळ',
};

const SLP1_MODIFIERS: Readonly<Record<string, string>> = {
  M: 'ं',
  H: 'ः',
  '~': 'ँ',
  "'": 'ऽ',
};

function slp1ToDevanagari(raw: string): string {
  const s = raw.replace(/[~\\^]/g, '').trim();
  let out = '';
  let prevConsonant = false;

  for (let i = 0; i < s.length; i += 1) {
    const ch = s.charAt(i);
    const vowel = SLP1_VOWELS[ch];
    if (vowel !== undefined) {
      if (prevConsonant) {
        out += vowel[1];
      } else {
        out += vowel[0];
      }
      prevConsonant = false;
      continue;
    }

    const cons = SLP1_CONSONANTS[ch];
    if (cons !== undefined) {
      if (prevConsonant) out += '्';
      out += cons;
      prevConsonant = true;
      continue;
    }

    if (prevConsonant) {
      out += '्';
      prevConsonant = false;
    }

    const mod = SLP1_MODIFIERS[ch];
    if (mod !== undefined) {
      out += mod;
    } else if (ch === ' ') {
      out += ' ';
    }
  }

  if (prevConsonant) out += '्';
  return nfc(out);
}

function compositeIdToSutraId(compositeId: string): string {
  return `${compositeId.charAt(0)}.${compositeId.charAt(1)}.${String(parseInt(compositeId.slice(2), 10))}`;
}

function extractCrossRefs(text: string): ReadonlyArray<string> {
  const refs = new Set<string>();
  const re = /\[\[([1-8]\.[1-4]\.[1-9][0-9]{0,2})\]\]/g;
  let m: RegExpExecArray | null = re.exec(text);
  while (m !== null) {
    const id = m[1];
    if (id !== undefined) refs.add(id);
    m = re.exec(text);
  }
  return [...refs];
}

function shortenGloss(raw: string, maxLen: number): string {
  const clean = nfc(raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function verifyCommittedArtifacts(): void {
  if (!existsSync(CORE_OUT) || !existsSync(CORE_TS_OUT)) {
    throw new Error('Missing committed core Panini artifacts when raw dataset is absent');
  }
  if (!existsSync(STUDIO_MANIFEST_OUT)) {
    throw new Error(`Missing committed studio manifest: ${STUDIO_MANIFEST_OUT}`);
  }
  const manifest = readJson<PaniniDataManifest>(STUDIO_MANIFEST_OUT);
  const shardEntries = Object.entries(manifest.shards);
  if (shardEntries.length === 0) {
    throw new Error('Studio manifest contains no shards');
  }
  if (!manifest.shards['studio-reference.json']) {
    throw new Error('Studio manifest missing studio-reference.json');
  }
  for (const [key, meta] of shardEntries) {
    const shardPath = path.join(STUDIO_DATA_DIR, meta.path);
    if (!existsSync(shardPath)) {
      throw new Error(`Missing committed Panini shard (${key}): ${shardPath}`);
    }
    const actualBytes = statSync(shardPath).size;
    if (actualBytes !== meta.bytes) {
      throw new Error(
        `Shard size mismatch for ${meta.path}: expected ${meta.bytes} bytes, found ${actualBytes} bytes`,
      );
    }
    if (actualBytes >= SHARD_MAX_BYTES) {
      throw new Error(`Committed Panini shard ${meta.path} exceeds 2.5 MB limit: ${actualBytes} bytes`);
    }
  }
  console.log(
    `[buildPaniniKnowledgeLink] Raw dataset absent; verified ${shardEntries.length} committed shards | GATE: 1`,
  );
}

function writeStudioShard(
  shards: Record<string, ShardMeta>,
  relPath: string,
  payload: unknown,
): void {
  const json = JSON.stringify(payload);
  const bytes = Buffer.byteLength(json, 'utf8');
  if (bytes >= SHARD_MAX_BYTES) {
    throw new Error(
      `Studio shard ${relPath} exceeds ${(SHARD_MAX_BYTES / 1024 / 1024).toFixed(1)} MB limit: ${(bytes / 1024 / 1024).toFixed(2)} MB`,
    );
  }
  const fullPath = path.join(STUDIO_DATA_DIR, relPath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, json, 'utf8');
  const sha256 = createHash('sha256').update(json, 'utf8').digest('hex');
  shards[relPath] = { path: relPath, bytes, sha256 };
}

interface CaseRowOffsets {
  readonly dvitiyaStart: number;
  readonly tritiyaStart: number;
  readonly chaturthiStart: number;
  readonly sambodhanaStart: number;
}

const PRAGRHYA_NIPATA_EXCLUSIONS: ReadonlySet<string> = new Set([
  'अमी', 'अमू', 'अहो', 'उताहो', 'आहो', 'नो', 'अथो',
]);

const ENGINE_REFERENCED_SUTRAS: ReadonlyArray<string> = [
  '1.1.1', '1.1.2', '1.1.3', '1.1.5', '1.1.7', '1.1.8', '1.1.9',
  '1.1.11', '1.1.12', '1.1.14', '1.1.15', '1.1.16', '1.1.69', '1.1.70', '1.1.71',
  '1.4.2', '1.4.14', '2.3.16', '2.3.19',
  '6.1.77', '6.1.78', '6.1.87', '6.1.88', '6.1.101', '6.1.109', '6.1.125',
  '7.1.37', '8.2.1', '8.2.23', '8.2.39', '8.2.66',
  '8.3.15', '8.3.19', '8.3.23', '8.3.59',
  '8.4.1', '8.4.2', '8.4.40', '8.4.41', '8.4.55',
];

function readJson<T>(filePath: string): T {
  if (!existsSync(filePath)) {
    throw new Error(`Missing required dataset file: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

function nfc(s: string): string {
  return s.normalize('NFC');
}

function cleanSurfaceToken(raw: string): string {
  return nfc(
    raw
      .replace(/<[^>]+>/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/[।॥,.;:!?'"‘’“”[\]]+/g, '')
      .trim(),
  );
}

function splitCellVariants(cell: string | undefined): ReadonlyArray<string> {
  if (cell === undefined) return [];
  return cell
    .split(/[,/|]/)
    .map(cleanSurfaceToken)
    .filter((tok) => tok.length > 0 && tok !== '-' && tok !== '—');
}

function isPureDevanagariWord(token: string): boolean {
  return /^[\u0900-\u097F]+$/.test(token);
}

function sutraIdToCompositeId(sutraId: string): string {
  const [a, p, n] = sutraId.split('.').map(Number);
  return `${(a ?? 0) * 10000 + (p ?? 0) * 1000 + (n ?? 0)}`;
}

function ruleKeyFromSutraId(sutraId: string): string {
  const [a, p, n] = sutraId.split('.').map(Number);
  return `PANINI_${a ?? 0}_${p ?? 0}_${n ?? 0}`;
}

function detectCaseRowOffsets(entries: ReadonlyArray<ShabdaEntry>): CaseRowOffsets {
  for (const entry of entries.slice(0, 50)) {
    const cells = entry.forms.split(';');
    if (cells.length >= 24) {
      const row1Cell = cells[3] ?? '';
      if (row1Cell.includes('हे ') || row1Cell.includes('हे\u00A0')) {
        return {
          sambodhanaStart: 3,
          dvitiyaStart: 6,
          tritiyaStart: 9,
          chaturthiStart: 12,
        };
      }
    }
  }
  return {
    dvitiyaStart: 3,
    tritiyaStart: 6,
    chaturthiStart: 9,
    sambodhanaStart: 21,
  };
}

function main(): void {
  if (!existsSync(DATA_DIR)) {
    verifyCommittedArtifacts();
    return;
  }

  const shabdaFile = readJson<{ readonly data: ReadonlyArray<ShabdaEntry> }>(
    path.join(DATA_DIR, 'shabda', 'data2.json'),
  );
  const shabdaEntries = shabdaFile.data;
  const offsets = detectCaseRowOffsets(shabdaEntries);

  const subantaStems = new Set<string>();
  const pragrhyaDuals = new Set<string>(['अमी', 'अमू']);
  const singularIuCandidates = new Set<string>();
  const padantaForms = new Set<string>();
  const tritiyaForms = new Set<string>();
  const chaturthiForms = new Set<string>();

  for (const entry of shabdaEntries) {
    const stem = cleanSurfaceToken(entry.word);
    if (stem.length > 0 && isPureDevanagariWord(stem)) {
      subantaStems.add(stem);
      padantaForms.add(stem);
    }

    const cells = entry.forms.split(';');
    if (cells.length < 15) continue;

    for (const idx of [1, offsets.dvitiyaStart + 1, offsets.sambodhanaStart + 1]) {
      for (const form of splitCellVariants(cells[idx])) {
        if (isPureDevanagariWord(form) && /[ईऊीू]$/.test(form)) {
          pragrhyaDuals.add(form);
        }
      }
    }

    for (const idx of [0, offsets.dvitiyaStart, offsets.sambodhanaStart]) {
      for (const form of splitCellVariants(cells[idx])) {
        if (isPureDevanagariWord(form) && /[ईऊीू]$/.test(form)) {
          singularIuCandidates.add(form);
        }
      }
    }

    for (let idx = offsets.tritiyaStart; idx < offsets.tritiyaStart + 3; idx += 1) {
      for (const form of splitCellVariants(cells[idx])) {
        if (isPureDevanagariWord(form)) tritiyaForms.add(form);
      }
    }

    for (let idx = offsets.chaturthiStart; idx < offsets.chaturthiStart + 3; idx += 1) {
      for (const form of splitCellVariants(cells[idx])) {
        if (isPureDevanagariWord(form)) chaturthiForms.add(form);
      }
    }

    for (let idx = 0; idx < Math.min(cells.length, 24); idx += 1) {
      for (const form of splitCellVariants(cells[idx])) {
        if (isPureDevanagariWord(form)) padantaForms.add(form);
      }
    }
  }

  const singularIuNonPragrhya = new Set<string>();
  for (const cand of singularIuCandidates) {
    if (!pragrhyaDuals.has(cand) && !PRAGRHYA_NIPATA_EXCLUSIONS.has(cand)) {
      singularIuNonPragrhya.add(cand);
    }
  }

  const dhatuKrut = readJson<Readonly<Record<string, Readonly<Record<string, string>>>>>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_krut.json'),
  );
  const dhatuIds = Object.keys(dhatuKrut);
  const ktvaBaseForms = new Set<string>();
  const lyapForms = new Set<string>();

  for (const dhatuId of dhatuIds) {
    const forms = dhatuKrut[dhatuId];
    if (!forms) continue;
    for (const [pratyaya, rawCell] of Object.entries(forms)) {
      const normPratyaya = nfc(pratyaya.trim());
      const variants = splitCellVariants(rawCell).filter(isPureDevanagariWord);
      for (const v of variants) padantaForms.add(v);
      if (normPratyaya === 'क्त्वा' || normPratyaya === 'ktvA') {
        for (const v of variants) ktvaBaseForms.add(v);
      } else if (normPratyaya === 'ल्यप्' || normPratyaya === 'lyap') {
        for (const v of variants) lyapForms.add(v);
      }
    }
  }

  type LakaraMapFile = Readonly<Record<string, Readonly<Record<string, string>>>>;

  const collectDhatuFormsIntoPadanta = (fileData: LakaraMapFile): void => {
    for (const lakaraMap of Object.values(fileData)) {
      for (const semiForms of Object.values(lakaraMap)) {
        for (const cell of semiForms.split(';')) {
          for (const v of splitCellVariants(cell)) {
            if (isPureDevanagariWord(v)) padantaForms.add(v);
          }
        }
      }
    }
  };

  const dhatuKartari = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_shuddha_kartari.json'),
  );
  const dhatuShuddhaKarmani = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_shuddha_karmani.json'),
  );
  const dhatuNichKartari = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_nich_kartari.json'),
  );
  const dhatuNichKarmani = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_nich_karmani.json'),
  );
  const dhatuYangKarmani = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_yang_karmani.json'),
  );
  const dhatuYangKrut = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_yang_krut.json'),
  );
  const dhatuYanglukKartari = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_yangluk_kartari.json'),
  );
  const dhatuYanglukKarmani = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_yangluk_karmani.json'),
  );
  const dhatuYanglukKrut = readJson<LakaraMapFile>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_yangluk_krut.json'),
  );

  for (const vidyutFile of [
    dhatuKartari,
    dhatuShuddhaKarmani,
    dhatuNichKartari,
    dhatuNichKarmani,
    dhatuYangKarmani,
    dhatuYangKrut,
    dhatuYanglukKartari,
    dhatuYanglukKarmani,
    dhatuYanglukKrut,
  ]) {
    collectDhatuFormsIntoPadanta(vidyutFile);
  }

  const upasargaFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly num: number;
      readonly name: string;
      readonly data: ReadonlyArray<{
        readonly dhatu?: string;
        readonly artha?: string;
        readonly baseindex?: string;
        readonly examples?: ReadonlyArray<string>;
      }>;
    }>;
  }>(path.join(DATA_DIR, 'kosha', 'upasargartha_chandrika.json'));
  for (const group of upasargaFile.data) {
    for (const item of group.data) {
      if (typeof item.dhatu === 'string') {
        const cleanDhatu = cleanSurfaceToken(item.dhatu);
        if (isPureDevanagariWord(cleanDhatu)) padantaForms.add(cleanDhatu);
      }
      for (const ex of item.examples ?? []) {
        for (const tok of ex.split(/\s+/)) {
          const cleanTok = cleanSurfaceToken(tok);
          if (isPureDevanagariWord(cleanTok)) padantaForms.add(cleanTok);
        }
      }
    }
  }

  const kaumudi = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'kaumudi.json'),
  );
  const kashika = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'kashika.json'),
  );
  const english = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'sutrartha_english.json'),
  );
  const prayogasFile = readJson<{
    readonly data: Readonly<
      Record<
        string,
        ReadonlyArray<{
          readonly word?: string;
          readonly text?: string;
          readonly loc?: string;
          readonly ref?: string;
        }>
      >
    >;
  }>(path.join(DATA_DIR, 'sutraani', 'sutra_prayogas.json'));

  const sutraKnowledgeCore: Record<string, SutraKnowledgeEntry> = {};
  const kashikaNotes: Record<string, string> = {};

  for (const sutraId of [...ENGINE_REFERENCED_SUTRAS].sort()) {
    const compositeId = sutraIdToCompositeId(sutraId);
    const ruleKey = ruleKeyFromSutraId(sutraId);
    const kaumudiNfc = nfc((kaumudi[compositeId] ?? '').trim());
    const kashikaNfc = nfc((kashika[compositeId] ?? '').trim());
    const englishArth = nfc((english[compositeId] ?? '').trim());
    const rawPrayogas = Array.isArray(prayogasFile.data[sutraId])
      ? prayogasFile.data[sutraId]
      : [];

    const prayogas: ReadonlyArray<SutraPrayogaItem> = rawPrayogas
      .slice(0, 3)
      .filter(
        (p): p is { readonly word: string; readonly text: string; readonly loc?: string; readonly ref?: string } =>
          typeof p.word === 'string' &&
          p.word.trim().length > 0 &&
          typeof p.text === 'string' &&
          p.text.trim().length > 0,
      )
      .map((p) => ({
        word: nfc(p.word.trim()),
        text: nfc(p.text.trim()),
        loc: nfc((p.loc ?? '').trim()),
        ...(typeof p.ref === 'string' && p.ref.trim().length > 0
          ? { ref: nfc(p.ref.trim()) }
          : {}),
      }));

    sutraKnowledgeCore[sutraId] = {
      sutra_id: sutraId,
      composite_id: compositeId,
      rule_key: ruleKey,
      sutra_nfc: '',
      kaumudi_nfc: kaumudiNfc,
      english_arth: englishArth,
      prayogas,
    };

    if (kashikaNfc.length > 0) {
      kashikaNotes[sutraId] = kashikaNfc;
    }
  }

  const shivasutraFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly id: string | number;
      readonly sutra: string;
      readonly kashika: string;
      readonly vyakhya: string;
    }>;
  }>(path.join(DATA_DIR, 'shivasutra', 'data.json'));

  const maheshvaraSutras: ReadonlyArray<MaheshvaraSutraRecord> = shivasutraFile.data
    .slice(0, 14)
    .map((d) => ({
      id: String(d.id),
      sutra: nfc(d.sutra.trim()),
      kashika: nfc(d.kashika.trim()),
      vyakhya: nfc(d.vyakhya.trim()),
    }));

  const shikshaFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly id: string | number;
      readonly text: string;
      readonly pc?: string;
      readonly anvaya?: string;
      readonly artha: string;
      readonly tatparya?: string;
    }>;
  }>(path.join(DATA_DIR, 'shiksha', 'data.json'));

  const shikshaRules: ReadonlyArray<ShikshaRuleRecord> = shikshaFile.data.map((d) => ({
    id: String(d.id),
    text: nfc(d.text.trim()),
    ...(typeof d.pc === 'string' && d.pc.trim().length > 0 ? { pc: nfc(d.pc.trim()) } : {}),
    ...(typeof d.anvaya === 'string' && d.anvaya.trim().length > 0
      ? { anvaya: nfc(d.anvaya.trim()) }
      : {}),
    artha: nfc(d.artha.trim()),
    ...(typeof d.tatparya === 'string' && d.tatparya.trim().length > 0
      ? { tatparya: nfc(d.tatparya.trim()) }
      : {}),
  }));

  const vriddhaPathaFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly a: number;
      readonly n: number;
      readonly text: string;
    }>;
  }>(path.join(DATA_DIR, 'shiksha', 'vriddha_patha.json'));
  const vriddhaPatha: ReadonlyArray<VriddhaPathaRuleRecord> = vriddhaPathaFile.data.map((r) => ({
    a: r.a,
    n: r.n,
    text: nfc(r.text.trim()),
  }));

  const generatedAt = new Date().toISOString();
  const sortedPragrhyaDuals = [...pragrhyaDuals].sort();
  const sortedSingularIu = [...singularIuNonPragrhya].sort();
  const sortedKtva = [...ktvaBaseForms].sort();
  const sortedLyap = [...lyapForms].sort();
  const sortedSubantaStems = [...subantaStems].sort();

  const core: PaniniKnowledgeCoreArtifact = {
    schema_version: '1.0.0',
    generated_at: generatedAt,
    stats: {
      shabda_entries: shabdaEntries.length,
      dhatu_entries: dhatuIds.length,
      pragrhya_dual_count: sortedPragrhyaDuals.length,
      singular_iu_non_pragrhya_count: sortedSingularIu.length,
      ktva_base_count: sortedKtva.length,
      lyap_count: sortedLyap.length,
      subanta_stem_count: sortedSubantaStems.length,
      sutra_knowledge_count: Object.keys(sutraKnowledgeCore).length,
    },
    pragrhya_duals: sortedPragrhyaDuals,
    singular_iu_non_pragrhya: sortedSingularIu,
    ktva_base_forms: sortedKtva,
    lyap_forms: sortedLyap,
    subanta_stems: sortedSubantaStems,
    sutra_knowledge: sutraKnowledgeCore,
  };

  const coreJson = JSON.stringify(core);
  const coreBytes = Buffer.byteLength(coreJson, 'utf8');
  if (coreBytes >= CORE_MAX_BYTES) {
    throw new Error(
      `Core artifact exceeds ${CORE_MAX_BYTES / 1024} KB limit: ${(coreBytes / 1024).toFixed(1)} KB`,
    );
  }

  mkdirSync(path.dirname(CORE_OUT), { recursive: true });
  writeFileSync(CORE_OUT, coreJson, 'utf8');
  writeFileSync(
    CORE_TS_OUT,
    `/* eslint-disable */\n// Auto-generated by scripts/buildPaniniKnowledgeLink.ts\nimport type { PaniniKnowledgeCoreArtifact } from '../paniniTypes';\n\nconst paniniKnowledgeCore: PaniniKnowledgeCoreArtifact = ${coreJson};\n\nexport default paniniKnowledgeCore;\n`,
    'utf8',
  );
  // Retire 19 MB monolithic browser extended JSON; replaced by sharded studio-reference + padanta-b*
  rmSync(EXTENDED_OUT, { force: true });

  const laghukaumudi = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'laghukaumudi.json'),
  );
  const tattvabodhini = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'tattvabodhini.json'),
  );
  const bhashya = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'bhashya.json'),
  );
  const padamanjari = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'padamanjari.json'),
  );
  const praudhamanorama = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'praudhamanorama.json'),
  );
  const sudha = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'sudha.json'),
  );
  const laghushabdendu = readJson<Readonly<Record<string, string>>>(
    path.join(DATA_DIR, 'sutraani', 'laghushabdendushekhar.json'),
  );
  const mw72File = readJson<{
    readonly data: {
      readonly words: Readonly<Record<string, string>>;
      readonly text: Readonly<Record<string, readonly [string, string, string]>>;
    };
  }>(path.join(DATA_DIR, 'kosha', 'mw72.json'));
  const apteIndexFile = readJson<{
    readonly data: Readonly<Record<string, string>>;
  }>(path.join(DATA_DIR, 'kosha', 'aptehindi-0.json'));
  const apte2File = readJson<{
    readonly data: Readonly<Record<string, string>>;
  }>(path.join(DATA_DIR, 'kosha', 'aptehindi-2.json'));
  const prakriyaRaw = readJson<Readonly<Record<string, RawPrakriyaEntry>>>(
    path.join(DATA_DIR, 'shabda', 'prakriya_deprecated.json'),
  );
  const dhatupathaRows = readFileSync(
    path.join(DATA_DIR, 'dhatu', 'vidyut', 'vidyut_dhatupatha_5.tsv'),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
    .slice(1);

  const lookupMwGloss = (word: string): string => {
    const idsRaw = mw72File.data.words[word];
    if (!idsRaw) return '';
    const firstId = idsRaw.split(',')[0]?.trim();
    if (!firstId) return '';
    const entry = mw72File.data.text[firstId];
    return entry?.[0] ? shortenGloss(entry[0], 220) : '';
  };

  const lookupApteGloss = (word: string): string => {
    const idsRaw = apteIndexFile.data[word];
    if (!idsRaw) return '';
    for (const id of idsRaw.split(',')) {
      const def = apte2File.data[id.trim()];
      if (def) return shortenGloss(def, 200);
    }
    return '';
  };

  const studioShards: Record<string, ShardMeta> = {};

  // 1. Sutras (3,983) -> sutras-index.json + sutras-a1..a8.json + commentaries-a<1..8>-p<1..4>.json
  const sutraIndexItems: StudioSutraIndexItem[] = [];
  const sutrasByAdhyaya: Record<string, Record<string, StudioSutraDetail>> = {};
  const commentariesByPada: Record<string, Record<string, StudioSutraCommentaryEntry>> = {};

  for (const compositeId of Object.keys(kaumudi).sort()) {
    const sutraId = compositeIdToSutraId(compositeId);
    const adhyaya = compositeId.charAt(0);
    const pada = compositeId.charAt(1);
    const tbText = tattvabodhini[compositeId] ?? '';
    const headerMatch = tbText.match(/<<([^>]+)>>/);
    const sutraTitle = headerMatch?.[1] ? nfc(headerMatch[1].trim()) : '';
    const kaumudiNfc = nfc((kaumudi[compositeId] ?? '').trim());
    const laghuNfc = nfc((laghukaumudi[compositeId] ?? '').trim());
    const kashikaNfc = nfc((kashika[compositeId] ?? '').trim());
    const englishArth = nfc((english[compositeId] ?? '').trim());
    const rawPrayogas = Array.isArray(prayogasFile.data[sutraId])
      ? prayogasFile.data[sutraId]
      : [];
    const prList: StudioSutraPrayoga[] = rawPrayogas
      .slice(0, 25)
      .filter((p) => typeof p.word === 'string' && p.word.trim().length > 0)
      .map((p) => ({
        word: nfc((p.word ?? '').trim()),
        text: nfc((p.text ?? '').trim()),
        loc: nfc((p.loc ?? '').trim()),
        ...(typeof p.ref === 'string' && p.ref.trim().length > 0
          ? { ref: nfc(p.ref.trim()) }
          : {}),
      }));
    const refs = extractCrossRefs(`${kashikaNfc}\n${tbText}`).filter((r) => r !== sutraId);

    sutraIndexItems.push({
      id: sutraId,
      s: sutraTitle,
      e: shortenGloss(englishArth, 120),
      p: prList.length,
    });
    const adhyayaBucket = sutrasByAdhyaya[adhyaya] ?? {};
    adhyayaBucket[sutraId] = {
      s: sutraTitle,
      k: kaumudiNfc,
      l: laghuNfc,
      ks: kashikaNfc,
      e: englishArth,
      pr: prList,
      refs,
    };
    sutrasByAdhyaya[adhyaya] = adhyayaBucket;

    if (/^[1-8]$/.test(adhyaya) && /^[1-4]$/.test(pada)) {
      const tbClean = nfc(tbText.trim());
      const bhClean = nfc((bhashya[compositeId] ?? '').trim());
      const pmClean = nfc((padamanjari[compositeId] ?? '').trim());
      const prmClean = nfc((praudhamanorama[compositeId] ?? '').trim());
      const suClean = nfc((sudha[compositeId] ?? '').trim());
      const lssClean = nfc((laghushabdendu[compositeId] ?? '').trim());
      if (tbClean || bhClean || pmClean || prmClean || suClean || lssClean) {
        const key = `${adhyaya}-${pada}`;
        const cBucket = commentariesByPada[key] ?? {};
        cBucket[sutraId] = {
          ...(tbClean ? { tb: tbClean } : {}),
          ...(bhClean ? { bh: bhClean } : {}),
          ...(pmClean ? { pm: pmClean } : {}),
          ...(prmClean ? { prm: prmClean } : {}),
          ...(suClean ? { su: suClean } : {}),
          ...(lssClean ? { lss: lssClean } : {}),
        };
        commentariesByPada[key] = cBucket;
      }
    }
  }

  writeStudioShard(studioShards, 'sutras-index.json', sutraIndexItems);
  for (const [adhyaya, payload] of Object.entries(sutrasByAdhyaya)) {
    writeStudioShard(studioShards, `sutras-a${adhyaya}.json`, payload);
  }
  for (const [apKey, payload] of Object.entries(commentariesByPada)) {
    const [a, p] = apKey.split('-');
    writeStudioShard(studioShards, `commentaries-a${a}-p${p}.json`, payload);
  }

  // 2. Shabda (9,008) -> shabda-index.json + shabda-b0..b15.json (with vyutpatti, notes, SK/LSK)
  const shabdaStemsByBucket: StudioShabdaRecord[][] = Array.from(
    { length: DEVANAGARI_BUCKET_COUNT },
    () => [],
  );
  const shabdaReverseByBucket: Record<string, [number, number, number][]>[] = Array.from(
    { length: DEVANAGARI_BUCKET_COUNT },
    () => ({}),
  );
  const shabdaIndexItems: Array<{
    readonly w: string;
    readonly l: string;
    readonly g: string;
    readonly b: number;
    readonly i: number;
  }> = [];

  for (const entry of shabdaEntries) {
    const word = cleanSurfaceToken(entry.word);
    if (word.length === 0 || !isPureDevanagariWord(word)) continue;
    const cells = entry.forms.split(';');
    const isSambodhanaFirst: 0 | 1 =
      cells.length >= 24 && ((cells[3] ?? '').includes('हे ') || (cells[3] ?? '').includes('हे\u00A0'))
        ? 1
        : 0;
    const stemBucket = getDevanagariBucket(word);
    const stemIdx = shabdaStemsByBucket[stemBucket]!.length;
    const gloss = nfc((entry.artha_hin || entry.artha_eng || entry.artha || '').trim());
    const mw = lookupMwGloss(word);
    const ap = lookupApteGloss(word);
    const vy = typeof entry.vyutpatti === 'string' && entry.vyutpatti.trim() ? nfc(entry.vyutpatti.trim()) : undefined;
    const sn =
      typeof entry.shabda_notes === 'string' && entry.shabda_notes.trim()
        ? nfc(entry.shabda_notes.trim())
        : undefined;
    const sk = typeof entry.sk === 'string' && entry.sk.trim() ? entry.sk.trim() : undefined;
    const lsk = typeof entry.lsk === 'string' && entry.lsk.trim() ? entry.lsk.trim() : undefined;

    shabdaStemsByBucket[stemBucket]!.push({
      w: word,
      l: entry.linga,
      g: shortenGloss(gloss, 160),
      f: nfc(entry.forms),
      mw,
      ap,
      o: isSambodhanaFirst,
      ...(vy !== undefined ? { vy } : {}),
      ...(sn !== undefined ? { sn } : {}),
      ...(sk !== undefined ? { sk } : {}),
      ...(lsk !== undefined ? { lsk } : {}),
    });
    shabdaIndexItems.push({
      w: word,
      l: entry.linga,
      g: shortenGloss(mw || gloss, 90),
      b: stemBucket,
      i: stemIdx,
    });

    for (let cellIdx = 0; cellIdx < Math.min(cells.length, 24); cellIdx += 1) {
      for (const variant of splitCellVariants(cells[cellIdx])) {
        if (!isPureDevanagariWord(variant)) continue;
        const revBucket = getDevanagariBucket(variant);
        const revMap = shabdaReverseByBucket[revBucket]!;
        const list = revMap[variant] ?? [];
        if (list.length < 16) {
          list.push([stemBucket, stemIdx, cellIdx]);
          revMap[variant] = list;
        }
      }
    }
  }

  writeStudioShard(studioShards, 'shabda-index.json', shabdaIndexItems);
  for (let b = 0; b < DEVANAGARI_BUCKET_COUNT; b += 1) {
    const payload: StudioShabdaBucket = {
      stems: shabdaStemsByBucket[b]!,
      reverse: shabdaReverseByBucket[b]!,
    };
    writeStudioShard(studioShards, `shabda-b${b}.json`, payload);
  }

  // 3. Dhatu (2,259) -> dhatu-index.json + shuddha + voice-isolated shards + prayogas
  const dhatuIndexItems: StudioDhatuIndexItem[] = [];
  const dhatuBuckets: Array<{
    kartari: Record<string, ReadonlyArray<string>>;
    kartariA: Record<string, ReadonlyArray<string>>;
    krut: Record<string, Readonly<Record<string, string>>>;
  }> = Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ kartari: {}, kartariA: {}, krut: {} }));

  const karmaniBuckets: Array<{ p: Record<string, ReadonlyArray<string>>; a: Record<string, ReadonlyArray<string>> }> =
    Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ p: {}, a: {} }));
  const nichKartariBuckets: Array<{ p: Record<string, ReadonlyArray<string>>; a: Record<string, ReadonlyArray<string>> }> =
    Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ p: {}, a: {} }));
  const nichKarmaniBuckets: Array<{ p: Record<string, ReadonlyArray<string>>; a: Record<string, ReadonlyArray<string>> }> =
    Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ p: {}, a: {} }));
  const yangBuckets: Array<{ a: Record<string, ReadonlyArray<string>>; krut: Record<string, Readonly<Record<string, string>>> }> =
    Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ a: {}, krut: {} }));
  const yanglukKartariBuckets: Array<{
    p: Record<string, ReadonlyArray<string>>;
    krut: Record<string, Readonly<Record<string, string>>>;
  }> = Array.from({ length: DHATU_BUCKET_COUNT }, () => ({ p: {}, krut: {} }));
  const yanglukKarmaniBuckets: Array<{ a: Record<string, ReadonlyArray<string>> }> = Array.from(
    { length: DHATU_BUCKET_COUNT },
    () => ({ a: {} }),
  );
  const prayogaBuckets: Array<Record<string, ReadonlyArray<StudioDhatuPrayogaItem>>> = Array.from(
    { length: DHATU_BUCKET_COUNT },
    () => ({}),
  );

  const P_LAKARA_KEYS = [
    'plat',
    'plit',
    'plut',
    'plrut',
    'plot',
    'plang',
    'pvidhiling',
    'pashirling',
    'plung',
    'plrung',
  ] as const;
  const A_LAKARA_KEYS = [
    'alat',
    'alit',
    'alut',
    'alrut',
    'alot',
    'alang',
    'avidhiling',
    'aashirling',
    'alung',
    'alrung',
  ] as const;

  const mapLakaraRow = (
    entry: Readonly<Record<string, string>> | undefined,
    keys: ReadonlyArray<string>,
  ): ReadonlyArray<string> | null => {
    if (!entry) return null;
    const arr = keys.map((lk) => nfc(entry[lk] ?? ''));
    return arr.some((cell) => cell.trim().length > 0) ? arr : null;
  };

  const normalizeKrutMap = (
    entry: Readonly<Record<string, string>> | undefined,
  ): Readonly<Record<string, string>> | null => {
    if (!entry) return null;
    const norm: Record<string, string> = {};
    for (const [k, v] of Object.entries(entry)) {
      if (v.trim().length > 0) norm[nfc(k)] = nfc(v);
    }
    return Object.keys(norm).length > 0 ? norm : null;
  };

  const dhatuPrayogasRaw = readJson<
    Readonly<
      Record<
        string,
        Readonly<
          Record<
            string,
            ReadonlyArray<{
              readonly book?: string;
              readonly num?: string;
              readonly text?: string;
              readonly external?: string;
            }>
          >
        >
      >
    >
  >(path.join(DATA_DIR, 'dhatu', 'dhatuprayogas.json'));

  for (const row of dhatupathaRows) {
    const parts = row.split('\t');
    const code = (parts[0] ?? '').trim();
    const dSlp1 = (parts[1] ?? '').trim();
    const aSlp1 = (parts[2] ?? '').trim();
    if (!code || !dSlp1) continue;
    const gana = code.slice(0, 2);
    const dn = slp1ToDevanagari(dSlp1);
    const an = slp1ToDevanagari(aSlp1);
    const bucketIdx = getDhatuBucket(code);

    const kartariEntry = dhatuKartari[code];
    const kartariP = mapLakaraRow(kartariEntry, P_LAKARA_KEYS);
    const kartariA = mapLakaraRow(kartariEntry, A_LAKARA_KEYS);
    const krutEntry = normalizeKrutMap(dhatuKrut[code]);
    const hasKrut: 0 | 1 = krutEntry !== null ? 1 : 0;

    const karmaniP = mapLakaraRow(dhatuShuddhaKarmani[code], P_LAKARA_KEYS);
    const karmaniA = mapLakaraRow(dhatuShuddhaKarmani[code], A_LAKARA_KEYS);
    const nichKartariP = mapLakaraRow(dhatuNichKartari[code], P_LAKARA_KEYS);
    const nichKartariA = mapLakaraRow(dhatuNichKartari[code], A_LAKARA_KEYS);
    const nichKarmaniP = mapLakaraRow(dhatuNichKarmani[code], P_LAKARA_KEYS);
    const nichKarmaniA = mapLakaraRow(dhatuNichKarmani[code], A_LAKARA_KEYS);
    const yangA = mapLakaraRow(dhatuYangKarmani[code], A_LAKARA_KEYS);
    const yangKrut = normalizeKrutMap(dhatuYangKrut[code]);
    const yanglukP = mapLakaraRow(dhatuYanglukKartari[code], P_LAKARA_KEYS);
    const yanglukA = mapLakaraRow(dhatuYanglukKarmani[code], A_LAKARA_KEYS);
    const yanglukKrut = normalizeKrutMap(dhatuYanglukKrut[code]);

    const pada: 'P' | 'A' | 'U' =
      (kartariP !== null && kartariA !== null) || dSlp1.includes('^')
        ? 'U'
        : kartariA !== null || dSlp1.includes('~')
          ? 'A'
          : 'P';

    const voices: DhatuVoiceKey[] = [];
    if (kartariP !== null || kartariA !== null) voices.push('shuddha_kartari');
    if (karmaniP !== null || karmaniA !== null) voices.push('shuddha_karmani');
    if (nichKartariP !== null || nichKartariA !== null) voices.push('nich_kartari');
    if (nichKarmaniP !== null || nichKarmaniA !== null) voices.push('nich_karmani');
    if (yangA !== null || yangKrut !== null) voices.push('yang_karmani');
    if (yanglukP !== null || yanglukKrut !== null) voices.push('yangluk_kartari');
    if (yanglukA !== null) voices.push('yangluk_karmani');

    dhatuIndexItems.push({
      c: code,
      d: dSlp1,
      dn,
      a: aSlp1,
      an,
      g: gana,
      k: hasKrut,
      mw: lookupMwGloss(dn),
      pada,
      raw: dSlp1,
      voices,
    });

    const dBucket = dhatuBuckets[bucketIdx]!;
    if (kartariP !== null) dBucket.kartari[code] = kartariP;
    if (kartariA !== null) dBucket.kartariA[code] = kartariA;
    if (krutEntry !== null) dBucket.krut[code] = krutEntry;

    if (karmaniP !== null) karmaniBuckets[bucketIdx]!.p[code] = karmaniP;
    if (karmaniA !== null) karmaniBuckets[bucketIdx]!.a[code] = karmaniA;
    if (nichKartariP !== null) nichKartariBuckets[bucketIdx]!.p[code] = nichKartariP;
    if (nichKartariA !== null) nichKartariBuckets[bucketIdx]!.a[code] = nichKartariA;
    if (nichKarmaniP !== null) nichKarmaniBuckets[bucketIdx]!.p[code] = nichKarmaniP;
    if (nichKarmaniA !== null) nichKarmaniBuckets[bucketIdx]!.a[code] = nichKarmaniA;
    if (yangA !== null) yangBuckets[bucketIdx]!.a[code] = yangA;
    if (yangKrut !== null) yangBuckets[bucketIdx]!.krut[code] = yangKrut;
    if (yanglukP !== null) yanglukKartariBuckets[bucketIdx]!.p[code] = yanglukP;
    if (yanglukKrut !== null) yanglukKartariBuckets[bucketIdx]!.krut[code] = yanglukKrut;
    if (yanglukA !== null) yanglukKarmaniBuckets[bucketIdx]!.a[code] = yanglukA;

    const rawPrayogaMap = dhatuPrayogasRaw[code];
    if (rawPrayogaMap) {
      const pList: StudioDhatuPrayogaItem[] = [];
      for (const [formKey, occs] of Object.entries(rawPrayogaMap)) {
        if (!Array.isArray(occs)) continue;
        for (const occ of occs.slice(0, 3)) {
          if (typeof occ.text === 'string' && occ.text.trim().length > 0) {
            pList.push({
              formKey: nfc(formKey),
              book: nfc((occ.book ?? '').trim()),
              num: (occ.num ?? '').trim(),
              text: nfc(occ.text.trim()),
              ...(typeof occ.external === 'string' && occ.external.trim().length > 0
                ? { external: occ.external.trim() }
                : {}),
            });
          }
        }
      }
      if (pList.length > 0) {
        prayogaBuckets[bucketIdx]![code] = pList;
      }
    }
  }

  writeStudioShard(studioShards, 'dhatu-index.json', dhatuIndexItems);
  for (let b = 0; b < DHATU_BUCKET_COUNT; b += 1) {
    const typedPayload: StudioDhatuGanaShard = dhatuBuckets[b]!;
    writeStudioShard(studioShards, `dhatu-b${b}.json`, typedPayload);
    writeStudioShard(studioShards, `dhatu-karmani-b${b}.json`, karmaniBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-nich-kartari-b${b}.json`, nichKartariBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-nich-karmani-b${b}.json`, nichKarmaniBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-yang-b${b}.json`, yangBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-yangluk-kartari-b${b}.json`, yanglukKartariBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-yangluk-karmani-b${b}.json`, yanglukKarmaniBuckets[b] satisfies StudioDhatuVoiceShard);
    writeStudioShard(studioShards, `dhatu-prayogas-b${b}.json`, {
      items: prayogaBuckets[b]!,
    } satisfies StudioDhatuPrayogaShard);
  }

  // 4. Prakriya (4,863 derivation trees) -> prakriya-b0..b15.json
  const prakriyaByBucket: StudioPrakriyaEntry[][] = Array.from(
    { length: DEVANAGARI_BUCKET_COUNT },
    () => [],
  );
  let prakriyaCount = 0;
  for (const item of Object.values(prakriyaRaw)) {
    if (!item || typeof item.word !== 'string' || !Array.isArray(item.steps)) continue;
    const word = nfc(item.word.trim());
    const bucket = getDevanagariBucket(word);
    prakriyaByBucket[bucket]!.push({
      f: nfc(item.form.trim()),
      w: word,
      v: item.vibhakti,
      n: item.vachan,
      st: item.steps.map((st) => ({
        s: nfc(st.step),
        r: st.sutras,
      })),
    });
    prakriyaCount += 1;
  }
  for (let b = 0; b < DEVANAGARI_BUCKET_COUNT; b += 1) {
    const payload: StudioPrakriyaBucket = { items: prakriyaByBucket[b]! };
    writeStudioShard(studioShards, `prakriya-b${b}.json`, payload);
  }

  // 5. Padanta shards (b0..b31) + studio-reference.json (replacing 19 MB monolith)
  const padantaShardData: Array<{
    readonly tritiya: string[];
    readonly chaturthi: string[];
    readonly padanta: string[];
  }> = Array.from({ length: PADANTA_BUCKET_COUNT }, () => ({
    tritiya: [],
    chaturthi: [],
    padanta: [],
  }));

  for (const form of [...tritiyaForms].sort()) {
    padantaShardData[getPadantaBucket(form)]!.tritiya.push(form);
  }
  for (const form of [...chaturthiForms].sort()) {
    padantaShardData[getPadantaBucket(form)]!.chaturthi.push(form);
  }
  for (const form of [...padantaForms].sort()) {
    padantaShardData[getPadantaBucket(form)]!.padanta.push(form);
  }
  for (let b = 0; b < PADANTA_BUCKET_COUNT; b += 1) {
    writeStudioShard(studioShards, `padanta-b${b}.json`, padantaShardData[b]! satisfies PadantaBucketArtifact);
  }

  const referenceArtifact: StudioReferenceArtifact = {
    schema_version: PANINI_DATA_SCHEMA_VERSION,
    generated_at: generatedAt,
    kashika_notes: kashikaNotes,
    maheshvara_sutras: maheshvaraSutras,
    shiksha_rules: shikshaRules,
    vriddha_patha: vriddhaPatha,
  };
  writeStudioShard(studioShards, 'studio-reference.json', referenceArtifact);

  // 6. Shastra, Candrika & SK Course Shards
  const mbFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly adhikarana_id: number;
      readonly adhikarana_name: string;
      readonly chunk_id: number;
      readonly bhashya: string;
      readonly pradeep?: string;
      readonly uddyot?: string;
    }>;
  }>(path.join(DATA_DIR, 'mahabhashyam', '1.json'));
  const mbChunks: ReadonlyArray<StudioMahabhashyaChunk> = mbFile.data.map((m) => ({
    adhikarana_id: m.adhikarana_id,
    adhikarana_name: nfc(m.adhikarana_name),
    chunk_id: m.chunk_id,
    bhashya: nfc(m.bhashya),
    ...(m.pradeep ? { pradeep: nfc(m.pradeep) } : {}),
    ...(m.uddyot ? { uddyot: nfc(m.uddyot) } : {}),
  }));
  writeStudioShard(studioShards, 'shastra-mahabhashyam.json', mbChunks);

  const vpData = readJson<{ readonly data: ReadonlyArray<StudioVakyapadiyaItem> }>(
    path.join(DATA_DIR, 'vakyapadeeyam', 'data.json'),
  ).data;
  const vpSwopajna = readJson<{ readonly data: Readonly<Record<string, string>> }>(
    path.join(DATA_DIR, 'vakyapadeeyam', 'swopajna.json'),
  ).data;
  for (const kanda of ['1', '2', '3']) {
    const items = vpData
      .filter((it) => String(it.kanda) === kanda)
      .map((it) => ({
        ...it,
        samuddesh: nfc(it.samuddesh ?? ''),
        adhikaar: nfc(it.adhikaar ?? ''),
        text: nfc(it.text ?? ''),
        artha: nfc(it.artha ?? ''),
      }));
    const swMap: Record<string, string> = {};
    for (const it of items) {
      const swKey = `${it.kanda}.${it.id}`;
      const swText = vpSwopajna[swKey];
      if (typeof swText === 'string' && swText.trim().length > 0) {
        swMap[swKey] = nfc(swText.trim());
      }
    }
    const payload: StudioVakyapadiyaKandaShard = { kanda, items, swopajna: swMap };
    writeStudioShard(studioShards, `shastra-vakyapadeeyam-k${kanda}.json`, payload);
  }

  const bhushanaFile = readJson<{ readonly data: ReadonlyArray<StudioBhushanasaraItem> }>(
    path.join(DATA_DIR, 'bhushanasara', 'data.json'),
  );
  writeStudioShard(
    studioShards,
    'shastra-bhushanasara.json',
    bhushanaFile.data.map((b) => ({
      ...b,
      section: nfc(b.section),
      prelude: nfc(b.prelude),
      kaarika: nfc(b.kaarika),
      vyakhyaa: nfc(b.vyakhyaa),
    })),
  );

  const lingaFile = readJson<{ readonly data: ReadonlyArray<StudioLinganushasanaItem> }>(
    path.join(DATA_DIR, 'linganushasanam', 'data.json'),
  );
  writeStudioShard(
    studioShards,
    'shastra-linganushasanam.json',
    lingaFile.data.map((l) => ({
      ...l,
      adhikaar: nfc(l.adhikaar),
      sutra: nfc(l.sutra),
      sk: nfc(l.sk),
    })),
  );

  const upasargaClean: ReadonlyArray<StudioUpasargaGroup> = upasargaFile.data.map((grp) => ({
    num: grp.num,
    name: nfc(grp.name),
    data: grp.data.map((it) => ({
      dhatu: nfc((it.dhatu ?? '').trim()),
      artha: nfc((it.artha ?? '').trim()),
      ...(typeof it.baseindex === 'string' && it.baseindex.trim() ? { baseindex: it.baseindex.trim() } : {}),
      examples: (it.examples ?? []).slice(0, 6).map((ex) => nfc(ex)),
    })),
  }));
  const totalUpasargaEntries = upasargaClean.reduce((acc, g) => acc + g.data.length, 0);
  let runningUpasargaEntries = 0;
  let splitGrpIdx = Math.ceil(upasargaClean.length / 2);
  for (let i = 0; i < upasargaClean.length; i += 1) {
    runningUpasargaEntries += upasargaClean[i]!.data.length;
    if (runningUpasargaEntries >= totalUpasargaEntries / 2) {
      splitGrpIdx = i + 1;
      break;
    }
  }
  writeStudioShard(studioShards, 'candrika-upasarga-1.json', upasargaClean.slice(0, splitGrpIdx));
  writeStudioShard(studioShards, 'candrika-upasarga-2.json', upasargaClean.slice(splitGrpIdx));

  const akhyataFile = readJson<{ readonly data: ReadonlyArray<StudioAkhyataKanda> }>(
    path.join(DATA_DIR, 'kosha', 'akhyata_chandrika.json'),
  );
  writeStudioShard(studioShards, 'candrika-akhyata.json', akhyataFile.data);

  const skCourseRaw = readJson<{
    readonly data: ReadonlyArray<{
      readonly id: number;
      readonly name: string;
      readonly lessons: ReadonlyArray<{ readonly lessonid: number; readonly contents: string }>;
    }>;
  }>(path.join(DATA_DIR, 'courses', 'sk_with_bm.json'));
  const skCourseClean: ReadonlyArray<StudioSkPrakarana> = skCourseRaw.data.map((p) => ({
    id: p.id,
    name: nfc(p.name),
    lessons: p.lessons.map((l) => ({
      lessonid: l.lessonid,
      contents: nfc(l.contents),
    })),
  }));
  writeStudioShard(studioShards, 'course-sk-syllabus.json', skCourseClean);

  const skaRaw = readJson<{ readonly data: ReadonlyArray<StudioSkaEntry> }>(
    path.join(DATA_DIR, 'ska', 'data.json'),
  );
  const skaClean: ReadonlyArray<StudioSkaEntry> = skaRaw.data.map((s) => ({
    a: String(s.a),
    p: String(s.p),
    n: String(s.n),
    s: nfc(s.s),
    ind: s.ind,
  }));
  writeStudioShard(studioShards, 'course-ska-index.json', skaClean);

  const studioManifest: PaniniDataManifest = {
    schemaVersion: PANINI_DATA_SCHEMA_VERSION,
    generatedAt,
    counts: {
      sutras: sutraIndexItems.length,
      shabdas: shabdaIndexItems.length,
      dhatus: dhatuIndexItems.length,
      prakriyas: prakriyaCount,
      padantaForms: padantaForms.size,
      commentaries: Object.keys(commentariesByPada).length,
      prakaranas: skCourseClean.length,
    },
    shards: studioShards,
  };
  writeFileSync(STUDIO_MANIFEST_OUT, `${JSON.stringify(studioManifest, null, 2)}\n`, 'utf8');

  console.log(
    `[buildPaniniKnowledgeLink] CORE=${(coreBytes / 1024).toFixed(1)} KB (<400 KB) | PADANTA=${padantaForms.size} | STUDIO_SHARDS=${Object.keys(studioShards).length} | GATE: 1`,
  );
}

main();
