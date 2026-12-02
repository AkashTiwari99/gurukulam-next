/**
 * src/lib/prosody/shodhanTypes.ts
 *
 * Shared strict TypeScript types for:
 * - Static prosody audit generation (`scripts/generateProsodyAuditsJson.ts`)
 * - `/shodhan` review & issue submission UI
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
  verseId: string;
  relativePath: string;
  schemaKind?: DatasetSchemaKind;
  textField: 'text' | 'sanskrit';
  proposedText: string;
  originalText?: string;
  domain?: CorpusDomain;
  reason?: string;
  vyakaranaRuleIds?: readonly string[];
}

/** Strict allowlist for `content/<relativePath>` writes (blocks any traversal or unexpected target). */
export const ALLOWED_CONTENT_RELATIVE_PATH_RE =
  /^(ramayana\/[a-z0-9_]+\/sarga_\d+\.json|ramayana\/mangala_shloka\.json|shlok_mala\/shlok_mala_\d+\.json)$/;

export const SHODHAN_PAYLOAD_BLOCK_RE =
  /<!--\s*SHODHAN_PAYLOAD_START\s*-->\s*(?:```json\s*)?([\s\S]*?)(?:\s*```)?\s*<!--\s*SHODHAN_PAYLOAD_END\s*-->/;

export const SHODHAN_TITLE_VERSE_ID_RE = /\[पाठ-शोधन\]\s*([A-Za-z0-9_.-]+)/;

/** Extracts `verseId` from a Shodhan GitHub Issue payload block or `[पाठ-शोधन]` title. */
export function extractVerseIdFromIssue(
  body?: string | null,
  title?: string | null
): string | null {
  if (typeof body === 'string' && body.trim()) {
    const match = SHODHAN_PAYLOAD_BLOCK_RE.exec(body);
    if (match && match[1]) {
      try {
        const parsed: unknown = JSON.parse(match[1].trim());
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          const idVal = (parsed as Record<string, unknown>).verseId;
          if (typeof idVal === 'string' && idVal.trim()) {
            return idVal.trim();
          }
        }
      } catch {
        // Fall through to title regex fallback
      }
    }
  }

  if (typeof title === 'string' && title.trim()) {
    const titleMatch = SHODHAN_TITLE_VERSE_ID_RE.exec(title);
    if (titleMatch && titleMatch[1]) {
      return titleMatch[1].trim();
    }
  }

  return null;
}
