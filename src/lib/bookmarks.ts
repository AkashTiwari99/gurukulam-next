'use client';

import * as React from 'react';

export interface SavedBookmarkItem {
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  excerpt: string;
  savedAt: number;
}

export interface LastReadPosition {
  href: string;
  title: string;
  subtitle?: string;
  updatedAt: number;
}

const BOOKMARKS_KEY = 'gurukulam_bookmarks';
const BOOKMARK_ITEMS_KEY = 'gurukulam_bookmark_items';
const LAST_READ_KEY = 'gurukulam_last_read';
export const BOOKMARKS_CHANGE_EVENT = 'gurukulam-bookmarks-change';

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

function emitBookmarksChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BOOKMARKS_CHANGE_EVENT));
  }
}

export function loadBookmarksMap(): Record<string, boolean> {
  return safeReadJson<Record<string, boolean>>(BOOKMARKS_KEY, {});
}

export function loadBookmarkItemsMap(): Record<string, SavedBookmarkItem> {
  return safeReadJson<Record<string, SavedBookmarkItem>>(BOOKMARK_ITEMS_KEY, {});
}

export function toggleBookmarkEntry(item: Omit<SavedBookmarkItem, 'savedAt'>): {
  bookmarks: Record<string, boolean>;
  items: Record<string, SavedBookmarkItem>;
  isBookmarked: boolean;
} {
  const bookmarks = { ...loadBookmarksMap() };
  const items = { ...loadBookmarkItemsMap() };
  const nextState = !bookmarks[item.id];

  if (nextState) {
    bookmarks[item.id] = true;
    items[item.id] = {
      ...item,
      savedAt: Date.now(),
    };
  } else {
    delete bookmarks[item.id];
    delete items[item.id];
  }

  safeWriteJson(BOOKMARKS_KEY, bookmarks);
  safeWriteJson(BOOKMARK_ITEMS_KEY, items);
  emitBookmarksChange();

  return { bookmarks, items, isBookmarked: nextState };
}

export function removeBookmarkEntry(id: string): void {
  const bookmarks = { ...loadBookmarksMap() };
  const items = { ...loadBookmarkItemsMap() };
  delete bookmarks[id];
  delete items[id];
  safeWriteJson(BOOKMARKS_KEY, bookmarks);
  safeWriteJson(BOOKMARK_ITEMS_KEY, items);
  emitBookmarksChange();
}

export function clearAllBookmarkEntries(): void {
  safeWriteJson(BOOKMARKS_KEY, {});
  safeWriteJson(BOOKMARK_ITEMS_KEY, {});
  emitBookmarksChange();
}

export function loadLastReadPosition(): LastReadPosition | null {
  return safeReadJson<LastReadPosition | null>(LAST_READ_KEY, null);
}

export function saveLastReadPosition(pos: Omit<LastReadPosition, 'updatedAt'>): void {
  safeWriteJson(LAST_READ_KEY, {
    ...pos,
    updatedAt: Date.now(),
  });
  emitBookmarksChange();
}

/**
 * Hydration-safe React hook to read and mutate verse bookmarks across components.
 */
export function useBookmarks() {
  const [bookmarks, setBookmarks] = React.useState<Record<string, boolean>>({});
  const [items, setItems] = React.useState<Record<string, SavedBookmarkItem>>({});
  const [lastRead, setLastRead] = React.useState<LastReadPosition | null>(null);

  const syncFromStorage = React.useCallback(() => {
    setBookmarks(loadBookmarksMap());
    setItems(loadBookmarkItemsMap());
    setLastRead(loadLastReadPosition());
  }, []);

  React.useEffect(() => {
    syncFromStorage();
    window.addEventListener(BOOKMARKS_CHANGE_EVENT, syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(BOOKMARKS_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, [syncFromStorage]);

  const toggle = React.useCallback((item: Omit<SavedBookmarkItem, 'savedAt'>) => {
    const res = toggleBookmarkEntry(item);
    setBookmarks(res.bookmarks);
    setItems(res.items);
    return res.isBookmarked;
  }, []);

  const remove = React.useCallback((id: string) => {
    removeBookmarkEntry(id);
  }, []);

  const clearAll = React.useCallback(() => {
    clearAllBookmarkEntries();
  }, []);

  const sortedItems = React.useMemo(
    () => Object.values(items).sort((a, b) => b.savedAt - a.savedAt),
    [items]
  );

  return {
    bookmarks,
    items,
    sortedItems,
    lastRead,
    toggle,
    remove,
    clearAll,
  };
}
