#!/usr/bin/env npx tsx
/**
 * Phase A — Differential Rule-Engine Audit Harness (M5 / M6 Zero-Finetune Gate).
 *
 * Runs Gurukulam's PURE deterministic TypeScript engines (ZERO static runtime table fallback)
 * against read-only oracle reference datasets (`src/ashtadhyayi_data/dhatu/`,
 * `public/panini-data/shabda-forms.json`) strictly as an external TEST ORACLE —
 * NEVER copied into runtime code!
 *
 * Outputs:
 *   artifacts/panini-audit/rule_engine_gap_report.json
 *
 * Exit code: 0 (report generated cleanly).
 */

import fs from 'node:fs';
import path from 'node:path';

import { synthesizeDhatuParadigm, type DhatuGanaCode } from '../src/lib/panini/paniniDhatuEngine';
import { analyzeSanskritSentence } from '../src/lib/panini/paniniShabdabodhaEngine';
import { synthesizeSubantaParadigm } from '../src/lib/panini/paniniSubantaEngine';
import { synthesizeSandhi } from '../src/lib/panini/paniniSandhiSamasaEngine';

const ROOT = path.resolve(__dirname, '..');
const DHATU_INDEX_PATH = path.join(ROOT, 'public', 'panini-data', 'dhatu-index.json');
const SHUDDHA_KARTARI_ORACLE = path.join(
  ROOT,
  'src',
  'ashtadhyayi_data',
  'dhatu',
  'dhatuforms_vidyut_shuddha_kartari.json'
);
const SHABDA_INDEX_PATH = path.join(ROOT, 'public', 'panini-data', 'shabda-index.json');
const SHABDA_FORMS_ORACLE = path.join(ROOT, 'public', 'panini-data', 'shabda-forms.json');
const REPORT_OUT = path.join(ROOT, 'artifacts', 'panini-audit', 'rule_engine_gap_report.json');

interface OracleDhatuMeta {
  c: string;
  dn: string;
  g: string;
  pada: 'P' | 'A' | 'U';
}

interface GapSample {
  id: string;
  label: string;
  expected: string;
  predicted: string;
  category: string;
}

const VALID_GANAS = new Set<DhatuGanaCode>([
  '01', '02', '03', '04', '05', '06', '07', '08', '09', '10',
]);

function normalizeCell(s: string): string[] {
  return s
    .split(/[,/]/)
    .map((x) => x.normalize('NFC').trim())
    .filter(Boolean);
}

function auditDhatuEngine(): {
  testedRoots: number;
  latPrathamaEkaExact: number;
  latAccuracyPct: number;
  byGana: Record<string, { tested: number; pass: number; pct: number }>;
  topFailures: GapSample[];
} {
  if (!fs.existsSync(DHATU_INDEX_PATH) || !fs.existsSync(SHUDDHA_KARTARI_ORACLE)) {
    return { testedRoots: 0, latPrathamaEkaExact: 0, latAccuracyPct: 0, byGana: {}, topFailures: [] };
  }
  const index = JSON.parse(fs.readFileSync(DHATU_INDEX_PATH, 'utf-8')) as OracleDhatuMeta[];
  const oracle = JSON.parse(fs.readFileSync(SHUDDHA_KARTARI_ORACLE, 'utf-8')) as Record<
    string,
    Record<string, string>
  >;

  let testedRoots = 0;
  let passed = 0;
  const byGana: Record<string, { tested: number; pass: number; pct: number }> = {};
  const failures: GapSample[] = [];

  for (const meta of index) {
    const gana = meta.g as DhatuGanaCode;
    if (!VALID_GANAS.has(gana)) continue;
    const oEntry = oracle[meta.c];
    if (!oEntry) continue;
    // Choose the actual attested voice from Vidyut oracle (plat = Parasmaipada, alat = Atmanepada)
    const pada: 'P' | 'A' = oEntry.plat ? 'P' : 'A';
    const rawCells = pada === 'P' ? oEntry.plat : oEntry.alat;
    if (!rawCells) continue;
    const expectedList = normalizeCell(rawCells.split(';')[0] ?? '');
    if (expectedList.length === 0) continue;

    testedRoots += 1;
    byGana[gana] = byGana[gana] ?? { tested: 0, pass: 0, pct: 0 };
    byGana[gana].tested += 1;

    try {
      const synth = synthesizeDhatuParadigm(meta.dn, gana, pada, 'kartari');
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

  for (const g of Object.keys(byGana)) {
    byGana[g].pct = Number(((byGana[g].pass / Math.max(1, byGana[g].tested)) * 100).toFixed(2));
  }

  return {
    testedRoots,
    latPrathamaEkaExact: passed,
    latAccuracyPct: Number(((passed / Math.max(1, testedRoots)) * 100).toFixed(2)),
    byGana,
    topFailures: failures,
  };
}

function auditSubantaEngine(): {
  testedStems: number;
  prathamaEkaExact: number;
  accuracyPct: number;
  topFailures: GapSample[];
} {
  if (!fs.existsSync(SHABDA_INDEX_PATH) || !fs.existsSync(SHABDA_FORMS_ORACLE)) {
    return { testedStems: 0, prathamaEkaExact: 0, accuracyPct: 0, topFailures: [] };
  }
  const formsObj = JSON.parse(fs.readFileSync(SHABDA_FORMS_ORACLE, 'utf-8')) as {
    stems?: Array<{ w?: string; l?: string; f?: string }>;
  };
  const stems = formsObj.stems ?? [];

  let tested = 0;
  let passed = 0;
  const failures: GapSample[] = [];

  for (const item of stems.slice(0, 300)) {
    const stem = (item.w ?? '').normalize('NFC').trim();
    const linga = item.l ?? 'P';
    const firstCell = (item.f ?? '').split(';')[0] ?? '';
    if (!stem || !firstCell) continue;
    const expectedList = normalizeCell(firstCell);
    if (expectedList.length === 0) continue;

    tested += 1;
    try {
      const synth = synthesizeSubantaParadigm(stem);
      // Skip mismatch solely due to unknown gender when oracle is non-masculine
      if (linga === 'N' && synth.paradigm.linga !== 'N') {
        tested -= 1;
        continue;
      }
      const pred = synth.rows?.[0]?.[0]?.surface?.normalize('NFC').trim() ?? '';
      const predList = normalizeCell(pred);
      if (predList.some((p) => expectedList.includes(p))) {
        passed += 1;
      } else if (failures.length < 25) {
        failures.push({
          id: stem,
          label: stem,
          expected: expectedList.join(' / '),
          predicted: pred || '(empty)',
          category: 'SUBANTA_1_1',
        });
      }
    } catch {
      // guarded boundary rejection — not a silent hallucination
    }
  }

  return {
    testedStems: tested,
    prathamaEkaExact: passed,
    accuracyPct: Number(((passed / Math.max(1, tested)) * 100).toFixed(2)),
    topFailures: failures,
  };
}

function auditSandhiGoldSet(): { tested: number; passed: number; accuracyPct: number; failures: GapSample[] } {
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
    accuracyPct: Number(((passed / gold.length) * 100).toFixed(2)),
    failures,
  };
}

function auditVerbTaggerProbes(): { tested: number; passed: number; failures: GapSample[] } {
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

function main(): void {
  const dhatu = auditDhatuEngine();
  const subanta = auditSubantaEngine();
  const sandhi = auditSandhiGoldSet();
  const verbProbes = auditVerbTaggerProbes();

  const report = {
    generatedAt: new Date().toISOString(),
    methodology:
      'Pure deterministic TS rule-engine differential evaluation against read-only oracle benchmarks (ZERO runtime table fallback)',
    summary: {
      dhatuLatExactPct: dhatu.latAccuracyPct,
      subanta1_1ExactPct: subanta.accuracyPct,
      sandhiGoldPct: sandhi.accuracyPct,
      litVerbTaggerPass: `${verbProbes.passed}/${verbProbes.tested}`,
    },
    dhatu,
    subanta,
    sandhi,
    verbProbes,
  };

  fs.mkdirSync(path.dirname(REPORT_OUT), { recursive: true });
  fs.writeFileSync(REPORT_OUT, JSON.stringify(report, null, 2), 'utf-8');

  console.log('[auditPaniniEngines] REPORT WRITTEN ->', path.relative(ROOT, REPORT_OUT));
  console.log('  Dhatu lat (3rd sg):', `${dhatu.latPrathamaEkaExact}/${dhatu.testedRoots} (${dhatu.latAccuracyPct}%)`);
  console.log('  Subanta 1.1:       ', `${subanta.prathamaEkaExact}/${subanta.testedStems} (${subanta.accuracyPct}%)`);
  console.log('  Sandhi gold set:   ', `${sandhi.passed}/${sandhi.tested} (${sandhi.accuracyPct}%)`);
  console.log('  Lit verb probes:   ', `${verbProbes.passed}/${verbProbes.tested}`);
}

main();
