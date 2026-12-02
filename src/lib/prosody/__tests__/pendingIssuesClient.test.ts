import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPendingShodhanIssues,
  getLocallySubmittedIds,
  LOCAL_SUBMITTED_STORAGE_KEY,
  LOCAL_SUBMITTED_TTL_MS,
  markLocallySubmitted,
  PENDING_ISSUES_CACHE_KEY,
  PENDING_ISSUES_TTL_MS,
} from '../pendingIssuesClient';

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
});
