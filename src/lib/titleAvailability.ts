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
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date > todayString(today);
  }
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
  const status = item.status?.trim() ?? '';
  if (UPCOMING_STATUS_PATTERN.test(status)) return 'Released';
  return status;
}

export function formatReleaseDate(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T00:00:00Z` : dateStr;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Formats large round vote counts compactly (e.g. "2.5M votes") while keeping exact smaller counts. */
export function formatVoteCount(voteCount: number | null | undefined): string {
  if (voteCount === null || voteCount === undefined || !Number.isFinite(voteCount) || voteCount <= 0) {
    return '';
  }
  if (voteCount >= 1_000_000) {
    return `${(voteCount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M votes`;
  }
  if (voteCount >= 100_000) {
    return `${(voteCount / 1_000).toFixed(1).replace(/\.0$/, '')}K votes`;
  }
  return `${voteCount.toLocaleString('en-US')} ${voteCount === 1 ? 'vote' : 'votes'}`;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseUtcDate(value: string): Date | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseLegalUpdatedAt(updatedAt: string, fallback: Date): Date {
  const parsed = new Date(`${updatedAt} 1 UTC`);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  return fallback;
}

export function getTitleLastModified(
  item: Pick<MediaItem, 'releaseDate' | 'year'>,
  todayIso: string,
  todayDate: Date
): Date {
  const date = item.releaseDate?.slice(0, 10) ?? '';
  if (ISO_DATE_PATTERN.test(date)) {
    if (date > todayIso) return todayDate;
    return parseUtcDate(`${date}T00:00:00.000Z`) ?? todayDate;
  }
  if (item.year > 0) {
    const yearDate = parseUtcDate(`${item.year}-01-01T00:00:00.000Z`);
    if (yearDate) return yearDate > todayDate ? todayDate : yearDate;
  }
  return todayDate;
}

export function getLatestMediaLastModified(
  items: ReadonlyArray<Pick<MediaItem, 'releaseDate' | 'year'>>,
  todayIso: string,
  todayDate: Date,
  fallback: Date
): Date {
  let latest = 0;
  for (const item of items) {
    const ms = getTitleLastModified(item, todayIso, todayDate).getTime();
    if (ms > latest) latest = ms;
  }
  return latest > 0 ? new Date(latest) : fallback;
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
