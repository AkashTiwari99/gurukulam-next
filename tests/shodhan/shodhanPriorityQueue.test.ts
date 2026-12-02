import { describe, expect, it } from 'vitest';
import type { PendingIssueInfo } from '@/lib/prosody/pendingIssuesClient';
import type { StaticAuditItem } from '@/lib/prosody/shodhanTypes';
import type { UnifiedVerseAudit } from '@/lib/shodhan/unifiedAuditLoader';
import { sortShodhanPriorityQueue } from '@/lib/shodhan/shodhanPriorityQueue';

function makeItem(
  verseId: string,
  severity: StaticAuditItem['severity'],
  meterName: string,
  explanation: string
): StaticAuditItem {
  return {
    verseId,
    relativePath: 'ramayana/balakanda/sarga_1.json',
    schemaKind: 'ramayana_sarga',
    textField: 'text',
    displayRef: verseId,
    domain: 'ARSHA',
    meterName,
    severity,
    rawText: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः।',
    padas: [],
    explanation,
    firedShastraRules: [],
  };
}

describe('shodhanPriorityQueue', () => {
  it('orders P1 Critical Gana -> P2 Syllable Mismatch -> P3 Vyakarana Error -> P4 Yati/Warning and demotes समीक्षाधीन', () => {
    const p1Gana = makeItem(
      'v_p1',
      'ERROR',
      'Anushtubh (अनुष्टुप्)',
      "छन्दः 'Anushtubh' (अक्षर-संख्या: [8, 8, 8, 8]) में पाद 2 असङ्गत है।"
    );
    const p1Pending = makeItem(
      'v_p1_pending',
      'ERROR',
      'Anushtubh (अनुष्टुप्)',
      "छन्दः 'Anushtubh' (अक्षर-संख्या: [8, 8, 8, 8]) में पाद 1 असङ्गत है।"
    );
    const p2Len = makeItem(
      'v_p2',
      'ERROR',
      'Unknown',
      'अपरिचित छन्दः-विन्यास (अक्षर-संख्या: [9, 8, 8, 7])।'
    );
    const p3Grammar = makeItem(
      'v_p3_grammar',
      'ERROR',
      'पाणिनीय व्याकरणम्',
      'अष्टाध्यायी 6.1.101: सवर्णदीर्घ अपेक्षित है।'
    );
    const p4Yati = makeItem(
      'v_p4_yati',
      'YATI_WARNING',
      'Shardulavikridita',
      'पाद 1 में यति-विराम सूचना।'
    );

    const prosodyIds = new Set<string>(['v_p1', 'v_p1_pending', 'v_p2', 'v_p4_yati']);
    const unified = new Map<string, UnifiedVerseAudit>([
      [
        'v_p3_grammar',
        {
          verseId: 'v_p3_grammar',
          prosodyDefects: [],
          grammarDefects: [
            {
              domain: 'VYAKARANA',
              ruleId: 'AC_SAVARNA_DIRGHA',
              sutraRef: 'अष्टाध्यायी 6.1.101',
              sutraText: 'अकः सवर्णे दीर्घः',
              category: 'SVARA_SANDHI',
              severity: 'ERROR',
              matchedText: 'राम अत्र',
              explanationDevanagari: 'सवर्णदीर्घ अपेक्षित है।',
              span: { start: 0, end: 8, padaIndex: 0 },
              isArshaCandidate: false,
            },
          ],
          totalDefectCount: 1,
          hasBlockingError: true,
        },
      ],
    ]);
    const pendingMap = new Map<string, PendingIssueInfo>([
      [
        'v_p1_pending',
        {
          verseId: 'v_p1_pending',
          issueNumber: 42,
          htmlUrl: 'https://example.com/42',
          title: 'pending',
          createdAt: '2026-12-02T00:00:00Z',
          labels: ['shodhan'],
        },
      ],
    ]);

    const sorted = sortShodhanPriorityQueue(
      [p4Yati, p3Grammar, p1Pending, p2Len, p1Gana],
      prosodyIds,
      unified,
      pendingMap,
      new Set<string>()
    );

    expect(sorted.map((e) => e.item.verseId)).toEqual([
      'v_p1',
      'v_p1_pending',
      'v_p2',
      'v_p3_grammar',
      'v_p4_yati',
    ]);
    expect(sorted.map((e) => e.tierBadge)).toEqual(['P1', 'P1', 'P2', 'P3', 'P4']);
    expect(sorted[1]?.isUnderReview).toBe(true);
    expect(sorted[0]?.isUnderReview).toBe(false);
  });
});
