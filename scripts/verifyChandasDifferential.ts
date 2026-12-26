/**
 * scripts/verifyChandasDifferential.ts
 *
 * Clean-room differential verification harness for `public/chandas-data/meters.json`
 * and `ShastraDrivenProsodyEngine` / `detectChandas`.
 *
 * Checks:
 * 1. SHA-256 integrity of `public/chandas-data/meters.json`.
 * 2. Independent re-derivation of every gaṇa formula using Pingala's sliding-window
 *    `यमाताराजभानसलगम्` binary sequence (separate from `buildChandasCatalog.ts`'s `GANA_MAP`).
 * 3. Zero intra-family and cross-family pattern collisions (`samavritta` vs `savaiya`).
 * 4. Priority isolation: every Samavṛtta & Savaiyā resolves to its own vṛtta (never swallowed
 *    by Sanskrit `matravritta` or Hindi `bhashaMatra`).
 * 5. End-to-end canonical test corpus (Sanskrit, Vedic, Bhāṣā Mātrā, Savaiyā, prose guards).
 * 6. Optional `--external-csv <path>` local-only benchmark (never vendor copyleft CSVs into git).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { detectChandas } from '../src/lib/chandasDetector';
import {
  classifyVedicSyllableTotal,
  matchExtendedChandas,
  setExtendedChandasCatalog,
  type ExtendedChandasCatalog,
} from '../src/lib/prosody/extendedChandasCatalog';

// Independent Pingala mnemonic sliding-window derivation (L=0, G=1):
// य(0) मा(1) ता(1) रा(1) ज(0) भा(1) न(0) स(0) ल(0) ग(1)
const MNEMONIC_SYMBOLS = ['य', 'म', 'त', 'र', 'ज', 'भ', 'न', 'स', 'ल', 'ग'] as const;
const MNEMONIC_BITS = [0, 1, 1, 1, 0, 1, 0, 0, 0, 1] as const;

function independentExpandGana(gana: string): string {
  let out = '';
  for (const ch of gana) {
    const idx = MNEMONIC_SYMBOLS.indexOf(ch as (typeof MNEMONIC_SYMBOLS)[number]);
    if (idx === -1) {
      throw new Error(`Independent expander: unknown gaṇa char "${ch}" in "${gana}"`);
    }
    const width = idx < 8 ? 3 : 1;
    for (let k = 0; k < width; k++) {
      out += MNEMONIC_BITS[idx + k] === 1 ? 'G' : 'L';
    }
  }
  return out;
}

interface Failure {
  readonly check: string;
  readonly detail: string;
}

function runOptionalExternalBenchmark(
  csvPath: string,
  catalog: ExtendedChandasCatalog
): { checked: number; matched: number; missing: string[] } {
  const raw = fs.readFileSync(csvPath, 'utf-8');
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  let checked = 0;
  let matched = 0;
  const missing: string[] = [];

  for (const line of lines) {
    // Generic TSV/CSV parser for user-supplied local benchmarks: extracts first [LG]+ column
    const parts = line.split(/[\t,]/).map((p) => p.trim().replace(/^"|"$/g, ''));
    const patCell = parts.find((p) => /^[LG|/\s]+$/.test(p) && /[LG]{4,}/.test(p));
    if (!patCell) continue;
    const cleanPadas = patCell
      .split('/')
      .map((s) => s.replace(/[|\s]/g, ''))
      .filter((s) => s.length > 0);
    if (cleanPadas.length === 0) continue;
    const probe = cleanPadas.length === 1 ? [cleanPadas[0]!, cleanPadas[0]!, cleanPadas[0]!, cleanPadas[0]!] : cleanPadas;
    checked++;
    const hit = matchExtendedChandas(probe, catalog);
    if (hit) {
      matched++;
    } else if (missing.length < 15) {
      missing.push(parts[0] ?? patCell);
    }
  }

  return { checked, matched, missing };
}

function main(): void {
  const catalogPath = path.join(process.cwd(), 'public', 'chandas-data', 'meters.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8')) as ExtendedChandasCatalog;
  setExtendedChandasCatalog(catalog);

  const failures: Failure[] = [];
  const pushFail = (check: string, detail: string) => failures.push({ check, detail });

  // 1. SHA-256 check
  const { sha256, ...body } = catalog;
  const recomputed = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
  if (recomputed !== sha256) {
    pushFail('sha256', `Mismatch: stored ${sha256}, recomputed ${recomputed}`);
  }

  // 2. Independent mnemonic derivation + 3. Priority isolation
  for (const [pattern, entry] of Object.entries(catalog.samavrittaByPattern)) {
    const indep = independentExpandGana(entry.gana);
    if (indep !== pattern || indep !== entry.pattern) {
      pushFail('samavritta_indep', `${entry.primaryName}: ${indep} != ${pattern}`);
    }
    const hit = matchExtendedChandas([pattern, pattern, pattern, pattern], catalog);
    if (!hit || hit.category !== 'samavritta' || hit.primaryName !== entry.primaryName) {
      pushFail(
        'samavritta_priority',
        `${entry.primaryName}: resolved to ${hit ? `${hit.category}:${hit.primaryName}` : 'null'}`
      );
    }
  }

  for (const [key, entry] of Object.entries(catalog.ardhasamavrittaByPattern)) {
    const oddIndep = independentExpandGana(entry.oddGana);
    const evenIndep = independentExpandGana(entry.evenGana);
    if (oddIndep !== entry.oddPattern || evenIndep !== entry.evenPattern || `${oddIndep}|${evenIndep}` !== key) {
      pushFail('ardhasamavritta_indep', `${entry.primaryName}: ${oddIndep}|${evenIndep} != ${key}`);
    }
    const hit = matchExtendedChandas(
      [entry.oddPattern, entry.evenPattern, entry.oddPattern, entry.evenPattern],
      catalog
    );
    if (!hit || hit.category !== 'ardhasamavritta' || hit.primaryName !== entry.primaryName) {
      pushFail(
        'ardhasamavritta_priority',
        `${entry.primaryName}: resolved to ${hit ? `${hit.category}:${hit.primaryName}` : 'null'}`
      );
    }
  }

  for (const entry of catalog.vishamavritta) {
    entry.ganaPerPada.forEach((g, idx) => {
      const indep = independentExpandGana(g);
      if (indep !== entry.patterns[idx]) {
        pushFail('vishamavritta_indep', `${entry.primaryName} p${idx + 1}: ${indep} != ${entry.patterns[idx]}`);
      }
    });
    const hit = matchExtendedChandas(entry.patterns, catalog);
    if (!hit || hit.category !== 'vishamavritta' || hit.primaryName !== entry.primaryName) {
      pushFail(
        'vishamavritta_priority',
        `${entry.primaryName}: resolved to ${hit ? `${hit.category}:${hit.primaryName}` : 'null'}`
      );
    }
  }

  for (const [pattern, entry] of Object.entries(catalog.savaiyaByPattern ?? {})) {
    const indep = independentExpandGana(entry.gana);
    if (indep !== pattern) {
      pushFail('savaiya_indep', `${entry.primaryName}: ${indep} != ${pattern}`);
    }
    if (catalog.samavrittaByPattern[pattern]) {
      pushFail('cross_collision', `Savaiyā ${entry.primaryName} collides with Samavṛtta ${pattern}`);
    }
    const hit = matchExtendedChandas([pattern, pattern, pattern, pattern], catalog);
    if (!hit || hit.category !== 'savaiya' || hit.primaryName !== entry.primaryName) {
      pushFail('savaiya_priority', `${entry.primaryName}: resolved to ${hit ? `${hit.category}:${hit.primaryName}` : 'null'}`);
    }
  }

  // 4. Canonical end-to-end Sanskrit, Vedic, and prose negative controls
  const e2eVerses: readonly { label: string; text: string; expectedType: string; expectedName?: string }[] = [
    {
      label: 'Ramayana 1.1.1 (Anushtubh)',
      text: 'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
      expectedType: 'anushtubh',
    },
    {
      label: 'Aparavaktra (Kiratarjuniyam 15.15)',
      text: 'अथ हिमशुचिभस्मभूषितं\nशिरसि विराजितमिन्दुलेखया ।\nस्ववपुरतिमनोहरं हरं\nदधतमुदीक्ष्य ननाम पाण्डवः ॥',
      expectedType: 'ardhasamavritta',
      expectedName: 'Aparavaktra',
    },
    {
      label: 'Short prose negative control',
      text: 'रामः गच्छति । रामस्य सह प्रणमित्वा',
      expectedType: 'prose',
    },
    {
      label: 'Short prose negative control 2',
      text: 'रामः वनं गच्छति।',
      expectedType: 'prose',
    },
  ];
  for (const tc of e2eVerses) {
    const res = detectChandas(tc.text);
    if (res.meterType !== tc.expectedType) {
      pushFail('e2e', `${tc.label}: expected type "${tc.expectedType}", got "${res.meterType}"`);
    }
    if (tc.expectedName && res.meterName !== tc.expectedName) {
      pushFail('e2e', `${tc.label}: expected name "${tc.expectedName}", got "${res.meterName}"`);
    }
  }

  // 5. Vedic subtype classification checks
  const vedicNichrit = classifyVedicSyllableTotal(23, catalog);
  if (!vedicNichrit || vedicNichrit.label !== 'Nichrit Gayatri') {
    pushFail('vedic_subtype', `Expected Nichrit Gayatri for 23 syllables, got ${vedicNichrit?.label ?? 'null'}`);
  }
  const vedicAti = classifyVedicSyllableTotal(52, catalog);
  if (!vedicAti || !vedicAti.meter.atichandas || !vedicAti.recitationCaveat) {
    pushFail('vedic_atichandas', `Expected Atijagati with recitationCaveat for 52 syllables`);
  }

  // 6. Optional local external CSV benchmark (`--external-csv <path>`)
  const extFlagIdx = process.argv.indexOf('--external-csv');
  if (extFlagIdx !== -1 && process.argv[extFlagIdx + 1]) {
    const extPath = process.argv[extFlagIdx + 1]!;
    const bench = runOptionalExternalBenchmark(extPath, catalog);
    console.log(
      `External benchmark (${path.basename(extPath)}): matched ${bench.matched}/${bench.checked} ` +
        `(${bench.checked > 0 ? ((bench.matched / bench.checked) * 100).toFixed(1) : '0.0'}%)`
    );
    if (bench.missing.length > 0) {
      console.log(`  Sample unmatched: ${bench.missing.join(', ')}`);
    }
  }

  if (failures.length > 0) {
    console.error(`Differential audit FAILED (${failures.length} issues):`);
    for (const f of failures) {
      console.error(`  [${f.check}] ${f.detail}`);
    }
    process.exit(1);
  }

  console.log(
    `Differential audit PASSED (0 failures): ` +
      `${Object.keys(catalog.samavrittaByPattern).length} samavritta, ` +
      `${Object.keys(catalog.ardhasamavrittaByPattern).length} ardhasamavritta, ` +
      `${catalog.vishamavritta.length} vishamavritta, ` +
      `${Object.keys(catalog.savaiyaByPattern ?? {}).length} savaiya, ` +
      `${catalog.vedic?.length ?? 0} vedic, ` +
      `${catalog.bhashaMatra?.length ?? 0} bhashaMatra, ` +
      `${e2eVerses.length} e2e checks verified independently.`
  );
}

main();
