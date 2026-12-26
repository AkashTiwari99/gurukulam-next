/**
 * Zero-login, portable local workspace backed by IndexedDB (with safe localStorage fallback).
 * Stores bookmarks, study notes, and SM-2 spaced-repetition Abhyāsa cards.
 * Supports one-click JSON, Markdown, BibTeX, and TEI-XML export plus JSON import.
 */

export type EntityKind = 'sutra' | 'dhatu' | 'verse' | 'kosha' | 'note';

export interface WorkspaceBookmark {
  id: string;
  kind: EntityKind;
  title: string;
  ref: string;
  route: string;
  note?: string;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  entityRef: string;
  title: string;
  body: string;
  updatedAt: string;
}

export interface SrsCard {
  id: string;
  front: string;
  back: string;
  tag: 'sandhi' | 'sutra' | 'dhatu' | 'chandas' | 'subanta';
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  dueAt: string;
}

export interface WorkspaceSnapshot {
  version: '1.0';
  exportedAt: string;
  bookmarks: WorkspaceBookmark[];
  notes: StudyNote[];
  srsCards: SrsCard[];
}

const DB_NAME = 'gurukulam_workspace_v1';
const DB_VERSION = 1;
const STORE_BOOKMARKS = 'bookmarks';
const STORE_NOTES = 'notes';
const STORE_SRS = 'srs_cards';

const FALLBACK_KEY = 'gurukulam_workspace_fallback_v1';

export const DEFAULT_SRS_DECK: readonly SrsCard[] = [
  {
    id: 'srs-1.1.1',
    front: 'वृद्धिरादैच् (1.1.1) — वृद्धिसंज्ञक वर्णाः के?',
    back: 'आ, ऐ, औ (आत् + ऐच्)।',
    tag: 'sutra',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
  {
    id: 'srs-6.1.77',
    front: 'यदि + अपि = ? (सूत्रसहितम्)',
    back: 'यद्यपि — इको यणचि (6.1.77) द्वारा इकारस्य यकारादेशः।',
    tag: 'sandhi',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
  {
    id: 'srs-8.2.39',
    front: 'सत् + आनन्दः = ? (शुद्धसूत्रम्)',
    back: 'सदानन्दः — झलां जशोऽन्ते (8.2.39) जश्त्वसन्धिः। (न तु 8.4.40 श्चुत्वम्!)',
    tag: 'sandhi',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
  {
    id: 'srs-8.3.34',
    front: 'नमः + ते = ? (शुद्धसूत्रम्)',
    back: 'नमस्ते — विसर्जनीयस्य सः (8.3.34) द्वारा सत्वसन्धिः।',
    tag: 'sandhi',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
  {
    id: 'srs-chandas-1',
    front: 'अनुष्टुप् छन्दसः विषमपादे (1, 3) पञ्चम-षष्ठ-सप्तमाक्षराणि?',
    back: 'षष्ठं गुरु (सर्वत्र), पञ्चमं लघु, सप्तमं द्व्यक्षरम् अनुष्टुभि प्रायः गुरु-लघु-गुरु।',
    tag: 'chandas',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
  {
    id: 'srs-dhatu-bhu',
    front: 'भू (01.0001) यङ्लुगन्त लट् प्रथमपुरुष एकवचनम्?',
    back: 'बोभवीति / बोभोति।',
    tag: 'dhatu',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: new Date(0).toISOString(),
  },
];

/**
 * Pure SM-2 spaced-repetition scheduler.
 * Quality scale: 0 = Again, 3 = Hard, 4 = Good, 5 = Easy.
 */
export function reviewSrsCard(card: SrsCard, quality: 0 | 3 | 4 | 5, now = new Date()): SrsCard {
  let { easeFactor, intervalDays, repetitions } = card;
  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }
  const efDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  easeFactor = Math.max(1.3, Number((easeFactor + efDelta).toFixed(2)));
  const due = new Date(now.getTime() + intervalDays * 86_400_000).toISOString();
  return { ...card, easeFactor, intervalDays, repetitions, dueAt: due };
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) {
          db.createObjectStore(STORE_BOOKMARKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_NOTES)) {
          db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SRS)) {
          db.createObjectStore(STORE_SRS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallback(): WorkspaceSnapshot {
  if (typeof window === 'undefined') {
    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      bookmarks: [],
      notes: [],
      srsCards: [...DEFAULT_SRS_DECK],
    };
  }
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (raw) return JSON.parse(raw) as WorkspaceSnapshot;
  } catch {
    // ignore corrupt fallback
  }
  return {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    bookmarks: [],
    notes: [],
    srsCards: [...DEFAULT_SRS_DECK],
  };
}

function writeFallback(snap: WorkspaceSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(snap));
  } catch {
    // quota full
  }
}

async function getAll<T>(storeName: string): Promise<T[] | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putItem<T>(storeName: string, value: T): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function deleteItem(storeName: string, key: string): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  const [bm, nt, srs] = await Promise.all([
    getAll<WorkspaceBookmark>(STORE_BOOKMARKS),
    getAll<StudyNote>(STORE_NOTES),
    getAll<SrsCard>(STORE_SRS),
  ]);
  if (bm === null || nt === null || srs === null) {
    return readFallback();
  }
  if (srs.length === 0) {
    for (const c of DEFAULT_SRS_DECK) {
      await putItem(STORE_SRS, c);
    }
    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      bookmarks: bm,
      notes: nt,
      srsCards: [...DEFAULT_SRS_DECK],
    };
  }
  return {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    bookmarks: bm,
    notes: nt,
    srsCards: srs,
  };
}

export async function saveBookmark(bm: WorkspaceBookmark): Promise<void> {
  const ok = await putItem(STORE_BOOKMARKS, bm);
  if (!ok) {
    const snap = readFallback();
    snap.bookmarks = [bm, ...snap.bookmarks.filter((x) => x.id !== bm.id)];
    writeFallback(snap);
  }
}

export async function removeBookmark(id: string): Promise<void> {
  const ok = await deleteItem(STORE_BOOKMARKS, id);
  if (!ok) {
    const snap = readFallback();
    snap.bookmarks = snap.bookmarks.filter((x) => x.id !== id);
    writeFallback(snap);
  }
}

export async function saveNote(note: StudyNote): Promise<void> {
  const ok = await putItem(STORE_NOTES, note);
  if (!ok) {
    const snap = readFallback();
    snap.notes = [note, ...snap.notes.filter((x) => x.id !== note.id)];
    writeFallback(snap);
  }
}

export async function saveSrsCard(card: SrsCard): Promise<void> {
  const ok = await putItem(STORE_SRS, card);
  if (!ok) {
    const snap = readFallback();
    snap.srsCards = [card, ...snap.srsCards.filter((x) => x.id !== card.id)];
    writeFallback(snap);
  }
}

function isSafeRoute(route: string): boolean {
  const trimmed = route.trim();
  return (
    trimmed.startsWith('/') ||
    /^https?:\/\//i.test(trimmed)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const VALID_ENTITY_KINDS: ReadonlySet<string> = new Set(['sutra', 'dhatu', 'verse', 'kosha', 'note']);
const VALID_SRS_TAGS: ReadonlySet<string> = new Set(['sandhi', 'sutra', 'dhatu', 'chandas', 'subanta']);

export async function importWorkspaceJson(raw: string): Promise<WorkspaceSnapshot> {
  if (raw.length > 5 * 1024 * 1024) {
    throw new Error('Workspace file exceeds 5 MB safety limit.');
  }
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error('Workspace JSON must be an object.');
  }

  const bookmarks: WorkspaceBookmark[] = [];
  if (Array.isArray(parsed.bookmarks)) {
    for (const item of parsed.bookmarks) {
      if (
        isRecord(item) &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        typeof item.kind === 'string' &&
        VALID_ENTITY_KINDS.has(item.kind) &&
        typeof item.title === 'string' &&
        typeof item.ref === 'string' &&
        typeof item.route === 'string' &&
        isSafeRoute(item.route) &&
        typeof item.createdAt === 'string'
      ) {
        bookmarks.push({
          id: item.id.slice(0, 160),
          kind: item.kind as EntityKind,
          title: item.title.slice(0, 300),
          ref: item.ref.slice(0, 160),
          route: item.route.trim().slice(0, 500),
          ...(typeof item.note === 'string' ? { note: item.note.slice(0, 4000) } : {}),
          createdAt: item.createdAt,
        });
      }
    }
  }

  const notes: StudyNote[] = [];
  if (Array.isArray(parsed.notes)) {
    for (const item of parsed.notes) {
      if (
        isRecord(item) &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        typeof item.entityRef === 'string' &&
        typeof item.title === 'string' &&
        typeof item.body === 'string' &&
        typeof item.updatedAt === 'string'
      ) {
        notes.push({
          id: item.id.slice(0, 160),
          entityRef: item.entityRef.slice(0, 160),
          title: item.title.slice(0, 300),
          body: item.body.slice(0, 20000),
          updatedAt: item.updatedAt,
        });
      }
    }
  }

  const srsCards: SrsCard[] = [];
  if (Array.isArray(parsed.srsCards)) {
    for (const item of parsed.srsCards) {
      if (
        isRecord(item) &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        typeof item.front === 'string' &&
        typeof item.back === 'string' &&
        typeof item.tag === 'string' &&
        VALID_SRS_TAGS.has(item.tag) &&
        typeof item.intervalDays === 'number' &&
        Number.isFinite(item.intervalDays) &&
        item.intervalDays >= 0 &&
        typeof item.easeFactor === 'number' &&
        Number.isFinite(item.easeFactor) &&
        item.easeFactor >= 1.3 &&
        item.easeFactor <= 5 &&
        typeof item.repetitions === 'number' &&
        Number.isInteger(item.repetitions) &&
        item.repetitions >= 0 &&
        typeof item.dueAt === 'string'
      ) {
        srsCards.push({
          id: item.id.slice(0, 160),
          front: item.front.slice(0, 1000),
          back: item.back.slice(0, 2000),
          tag: item.tag as SrsCard['tag'],
          intervalDays: Math.min(36500, item.intervalDays),
          easeFactor: item.easeFactor,
          repetitions: Math.min(10000, item.repetitions),
          dueAt: item.dueAt,
        });
      }
    }
  }

  const snap: WorkspaceSnapshot = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    bookmarks,
    notes,
    srsCards: srsCards.length > 0 ? srsCards : [...DEFAULT_SRS_DECK],
  };
  for (const b of snap.bookmarks) await putItem(STORE_BOOKMARKS, b);
  for (const n of snap.notes) await putItem(STORE_NOTES, n);
  for (const c of snap.srsCards) await putItem(STORE_SRS, c);
  writeFallback(snap);
  return snap;
}

export function exportAsBibtex(title: string, id: string, note = ''): string {
  const cleanKey = id.replace(/[^a-zA-Z0-9_]/g, '_');
  const year = new Date().getFullYear();
  return `@misc{gurukulam_${cleanKey},
  title        = {${title}},
  author       = {{Gurukulam Digital Sanskrit Archive}},
  year         = {${year}},
  howpublished = {Gurukulam-Next Verified Paninian Workbench},
  note         = {${note.replace(/[{}]/g, '')}}
}`;
}

export function exportAsMarkdown(snap: WorkspaceSnapshot): string {
  const lines = [
    '# Gurukulam Study Workspace Export',
    '',
    `Exported: ${snap.exportedAt}`,
    '',
    '## Bookmarks',
    ...snap.bookmarks.map((b) => `- [${b.ref}] **${b.title}** (${b.route})${b.note ? ` — ${b.note}` : ''}`),
    '',
    '## Study Notes',
    ...snap.notes.map((n) => `### ${n.title} (${n.entityRef})\n${n.body}\n`),
  ];
  return lines.join('\n');
}

export function exportAsTeiXml(title: string, ref: string, textDev: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader>
    <fileDesc>
      <titleStmt><title>${esc(title)}</title></titleStmt>
      <publicationStmt><p>Gurukulam-Next Verified Corpus (${esc(ref)})</p></publicationStmt>
    </fileDesc>
  </teiHeader>
  <text><body><lg xml:id="${esc(ref)}"><l>${esc(textDev)}</l></lg></body></text>
</TEI>`;
}

export function triggerFileDownload(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
