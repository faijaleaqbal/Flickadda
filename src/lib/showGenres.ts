import type { MediaItem } from '../types/nextmax';

/**
 * Daytime-TV genres never belong in a discovery rail or a Popular / Trending
 * show list. They stay searchable and remain in the full library.
 * Keep in sync with EXCLUDED_SHOW_GENRES in scripts/build-ranked-indexes.mjs.
 */
export const EXCLUDED_SHOW_GENRES = new Set(['talk', 'news', 'soap']);

export function isLowQualityShow(item: Pick<MediaItem, 'type' | 'genres'>): boolean {
  return (
    item.type === 'tv' &&
    item.genres.some((genre) => EXCLUDED_SHOW_GENRES.has(genre.toLowerCase()))
  );
}
