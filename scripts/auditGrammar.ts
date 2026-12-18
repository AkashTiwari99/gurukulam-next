import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ShastraGrammarEngine } from '../src/lib/grammar/ShastraGrammarEngine';
import type { VerseGrammarAudit } from '../src/lib/grammar/vyakaranaTypes';
import { hydrateExtendedFromShards } from '../src/lib/panini/paniniKnowledgeLink';
import type { PaniniDataManifest } from '../src/lib/panini/paniniStudioTypes';
import { ALLOWED_CONTENT_RELATIVE_PATH_RE, type DatasetSchemaKind } from '../src/lib/prosody/shodhanTypes';

interface RawVerseRecord {
  readonly verseId: string;
  readonly text: string;
  readonly schemaKind: DatasetSchemaKind;
  readonly textField: 'text' | 'sanskrit';
  readonly displayRef: string;
  readonly domain: 'ARSHA' | 'CLASSICAL';
}

interface GrammarAuditOutput {
  readonly generatedAt: string;
  readonly filesScanned: number;
  readonly totalVersesScanned: number;
  readonly flaggedVersesCount: number;
  readonly totalErrors: number;
  readonly totalWarnings: number;
  readonly totalArshaNotes: number;
  readonly ruleHistogram: Readonly<Record<string, number>>;
  readonly auditsByVerseId: Readonly<Record<string, VerseGrammarAudit>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `content/ramayana/`, `content/shlok_mala/` अथवा `CORPUS_DIR` की JSON संचिकाओं से
 * `public/prosody-audits.json` के समान `verseId` व श्लोक-पाठ निकालता है।
 */
function extractCorpusVerses(data: unknown, relPath: string): RawVerseRecord[] {
  if (!isRecord(data)) return [];

  if (ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relPath)) {
    const schemaKind =
      relPath === 'ramayana/mangala_shloka.json'
        ? 'mangala_shloka'
        : relPath.startsWith('shlok_mala/')
          ? 'shlok_mala'
          : 'ramayana_sarga';

    if (schemaKind === 'ramayana_sarga' || schemaKind === 'mangala_shloka') {
      const versesRaw = data.verses;
      if (!Array.isArray(versesRaw)) return [];
      const results: RawVerseRecord[] = [];
      for (const item of versesRaw) {
        if (!isRecord(item)) continue;
        if (schemaKind === 'ramayana_sarga' && item.type !== 'shloka') continue;
        if (typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim()) {
          const displayRef =
            typeof item.number === 'string' || typeof item.number === 'number'
              ? String(item.number)
              : item.id;
          results.push({
            verseId: item.id,
            text: item.text,
            schemaKind,
            textField: 'text',
            displayRef,
            domain: schemaKind === 'ramayana_sarga' ? 'ARSHA' : 'CLASSICAL',
          });
        }
      }
      return results;
    }

    const shlokasRaw = data.shlokas;
    if (!Array.isArray(shlokasRaw)) return [];
    const results: RawVerseRecord[] = [];
    for (const item of shlokasRaw) {
      if (!isRecord(item)) continue;
      if (typeof item.id === 'string' && typeof item.sanskrit === 'string' && item.sanskrit.trim()) {
        const displayRef =
          typeof item.badge === 'string' && item.badge.trim() ? item.badge : item.id;
        results.push({
          verseId: item.id,
          text: item.sanskrit,
          schemaKind: 'shlok_mala',
          textField: 'sanskrit',
          displayRef,
          domain: 'CLASSICAL',
        });
      }
    }
    return results;
  }

  // Fallback for custom CORPUS_DIR test runs
  const results: RawVerseRecord[] = [];
  const stack: unknown[] = [data];
  let fallbackIndex = 0;
  const fileStem = path.basename(relPath, '.json');

  while (stack.length > 0) {
    const node = stack.pop();
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push(node[i]);
      }
      continue;
    }
    if (!isRecord(node)) continue;

    const textCandidate =
      typeof node.devanagari === 'string'
        ? node.devanagari
        : typeof node.shloka === 'string'
          ? node.shloka
          : typeof node.sanskrit === 'string'
            ? node.sanskrit
            : typeof node.text === 'string'
              ? node.text
              : undefined;

    if (textCandidate !== undefined && /[\u0900-\u097F]/.test(textCandidate)) {
      fallbackIndex++;
      const idCandidate =
        typeof node.verseId === 'string'
          ? node.verseId
          : typeof node.id === 'string'
            ? node.id
            : `${fileStem}:${fallbackIndex}`;
      results.push({
        verseId: idCandidate,
        text: textCandidate,
        schemaKind: 'ramayana_sarga',
        textField: 'text',
        displayRef: idCandidate,
        domain: 'ARSHA',
      });
      continue;
    }

    for (const val of Object.values(node)) {
      if (typeof val === 'object' && val !== null) {
        stack.push(val);
      }
    }
  }
  return results;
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

async function main(): Promise<void> {
  const repoRoot = process.cwd();
  const customDir = process.env.CORPUS_DIR;
  const contentDir = path.resolve(repoRoot, customDir ?? 'content');
  const outputPath = path.resolve(repoRoot, 'public/grammar-audits.json');

  const studioDir = path.resolve(repoRoot, 'public/panini-data');
  const manifestRaw = await fs.readFile(path.join(studioDir, 'manifest.json'), 'utf-8');
  const manifest = JSON.parse(manifestRaw) as PaniniDataManifest;
  const refRaw = await fs.readFile(path.join(studioDir, 'studio-reference.json'), 'utf-8');
  const padantaPaths = Object.keys(manifest.shards)
    .filter((k) => /^padanta-b\d+\.json$/.test(k))
    .sort();
  const padantaBuckets = await Promise.all(
    padantaPaths.map(async (rel) => {
      const raw = await fs.readFile(path.join(studioDir, rel), 'utf-8');
      return JSON.parse(raw) as unknown;
    }),
  );
  hydrateExtendedFromShards(JSON.parse(refRaw) as unknown, padantaBuckets);

  // Validate optional raw dhatu_manifest provenance when present
  const manifestAuditPath = path.resolve(repoRoot, 'artifacts/panini-audit/dhatu_manifest.json');
  try {
    const dmRaw = await fs.readFile(manifestAuditPath, 'utf-8');
    const dm = JSON.parse(dmRaw) as {
      readonly stats?: { readonly total_dhatu_entries?: number; readonly unique_root_nfc_count?: number };
    };
    if ((dm.stats?.unique_root_nfc_count ?? 0) > 0) {
      console.log(
        `[auditGrammar] DhatuManifest=verified (entries=${dm.stats?.total_dhatu_entries ?? 0}, uniqueRoots=${dm.stats?.unique_root_nfc_count ?? 0})`,
      );
    }
  } catch {
    // Manifest artifact optional in clean CI checkouts without src/ashtadhyayi_data
  }

  const engine = new ShastraGrammarEngine();
  const candidateFiles = customDir
    ? (await collectJsonFiles(contentDir)).sort()
    : [
        ...(await collectJsonFiles(path.join(contentDir, 'ramayana'))),
        ...(await collectJsonFiles(path.join(contentDir, 'shlok_mala'))),
      ].sort();

  let filesScanned = 0;
  let totalVersesScanned = 0;
  let flaggedVersesCount = 0;
  let totalErrors = 0;
  let totalWarnings = 0;
  let totalArshaNotes = 0;

  const histogram: Record<string, number> = {};
  const auditsByVerseId: Record<string, VerseGrammarAudit> = {};

  for (const filePath of candidateFiles) {
    const relPath = path.relative(contentDir, filePath).split(path.sep).join('/');
    if (!customDir && !ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relPath)) {
      continue; // kandas_meta.json, <kanda>/index.json इत्यादि छोड़ें
    }

    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    const verses = extractCorpusVerses(parsed, relPath);
    filesScanned++;

    for (const v of verses) {
      totalVersesScanned++;
      const audit = engine.auditVerse(v.verseId, v.text);

      if (audit.defects.length > 0) {
        flaggedVersesCount++;
        totalErrors += audit.errorCount;
        totalWarnings += audit.warningCount;
        totalArshaNotes += audit.arshaNoteCount;

        // Omit normalizedText to keep JSON bundle compact; include locator/rawText on ERROR verses for standalone /shodhan/ review
        auditsByVerseId[v.verseId] =
          audit.errorCount > 0
            ? {
                verseId: audit.verseId,
                defects: audit.defects,
                errorCount: audit.errorCount,
                warningCount: audit.warningCount,
                arshaNoteCount: audit.arshaNoteCount,
                relativePath: relPath,
                schemaKind: v.schemaKind,
                textField: v.textField,
                displayRef: v.displayRef,
                domain: v.domain,
                rawText: v.text,
              }
            : {
                verseId: audit.verseId,
                defects: audit.defects,
                errorCount: audit.errorCount,
                warningCount: audit.warningCount,
                arshaNoteCount: audit.arshaNoteCount,
              };

        for (const d of audit.defects) {
          histogram[d.ruleId] = (histogram[d.ruleId] ?? 0) + 1;
        }
      }
    }
  }

  // आवृत्ति के अवरोही क्रम में नियम-हिस्टोग्राम क्रमबद्ध करें
  const sortedHistogram = Object.fromEntries(
    Object.entries(histogram).sort(([, a], [, b]) => b - a)
  );

  const output: GrammarAuditOutput = {
    generatedAt: new Date().toISOString(),
    filesScanned,
    totalVersesScanned,
    flaggedVersesCount,
    totalErrors,
    totalWarnings,
    totalArshaNotes,
    ruleHistogram: sortedHistogram,
    auditsByVerseId,
  };

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(output), 'utf-8');

  console.log(
    `[auditGrammar] Files=${filesScanned} | Scanned=${totalVersesScanned} | Flagged=${flaggedVersesCount} | Errors=${totalErrors} | Warnings=${totalWarnings} | Arsha=${totalArshaNotes}`
  );
  console.log('[auditGrammar] Top Rules:', sortedHistogram);
}

main().catch((err: unknown) => {
  console.error('[auditGrammar] Fatal error:', err);
  process.exit(1);
});
