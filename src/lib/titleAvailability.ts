import type { MediaItem, MediaType } from '../types/nextmax';

export const UPCOMING_STATUS_PATTERN =
  /^(planned|in production|post production|rumored|upcoming|tba|announced)$/i;

export const RUNTIME_TBA_LABEL = 'Runtime TBA';

/** Kept for callers that want to explain a low-vote score; display no longer hides it. */
export const MIN_DISPLAY_VOTES = 10;

function todayString(today?: string): string {
  return today ?? new Date().toISOString().slice(0, 10);
}

function parseValidIsoDate(raw: string | undefined): string {
  const date = raw?.slice(0, 10) ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return '';
  }
  return date;
}

function normalizeRatingValue(rating: number | null | undefined): number | null {
  if (rating === null || rating === undefined || !Number.isFinite(rating)) return null;
  if (rating <= 0 || rating > 10 || Number(rating.toFixed(1)) <= 0) return null;
  return rating;
}

function normalizeRuntimeValue(runtime: number | null | undefined): number | null {
  if (runtime === null || runtime === undefined || !Number.isFinite(runtime) || runtime <= 0) {
    return null;
  }
  return Math.round(runtime);
}

export interface CanonicalTitleStatus {
  isUpcoming: boolean;
  /** Single source of truth for detail/modal/API status strings. */
  status: string;
  /** Availability chip label for posters/hero (empty for plain Released/Ended/Returning). */
  badgeLabel: string;
}

/**
 * Single source of truth for title status and availability.
 * Reconciles raw TMDB/catalogue status against releaseDate so future dates
 * are never "Released" and past/today dates never stay "Post Production" or "Upcoming".
 */
export function resolveTitleStatus(
  item: Pick<MediaItem, 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): CanonicalTitleStatus {
  const raw = (item.status ?? '').trim();
  const isoDate = parseValidIsoDate(item.releaseDate);
  const resolvedToday = todayString(today);

  if (/^(canceled|cancelled)$/i.test(raw)) {
    return { isUpcoming: false, status: 'Canceled', badgeLabel: '' };
  }

  const upcoming = isoDate ? isoDate > resolvedToday : UPCOMING_STATUS_PATTERN.test(raw);

  if (upcoming) {
    let status = 'Upcoming';
    if (/^in production$/i.test(raw)) status = 'In Production';
    else if (/^post production$/i.test(raw)) status = 'Post Production';
    else if (/^planned$/i.test(raw)) status = 'Planned';
    else if (/^rumored$/i.test(raw)) status = 'Rumored';
    return { isUpcoming: true, status, badgeLabel: status };
  }

  if (!raw || /^catalogue listing$/i.test(raw)) {
    return { isUpcoming: false, status: '', badgeLabel: '' };
  }

  if (UPCOMING_STATUS_PATTERN.test(raw)) {
    const status = item.type === 'tv' ? '' : 'Released';
    return { isUpcoming: false, status, badgeLabel: '' };
  }

  if (/^(returning series|returning|continuing|running)$/i.test(raw)) {
    const status = item.type === 'movie' ? 'Released' : 'Returning';
    return { isUpcoming: false, status, badgeLabel: '' };
  }

  if (/^ended$/i.test(raw)) {
    const status = item.type === 'movie' ? 'Released' : 'Ended';
    return { isUpcoming: false, status, badgeLabel: '' };
  }

  if (/^on hiatus$/i.test(raw)) {
    return { isUpcoming: false, status: 'On Hiatus', badgeLabel: 'On Hiatus' };
  }

  if (/^released$/i.test(raw)) {
    const status = item.type === 'tv' ? '' : 'Released';
    return { isUpcoming: false, status, badgeLabel: '' };
  }

  return { isUpcoming: false, status: raw, badgeLabel: '' };
}

/** A single release/status rule used by cards, detail pages and rankings. */
export function isUpcomingItem(
  item: Pick<MediaItem, 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): boolean {
  return resolveTitleStatus(item, today).isUpcoming;
}

/** Compatibility helper kept for existing callers. */
export function isUpcomingMovie(
  item: Pick<MediaItem, 'type' | 'releaseDate' | 'status'>,
  today?: string
): boolean {
  return item.type === 'movie' && isUpcomingItem(item, today);
}

/** Released titles keep their real score; upcoming or 0.0/unrated titles return null. */
export function getDisplayRating(
  item: Pick<MediaItem, 'rating' | 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): number | null {
  if (isUpcomingItem(item, today)) return null;
  return normalizeRatingValue(item.rating);
}

/** Released titles keep their certification; upcoming titles omit it everywhere. */
export function getDisplayCertification(
  item: Pick<MediaItem, 'certification' | 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): string {
  return isUpcomingItem(item, today) ? '' : item.certification;
}

/** Released titles keep their runtime; upcoming or missing/non-positive runtimes return null. */
export function getDisplayRuntime(
  item: Pick<MediaItem, 'runtime' | 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): number | null {
  return isUpcomingItem(item, today) ? null : normalizeRuntimeValue(item.runtime);
}

/** Formats runtime minutes or returns "Runtime TBA" when unavailable or unreleased. */
export function formatRuntimeLabel(
  item: Pick<MediaItem, 'runtime' | 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): string {
  const minutes = getDisplayRuntime(item, today);
  if (!minutes) return RUNTIME_TBA_LABEL;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

/** Normalizes card-level rating/voteCount/status fields consistently with release state. */
export function withCanonicalCardMetadata<
  T extends Pick<MediaItem, 'rating' | 'voteCount' | 'releaseDate' | 'status'> & { type?: MediaType }
>(item: T, today?: string): T {
  const { isUpcoming, status } = resolveTitleStatus(item, today);
  const rating = isUpcoming ? null : normalizeRatingValue(item.rating);
  const voteCount = isUpcoming
    ? 0
    : Number.isFinite(item.voteCount) && item.voteCount > 0
      ? item.voteCount
      : 0;
  if (item.status === status && item.rating === rating && item.voteCount === voteCount) {
    return item;
  }
  return {
    ...item,
    status,
    rating,
    voteCount,
  };
}

/** Strips rating, voteCount, certification, and runtime from upcoming/unreleased titles and normalizes status so hero, rails, cards, search, and detail agree. */
export function withCanonicalDisplayMetadata<T extends MediaItem>(
  item: T,
  today?: string
): T {
  const { isUpcoming, status } = resolveTitleStatus(item, today);
  const rating = isUpcoming ? null : normalizeRatingValue(item.rating);
  const voteCount = isUpcoming
    ? 0
    : Number.isFinite(item.voteCount) && item.voteCount > 0
      ? item.voteCount
      : 0;
  const certification = isUpcoming ? '' : item.certification;
  const runtime = isUpcoming ? null : normalizeRuntimeValue(item.runtime);
  if (
    item.status === status &&
    item.rating === rating &&
    item.voteCount === voteCount &&
    item.certification === certification &&
    item.runtime === runtime
  ) {
    return item;
  }
  return {
    ...item,
    status,
    rating,
    voteCount,
    certification,
    runtime,
  };
}

export function getReleaseLabel(
  item: Pick<MediaItem, 'releaseDate' | 'status'> & { type?: MediaType },
  today?: string
): string {
  return resolveTitleStatus(item, today).status;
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

/** Formats million-scale vote counts compactly (e.g. "2.5M votes") and uses exact comma-separated counts below 1M. */
export function formatVoteCount(voteCount: number | null | undefined): string {
  if (voteCount === null || voteCount === undefined || !Number.isFinite(voteCount) || voteCount <= 0) {
    return '';
  }
  if (voteCount >= 1_000_000) {
    return `${(voteCount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M votes`;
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
