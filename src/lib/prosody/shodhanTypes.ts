/**
 * src/lib/prosody/shodhanTypes.ts
 *
 * Shared strict TypeScript types and versioned payload helpers for:
 * - Static prosody audit generation (`scripts/generateProsodyAuditsJson.ts`)
 * - `/shodhan` review & bulk/single issue submission UI
 * - GitHub Issue JSON patcher (`scripts/applyIssueCorrection.ts`)
 */

import type { ProsodyDomain, ShastraRuleTrace } from './ShastraDrivenProsodyEngine';

export type CorpusDomain = ProsodyDomain;
export type FiredShastraTrace = ShastraRuleTrace;
export type DatasetSchemaKind = 'ramayana_sarga' | 'mangala_shloka' | 'shlok_mala';
export type AuditSeverity = 'ERROR' | 'YATI_WARNING';

export interface StaticAuditItem {
  verseId: string;
  /** Strict relative path under `content/`, e.g. `ramayana/balakanda/sarga_1.json`. */
  relativePath: string;
  schemaKind: DatasetSchemaKind;
  textField: 'text' | 'sanskrit';
  /** Display reference such as `1.1.1` or `श्लोक 1`. */
  displayRef: string;
  domain: CorpusDomain;
  meterName: string;
  severity: AuditSeverity;
  /** Exact raw verse text preserving dandas and verse number (`॥ 1.1.1 ॥`). */
  rawText: string;
  padas: readonly string[];
  explanation: string;
  firedShastraRules: readonly FiredShastraTrace[];
}

export interface StaticAuditSummary {
  filesScanned: number;
  totalVerses: number;
  validVerses: number;
  shastraLicenseCount: number;
  yatiWarningCount: number;
  errorCount: number;
  flaggedCount: number;
}

export interface StaticAuditBundle {
  generatedAt: string;
  summary: StaticAuditSummary;
  flaggedVerses: readonly StaticAuditItem[];
}

export interface ShodhanIssuePayload {
  readonly verseId: string;
  readonly relativePath: string;
  readonly schemaKind?: DatasetSchemaKind;
  readonly textField: 'text' | 'sanskrit';
  readonly proposedText: string;
  readonly originalText?: string;
  readonly domain?: CorpusDomain;
  readonly reason?: string;
  readonly vyakaranaRuleIds?: readonly string[];
}

export const SHODHAN_BULK_SCHEMA_VERSION = 2 as const;

export interface ShodhanBulkItem {
  readonly verseId: string;
  readonly relativePath: string;
  readonly schemaKind?: DatasetSchemaKind;
  readonly textField: 'text' | 'sanskrit';
  /** Required in v2 payloads for Unicode NFC stale-edit verification. */
  readonly originalText: string;
  readonly proposedText: string;
  readonly domain?: CorpusDomain;
  readonly reason?: string;
  readonly vyakaranaRuleIds?: readonly string[];
}

export interface ShodhanBulkIssuePayload {
  readonly schemaVersion: typeof SHODHAN_BULK_SCHEMA_VERSION;
  readonly kind: 'bulk-shodhan';
  readonly submittedAt?: string;
  readonly items: readonly ShodhanBulkItem[];
}

export type ShodhanPayloadErrorCode = 'SCHEMA_ERROR' | 'VALIDATION_ERROR';

export type ShodhanItemValidationResult<TItem extends ShodhanIssuePayload = ShodhanIssuePayload> =
  | {
      readonly ok: true;
      readonly item: TItem;
    }
  | {
      readonly ok: false;
      readonly verseId: string;
      readonly relativePath: string;
      readonly errorCode: 'VALIDATION_ERROR';
      readonly message: string;
    };

export type ParsedShodhanPayload =
  | {
      readonly ok: true;
      readonly kind: 'single';
      readonly schemaVersion: 1;
      readonly payload: ShodhanIssuePayload;
    }
  | {
      readonly ok: true;
      readonly kind: 'bulk';
      readonly schemaVersion: typeof SHODHAN_BULK_SCHEMA_VERSION;
      readonly submittedAt?: string;
      readonly payload: ShodhanBulkIssuePayload;
      readonly itemResults: readonly ShodhanItemValidationResult<ShodhanBulkItem>[];
      readonly hasItemErrors: boolean;
    }
  | {
      readonly ok: false;
      readonly errorCode: ShodhanPayloadErrorCode;
      readonly message: string;
    };

/** Strict allowlist for `content/<relativePath>` writes (blocks any traversal or unexpected target). */
export const ALLOWED_CONTENT_RELATIVE_PATH_RE =
  /^(ramayana\/[a-z0-9_]+\/sarga_\d+\.json|ramayana\/mangala_shloka\.json|shlok_mala\/shlok_mala_\d+\.json)$/;

export const SHODHAN_PAYLOAD_BLOCK_RE =
  /<!--\s*SHODHAN_PAYLOAD_START\s*-->\s*(?:```(?:[A-Za-z0-9_-]+)?\s*)?([\s\S]*?)(?:\s*```)?\s*<!--\s*SHODHAN_PAYLOAD_END\s*-->/;

export const SHODHAN_TITLE_VERSE_ID_RE = /\[पाठ-शोधन\]\s*([A-Za-z0-9_.-]+)/;

const VERSE_ID_CONTROL_CHAR_RE = /[\r\n\0]/;

function unwrapShodhanPayloadFence(rawInner: string): string {
  const trimmed = rawInner.trim();
  if (trimmed.startsWith('```')) {
    const fencedMatch =
      /^```(?:[A-Za-z0-9_-]+)?[ \t]*(?:\r?\n)?([\s\S]*?)\r?\n?[ \t]*```$/.exec(trimmed);
    if (fencedMatch && fencedMatch[1] !== undefined) {
      return fencedMatch[1].trim();
    }
  }
  return trimmed;
}

/**
 * Extracts all `<!-- SHODHAN_PAYLOAD_START --> ... <!-- SHODHAN_PAYLOAD_END -->` block contents
 * in document order, pairing each END marker with its nearest preceding START marker and
 * unwrapping optional Markdown code fences (` ```json ` or ` ``` `).
 */
export function extractShodhanPayloadBlocks(issueBody: string): string[] {
  if (!issueBody || typeof issueBody !== 'string') {
    return [];
  }
  const markerRe = /<!--\s*(SHODHAN_PAYLOAD_START|SHODHAN_PAYLOAD_END)\s*-->/g;
  const blocks: string[] = [];
  let activeStartContentIdx: number | null = null;
  let match: RegExpExecArray | null;

  while ((match = markerRe.exec(issueBody)) !== null) {
    if (match[1] === 'SHODHAN_PAYLOAD_START') {
      activeStartContentIdx = match.index + match[0].length;
    } else if (match[1] === 'SHODHAN_PAYLOAD_END' && activeStartContentIdx !== null) {
      blocks.push(unwrapShodhanPayloadFence(issueBody.slice(activeStartContentIdx, match.index)));
      activeStartContentIdx = null;
    }
  }

  return blocks;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidContentRelativePath(relativePath: string): boolean {
  if (!relativePath || relativePath.includes('\0') || relativePath.includes('\\') || relativePath.includes('..')) {
    return false;
  }
  return ALLOWED_CONTENT_RELATIVE_PATH_RE.test(relativePath);
}

export interface ValidateShodhanItemOptions {
  readonly requireOriginalText: boolean;
  readonly validateRelativePath?: boolean;
  readonly seenVerseIds?: Set<string>;
}

export function validateShodhanPayloadItem(
  rawItem: unknown,
  options: ValidateShodhanItemOptions & { readonly requireOriginalText: true }
): ShodhanItemValidationResult<ShodhanBulkItem>;
export function validateShodhanPayloadItem(
  rawItem: unknown,
  options: ValidateShodhanItemOptions
): ShodhanItemValidationResult<ShodhanIssuePayload>;
export function validateShodhanPayloadItem(
  rawItem: unknown,
  options: ValidateShodhanItemOptions
): ShodhanItemValidationResult<ShodhanIssuePayload> {
  if (!isPlainRecord(rawItem)) {
    return {
      ok: false,
      verseId: '',
      relativePath: '',
      errorCode: 'VALIDATION_ERROR',
      message: 'SHODHAN_PAYLOAD item must be a JSON object.',
    };
  }

  const rawVerseIdString = typeof rawItem.verseId === 'string' ? rawItem.verseId : '';
  const hasVerseIdControlChars = VERSE_ID_CONTROL_CHAR_RE.test(rawVerseIdString);
  const rawVerseId = rawVerseIdString.trim();
  const rawRelativePath =
    typeof rawItem.relativePath === 'string' ? rawItem.relativePath.trim() : '';

  if (!rawVerseId) {
    return {
      ok: false,
      verseId: '',
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: 'SHODHAN_PAYLOAD missing non-empty string "verseId".',
    };
  }

  if (hasVerseIdControlChars) {
    return {
      ok: false,
      verseId: rawVerseId.replace(/[\r\n\0]/g, ''),
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: 'SHODHAN_PAYLOAD "verseId" must not contain control characters (CR, LF, NUL).',
    };
  }

  if (options.seenVerseIds) {
    if (options.seenVerseIds.has(rawVerseId)) {
      return {
        ok: false,
        verseId: rawVerseId,
        relativePath: rawRelativePath,
        errorCode: 'VALIDATION_ERROR',
        message: `Duplicate verseId "${rawVerseId}" in bulk SHODHAN_PAYLOAD.`,
      };
    }
    options.seenVerseIds.add(rawVerseId);
  }

  if (!rawRelativePath) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: '',
      errorCode: 'VALIDATION_ERROR',
      message: `SHODHAN_PAYLOAD for "${rawVerseId}" missing non-empty string "relativePath".`,
    };
  }

  if (options.validateRelativePath && !isValidContentRelativePath(rawRelativePath)) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `Rejected disallowed relativePath: "${rawRelativePath}"`,
    };
  }

  const textField = rawItem.textField;
  if (textField !== 'text' && textField !== 'sanskrit') {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `SHODHAN_PAYLOAD "textField" for "${rawVerseId}" must be "text" or "sanskrit".`,
    };
  }

  const proposedText = rawItem.proposedText;
  if (typeof proposedText !== 'string' || !proposedText.trim()) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `SHODHAN_PAYLOAD for "${rawVerseId}" missing non-empty string "proposedText".`,
    };
  }

  const originalText = rawItem.originalText;
  const hasOriginalText = typeof originalText === 'string' && originalText.trim().length > 0;
  if (options.requireOriginalText && !hasOriginalText) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `Bulk v2 SHODHAN_PAYLOAD item "${rawVerseId}" requires non-empty string "originalText".`,
    };
  }

  const schemaKind = rawItem.schemaKind;
  if (
    schemaKind !== undefined &&
    schemaKind !== 'ramayana_sarga' &&
    schemaKind !== 'mangala_shloka' &&
    schemaKind !== 'shlok_mala'
  ) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `SHODHAN_PAYLOAD for "${rawVerseId}" has invalid "schemaKind".`,
    };
  }

  const domain = rawItem.domain;
  if (
    domain !== undefined &&
    domain !== 'ARSHA' &&
    domain !== 'CLASSICAL' &&
    domain !== 'VEDIC'
  ) {
    return {
      ok: false,
      verseId: rawVerseId,
      relativePath: rawRelativePath,
      errorCode: 'VALIDATION_ERROR',
      message: `SHODHAN_PAYLOAD for "${rawVerseId}" has invalid "domain".`,
    };
  }

  const vyakaranaRuleIds: string[] = Array.isArray(rawItem.vyakaranaRuleIds)
    ? rawItem.vyakaranaRuleIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim())
    : [];

  const reason = typeof rawItem.reason === 'string' && rawItem.reason.trim() ? rawItem.reason.trim() : undefined;

  const validatedItem: ShodhanIssuePayload = {
    verseId: rawVerseId,
    relativePath: rawRelativePath,
    textField,
    proposedText,
    ...(hasOriginalText ? { originalText } : {}),
    ...(domain ? { domain } : {}),
    ...(schemaKind ? { schemaKind } : {}),
    ...(reason ? { reason } : {}),
    ...(vyakaranaRuleIds.length > 0 ? { vyakaranaRuleIds } : {}),
  };

  return {
    ok: true,
    item: validatedItem,
  };
}

export interface ParseShodhanPayloadOptions {
  readonly validateRelativePath?: boolean;
}

/**
 * Parses and validates raw JSON extracted from a `SHODHAN_PAYLOAD` block.
 * Supports both v1 single-verse payloads and v2 `bulk-shodhan` payloads.
 */
export function parseShodhanPayloadJson(
  rawJson: string,
  options?: ParseShodhanPayloadOptions
): ParsedShodhanPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.trim());
  } catch (err) {
    return {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message: `SCHEMA_ERROR: Invalid JSON inside SHODHAN_PAYLOAD block: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message: 'SCHEMA_ERROR: SHODHAN_PAYLOAD JSON must be an object.',
    };
  }

  const schemaVersion = parsed.schemaVersion;
  if (schemaVersion !== undefined && schemaVersion !== 1 && schemaVersion !== SHODHAN_BULK_SCHEMA_VERSION) {
    return {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message: `SCHEMA_ERROR: Unsupported schemaVersion "${String(schemaVersion)}". Expected 1 or ${SHODHAN_BULK_SCHEMA_VERSION}.`,
    };
  }

  const looksLikeBulk =
    schemaVersion === SHODHAN_BULK_SCHEMA_VERSION ||
    parsed.kind === 'bulk-shodhan' ||
    Array.isArray(parsed.items);

  if (looksLikeBulk) {
    if (schemaVersion !== SHODHAN_BULK_SCHEMA_VERSION) {
      return {
        ok: false,
        errorCode: 'SCHEMA_ERROR',
        message: `SCHEMA_ERROR: Bulk payload must specify schemaVersion=${SHODHAN_BULK_SCHEMA_VERSION}.`,
      };
    }
    if (parsed.kind !== 'bulk-shodhan') {
      return {
        ok: false,
        errorCode: 'SCHEMA_ERROR',
        message: 'SCHEMA_ERROR: Bulk payload must specify kind="bulk-shodhan".',
      };
    }
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
      return {
        ok: false,
        errorCode: 'SCHEMA_ERROR',
        message: 'SCHEMA_ERROR: Bulk payload "items" must be a non-empty array.',
      };
    }

    const submittedAt =
      typeof parsed.submittedAt === 'string' && parsed.submittedAt.trim()
        ? parsed.submittedAt.trim()
        : undefined;

    const seenVerseIds = new Set<string>();
    const itemResults: ShodhanItemValidationResult<ShodhanBulkItem>[] = [];
    const validItems: ShodhanBulkItem[] = [];
    let hasItemErrors = false;

    for (const rawItem of parsed.items) {
      const res = validateShodhanPayloadItem(rawItem, {
        requireOriginalText: true,
        validateRelativePath: options?.validateRelativePath,
        seenVerseIds,
      });
      itemResults.push(res);
      if (res.ok) {
        validItems.push(res.item);
      } else {
        hasItemErrors = true;
      }
    }

    return {
      ok: true,
      kind: 'bulk',
      schemaVersion: SHODHAN_BULK_SCHEMA_VERSION,
      ...(submittedAt ? { submittedAt } : {}),
      payload: {
        schemaVersion: SHODHAN_BULK_SCHEMA_VERSION,
        kind: 'bulk-shodhan',
        ...(submittedAt ? { submittedAt } : {}),
        items: validItems,
      },
      itemResults,
      hasItemErrors,
    };
  }

  const singleResult = validateShodhanPayloadItem(parsed, {
    requireOriginalText: false,
    validateRelativePath: options?.validateRelativePath,
  });

  if (!singleResult.ok) {
    return {
      ok: false,
      errorCode: singleResult.errorCode,
      message: singleResult.message,
    };
  }

  return {
    ok: true,
    kind: 'single',
    schemaVersion: 1,
    payload: singleResult.item,
  };
}

/**
 * Extracts and validates the `SHODHAN_PAYLOAD` block from a GitHub issue body.
 */
export function parseShodhanPayloadBlock(
  issueBody: string,
  options?: ParseShodhanPayloadOptions
): ParsedShodhanPayload {
  if (!issueBody || typeof issueBody !== 'string') {
    return {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message: 'SCHEMA_ERROR: Missing or empty ISSUE_BODY.',
    };
  }
  const blocks = extractShodhanPayloadBlocks(issueBody);
  if (blocks.length === 0) {
    return {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message:
        'SCHEMA_ERROR: Could not find <!-- SHODHAN_PAYLOAD_START --> ... <!-- SHODHAN_PAYLOAD_END --> block in ISSUE_BODY.',
    };
  }

  let lastResult: ParsedShodhanPayload | null = null;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const parsed = parseShodhanPayloadJson(blocks[i], options);
    if (lastResult === null) {
      lastResult = parsed;
    }
    if (parsed.ok) {
      return parsed;
    }
  }

  return (
    lastResult ?? {
      ok: false,
      errorCode: 'SCHEMA_ERROR',
      message:
        'SCHEMA_ERROR: Could not find <!-- SHODHAN_PAYLOAD_START --> ... <!-- SHODHAN_PAYLOAD_END --> block in ISSUE_BODY.',
    }
  );
}

/**
 * Extracts all distinct `verseId`s from a single or bulk Shodhan GitHub Issue payload block,
 * falling back to `[पाठ-शोधन] <verseId>` in the issue title when the JSON block is missing or malformed.
 */
export function extractVerseIdsFromIssue(
  body?: string | null,
  title?: string | null
): string[] {
  if (typeof body === 'string' && body.trim()) {
    const blocks = extractShodhanPayloadBlocks(body);
    for (let i = blocks.length - 1; i >= 0; i--) {
      try {
        const parsed: unknown = JSON.parse(blocks[i]);
        if (isPlainRecord(parsed)) {
          if (Array.isArray(parsed.items)) {
            const seen = new Set<string>();
            const ids: string[] = [];
            for (const entry of parsed.items) {
              if (!isPlainRecord(entry)) continue;
              const idVal = entry.verseId;
              if (typeof idVal === 'string' && !VERSE_ID_CONTROL_CHAR_RE.test(idVal)) {
                const trimmed = idVal.trim();
                if (trimmed && !seen.has(trimmed)) {
                  seen.add(trimmed);
                  ids.push(trimmed);
                }
              }
            }
            if (ids.length > 0) {
              return ids;
            }
          } else {
            const idVal = parsed.verseId;
            if (typeof idVal === 'string' && !VERSE_ID_CONTROL_CHAR_RE.test(idVal) && idVal.trim()) {
              return [idVal.trim()];
            }
          }
        }
      } catch {
        // Try earlier block or fall through to title regex fallback
      }
    }
  }

  if (typeof title === 'string' && title.trim()) {
    const titleMatch = SHODHAN_TITLE_VERSE_ID_RE.exec(title);
    if (titleMatch && titleMatch[1] && !VERSE_ID_CONTROL_CHAR_RE.test(titleMatch[1])) {
      return [titleMatch[1].trim()];
    }
  }

  return [];
}

/** Extracts the primary `verseId` from a Shodhan GitHub Issue payload block or `[पाठ-शोधन]` title. */
export function extractVerseIdFromIssue(
  body?: string | null,
  title?: string | null
): string | null {
  return extractVerseIdsFromIssue(body, title)[0] ?? null;
}
