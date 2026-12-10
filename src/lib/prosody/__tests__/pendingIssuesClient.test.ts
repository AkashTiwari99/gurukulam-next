import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPendingShodhanIssues,
  getLocallySubmittedIds,
  LOCAL_SUBMITTED_STORAGE_KEY,
  LOCAL_SUBMITTED_TTL_MS,
  markLocallySubmitted,
  markLocallySubmittedMany,
  PENDING_ISSUES_CACHE_KEY,
  PENDING_ISSUES_TTL_MS,
} from '../pendingIssuesClient';
import { extractVerseIdsFromIssue, SHODHAN_BULK_SCHEMA_VERSION } from '../shodhanTypes';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('pendingIssuesClient', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const sessionStorage = createMemoryStorage();
    const localStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { sessionStorage, localStorage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('paginates open shodhan issues, skips pull requests, and maps verseIds', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({
      number: 1000 + i,
      html_url: `https://github.com/AkashTiwari99/gurukulam-next/issues/${1000 + i}`,
      title: i === 0 ? 'पाठ-शोधन प्रस्ताव' : 'noise',
      body:
        i === 0
          ? '<!-- SHODHAN_PAYLOAD_START -->\n```json\n{"verseId":"RAM_k01_S001_V001"}\n```\n<!-- SHODHAN_PAYLOAD_END -->'
          : 'no payload',
      created_at: '2026-12-02T00:00:00Z',
      labels: [{ name: 'shodhan' }],
    }));

    const page2 = [
      {
        number: 2001,
        html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/2001',
        title: '[पाठ-शोधन] RAM_k03_S014_V001 (3.14.1)',
        body: 'Manual note without payload block',
        pull_request: null,
        created_at: '2026-12-02T01:00:00Z',
        labels: [{ name: 'shodhan' }],
      },
      {
        number: 2002,
        html_url: 'https://github.com/AkashTiwari99/gurukulam-next/pull/2002',
        title: '[पाठ-शोधन] RAM_k03_S014_V003',
        body: 'PR should be skipped',
        pull_request: { url: 'https://api.github.com/repos/.../pulls/2002' },
        created_at: '2026-12-02T01:05:00Z',
        labels: [{ name: 'shodhan' }],
      },
    ];

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(page1), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(page2), { status: 200 }));

    const map = await fetchPendingShodhanIssues({ fetchImpl: fetchMock });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(map.get('RAM_k01_S001_V001')?.issueNumber).toBe(1000);
    expect(map.get('RAM_k03_S014_V001')?.issueNumber).toBe(2001);
    expect(map.has('RAM_k03_S014_V003')).toBe(false);
  });

  it('uses sessionStorage cache within 2-minute TTL unless forceRefresh is true', async () => {
    const issueList = [
      {
        number: 42,
        html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/42',
        title: '[पाठ-शोधन] RAM_k01_S001_V005',
        body: '',
        created_at: '2026-12-02T00:00:00Z',
        labels: ['shodhan'],
      },
    ];

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(issueList), { status: 200 }))
      );

    const first = await fetchPendingShodhanIssues({ fetchImpl: fetchMock });
    expect(first.get('RAM_k01_S001_V005')?.issueNumber).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call hits cache
    const second = await fetchPendingShodhanIssues({ fetchImpl: fetchMock });
    expect(second.get('RAM_k01_S001_V005')?.issueNumber).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // forceRefresh bypasses cache
    await fetchPendingShodhanIssues({ forceRefresh: true, fetchImpl: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Expired cache triggers re-fetch
    const stored = JSON.parse(
      window.sessionStorage.getItem(PENDING_ISSUES_CACHE_KEY) ?? '{}'
    ) as { cachedAt: number; items: unknown[] };
    window.sessionStorage.setItem(
      PENDING_ISSUES_CACHE_KEY,
      JSON.stringify({ ...stored, cachedAt: Date.now() - PENDING_ISSUES_TTL_MS - 1000 })
    );
    await fetchPendingShodhanIssues({ fetchImpl: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('fails gracefully on HTTP 403/429 or network failures without throwing', async () => {
    const rateLimitedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('rate limited', { status: 403 }));

    const emptyMap = await fetchPendingShodhanIssues({ fetchImpl: rateLimitedFetch });
    expect(emptyMap.size).toBe(0);

    const networkErrFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('Network down'));

    const fallbackMap = await fetchPendingShodhanIssues({
      forceRefresh: true,
      fetchImpl: networkErrFetch,
    });
    expect(fallbackMap.size).toBe(0);
  });

  it('tracks locally submitted verse IDs in localStorage with 24h TTL', () => {
    markLocallySubmitted('RAM_k02_S001_V001');
    const now = Date.now();
    const raw = JSON.parse(
      window.localStorage.getItem(LOCAL_SUBMITTED_STORAGE_KEY) ?? '{}'
    ) as Record<string, number>;
    raw['RAM_EXPIRED_V999'] = now - LOCAL_SUBMITTED_TTL_MS - 5000;
    window.localStorage.setItem(LOCAL_SUBMITTED_STORAGE_KEY, JSON.stringify(raw));

    const ids = getLocallySubmittedIds();
    expect(ids.has('RAM_k02_S001_V001')).toBe(true);
    expect(ids.has('RAM_EXPIRED_V999')).toBe(false);
  });

  it('registers every verseId from v2 bulk shodhan issues without overwriting earlier issue entries', async () => {
    const bulkBody = [
      '### समूह पाठ-शोधन अनुरोध (3 श्लोक)',
      '<!-- SHODHAN_PAYLOAD_START -->',
      '```json',
      JSON.stringify({
        schemaVersion: SHODHAN_BULK_SCHEMA_VERSION,
        kind: 'bulk-shodhan',
        items: [
          {
            verseId: 'RAM_k01_S001_V001',
            relativePath: 'ramayana/balakanda/sarga_1.json',
            textField: 'text',
            originalText: 'a',
            proposedText: 'b',
          },
          {
            verseId: 'RAM_k01_S001_V002',
            relativePath: 'ramayana/balakanda/sarga_1.json',
            textField: 'text',
            originalText: 'c',
            proposedText: 'd',
          },
          {
            verseId: 'SH_S10',
            relativePath: 'shlok_mala/shlok_mala_1.json',
            textField: 'sanskrit',
            originalText: 'e',
            proposedText: 'f',
          },
        ],
      }),
      '```',
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    const laterDuplicateIssueBody =
      '<!-- SHODHAN_PAYLOAD_START -->\n{"verseId":"RAM_k01_S001_V002"}\n<!-- SHODHAN_PAYLOAD_END -->';

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            number: 55,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/55',
            title: 'समूह पाठ-शोधन प्रस्ताव (3 श्लोक)',
            body: bulkBody,
            created_at: '2026-12-06T01:00:00Z',
            labels: [{ name: 'shodhan' }],
          },
          {
            number: 56,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/56',
            title: '[पाठ-शोधन] RAM_k01_S001_V002',
            body: laterDuplicateIssueBody,
            created_at: '2026-12-06T02:00:00Z',
            labels: [{ name: 'shodhan' }],
          },
        ]),
        { status: 200 }
      )
    );

    const map = await fetchPendingShodhanIssues({ forceRefresh: true, fetchImpl: fetchMock });
    expect(map.size).toBe(3);
    expect(map.get('RAM_k01_S001_V001')?.issueNumber).toBe(55);
    expect(map.get('RAM_k01_S001_V002')?.issueNumber).toBe(55);
    expect(map.get('SH_S10')?.issueNumber).toBe(55);
  });

  it('handles case/whitespace shodhan labels and excludes pull requests and non-shodhan issues', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            number: 71,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/71',
            title: '[पाठ-शोधन] RAM_k02_S003_V004',
            body: '',
            created_at: '2026-12-06T03:00:00Z',
            labels: [{ name: '  Shodhan  ' }],
          },
          {
            number: 72,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/72',
            title: '[पाठ-शोधन] RAM_k02_S003_V005',
            body: '',
            created_at: '2026-12-06T03:05:00Z',
            labels: [' SHODHAN '],
          },
          {
            number: 73,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/issues/73',
            title: '[पाठ-शोधन] RAM_k02_S003_V006',
            body: '',
            created_at: '2026-12-06T03:10:00Z',
            labels: [{ name: 'enhancement' }],
          },
          {
            number: 74,
            html_url: 'https://github.com/AkashTiwari99/gurukulam-next/pull/74',
            title: '[पाठ-शोधन] RAM_k02_S003_V007',
            body: '',
            pull_request: { url: 'https://api.github.com/repos/AkashTiwari99/gurukulam-next/pulls/74' },
            created_at: '2026-12-06T03:15:00Z',
            labels: [{ name: 'shodhan' }],
          },
        ]),
        { status: 200 }
      )
    );

    const map = await fetchPendingShodhanIssues({ forceRefresh: true, fetchImpl: fetchMock });
    expect(map.get('RAM_k02_S003_V004')?.issueNumber).toBe(71);
    expect(map.get('RAM_k02_S003_V005')?.issueNumber).toBe(72);
    expect(map.has('RAM_k02_S003_V006')).toBe(false);
    expect(map.has('RAM_k02_S003_V007')).toBe(false);
  });

  it('extractVerseIdsFromIssue deduplicates bulk IDs, preserves order, and falls back only to [पाठ-शोधन] title', () => {
    const bulkWithDupes = [
      '<!-- SHODHAN_PAYLOAD_START -->',
      JSON.stringify({
        schemaVersion: 2,
        kind: 'bulk-shodhan',
        items: [
          { verseId: ' RAM_k01_S001_V002 ' },
          { verseId: 'SH_S1' },
          { verseId: 'RAM_k01_S001_V002' },
          { verseId: '' },
          { verseId: 'RAM_k01_S001_V003' },
        ],
      }),
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(extractVerseIdsFromIssue(bulkWithDupes, '[पाठ-शोधन] FALLBACK_ID')).toEqual([
      'RAM_k01_S001_V002',
      'SH_S1',
      'RAM_k01_S001_V003',
    ]);

    // Malformed JSON falls back to [पाठ-शोधन] <verseId>
    const malformedBody =
      '<!-- SHODHAN_PAYLOAD_START -->\n{bad json\n<!-- SHODHAN_PAYLOAD_END -->';
    expect(extractVerseIdsFromIssue(malformedBody, '[पाठ-शोधन] RAM_k03_S014_V014 (3.14.14)')).toEqual([
      'RAM_k03_S014_V014',
    ]);

    // Must NOT match displayRef from "पाठ-शोधन प्रस्ताव: 3.14.14"
    expect(extractVerseIdsFromIssue(malformedBody, 'पाठ-शोधन प्रस्ताव: 3.14.14')).toEqual([]);
  });

  it('markLocallySubmittedMany marks multiple verseIds cleanly and ignores blanks', () => {
    markLocallySubmittedMany(['  RAM_k01_S001_V010  ', '', '   ', 'SH_S42']);
    const ids = getLocallySubmittedIds();
    expect(ids.has('RAM_k01_S001_V010')).toBe(true);
    expect(ids.has('SH_S42')).toBe(true);
    expect(ids.size).toBe(2);
  });

  it('returns page-1 collected issues when sessionStorage has an expired empty cache and page 2 fails with HTTP 403 or network error', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({
      number: 3000 + i,
      html_url: `https://github.com/AkashTiwari99/gurukulam-next/issues/${3000 + i}`,
      title: i === 0 ? '[पाठ-शोधन] RAM_k01_S002_V001' : 'noise',
      body:
        i === 0
          ? '<!-- SHODHAN_PAYLOAD_START -->\n```json\n{"verseId":"RAM_k01_S002_V001"}\n```\n<!-- SHODHAN_PAYLOAD_END -->'
          : 'no payload',
      created_at: '2026-12-08T00:00:00Z',
      labels: [{ name: 'shodhan' }],
    }));

    // Case 1: Page 2 fails with HTTP 403
    window.sessionStorage.setItem(
      PENDING_ISSUES_CACHE_KEY,
      JSON.stringify({ cachedAt: Date.now() - PENDING_ISSUES_TTL_MS - 5000, items: [] })
    );
    const fetch403 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(page1), { status: 200 }))
      .mockResolvedValueOnce(new Response('rate limited', { status: 403 }));

    const mapOn403 = await fetchPendingShodhanIssues({ fetchImpl: fetch403 });
    expect(fetch403).toHaveBeenCalledTimes(2);
    expect(mapOn403.get('RAM_k01_S002_V001')?.issueNumber).toBe(3000);

    // Case 2: Page 2 fails with network error
    window.sessionStorage.setItem(
      PENDING_ISSUES_CACHE_KEY,
      JSON.stringify({ cachedAt: Date.now() - PENDING_ISSUES_TTL_MS - 5000, items: [] })
    );
    const fetchNetworkErr = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(page1), { status: 200 }))
      .mockRejectedValueOnce(new Error('Network timeout on page 2'));

    const mapOnErr = await fetchPendingShodhanIssues({ fetchImpl: fetchNetworkErr });
    expect(fetchNetworkErr).toHaveBeenCalledTimes(2);
    expect(mapOnErr.get('RAM_k01_S002_V001')?.issueNumber).toBe(3000);
  });

  it('extractVerseIdsFromIssue skips verseIds containing LF, CR, or NUL control characters', () => {
    const bulkBody = [
      '<!-- SHODHAN_PAYLOAD_START -->',
      JSON.stringify({
        schemaVersion: 2,
        kind: 'bulk-shodhan',
        items: [
          { verseId: 'RAM_k01\nINJECT' },
          { verseId: 'RAM_k01\rINJECT' },
          { verseId: 'RAM_k01\0INJECT' },
          { verseId: 'RAM_k01_S001_V011' },
        ],
      }),
      '<!-- SHODHAN_PAYLOAD_END -->',
    ].join('\n');

    expect(extractVerseIdsFromIssue(bulkBody, '[पाठ-शोधन] FALLBACK_ID')).toEqual([
      'RAM_k01_S001_V011',
    ]);

    for (const badId of ['RAM_k01\nBAD', 'RAM_k01\rBAD', 'RAM_k01\0BAD']) {
      const singleBody = [
        '<!-- SHODHAN_PAYLOAD_START -->',
        JSON.stringify({ verseId: badId }),
        '<!-- SHODHAN_PAYLOAD_END -->',
      ].join('\n');
      expect(extractVerseIdsFromIssue(singleBody, '')).toEqual([]);
      expect(extractVerseIdsFromIssue(singleBody, '[पाठ-शोधन] SAFE_TITLE_ID')).toEqual([
        'SAFE_TITLE_ID',
      ]);
    }
  });
});
