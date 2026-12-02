/**
 * scripts/generateProsodyAuditsJson.ts
 *
 * Scans `content/ramayana/` (excluding `kandas_meta.json` and `index.json`) and
 * `content/shlok_mala/` using ShastraDrivenProsodyEngine v6.1, producing `public/prosody-audits.json`
 * containing ONLY flagged verses (`ERROR` | `YATI_WARNING`) for GitHub-only `/shodhan` review.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ShastraDrivenProsodyEngine,
  type ShastraEngineReport,
  type ShikshaSyllable,
} from '../src/lib/prosody/ShastraDrivenProsodyEngine';
import {
  ALLOWED_CONTENT_RELATIVE_PATH_RE,
  type CorpusDomain,
  type DatasetSchemaKind,
  type StaticAuditBundle,
  type StaticAuditItem,
} from '../src/lib/prosody/shodhanTypes';

interface RamayanaVerseRecord {
  id?: unknown;
  type?: unknown;
  number?: unknown;
  text?: unknown;
}

interface RamayanaFileData {
  verses?: unknown;
}

interface ShlokMalaRecord {
  id?: unknown;
  badge?: unknown;
  sanskrit?: unknown;
}

interface ShlokMalaFileData {
  shlokas?: unknown;
}

function collectJsonFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsonFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(full);
    }
  }
  return results;
}

function formatPadaText(rawLines: readonly string[], syls: readonly ShikshaSyllable[]): string {
  if (syls.length === 0) return '';
  const byLine = new Map<number, { start: number; end: number }>();
  for (const s of syls) {
    const prev = byLine.get(s.lineIndex);
    if (!prev) {
      byLine.set(s.lineIndex, { start: s.charStart, end: s.charEnd });
    } else {
      prev.start = Math.min(prev.start, s.charStart);
      prev.end = Math.max(prev.end, s.charEnd);
    }
  }
  const segments: string[] = [];
  const sortedLines = Array.from(byLine.keys()).sort((a, b) => a - b);
  for (const lineIdx of sortedLines) {
    const span = byLine.get(lineIdx);
    const lineText = rawLines[lineIdx];
    if (span && lineText !== undefined) {
      segments.push(lineText.slice(span.start, span.end).trim());
    }
  }
  return segments.filter(Boolean).join(' ');
}

function buildAuditExplanation(report: ShastraEngineReport): string {
  if (report.isValid && report.yatiWarnings.length > 0) {
    return report.yatiWarnings.map((w) => w.message).join(' | ');
  }
  const sylCounts = report.padas.map((p) => p.syllables.length);
  const failedIndices = report.padas.filter((p) => !p.isValid).map((p) => p.padaIndex + 1);
  if (failedIndices.length > 0) {
    const notes = report.padas
      .filter((p) => !p.isValid && p.note)
      .map((p) => `पाद ${p.padaIndex + 1}: ${p.note}`);
    const base = `छन्दः '${report.meterName}' (अक्षर-संख्या: [${sylCounts.join(', ')}]) में पाद ${failedIndices.join(', ')} असङ्गत है।`;
    return notes.length > 0 ? `${base} ${notes.join('; ')}` : base;
  }
  return `अपरिचित छन्दः-विन्यास (अक्षर-संख्या: [${sylCounts.join(', ')}])।`;
}

export function generateProsodyAuditBundle(repoRoot = process.cwd()): StaticAuditBundle {
  const contentDir = path.join(repoRoot, 'content');
  const ramayanaDir = path.join(contentDir, 'ramayana');
  const shlokMalaDir = path.join(contentDir, 'shlok_mala');

  const candidateFiles = [
    ...collectJsonFilesRecursive(ramayanaDir),
    ...collectJsonFilesRecursive(shlokMalaDir),
  ].sort();

  const engine = new ShastraDrivenProsodyEngine();
  const flaggedVerses: StaticAuditItem[] = [];

  let filesScanned = 0;
  let totalVerses = 0;
  let validVerses = 0;
  let shastraLicenseCount = 0;
  let yatiWarningCount = 0;
  let errorCount = 0;

  for (const absPath of candidateFiles) {
    const relPath = path.relative(contentDir, absPath).split(path.sep).join('/');
    if (!ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relPath)) {
      continue; // Skips kandas_meta.json, <kanda>/index.json, etc.
    }

    const rawJson = fs.readFileSync(absPath, 'utf8');
    const parsed: unknown = JSON.parse(rawJson);
    if (typeof parsed !== 'object' || parsed === null) continue;

    filesScanned++;

    const schemaKind: DatasetSchemaKind =
      relPath === 'ramayana/mangala_shloka.json'
        ? 'mangala_shloka'
        : relPath.startsWith('shlok_mala/')
        ? 'shlok_mala'
        : 'ramayana_sarga';

    if (schemaKind === 'ramayana_sarga' || schemaKind === 'mangala_shloka') {
      const versesRaw = (parsed as RamayanaFileData).verses;
      if (!Array.isArray(versesRaw)) continue;

      for (const item of versesRaw) {
        if (typeof item !== 'object' || item === null) continue;
        const v = item as RamayanaVerseRecord;

        // Skip non-shloka entries inside sarga_*.json
        if (schemaKind === 'ramayana_sarga' && v.type !== 'shloka') {
          continue;
        }
        if (typeof v.id !== 'string' || typeof v.text !== 'string' || !v.text.trim()) {
          continue;
        }

        totalVerses++;
        const domainHint: CorpusDomain | undefined =
          schemaKind === 'ramayana_sarga' ? 'ARSHA' : undefined;
        const report = engine.analyze(
          v.text,
          domainHint ? { domain: domainHint } : undefined
        );

        const hasLicense = report.firedShastraRules.some(
          (r) => r.outcome === 'SHASTRA_LICENSE_APPLIED'
        );
        if (hasLicense) shastraLicenseCount++;

        if (report.isValid && report.yatiWarnings.length === 0) {
          validVerses++;
          continue;
        }

        const severity = !report.isValid ? 'ERROR' : 'YATI_WARNING';
        if (severity === 'ERROR') errorCount++;
        else yatiWarningCount++;

        const rawLines = v.text.split('\n');
        flaggedVerses.push({
          verseId: v.id,
          relativePath: relPath,
          schemaKind,
          textField: 'text',
          displayRef:
            typeof v.number === 'string' || typeof v.number === 'number'
              ? String(v.number)
              : v.id,
          domain: report.domain,
          meterName: report.meterSanskrit
            ? `${report.meterName} (${report.meterSanskrit})`
            : report.meterName,
          severity,
          rawText: v.text,
          padas: report.padas.map((p) => formatPadaText(rawLines, p.syllables)),
          explanation: buildAuditExplanation(report),
          firedShastraRules: report.firedShastraRules,
        });
      }
    } else {
      const shlokasRaw = (parsed as ShlokMalaFileData).shlokas;
      if (!Array.isArray(shlokasRaw)) continue;

      for (const item of shlokasRaw) {
        if (typeof item !== 'object' || item === null) continue;
        const s = item as ShlokMalaRecord;
        if (typeof s.id !== 'string' || typeof s.sanskrit !== 'string' || !s.sanskrit.trim()) {
          continue;
        }

        totalVerses++;
        const report = engine.analyze(s.sanskrit);
        const hasLicense = report.firedShastraRules.some(
          (r) => r.outcome === 'SHASTRA_LICENSE_APPLIED'
        );
        if (hasLicense) shastraLicenseCount++;

        if (report.isValid && report.yatiWarnings.length === 0) {
          validVerses++;
          continue;
        }

        const severity = !report.isValid ? 'ERROR' : 'YATI_WARNING';
        if (severity === 'ERROR') errorCount++;
        else yatiWarningCount++;

        const rawLines = s.sanskrit.split('\n');
        flaggedVerses.push({
          verseId: s.id,
          relativePath: relPath,
          schemaKind,
          textField: 'sanskrit',
          displayRef: typeof s.badge === 'string' && s.badge.trim() ? s.badge : s.id,
          domain: report.domain,
          meterName: report.meterSanskrit
            ? `${report.meterName} (${report.meterSanskrit})`
            : report.meterName,
          severity,
          rawText: s.sanskrit,
          padas: report.padas.map((p) => formatPadaText(rawLines, p.syllables)),
          explanation: buildAuditExplanation(report),
          firedShastraRules: report.firedShastraRules,
        });
      }
    }
  }

  flaggedVerses.sort((a, b) => {
    const pathCmp = a.relativePath.localeCompare(b.relativePath);
    if (pathCmp !== 0) return pathCmp;
    return a.verseId.localeCompare(b.verseId);
  });

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      filesScanned,
      totalVerses,
      validVerses,
      shastraLicenseCount,
      yatiWarningCount,
      errorCount,
      flaggedCount: flaggedVerses.length,
    },
    flaggedVerses,
  };
}

function main(): void {
  const repoRoot = process.cwd();
  const bundle = generateProsodyAuditBundle(repoRoot);
  const outDir = path.join(repoRoot, 'public');
  const outPath = path.join(outDir, 'prosody-audits.json');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');

  console.log('Prosody audit generated:', path.relative(repoRoot, outPath));
  console.log('Summary:', JSON.stringify(bundle.summary));
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]).endsWith('generateProsodyAuditsJson.ts');

if (isDirectExecution) {
  main();
}
