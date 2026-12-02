import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  approximateLatinToDevanagari,
  normalizeSanskritForSearch,
} from '@/lib/search/sanskritQueryNormalizer';
import {
  clearSearchIndexCache,
  scoreAndFilterShardTuples,
  searchShlokas,
} from '@/lib/search/shlokaSearchClient';
import type { CompactShlokaTuple } from '@/lib/search/searchIndexTypes';

describe('sanskritQueryNormalizer', () => {
  it('matches virama-stripped, avagraha-folded, nasal-unified, and danda-stripped forms', () => {
    expect(normalizeSanskritForSearch('हनुमान्')).toBe(normalizeSanskritForSearch('हनुमान'));
    expect(normalizeSanskritForSearch('मा निषाद')).toBe('म निशद');
    expect(normalizeSanskritForSearch('रामः। कुरुक्षेत्रेऽत्र ॥ 1.1.1 ॥')).toBe('रम कुरुकशेतरेअतर');
    expect(normalizeSanskritForSearch('शङ्कर')).toBe(normalizeSanskritForSearch('शंकर'));
  });

  it('transliterates Latin Sanskrit queries cleanly to match Devanagari shards', () => {
    expect(approximateLatinToDevanagari('ma nishada')).toBe('म निशद');
    expect(normalizeSanskritForSearch('ma nishada')).toBe(
      normalizeSanskritForSearch('मा निषाद')
    );
    expect(normalizeSanskritForSearch('hanuman')).toBe(
      normalizeSanskritForSearch('हनुमान्')
    );
  });
});

describe('shlokaSearchClient ranking & kanda shard filtering', () => {
  afterEach(() => {
    clearSearchIndexCache();
    vi.restoreAllMocks();
  });

  it('ranks exact phrase prefix higher than mid-verse / partial token matches', () => {
    const sampleTuples: readonly CompactShlokaTuple[] = [
      [
        'RAM_k01_S002_V099',
        '1.2.99',
        'ramayana/balakanda/sarga-2',
        '99',
        'ततः क्रौञ्चं निषाद तु मा वधीः इति',
        normalizeSanskritForSearch('ततः क्रौञ्चं निषाद तु मा वधीः इति'),
      ],
      [
        'RAM_k01_S002_V015',
        '1.2.15',
        'ramayana/balakanda/sarga-2',
        '15',
        'मा निषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः',
        normalizeSanskritForSearch('मा निषाद प्रतिष्ठां त्वमगमः शाश्वतीः समाः'),
      ],
      [
        'RAM_k01_S002_V050',
        '1.2.50',
        'ramayana/balakanda/sarga-2',
        '50',
        'तत्रैव मा निषाद इति प्रोवाच मुनिः',
        normalizeSanskritForSearch('तत्रैव मा निषाद इति प्रोवाच मुनिः'),
      ],
    ];

    const hits = scoreAndFilterShardTuples('bala', sampleTuples, 'ma nishada', 10);
    expect(hits.map((h) => h.verseId)).toEqual([
      'RAM_k01_S002_V015', // exact prefix
      'RAM_k01_S002_V050', // exact phrase mid-verse
      'RAM_k01_S002_V099', // dispersed tokens
    ]);
    expect(hits[0]?.href).toBe('/books/ramayana/balakanda/sarga-2/#shloka-15');
  });

  it('filters fetches to only the selected Kanda shard and caches fetched shards', async () => {
    const balaTuples: readonly CompactShlokaTuple[] = [
      [
        'RAM_k01_S001_V001',
        '1.1.1',
        'ramayana/balakanda/sarga-1',
        '1',
        'तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्',
        normalizeSanskritForSearch('तपःस्वाध्यायनिरतं तपस्वी वाग्विदां वरम्'),
      ],
    ];
    const sundaraTuples: readonly CompactShlokaTuple[] = [
      [
        'RAM_k05_S001_V001',
        '5.1.1',
        'ramayana/sundarakanda/sarga-1',
        '1',
        'ततो रावणनीतायाः सीतायाः शत्रुकर्शनः',
        normalizeSanskritForSearch('ततो रावणनीतायाः सीतायाः शत्रुकर्शनः'),
      ],
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const data = url.endsWith('/bala.json')
        ? balaTuples
        : url.endsWith('/sundara.json')
          ? sundaraTuples
          : [];
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const balaOnly = await searchShlokas('tapasvi', 'bala', 10);
    expect(balaOnly).toHaveLength(1);
    expect(balaOnly[0]?.shardId).toBe('bala');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Repeat query on cached shard hits memory cache without extra fetch
    await searchShlokas('tapasvi', 'bala', 10);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const sundaraOnly = await searchShlokas('tapasvi', 'sundara', 10);
    expect(sundaraOnly).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
