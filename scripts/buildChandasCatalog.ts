/**
 * scripts/buildChandasCatalog.ts
 *
 * Deterministic clean-room generator for `public/chandas-data/meters.json`.
 * - Reads `data/chandas/vritta_definitions.json` (audited gaṇa formulas — zero hand-typed L/G strings).
 * - Expands every gaṇa via Pingala's यमाताराजभानसलगम् mnemonic.
 * - Enforces hard gates:
 *   1. Exact syllable length match for every Samavṛtta, Ardhasamavṛtta, and Viṣamavṛtta pāda.
 *   2. Zero duplicate L/G pattern collisions across all records in each family.
 *   3. Ascending, in-bounds yati positions.
 *   4. Bit-for-bit parity with the inline hot core catalogs (SHASTRA_SAMAVRITTA_CATALOG &
 *      SHASTRA_ARDHASAMAVRITTA_CATALOG).
 *   5. SHA-256 checksum over the canonical generated catalog body.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHASTRA_ARDHASAMAVRITTA_CATALOG,
  SHASTRA_SAMAVRITTA_CATALOG,
} from '../src/lib/prosody/ShastraDrivenProsodyEngine';

const GANA_MAP: Readonly<Record<string, string>> = {
  य: 'LGG',
  म: 'GGG',
  त: 'GGL',
  र: 'GLG',
  ज: 'LGL',
  भ: 'GLL',
  न: 'LLL',
  स: 'LLG',
  ल: 'L',
  ग: 'G',
};

interface MeterAlias {
  readonly name: string;
  readonly sanskrit: string;
  readonly tradition: string;
}

interface RawSamavritta {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly yati?: readonly number[];
  readonly source: string;
  readonly core?: boolean;
  readonly aliases?: readonly MeterAlias[];
}

interface RawArdhasamavritta {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly oddLength: number;
  readonly oddGana: string;
  readonly evenLength: number;
  readonly evenGana: string;
  readonly source: string;
  readonly core?: boolean;
  readonly aliases?: readonly MeterAlias[];
}

interface RawVishamavrittaPada {
  readonly length: number;
  readonly gana: string;
}

interface RawVishamavritta {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly padas: readonly RawVishamavrittaPada[];
  readonly source: string;
  readonly aliases?: readonly MeterAlias[];
}

interface RawMatravritta {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly matras: readonly number[];
  readonly source: string;
  readonly aliases?: readonly MeterAlias[];
}

interface RawJati {
  readonly syllables: number;
  readonly name: string;
  readonly sanskrit: string;
}

interface RawVedicSubtype {
  readonly delta: number;
  readonly name: string;
  readonly sanskrit: string;
  readonly source: string;
}

interface RawVedicMeter {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllables: number;
  readonly typicalPadas: number;
  readonly padaPattern: readonly number[];
  readonly atichandas: boolean;
  readonly source: string;
  readonly recitationCaveat?: string;
}

interface RawBhashaMatra {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly matras: readonly number[];
  readonly endRule: string;
  readonly yati: readonly number[];
  readonly source: string;
}

interface RawSavaiya {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly yati?: readonly number[];
  readonly source: string;
}

interface RawAksharaBridge {
  readonly id: string;
  readonly name: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly yati: readonly number[];
  readonly endWeight: 'L' | 'G';
  readonly source: string;
}

interface RawCatalogFile {
  readonly schemaVersion: number;
  readonly provenance: string;
  readonly ganaLegend: string;
  readonly jatis: readonly RawJati[];
  readonly samavritta: readonly RawSamavritta[];
  readonly ardhasamavritta: readonly RawArdhasamavritta[];
  readonly vishamavritta: readonly RawVishamavritta[];
  readonly matravritta: readonly RawMatravritta[];
  readonly vedicSubtypes?: readonly RawVedicSubtype[];
  readonly vedic?: readonly RawVedicMeter[];
  readonly bhashaMatra?: readonly RawBhashaMatra[];
  readonly savaiya?: readonly RawSavaiya[];
  readonly aksharaBridges?: readonly RawAksharaBridge[];
}

export interface CompiledSamavritta {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly pattern: string;
  readonly yati: readonly number[];
  readonly jati: string;
  readonly source: string;
  readonly core: boolean;
  readonly aliases: readonly MeterAlias[];
}

export interface CompiledArdhasamavritta {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly oddLength: number;
  readonly oddGana: string;
  readonly oddPattern: string;
  readonly evenLength: number;
  readonly evenGana: string;
  readonly evenPattern: string;
  readonly source: string;
  readonly core: boolean;
  readonly aliases: readonly MeterAlias[];
}

export interface CompiledVishamavritta {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly ganaPerPada: readonly string[];
  readonly patterns: readonly string[];
  readonly lengths: readonly number[];
  readonly source: string;
  readonly aliases: readonly MeterAlias[];
}

export interface CompiledMatravritta {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly matras: readonly number[];
  readonly source: string;
  readonly aliases: readonly MeterAlias[];
}

export interface CompiledSavaiya {
  readonly id: string;
  readonly primaryName: string;
  readonly sanskrit: string;
  readonly syllablesPerPada: number;
  readonly gana: string;
  readonly pattern: string;
  readonly yati: readonly number[];
  readonly source: string;
}

export interface CompiledChandasCatalog {
  readonly schemaVersion: number;
  readonly provenance: string;
  readonly sha256: string;
  readonly counts: {
    readonly jatis: number;
    readonly samavritta: number;
    readonly ardhasamavritta: number;
    readonly vishamavritta: number;
    readonly matravritta: number;
    readonly vedic: number;
    readonly vedicSubtypes: number;
    readonly bhashaMatra: number;
    readonly savaiya: number;
    readonly aksharaBridges: number;
  };
  readonly jatis: readonly RawJati[];
  readonly samavrittaByPattern: Readonly<Record<string, CompiledSamavritta>>;
  readonly ardhasamavrittaByPattern: Readonly<Record<string, CompiledArdhasamavritta>>;
  readonly vishamavritta: readonly CompiledVishamavritta[];
  readonly matravritta: readonly CompiledMatravritta[];
  readonly vedicSubtypes: readonly RawVedicSubtype[];
  readonly vedic: readonly RawVedicMeter[];
  readonly bhashaMatra: readonly RawBhashaMatra[];
  readonly savaiyaByPattern: Readonly<Record<string, CompiledSavaiya>>;
  readonly aksharaBridges: readonly RawAksharaBridge[];
}

export function expandGanaFormula(gana: string, meterName: string): string {
  let out = '';
  for (const ch of gana) {
    const chunk = GANA_MAP[ch];
    if (!chunk) {
      throw new Error(`Unknown gana symbol "${ch}" in meter "${meterName}" (formula "${gana}")`);
    }
    out += chunk;
  }
  return out;
}

function assertValidYati(
  yati: readonly number[] | undefined,
  length: number,
  meterName: string
): readonly number[] {
  if (!yati || yati.length === 0) return [];
  let prev = 0;
  for (const pos of yati) {
    if (!Number.isInteger(pos) || pos <= prev || pos >= length) {
      throw new Error(`Invalid yati [${yati.join(', ')}] for "${meterName}" (length ${length})`);
    }
    prev = pos;
  }
  return [...yati];
}

function compileCatalog(raw: RawCatalogFile): CompiledChandasCatalog {
  const jatiByLength = new Map<number, string>();
  for (const j of raw.jatis) {
    jatiByLength.set(j.syllables, j.sanskrit);
  }

  const samavrittaByPattern: Record<string, CompiledSamavritta> = {};
  const seenSamaNames = new Set<string>();
  for (const entry of raw.samavritta) {
    if (seenSamaNames.has(entry.name)) {
      throw new Error(`Duplicate samavritta name: "${entry.name}"`);
    }
    seenSamaNames.add(entry.name);
    const pattern = expandGanaFormula(entry.gana, entry.name);
    if (pattern.length !== entry.syllablesPerPada) {
      throw new Error(
        `Length mismatch for samavritta "${entry.name}": gana "${entry.gana}" -> ${pattern.length} != ${entry.syllablesPerPada}`
      );
    }
    if (samavrittaByPattern[pattern]) {
      throw new Error(
        `Pattern collision for "${entry.name}" and "${samavrittaByPattern[pattern]!.primaryName}": ${pattern}`
      );
    }
    const yati = assertValidYati(entry.yati, entry.syllablesPerPada, entry.name);
    const jati =
      jatiByLength.get(entry.syllablesPerPada) ?? jatiByLength.get(-1) ?? 'दण्डकः';
    samavrittaByPattern[pattern] = {
      id: entry.id,
      primaryName: entry.name,
      sanskrit: entry.sanskrit,
      syllablesPerPada: entry.syllablesPerPada,
      gana: entry.gana,
      pattern,
      yati,
      jati,
      source: entry.source,
      core: Boolean(entry.core),
      aliases: entry.aliases ?? [],
    };
  }

  // Parity gate against inline hot core samavṛtta catalog
  for (const coreMeter of SHASTRA_SAMAVRITTA_CATALOG) {
    const compiled = samavrittaByPattern[coreMeter.pattern];
    if (!compiled) {
      throw new Error(
        `Inline core samavritta "${coreMeter.name}" (${coreMeter.pattern}) missing from vritta_definitions.json`
      );
    }
    if (compiled.primaryName !== coreMeter.name) {
      throw new Error(
        `Core name mismatch for ${coreMeter.pattern}: "${compiled.primaryName}" != "${coreMeter.name}"`
      );
    }
  }

  const ardhasamavrittaByPattern: Record<string, CompiledArdhasamavritta> = {};
  for (const entry of raw.ardhasamavritta) {
    const oddPattern = expandGanaFormula(entry.oddGana, `${entry.name} (odd)`);
    const evenPattern = expandGanaFormula(entry.evenGana, `${entry.name} (even)`);
    if (oddPattern.length !== entry.oddLength || evenPattern.length !== entry.evenLength) {
      throw new Error(
        `Length mismatch for ardhasamavritta "${entry.name}": odd ${oddPattern.length}/${entry.oddLength}, even ${evenPattern.length}/${entry.evenLength}`
      );
    }
    const key = `${oddPattern}|${evenPattern}`;
    if (ardhasamavrittaByPattern[key]) {
      throw new Error(
        `Ardhasamavritta collision for "${entry.name}" and "${ardhasamavrittaByPattern[key]!.primaryName}": ${key}`
      );
    }
    ardhasamavrittaByPattern[key] = {
      id: entry.id,
      primaryName: entry.name,
      sanskrit: entry.sanskrit,
      oddLength: entry.oddLength,
      oddGana: entry.oddGana,
      oddPattern,
      evenLength: entry.evenLength,
      evenGana: entry.evenGana,
      evenPattern,
      source: entry.source,
      core: Boolean(entry.core),
      aliases: entry.aliases ?? [],
    };
  }

  // Parity gate against inline hot core ardhasamavṛtta catalog
  for (const coreMeter of SHASTRA_ARDHASAMAVRITTA_CATALOG) {
    const key = `${coreMeter.oddPattern}|${coreMeter.evenPattern}`;
    const compiled = ardhasamavrittaByPattern[key];
    if (!compiled || compiled.primaryName !== coreMeter.name) {
      throw new Error(
        `Inline core ardhasamavritta "${coreMeter.name}" (${key}) missing or mismatched in vritta_definitions.json`
      );
    }
  }

  const vishamavritta: CompiledVishamavritta[] = [];
  const seenVishama = new Set<string>();
  for (const entry of raw.vishamavritta) {
    if (entry.padas.length !== 4) {
      throw new Error(`Vishamavritta "${entry.name}" must define exactly 4 padas`);
    }
    const patterns = entry.padas.map((p, idx) => {
      const expanded = expandGanaFormula(p.gana, `${entry.name} pada ${idx + 1}`);
      if (expanded.length !== p.length) {
        throw new Error(
          `Length mismatch for vishamavritta "${entry.name}" pada ${idx + 1}: ${expanded.length} != ${p.length}`
        );
      }
      return expanded;
    });
    const key = patterns.join('|');
    if (seenVishama.has(key)) {
      throw new Error(`Vishamavritta collision for "${entry.name}": ${key}`);
    }
    seenVishama.add(key);
    vishamavritta.push({
      id: entry.id,
      primaryName: entry.name,
      sanskrit: entry.sanskrit,
      ganaPerPada: entry.padas.map((p) => p.gana),
      patterns,
      lengths: entry.padas.map((p) => p.length),
      source: entry.source,
      aliases: entry.aliases ?? [],
    });
  }

  const matravritta: CompiledMatravritta[] = raw.matravritta.map((m) => {
    if (m.matras.length !== 4) {
      throw new Error(`Matravritta "${m.name}" must define 4 pada matra totals`);
    }
    return {
      id: m.id,
      primaryName: m.name,
      sanskrit: m.sanskrit,
      matras: [...m.matras],
      source: m.source,
      aliases: m.aliases ?? [],
    };
  });

  const vedicSubtypes = raw.vedicSubtypes ?? [];
  const vedic = raw.vedic ?? [];
  for (const v of vedic) {
    const sum = v.padaPattern.reduce((acc, n) => acc + n, 0);
    if (sum !== v.syllables || v.padaPattern.length !== v.typicalPadas) {
      throw new Error(`Vedic meter "${v.name}" padaPattern sum/count mismatch (${sum} vs ${v.syllables})`);
    }
  }

  const bhashaMatra = raw.bhashaMatra ?? [];
  for (const b of bhashaMatra) {
    if (b.matras.length !== 4) {
      throw new Error(`Bhasha matra meter "${b.name}" must define 4 charana matra counts`);
    }
  }

  const savaiyaByPattern: Record<string, CompiledSavaiya> = {};
  for (const entry of raw.savaiya ?? []) {
    const pattern = expandGanaFormula(entry.gana, entry.name);
    if (pattern.length !== entry.syllablesPerPada) {
      throw new Error(
        `Length mismatch for savaiya "${entry.name}": ${pattern.length} != ${entry.syllablesPerPada}`
      );
    }
    if (savaiyaByPattern[pattern]) {
      throw new Error(
        `Savaiya collision for "${entry.name}" and "${savaiyaByPattern[pattern]!.primaryName}": ${pattern}`
      );
    }
    if (samavrittaByPattern[pattern]) {
      throw new Error(
        `Cross-family collision between savaiya "${entry.name}" and samavritta "${samavrittaByPattern[pattern]!.primaryName}": ${pattern}`
      );
    }
    savaiyaByPattern[pattern] = {
      id: entry.id,
      primaryName: entry.name,
      sanskrit: entry.sanskrit,
      syllablesPerPada: entry.syllablesPerPada,
      gana: entry.gana,
      pattern,
      yati: assertValidYati(entry.yati, entry.syllablesPerPada, entry.name),
      source: entry.source,
    };
  }

  const aksharaBridges = raw.aksharaBridges ?? [];
  for (const ab of aksharaBridges) {
    assertValidYati(ab.yati, ab.syllablesPerPada, ab.name);
  }

  const body = {
    schemaVersion: raw.schemaVersion,
    provenance: raw.provenance,
    counts: {
      jatis: raw.jatis.length,
      samavritta: Object.keys(samavrittaByPattern).length,
      ardhasamavritta: Object.keys(ardhasamavrittaByPattern).length,
      vishamavritta: vishamavritta.length,
      matravritta: matravritta.length,
      vedic: vedic.length,
      vedicSubtypes: vedicSubtypes.length,
      bhashaMatra: bhashaMatra.length,
      savaiya: Object.keys(savaiyaByPattern).length,
      aksharaBridges: aksharaBridges.length,
    },
    jatis: raw.jatis,
    samavrittaByPattern,
    ardhasamavrittaByPattern,
    vishamavritta,
    matravritta,
    vedicSubtypes,
    vedic,
    bhashaMatra,
    savaiyaByPattern,
    aksharaBridges,
  };

  const sha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify(body))
    .digest('hex');

  return { ...body, sha256 };
}

function main(): void {
  const root = process.cwd();
  const inputPath = path.join(root, 'data', 'chandas', 'vritta_definitions.json');
  const outputPath = path.join(root, 'public', 'chandas-data', 'meters.json');

  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf-8')) as RawCatalogFile;
  const compiled = compileCatalog(raw);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, 'utf-8');

  console.log(
    `Generated public/chandas-data/meters.json (sha256=${compiled.sha256.slice(0, 12)}...): ` +
      `${compiled.counts.samavritta} samavritta, ${compiled.counts.ardhasamavritta} ardhasamavritta, ` +
      `${compiled.counts.vishamavritta} vishamavritta, ${compiled.counts.matravritta} matravritta, ` +
      `${compiled.counts.vedic} vedic (+${compiled.counts.vedicSubtypes} subtypes), ` +
      `${compiled.counts.bhashaMatra} bhashaMatra, ${compiled.counts.savaiya} savaiya, ` +
      `${compiled.counts.aksharaBridges} aksharaBridges, ${compiled.counts.jatis} jatis.`
  );
}

main();
