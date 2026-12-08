/**
 * src/lib/shodhan/bulkExportHelpers.ts
 *
 * Deterministic v2 bulk `shodhan` payload, Markdown, URL-length safe chunking,
 * and clipboard-fallback export plan builder for `/shodhan`.
 */

import {
  SHODHAN_BULK_SCHEMA_VERSION,
  type CorpusDomain,
  type DatasetSchemaKind,
  type ShodhanBulkIssuePayload,
  type ShodhanBulkItem,
} from '../prosody/shodhanTypes';

export const MAX_GITHUB_ISSUE_URL_CHARS = 6500;
export const MAX_ISSUE_TITLE_CHARS = 200;
export const DEFAULT_GITHUB_OWNER = 'AkashTiwari99';
export const DEFAULT_GITHUB_REPO = 'gurukulam-next';

const CLIPBOARD_FALLBACK_PLACEHOLDER_BODY = [
  '<!-- कृपया यहाँ क्लिपबोर्ड से कॉपी किया गया समूह पाठ-शोधन विवरण पेस्ट करें (Ctrl+V / Cmd+V) -->',
  '',
  'यह समूह पाठ-शोधन प्रस्ताव URL सीमा से बड़ा होने के कारण क्लिपबोर्ड में कॉपी किया गया है।',
  'कृपया नीचे पूर्ण Markdown + JSON पेलोड पेस्ट करें (Ctrl+V / Cmd+V) और इस टिप्पणी को हटा दें।',
].join('\n');

const COMPACT_CLIPBOARD_FALLBACK_BODY =
  'Paste copied bulk shodhan markdown here (Ctrl+V / Cmd+V).';

export interface StagedShodhanDraft {
  readonly verseId: string;
  readonly relativePath: string;
  readonly schemaKind?: DatasetSchemaKind;
  readonly textField: 'text' | 'sanskrit';
  readonly originalText: string;
  readonly proposedText: string;
  readonly displayRef?: string;
  readonly domain?: CorpusDomain;
  readonly meterName?: string;
  readonly reason?: string;
  readonly vyakaranaRuleIds?: readonly string[];
}

export interface BulkShodhanExportOptions {
  readonly owner?: string;
  readonly repo?: string;
  readonly title?: string;
  readonly batchNote?: string;
  readonly submittedAt?: string;
  readonly maxUrlChars?: number;
}

export interface BulkShodhanMarkdownOptions {
  readonly batchNote?: string;
  readonly submittedAt?: string;
  readonly chunkIndex?: number;
  readonly totalChunks?: number;
}

export interface BulkShodhanChunk {
  readonly index: number;
  readonly totalChunks: number;
  readonly title: string;
  readonly issueUrl: string;
  readonly markdownBody: string;
  readonly verseIds: readonly string[];
  readonly payload: ShodhanBulkIssuePayload;
}

export interface BulkShodhanChunkSplitResult {
  readonly chunks: readonly BulkShodhanChunk[];
  readonly oversizedItems: readonly StagedShodhanDraft[];
  readonly oversizedVerseIds: readonly string[];
}

export type BulkShodhanExportMode = 'direct-url' | 'chunked-urls' | 'clipboard-only';

export interface BulkShodhanExportPlan {
  readonly mode: BulkShodhanExportMode;
  readonly requiresClipboardOnly: boolean;
  readonly title: string;
  readonly markdownBody: string;
  readonly payload: ShodhanBulkIssuePayload;
  readonly directUrl: string | null;
  readonly directUrlLength: number;
  readonly clipboardFallbackUrl: string;
  readonly chunks: readonly BulkShodhanChunk[];
  readonly verseIds: readonly string[];
  readonly oversizedVerseIds: readonly string[];
}

function sortAndDedupeDrafts(items: readonly StagedShodhanDraft[]): StagedShodhanDraft[] {
  const byVerseId = new Map<string, StagedShodhanDraft>();
  for (const item of items) {
    const id = item.verseId.trim();
    if (!id) continue;
    byVerseId.set(id, {
      ...item,
      verseId: id,
      relativePath: item.relativePath.trim(),
    });
  }
  return Array.from(byVerseId.values()).sort((a, b) => a.verseId.localeCompare(b.verseId, 'en'));
}

function toBulkItem(draft: StagedShodhanDraft): ShodhanBulkItem {
  const ruleIds = draft.vyakaranaRuleIds
    ? Array.from(
        new Set(draft.vyakaranaRuleIds.map((id) => id.trim()).filter((id) => id.length > 0))
      ).sort((a, b) => a.localeCompare(b, 'en'))
    : [];
  const trimmedReason = draft.reason?.trim();

  return {
    verseId: draft.verseId.trim(),
    relativePath: draft.relativePath.trim(),
    ...(draft.schemaKind ? { schemaKind: draft.schemaKind } : {}),
    textField: draft.textField,
    originalText: draft.originalText,
    proposedText: draft.proposedText,
    ...(draft.domain ? { domain: draft.domain } : {}),
    ...(trimmedReason ? { reason: trimmedReason } : {}),
    ...(ruleIds.length > 0 ? { vyakaranaRuleIds: ruleIds } : {}),
  };
}

function neutralizeHtmlComments(text: string): string {
  return text.replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
}

function escapeMarkdownCell(text: string): string {
  return neutralizeHtmlComments(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function clampTitleText(rawTitle: string, maxChars = MAX_ISSUE_TITLE_CHARS): string {
  const collapsed = rawTitle.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const codepoints = Array.from(collapsed);
  if (codepoints.length <= maxChars) {
    return collapsed;
  }
  if (maxChars <= 1) {
    return codepoints.slice(0, Math.max(0, maxChars)).join('');
  }
  return `${codepoints.slice(0, maxChars - 1).join('').trimEnd()}…`;
}

function buildBulkTitle(
  verseCount: number,
  customTitle?: string,
  chunkInfo?: { readonly index: number; readonly totalChunks: number }
): string {
  const suffix =
    chunkInfo && chunkInfo.totalChunks > 1
      ? ` — भाग ${chunkInfo.index + 1}/${chunkInfo.totalChunks}`
      : '';
  const suffixLen = Array.from(suffix).length;
  const maxBaseChars = Math.max(20, MAX_ISSUE_TITLE_CHARS - suffixLen);
  const rawBase =
    customTitle && customTitle.trim()
      ? customTitle
      : `समूह पाठ-शोधन प्रस्ताव (${verseCount} श्लोक)`;
  const base = clampTitleText(rawBase, maxBaseChars);
  return `${base}${suffix}`;
}

export function buildGithubNewIssueUrl(params: {
  readonly owner?: string;
  readonly repo?: string;
  readonly title: string;
  readonly body: string;
  readonly labels?: string;
}): string {
  const owner = params.owner?.trim() || DEFAULT_GITHUB_OWNER;
  const repo = params.repo?.trim() || DEFAULT_GITHUB_REPO;
  const search = new URLSearchParams({
    title: params.title,
    labels: params.labels ?? 'shodhan',
    body: params.body,
  });
  return `https://github.com/${owner}/${repo}/issues/new?${search.toString()}`;
}

/**
 * Builds a deterministic v2 `ShodhanBulkIssuePayload` sorted by `verseId`.
 */
export function buildBulkShodhanPayload(
  items: readonly StagedShodhanDraft[],
  submittedAt?: string
): ShodhanBulkIssuePayload {
  const sorted = sortAndDedupeDrafts(items);
  const trimmedSubmittedAt = submittedAt?.trim();
  return {
    schemaVersion: SHODHAN_BULK_SCHEMA_VERSION,
    kind: 'bulk-shodhan',
    ...(trimmedSubmittedAt ? { submittedAt: trimmedSubmittedAt } : {}),
    items: sorted.map(toBulkItem),
  };
}

/**
 * Builds a human-readable Markdown summary table + embedded `SHODHAN_PAYLOAD` JSON block.
 */
export function buildBulkShodhanMarkdown(
  items: readonly StagedShodhanDraft[],
  options?: BulkShodhanMarkdownOptions
): string {
  const sorted = sortAndDedupeDrafts(items);
  const payload = buildBulkShodhanPayload(sorted, options?.submittedAt);
  const chunkSuffix =
    options?.totalChunks && options.totalChunks > 1 && options.chunkIndex !== undefined
      ? ` — भाग ${options.chunkIndex + 1}/${options.totalChunks}`
      : '';

  const lines: string[] = [
    `### समूह पाठ-शोधन अनुरोध (${sorted.length} श्लोक${chunkSuffix})`,
    '',
  ];

  const batchNote = options?.batchNote?.trim();
  if (batchNote) {
    lines.push(`- **समूह टिप्पणी:** ${neutralizeHtmlComments(batchNote)}`, '');
  }

  if (sorted.length > 0) {
    lines.push(
      '| क्र. | सन्दर्भ | श्लोक ID | संचिका | छन्दः / टिप्पणी |',
      '|---:|---|---|---|---|'
    );
    sorted.forEach((draft, idx) => {
      const refLabel = escapeMarkdownCell(draft.displayRef || draft.verseId);
      const idLabel = escapeMarkdownCell(draft.verseId);
      const pathLabel = escapeMarkdownCell(draft.relativePath);
      const noteParts: string[] = [];
      if (draft.meterName?.trim()) {
        noteParts.push(draft.meterName.trim());
      }
      if (draft.reason?.trim()) {
        noteParts.push(draft.reason.trim());
      }
      const noteLabel = escapeMarkdownCell(noteParts.join(' — ') || '—');
      lines.push(`| ${idx + 1} | ${refLabel} | \`${idLabel}\` | \`${pathLabel}\` | ${noteLabel} |`);
    });
    lines.push('');
  }

  const serializedPayload = JSON.stringify(payload, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e');

  lines.push(
    '<!-- SHODHAN_PAYLOAD_START -->',
    '```json',
    serializedPayload,
    '```',
    '<!-- SHODHAN_PAYLOAD_END -->'
  );

  return lines.join('\n');
}

function buildChunkRecord(
  group: readonly StagedShodhanDraft[],
  index: number,
  totalChunks: number,
  options?: BulkShodhanExportOptions
): BulkShodhanChunk {
  const title = buildBulkTitle(group.length, options?.title, { index, totalChunks });
  const payload = buildBulkShodhanPayload(group, options?.submittedAt);
  const markdownBody = buildBulkShodhanMarkdown(group, {
    batchNote: options?.batchNote,
    submittedAt: options?.submittedAt,
    chunkIndex: index,
    totalChunks,
  });
  const issueUrl = buildGithubNewIssueUrl({
    owner: options?.owner,
    repo: options?.repo,
    title,
    body: markdownBody,
  });
  return {
    index,
    totalChunks,
    title,
    issueUrl,
    markdownBody,
    verseIds: payload.items.map((item) => item.verseId),
    payload,
  };
}

/**
 * Splits staged drafts into deterministic URL-safe chunks (`<= maxUrlChars` each),
 * isolating any single draft whose standalone issue URL exceeds `maxUrlChars`.
 */
export function splitBulkItemsIntoUrlSafeChunks(
  items: readonly StagedShodhanDraft[],
  options?: BulkShodhanExportOptions
): BulkShodhanChunkSplitResult {
  const maxUrlChars = options?.maxUrlChars ?? MAX_GITHUB_ISSUE_URL_CHARS;
  const sorted = sortAndDedupeDrafts(items);
  if (sorted.length === 0) {
    return { chunks: [], oversizedItems: [], oversizedVerseIds: [] };
  }

  const fittable: StagedShodhanDraft[] = [];
  const oversizedItems: StagedShodhanDraft[] = [];
  const worstCaseTotal = Math.max(10, sorted.length);

  for (const item of sorted) {
    const soloProbe = buildChunkRecord([item], worstCaseTotal - 1, worstCaseTotal, options);
    if (soloProbe.issueUrl.length > maxUrlChars) {
      oversizedItems.push(item);
    } else {
      fittable.push(item);
    }
  }

  const groups: StagedShodhanDraft[][] = [];
  let currentGroup: StagedShodhanDraft[] = [];

  for (const item of fittable) {
    const candidate = [...currentGroup, item];
    const probe = buildChunkRecord(candidate, worstCaseTotal - 1, worstCaseTotal, options);
    if (currentGroup.length > 0 && probe.issueUrl.length > maxUrlChars) {
      groups.push(currentGroup);
      currentGroup = [item];
    } else {
      currentGroup = candidate;
    }
  }

  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  // Re-verify finalized titles/counts against maxUrlChars in case totalChunks digit count shifts
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (group.length > 1) {
      const finalized = buildChunkRecord(group, i, groups.length, options);
      if (finalized.issueUrl.length > maxUrlChars) {
        const overflow = group.pop();
        if (overflow) {
          groups.splice(i + 1, 0, [overflow]);
        }
      }
    }
  }

  const totalChunks = groups.length;
  const chunks = groups.map((group, idx) => buildChunkRecord(group, idx, totalChunks, options));

  return {
    chunks,
    oversizedItems,
    oversizedVerseIds: oversizedItems.map((item) => item.verseId),
  };
}

/**
 * Builds the complete bulk GitHub export plan:
 * - `'direct-url'` when the entire bulk issue fits within `maxUrlChars`
 * - `'chunked-urls'` when split across multiple URL-safe chunks (+ `clipboardFallbackUrl`)
 * - `'clipboard-only'` when any single item exceeds `maxUrlChars` (never truncates JSON)
 */
export function buildBulkShodhanExportPlan(
  items: readonly StagedShodhanDraft[],
  options?: BulkShodhanExportOptions
): BulkShodhanExportPlan {
  const maxUrlChars = options?.maxUrlChars ?? MAX_GITHUB_ISSUE_URL_CHARS;
  const sorted = sortAndDedupeDrafts(items);
  const payload = buildBulkShodhanPayload(sorted, options?.submittedAt);
  const title = buildBulkTitle(sorted.length, options?.title);
  const markdownBody = buildBulkShodhanMarkdown(sorted, {
    batchNote: options?.batchNote,
    submittedAt: options?.submittedAt,
  });
  const verseIds = payload.items.map((item) => item.verseId);

  const directCandidateUrl = buildGithubNewIssueUrl({
    owner: options?.owner,
    repo: options?.repo,
    title,
    body: markdownBody,
  });

  let clipboardFallbackUrl = buildGithubNewIssueUrl({
    owner: options?.owner,
    repo: options?.repo,
    title,
    body: CLIPBOARD_FALLBACK_PLACEHOLDER_BODY,
  });

  if (clipboardFallbackUrl.length > maxUrlChars) {
    clipboardFallbackUrl = buildGithubNewIssueUrl({
      owner: options?.owner,
      repo: options?.repo,
      title,
      body: COMPACT_CLIPBOARD_FALLBACK_BODY,
    });
  }

  if (clipboardFallbackUrl.length > maxUrlChars) {
    const shortTitle = clampTitleText(title, 60);
    clipboardFallbackUrl = buildGithubNewIssueUrl({
      owner: options?.owner,
      repo: options?.repo,
      title: shortTitle,
      body: COMPACT_CLIPBOARD_FALLBACK_BODY,
    });
  }

  if (sorted.length === 0) {
    return {
      mode: 'clipboard-only',
      requiresClipboardOnly: false,
      title,
      markdownBody,
      payload,
      directUrl: null,
      directUrlLength: directCandidateUrl.length,
      clipboardFallbackUrl,
      chunks: [],
      verseIds,
      oversizedVerseIds: [],
    };
  }

  if (directCandidateUrl.length <= maxUrlChars) {
    return {
      mode: 'direct-url',
      requiresClipboardOnly: false,
      title,
      markdownBody,
      payload,
      directUrl: directCandidateUrl,
      directUrlLength: directCandidateUrl.length,
      clipboardFallbackUrl,
      chunks: [
        {
          index: 0,
          totalChunks: 1,
          title,
          issueUrl: directCandidateUrl,
          markdownBody,
          verseIds,
          payload,
        },
      ],
      verseIds,
      oversizedVerseIds: [],
    };
  }

  const split = splitBulkItemsIntoUrlSafeChunks(sorted, options);
  if (split.oversizedVerseIds.length > 0 || split.chunks.length === 0) {
    return {
      mode: 'clipboard-only',
      requiresClipboardOnly: true,
      title,
      markdownBody,
      payload,
      directUrl: null,
      directUrlLength: directCandidateUrl.length,
      clipboardFallbackUrl,
      chunks: [],
      verseIds,
      oversizedVerseIds: split.oversizedVerseIds,
    };
  }

  return {
    mode: 'chunked-urls',
    requiresClipboardOnly: false,
    title,
    markdownBody,
    payload,
    directUrl: null,
    directUrlLength: directCandidateUrl.length,
    clipboardFallbackUrl,
    chunks: split.chunks,
    verseIds,
    oversizedVerseIds: [],
  };
}
