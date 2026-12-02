'use client';

import * as React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  AlertTriangle,
  Info,
  RefreshCw,
  SpellCheck,
} from 'lucide-react';
import { shastraProsodyEngine, type ShastraEngineReport } from '@/lib/prosody/ShastraDrivenProsodyEngine';
import {
  fetchPendingShodhanIssues,
  getLocallySubmittedIds,
  markLocallySubmitted,
  type PendingIssueInfo,
} from '@/lib/prosody/pendingIssuesClient';
import type {
  AuditSeverity,
  ShodhanIssuePayload,
  StaticAuditBundle,
  StaticAuditItem,
} from '@/lib/prosody/shodhanTypes';

const GITHUB_OWNER = 'AkashTiwari99';
const GITHUB_REPO = 'gurukulam-next';
const ITEMS_PER_PAGE = 20;

type SeverityFilter = 'ALL' | AuditSeverity;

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

function getSeverityBadge(severity: AuditSeverity): { label: string; className: string } {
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

function buildGithubIssueUrl(
  verse: StaticAuditItem,
  proposedText: string,
  reason: string,
  liveReport: ShastraEngineReport
): string {
  const payload: ShodhanIssuePayload = {
    verseId: verse.verseId,
    relativePath: verse.relativePath,
    schemaKind: verse.schemaKind,
    textField: verse.textField,
    proposedText,
    originalText: verse.rawText,
    domain: verse.domain,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  };

  const title = `पाठ-शोधन प्रस्ताव: ${verse.displayRef}`;
  const meterDisplay = liveReport.meterSanskrit || liveReport.meterName;
  const bodyLines = [
    `### पाठ-शोधन अनुरोध (${verse.displayRef})`,
    '',
    `- **मूल सन्दर्भ:** ${verse.displayRef}`,
    `- **पूर्व निर्दिष्ट समस्या:** ${verse.explanation}`,
    `- **संशोधन के पश्चात् छन्दः:** ${meterDisplay}`,
    ...(reason.trim() ? [`- **विद्वान् की टिप्पणी:** ${reason.trim()}`] : []),
    '',
    '#### संशोधित पाठ',
    '```text',
    proposedText,
    '```',
    '',
    '<!-- SHODHAN_PAYLOAD_START -->',
    '```json',
    JSON.stringify(payload, null, 2),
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
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const [severityFilter, setSeverityFilter] = React.useState<SeverityFilter>('ALL');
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

  const editorRef = React.useRef<HTMLDivElement>(null);
  const diagnosticRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
    const auditUrl = `${basePath}/prosody-audits.json`;

    setLocallySubmittedIds(getLocallySubmittedIds());

    const auditPromise = fetch(auditUrl).then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as StaticAuditBundle;
    });

    const pendingPromise = fetchPendingShodhanIssues();

    void Promise.allSettled([auditPromise, pendingPromise]).then(([auditResult, pendingResult]) => {
      if (cancelled) return;

      if (pendingResult.status === 'fulfilled') {
        setPendingIssuesMap(pendingResult.value);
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
        const foundIndex = data.flaggedVerses.findIndex((item) => item.verseId === requestedId);
        if (foundIndex >= 0) {
          const match = data.flaggedVerses[foundIndex];
          setDeepLinkedVerseId(match.verseId);
          setActiveVerseId(match.verseId);
          setDraftText(match.rawText);
          setReasonText('');
          setCurrentPage(1);
          setMissingDeepLinkId(null);
          window.requestAnimationFrame(() => {
            editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
        } else {
          setMissingDeepLinkId(requestedId);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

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

  const datasetBuckets = React.useMemo(() => {
    if (!bundle) return [];
    const counts = new Map<string, number>();
    for (const item of bundle.flaggedVerses) {
      const bucket = getDatasetBucket(item.relativePath);
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [bundle]);

  const underReviewCount = React.useMemo(() => {
    if (!bundle) return 0;
    let count = 0;
    for (const item of bundle.flaggedVerses) {
      if (pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId)) {
        count++;
      }
    }
    return count;
  }, [bundle, pendingIssuesMap, locallySubmittedIds]);

  const filteredVerses = React.useMemo(() => {
    if (!bundle) return [];
    const q = searchQuery.trim().toLowerCase();

    return bundle.flaggedVerses.filter((item) => {
      const isUnderReview =
        pendingIssuesMap.has(item.verseId) || locallySubmittedIds.has(item.verseId);
      if (hidePendingVerses && isUnderReview && item.verseId !== deepLinkedVerseId) {
        return false;
      }
      if (severityFilter !== 'ALL' && item.severity !== severityFilter) {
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
    bundle,
    severityFilter,
    datasetFilter,
    searchQuery,
    hidePendingVerses,
    pendingIssuesMap,
    locallySubmittedIds,
    deepLinkedVerseId,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredVerses.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const pagedVerses = React.useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredVerses.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredVerses, safePage]);

  const activeVerse = React.useMemo(() => {
    if (!bundle || !activeVerseId) return null;
    return bundle.flaggedVerses.find((item) => item.verseId === activeVerseId) ?? null;
  }, [bundle, activeVerseId]);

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
    setActiveVerseId(item.verseId);
    setDraftText(item.rawText);
    setReasonText('');
    setManualReport(null);
    setMissingDeepLinkId(null);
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
                <span>समीक्षाधीन (#{pendingInfo.issueNumber})</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }

    if (!liveReport) return null;
    const isModified = draftText.trim() !== item.rawText.trim();
    const canSubmit = liveReport.isValid && isModified && draftText.trim().length > 0;
    const issueUrl = canSubmit
      ? buildGithubIssueUrl(item, draftText, reasonText, liveReport)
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

        <div className="space-y-2">
          <label
            htmlFor={`reason-${item.verseId}`}
            className="block text-sm font-medium text-textPrimary"
          >
            संशोधन का संक्षिप्त कारण (ऐच्छिक)
          </label>
          <input
            id={`reason-${item.verseId}`}
            type="text"
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="यथा: सन्धिसंशोधनम्, मात्रा-शुद्धिः, विसर्ग-योजनम्"
            className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-2.5 text-sm text-textPrimary placeholder:text-textMuted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
          />
        </div>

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
              <a
                href={issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  markLocallySubmitted(item.verseId);
                  setLocallySubmittedIds(getLocallySubmittedIds());
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover transition-colors"
              >
                <span>सुधार प्रस्ताव भेजें (समीक्षा हेतु)</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-2 rounded-xl bg-subtle px-5 py-2.5 text-sm font-medium text-textMuted border border-border-subtle cursor-not-allowed"
              >
                <span>सुधार प्रस्ताव भेजें (समीक्षा हेतु)</span>
              </button>
            )}
          </div>
        </div>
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
            {bundle.summary.flaggedCount.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-textSecondary tabular-nums">
            छन्द-दोष: {bundle.summary.errorCount.toLocaleString('en-IN')} • यति-सूचना:{' '}
            {bundle.summary.yatiWarningCount.toLocaleString('en-IN')} • समीक्षाधीन:{' '}
            {underReviewCount.toLocaleString('en-IN')}
          </div>
        </div>
      </section>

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
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Severity Tabs */}
          <div className="inline-flex flex-wrap items-center gap-2" role="group" aria-label="गम्भीरता श्रेणी">
            {(
              [
                { value: 'ALL', label: `सभी (${bundle.summary.flaggedCount})` },
                { value: 'ERROR', label: `छन्द-दोष (${bundle.summary.errorCount})` },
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
                      ? 'bg-accent text-on-accent border-accent'
                      : 'bg-canvas text-textSecondary border-border-subtle hover:border-border-strong hover:text-textPrimary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Dataset Select & Search Input */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 lg:max-w-2xl">
            <select
              value={datasetFilter}
              onChange={(e) => handleDatasetChange(e.target.value)}
              aria-label="ग्रन्थ अथवा काण्ड चुनें"
              className="rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-xs text-textPrimary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            >
              <option value="ALL">समस्त ग्रन्थ एवं काण्ड ({bundle.flaggedVerses.length})</option>
              {datasetBuckets.map(([bucket, count]) => (
                <option key={bucket} value={bucket}>
                  {getDatasetLabel(bucket)} ({count})
                </option>
              ))}
            </select>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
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
          {pagedVerses.map((item) => {
            const badge = getSeverityBadge(item.severity);
            const isOpen = activeVerseId === item.verseId;
            const pendingInfo = pendingIssuesMap.get(item.verseId);
            const isLocallySubmitted = locallySubmittedIds.has(item.verseId);
            const isUnderReview = Boolean(pendingInfo) || isLocallySubmitted;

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
                        className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="inline-flex items-center rounded-lg border border-border-subtle bg-subtle px-2 py-0.5 text-[11px] text-textSecondary">
                        {item.meterName}
                      </span>
                      {pendingInfo ? (
                        <a
                          href={pendingInfo.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent hover:bg-accent hover:text-on-accent transition-colors"
                        >
                          <span>समीक्षाधीन (#{pendingInfo.issueNumber})</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : isLocallySubmitted ? (
                        <span className="inline-flex items-center rounded-lg border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                          समीक्षाधीन (प्रस्तावित)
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
