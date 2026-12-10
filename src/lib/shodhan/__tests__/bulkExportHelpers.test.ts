import { describe, expect, it } from 'vitest';
import {
  buildBulkShodhanExportPlan,
  buildBulkShodhanMarkdown,
  buildBulkShodhanPayload,
  buildGithubNewIssueUrl,
  DEFAULT_GITHUB_OWNER,
  DEFAULT_GITHUB_REPO,
  MAX_GITHUB_ISSUE_URL_CHARS,
  MAX_ISSUE_TITLE_CHARS,
  splitBulkItemsIntoUrlSafeChunks,
  type StagedShodhanDraft,
} from '../bulkExportHelpers';
import {
  extractVerseIdsFromIssue,
  parseShodhanPayloadBlock,
  SHODHAN_BULK_SCHEMA_VERSION,
} from '../../prosody/shodhanTypes';

function makeDraft(
  verseId: string,
  overrides: Partial<StagedShodhanDraft> = {}
): StagedShodhanDraft {
  return {
    verseId,
    relativePath: 'ramayana/balakanda/sarga_1.json',
    schemaKind: 'ramayana_sarga',
    textField: 'text',
    originalText: `अशुद्धः पाठः ${verseId} ॥`,
    proposedText:
      'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम् ।\nनारदं परिपप्रच्छ वाल्मीकिर्मुनिपुङ्गवम् ॥ 1.1.1 ॥',
    displayRef: verseId,
    domain: 'ARSHA',
    meterName: 'Anushtubh',
    reason: 'Normalized meter and danda',
    ...overrides,
  };
}

describe('bulkExportHelpers', () => {
  it('targets AkashTiwari99/gurukulam-next and enforces MAX_GITHUB_ISSUE_URL_CHARS = 6500', () => {
    expect(DEFAULT_GITHUB_OWNER).toBe('AkashTiwari99');
    expect(DEFAULT_GITHUB_REPO).toBe('gurukulam-next');
    expect(MAX_GITHUB_ISSUE_URL_CHARS).toBe(6500);

    const url = buildGithubNewIssueUrl({
      title: 'Test title',
      body: 'Test body',
    });
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://github.com');
    expect(parsed.pathname).toBe('/AkashTiwari99/gurukulam-next/issues/new');
    expect(parsed.searchParams.get('labels')).toBe('shodhan');
    expect(parsed.searchParams.get('title')).toBe('Test title');
    expect(parsed.searchParams.get('body')).toBe('Test body');
  });

  it('buildBulkShodhanPayload sorts by verseId, deduplicates items, and sorts vyakaranaRuleIds', () => {
    const payload = buildBulkShodhanPayload(
      [
        makeDraft('RAM_k01_S001_V010', { vyakaranaRuleIds: ['RULE_B', 'RULE_A', ' RULE_B '] }),
        makeDraft('RAM_k01_S001_V002', { proposedText: 'पुरातन' }),
        makeDraft('RAM_k01_S001_V002', { proposedText: 'नूतनतम' }),
      ],
      ' 2026-12-06T10:00:00Z '
    );

    expect(payload.schemaVersion).toBe(SHODHAN_BULK_SCHEMA_VERSION);
    expect(payload.kind).toBe('bulk-shodhan');
    expect(payload.submittedAt).toBe('2026-12-06T10:00:00Z');
    expect(payload.items).toHaveLength(2);
    expect(payload.items.map((i) => i.verseId)).toEqual([
      'RAM_k01_S001_V002',
      'RAM_k01_S001_V010',
    ]);
    expect(payload.items[0].proposedText).toBe('नूतनतम');
    expect(payload.items[1].vyakaranaRuleIds).toEqual(['RULE_A', 'RULE_B']);
  });

  it('buildBulkShodhanMarkdown escapes table pipes and embeds parseable v2 SHODHAN_PAYLOAD JSON', () => {
    const markdown = buildBulkShodhanMarkdown(
      [
        makeDraft('RAM_k01_S001_V003', {
          displayRef: '1.1.3',
          reason: 'Fix | pipe | character\nand newline',
        }),
      ],
      {
        batchNote: 'Batch review note',
        submittedAt: '2026-12-06T10:00:00Z',
        chunkIndex: 1,
        totalChunks: 3,
      }
    );

    expect(markdown).toContain('भाग 2/3');
    expect(markdown).toContain('Batch review note');
    expect(markdown).toContain('Fix \\| pipe \\| character and newline');

    const parsed = parseShodhanPayloadBlock(markdown, { validateRelativePath: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok && parsed.kind === 'bulk') {
      expect(parsed.schemaVersion).toBe(2);
      expect(parsed.payload.items).toHaveLength(1);
      expect(parsed.payload.items[0].verseId).toBe('RAM_k01_S001_V003');
    }
  });

  it('produces direct-url mode when full URL fits within MAX_GITHUB_ISSUE_URL_CHARS boundary', () => {
    const drafts = [makeDraft('RAM_k01_S001_V001'), makeDraft('RAM_k01_S001_V002')];
    const plan = buildBulkShodhanExportPlan(drafts, {
      submittedAt: '2026-12-06T10:00:00Z',
    });

    expect(plan.mode).toBe('direct-url');
    expect(plan.requiresClipboardOnly).toBe(false);
    expect(plan.directUrl).not.toBeNull();
    expect(plan.directUrlLength).toBeLessThanOrEqual(MAX_GITHUB_ISSUE_URL_CHARS);
    expect(plan.chunks).toHaveLength(1);
    expect(plan.chunks[0].issueUrl).toBe(plan.directUrl);
    expect(plan.verseIds).toEqual(['RAM_k01_S001_V001', 'RAM_k01_S001_V002']);
    expect(plan.oversizedVerseIds).toEqual([]);

    const fallbackUrl = new URL(plan.clipboardFallbackUrl);
    expect(fallbackUrl.pathname).toBe('/AkashTiwari99/gurukulam-next/issues/new');
    expect(fallbackUrl.searchParams.get('labels')).toBe('shodhan');
    expect(plan.clipboardFallbackUrl.length).toBeLessThanOrEqual(MAX_GITHUB_ISSUE_URL_CHARS);

    // Exact boundary test: maxUrlChars === directUrlLength -> direct-url; directUrlLength - 1 -> chunked-urls
    const atBoundary = buildBulkShodhanExportPlan(drafts, {
      submittedAt: '2026-12-06T10:00:00Z',
      maxUrlChars: plan.directUrlLength,
    });
    expect(atBoundary.mode).toBe('direct-url');

    const oneCharOver = buildBulkShodhanExportPlan(drafts, {
      submittedAt: '2026-12-06T10:00:00Z',
      maxUrlChars: plan.directUrlLength - 1,
    });
    expect(oneCharOver.mode).toBe('chunked-urls');
    expect(oneCharOver.directUrl).toBeNull();
    expect(oneCharOver.chunks).toHaveLength(2);
    expect(
      oneCharOver.chunks.every((chunk) => chunk.issueUrl.length <= plan.directUrlLength - 1)
    ).toBe(true);
  });

  it('splits large multi-verse selections into chunked-urls each <= MAX_GITHUB_ISSUE_URL_CHARS without truncating JSON', () => {
    const drafts = Array.from({ length: 12 }, (_, idx) =>
      makeDraft(`RAM_k01_S001_V${String(idx + 1).padStart(3, '0')}`, {
        reason: `Metrical adjustment and danda spacing fix for verse ${idx + 1}`,
      })
    );

    const plan = buildBulkShodhanExportPlan(drafts, {
      submittedAt: '2026-12-06T10:00:00Z',
    });

    expect(plan.directUrlLength).toBeGreaterThan(MAX_GITHUB_ISSUE_URL_CHARS);
    expect(plan.mode).toBe('chunked-urls');
    expect(plan.requiresClipboardOnly).toBe(false);
    expect(plan.directUrl).toBeNull();
    expect(plan.chunks.length).toBeGreaterThan(1);

    const reassembledVerseIds: string[] = [];
    for (const chunk of plan.chunks) {
      expect(chunk.issueUrl.length).toBeLessThanOrEqual(MAX_GITHUB_ISSUE_URL_CHARS);
      expect(chunk.issueUrl.startsWith('https://github.com/AkashTiwari99/gurukulam-next/issues/new?')).toBe(
        true
      );
      const parsedChunk = parseShodhanPayloadBlock(chunk.markdownBody, {
        validateRelativePath: true,
      });
      expect(parsedChunk.ok).toBe(true);
      reassembledVerseIds.push(...chunk.verseIds);
    }

    expect(reassembledVerseIds).toEqual(plan.verseIds);
    expect(reassembledVerseIds).toHaveLength(12);

    // Full un-truncated JSON remains available in markdownBody for clipboard-assisted export
    const fullParsed = parseShodhanPayloadBlock(plan.markdownBody, { validateRelativePath: true });
    expect(fullParsed.ok).toBe(true);
    if (fullParsed.ok && fullParsed.kind === 'bulk') {
      expect(fullParsed.payload.items).toHaveLength(12);
    }
  });

  it('falls back to clipboard-only without truncating JSON when a single item exceeds MAX_GITHUB_ISSUE_URL_CHARS', () => {
    const hugeReason = 'श्लोकविवरणम् '.repeat(900);
    const oversizedDraft = makeDraft('RAM_k01_S001_V999', {
      reason: hugeReason,
    });
    const normalDraft = makeDraft('RAM_k01_S001_V001');

    const split = splitBulkItemsIntoUrlSafeChunks([normalDraft, oversizedDraft]);
    expect(split.oversizedVerseIds).toEqual(['RAM_k01_S001_V999']);
    expect(split.chunks).toHaveLength(1);
    expect(split.chunks[0].verseIds).toEqual(['RAM_k01_S001_V001']);

    const plan = buildBulkShodhanExportPlan([normalDraft, oversizedDraft]);
    expect(plan.mode).toBe('clipboard-only');
    expect(plan.requiresClipboardOnly).toBe(true);
    expect(plan.directUrl).toBeNull();
    expect(plan.chunks).toEqual([]);
    expect(plan.oversizedVerseIds).toEqual(['RAM_k01_S001_V999']);
    expect(plan.clipboardFallbackUrl.length).toBeLessThanOrEqual(MAX_GITHUB_ISSUE_URL_CHARS);
    expect(plan.clipboardFallbackUrl.startsWith('https://github.com/AkashTiwari99/gurukulam-next/issues/new?')).toBe(
      true
    );

    // Non-truncation check: full JSON payload in markdownBody parses completely and keeps full hugeReason
    const parsedFull = parseShodhanPayloadBlock(plan.markdownBody, { validateRelativePath: true });
    expect(parsedFull.ok).toBe(true);
    if (parsedFull.ok && parsedFull.kind === 'bulk') {
      expect(parsedFull.payload.items).toHaveLength(2);
      const hugeItem = parsedFull.payload.items.find((i) => i.verseId === 'RAM_k01_S001_V999');
      expect(hugeItem?.reason).toBe(hugeReason.trim());
    }
  });

  it('clamps oversized ASCII and Devanagari custom titles to <= 200 chars so clipboardFallbackUrl stays <= 6500 chars without truncating JSON', () => {
    const drafts = [makeDraft('RAM_k01_S001_V001'), makeDraft('RAM_k01_S001_V002')];

    for (const rawTitle of ['A'.repeat(7000), 'अ'.repeat(7000)]) {
      const plan = buildBulkShodhanExportPlan(drafts, {
        title: rawTitle,
        submittedAt: '2026-12-06T10:00:00Z',
      });

      expect(MAX_ISSUE_TITLE_CHARS).toBe(200);
      expect(plan.title.length).toBeLessThanOrEqual(200);
      expect(plan.clipboardFallbackUrl.length).toBeLessThanOrEqual(MAX_GITHUB_ISSUE_URL_CHARS);

      const fallbackParsed = new URL(plan.clipboardFallbackUrl);
      expect(fallbackParsed.pathname).toBe('/AkashTiwari99/gurukulam-next/issues/new');
      expect(fallbackParsed.searchParams.get('title')).toBe(plan.title);

      // JSON payload inside markdownBody remains completely intact and un-truncated
      const parsedPayload = parseShodhanPayloadBlock(plan.markdownBody, {
        validateRelativePath: true,
      });
      expect(parsedPayload.ok).toBe(true);
      if (parsedPayload.ok && parsedPayload.kind === 'bulk') {
        expect(parsedPayload.payload.items).toHaveLength(2);
      }
    }
  });

  it('neutralizes SHODHAN_PAYLOAD markers in batchNote and reason while round-tripping reason via \\u003c / \\u003e escaping', () => {
    const decoyBatchNote =
      'Note <!-- SHODHAN_PAYLOAD_START -->{"verseId":"HIJACK_BATCH"}<!-- SHODHAN_PAYLOAD_END --> <tag>';
    const decoyReason =
      'Reason <!-- SHODHAN_PAYLOAD_START -->{"verseId":"HIJACK_REASON"}<!-- SHODHAN_PAYLOAD_END --> <script>x</script>';

    const draft = makeDraft('RAM_k01_S001_V007', {
      displayRef: '1.1.7 <!-- decoy -->',
      reason: decoyReason,
    });

    const markdown = buildBulkShodhanMarkdown([draft], {
      batchNote: decoyBatchNote,
      submittedAt: '2026-12-08T00:00:00Z',
    });

    // Only the authoritative trailing payload block uses raw SHODHAN_PAYLOAD HTML comment markers
    expect(markdown.match(/<!--\s*SHODHAN_PAYLOAD_START\s*-->/g)).toHaveLength(1);
    expect(markdown.match(/<!--\s*SHODHAN_PAYLOAD_END\s*-->/g)).toHaveLength(1);
    expect(markdown).toContain('&lt;!-- SHODHAN_PAYLOAD_START --&gt;');
    expect(markdown).toContain('&lt;!-- SHODHAN_PAYLOAD_END --&gt;');

    // Embedded JSON escapes < and > as \u003c and \u003e so markers inside reason cannot break the block
    expect(markdown).toContain('\\u003c!-- SHODHAN_PAYLOAD_START --\\u003e');
    expect(markdown).toContain('\\u003cscript\\u003ex\\u003c/script\\u003e');

    expect(extractVerseIdsFromIssue(markdown)).toEqual(['RAM_k01_S001_V007']);

    const parsed = parseShodhanPayloadBlock(markdown, { validateRelativePath: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok && parsed.kind === 'bulk') {
      expect(parsed.payload.items).toHaveLength(1);
      expect(parsed.payload.items[0]?.verseId).toBe('RAM_k01_S001_V007');
      expect(parsed.payload.items[0]?.reason).toBe(decoyReason);
    }

    const plan = buildBulkShodhanExportPlan([draft], {
      batchNote: decoyBatchNote,
      submittedAt: '2026-12-08T00:00:00Z',
    });
    expect(plan.verseIds).toEqual(['RAM_k01_S001_V007']);
    const planParsed = parseShodhanPayloadBlock(plan.markdownBody, { validateRelativePath: true });
    expect(planParsed.ok).toBe(true);
    if (planParsed.ok && planParsed.kind === 'bulk') {
      expect(planParsed.payload.items[0]?.reason).toBe(decoyReason);
    }
  });
});
