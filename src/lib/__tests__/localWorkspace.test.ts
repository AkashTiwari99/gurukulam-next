import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SRS_DECK,
  exportAsBibtex,
  exportAsTeiXml,
  importWorkspaceJson,
  reviewSrsCard,
} from '@/lib/userStore/localWorkspace';

describe('localWorkspace SM-2 SRS & scholarly exporters', () => {
  it('schedules intervals according to SM-2 quality grades', () => {
    const base = DEFAULT_SRS_DECK[0];
    const good1 = reviewSrsCard(base, 4, new Date('2026-01-01T00:00:00Z'));
    expect(good1.repetitions).toBe(1);
    expect(good1.intervalDays).toBe(1);

    const good2 = reviewSrsCard(good1, 4, new Date('2026-01-02T00:00:00Z'));
    expect(good2.repetitions).toBe(2);
    expect(good2.intervalDays).toBe(6);

    const lapse = reviewSrsCard(good2, 0, new Date('2026-01-08T00:00:00Z'));
    expect(lapse.repetitions).toBe(0);
    expect(lapse.intervalDays).toBe(1);
  });

  it('produces valid BibTeX citations', () => {
    const bib = exportAsBibtex('Ashtadhyayi 1.1.1', 'sutra_1.1.1', 'Vrddhi');
    expect(bib).toContain('@misc{gurukulam_sutra_1_1_1');
    expect(bib).toContain('Ashtadhyayi 1.1.1');
  });

  it('escapes XML entities in TEI-XML export', () => {
    const xml = exportAsTeiXml('Ramayana <1.1.1>', '1.1.1', 'धर्मः & सत्यम्');
    expect(xml).toContain('&lt;1.1.1&gt;');
    expect(xml).toContain('धर्मः &amp; सत्यम्');
  });

  it('validates imported workspace JSON and strips unsafe routes or invalid cards', async () => {
    await expect(importWorkspaceJson('null')).rejects.toThrow('Workspace JSON must be an object.');
    const snap = await importWorkspaceJson(
      JSON.stringify({
        bookmarks: [
          {
            id: 'xss',
            kind: 'sutra',
            title: 'Bad',
            ref: '1.1.1',
            route: 'javascript:alert(1)',
            createdAt: '2026-01-01T00:00:00Z',
          },
          {
            id: 'ok',
            kind: 'sutra',
            title: 'Good',
            ref: '1.1.1',
            route: '/tools/?mode=sutra',
            createdAt: '2026-01-01T00:00:00Z',
          },
        ],
        srsCards: [{ id: 'bad-card', easeFactor: -999 }],
      }),
    );
    expect(snap.bookmarks).toHaveLength(1);
    expect(snap.bookmarks[0]?.id).toBe('ok');
    expect(snap.srsCards).toHaveLength(DEFAULT_SRS_DECK.length);
  });
});
