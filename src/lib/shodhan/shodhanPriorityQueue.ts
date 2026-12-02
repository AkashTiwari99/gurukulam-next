import type { PendingIssueInfo } from '@/lib/prosody/pendingIssuesClient';
import type { StaticAuditItem } from '@/lib/prosody/shodhanTypes';
import type { UnifiedVerseAudit } from '@/lib/shodhan/unifiedAuditLoader';

export type ShodhanPriorityTier = 1 | 2 | 3 | 4;

export interface PrioritizedShodhanEntry {
  readonly item: StaticAuditItem;
  readonly tier: ShodhanPriorityTier;
  readonly tierBadge: 'P1' | 'P2' | 'P3' | 'P4';
  readonly tierLabel: string;
  readonly isUnderReview: boolean;
  readonly grammarErrorCount: number;
  readonly totalDefectCount: number;
}

const SYLLABLE_MISMATCH_RE =
  /invalid-length|अक्षर कम|अतिरिक्त|अपरिचित/i;

export function classifyShodhanPriority(
  item: StaticAuditItem,
  prosodyVerseIds: ReadonlySet<string>,
  unifiedAuditsMap: ReadonlyMap<string, UnifiedVerseAudit>,
  pendingIssuesMap: ReadonlyMap<string, PendingIssueInfo>,
  locallySubmittedIds: ReadonlySet<string>
): PrioritizedShodhanEntry {
  const isProsody = prosodyVerseIds.has(item.verseId);
  const unified = unifiedAuditsMap.get(item.verseId);
  const grammarErrorCount =
    unified?.grammarDefects.filter((d) => d.severity === 'ERROR').length ?? 0;
  const totalDefectCount = unified?.totalDefectCount ?? (isProsody ? 1 : 0);
  const isUnderReview =
    pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId);

  let tier: ShodhanPriorityTier;
  let tierBadge: 'P1' | 'P2' | 'P3' | 'P4';
  let tierLabel: string;

  if (isProsody && item.severity === 'ERROR') {
    const isLengthMismatch =
      item.meterName === 'Unknown' || SYLLABLE_MISMATCH_RE.test(item.explanation);
    if (isLengthMismatch) {
      tier = 2;
      tierBadge = 'P2';
      tierLabel = 'अक्षर-संख्या दोष';
    } else {
      tier = 1;
      tierBadge = 'P1';
      tierLabel = 'मुख्य छन्द-गण दोष';
    }
  } else if (grammarErrorCount > 0) {
    tier = 3;
    tierBadge = 'P3';
    tierLabel = 'व्याकरण-दोष';
  } else {
    tier = 4;
    tierBadge = 'P4';
    tierLabel = 'आर्ष / यति / सूचना';
  }

  return {
    item,
    tier,
    tierBadge,
    tierLabel,
    isUnderReview,
    grammarErrorCount,
    totalDefectCount,
  };
}

/**
 * श्लोक शोधन कतार को प्राथमिकता (P1 → P2 → P3 → P4) के अनुसार क्रमबद्ध करता है,
 * तथा प्रत्येक श्रेणी में 'समीक्षाधीन' (pending) श्लोकों को नीचे रखता है।
 */
export function sortShodhanPriorityQueue(
  items: readonly StaticAuditItem[],
  prosodyVerseIds: ReadonlySet<string>,
  unifiedAuditsMap: ReadonlyMap<string, UnifiedVerseAudit>,
  pendingIssuesMap: ReadonlyMap<string, PendingIssueInfo>,
  locallySubmittedIds: ReadonlySet<string>
): PrioritizedShodhanEntry[] {
  const entries = items.map((item) =>
    classifyShodhanPriority(
      item,
      prosodyVerseIds,
      unifiedAuditsMap,
      pendingIssuesMap,
      locallySubmittedIds
    )
  );

  entries.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.isUnderReview !== b.isUnderReview) return a.isUnderReview ? 1 : -1;
    if (a.totalDefectCount !== b.totalDefectCount) {
      return b.totalDefectCount - a.totalDefectCount;
    }
    return a.item.verseId.localeCompare(b.item.verseId);
  });

  return entries;
}
