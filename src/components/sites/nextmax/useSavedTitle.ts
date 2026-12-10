'use client';

import { useEffect, useState } from 'react';
import type { MediaItem, MediaType } from '@/types/nextmax';

type SavedTitle = Pick<MediaItem, 'title' | 'posterPath' | 'year' | 'rating'>;
const MAX_CACHE_ENTRIES = 200;
const resolvedCache = new Map<string, SavedTitle>();
const pending = new Map<string, Promise<SavedTitle | null>>();

function rememberTitle(key: string, item: SavedTitle): void {
  if (resolvedCache.has(key)) {
    resolvedCache.delete(key);
  } else if (resolvedCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = resolvedCache.keys().next().value;
    if (oldestKey !== undefined) {
      resolvedCache.delete(oldestKey);
    }
  }
  resolvedCache.set(key, item);
}

function fetchTitle(type: MediaType, id: number): Promise<SavedTitle | null> {
  const key = `${type}:${id}`;
  const cached = resolvedCache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = pending.get(key);
  if (existing) return existing;

  const request = fetch(`/api/title/${type}/${id}?view=card`)
    .then(async (response) => {
      if (!response.ok) return null;
      const item: MediaItem = await response.json();
      if (item && item.type === type && item.id === id && item.title) {
        rememberTitle(key, item);
        return item;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function useSavedTitle(type: MediaType | undefined, id: number, hasSavedMetadata = false) {
  const key = type ? `${type}:${id}` : '';
  const cached = key && !hasSavedMetadata ? resolvedCache.get(key) : undefined;
  const [resolved, setResolved] = useState<{ key: string; item: SavedTitle }>();

  useEffect(() => {
    if (!type || !Number.isSafeInteger(id) || id <= 0 || hasSavedMetadata || resolvedCache.has(key)) {
      return;
    }
    let active = true;
    void fetchTitle(type, id).then((item) => {
      if (active && item) {
        setResolved({ key, item });
      }
    });
    return () => {
      active = false;
    };
  }, [type, id, hasSavedMetadata, key]);

  return cached ?? (resolved?.key === key ? resolved.item : undefined);
}
