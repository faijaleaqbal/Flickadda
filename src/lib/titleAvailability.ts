import type { MediaItem } from '../types/nextmax';

export const UPCOMING_STATUS_PATTERN =
  /^(planned|in production|post production|rumored|upcoming|tba)$/i;

/** Minimum real vote count before a released title can display a score. */
export const MIN_DISPLAY_VOTES = 10;

function todayString(today?: string): string {
  return today ?? new Date().toISOString().slice(0, 10);
}

/** A single release/status rule used by cards, detail pages and rankings. */
export function isUpcomingItem(
  item: Pick<MediaItem, 'releaseDate' | 'status'>,
  today?: string
): boolean {
  const date = item.releaseDate?.slice(0, 10) ?? '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date > todayString(today)) return true;
  return UPCOMING_STATUS_PATTERN.test(item.status ?? '');
}

/** Compatibility helper kept for existing callers. */
export function isUpcomingMovie(
  item: Pick<MediaItem, 'type' | 'releaseDate' | 'status'>,
  today?: string
): boolean {
  return item.type === 'movie' && isUpcomingItem(item, today);
}

/**
 * Scores are only shown for real, released metadata with at least one vote.
 * Upcoming titles never show a score; the UI shows the Upcoming label instead.
 */
export function getDisplayRating(
  item: Pick<MediaItem, 'rating' | 'voteCount' | 'releaseDate' | 'status'>,
  today?: string
): number | null {
  if (isUpcomingItem(item, today)) return null;
  if (item.rating === null || !Number.isFinite(item.rating) || item.rating <= 0) return null;
  if (!Number.isFinite(item.voteCount) || item.voteCount < MIN_DISPLAY_VOTES) return null;
  return item.rating;
}

export function getReleaseLabel(
  item: Pick<MediaItem, 'releaseDate' | 'status'>,
  today?: string
): string {
  if (isUpcomingItem(item, today)) return 'Upcoming';
  return item.status?.trim() ?? '';
}
