import type { MediaItem } from '../types/nextmax';
import { isUpcomingItem } from './titleAvailability';

/** Bayesian prior used so a handful of votes cannot outrank a proven title. */
export const TOP_RATED_PRIOR_RATING = 7.0;
export const TOP_RATED_PRIOR_VOTES = 1000;
export const TOP_RATED_MIN_VOTES = 50;

export const WEIGHTED_RANKING_NOTE =
  'Ordered by weighted rating (score and vote count), not raw score alone.';

export function weightedRating(
  item: Pick<MediaItem, 'rating' | 'voteCount'>
): number {
  const rating = item.rating ?? 0;
  const votes = Math.max(0, item.voteCount ?? 0);
  if (rating <= 0) return 0;
  return (
    (votes / (votes + TOP_RATED_PRIOR_VOTES)) * rating +
    (TOP_RATED_PRIOR_VOTES / (votes + TOP_RATED_PRIOR_VOTES)) * TOP_RATED_PRIOR_RATING
  );
}

export function isTopRatedEligible(
  item: Pick<MediaItem, 'rating' | 'voteCount' | 'releaseDate' | 'status' | 'year'>,
  today?: string
): boolean {
  if (isUpcomingItem(item, today)) return false;
  if (item.rating === null || item.rating <= 0) return false;
  if (item.voteCount >= TOP_RATED_MIN_VOTES) return true;
  // Older titles with a real rating but an unavailable vote count still belong
  // in the current-year ranking; they sort below vote-qualified titles.
  const currentYear = Number((today ?? new Date().toISOString()).slice(0, 4));
  return item.voteCount === 0 && item.year > 0 && item.year < currentYear;
}

/** Stable, deterministic order with explicit tie-breakers. */
export function compareTopRated(a: MediaItem, b: MediaItem): number {
  const tierA = a.voteCount >= TOP_RATED_MIN_VOTES ? 0 : 1;
  const tierB = b.voteCount >= TOP_RATED_MIN_VOTES ? 0 : 1;
  if (tierA !== tierB) return tierA - tierB;

  const byWeighted = weightedRating(b) - weightedRating(a);
  if (byWeighted !== 0) return byWeighted;

  const byRating = (b.rating ?? 0) - (a.rating ?? 0);
  if (byRating !== 0) return byRating;

  const byVotes = (b.voteCount ?? 0) - (a.voteCount ?? 0);
  if (byVotes !== 0) return byVotes;

  const byPopularity = (b.popularity ?? 0) - (a.popularity ?? 0);
  if (byPopularity !== 0) return byPopularity;

  const byYear = (b.year ?? 0) - (a.year ?? 0);
  if (byYear !== 0) return byYear;

  const byType = a.type.localeCompare(b.type);
  if (byType !== 0) return byType;

  return a.id - b.id;
}

export function rankTopRated(items: MediaItem[], limit?: number, today?: string): MediaItem[] {
  const resolvedToday = today ?? new Date().toISOString().slice(0, 10);
  const ranked = items
    .filter((item) => isTopRatedEligible(item, resolvedToday))
    .sort(compareTopRated);
  return typeof limit === 'number' ? ranked.slice(0, limit) : ranked;
}
