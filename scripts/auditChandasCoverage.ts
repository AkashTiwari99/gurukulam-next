/**
 * scripts/auditChandasCoverage.ts
 *
 * Read-only coverage audit across all 8 shards in `public/search-index/` (23,982 verses).
 * Never mutates any corpus file. Compares core `detectChandas()` vs extended
 * `matchExtendedChandas()` resolution counts and surfaces sample rescued verses.
 */

import fs from 'node:fs';
import path from 'node:path';
import { detectChandas } from '../src/lib/chandasDetector';
import {
  matchExtendedChandas,
  setExtendedChandasCatalog,
  type ExtendedChandasCatalog,
} from '../src/lib/prosody/extendedChandasCatalog';

const SHARDS = [
  'bala.json',
  'ayodhya.json',
  'aranya.json',
  'kishkindha.json',
  'sundara.json',
  'yuddha.json',
  'uttara.json',
  'shlok-mala.json',
] as const;

type SearchRow = readonly [string, string, string, string, string, string?];

function main(): void {
  const root = process.cwd();
  const catalog = JSON.parse(
    fs.readFileSync(path.join(root, 'public', 'chandas-data', 'meters.json'), 'utf-8')
  ) as ExtendedChandasCatalog;
  setExtendedChandasCatalog(catalog);

  let total = 0;
  let coreRecognized = 0;
  let extendedRescued = 0;
  let stillUnknown = 0;
  let proseCount = 0;
  const rescuedByMeter = new Map<string, number>();
  const sampleRescued: { id: string; meter: string; text: string }[] = [];

  for (const shard of SHARDS) {
    const shardPath = path.join(root, 'public', 'search-index', shard);
    if (!fs.existsSync(shardPath)) continue;
    const rows = JSON.parse(fs.readFileSync(shardPath, 'utf-8')) as SearchRow[];
    for (const row of rows) {
      const id = row[0];
      const text = row[4];
      if (!text) continue;
      total++;
      const res = detectChandas(text);
      if (res.meterType === 'prose') {
        proseCount++;
      } else if (res.meterType !== 'unknown') {
        coreRecognized++;
      } else {
        const ext = matchExtendedChandas(
          res.padas.map((p) => p.pattern),
          catalog
        );
        if (ext) {
          extendedRescued++;
          rescuedByMeter.set(ext.primaryName, (rescuedByMeter.get(ext.primaryName) ?? 0) + 1);
          if (sampleRescued.length < 10) {
            sampleRescued.push({ id, meter: `${ext.primaryName} (${ext.category})`, text: text.slice(0, 72) });
          }
        } else {
          stillUnknown++;
        }
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        total,
        coreRecognized,
        extendedRescued,
        proseCount,
        stillUnknown,
        recognitionPct: total > 0 ? Number((((coreRecognized + extendedRescued) / (total - proseCount || 1)) * 100).toFixed(2)) : 0,
        rescuedByMeter: Object.fromEntries([...rescuedByMeter.entries()].sort((a, b) => b[1] - a[1])),
        sampleRescued,
      },
      null,
      2
    )
  );
}

main();
