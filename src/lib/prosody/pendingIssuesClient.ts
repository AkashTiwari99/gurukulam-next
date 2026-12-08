/**
 * src/lib/prosody/pendingIssuesClient.ts
 *
 * Client-side open GitHub Issues deduplication helper for `/shodhan`:
 * - Fetches open `shodhan` issues from AkashTiwari99/gurukulam-next (up to 3 pages)
 * - Registers every verseId from both single-verse and v2 bulk `shodhan` issues
 * - Caches in sessionStorage for 2 minutes (120,000 ms) with graceful fallback on errors/rate limits
 * - Tracks locally opened issues in localStorage for 24 hours for instant optimistic feedback
 */

import { extractVerseIdsFromIssue } from './shodhanTypes';

export interface PendingIssueInfo {
  verseId: string;
  issueNumber: number;
  htmlUrl: string;
  title: string;
  createdAt: string;
  labels: readonly string[];
}

export const GITHUB_SHODHAN_ISSUES_API =
  'https://api.github.com/repos/AkashTiwari99/gurukulam-next/issues';
export const PENDING_ISSUES_CACHE_KEY = 'gurukulam_shodhan_pending_issues_v1';
export const PENDING_ISSUES_TTL_MS = 120_000;
export const LOCAL_SUBMITTED_STORAGE_KEY = 'gurukulam_shodhan_local_submitted_v1';
export const LOCAL_SUBMITTED_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ISSUE_PAGES = 3;

interface SessionIssueCache {
  cachedAt: number;
  items: PendingIssueInfo[];
}

function readSessionCache(allowExpired = false): PendingIssueInfo[] | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(PENDING_ISSUES_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const rec = parsed as Partial<SessionIssueCache>;
    if (typeof rec.cachedAt !== 'number' || !Array.isArray(rec.items)) return null;
    if (!allowExpired && Date.now() - rec.cachedAt >= PENDING_ISSUES_TTL_MS) {
      return null;
    }
    return rec.items;
  } catch {
    return null;
  }
}

function writeSessionCache(items: PendingIssueInfo[]): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const payload: SessionIssueCache = {
      cachedAt: Date.now(),
      items,
    };
    window.sessionStorage.setItem(PENDING_ISSUES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function buildPendingMap(items: readonly PendingIssueInfo[]): ReadonlyMap<string, PendingIssueInfo> {
  const map = new Map<string, PendingIssueInfo>();
  for (const item of items) {
    if (!map.has(item.verseId)) {
      map.set(item.verseId, item);
    }
  }
  return map;
}

function parseIssueLabels(rawLabels: unknown): string[] {
  if (!Array.isArray(rawLabels)) return [];
  const names: string[] = [];
  for (const label of rawLabels) {
    if (typeof label === 'string' && label.trim()) {
      names.push(label.trim());
    } else if (typeof label === 'object' && label !== null) {
      const name = (label as Record<string, unknown>).name;
      if (typeof name === 'string' && name.trim()) {
        names.push(name.trim());
      }
    }
  }
  return names;
}

function hasShodhanLabel(labels: readonly string[]): boolean {
  return labels.some((label) => label.trim().toLowerCase() === 'shodhan');
}

export async function fetchPendingShodhanIssues(options?: {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<ReadonlyMap<string, PendingIssueInfo>> {
  const forceRefresh = options?.forceRefresh === true;
  if (!forceRefresh) {
    const fresh = readSessionCache(false);
    if (fresh) {
      return buildPendingMap(fresh);
    }
  }

  const doFetch = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!doFetch) {
    return buildPendingMap(readSessionCache(true) ?? []);
  }

  const collected: PendingIssueInfo[] = [];

  try {
    for (let page = 1; page <= MAX_ISSUE_PAGES; page++) {
      const url = `${GITHUB_SHODHAN_ISSUES_API}?labels=shodhan&state=open&per_page=100&page=${page}`;
      const res = await doFetch(url, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });

      if (!res.ok) {
        return buildPendingMap(collected.length > 0 ? collected : (readSessionCache(true) ?? []));
      }

      const rawData: unknown = await res.json();
      if (!Array.isArray(rawData)) {
        return buildPendingMap(collected.length > 0 ? collected : (readSessionCache(true) ?? []));
      }

      for (const entry of rawData) {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
        const rec = entry as Record<string, unknown>;
        if (rec.pull_request !== undefined && rec.pull_request !== null) continue;

        const issueNumber = rec.number;
        const htmlUrl = rec.html_url;
        const title = typeof rec.title === 'string' ? rec.title : '';
        const body = typeof rec.body === 'string' ? rec.body : null;
        const createdAt = typeof rec.created_at === 'string' ? rec.created_at : '';

        if (typeof issueNumber !== 'number' || typeof htmlUrl !== 'string') continue;

        const labels = parseIssueLabels(rec.labels);
        if (!hasShodhanLabel(labels)) continue;

        const verseIds = extractVerseIdsFromIssue(body, title);
        if (verseIds.length === 0) continue;

        for (const verseId of verseIds) {
          collected.push({
            verseId,
            issueNumber,
            htmlUrl,
            title,
            createdAt,
            labels,
          });
        }
      }

      if (rawData.length < 100) {
        break;
      }
    }

    writeSessionCache(collected);
    return buildPendingMap(collected);
  } catch {
    return buildPendingMap(collected.length > 0 ? collected : (readSessionCache(true) ?? []));
  }
}

function readLocalSubmittedMap(): Record<string, number> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(LOCAL_SUBMITTED_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};

    const now = Date.now();
    const valid: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && now - val < LOCAL_SUBMITTED_TTL_MS) {
        valid[key] = val;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function markLocallySubmittedMany(verseIds: readonly string[]): void {
  const cleaned = verseIds.map((id) => id.trim()).filter((id) => id.length > 0);
  if (cleaned.length === 0) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const map = readLocalSubmittedMap();
    const now = Date.now();
    for (const id of cleaned) {
      map[id] = now;
    }
    window.localStorage.setItem(LOCAL_SUBMITTED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function markLocallySubmitted(verseId: string): void {
  markLocallySubmittedMany([verseId]);
}

export function getLocallySubmittedIds(): ReadonlySet<string> {
  return new Set(Object.keys(readLocalSubmittedMap()));
}
