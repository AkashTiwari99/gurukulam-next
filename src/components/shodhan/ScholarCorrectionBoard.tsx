'use client';

import * as React from 'react';
import { loadExtendedPaniniKnowledge } from '@/lib/panini/paniniKnowledgeLink';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Layers,
  Plus,
  RotateCcw,
  Search,
  AlertTriangle,
  Info,
  RefreshCw,
  SpellCheck,
  Trash2,
  X,
} from 'lucide-react';
import { shastraProsodyEngine, type ShastraEngineReport } from '@/lib/prosody/ShastraDrivenProsodyEngine';
import { ShastraGrammarEngine } from '@/lib/grammar/ShastraGrammarEngine';
import { applyDefectSuggestion } from '@/lib/grammar/sandhiAutoSuggester';
import type {
  ProsodyDefectRef,
  UnifiedShodhanDefect,
  VerseGrammarAudit,
} from '@/lib/grammar/vyakaranaTypes';
import { mergeAuditsByVerseId, type UnifiedVerseAudit } from '@/lib/shodhan/unifiedAuditLoader';
import {
  sortShodhanPriorityQueue,
  type PrioritizedShodhanEntry,
} from '@/lib/shodhan/shodhanPriorityQueue';
import { UnifiedDefectPanel } from '@/components/shodhan/UnifiedDefectPanel';
import {
  fetchPendingShodhanIssues,
  getLocallySubmittedIds,
  markLocallySubmitted,
  markLocallySubmittedMany,
  type PendingIssueInfo,
} from '@/lib/prosody/pendingIssuesClient';
import {
  buildBulkShodhanExportPlan,
  MAX_GITHUB_ISSUE_URL_CHARS,
  type StagedShodhanDraft,
} from '@/lib/shodhan/bulkExportHelpers';
import { copyTextToClipboard } from '@/lib/clipboard';
import type {
  AuditSeverity,
  ShodhanIssuePayload,
  StaticAuditBundle,
  StaticAuditItem,
} from '@/lib/prosody/shodhanTypes';

const GITHUB_OWNER = 'AkashTiwari99';
const GITHUB_REPO = 'gurukulam-next';
const ITEMS_PER_PAGE = 20;
const STAGED_SHODHAN_QUEUE_KEY = 'gurukulam_shodhan_staged_queue_v1';
const grammarEngine = new ShastraGrammarEngine();

function isValidStagedDraft(value: unknown): value is StagedShodhanDraft {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  if (
    typeof rec.verseId !== 'string' ||
    !rec.verseId.trim() ||
    typeof rec.relativePath !== 'string' ||
    !rec.relativePath.trim() ||
    (rec.textField !== 'text' && rec.textField !== 'sanskrit') ||
    typeof rec.originalText !== 'string' ||
    typeof rec.proposedText !== 'string' ||
    !rec.proposedText.trim()
  ) {
    return false;
  }
  if (
    rec.schemaKind !== undefined &&
    rec.schemaKind !== 'ramayana_sarga' &&
    rec.schemaKind !== 'mangala_shloka' &&
    rec.schemaKind !== 'shlok_mala'
  ) {
    return false;
  }
  if (
    rec.domain !== undefined &&
    rec.domain !== 'ARSHA' &&
    rec.domain !== 'CLASSICAL' &&
    rec.domain !== 'VEDIC'
  ) {
    return false;
  }
  return true;
}

function readStagedQueueFromStorage(): StagedShodhanDraft[] {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return [];
    const raw = window.sessionStorage.getItem(STAGED_SHODHAN_QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: StagedShodhanDraft[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (!isValidStagedDraft(entry)) continue;
      const id = entry.verseId.trim();
      if (seen.has(id)) continue;
      seen.add(id);
      const ruleIds = Array.isArray(entry.vyakaranaRuleIds)
        ? entry.vyakaranaRuleIds
            .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
            .map((r) => r.trim())
        : undefined;
      result.push({
        verseId: id,
        relativePath: entry.relativePath.trim(),
        ...(entry.schemaKind ? { schemaKind: entry.schemaKind } : {}),
        textField: entry.textField,
        originalText: entry.originalText,
        proposedText: entry.proposedText,
        ...(typeof entry.displayRef === 'string' && entry.displayRef.trim()
          ? { displayRef: entry.displayRef.trim() }
          : {}),
        ...(entry.domain ? { domain: entry.domain } : {}),
        ...(typeof entry.meterName === 'string' && entry.meterName.trim()
          ? { meterName: entry.meterName.trim() }
          : {}),
        ...(typeof entry.reason === 'string' && entry.reason.trim()
          ? { reason: entry.reason.trim() }
          : {}),
        ...(ruleIds && ruleIds.length > 0 ? { vyakaranaRuleIds: ruleIds } : {}),
      });
    }
    return result;
  } catch {
    return [];
  }
}

function writeStagedQueueToStorage(items: readonly StagedShodhanDraft[]): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (items.length === 0) {
      window.sessionStorage.removeItem(STAGED_SHODHAN_QUEUE_KEY);
      return;
    }
    window.sessionStorage.setItem(STAGED_SHODHAN_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

interface GrammarAuditBundle {
  readonly generatedAt?: string;
  readonly totalVersesScanned?: number;
  readonly flaggedVersesCount?: number;
  readonly totalErrors?: number;
  readonly totalWarnings?: number;
  readonly totalArshaNotes?: number;
  readonly auditsByVerseId: Readonly<Record<string, VerseGrammarAudit | undefined>>;
}

function toStaticProsodyDefectRefs(item: StaticAuditItem): ProsodyDefectRef[] {
  return [
    {
      domain: 'CHANDAS',
      ruleId: item.firedShastraRules[0]?.ruleId ?? 'CHANDAS_MISMATCH',
      severity: item.severity === 'ERROR' ? 'ERROR' : 'WARNING',
      meterExpected: item.meterName,
      meterDetected: item.meterName,
      explanationDevanagari: item.explanation,
      padaIndex: 0,
    },
  ];
}

function buildLiveProsodyDefectRefs(report: ShastraEngineReport): ProsodyDefectRef[] {
  const refs: ProsodyDefectRef[] = [];
  const meterLabel = report.meterSanskrit || report.meterName;

  if (!report.isValid) {
    const failedPadas = report.padas.filter((p) => !p.isValid);
    if (failedPadas.length > 0) {
      for (const pada of failedPadas) {
        refs.push({
          domain: 'CHANDAS',
          ruleId: report.firedShastraRules[0]?.ruleId ?? 'CHANDAS_PADA_MISMATCH',
          severity: 'ERROR',
          meterExpected: meterLabel,
          meterDetected: report.meterName,
          explanationDevanagari:
            pada.note ??
            `पाद ${pada.padaIndex + 1} (${pada.syllables.length} अक्षर) छन्द-विन्यास के अनुरूप नहीं है।`,
          padaIndex: pada.padaIndex,
        });
      }
    } else {
      refs.push({
        domain: 'CHANDAS',
        ruleId: 'CHANDAS_UNKNOWN_METER',
        severity: 'ERROR',
        meterExpected: meterLabel,
        meterDetected: report.meterName,
        explanationDevanagari: `अपरिचित छन्दः-विन्यास (${report.padas.map((p) => p.syllables.length).join(', ')} अक्षर)।`,
        padaIndex: 0,
      });
    }
  }

  for (const yw of report.yatiWarnings) {
    refs.push({
      domain: 'CHANDAS',
      ruleId: 'PANINI_YATI_SANDHI_SAMASA',
      severity: 'WARNING',
      meterExpected: meterLabel,
      meterDetected: report.meterName,
      explanationDevanagari: `पाद ${yw.padaIndex + 1} (स्थान ${yw.syllablePos}): ${yw.message}`,
      padaIndex: yw.padaIndex,
    });
  }

  return refs;
}

type SeverityFilter = 'ALL' | AuditSeverity;
type QueueDomainFilter = 'ALL' | 'CHANDAS' | 'VYAKARANA' | 'ARSHA';

function buildGrammarQueueItems(
  grammarBundle: GrammarAuditBundle,
  prosodyIds: ReadonlySet<string>
): StaticAuditItem[] {
  const items: StaticAuditItem[] = [];
  for (const entry of Object.values(grammarBundle.auditsByVerseId)) {
    if (
      !entry ||
      entry.errorCount <= 0 ||
      prosodyIds.has(entry.verseId) ||
      !entry.relativePath ||
      !entry.rawText ||
      !entry.textField
    ) {
      continue;
    }
    const errMsgs = entry.defects
      .filter((d) => d.severity === 'ERROR')
      .map((d) => `${d.sutraRef}: ${d.explanationDevanagari}`);
    items.push({
      verseId: entry.verseId,
      relativePath: entry.relativePath,
      schemaKind: entry.schemaKind ?? 'ramayana_sarga',
      textField: entry.textField,
      displayRef: entry.displayRef ?? entry.verseId,
      domain: entry.domain ?? 'ARSHA',
      meterName: 'पाणिनीय व्याकरणम्',
      severity: 'ERROR',
      rawText: entry.rawText,
      padas: [],
      explanation: errMsgs.join(' | ') || 'पाणिनीय व्याकरण-दोषः दृश्यते।',
      firedShastraRules: [],
    });
  }
  return items.sort((a, b) => a.verseId.localeCompare(b.verseId));
}

const DATASET_LABELS: Record<string, string> = {
  'ramayana/balakanda': 'वाल्मीकि रामायण — बालकाण्डम्',
  'ramayana/ayodhyakanda': 'वाल्मीकि रामायण — अयोध्याकाण्डम्',
  'ramayana/aranyakanda': 'वाल्मीकि रामायण — अरण्यकाण्डम्',
  'ramayana/kishkindhakanda': 'वाल्मीकि रामायण — किष्किन्धाकाण्डम्',
  'ramayana/sundarakanda': 'वाल्मीकि रामायण — सुन्दरकाण्डम्',
  'ramayana/yuddhakanda': 'वाल्मीकि रामायण — युद्धकाण्डम्',
  'ramayana/uttarakanda': 'वाल्मीकि रामायण — उत्तरकाण्डम्',
  'ramayana/mangala_shloka.json': 'वाल्मीकि रामायण — मङ्गल श्लोकाः',
  shlok_mala: 'श्लोक-माला संग्रह',
};

function getDatasetBucket(relativePath: string): string {
  const parts = relativePath.split('/');
  if (parts[0] === 'ramayana' && parts[1] && parts[1].endsWith('kanda')) {
    return `ramayana/${parts[1]}`;
  }
  if (parts[0] === 'shlok_mala') {
    return 'shlok_mala';
  }
  return relativePath;
}

function getDatasetLabel(bucket: string): string {
  return DATASET_LABELS[bucket] ?? bucket;
}

function getSeverityBadge(
  severity: AuditSeverity,
  isStandaloneGrammar = false
): { label: string; className: string } {
  if (isStandaloneGrammar) {
    return {
      label: 'व्याकरण-दोष',
      className: 'bg-status-warning/10 text-status-warning border-status-warning/30',
    };
  }
  if (severity === 'ERROR') {
    return {
      label: 'छन्द-दोष',
      className: 'bg-status-warning/10 text-status-warning border-status-warning/30',
    };
  }
  return {
    label: 'यति-सूचना',
    className: 'bg-status-info/10 text-status-info border-status-info/30',
  };
}

function neutralizeHtmlCommentMarkers(text: string): string {
  return text.replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
}

function buildGithubIssueUrl(
  verse: StaticAuditItem,
  proposedText: string,
  reason: string,
  liveReport: ShastraEngineReport,
  vyakaranaRuleIds: readonly string[]
): string {
  const trimmedReason = reason.trim();
  const payload: ShodhanIssuePayload = {
    verseId: verse.verseId,
    relativePath: verse.relativePath,
    schemaKind: verse.schemaKind,
    textField: verse.textField,
    proposedText,
    originalText: verse.rawText,
    domain: verse.domain,
    ...(trimmedReason ? { reason: trimmedReason } : {}),
    ...(vyakaranaRuleIds.length > 0 ? { vyakaranaRuleIds } : {}),
  };

  const title = `पाठ-शोधन प्रस्ताव: ${verse.displayRef}`;
  const meterDisplay = liveReport.meterSanskrit || liveReport.meterName;
  const serializedPayload = JSON.stringify(payload, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e');
  const bodyLines = [
    `### पाठ-शोधन अनुरोध (${neutralizeHtmlCommentMarkers(verse.displayRef)})`,
    '',
    `- **मूल सन्दर्भ:** ${neutralizeHtmlCommentMarkers(verse.displayRef)}`,
    `- **पूर्व निर्दिष्ट समस्या:** ${neutralizeHtmlCommentMarkers(verse.explanation)}`,
    `- **संशोधन के पश्चात् छन्दः:** ${neutralizeHtmlCommentMarkers(meterDisplay)}`,
    ...(trimmedReason
      ? [`- **विद्वान् की टिप्पणी:** ${neutralizeHtmlCommentMarkers(trimmedReason)}`]
      : []),
    '',
    '#### संशोधित पाठ',
    '```text',
    proposedText,
    '```',
    '',
    '<!-- SHODHAN_PAYLOAD_START -->',
    '```json',
    serializedPayload,
    '```',
    '<!-- SHODHAN_PAYLOAD_END -->',
  ];

  const params = new URLSearchParams({
    title,
    labels: 'shodhan',
    body: bodyLines.join('\n'),
  });

  return `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/new?${params.toString()}`;
}

export function ScholarCorrectionBoard() {
  const [bundle, setBundle] = React.useState<StaticAuditBundle | null>(null);
  const [grammarBundle, setGrammarBundle] = React.useState<GrammarAuditBundle>({
    auditsByVerseId: {},
  });
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const [severityFilter, setSeverityFilter] = React.useState<SeverityFilter>('ALL');
  const [domainFilter, setDomainFilter] = React.useState<QueueDomainFilter>('ALL');
  const [datasetFilter, setDatasetFilter] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [currentPage, setCurrentPage] = React.useState<number>(1);

  const [activeVerseId, setActiveVerseId] = React.useState<string | null>(null);
  const [deepLinkedVerseId, setDeepLinkedVerseId] = React.useState<string | null>(null);
  const [draftText, setDraftText] = React.useState<string>('');
  const [reasonText, setReasonText] = React.useState<string>('');
  const [missingDeepLinkId, setMissingDeepLinkId] = React.useState<string | null>(null);
  const [pendingIssuesMap, setPendingIssuesMap] = React.useState<
    ReadonlyMap<string, PendingIssueInfo>
  >(() => new Map());
  const [locallySubmittedIds, setLocallySubmittedIds] = React.useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [hidePendingVerses, setHidePendingVerses] = React.useState<boolean>(true);
  const [isRefreshingPending, setIsRefreshingPending] = React.useState<boolean>(false);
  const [manualReport, setManualReport] = React.useState<{
    verseId: string;
    text: string;
    report: ShastraEngineReport;
    checkCount: number;
  } | null>(null);

  const [stagedQueue, setStagedQueue] = React.useState<readonly StagedShodhanDraft[]>([]);
  const [hasHydratedStagedQueue, setHasHydratedStagedQueue] = React.useState<boolean>(false);
  const [batchReason, setBatchReason] = React.useState<string>('');
  const [isBulkDrawerOpen, setIsBulkDrawerOpen] = React.useState<boolean>(true);
  const [clipboardStatus, setClipboardStatus] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const [stagingFeedback, setStagingFeedback] = React.useState<{
    verseId: string;
    mode: 'added' | 'updated';
  } | null>(null);

  const editorRef = React.useRef<HTMLDivElement>(null);
  const diagnosticRef = React.useRef<HTMLDivElement>(null);
  const deepLinkPagedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    void loadExtendedPaniniKnowledge(undefined, { includePadanta: true });
    let cancelled = false;
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
    const auditUrl = `${basePath}/prosody-audits.json`;
    const grammarUrl = `${basePath}/grammar-audits.json`;

    const initialLocalIds = getLocallySubmittedIds();
    setLocallySubmittedIds(initialLocalIds);
    const storedStaged = readStagedQueueFromStorage().filter(
      (draft) => !initialLocalIds.has(draft.verseId)
    );
    setStagedQueue(storedStaged);
    setHasHydratedStagedQueue(true);

    const auditPromise = fetch(auditUrl).then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as StaticAuditBundle;
    });

    const grammarPromise = fetch(grammarUrl).then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as GrammarAuditBundle;
    });

    const pendingPromise = fetchPendingShodhanIssues();

    void Promise.allSettled([auditPromise, grammarPromise, pendingPromise]).then(
      ([auditResult, grammarResult, pendingResult]) => {
        if (cancelled) return;

        if (pendingResult.status === 'fulfilled') {
          setPendingIssuesMap(pendingResult.value);
        }

        if (grammarResult.status === 'fulfilled' && grammarResult.value?.auditsByVerseId) {
          setGrammarBundle(grammarResult.value);
        }

        if (auditResult.status === 'rejected') {
          setLoadError('श्लोक-परीक्षण सूची लोड करने में कठिनाई हुई। कृपया पृष्ठ पुनः लोड करें।');
          setIsLoading(false);
          return;
        }

        const data = auditResult.value;
        setBundle(data);
        setIsLoading(false);

        const requestedId = new URLSearchParams(window.location.search).get('verseId');
        if (requestedId) {
          const prosodyIdsSet = new Set(data.flaggedVerses.map((v) => v.verseId));
          const loadedGrammar =
            grammarResult.status === 'fulfilled' && grammarResult.value?.auditsByVerseId
              ? grammarResult.value
              : { auditsByVerseId: {} };
          const combined = [
            ...data.flaggedVerses,
            ...buildGrammarQueueItems(loadedGrammar, prosodyIdsSet),
          ];
          const foundIndex = combined.findIndex((item) => item.verseId === requestedId);
          if (foundIndex >= 0) {
            const match = combined[foundIndex];
            setDeepLinkedVerseId(match.verseId);
            setActiveVerseId(match.verseId);
            setDraftText(match.rawText);
            setReasonText('');
            deepLinkPagedRef.current = match.verseId;
            setMissingDeepLinkId(null);
          } else {
            setMissingDeepLinkId(requestedId);
          }
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, []);

  const prosodyVerseIds = React.useMemo<ReadonlySet<string>>(() => {
    if (!bundle) return new Set();
    return new Set(bundle.flaggedVerses.map((item) => item.verseId));
  }, [bundle]);

  const allQueueItems = React.useMemo<readonly StaticAuditItem[]>(() => {
    if (!bundle) return [];
    const extraGrammarItems = buildGrammarQueueItems(grammarBundle, prosodyVerseIds);
    return [...bundle.flaggedVerses, ...extraGrammarItems];
  }, [bundle, grammarBundle, prosodyVerseIds]);

  const unifiedAuditsMap = React.useMemo<ReadonlyMap<string, UnifiedVerseAudit>>(() => {
    const prosodyMap: Record<string, readonly ProsodyDefectRef[]> = {};
    if (bundle) {
      for (const item of bundle.flaggedVerses) {
        prosodyMap[item.verseId] = toStaticProsodyDefectRefs(item);
      }
    }
    return mergeAuditsByVerseId(prosodyMap, grammarBundle);
  }, [bundle, grammarBundle]);

  const handleRefreshPendingIssues = React.useCallback(() => {
    setIsRefreshingPending(true);
    setLocallySubmittedIds(getLocallySubmittedIds());
    void fetchPendingShodhanIssues({ forceRefresh: true })
      .then((map) => {
        setPendingIssuesMap(map);
      })
      .finally(() => {
        setIsRefreshingPending(false);
      });
  }, []);

  // Mandatory pruning: never retain staged drafts for verses already pending or locally submitted
  React.useEffect(() => {
    if (!hasHydratedStagedQueue) return;
    setStagedQueue((prev) => {
      const next = prev.filter(
        (draft) => !pendingIssuesMap.has(draft.verseId) && !locallySubmittedIds.has(draft.verseId)
      );
      return next.length === prev.length ? prev : next;
    });
  }, [hasHydratedStagedQueue, pendingIssuesMap, locallySubmittedIds]);

  React.useEffect(() => {
    if (!hasHydratedStagedQueue) return;
    writeStagedQueueToStorage(stagedQueue);
  }, [hasHydratedStagedQueue, stagedQueue]);

  const activeStagedItems = React.useMemo<readonly StagedShodhanDraft[]>(
    () =>
      stagedQueue.filter(
        (draft) => !pendingIssuesMap.has(draft.verseId) && !locallySubmittedIds.has(draft.verseId)
      ),
    [stagedQueue, pendingIssuesMap, locallySubmittedIds]
  );

  const activeStagedMap = React.useMemo<ReadonlyMap<string, StagedShodhanDraft>>(() => {
    const map = new Map<string, StagedShodhanDraft>();
    for (const draft of activeStagedItems) {
      map.set(draft.verseId, draft);
    }
    return map;
  }, [activeStagedItems]);

  const bulkExportPlan = React.useMemo(
    () =>
      buildBulkShodhanExportPlan(activeStagedItems, {
        owner: GITHUB_OWNER,
        repo: GITHUB_REPO,
        batchNote: batchReason,
        maxUrlChars: MAX_GITHUB_ISSUE_URL_CHARS,
      }),
    [activeStagedItems, batchReason]
  );

  const handleStageForBulk = React.useCallback(
    (
      item: StaticAuditItem,
      proposedText: string,
      reason: string,
      report: ShastraEngineReport,
      vyakaranaRuleIds: readonly string[]
    ) => {
      if (pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId)) {
        return;
      }
      const trimmedReason = reason.trim();
      const nextDraft: StagedShodhanDraft = {
        verseId: item.verseId,
        relativePath: item.relativePath,
        schemaKind: item.schemaKind,
        textField: item.textField,
        originalText: item.rawText,
        proposedText,
        displayRef: item.displayRef,
        domain: item.domain,
        meterName: report.meterSanskrit || report.meterName || item.meterName,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
        ...(vyakaranaRuleIds.length > 0 ? { vyakaranaRuleIds } : {}),
      };
      const alreadyExists = activeStagedMap.has(item.verseId);
      setStagedQueue((prev) => {
        const filtered = prev.filter((d) => d.verseId !== item.verseId);
        return [...filtered, nextDraft];
      });
      setIsBulkDrawerOpen(true);
      setClipboardStatus('idle');
      setExportNotice(null);
      setStagingFeedback({
        verseId: item.verseId,
        mode: alreadyExists ? 'updated' : 'added',
      });
    },
    [pendingIssuesMap, locallySubmittedIds, activeStagedMap]
  );

  const handleRemoveStagedItem = React.useCallback((verseId: string) => {
    setStagedQueue((prev) => prev.filter((draft) => draft.verseId !== verseId));
    setClipboardStatus('idle');
  }, []);

  const handleClearStagedQueue = React.useCallback(() => {
    setStagedQueue([]);
    setClipboardStatus('idle');
    setStagingFeedback(null);
  }, []);

  const handleBulkExportClick = React.useCallback((exportedVerseIds: readonly string[]) => {
    if (exportedVerseIds.length === 0) return;
    markLocallySubmittedMany(exportedVerseIds);
    const updatedLocal = getLocallySubmittedIds();
    setLocallySubmittedIds(updatedLocal);
    const exportedSet = new Set(exportedVerseIds);
    setStagedQueue((prev) => prev.filter((draft) => !exportedSet.has(draft.verseId)));
    setClipboardStatus('idle');
    setStagingFeedback(null);
    setExportNotice(
      `${exportedVerseIds.length} श्लोकों का समूह प्रस्ताव GitHub पर खोला गया और समीक्षाधीन सूची में जोड़ा गया।`
    );
  }, []);

  const handleCopyBulkMarkdown = React.useCallback(async () => {
    const ok = await copyTextToClipboard(bulkExportPlan.markdownBody);
    setClipboardStatus(ok ? 'copied' : 'failed');
  }, [bulkExportPlan.markdownBody]);

  const handleOpenClipboardFallbackLink = React.useCallback(async () => {
    const verseIds = bulkExportPlan.verseIds;
    if (clipboardStatus === 'copied') {
      handleBulkExportClick(verseIds);
      return;
    }
    const ok = await copyTextToClipboard(bulkExportPlan.markdownBody);
    if (ok) {
      setClipboardStatus('copied');
      handleBulkExportClick(verseIds);
    } else {
      setClipboardStatus('failed');
    }
  }, [
    clipboardStatus,
    bulkExportPlan.markdownBody,
    bulkExportPlan.verseIds,
    handleBulkExportClick,
  ]);

  const datasetBuckets = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allQueueItems) {
      const bucket = getDatasetBucket(item.relativePath);
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [allQueueItems]);

  const underReviewCount = React.useMemo(() => {
    let count = 0;
    for (const item of allQueueItems) {
      if (pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId)) {
        count++;
      }
    }
    return count;
  }, [allQueueItems, pendingIssuesMap, locallySubmittedIds]);

  const domainCounts = React.useMemo(() => {
    let chandas = 0;
    let vyakarana = 0;
    let arsha = 0;
    for (const item of allQueueItems) {
      if (prosodyVerseIds.has(item.verseId)) chandas++;
      const unified = unifiedAuditsMap.get(item.verseId);
      const hasGrammar = (unified?.grammarDefects.length ?? 0) > 0;
      if (hasGrammar) vyakarana++;
      const hasArshaGrammar =
        unified?.grammarDefects.some((d) => d.severity === 'ARSHA_NOTE') ?? false;
      const hasArshaProsody = item.firedShastraRules.some(
        (r) => r.outcome === 'SHASTRA_LICENSE_APPLIED'
      );
      if (hasArshaGrammar || hasArshaProsody) arsha++;
    }
    return {
      all: allQueueItems.length,
      chandas,
      vyakarana,
      arsha,
    };
  }, [allQueueItems, prosodyVerseIds, unifiedAuditsMap]);

  const filteredVerses = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return allQueueItems.filter((item) => {
      const isUnderReview =
        pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId);
      if (hidePendingVerses && isUnderReview && item.verseId !== deepLinkedVerseId) {
        return false;
      }

      const unified = unifiedAuditsMap.get(item.verseId);
      if (domainFilter === 'CHANDAS' && !prosodyVerseIds.has(item.verseId)) {
        return false;
      }
      if (domainFilter === 'VYAKARANA' && (unified?.grammarDefects.length ?? 0) === 0) {
        return false;
      }
      if (domainFilter === 'ARSHA') {
        const hasArshaGrammar =
          unified?.grammarDefects.some((d) => d.severity === 'ARSHA_NOTE') ?? false;
        const hasArshaProsody = item.firedShastraRules.some(
          (r) => r.outcome === 'SHASTRA_LICENSE_APPLIED'
        );
        if (!hasArshaGrammar && !hasArshaProsody) {
          return false;
        }
      }

      const hasAnyError =
        item.severity === 'ERROR' ||
        (unified?.grammarDefects.some((d) => d.severity === 'ERROR') ?? false);
      if (severityFilter === 'ERROR' && !hasAnyError) {
        return false;
      }
      if (severityFilter === 'YATI_WARNING' && item.severity !== 'YATI_WARNING') {
        return false;
      }
      if (datasetFilter !== 'ALL' && getDatasetBucket(item.relativePath) !== datasetFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.verseId.toLowerCase().includes(q) ||
        item.displayRef.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q)
      );
    });
  }, [
    allQueueItems,
    prosodyVerseIds,
    unifiedAuditsMap,
    domainFilter,
    severityFilter,
    datasetFilter,
    searchQuery,
    hidePendingVerses,
    pendingIssuesMap,
    locallySubmittedIds,
    deepLinkedVerseId,
  ]);

  const prioritizedVerses = React.useMemo<readonly PrioritizedShodhanEntry[]>(() => {
    return sortShodhanPriorityQueue(
      filteredVerses,
      prosodyVerseIds,
      unifiedAuditsMap,
      pendingIssuesMap,
      locallySubmittedIds
    );
  }, [filteredVerses, prosodyVerseIds, unifiedAuditsMap, pendingIssuesMap, locallySubmittedIds]);

  React.useEffect(() => {
    const targetId = deepLinkPagedRef.current;
    if (!targetId) return;
    const idx = prioritizedVerses.findIndex((entry) => entry.item.verseId === targetId);
    if (idx < 0) return;
    deepLinkPagedRef.current = null;
    setCurrentPage(Math.floor(idx / ITEMS_PER_PAGE) + 1);
    window.requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [prioritizedVerses]);

  const totalPages = Math.max(1, Math.ceil(prioritizedVerses.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const pagedVerses = React.useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return prioritizedVerses.slice(start, start + ITEMS_PER_PAGE);
  }, [prioritizedVerses, safePage]);

  const activeVerse = React.useMemo(() => {
    if (!activeVerseId) return null;
    return allQueueItems.find((item) => item.verseId === activeVerseId) ?? null;
  }, [allQueueItems, activeVerseId]);

  const liveReport = React.useMemo<ShastraEngineReport | null>(() => {
    if (!activeVerse) return null;
    if (
      manualReport &&
      manualReport.verseId === activeVerse.verseId &&
      manualReport.text === draftText
    ) {
      return manualReport.report;
    }
    return shastraProsodyEngine.analyze(draftText, { domain: activeVerse.domain });
  }, [activeVerse, draftText, manualReport]);

  const handleManualReverify = () => {
    if (!activeVerse) return;
    const report = shastraProsodyEngine.analyze(draftText, { domain: activeVerse.domain });
    setManualReport((prev) => ({
      verseId: activeVerse.verseId,
      text: draftText,
      report,
      checkCount: prev && prev.verseId === activeVerse.verseId ? prev.checkCount + 1 : 1,
    }));
    diagnosticRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleSelectVerse = (item: StaticAuditItem) => {
    if (activeVerseId === item.verseId) {
      setActiveVerseId(null);
      return;
    }
    const existingStaged = activeStagedMap.get(item.verseId);
    setActiveVerseId(item.verseId);
    setDraftText(existingStaged ? existingStaged.proposedText : item.rawText);
    setReasonText(existingStaged?.reason ?? '');
    setManualReport(null);
    setMissingDeepLinkId(null);
    setStagingFeedback(null);
  };

  const handleSeverityChange = (next: SeverityFilter) => {
    setSeverityFilter(next);
    setCurrentPage(1);
  };

  const handleDatasetChange = (next: string) => {
    setDatasetFilter(next);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleApplyGrammarSuggestion = (
    defect: Extract<UnifiedShodhanDefect, { domain: 'VYAKARANA' }>
  ) => {
    if (defect.suggestedText === undefined) return;
    const baseText = draftText.normalize('NFC').trim();
    const updated = applyDefectSuggestion(
      baseText,
      defect.span,
      defect.matchedText,
      defect.suggestedText
    );
    if (updated === baseText) return;
    setDraftText(updated);
    if (activeVerse) {
      const report = shastraProsodyEngine.analyze(updated, { domain: activeVerse.domain });
      setManualReport((prev) => ({
        verseId: activeVerse.verseId,
        text: updated,
        report,
        checkCount: prev && prev.verseId === activeVerse.verseId ? prev.checkCount + 1 : 1,
      }));
    }
  };

  const renderInlineEditor = (item: StaticAuditItem) => {
    const pendingInfo = pendingIssuesMap.get(item.verseId);
    const isLocallySubmitted = locallySubmittedIds.has(item.verseId);
    if (pendingInfo || isLocallySubmitted) {
      return (
        <div
          ref={activeVerseId === item.verseId ? editorRef : undefined}
          className="mt-4 pt-4 border-t border-border-subtle"
        >
          <div className="rounded-xl border border-border-strong bg-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-textPrimary">
            <span>
              इस श्लोक के लिए सुधार प्रस्ताव पहले से ही समीक्षाधीन है; पुनरावृत्ति से बचने हेतु नया प्रस्ताव आवश्यक नहीं है।
            </span>
            {pendingInfo && (
              <a
                href={pendingInfo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft transition-colors shrink-0"
              >
                <span>समीक्षाधीन (अंक {pendingInfo.issueNumber})</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }

    if (!liveReport) return null;
    const isModified =
      draftText.trim().normalize('NFC') !== item.rawText.trim().normalize('NFC');
    const canSubmit = liveReport.isValid && isModified && draftText.trim().length > 0;
    const isAlreadyStaged = activeStagedMap.has(item.verseId);
    const unifiedAudit = unifiedAuditsMap.get(item.verseId);
    const liveProsodyDefects = buildLiveProsodyDefectRefs(liveReport);
    const liveGrammarAudit = grammarEngine.auditVerse(item.verseId, draftText);
    const vyakaranaRuleIds = Array.from(
      new Set([
        ...(unifiedAudit?.grammarDefects ?? []).map((d) => d.ruleId),
        ...liveGrammarAudit.defects.map((d) => d.ruleId),
      ])
    );
    const issueUrl = canSubmit
      ? buildGithubIssueUrl(item, draftText, reasonText, liveReport, vyakaranaRuleIds)
      : '';

    return (
      <div
        ref={activeVerseId === item.verseId ? editorRef : undefined}
        className="mt-4 pt-4 border-t border-border-subtle space-y-4"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`editor-${item.verseId}`}
              className="text-sm font-medium text-textPrimary"
            >
              संशोधित श्लोक पाठ (दण्ड एवं श्लोक-संख्या सहित)
            </label>
            <button
              type="button"
              onClick={() => setDraftText(item.rawText)}
              disabled={!isModified}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-border-subtle text-xs font-medium text-textSecondary hover:text-textPrimary hover:bg-subtle disabled:opacity-40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>मूल पाठ पुनः रखें</span>
            </button>
          </div>

          <textarea
            id={`editor-${item.verseId}`}
            name={`editor-${item.verseId}`}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            rows={4}
            spellCheck={false}
            className="w-full rounded-xl border border-border-strong bg-canvas p-4 font-adishila text-lg leading-relaxed text-textPrimary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
          />
        </div>

        {/* Live Shastra Prosody Verification Status */}
        <div
          ref={activeVerseId === item.verseId ? diagnosticRef : undefined}
          aria-live="polite"
          className={`rounded-xl border p-4 space-y-3 ${
            liveReport.isValid
              ? liveReport.yatiWarnings.length > 0
                ? 'border-status-info/30 bg-status-info/5'
                : 'border-status-success/30 bg-status-success/5'
              : 'border-status-warning/30 bg-status-warning/5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {liveReport.isValid ? (
                <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-status-warning shrink-0" />
              )}
              <span className="text-sm font-medium text-textPrimary">
                {liveReport.isValid
                  ? liveReport.yatiWarnings.length > 0
                    ? `छन्दः शुद्धम् (${liveReport.meterSanskrit || liveReport.meterName}) — यति-सूचना शेष`
                    : `छन्दः शुद्धम् — ${liveReport.meterSanskrit || liveReport.meterName}`
                  : `छन्द-दोषः दृश्यते (${liveReport.meterSanskrit || liveReport.meterName})`}
              </span>
            </div>
            <span className="text-xs text-textMuted tabular-nums">
              {manualReport &&
              manualReport.verseId === item.verseId &&
              manualReport.text === draftText
                ? `पुनः परीक्षित (#${manualReport.checkCount}) • `
                : ''}
              कुल पाद: {liveReport.padas.length}
            </span>
          </div>

          {liveReport.padas.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {liveReport.padas.map((pada) => (
                <div
                  key={pada.padaIndex}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    pada.isValid
                      ? 'border-border-subtle bg-surface text-textSecondary'
                      : 'border-status-warning/40 bg-surface text-status-warning'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span>पाद {pada.padaIndex + 1}</span>
                    <span className="tabular-nums text-textMuted">
                      {pada.syllables.length} अक्षर • {pada.matraCount} मात्रा
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] tracking-wide text-textPrimary break-all">
                    {pada.resolvedPattern || '—'}
                  </div>
                  {pada.note && <div className="mt-1 text-[11px]">{pada.note}</div>}
                </div>
              ))}
            </div>
          )}

          {liveReport.yatiWarnings.length > 0 && (
            <div className="space-y-1 text-xs text-status-info">
              {liveReport.yatiWarnings.map((yw, idx) => (
                <div key={`${yw.padaIndex}-${yw.syllablePos}-${idx}`} className="flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    पाद {yw.padaIndex + 1} (स्थान {yw.syllablePos}): {yw.message}
                  </span>
                </div>
              ))}
            </div>
          )}

          {liveReport.firedShastraRules.length > 0 && (
            <details className="text-xs text-textSecondary">
              <summary className="cursor-pointer font-medium text-textPrimary hover:text-accent">
                प्रयुक्त शास्त्र-नियम ({liveReport.firedShastraRules.length})
              </summary>
              <ul className="mt-2 space-y-1.5 pl-4 list-disc">
                {liveReport.firedShastraRules.map((rule, idx) => (
                  <li key={`${rule.ruleId}-${idx}`}>
                    <span className="font-medium text-textPrimary">{rule.sanskritSutra}</span>
                    {' — '}
                    <span>{rule.detail}</span>
                    <span className="text-textMuted"> ({rule.source})</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {/* Unified Chandas & Vyakarana Defect Panel */}
        <UnifiedDefectPanel
          verseId={item.verseId}
          draftText={draftText}
          prosodyDefects={liveProsodyDefects}
          initialGrammarDefects={unifiedAudit?.grammarDefects ?? []}
          onRescanAll={handleManualReverify}
          onApplySuggestion={handleApplyGrammarSuggestion}
        />

        <div className="space-y-2">
          <label
            htmlFor={`reason-${item.verseId}`}
            className="block text-sm font-medium text-textPrimary"
          >
            संशोधन का संक्षिप्त कारण (ऐच्छिक)
          </label>
          <input
            id={`reason-${item.verseId}`}
            name={`reason-${item.verseId}`}
            type="text"
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="यथा: सन्धिसंशोधनम्, मात्रा-शुद्धिः, विसर्ग-योजनम्"
            className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
          />
        </div>

        {liveReport.isValid && liveGrammarAudit.errorCount > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 flex items-start gap-2.5 text-xs text-status-warning"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              चेतावनी: छन्दः शुद्ध है, किन्तु वर्तमान पाठ में अभी भी{' '}
              <strong className="font-semibold tabular-nums">{liveGrammarAudit.errorCount}</strong>{' '}
              पाणिनीय व्याकरण-दोष (Error) शेष हैं। प्रस्ताव भेजने से पूर्व ऊपर &ldquo;लागू करें&rdquo; बटन या संपादन से व्याकरण भी जाँच लें।
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-textMuted">
            {!isModified
              ? 'प्रस्ताव भेजने से पूर्व ऊपर पाठ में आवश्यक संशोधन करें।'
              : !liveReport.isValid
                ? 'छन्द-परीक्षण शुद्ध होने पर ही सुधार प्रस्ताव भेजा जा सकेगा।'
                : 'समीक्षा के उपरान्त स्वीकृत संशोधन स्वतः ग्रन्थ-संग्रह में सम्मिलित हो जाएगा।'}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleManualReverify}
              disabled={draftText.trim().length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-canvas px-4 py-2.5 text-sm font-medium text-textPrimary hover:bg-subtle disabled:opacity-40 transition-colors"
            >
              <SpellCheck className="w-4 h-4 text-accent" />
              <span>पुनः छन्द-परीक्षण करें</span>
            </button>

            {canSubmit ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleStageForBulk(item, draftText, reasonText, liveReport, vyakaranaRuleIds)
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-accent bg-accent-soft px-4 py-2.5 text-sm font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAlreadyStaged ? 'समूह में जोड़ें (अद्यतन)' : 'समूह में जोड़ें'}</span>
                </button>

                <a
                  href={issueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    markLocallySubmitted(item.verseId);
                    setLocallySubmittedIds(getLocallySubmittedIds());
                    setStagedQueue((prev) => prev.filter((draft) => draft.verseId !== item.verseId));
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover transition-colors"
                >
                  <span>सुधार प्रस्ताव भेजें (समीक्षा हेतु)</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-2 rounded-xl bg-subtle px-4 py-2.5 text-sm font-medium text-textMuted border border-border-subtle cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  <span>समूह में जोड़ें</span>
                </button>

                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-2 rounded-xl bg-subtle px-5 py-2.5 text-sm font-medium text-textMuted border border-border-subtle cursor-not-allowed"
                >
                  <span>सुधार प्रस्ताव भेजें (समीक्षा हेतु)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {stagingFeedback && stagingFeedback.verseId === item.verseId && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-status-success/30 bg-status-success/5 px-4 py-2.5 text-xs text-status-success flex items-center justify-between gap-2"
          >
            <span>
              {stagingFeedback.mode === 'updated'
                ? 'इस श्लोक का संशोधन समूह निर्यात सूची में अद्यतन किया गया।'
                : 'यह श्लोक समूह निर्यात सूची में जोड़ा गया। ऊपर समूह पैनल से एक साथ GitHub प्रस्ताव खोलें।'}
            </span>
            <span className="font-medium tabular-nums shrink-0">
              संचित: {activeStagedItems.length}
            </span>
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-surface p-8 text-center text-sm text-textSecondary">
        श्लोक-परीक्षण विवरण लोड हो रहा है...
      </div>
    );
  }

  if (loadError || !bundle) {
    return (
      <div className="rounded-2xl border border-status-warning/30 bg-surface p-8 text-center text-sm text-status-warning">
        {loadError ?? 'श्लोक-परीक्षण विवरण उपलब्ध नहीं है।'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Metrics Bar */}
      <section
        aria-label="छन्दः परीक्षण सारांश"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-1">
          <div className="text-xs text-textMuted">परीक्षित कुल श्लोक</div>
          <div className="text-2xl font-semibold text-textPrimary tabular-nums">
            {bundle.summary.totalVerses.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-textSecondary tabular-nums">
            {bundle.summary.filesScanned.toLocaleString('en-IN')} संचिकाएँ
          </div>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-1">
          <div className="text-xs text-textMuted">छन्दः-शुद्ध श्लोक</div>
          <div className="text-2xl font-semibold text-status-success tabular-nums">
            {bundle.summary.validVerses.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-textSecondary tabular-nums">
            आर्ष-प्रयोग अनुमत: {bundle.summary.shastraLicenseCount.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-1">
          <div className="text-xs text-textMuted">शोधन-अपेक्षित श्लोक</div>
          <div className="text-2xl font-semibold text-accent tabular-nums">
            {allQueueItems.length.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-textSecondary tabular-nums">
            छन्द-दोष: {bundle.summary.errorCount.toLocaleString('en-IN')} • व्याकरण-दोष:{' '}
            {(grammarBundle.totalErrors ?? 0).toLocaleString('en-IN')} • यति-सूचना:{' '}
            {bundle.summary.yatiWarningCount.toLocaleString('en-IN')} • समीक्षाधीन:{' '}
            {underReviewCount.toLocaleString('en-IN')}
          </div>
        </div>
      </section>

      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-status-success/30 bg-status-success/5 p-4 flex items-center justify-between gap-3 text-sm text-status-success"
        >
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="सूचना बन्द करें"
            className="inline-flex items-center justify-center rounded-lg p-1 text-status-success hover:bg-status-success/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Staged Export Panel */}
      {activeStagedItems.length > 0 && (
        <section
          aria-label="समूह पाठ-शोधन निर्यात"
          className="rounded-2xl border border-accent/40 bg-surface p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Layers className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-sm font-semibold text-textPrimary">
                समूह पाठ-शोधन निर्यात
              </h2>
              <span className="inline-flex items-center rounded-lg border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent tabular-nums">
                {activeStagedItems.length} संचित
              </span>
              {bulkExportPlan.mode !== 'direct-url' && (
                <span className="inline-flex items-center rounded-lg border border-status-info/30 bg-status-info/10 px-2 py-0.5 text-[11px] font-medium text-status-info">
                  {bulkExportPlan.mode === 'chunked-urls'
                    ? `${bulkExportPlan.chunks.length} भाग / क्लिपबोर्ड विकल्प`
                    : 'क्लिपबोर्ड-सहायता आवश्यक'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClearStagedQueue}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textSecondary hover:text-status-warning hover:border-status-warning/40 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>सभी हटाएँ</span>
              </button>

              <button
                type="button"
                aria-expanded={isBulkDrawerOpen}
                onClick={() => setIsBulkDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:bg-subtle transition-colors"
              >
                <span>{isBulkDrawerOpen ? 'समेटें' : 'विस्तारित करें'}</span>
                {isBulkDrawerOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {isBulkDrawerOpen && (
            <div className="space-y-4 pt-2 border-t border-border-subtle">
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {activeStagedItems.map((draft) => (
                  <li
                    key={draft.verseId}
                    className="rounded-xl border border-border-subtle bg-canvas p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-textPrimary">
                          {draft.displayRef || draft.verseId}
                        </span>
                        <span className="font-mono text-textMuted">{draft.verseId}</span>
                        {draft.meterName && (
                          <span className="rounded-lg border border-border-subtle bg-subtle px-2 py-0.5 text-[11px] text-textSecondary">
                            {draft.meterName}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveStagedItem(draft.verseId)}
                        aria-label={`${draft.displayRef || draft.verseId} को समूह से हटाएँ`}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-textSecondary hover:text-status-warning hover:border-status-warning/40 transition-colors"
                      >
                        <X className="w-3 h-3" />
                        <span>हटाएँ</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2">
                        <div className="text-[11px] text-textMuted mb-1">मूल पाठ</div>
                        <p className="font-adishila text-textSecondary whitespace-pre-line line-clamp-2">
                          {draft.originalText}
                        </p>
                      </div>
                      <div className="rounded-lg border border-status-success/30 bg-status-success/5 px-3 py-2">
                        <div className="text-[11px] text-status-success mb-1">संशोधित पाठ</div>
                        <p className="font-adishila text-textPrimary whitespace-pre-line line-clamp-2">
                          {draft.proposedText}
                        </p>
                      </div>
                    </div>

                    {draft.reason && (
                      <p className="text-[11px] text-textSecondary">
                        टिप्पणी: {draft.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5">
                <label
                  htmlFor="bulk-batch-reason"
                  className="block text-xs font-medium text-textPrimary"
                >
                  समूह टिप्पणी (ऐच्छिक — सभी चयनित श्लोकों के साझा प्रस्ताव हेतु)
                </label>
                <input
                  id="bulk-batch-reason"
                  name="bulk-batch-reason"
                  type="text"
                  value={batchReason}
                  onChange={(e) => {
                    setBatchReason(e.target.value);
                    setClipboardStatus('idle');
                  }}
                  placeholder="यथा: सर्गगत दण्ड, विसर्ग एवं मात्रा-संशोधन समूह"
                  className="w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
                />
              </div>

              {bulkExportPlan.mode === 'direct-url' && bulkExportPlan.directUrl ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-textSecondary tabular-nums">
                    सभी {bulkExportPlan.verseIds.length} श्लोक एकल GitHub समूह प्रस्ताव में समाहित हैं।
                  </p>
                  <a
                    href={bulkExportPlan.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleBulkExportClick(bulkExportPlan.verseIds)}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover transition-colors"
                  >
                    <span>समूह प्रस्ताव भेजें ({bulkExportPlan.verseIds.length} श्लोक)</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-border-subtle bg-canvas p-4">
                  <p className="text-xs text-textSecondary leading-relaxed">
                    प्रस्ताव का आकार ब्राउज़र URL सीमा ({MAX_GITHUB_ISSUE_URL_CHARS.toLocaleString('en-IN')} अक्षर) से अधिक है।
                    आप नीचे से क्लिपबोर्ड द्वारा एकल समूह प्रस्ताव खोल सकते हैं
                    {bulkExportPlan.chunks.length > 0
                      ? ' अथवा प्रत्येक भाग को अलग-अलग क्लिक करके भेज सकते हैं।'
                      : '।'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleCopyBulkMarkdown()}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-on-accent hover:bg-accent-hover transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>पूर्ण विवरण क्लिपबोर्ड पर कॉपी करें</span>
                    </button>

                    <a
                      href={bulkExportPlan.clipboardFallbackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleOpenClipboardFallbackLink()}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-medium transition-colors ${
                        clipboardStatus === 'copied'
                          ? 'border-status-success bg-status-success/10 text-status-success hover:bg-status-success/20'
                          : 'border-border-strong bg-surface text-textPrimary hover:bg-subtle'
                      }`}
                    >
                      <span>GitHub एकल प्रस्ताव पृष्ठ खोलें (Ctrl+V से पेस्ट करें)</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  {clipboardStatus === 'copied' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="rounded-lg border border-status-success/30 bg-status-success/5 px-3 py-2 text-xs text-status-success"
                    >
                      पूर्ण समूह विवरण ({bulkExportPlan.verseIds.length} श्लोक) क्लिपबोर्ड में कॉपी हो गया है।
                      अब ऊपर दिए गए &ldquo;GitHub एकल प्रस्ताव पृष्ठ खोलें&rdquo; लिंक पर क्लिक कर विवरण बॉक्स में पेस्ट (Ctrl+V / Cmd+V) करें।
                    </div>
                  )}

                  {clipboardStatus === 'failed' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="space-y-2 rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-xs text-status-warning"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          क्लिपबोर्ड में स्वतः कॉपी नहीं हो सका। कृपया नीचे दिए गए पाठ को मैन्युअल कॉपी करें और फिर GitHub लिंक खोलें।
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyBulkMarkdown()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-status-warning/40 bg-surface px-3 py-1 text-xs font-medium text-textPrimary hover:bg-subtle transition-colors"
                          >
                            <Copy className="w-3 h-3" />
                            <span>पुनः कॉपी करें</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBulkExportClick(bulkExportPlan.verseIds)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-status-success/40 bg-surface px-3 py-1 text-xs font-medium text-status-success hover:bg-subtle transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>मैंने मैन्युअल पेस्ट कर दिया — सूची चिह्नित करें</span>
                          </button>
                        </div>
                      </div>

                      <pre className="rounded-lg border border-border-subtle bg-surface p-3 text-[11px] font-mono text-textPrimary overflow-x-auto max-h-56 whitespace-pre-wrap break-words select-all">
                        {bulkExportPlan.markdownBody}
                      </pre>
                    </div>
                  )}

                  {bulkExportPlan.chunks.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border-subtle">
                      <div className="text-xs font-medium text-textPrimary">
                        अथवा URL-सुरक्षित भागों में भेजें ({bulkExportPlan.chunks.length} भाग):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {bulkExportPlan.chunks.map((chunk) => (
                          <a
                            key={`bulk-chunk-${chunk.index}`}
                            href={chunk.issueUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleBulkExportClick(chunk.verseIds)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-xs font-medium text-textPrimary hover:border-accent hover:text-accent transition-colors tabular-nums"
                          >
                            <span>
                              भाग {chunk.index + 1}/{chunk.totalChunks} ({chunk.verseIds.length} श्लोक)
                            </span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {missingDeepLinkId && (
        <div className="rounded-2xl border border-border-subtle bg-surface p-4 flex items-center justify-between gap-3 text-sm text-textSecondary">
          <span>
            निर्दिष्ट श्लोक (<span className="font-mono text-textPrimary">{missingDeepLinkId}</span>) वर्तमान त्रुटि-सूची में नहीं है अथवा पहले ही शुद्ध हो चुका है।
          </span>
          <button
            type="button"
            onClick={() => setMissingDeepLinkId(null)}
            className="text-xs font-medium text-accent hover:underline shrink-0"
          >
            हटाएँ
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <section className="rounded-2xl border border-border-subtle bg-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Domain Filter Pills */}
          <div className="inline-flex flex-wrap items-center gap-2" role="group" aria-label="शास्त्र विभाग">
            {(
              [
                { value: 'ALL', label: `सभी (${domainCounts.all})` },
                { value: 'CHANDAS', label: `छन्द (${domainCounts.chandas})` },
                { value: 'VYAKARANA', label: `व्याकरण (${domainCounts.vyakarana})` },
                { value: 'ARSHA', label: `आर्ष (${domainCounts.arsha})` },
              ] as const
            ).map((opt) => {
              const active = domainFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setDomainFilter(opt.value);
                    setCurrentPage(1);
                  }}
                  aria-pressed={active}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition-colors tabular-nums ${
                    active
                      ? 'bg-accent text-on-accent border-accent'
                      : 'bg-canvas text-textSecondary border-border-subtle hover:border-border-strong hover:text-textPrimary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Severity Tabs */}
          <div className="inline-flex flex-wrap items-center gap-2" role="group" aria-label="गम्भीरता श्रेणी">
            {(
              [
                { value: 'ALL', label: 'समस्त स्तर' },
                { value: 'ERROR', label: 'दोष (Error)' },
                { value: 'YATI_WARNING', label: `यति-सूचना (${bundle.summary.yatiWarningCount})` },
              ] as const
            ).map((opt) => {
              const active = severityFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSeverityChange(opt.value)}
                  aria-pressed={active}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition-colors tabular-nums ${
                    active
                      ? 'bg-subtle text-textPrimary border-border-strong'
                      : 'bg-canvas text-textSecondary border-border-subtle hover:border-border-strong hover:text-textPrimary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Dataset Select & Search Input */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <select
              id="shodhan-dataset-filter"
              name="shodhan-dataset-filter"
              value={datasetFilter}
              onChange={(e) => handleDatasetChange(e.target.value)}
              aria-label="ग्रन्थ अथवा काण्ड चुनें"
              className="rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-xs text-textPrimary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            >
              <option value="ALL">समस्त ग्रन्थ एवं काण्ड ({allQueueItems.length})</option>
              {datasetBuckets.map(([bucket, count]) => (
                <option key={bucket} value={bucket}>
                  {getDatasetLabel(bucket)} ({count})
                </option>
              ))}
            </select>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="shodhan-verse-search"
                name="shodhan-verse-search"
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="सन्दर्भ, श्लोक पाठ या क्रमाङ्क से खोजें"
                aria-label="श्लोक खोजें"
                className="w-full rounded-xl border border-border-subtle bg-canvas pl-9 pr-3 py-2 text-xs text-textPrimary placeholder:text-textMuted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-subtle text-xs text-textMuted tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              प्रदर्शित श्लोक: {filteredVerses.length} में से{' '}
              {filteredVerses.length === 0
                ? '0'
                : `${(safePage - 1) * ITEMS_PER_PAGE + 1}–${Math.min(
                    safePage * ITEMS_PER_PAGE,
                    filteredVerses.length
                  )}`}
            </span>

            <label className="inline-flex items-center gap-2 text-xs text-textSecondary cursor-pointer select-none">
              <input
                id="shodhan-hide-pending"
                name="shodhan-hide-pending"
                type="checkbox"
                checked={hidePendingVerses}
                onChange={(e) => {
                  setHidePendingVerses(e.target.checked);
                  setCurrentPage(1);
                }}
                className="h-4 w-4 rounded border-border-strong text-accent focus:ring-accent/40"
              />
              <span>समीक्षाधीन श्लोक छिपाएँ ({underReviewCount})</span>
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRefreshPendingIssues}
              disabled={isRefreshingPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-textPrimary hover:border-border-strong disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingPending ? 'animate-spin' : ''}`} />
              <span>स्थिति ताज़ा करें</span>
            </button>

            <span>
              पृष्ठ {safePage} / {totalPages}
            </span>
          </div>
        </div>
      </section>

      {/* Flagged Verses List */}
      {pagedVerses.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-8 text-center text-sm text-textSecondary">
          इस चयन में कोई श्लोक नहीं मिला। कृपया अन्य ग्रन्थ अथवा खोज शब्द चुनें।
        </div>
      ) : (
        <div className="space-y-4">
          {pagedVerses.map((entry) => {
            const { item, tierBadge, tierLabel } = entry;
            const isStandaloneGrammar = !prosodyVerseIds.has(item.verseId);
            const badge = getSeverityBadge(item.severity, isStandaloneGrammar);
            const isOpen = activeVerseId === item.verseId;
            const pendingInfo = pendingIssuesMap.get(item.verseId);
            const isLocallySubmitted = locallySubmittedIds.has(item.verseId);
            const isUnderReview = Boolean(pendingInfo) || isLocallySubmitted;
            const cardGrammarCount = unifiedAuditsMap.get(item.verseId)?.grammarDefects.length ?? 0;

            return (
              <article
                key={item.verseId}
                id={`shodhan-${item.verseId}`}
                className={`rounded-2xl border bg-surface p-4 sm:p-6 transition-colors ${
                  isOpen ? 'border-accent' : 'border-border-subtle hover:border-border-strong'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border-subtle">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-textPrimary">
                        {item.displayRef}
                      </h2>
                      <span
                        title={tierLabel}
                        className="inline-flex items-center rounded-lg border border-border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-textMuted tabular-nums"
                      >
                        {tierBadge}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="inline-flex items-center rounded-lg border border-border-subtle bg-subtle px-2 py-0.5 text-[11px] text-textSecondary">
                        {item.meterName}
                      </span>
                      {cardGrammarCount > 0 && (
                        <span className="inline-flex items-center rounded-lg border border-border-subtle bg-subtle px-2 py-0.5 text-[11px] text-textSecondary tabular-nums">
                          व्याकरण: {cardGrammarCount}
                        </span>
                      )}
                      {pendingInfo ? (
                        <a
                          href={pendingInfo.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors"
                        >
                          <span>समीक्षाधीन (अंक {pendingInfo.issueNumber})</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : isLocallySubmitted ? (
                        <span className="inline-flex items-center rounded-lg border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                          समीक्षाधीन (प्रस्तावित)
                        </span>
                      ) : activeStagedMap.has(item.verseId) ? (
                        <span className="inline-flex items-center rounded-lg border border-border-strong bg-subtle px-2 py-0.5 text-[11px] font-medium text-textPrimary">
                          समूह में संचित
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-textSecondary">{item.explanation}</p>
                  </div>

                  {isUnderReview ? (
                    <span className="rounded-xl border border-border-subtle bg-subtle px-3.5 py-2 text-xs font-medium text-textSecondary shrink-0">
                      प्रस्ताव समीक्षाधीन
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelectVerse(item)}
                      aria-expanded={isOpen}
                      className={`rounded-xl px-4 py-2 text-xs font-medium border transition-colors shrink-0 ${
                        isOpen
                          ? 'bg-subtle text-textPrimary border-border-strong'
                          : 'bg-accent text-on-accent border-accent hover:bg-accent-hover'
                      }`}
                    >
                      {isOpen ? 'समीक्षा बन्द करें' : 'त्रुटि सुधारें'}
                    </button>
                  )}
                </div>

                <div className="pt-4 shloka-container">
                  <p className="font-adishila shloka-meter-standard text-textPrimary whitespace-pre-line text-left leading-loose">
                    {item.rawText}
                  </p>
                </div>

                {isOpen && renderInlineEditor(item)}
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <nav
          aria-label="पृष्ठ नेविगेशन"
          className="flex items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-4"
        >
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-4 py-2 text-xs font-medium text-textPrimary hover:border-border-strong disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>पिछला पृष्ठ</span>
          </button>

          <span className="text-xs font-medium text-textSecondary tabular-nums">
            पृष्ठ {safePage} / {totalPages}
          </span>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-4 py-2 text-xs font-medium text-textPrimary hover:border-border-strong disabled:opacity-40 transition-colors"
          >
            <span>अगला पृष्ठ</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
