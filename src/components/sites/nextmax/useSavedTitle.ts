'use client';

import { useEffect, useState } from 'react';
import { getMediaItem } from '@/data/catalog';
import type { MediaItem, MediaType } from '@/types/nextmax';

type SavedTitle = Pick<MediaItem, 'title' | 'posterPath' | 'year'>;
const pending = new Map<string, Promise<SavedTitle | null>>();

function fetchTitle(type: MediaType, id: number) {
  const key = type + ':' + id;
  const existing = pending.get(key);
  if (existing) return existing;

  const request = fetch(`/api/title/${type}/${id}?view=card`)
    .then(async response => {
      if (!response.ok) return null;
      const item: MediaItem = await response.json();
      return item.type === type && item.id === id && item.title ? item : null;
    })
    .catch(() => null)
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function useSavedTitle(type: MediaType | undefined, id: number, hasSavedMetadata = false) {
  const local = type && getMediaItem(type, id);
  const key = type + ':' + id;
  const [resolved, setResolved] = useState<{ key: string; item: SavedTitle }>();
  useEffect(() => {
    if (!type || !Number.isSafeInteger(id) || id <= 0 || local || hasSavedMetadata) return;
    let current = true;
    void fetchTitle(type, id).then(item => {
      if (current && item) setResolved({ key, item });
    });
    return () => { current = false; };
  }, [type, id, local, hasSavedMetadata, key]);

  return local || (resolved?.key === key ? resolved.item : undefined);
}
