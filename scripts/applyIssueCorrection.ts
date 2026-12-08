/**
 * scripts/applyIssueCorrection.ts
 *
 * Parses structured v1 (single-verse) or v2 (`bulk-shodhan`) scholar correction payloads from a
 * GitHub Issue body (`ISSUE_BODY_FILE` or `process.env.ISSUE_BODY`), enforces strict content path
 * allowlisting and symlink-escape guards, protects against duplicate approvals (`ALREADY_APPLIED`)
 * and Unicode NFC stale overwrites (`STALE_CONFLICT`), re-validates `proposedText` with
 * `ShastraDrivenProsodyEngine`, and patches ONLY targeted verse fields inside `content/<relativePath>`
 * while preserving original JSON indentation, line endings, and UTF-8 Devanagari.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ShastraDrivenProsodyEngine,
  type ShastraEngineReport,
} from '../src/lib/prosody/ShastraDrivenProsodyEngine';
import {
  extractShodhanPayloadBlocks,
  extractVerseIdFromIssue,
  extractVerseIdsFromIssue,
  isValidContentRelativePath,
  parseShodhanPayloadBlock,
  type CorpusDomain,
  type DatasetSchemaKind,
  type ShodhanIssuePayload,
  type ShodhanItemValidationResult,
  type ShodhanPayloadErrorCode,
} from '../src/lib/prosody/shodhanTypes';

export { extractVerseIdFromIssue, extractVerseIdsFromIssue };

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

export type BulkPatchStatus = 'APPLIED' | 'PARTIAL_APPLIED' | 'ALREADY_APPLIED' | 'FAILED';

export interface ItemApplyResult {
  readonly verseId: string;
  readonly relativePath: string;
  readonly status: 'APPLIED' | 'ALREADY_APPLIED' | 'STALE_CONFLICT' | 'FAILED';
  readonly meterName?: string;
  readonly detectedMeter?: string;
  readonly errorCode?: string;
  readonly message?: string;
}

export interface BulkApplyReport {
  readonly kind: 'single' | 'bulk';
  readonly overallStatus: BulkPatchStatus;
  readonly totalItems: number;
  readonly appliedCount: number;
  readonly alreadyAppliedCount: number;
  readonly staleConflictCount: number;
  readonly failedCount: number;
  readonly results: readonly ItemApplyResult[];
  readonly modifiedFiles: readonly string[];
}

export type ParsedShodhanIssueItems =
  | {
      readonly ok: true;
      readonly kind: 'single' | 'bulk';
      readonly schemaVersion: 1 | 2;
      readonly items: readonly ShodhanItemValidationResult<ShodhanIssuePayload>[];
    }
  | {
      readonly ok: false;
      readonly errorCode: ShodhanPayloadErrorCode;
      readonly message: string;
    };

export function parseShodhanIssueItems(issueBody: string): ParsedShodhanIssueItems {
  const parsed = parseShodhanPayloadBlock(issueBody, { validateRelativePath: true });
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.kind === 'bulk') {
    return {
      ok: true,
      kind: 'bulk',
      schemaVersion: 2,
      items: parsed.itemResults,
    };
  }
  return {
    ok: true,
    kind: 'single',
    schemaVersion: 1,
    items: [{ ok: true, item: parsed.payload }],
  };
}

export function parseShodhanIssueBody(issueBody: string): ShodhanIssuePayload {
  const parsed = parseShodhanPayloadBlock(issueBody, { validateRelativePath: false });
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }
  if (parsed.kind === 'bulk') {
    throw new Error(
      'SHODHAN_PAYLOAD is a v2 bulk payload; use parseShodhanIssueItems or applyCorrectionsFromIssueBody.'
    );
  }
  return parsed.payload;
}

function isSymlinkPath(targetPath: string): boolean {
  try {
    return fs.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export function validateAndResolveTargetPath(
  relativePath: string,
  repoRoot: string
): { absPath: string; schemaKind: DatasetSchemaKind; expectedTextField: 'text' | 'sanskrit' } {
  if (
    typeof relativePath !== 'string' ||
    relativePath.length === 0 ||
    relativePath.includes('\0') ||
    relativePath.includes('\\') ||
    relativePath.startsWith('/') ||
    /^[A-Za-z]:/.test(relativePath) ||
    relativePath.split('/').some((seg) => seg === '..' || seg === '.' || seg === '') ||
    path.isAbsolute(relativePath) ||
    !isValidContentRelativePath(relativePath)
  ) {
    throw new Error(`Rejected disallowed relativePath: "${relativePath}"`);
  }

  const rawContentRoot = path.resolve(repoRoot, 'content');
  if (isSymlinkPath(rawContentRoot)) {
    throw new Error(`Content root symlink is disallowed: "${relativePath}"`);
  }
  const contentRootExists = fs.existsSync(rawContentRoot);
  const contentRoot = contentRootExists ? fs.realpathSync(rawContentRoot) : rawContentRoot;

  if (contentRootExists && fs.existsSync(repoRoot)) {
    const realRepoRoot = fs.realpathSync(repoRoot);
    if (
      contentRoot !== path.join(realRepoRoot, 'content') &&
      !contentRoot.startsWith(realRepoRoot + path.sep)
    ) {
      throw new Error(`Content root escapes repository root: "${relativePath}"`);
    }
  }

  const absPath = path.resolve(contentRoot, relativePath);
  if (!absPath.startsWith(contentRoot + path.sep)) {
    throw new Error(`Path escapes content root: "${relativePath}"`);
  }

  if (fs.existsSync(absPath)) {
    const realTarget = fs.realpathSync(absPath);
    if (!realTarget.startsWith(contentRoot + path.sep)) {
      throw new Error(`Symlink escapes content root: "${relativePath}"`);
    }
    if (isSymlinkPath(absPath)) {
      throw new Error(`Symlinks are disallowed for target content files: "${relativePath}"`);
    }
    const realRelative = path.relative(contentRoot, realTarget).split(path.sep).join('/');
    if (!isValidContentRelativePath(realRelative) || realRelative !== relativePath) {
      throw new Error(`Resolved target violates content allowlist: "${relativePath}"`);
    }
  } else {
    if (isSymlinkPath(absPath)) {
      throw new Error(`Dangling symlink disallowed inside content root: "${relativePath}"`);
    }
    let cursor = path.dirname(absPath);
    while (cursor.length > contentRoot.length && cursor.startsWith(contentRoot + path.sep)) {
      if (fs.existsSync(cursor)) {
        const realAncestor = fs.realpathSync(cursor);
        if (realAncestor !== contentRoot && !realAncestor.startsWith(contentRoot + path.sep)) {
          throw new Error(`Symlink ancestor escapes content root: "${relativePath}"`);
        }
        if (isSymlinkPath(cursor)) {
          throw new Error(`Symlink ancestor disallowed inside content root: "${relativePath}"`);
        }
        const realAncestorRel = path.relative(contentRoot, realAncestor).split(path.sep).join('/');
        const expectedAncestorRel = path.relative(contentRoot, cursor).split(path.sep).join('/');
        if (realAncestorRel !== expectedAncestorRel) {
          throw new Error(`Symlink ancestor redirects target inside content root: "${relativePath}"`);
        }
        break;
      }
      if (isSymlinkPath(cursor)) {
        throw new Error(`Dangling symlink ancestor disallowed: "${relativePath}"`);
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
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

  if (payload.schemaKind && payload.schemaKind !== schemaKind) {
    throw new Error(
      `Schema mismatch for "${payload.relativePath}": expected schemaKind "${schemaKind}", got "${payload.schemaKind}".`
    );
  }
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

    const isTargetedGrammarFix =
      typeof payload.originalText === 'string' &&
      !staleByOriginal &&
      Array.isArray(payload.vyakaranaRuleIds) &&
      payload.vyakaranaRuleIds.length > 0;

    const currentReport = currentText.trim()
      ? engine.analyze(currentText, domainHint ? { domain: domainHint } : undefined)
      : null;
    const alreadyValidOnBase =
      !isTargetedGrammarFix &&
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

function extractBestEffortMeta(issueBody: string): { verseId: string; relativePath: string } {
  const blocks = extractShodhanPayloadBlocks(issueBody);
  for (let i = blocks.length - 1; i >= 0; i--) {
    try {
      const parsed: unknown = JSON.parse(blocks[i]);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        const rec = parsed as Record<string, unknown>;
        return {
          verseId:
            typeof rec.verseId === 'string' ? rec.verseId.replace(/[\r\n\0]/g, '').trim() : '',
          relativePath: typeof rec.relativePath === 'string' ? rec.relativePath.trim() : '',
        };
      }
    } catch {
      // Ignore parse error on best-effort extraction
    }
  }
  return { verseId: '', relativePath: '' };
}

export function applyCorrectionsFromIssueBody(
  issueBody: string,
  repoRoot = process.cwd()
): BulkApplyReport {
  const parsed = parseShodhanIssueItems(issueBody);
  if (!parsed.ok) {
    const meta =
      parsed.errorCode === 'VALIDATION_ERROR'
        ? extractBestEffortMeta(issueBody)
        : { verseId: '', relativePath: '' };
    return {
      kind: 'single',
      overallStatus: 'FAILED',
      totalItems: parsed.errorCode === 'SCHEMA_ERROR' ? 0 : 1,
      appliedCount: 0,
      alreadyAppliedCount: 0,
      staleConflictCount: 0,
      failedCount: 1,
      results: [
        {
          verseId: meta.verseId,
          relativePath: meta.relativePath,
          status: 'FAILED',
          errorCode: parsed.errorCode,
          message: parsed.message,
        },
      ],
      modifiedFiles: [],
    };
  }

  let appliedCount = 0;
  let alreadyAppliedCount = 0;
  let staleConflictCount = 0;
  let failedCount = 0;
  const results: ItemApplyResult[] = [];
  const modifiedFilesSet = new Set<string>();

  for (const entry of parsed.items) {
    if (!entry.ok) {
      failedCount++;
      results.push({
        verseId: entry.verseId,
        relativePath: entry.relativePath,
        status: 'FAILED',
        errorCode: entry.errorCode,
        message: entry.message,
      });
      continue;
    }

    const item = entry.item;
    try {
      const res = applyCorrectionToFile(item, repoRoot);
      if (res.status === 'APPLIED') {
        appliedCount++;
        modifiedFilesSet.add(res.relativePath);
        results.push({
          verseId: res.verseId,
          relativePath: res.relativePath,
          status: 'APPLIED',
          meterName: res.meterName,
          ...(res.detectedMeter ? { detectedMeter: res.detectedMeter } : {}),
        });
      } else if (res.status === 'ALREADY_APPLIED') {
        alreadyAppliedCount++;
        results.push({
          verseId: res.verseId,
          relativePath: res.relativePath,
          status: 'ALREADY_APPLIED',
          meterName: res.meterName,
        });
      } else {
        staleConflictCount++;
        results.push({
          verseId: res.verseId,
          relativePath: res.relativePath,
          status: 'STALE_CONFLICT',
          meterName: res.meterName,
          errorCode: 'STALE_CONFLICT',
          message:
            'Target verse differs from originalText or is already valid on the base branch.',
        });
      }
    } catch (err) {
      failedCount++;
      const message = err instanceof Error ? err.message : String(err);
      const errorCode = message.includes('Prosody validation failed')
        ? 'PROSODY_ERROR'
        : 'VALIDATION_ERROR';
      results.push({
        verseId: item.verseId,
        relativePath: item.relativePath,
        status: 'FAILED',
        errorCode,
        message,
      });
    }
  }

  let overallStatus: BulkPatchStatus;
  if (appliedCount > 0 && failedCount === 0 && staleConflictCount === 0) {
    overallStatus = 'APPLIED';
  } else if (appliedCount > 0 && (failedCount > 0 || staleConflictCount > 0)) {
    overallStatus = 'PARTIAL_APPLIED';
  } else if (
    appliedCount === 0 &&
    alreadyAppliedCount > 0 &&
    failedCount === 0 &&
    staleConflictCount === 0
  ) {
    overallStatus = 'ALREADY_APPLIED';
  } else {
    overallStatus = 'FAILED';
  }

  return {
    kind: parsed.kind,
    overallStatus,
    totalItems: parsed.items.length,
    appliedCount,
    alreadyAppliedCount,
    staleConflictCount,
    failedCount,
    results,
    modifiedFiles: Array.from(modifiedFilesSet),
  };
}

function stripLineBreaks(value: string): string {
  return value.replace(/[\r\n]/g, '');
}

function writeGithubOutputs(report: BulkApplyReport): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const verseIds = report.results
    .map((r) => stripLineBreaks(r.verseId))
    .filter((id) => id.length > 0);
  const modifiedFiles = report.modifiedFiles
    .map((filePath) => stripLineBreaks(filePath))
    .filter((filePath) => filePath.length > 0);
  const lines = [
    `patch_status=${report.overallStatus}`,
    `applied_count=${report.appliedCount}`,
    `already_applied_count=${report.alreadyAppliedCount}`,
    `stale_conflict_count=${report.staleConflictCount}`,
    `failed_count=${report.failedCount}`,
    `verse_id=${stripLineBreaks(verseIds[0] ?? '')}`,
    `verse_ids=${stripLineBreaks(verseIds.join(','))}`,
    `modified_files=${stripLineBreaks(modifiedFiles.join(','))}`,
  ];
  fs.appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');
}

function main(): void {
  const issueBodyFile = process.env.ISSUE_BODY_FILE?.trim();
  const issueBody = issueBodyFile
    ? fs.readFileSync(issueBodyFile, 'utf8')
    : (process.env.ISSUE_BODY ?? '');

  const report = applyCorrectionsFromIssueBody(issueBody, process.cwd());

  const reportJsonPath = process.env.REPORT_JSON_PATH?.trim();
  if (reportJsonPath) {
    fs.mkdirSync(path.dirname(reportJsonPath), { recursive: true });
    fs.writeFileSync(reportJsonPath, JSON.stringify(report, null, 2), 'utf8');
  }

  writeGithubOutputs(report);
  console.log(JSON.stringify(report));

  if (report.overallStatus === 'FAILED') {
    process.exitCode = 1;
  }
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]).endsWith('applyIssueCorrection.ts');

if (isDirectExecution) {
  main();
}
