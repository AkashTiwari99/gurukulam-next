#!/usr/bin/env npx tsx
/**
 * Differential Rule-Engine Audit Harness (M5 / M6 Zero-Finetune Gate).
 *
 * Runs Gurukulam's PURE deterministic TypeScript engines (ZERO static runtime table fallback)
 * against read-only oracle reference datasets (`src/ashtadhyayi_data/` with graceful fallback
 * to `public/panini-data/shabda-forms.json` when raw data is absent) strictly as an external
 * TEST ORACLE — NEVER copied into runtime code!
 *
 * Evaluates:
 *   1. All 2,229 Dhātupāṭha roots (`laṭ` 3rd sg / प्रथमपुरुष एकवचन)
 *   2. All 1,983 roots × 11 Kṛdanta suffixes (`dhatuforms_krut.json`, strictly read-only)
 *   3. All 9,008 nominal stems with explicit `linga` across full 24-cell Subanta matrix
 *      (`src/ashtadhyayi_data/shabda/data2.json`, fallback to `public/panini-data/shabda-forms.json`)
 *   4. Sandhi gold competition set (14/14) & Liṭ verb probes (5/5)
 *
 * Outputs:
 *   artifacts/panini-audit/rule_engine_gap_report.json (only when `reportOutPath` is supplied)
 *
 * Exit code: 0 (report generated cleanly).
 */

import fs from 'node:fs';
import path from 'node:path';

import { CONSONANTS, decomposeDevanagari } from '../src/lib/grammar/devanagariPhonology';
import { synthesizeDhatuParadigm, type DhatuGanaCode } from '../src/lib/panini/paniniDhatuEngine';
import { synthesizeSandhi } from '../src/lib/panini/paniniSandhiSamasaEngine';
import { analyzeSanskritSentence } from '../src/lib/panini/paniniShabdabodhaEngine';
import {
  inferParadigmFromStem,
  synthesizeSubantaParadigm,
  type SubantaParadigmId,
} from '../src/lib/panini/paniniSubantaEngine';

const ROOT = path.resolve(__dirname, '..');
const DHATU_INDEX_PATH = path.join(ROOT, 'public', 'panini-data', 'dhatu-index.json');
const SHUDDHA_KARTARI_ORACLE = path.join(
  ROOT,
  'src',
  'ashtadhyayi_data',
  'dhatu',
  'dhatuforms_vidyut_shuddha_kartari.json',
);
const KRUT_ORACLE_PATH = path.join(ROOT, 'src', 'ashtadhyayi_data', 'dhatu', 'dhatuforms_krut.json');
const SHABDA_DATA2_ORACLE = path.join(ROOT, 'src', 'ashtadhyayi_data', 'shabda', 'data2.json');
const SHABDA_FORMS_FALLBACK = path.join(ROOT, 'public', 'panini-data', 'shabda-forms.json');
const REPORT_OUT = path.join(ROOT, 'artifacts', 'panini-audit', 'rule_engine_gap_report.json');

export interface AuditPaths {
  readonly dhatuIndexPath: string;
  readonly dhatuLatOraclePath: string;
  readonly krdantaOraclePath: string;
  readonly subantaPrimaryPath: string;
  readonly subantaFallbackPath: string;
  readonly reportOutPath?: string | null;
}

export type SubantaAuditTarget =
  | { readonly mode: 'AVYAYA_GUARD' }
  | { readonly mode: 'PARADIGM'; readonly paradigmId: SubantaParadigmId | undefined };

export interface OracleDhatuMeta {
  readonly c: string;
  readonly d?: string;
  readonly raw?: string;
  readonly dn: string;
  readonly g: string;
  readonly pada: 'P' | 'A' | 'U';
}

export interface Data2ShabdaEntry {
  readonly word?: string;
  readonly linga?: string;
  readonly forms?: string;
}

export interface FallbackShabdaEntry {
  readonly w?: string;
  readonly l?: string;
  readonly f?: string;
}

export interface GapSample {
  readonly id: string;
  readonly label: string;
  readonly expected: string;
  readonly predicted: string;
  readonly category: string;
}

export interface ClusterSummary {
  readonly cluster: string;
  readonly tested: number;
  readonly pass: number;
  readonly fail: number;
  readonly pct: number;
  readonly samples: ReadonlyArray<GapSample>;
}

export interface LakaraAuditStat {
  tested: number;
  pass: number;
  pct: number;
}

export interface DhatuAuditResult {
  readonly skipped: boolean;
  readonly testedRoots: number;
  readonly latPrathamaEkaExact: number;
  readonly latAccuracyPct: number;
  readonly byLakara: Record<string, LakaraAuditStat>;
  readonly byGana: Record<string, { tested: number; pass: number; pct: number }>;
  readonly topFailures: ReadonlyArray<GapSample>;
}

export interface KrdantaAuditResult {
  readonly skipped: boolean;
  readonly source: string;
  readonly totalOracleRoots: number;
  readonly testedRoots: number;
  readonly totalSlots: number;
  readonly testedPairs: number;
  readonly skippedSlots: number;
  readonly exactPass: number;
  readonly exactAccuracyPct: number;
  readonly byPratyaya: Record<string, { tested: number; pass: number; fail: number; pct: number }>;
  readonly byGana: Record<string, { tested: number; pass: number; fail: number; pct: number }>;
  readonly topFailureClusters: ReadonlyArray<ClusterSummary>;
  readonly failureClusters: ReadonlyArray<ClusterSummary>;
}

export interface SubantaLingaStat {
  tested: number;
  full24Pass: number;
  full24Pct: number;
  prathamaTested: number;
  prathamaPass: number;
  prathamaPct: number;
}

export interface SubantaAuditResult {
  readonly source: string;
  readonly fallbackUsed: boolean;
  readonly primaryMetric: string;
  readonly testedStems: number;
  readonly fullMatrix24Exact: number;
  readonly fullMatrix24AccuracyPct: number;
  readonly totalCells: number;
  readonly skippedCells: number;
  readonly cellExact: number;
  readonly cellAccuracyPct: number;
  readonly prathamaEkaTested: number;
  readonly prathamaEkaExact: number;
  readonly prathamaEkaAccuracyPct: number;
  readonly accuracyPct: number;
  readonly byLinga: Record<string, SubantaLingaStat>;
  readonly topFailureClusters: ReadonlyArray<ClusterSummary>;
  readonly failureClusters: ReadonlyArray<ClusterSummary>;
  readonly topFailures: ReadonlyArray<GapSample>;
}

export interface SandhiAuditResult {
  readonly tested: number;
  readonly passed: number;
  readonly accuracyPct: number;
  readonly failures: ReadonlyArray<GapSample>;
}

export interface VerbProbeAuditResult {
  readonly tested: number;
  readonly passed: number;
  readonly failures: ReadonlyArray<GapSample>;
}

export interface RuleEngineGapReport {
  readonly generatedAt: string;
  readonly methodology: string;
  readonly summary: {
    readonly dhatuLatExactPct: number;
    readonly dhatuSkipped: boolean;
    readonly krdantaExactPct: number;
    readonly krdantaSkipped: boolean;
    readonly subantaSource: string;
    readonly subantaFallbackUsed: boolean;
    readonly subanta24CellExactPct: number;
    readonly subantaCellExactPct: number;
    readonly subanta1_1ExactPct: number;
    readonly sandhiGoldPct: number;
    readonly litVerbTaggerPass: string;
  };
  readonly dhatu: DhatuAuditResult;
  readonly krdanta: KrdantaAuditResult;
  readonly subanta: SubantaAuditResult;
  readonly sandhi: SandhiAuditResult;
  readonly verbProbes: VerbProbeAuditResult;
}

const DEFAULT_PATHS: AuditPaths = {
  dhatuIndexPath: DHATU_INDEX_PATH,
  dhatuLatOraclePath: SHUDDHA_KARTARI_ORACLE,
  krdantaOraclePath: KRUT_ORACLE_PATH,
  subantaPrimaryPath: SHABDA_DATA2_ORACLE,
  subantaFallbackPath: SHABDA_FORMS_FALLBACK,
  reportOutPath: null,
};

const VALID_GANAS = new Set<DhatuGanaCode>([
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
]);

export const KRDANTA_COLUMNS = [
  'ल्युट्',
  'अनीयर्',
  'ण्वुल्',
  'तुमुन्',
  'तव्य',
  'तृच्',
  'क्त्वा',
  'ल्यप्',
  'क्तवतुँ',
  'क्त',
  'शतृँ',
] as const;

type KrdantaColumn = (typeof KRDANTA_COLUMNS)[number];

const KRDANTA_MATCHERS: Readonly<Record<KrdantaColumn, (label: string) => boolean>> = {
  'ल्युट्': (p) => p.startsWith('ल्युट्'),
  'अनीयर्': (p) => p.startsWith('अनीयर्'),
  'ण्वुल्': (p) => p.startsWith('ण्वुल्'),
  'तुमुन्': (p) => p.startsWith('तुमुन्'),
  'तव्य': (p) => p.startsWith('तव्य'),
  'तृच्': (p) => p.startsWith('तृच्'),
  'क्त्वा': (p) => p.startsWith('क्त्वा'),
  'ल्यप्': (p) => p.startsWith('ल्यप्'),
  'क्तवतुँ': (p) => p.startsWith('क्तवतु'),
  'क्त': (p) => p.startsWith('क्त ') || p === 'क्त',
  'शतृँ': (p) => p.startsWith('शतृ'),
};

export function cleanToken(s: string): string {
  return s.normalize('NFC').replace(/[\u200d\u200c]+/g, '').replace(/\s+/g, ' ').trim();
}

export function normalizeCell(s: string): string[] {
  return s
    .split(/[,/]/)
    .map(cleanToken)
    .filter((tok) => tok.length > 0 && tok !== '-');
}

export function normalizeSubantaCell(s: string): string[] {
  return s
    .split(/[,/\-]/)
    .map(cleanToken)
    .filter((tok) => tok.length > 0 && tok !== '-');
}

function pct(pass: number, total: number): number {
  return Number(((pass / Math.max(1, total)) * 100).toFixed(2));
}

function formatSourceLabel(targetPath: string): string {
  const rel = path.relative(ROOT, targetPath);
  return rel.startsWith('..') ? targetPath : rel;
}

export function stemEndingBucket(stem: string): string {
  const ph = decomposeDevanagari(stem);
  if (ph.length === 0) return '(empty)';
  const last = ph[ph.length - 1] ?? '';
  const prev = ph[ph.length - 2] ?? '';
  if (
    (last === 'न' && (prev === 'अ' || prev === 'इ')) ||
    (last === 'स' && (prev === 'अ' || prev === 'इ' || prev === 'उ')) ||
    ((last === 'त' || last === 'द') && prev === 'अ')
  ) {
    return `${prev}${last}्`;
  }
  if (CONSONANTS.has(last)) {
    return `${last}्`;
  }
  return last;
}

export function resolveParadigmForLinga(stem: string, linga: string): SubantaParadigmId | undefined {
  if (linga === 'A') return undefined;
  const inferred = inferParadigmFromStem(stem);
  if (linga === 'N') {
    if (inferred === 'sarva_p') return 'sarva_n';
    if (inferred === 'a_p') return 'a_n';
    if (inferred === 'i_p') return 'i_n';
    if (inferred === 'u_p') return 'u_n';
    if (inferred === 'an_p') return 'an_n';
    if (inferred === 'in_p') return 'in_n';
    if (inferred === 'matup_p') return 'matup_n';
    return inferred;
  }
  if (linga === 'S') {
    if (inferred === 'sarva_p') return 'sarva_s';
    if (inferred === 'i_p') return 'i_s';
    if (inferred === 'u_p') return 'u_s';
    if (inferred === 'r_p_pitri' || inferred === 'r_p_datri') return 'r_s_matri';
    return inferred;
  }
  if (inferred === 'ii_s') {
    if (/(धी|भी|श्री|ह्री|क्री)$/.test(stem)) return 'ii_p_iyan';
    return 'ii_p';
  }
  if (inferred === 'uu_s') return 'uu_p';
  if (inferred === 'as_n') return 'as_p';
  return inferred;
}

export function resolveSubantaAuditTarget(
  stem: string,
  linga: string,
  populatedCells: number,
): SubantaAuditTarget {
  if (linga === 'A') {
    if (populatedCells === 0) {
      return { mode: 'AVYAYA_GUARD' };
    }
    return { mode: 'PARADIGM', paradigmId: undefined };
  }
  return { mode: 'PARADIGM', paradigmId: resolveParadigmForLinga(stem, linga) };
}

interface MutableCluster {
  tested: number;
  pass: number;
  fail: number;
  samples: GapSample[];
}

function recordCluster(
  map: Map<string, MutableCluster>,
  key: string,
  ok: boolean,
  sample?: GapSample,
): void {
  const cur = map.get(key) ?? { tested: 0, pass: 0, fail: 0, samples: [] };
  cur.tested += 1;
  if (ok) {
    cur.pass += 1;
  } else {
    cur.fail += 1;
    if (sample && cur.samples.length < 3) cur.samples.push(sample);
  }
  map.set(key, cur);
}

function finalizeClusters(map: Map<string, MutableCluster>, limit?: number): ClusterSummary[] {
  const sorted = [...map.entries()]
    .map(([cluster, st]) => ({
      cluster,
      tested: st.tested,
      pass: st.pass,
      fail: st.fail,
      pct: pct(st.pass, st.tested),
      samples: st.samples,
    }))
    .filter((c) => c.fail > 0)
    .sort((a, b) => b.fail - a.fail || a.cluster.localeCompare(b.cluster));
  return typeof limit === 'number' ? sorted.slice(0, limit) : sorted;
}

export function auditDhatuEngine(
  paths?: Pick<AuditPaths, 'dhatuIndexPath' | 'dhatuLatOraclePath'>,
): DhatuAuditResult {
  const dhatuIndexPath = paths?.dhatuIndexPath ?? DEFAULT_PATHS.dhatuIndexPath;
  const dhatuLatOraclePath = paths?.dhatuLatOraclePath ?? DEFAULT_PATHS.dhatuLatOraclePath;

  if (!fs.existsSync(dhatuIndexPath) || !fs.existsSync(dhatuLatOraclePath)) {
    return {
      skipped: true,
      testedRoots: 0,
      latPrathamaEkaExact: 0,
      latAccuracyPct: 0,
      byLakara: {},
      byGana: {},
      topFailures: [],
    };
  }

  const index = JSON.parse(fs.readFileSync(dhatuIndexPath, 'utf-8')) as OracleDhatuMeta[];
  const oracle = JSON.parse(fs.readFileSync(dhatuLatOraclePath, 'utf-8')) as Record<
    string,
    Record<string, string>
  >;

  const auditedLakaras = ['lat', 'lit', 'lot', 'lang', 'lrut'] as const;
  const byLakara: Record<string, LakaraAuditStat> = {};
  for (const lak of auditedLakaras) {
    byLakara[lak] = { tested: 0, pass: 0, pct: 0 };
  }

  let testedRoots = 0;
  let passed = 0;
  const byGana: Record<string, { tested: number; pass: number; pct: number }> = {};
  const failures: GapSample[] = [];

  for (const meta of index) {
    const gana = meta.g as DhatuGanaCode;
    if (!VALID_GANAS.has(gana)) continue;
    const oEntry = oracle[meta.c];
    if (!oEntry) continue;
    const pada: 'P' | 'A' = oEntry.plat ? 'P' : 'A';
    const rawCells = pada === 'P' ? oEntry.plat : oEntry.alat;
    if (!rawCells) continue;
    const expectedList = normalizeCell(rawCells.split(';')[0] ?? '');
    if (expectedList.length === 0) continue;

    testedRoots += 1;
    byGana[gana] = byGana[gana] ?? { tested: 0, pass: 0, pct: 0 };
    byGana[gana].tested += 1;

    try {
      const synth = synthesizeDhatuParadigm(meta.dn, gana, pada, 'kartari', {
        rawAupadeshika: meta.d ?? meta.raw,
        dhatuCode: meta.c,
      });
      const prefix = pada === 'P' ? 'p' : 'a';
      for (const lak of auditedLakaras) {
        const rawLak = oEntry[`${prefix}${lak}`];
        if (!rawLak) continue;
        const expLak = normalizeCell(rawLak.split(';')[0] ?? '');
        if (expLak.length === 0) continue;
        byLakara[lak]!.tested += 1;
        const lakTable =
          synth.lakaras.find((l) => l.id === lak) ??
          synth.extendedLakaras?.find((l) => l.id === lak);
        const predLak = lakTable?.rows?.[0]?.[0]?.surface?.trim() ?? '';
        const predLakVariants = normalizeCell(predLak);
        if (predLakVariants.some((p) => expLak.includes(p))) {
          byLakara[lak]!.pass += 1;
        }
      }
      const latBlock = synth.lakaras.find((l) => l.id === 'lat');
      const pred = latBlock?.rows?.[0]?.[0]?.surface?.trim() ?? '';
      const predVariants = normalizeCell(pred);
      const isMatch = predVariants.some((p) => expectedList.includes(p));
      if (isMatch) {
        passed += 1;
        byGana[gana].pass += 1;
      } else if (failures.length < 30) {
        failures.push({
          id: meta.c,
          label: `${meta.dn} (gana ${gana}, ${pada})`,
          expected: expectedList.join(' / '),
          predicted: pred || '(empty)',
          category: `DHATU_LAT_G${gana}`,
        });
      }
    } catch (err) {
      if (failures.length < 30) {
        failures.push({
          id: meta.c,
          label: `${meta.dn} (gana ${gana}, ${pada})`,
          expected: expectedList.join(' / '),
          predicted: `ERROR: ${err instanceof Error ? err.message : String(err)}`,
          category: `DHATU_CRASH_G${gana}`,
        });
      }
    }
  }

  for (const lak of auditedLakaras) {
    byLakara[lak]!.pct = pct(byLakara[lak]!.pass, byLakara[lak]!.tested);
  }
  for (const g of Object.keys(byGana)) {
    byGana[g]!.pct = pct(byGana[g]!.pass, byGana[g]!.tested);
  }

  return {
    skipped: false,
    testedRoots,
    latPrathamaEkaExact: passed,
    latAccuracyPct: pct(passed, testedRoots),
    byLakara,
    byGana,
    topFailures: failures,
  };
}

export function auditKrdantaEngine(
  paths?: Pick<AuditPaths, 'dhatuIndexPath' | 'dhatuLatOraclePath' | 'krdantaOraclePath'>,
): KrdantaAuditResult {
  const dhatuIndexPath = paths?.dhatuIndexPath ?? DEFAULT_PATHS.dhatuIndexPath;
  const dhatuLatOraclePath = paths?.dhatuLatOraclePath ?? DEFAULT_PATHS.dhatuLatOraclePath;
  const krdantaOraclePath = paths?.krdantaOraclePath ?? DEFAULT_PATHS.krdantaOraclePath;

  if (!fs.existsSync(dhatuIndexPath) || !fs.existsSync(krdantaOraclePath)) {
    return {
      skipped: true,
      source: `skipped (${formatSourceLabel(krdantaOraclePath)} absent)`,
      totalOracleRoots: 0,
      testedRoots: 0,
      totalSlots: 0,
      testedPairs: 0,
      skippedSlots: 0,
      exactPass: 0,
      exactAccuracyPct: 0,
      byPratyaya: {},
      byGana: {},
      topFailureClusters: [],
      failureClusters: [],
    };
  }

  const index = JSON.parse(fs.readFileSync(dhatuIndexPath, 'utf-8')) as OracleDhatuMeta[];
  const metaByCode = new Map<string, OracleDhatuMeta>(index.map((m) => [m.c, m]));
  const shuddhaOracle = fs.existsSync(dhatuLatOraclePath)
    ? (JSON.parse(fs.readFileSync(dhatuLatOraclePath, 'utf-8')) as Record<
        string,
        Record<string, string>
      >)
    : {};
  const krutOracle = JSON.parse(fs.readFileSync(krdantaOraclePath, 'utf-8')) as Record<
    string,
    Record<string, string>
  >;

  const sortedEntries = Object.entries(krutOracle).sort(([a], [b]) => a.localeCompare(b));
  const totalOracleRoots = sortedEntries.length;
  const totalSlots = totalOracleRoots * KRDANTA_COLUMNS.length;

  let testedRoots = 0;
  let testedPairs = 0;
  let skippedSlots = 0;
  let exactPass = 0;
  const byPratyaya: Record<string, { tested: number; pass: number; fail: number; pct: number }> = {};
  for (const col of KRDANTA_COLUMNS) {
    byPratyaya[col] = { tested: 0, pass: 0, fail: 0, pct: 0 };
  }
  const byGana: Record<string, { tested: number; pass: number; fail: number; pct: number }> = {};
  const clusterMap = new Map<string, MutableCluster>();

  for (const [code, oracleRow] of sortedEntries) {
    const meta = metaByCode.get(code);
    const gana = meta?.g as DhatuGanaCode | undefined;
    if (!meta || !gana || !VALID_GANAS.has(gana)) {
      skippedSlots += KRDANTA_COLUMNS.length;
      continue;
    }

    const expectedByCol = new Map<KrdantaColumn, string[]>();
    for (const col of KRDANTA_COLUMNS) {
      const expectedList = normalizeCell(oracleRow[col] ?? '');
      if (expectedList.length === 0) {
        skippedSlots += 1;
      } else {
        expectedByCol.set(col, expectedList);
      }
    }

    if (expectedByCol.size === 0) {
      continue;
    }

    testedRoots += 1;
    const oEntry = shuddhaOracle[code];
    const pada: 'P' | 'A' = oEntry?.plat ? 'P' : oEntry?.alat ? 'A' : meta.pada === 'A' ? 'A' : 'P';
    const ganaBucket = (byGana[gana] ??= { tested: 0, pass: 0, fail: 0, pct: 0 });

    let allKrdantas: ReadonlyArray<{ pratyaya: string; form: string }> = [];
    let synthError: string | null = null;
    try {
      const synth = synthesizeDhatuParadigm(meta.dn, gana, pada, 'kartari', {
        rawAupadeshika: meta.d ?? meta.raw,
        dhatuCode: meta.c,
      });
      allKrdantas = [...synth.krdantas, ...(synth.extendedKrdantas ?? [])];
    } catch (err) {
      synthError = err instanceof Error ? err.message : String(err);
    }

    for (const [col, expectedList] of expectedByCol.entries()) {
      testedPairs += 1;
      const pratyayaBucket = byPratyaya[col]!;
      pratyayaBucket.tested += 1;
      ganaBucket.tested += 1;

      const clusterKey = `${col}:G${gana}`;
      if (synthError !== null) {
        pratyayaBucket.fail += 1;
        ganaBucket.fail += 1;
        recordCluster(clusterMap, clusterKey, false, {
          id: code,
          label: `${meta.dn} (G${gana}, ${pada})`,
          expected: expectedList.join(' / '),
          predicted: `ERROR: ${synthError}`,
          category: clusterKey,
        });
        continue;
      }

      const matchItem = allKrdantas.find((k) => KRDANTA_MATCHERS[col](k.pratyaya));
      const predRaw = matchItem?.form ?? '';
      const predVariants = normalizeCell(predRaw);
      const ok = predVariants.length > 0 && predVariants.some((p) => expectedList.includes(p));

      if (ok) {
        exactPass += 1;
        pratyayaBucket.pass += 1;
        ganaBucket.pass += 1;
        recordCluster(clusterMap, clusterKey, true);
      } else {
        pratyayaBucket.fail += 1;
        ganaBucket.fail += 1;
        recordCluster(clusterMap, clusterKey, false, {
          id: code,
          label: `${meta.dn} (G${gana}, ${pada})`,
          expected: expectedList.join(' / '),
          predicted: predRaw || '(missing)',
          category: clusterKey,
        });
      }
    }
  }

  for (const col of KRDANTA_COLUMNS) {
    const b = byPratyaya[col]!;
    b.pct = pct(b.pass, b.tested);
  }
  for (const g of Object.keys(byGana)) {
    const b = byGana[g]!;
    b.pct = pct(b.pass, b.tested);
  }

  const failureClusters = finalizeClusters(clusterMap);
  return {
    skipped: false,
    source: formatSourceLabel(krdantaOraclePath),
    totalOracleRoots,
    testedRoots,
    totalSlots,
    testedPairs,
    skippedSlots,
    exactPass,
    exactAccuracyPct: pct(exactPass, testedPairs),
    byPratyaya,
    byGana,
    topFailureClusters: failureClusters.slice(0, 10),
    failureClusters,
  };
}

interface NormalizedSubantaRow {
  readonly stem: string;
  readonly linga: string;
  readonly formsRaw: string;
}

function evaluateSubantaEntries(
  rows: ReadonlyArray<NormalizedSubantaRow>,
  source: string,
  fallbackUsed: boolean,
): SubantaAuditResult {
  let testedStems = 0;
  let fullMatrix24Exact = 0;
  let totalCells = 0;
  let skippedCells = 0;
  let cellExact = 0;
  let prathamaEkaTested = 0;
  let prathamaEkaExact = 0;
  const byLinga: Record<string, SubantaLingaStat> = {};
  const clusterMap = new Map<string, MutableCluster>();
  const failures: GapSample[] = [];

  for (const row of rows) {
    const stem = row.stem.normalize('NFC').trim();
    const linga = row.linga.trim() || 'P';
    const formsRaw = row.formsRaw;
    if (!stem) continue;
    const oracleCells = formsRaw.split(';');
    if (oracleCells.length !== 24) continue;

    testedStems += 1;
    const lingaStat: SubantaLingaStat = byLinga[linga] ?? {
      tested: 0,
      full24Pass: 0,
      full24Pct: 0,
      prathamaTested: 0,
      prathamaPass: 0,
      prathamaPct: 0,
    };
    lingaStat.tested += 1;
    byLinga[linga] = lingaStat;

    const expCells = oracleCells.map((cell) => normalizeSubantaCell(cell));
    const populatedCells = expCells.filter((vars) => vars.length > 0).length;
    const ending = stemEndingBucket(stem);
    const clusterKey = `${linga}:${ending}`;
    const target = resolveSubantaAuditTarget(stem, linga, populatedCells);

    if (target.mode === 'AVYAYA_GUARD') {
      skippedCells += 24;
      let blockedByAvyayaGuard = false;
      let actualOutcome = 'NO_ERROR';
      try {
        const synth = synthesizeSubantaParadigm(stem, undefined, { baseKind: 'AVYAYA' });
        actualOutcome = synth.cells[0]?.surface ?? 'SYNTHESIZED_WITHOUT_GUARD';
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isAvyayaGuardError =
          msg.includes('AVYAYA_BLOCKS_INFLECTION') ||
          (msg.includes('[CATEGORY_BOUNDARY]') && msg.includes('AVYAYA'));
        if (isAvyayaGuardError) {
          blockedByAvyayaGuard = true;
        } else {
          actualOutcome = `ERROR: ${msg}`;
        }
      }

      if (blockedByAvyayaGuard) {
        fullMatrix24Exact += 1;
        lingaStat.full24Pass += 1;
        recordCluster(clusterMap, clusterKey, true);
      } else {
        const sample: GapSample = {
          id: `${stem}:${linga}`,
          label: `${stem} (${linga}, AVYAYA_GUARD)`,
          expected: 'AVYAYA_BLOCKS_INFLECTION',
          predicted: actualOutcome,
          category: clusterKey,
        };
        recordCluster(clusterMap, clusterKey, false, sample);
        if (failures.length < 25) failures.push(sample);
      }
      continue;
    }

    let predCells: ReadonlyArray<string> = [];
    let synthError: string | null = null;
    try {
      const synth = synthesizeSubantaParadigm(stem, target.paradigmId);
      predCells = synth.cells.map((c) => c.surface);
    } catch (err) {
      synthError = err instanceof Error ? err.message : String(err);
    }

    if (synthError !== null || predCells.length !== 24) {
      totalCells += populatedCells;
      skippedCells += 24 - populatedCells;
      if ((expCells[0]?.length ?? 0) > 0) {
        prathamaEkaTested += 1;
        lingaStat.prathamaTested += 1;
      }
      const firstPopulated = expCells.find((vars) => vars.length > 0) ?? [];
      const sample: GapSample = {
        id: `${stem}:${linga}`,
        label: `${stem} (${linga}, ${target.paradigmId ?? 'default'})`,
        expected: firstPopulated.join(' / '),
        predicted: synthError ? `ERROR: ${synthError}` : `(len=${predCells.length})`,
        category: clusterKey,
      };
      recordCluster(clusterMap, clusterKey, false, sample);
      if (failures.length < 25) failures.push(sample);
      continue;
    }

    let matchedCells = 0;
    let firstMismatch: { idx: number; expected: string; predicted: string } | null = null;

    for (let i = 0; i < 24; i += 1) {
      const expVars = expCells[i] ?? [];
      if (expVars.length === 0) {
        skippedCells += 1;
        continue;
      }

      totalCells += 1;
      const predVars = normalizeSubantaCell(predCells[i] ?? '');
      const ok = predVars.some((p) => expVars.includes(p));

      if (i === 0) {
        prathamaEkaTested += 1;
        lingaStat.prathamaTested += 1;
      }

      if (ok) {
        cellExact += 1;
        matchedCells += 1;
        if (i === 0) {
          prathamaEkaExact += 1;
          lingaStat.prathamaPass += 1;
        }
      } else if (firstMismatch === null) {
        firstMismatch = {
          idx: i,
          expected: expVars.join(' / '),
          predicted: predCells[i] ?? '(empty)',
        };
      }
    }

    const fullOk = populatedCells > 0 && matchedCells === populatedCells;
    if (fullOk) {
      fullMatrix24Exact += 1;
      lingaStat.full24Pass += 1;
      recordCluster(clusterMap, clusterKey, true);
    } else {
      const sample: GapSample = {
        id: `${stem}:${linga}`,
        label: `${stem} (${linga}, ${target.paradigmId ?? 'default'}, ${matchedCells}/${populatedCells} cells)`,
        expected: `cell[${firstMismatch?.idx ?? 0}]=${firstMismatch?.expected ?? ''}`,
        predicted: `cell[${firstMismatch?.idx ?? 0}]=${firstMismatch?.predicted ?? ''}`,
        category: clusterKey,
      };
      recordCluster(clusterMap, clusterKey, false, sample);
      if (failures.length < 25) failures.push(sample);
    }
  }

  for (const l of Object.keys(byLinga)) {
    const s = byLinga[l]!;
    s.full24Pct = pct(s.full24Pass, s.tested);
    s.prathamaPct = pct(s.prathamaPass, s.prathamaTested);
  }

  const fullMatrix24AccuracyPct = pct(fullMatrix24Exact, testedStems);
  const failureClusters = finalizeClusters(clusterMap);
  return {
    source,
    fallbackUsed,
    primaryMetric: 'full_24_cell_matrix',
    testedStems,
    fullMatrix24Exact,
    fullMatrix24AccuracyPct,
    totalCells,
    skippedCells,
    cellExact,
    cellAccuracyPct: pct(cellExact, totalCells),
    prathamaEkaTested,
    prathamaEkaExact,
    prathamaEkaAccuracyPct: pct(prathamaEkaExact, prathamaEkaTested),
    accuracyPct: fullMatrix24AccuracyPct,
    byLinga,
    topFailureClusters: failureClusters.slice(0, 10),
    failureClusters,
    topFailures: failures,
  };
}

export function auditSubantaEngine(
  paths?: Pick<AuditPaths, 'subantaPrimaryPath' | 'subantaFallbackPath'>,
): SubantaAuditResult {
  const subantaPrimaryPath = paths?.subantaPrimaryPath ?? DEFAULT_PATHS.subantaPrimaryPath;
  const subantaFallbackPath = paths?.subantaFallbackPath ?? DEFAULT_PATHS.subantaFallbackPath;

  if (fs.existsSync(subantaPrimaryPath)) {
    const raw = JSON.parse(fs.readFileSync(subantaPrimaryPath, 'utf-8')) as {
      data?: Data2ShabdaEntry[];
    };
    const rows: NormalizedSubantaRow[] = (raw.data ?? []).map((item) => ({
      stem: item.word ?? '',
      linga: item.linga ?? 'P',
      formsRaw: item.forms ?? '',
    }));
    return evaluateSubantaEntries(rows, formatSourceLabel(subantaPrimaryPath), false);
  }

  if (fs.existsSync(subantaFallbackPath)) {
    const raw = JSON.parse(fs.readFileSync(subantaFallbackPath, 'utf-8')) as {
      stems?: FallbackShabdaEntry[];
    };
    const rows: NormalizedSubantaRow[] = (raw.stems ?? []).map((item) => ({
      stem: item.w ?? '',
      linga: item.l ?? 'P',
      formsRaw: item.f ?? '',
    }));
    return evaluateSubantaEntries(rows, formatSourceLabel(subantaFallbackPath), true);
  }

  return {
    source: 'none',
    fallbackUsed: false,
    primaryMetric: 'full_24_cell_matrix',
    testedStems: 0,
    fullMatrix24Exact: 0,
    fullMatrix24AccuracyPct: 0,
    totalCells: 0,
    skippedCells: 0,
    cellExact: 0,
    cellAccuracyPct: 0,
    prathamaEkaTested: 0,
    prathamaEkaExact: 0,
    prathamaEkaAccuracyPct: 0,
    accuracyPct: 0,
    byLinga: {},
    topFailureClusters: [],
    failureClusters: [],
    topFailures: [],
  };
}

export function auditSandhiGoldSet(): SandhiAuditResult {
  const gold: ReadonlyArray<[string, string, string, string, boolean]> = [
    ['यदि', 'अपि', 'यद्यपि', '6.1.77', false],
    ['विद्या', 'आलयः', 'विद्यालयः', '6.1.101', false],
    ['रमा', 'ईशः', 'रमेशः', '6.1.87', false],
    ['महा', 'ऋषिः', 'महर्षिः', '6.1.87', false],
    ['सदा', 'एव', 'सदैव', '6.1.88', false],
    ['ने', 'अनम्', 'नयनम्', '6.1.78', true],
    ['पो', 'अकः', 'पवकः', '6.1.78', true],
    ['पौ', 'अकः', 'पावकः', '6.1.78', true],
    ['हरे', 'अव', 'हरेऽव', '6.1.109', false],
    ['सत्', 'आनन्दः', 'सदानन्दः', '8.2.39', false],
    ['वाक्', 'ईशः', 'वागीशः', '8.2.39', false],
    ['सत्', 'चित्', 'सच्चित्', '8.4.40', false],
    ['नमः', 'ते', 'नमस्ते', '8.3.34', false],
    ['हरिः', 'शेते', 'हरिश्शेते', '8.3.34/8.4.40', false],
  ];
  let passed = 0;
  const failures: GapSample[] = [];
  for (const [w1, w2, expected, sutra, internal] of gold) {
    const out = synthesizeSandhi(w1, w2, internal ? { internalSamasa: true } : undefined);
    if (out.joined.normalize('NFC').trim() === expected) {
      passed += 1;
    } else {
      failures.push({
        id: sutra,
        label: `${w1} + ${w2}${internal ? ' (internal)' : ' (padanta)'}`,
        expected,
        predicted: out.joined,
        category: 'SANDHI_GOLD',
      });
    }
  }
  return {
    tested: gold.length,
    passed,
    accuracyPct: pct(passed, gold.length),
    failures,
  };
}

export function auditVerbTaggerProbes(): VerbProbeAuditResult {
  const probes: ReadonlyArray<[string, string]> = [
    ['नारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम्', 'परिपप्रच्छ'],
    ['रामः वनं जगाम', 'जगाम'],
    ['दशरथः उवाच', 'उवाच'],
    ['रामो राजा बभूव', 'बभूव'],
    ['हनुमान् सीतां ददर्श', 'ददर्श'],
  ];
  let passed = 0;
  const failures: GapSample[] = [];
  for (const [sent, expectedVerb] of probes) {
    const res = analyzeSanskritSentence(sent);
    const hit = res.words.find((w) => w.surface === expectedVerb);
    if (hit && hit.pos === 'TIN') {
      passed += 1;
    } else {
      failures.push({
        id: expectedVerb,
        label: sent,
        expected: 'TIN (KRIYA)',
        predicted: hit ? `${hit.pos} (${hit.karakaRole})` : 'NOT_FOUND',
        category: 'SHABDABODHA_LIT_VERB',
      });
    }
  }
  return { tested: probes.length, passed, failures };
}

export function runAudit(paths?: Partial<AuditPaths>): RuleEngineGapReport {
  const resolved: AuditPaths = {
    dhatuIndexPath: paths?.dhatuIndexPath ?? DEFAULT_PATHS.dhatuIndexPath,
    dhatuLatOraclePath: paths?.dhatuLatOraclePath ?? DEFAULT_PATHS.dhatuLatOraclePath,
    krdantaOraclePath: paths?.krdantaOraclePath ?? DEFAULT_PATHS.krdantaOraclePath,
    subantaPrimaryPath: paths?.subantaPrimaryPath ?? DEFAULT_PATHS.subantaPrimaryPath,
    subantaFallbackPath: paths?.subantaFallbackPath ?? DEFAULT_PATHS.subantaFallbackPath,
    reportOutPath: paths?.reportOutPath ?? null,
  };

  const dhatu = auditDhatuEngine(resolved);
  const krdanta = auditKrdantaEngine(resolved);
  const subanta = auditSubantaEngine(resolved);
  const sandhi = auditSandhiGoldSet();
  const verbProbes = auditVerbTaggerProbes();

  const report: RuleEngineGapReport = {
    generatedAt: new Date().toISOString(),
    methodology:
      'Pure deterministic TS rule-engine differential evaluation against read-only oracle benchmarks (ZERO runtime table fallback)',
    summary: {
      dhatuLatExactPct: dhatu.latAccuracyPct,
      dhatuSkipped: dhatu.skipped,
      krdantaExactPct: krdanta.exactAccuracyPct,
      krdantaSkipped: krdanta.skipped,
      subantaSource: subanta.source,
      subantaFallbackUsed: subanta.fallbackUsed,
      subanta24CellExactPct: subanta.fullMatrix24AccuracyPct,
      subantaCellExactPct: subanta.cellAccuracyPct,
      subanta1_1ExactPct: subanta.prathamaEkaAccuracyPct,
      sandhiGoldPct: sandhi.accuracyPct,
      litVerbTaggerPass: `${verbProbes.passed}/${verbProbes.tested}`,
    },
    dhatu,
    krdanta,
    subanta,
    sandhi,
    verbProbes,
  };

  if (typeof resolved.reportOutPath === 'string' && resolved.reportOutPath.trim().length > 0) {
    fs.mkdirSync(path.dirname(resolved.reportOutPath), { recursive: true });
    fs.writeFileSync(resolved.reportOutPath, JSON.stringify(report, null, 2), 'utf-8');
  }

  return report;
}

function main(): void {
  const report = runAudit({ reportOutPath: REPORT_OUT });
  const { dhatu, krdanta, subanta, sandhi, verbProbes } = report;

  console.log('[auditPaniniEngines] REPORT WRITTEN ->', path.relative(ROOT, REPORT_OUT));
  if (dhatu.skipped) {
    console.log('  Dhatu lat (3rd sg): skipped (src/ashtadhyayi_data/dhatu/dhatuforms_vidyut_shuddha_kartari.json absent)');
  } else {
    console.log('  Dhatu lat (3rd sg):', `${dhatu.latPrathamaEkaExact}/${dhatu.testedRoots} (${dhatu.latAccuracyPct}%)`);
    const lakSummary = Object.entries(dhatu.byLakara)
      .map(([k, v]) => `${k}=${v.pass}/${v.tested} (${v.pct}%)`)
      .join(' | ');
    if (lakSummary) console.log('  Dhatu multi-lakara:', lakSummary);
  }
  if (krdanta.skipped) {
    console.log('  Krdanta (11 cols): ', krdanta.source);
  } else {
    console.log(
      `  Krdanta (11 cols):  ${krdanta.exactPass}/${krdanta.testedPairs} (${krdanta.exactAccuracyPct}%) across ${krdanta.testedRoots}/${krdanta.totalOracleRoots} roots (slots=${krdanta.testedPairs}+${krdanta.skippedSlots} skipped=${krdanta.totalSlots})`,
    );
    console.log('  Top 10 Krdanta Failure Clusters (pratyaya:gana):');
    for (const c of krdanta.topFailureClusters) {
      const s = c.samples[0];
      const ex = s ? ` | e.g. ${s.label}: exp=${s.expected} got=${s.predicted}` : '';
      console.log(`    - ${c.cluster.padEnd(14)} fail=${c.fail}/${c.tested} (${c.pct}% pass)${ex}`);
    }
  }
  console.log(
    `  Subanta (${subanta.source}${subanta.fallbackUsed ? ' [fallback]' : ''}): 24-cell=${subanta.fullMatrix24Exact}/${subanta.testedStems} (${subanta.fullMatrix24AccuracyPct}%) | cells=${subanta.cellExact}/${subanta.totalCells} (${subanta.cellAccuracyPct}%) | 1.1=${subanta.prathamaEkaExact}/${subanta.prathamaEkaTested} (${subanta.prathamaEkaAccuracyPct}%)`,
  );
  if (subanta.topFailureClusters.length > 0) {
    console.log('  Top 10 Subanta Failure Clusters (linga:ending):');
    for (const c of subanta.topFailureClusters) {
      const s = c.samples[0];
      const ex = s ? ` | e.g. ${s.label}: exp=${s.expected} got=${s.predicted}` : '';
      console.log(`    - ${c.cluster.padEnd(10)} fail=${c.fail}/${c.tested} (${c.pct}% pass)${ex}`);
    }
  }
  console.log('  Sandhi gold set:   ', `${sandhi.passed}/${sandhi.tested} (${sandhi.accuracyPct}%)`);
  console.log('  Lit verb probes:   ', `${verbProbes.passed}/${verbProbes.tested}`);
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]).endsWith('auditPaniniEngines.ts');

if (isDirectExecution) {
  main();
}
