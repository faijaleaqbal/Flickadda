import type { MediaItem } from '../types/nextmax';

export const UPCOMING_STATUS_PATTERN =
  /^(planned|in production|post production|rumored|upcoming|tba)$/i;

/** Kept for callers that want to explain a low-vote score; display no longer hides it. */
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

/** Released titles keep their real score; upcoming titles never show one. */
export function getDisplayRating(
  item: Pick<MediaItem, 'rating' | 'releaseDate' | 'status'>,
  today?: string
): number | null {
  if (isUpcomingItem(item, today)) return null;
  if (item.rating === null || !Number.isFinite(item.rating) || item.rating <= 0) return null;
  return item.rating;
}

export function getReleaseLabel(
  item: Pick<MediaItem, 'releaseDate' | 'status'>,
  today?: string
): string {
  if (isUpcomingItem(item, today)) return 'Upcoming';
  return item.status?.trim() ?? '';
}

export function formatReleaseDate(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Year for released cards, full date for upcoming cards, never a blank slot. */
export function getCardDateLabel(
  item: Pick<MediaItem, 'year' | 'releaseDate' | 'status'>,
  today?: string
): string {
  if (isUpcomingItem(item, today)) {
    return formatReleaseDate(item.releaseDate) || (item.year > 0 ? String(item.year) : '');
  }
  if (item.year > 0) return String(item.year);
  return formatReleaseDate(item.releaseDate);
}
