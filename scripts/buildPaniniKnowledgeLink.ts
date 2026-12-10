import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type {
  MaheshvaraSutraRecord,
  PaniniKnowledgeCoreArtifact,
  PaniniKnowledgeExtendedArtifact,
  ShikshaRuleRecord,
  SutraKnowledgeEntry,
  SutraPrayogaItem,
} from '../src/lib/panini/paniniTypes';

const REPO_ROOT = process.cwd();
const DATA_DIR = path.join(REPO_ROOT, 'src', 'ashtadhyayi_data');
const CORE_OUT = path.join(REPO_ROOT, 'src', 'lib', 'panini', 'generated', 'paniniKnowledgeCore.json');
const CORE_TS_OUT = path.join(REPO_ROOT, 'src', 'lib', 'panini', 'generated', 'paniniKnowledgeCore.ts');
const EXTENDED_OUT = path.join(REPO_ROOT, 'public', 'panini-knowledge-extended.json');
const CORE_MAX_BYTES = 400 * 1024;

interface ShabdaEntry {
  readonly word: string;
  readonly forms: string;
  readonly linga: string;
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
    if (existsSync(CORE_OUT) && existsSync(CORE_TS_OUT) && existsSync(EXTENDED_OUT)) {
      console.log(
        '[buildPaniniKnowledgeLink] Raw dataset absent; using committed artifacts | GATE: 1',
      );
      return;
    }
    throw new Error(`Missing required dataset directory: ${DATA_DIR}`);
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

  const dhatuKartari = readJson<Readonly<Record<string, Readonly<Record<string, string>>>>>(
    path.join(DATA_DIR, 'dhatu', 'dhatuforms_vidyut_shuddha_kartari.json'),
  );
  for (const lakaraMap of Object.values(dhatuKartari)) {
    for (const semiForms of Object.values(lakaraMap)) {
      for (const cell of semiForms.split(';')) {
        for (const v of splitCellVariants(cell)) {
          if (isPureDevanagariWord(v)) padantaForms.add(v);
        }
      }
    }
  }

  const upasargaFile = readJson<{
    readonly data: ReadonlyArray<{
      readonly data: ReadonlyArray<{
        readonly dhatu?: string;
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
      readonly artha: string;
    }>;
  }>(path.join(DATA_DIR, 'shiksha', 'data.json'));

  const shikshaRules: ReadonlyArray<ShikshaRuleRecord> = shikshaFile.data.map((d) => ({
    id: String(d.id),
    text: nfc(d.text.trim()),
    artha: nfc(d.artha.trim()),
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

  const extended: PaniniKnowledgeExtendedArtifact = {
    schema_version: '1.0.0',
    generated_at: generatedAt,
    tritiya_forms: [...tritiyaForms].sort(),
    chaturthi_forms: [...chaturthiForms].sort(),
    padanta_forms: [...padantaForms].sort(),
    kashika_notes: kashikaNotes,
    maheshvara_sutras: maheshvaraSutras,
    shiksha_rules: shikshaRules,
  };

  mkdirSync(path.dirname(CORE_OUT), { recursive: true });
  mkdirSync(path.dirname(EXTENDED_OUT), { recursive: true });
  writeFileSync(CORE_OUT, coreJson, 'utf8');
  writeFileSync(
    CORE_TS_OUT,
    `/* eslint-disable */\n// Auto-generated by scripts/buildPaniniKnowledgeLink.ts\nimport type { PaniniKnowledgeCoreArtifact } from '../paniniTypes';\n\nconst paniniKnowledgeCore: PaniniKnowledgeCoreArtifact = ${coreJson};\n\nexport default paniniKnowledgeCore;\n`,
    'utf8',
  );
  writeFileSync(EXTENDED_OUT, `${JSON.stringify(extended, null, 2)}\n`, 'utf8');

  console.log(
    `[buildPaniniKnowledgeLink] CORE=${(coreBytes / 1024).toFixed(1)} KB (<400 KB) | GATE: 1`,
  );
}

main();
