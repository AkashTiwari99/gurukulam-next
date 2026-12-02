/**
 * scripts/applyIssueCorrection.ts
 *
 * Parses a structured scholar correction payload from a GitHub Issue body (`process.env.ISSUE_BODY`),
 * enforces strict content path allowlisting (blocking any path traversal), re-validates
 * `proposedText` with `ShastraDrivenProsodyEngine`, and patches ONLY the targeted verse field
 * inside `content/<relativePath>` while preserving original JSON indentation & UTF-8 Devanagari.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ShastraDrivenProsodyEngine,
  type ShastraEngineReport,
} from '../src/lib/prosody/ShastraDrivenProsodyEngine';
import {
  ALLOWED_CONTENT_RELATIVE_PATH_RE,
  type CorpusDomain,
  type DatasetSchemaKind,
  type ShodhanIssuePayload,
} from '../src/lib/prosody/shodhanTypes';

export interface ApplyCorrectionResult {
  relativePath: string;
  verseId: string;
  textField: 'text' | 'sanskrit';
  meterName: string;
  validationReport: ShastraEngineReport;
}

const PAYLOAD_BLOCK_RE =
  /<!--\s*SHODHAN_PAYLOAD_START\s*-->\s*(?:```json\s*)?([\s\S]*?)(?:\s*```)?\s*<!--\s*SHODHAN_PAYLOAD_END\s*-->/;

export function parseShodhanIssueBody(issueBody: string): ShodhanIssuePayload {
  if (!issueBody || typeof issueBody !== 'string') {
    throw new Error('Missing or empty ISSUE_BODY.');
  }
  const match = PAYLOAD_BLOCK_RE.exec(issueBody);
  if (!match || !match[1]) {
    throw new Error('Could not find <!-- SHODHAN_PAYLOAD_START --> ... <!-- SHODHAN_PAYLOAD_END --> block in ISSUE_BODY.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[1].trim());
  } catch (err) {
    throw new Error(
      `Invalid JSON inside SHODHAN_PAYLOAD block: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('SHODHAN_PAYLOAD JSON must be an object.');
  }

  const obj = parsed as Record<string, unknown>;
  const verseId = obj.verseId;
  const relativePath = obj.relativePath;
  const textField = obj.textField;
  const proposedText = obj.proposedText;
  const schemaKind = obj.schemaKind;
  const reason = obj.reason;

  if (typeof verseId !== 'string' || !verseId.trim()) {
    throw new Error('SHODHAN_PAYLOAD missing non-empty string "verseId".');
  }
  if (typeof relativePath !== 'string' || !relativePath.trim()) {
    throw new Error('SHODHAN_PAYLOAD missing non-empty string "relativePath".');
  }
  if (textField !== 'text' && textField !== 'sanskrit') {
    throw new Error('SHODHAN_PAYLOAD "textField" must be "text" or "sanskrit".');
  }
  if (typeof proposedText !== 'string' || !proposedText.trim()) {
    throw new Error('SHODHAN_PAYLOAD missing non-empty string "proposedText".');
  }

  const validatedSchema: DatasetSchemaKind | undefined =
    schemaKind === 'ramayana_sarga' ||
    schemaKind === 'mangala_shloka' ||
    schemaKind === 'shlok_mala'
      ? schemaKind
      : undefined;

  return {
    verseId: verseId.trim(),
    relativePath: relativePath.trim(),
    textField,
    proposedText,
    ...(validatedSchema ? { schemaKind: validatedSchema } : {}),
    ...(typeof reason === 'string' && reason.trim() ? { reason: reason.trim() } : {}),
  };
}

export function validateAndResolveTargetPath(
  relativePath: string,
  repoRoot: string
): { absPath: string; schemaKind: DatasetSchemaKind; expectedTextField: 'text' | 'sanskrit' } {
  if (
    relativePath.includes('..') ||
    relativePath.includes('\\') ||
    path.isAbsolute(relativePath) ||
    !ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relativePath)
  ) {
    throw new Error(`Rejected disallowed relativePath: "${relativePath}"`);
  }

  const contentRoot = path.resolve(repoRoot, 'content');
  const absPath = path.resolve(contentRoot, relativePath);
  if (!absPath.startsWith(contentRoot + path.sep)) {
    throw new Error(`Path escapes content root: "${relativePath}"`);
  }

  const schemaKind: DatasetSchemaKind =
    relativePath === 'ramayana/mangala_shloka.json'
      ? 'mangala_shloka'
      : relativePath.startsWith('shlok_mala/')
      ? 'shlok_mala'
      : 'ramayana_sarga';

  const expectedTextField: 'text' | 'sanskrit' =
    schemaKind === 'shlok_mala' ? 'sanskrit' : 'text';

  return { absPath, schemaKind, expectedTextField };
}

function detectJsonIndent(rawJson: string): string | number {
  const lines = rawJson.split(/\r?\n/);
  for (let i = 1; i < Math.min(lines.length, 30); i++) {
    const m = /^([ \t]+)"/.exec(lines[i]);
    if (m && m[1]) {
      return m[1].startsWith('\t') ? '\t' : m[1].length;
    }
  }
  return 2;
}

export function applyCorrectionFromIssueBody(
  issueBody: string,
  repoRoot = process.cwd()
): ApplyCorrectionResult {
  const payload = parseShodhanIssueBody(issueBody);
  const { absPath, schemaKind, expectedTextField } = validateAndResolveTargetPath(
    payload.relativePath,
    repoRoot
  );

  if (payload.textField !== expectedTextField) {
    throw new Error(
      `Schema mismatch for "${payload.relativePath}": expected textField "${expectedTextField}", got "${payload.textField}".`
    );
  }
  if (!fs.existsSync(absPath)) {
    throw new Error(`Target content file does not exist: ${payload.relativePath}`);
  }

  // Re-validate proposedText with ShastraDrivenProsodyEngine before writing
  const engine = new ShastraDrivenProsodyEngine();
  const domainHint: CorpusDomain | undefined =
    schemaKind === 'ramayana_sarga' ? 'ARSHA' : undefined;
  const validationReport = engine.analyze(
    payload.proposedText,
    domainHint ? { domain: domainHint } : undefined
  );

  if (!validationReport.isValid) {
    throw new Error(
      `Prosody validation failed for "${payload.verseId}" (meter=${validationReport.meterName}): proposedText does not form a valid Shastra meter.`
    );
  }

  const rawFile = fs.readFileSync(absPath, 'utf8');
  const indent = detectJsonIndent(rawFile);
  const hasTrailingNewline = rawFile.endsWith('\n');
  const lineEnding = rawFile.includes('\r\n') ? '\r\n' : '\n';

  const parsed: unknown = JSON.parse(rawFile);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON object in ${payload.relativePath}`);
  }

  const rootObj = parsed as Record<string, unknown>;
  const arrayKey = schemaKind === 'shlok_mala' ? 'shlokas' : 'verses';
  const list = rootObj[arrayKey];
  if (!Array.isArray(list)) {
    throw new Error(`Missing "${arrayKey}" array in ${payload.relativePath}`);
  }

  let updated = false;
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    if (rec.id === payload.verseId) {
      if (schemaKind === 'ramayana_sarga' && rec.type !== 'shloka') {
        throw new Error(`Target entry "${payload.verseId}" is not of type "shloka".`);
      }
      rec[expectedTextField] = payload.proposedText;
      updated = true;
      break;
    }
  }

  if (!updated) {
    throw new Error(`Verse ID "${payload.verseId}" not found in ${payload.relativePath}`);
  }

  let serialized = JSON.stringify(rootObj, null, indent);
  if (lineEnding === '\r\n') {
    serialized = serialized.replace(/\n/g, '\r\n');
  }
  if (hasTrailingNewline) {
    serialized += lineEnding;
  }

  fs.writeFileSync(absPath, serialized, 'utf8');

  return {
    relativePath: payload.relativePath,
    verseId: payload.verseId,
    textField: expectedTextField,
    meterName: validationReport.meterName,
    validationReport,
  };
}

function main(): void {
  const issueBody = process.env.ISSUE_BODY ?? '';
  const result = applyCorrectionFromIssueBody(issueBody, process.cwd());
  console.log(
    `Patched ${result.verseId} (${result.textField}) in ${result.relativePath} [meter=${result.meterName}]`
  );
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]).endsWith('applyIssueCorrection.ts');

if (isDirectExecution) {
  main();
}
