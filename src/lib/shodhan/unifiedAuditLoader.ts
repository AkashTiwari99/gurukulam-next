import type {
  ProsodyDefectRef,
  VerseGrammarAudit,
  VyakaranaDefect,
} from '@/lib/grammar/vyakaranaTypes';

export interface UnifiedVerseAudit {
  readonly verseId: string;
  readonly prosodyDefects: readonly ProsodyDefectRef[];
  readonly grammarDefects: readonly VyakaranaDefect[];
  readonly totalDefectCount: number;
  readonly hasBlockingError: boolean;
}

interface ProsodyAuditMap {
  readonly [verseId: string]: readonly ProsodyDefectRef[] | undefined;
}

interface GrammarAuditPayload {
  readonly auditsByVerseId: Readonly<Record<string, VerseGrammarAudit | undefined>>;
}

/**
 * छन्द एवं व्याकरण ऑडिट का O(P + G) मर्ज।
 */
export function mergeAuditsByVerseId(
  prosodyByVerse: ProsodyAuditMap,
  grammarPayload: GrammarAuditPayload
): ReadonlyMap<string, UnifiedVerseAudit> {
  const merged = new Map<string, UnifiedVerseAudit>();
  const allVerseIds = new Set<string>([
    ...Object.keys(prosodyByVerse),
    ...Object.keys(grammarPayload.auditsByVerseId),
  ]);

  for (const verseId of Array.from(allVerseIds)) {
    const prosodyDefects = prosodyByVerse[verseId] ?? [];
    const grammarDefects = grammarPayload.auditsByVerseId[verseId]?.defects ?? [];

    const hasBlockingError =
      prosodyDefects.some((d) => d.severity === 'ERROR') ||
      grammarDefects.some((d) => d.severity === 'ERROR');

    merged.set(verseId, {
      verseId,
      prosodyDefects,
      grammarDefects,
      totalDefectCount: prosodyDefects.length + grammarDefects.length,
      hasBlockingError,
    });
  }

  return merged;
}
