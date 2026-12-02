import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ALLOWED_CONTENT_RELATIVE_PATH_RE } from '../src/lib/prosody/shodhanTypes';
import { normalizeSanskritForSearch } from '../src/lib/search/sanskritQueryNormalizer';
import type {
  CompactShlokaTuple,
  SearchIndexManifest,
  SearchShardId,
  SearchShardMeta,
} from '../src/lib/search/searchIndexTypes';

const SHARD_CONFIG: ReadonlyArray<{ readonly id: SearchShardId; readonly label: string }> = [
  { id: 'bala', label: 'बालकाण्ड एवं मङ्गल' },
  { id: 'ayodhya', label: 'अयोध्याकाण्ड' },
  { id: 'aranya', label: 'आरण्यकाण्ड' },
  { id: 'kishkindha', label: 'किष्किन्धाकाण्ड' },
  { id: 'sundara', label: 'सुन्दरकाण्ड' },
  { id: 'yuddha', label: 'युद्धकाण्ड' },
  { id: 'uttara', label: 'उत्तरकाण्ड' },
  { id: 'shlok-mala', label: 'श्लोक-माला' },
];

const KANDA_TO_SHARD: Readonly<Record<string, SearchShardId>> = {
  balakanda: 'bala',
  ayodhyakanda: 'ayodhya',
  aranyakanda: 'aranya',
  kishkindhakanda: 'kishkindha',
  sundarakanda: 'sundara',
  yuddhakanda: 'yuddha',
  uttarakanda: 'uttara',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function collectJsonFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await collectJsonFiles(fullPath)));
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        files.push(fullPath);
      }
    }
    return files;
  } catch {
    return [];
  }
}

function makePreviewText(rawText: string): string {
  return rawText.replace(/\s+/g, ' ').trim();
}

async function main(): Promise<void> {
  const repoRoot = process.cwd();
  const contentDir = path.join(repoRoot, 'content');
  const outDir = path.join(repoRoot, 'public', 'search-index');

  const candidateFiles = [
    ...(await collectJsonFiles(path.join(contentDir, 'ramayana'))),
    ...(await collectJsonFiles(path.join(contentDir, 'shlok_mala'))),
  ].sort();

  const buckets = new Map<SearchShardId, CompactShlokaTuple[]>();
  for (const cfg of SHARD_CONFIG) {
    buckets.set(cfg.id, []);
  }

  let filesScanned = 0;
  let totalVerses = 0;

  for (const absPath of candidateFiles) {
    const relPath = path.relative(contentDir, absPath).split(path.sep).join('/');
    if (!ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relPath)) continue;

    const raw = await fs.readFile(absPath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) continue;
    filesScanned++;

    if (relPath === 'ramayana/mangala_shloka.json') {
      const versesRaw = parsed.verses;
      if (!Array.isArray(versesRaw)) continue;
      const list = buckets.get('bala');
      if (!list) continue;

      for (let i = 0; i < versesRaw.length; i++) {
        const item = versesRaw[i];
        if (!isRecord(item)) continue;
        if (typeof item.id !== 'string' || typeof item.text !== 'string' || !item.text.trim()) {
          continue;
        }
        const shlokaNum =
          typeof item.number === 'string' || typeof item.number === 'number'
            ? String(item.number)
            : String(i + 1);
        const displayRef = `मङ्गल ${shlokaNum}`;
        const preview = makePreviewText(item.text);
        const norm = normalizeSanskritForSearch(item.text);
        list.push([item.id, displayRef, 'ramayana', shlokaNum, preview, norm]);
        totalVerses++;
      }
      continue;
    }

    if (relPath.startsWith('shlok_mala/')) {
      const malaMatch = /shlok_mala_(\d+)\.json$/.exec(relPath);
      const malaNum = malaMatch?.[1] ?? '1';
      const shlokasRaw = parsed.shlokas;
      if (!Array.isArray(shlokasRaw)) continue;
      const list = buckets.get('shlok-mala');
      if (!list) continue;

      for (let i = 0; i < shlokasRaw.length; i++) {
        const item = shlokasRaw[i];
        if (!isRecord(item)) continue;
        if (
          typeof item.id !== 'string' ||
          typeof item.sanskrit !== 'string' ||
          !item.sanskrit.trim()
        ) {
          continue;
        }
        const shlokaNum = String(i + 1);
        const badge =
          typeof item.badge === 'string' && item.badge.trim() ? item.badge.trim() : `श्लोक ${shlokaNum}`;
        const displayRef = `श्लोक-माला ${malaNum} • ${badge}`;
        const preview = makePreviewText(item.sanskrit);
        const norm = normalizeSanskritForSearch(item.sanskrit);
        list.push([item.id, displayRef, `shlok-mala/${malaNum}`, shlokaNum, preview, norm]);
        totalVerses++;
      }
      continue;
    }

    // Ramayana sarga_*.json
    const sargaMatch = /^ramayana\/([a-z0-9_]+)\/sarga_(\d+)\.json$/.exec(relPath);
    if (!sargaMatch) continue;
    const kanda = sargaMatch[1] ?? '';
    const sargaNum = sargaMatch[2] ?? '1';
    const shardId = KANDA_TO_SHARD[kanda];
    if (!shardId) continue;

    const versesRaw = parsed.verses;
    if (!Array.isArray(versesRaw)) continue;
    const list = buckets.get(shardId);
    if (!list) continue;

    for (let i = 0; i < versesRaw.length; i++) {
      const item = versesRaw[i];
      if (!isRecord(item) || item.type !== 'shloka') continue;
      if (typeof item.id !== 'string' || typeof item.text !== 'string' || !item.text.trim()) {
        continue;
      }
      const numRaw =
        typeof item.number === 'string' || typeof item.number === 'number'
          ? String(item.number)
          : undefined;
      const shlokaNum = numRaw
        ? (numRaw.includes('.') ? (numRaw.split('.').pop() ?? String(i + 1)) : numRaw)
        : String(i + 1);
      const displayRef = numRaw ?? item.id;
      const preview = makePreviewText(item.text);
      const norm = normalizeSanskritForSearch(item.text);
      list.push([item.id, displayRef, `ramayana/${kanda}/sarga-${sargaNum}`, shlokaNum, preview, norm]);
      totalVerses++;
    }
  }

  await fs.mkdir(outDir, { recursive: true });
  const shardsMeta: SearchShardMeta[] = [];

  for (const cfg of SHARD_CONFIG) {
    const tuples = buckets.get(cfg.id) ?? [];
    const fileName = `${cfg.id}.json`;
    const filePath = path.join(outDir, fileName);
    const json = JSON.stringify(tuples);
    await fs.writeFile(filePath, json, 'utf8');
    const stat = await fs.stat(filePath);
    shardsMeta.push({
      id: cfg.id,
      label: cfg.label,
      file: fileName,
      count: tuples.length,
      byteSize: stat.size,
    });
  }

  const manifest: SearchIndexManifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    totalVerses,
    shards: shardsMeta,
  };
  await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  console.log(
    `[buildSearchIndex] Files=${filesScanned} | TotalVerses=${totalVerses} | Shards=${shardsMeta.length}`
  );
  for (const s of shardsMeta) {
    console.log(
      `  - ${s.file}: ${s.count} verses (${(s.byteSize / 1024).toFixed(1)} KB)`
    );
  }
}

main().catch((err: unknown) => {
  console.error('[buildSearchIndex] Fatal error:', err);
  process.exit(1);
});
