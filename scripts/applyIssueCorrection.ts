/**
 * scripts/applyIssueCorrection.ts
 *
 * Parses a structured scholar correction payload from a GitHub Issue body (`process.env.ISSUE_BODY`),
 * enforces strict content path allowlisting (blocking any path traversal), protects against
 * duplicate approvals (`ALREADY_APPLIED`) and stale overwrites (`STALE_CONFLICT`), re-validates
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
  extractVerseIdFromIssue,
  SHODHAN_PAYLOAD_BLOCK_RE,
  type CorpusDomain,
  type DatasetSchemaKind,
  type ShodhanIssuePayload,
} from '../src/lib/prosody/shodhanTypes';

export { extractVerseIdFromIssue };

export type ApplyCorrectionStatus = 'APPLIED' | 'ALREADY_APPLIED' | 'STALE_CONFLICT';

export interface ApplyCorrectionResult {
  status: ApplyCorrectionStatus;
  relativePath: string;
  verseId: string;
  textField: 'text' | 'sanskrit';
  meterName: string;
  detectedMeter?: string;
  currentText?: string;
  validationReport: ShastraEngineReport;
}

export function parseShodhanIssueBody(issueBody: string): ShodhanIssuePayload {
  if (!issueBody || typeof issueBody !== 'string') {
    throw new Error('Missing or empty ISSUE_BODY.');
  }
  const match = SHODHAN_PAYLOAD_BLOCK_RE.exec(issueBody);
  if (!match || !match[1]) {
    throw new Error(
      'Could not find <!-- SHODHAN_PAYLOAD_START --> ... <!-- SHODHAN_PAYLOAD_END --> block in ISSUE_BODY.'
    );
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
  const originalText = obj.originalText;
  const domain = obj.domain;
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

  const validatedDomain: CorpusDomain | undefined =
    domain === 'ARSHA' || domain === 'CLASSICAL' || domain === 'VEDIC'
      ? domain
      : undefined;

  return {
    verseId: verseId.trim(),
    relativePath: relativePath.trim(),
    textField,
    proposedText,
    ...(typeof originalText === 'string' && originalText.trim()
      ? { originalText }
      : {}),
    ...(validatedDomain ? { domain: validatedDomain } : {}),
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

function normalizeTextForComparison(text: string): string {
  return text.trim().normalize('NFC');
}

export function applyCorrectionToFile(
  payload: ShodhanIssuePayload,
  repoRoot = process.cwd()
): ApplyCorrectionResult {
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

  const engine = new ShastraDrivenProsodyEngine();
  const domainHint: CorpusDomain | undefined =
    payload.domain ?? (schemaKind === 'ramayana_sarga' ? 'ARSHA' : undefined);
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

  let targetRec: Record<string, unknown> | null = null;
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    if (rec.id === payload.verseId) {
      if (schemaKind === 'ramayana_sarga' && rec.type !== 'shloka') {
        throw new Error(`Target entry "${payload.verseId}" is not of type "shloka".`);
      }
      targetRec = rec;
      break;
    }
  }

  if (!targetRec) {
    throw new Error(`Verse ID "${payload.verseId}" not found in ${payload.relativePath}`);
  }

  const currentRaw = targetRec[expectedTextField];
  const currentText = typeof currentRaw === 'string' ? currentRaw : '';
  const normCurrent = normalizeTextForComparison(currentText);
  const normProposed = normalizeTextForComparison(payload.proposedText);

  // Case 1: Identical correction already present on target branch
  if (normCurrent === normProposed) {
    return {
      status: 'ALREADY_APPLIED',
      relativePath: payload.relativePath,
      verseId: payload.verseId,
      textField: expectedTextField,
      meterName: validationReport.meterName,
      validationReport,
    };
  }

  // Case 2: Stale conflict guard unless explicitly overridden
  if (process.env.ALLOW_OVERWRITE_VALID !== 'true') {
    const staleByOriginal =
      typeof payload.originalText === 'string' &&
      normCurrent !== normalizeTextForComparison(payload.originalText);

    const currentReport = currentText.trim()
      ? engine.analyze(currentText, domainHint ? { domain: domainHint } : undefined)
      : null;
    const alreadyValidOnBase =
      currentReport !== null &&
      currentReport.isValid === true &&
      currentReport.severity !== 'YATI_WARNING';

    if (staleByOriginal || alreadyValidOnBase) {
      return {
        status: 'STALE_CONFLICT',
        relativePath: payload.relativePath,
        verseId: payload.verseId,
        textField: expectedTextField,
        meterName: validationReport.meterName,
        currentText,
        validationReport,
      };
    }
  }

  // Case 3: Apply verified correction
  targetRec[expectedTextField] = payload.proposedText;

  let serialized = JSON.stringify(rootObj, null, indent);
  if (lineEnding === '\r\n') {
    serialized = serialized.replace(/\n/g, '\r\n');
  }
  if (hasTrailingNewline) {
    serialized += lineEnding;
  }

  fs.writeFileSync(absPath, serialized, 'utf8');

  return {
    status: 'APPLIED',
    relativePath: payload.relativePath,
    verseId: payload.verseId,
    textField: expectedTextField,
    meterName: validationReport.meterName,
    detectedMeter: validationReport.meterSanskrit || validationReport.meterName,
    validationReport,
  };
}

export function applyCorrectionFromIssueBody(
  issueBody: string,
  repoRoot = process.cwd()
): ApplyCorrectionResult {
  const payload = parseShodhanIssueBody(issueBody);
  return applyCorrectionToFile(payload, repoRoot);
}

function writeGithubOutputs(result: ApplyCorrectionResult): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = [
    `patch_status=${result.status}`,
    `verse_id=${result.verseId}`,
    `relative_path=${result.relativePath}`,
  ];
  fs.appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');
}

function main(): void {
  const issueBody = process.env.ISSUE_BODY ?? '';
  const result = applyCorrectionFromIssueBody(issueBody, process.cwd());
  writeGithubOutputs(result);

  console.log(
    JSON.stringify({
      status: result.status,
      verseId: result.verseId,
      relativePath: result.relativePath,
      ...(result.detectedMeter ? { detectedMeter: result.detectedMeter } : {}),
      ...(result.currentText !== undefined ? { currentText: result.currentText } : {}),
    })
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
