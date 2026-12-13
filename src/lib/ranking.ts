import type { MediaItem } from '../types/nextmax';
import { isUpcomingItem } from './titleAvailability';

/**
 * Bayesian prior used so a handful of votes cannot outrank a proven title.
 * The build script (scripts/build-ranked-indexes.mjs) uses the same numbers, so
 * a curated fallback list and a precomputed index rank titles the same way.
 */
export const TOP_RATED_PRIOR_RATING = 7.0;
export const TOP_RATED_PRIOR_VOTES = { movie: 3000, tv: 1500 } as const;
export const TOP_RATED_MIN_VOTES = { movie: 3000, tv: 1000 } as const;
/** A title whose weighted score is below this never enters Top Rated. */
export const TOP_RATED_FLOOR = 7.0;

export const WEIGHTED_RANKING_NOTE =
  'Ordered by weighted rating (score and vote count), not raw score alone.';

export function weightedRating(
  item: Pick<MediaItem, 'rating' | 'voteCount' | 'type'>
): number {
  const rating = item.rating ?? 0;
  const votes = Math.max(0, item.voteCount ?? 0);
  if (rating <= 0) return 0;
  const priorVotes = TOP_RATED_PRIOR_VOTES[item.type] ?? TOP_RATED_PRIOR_VOTES.movie;
  return (
    (votes / (votes + priorVotes)) * rating +
    (priorVotes / (votes + priorVotes)) * TOP_RATED_PRIOR_RATING
  );
}

function minimumVotes(item: Pick<MediaItem, 'type'>): number {
  return TOP_RATED_MIN_VOTES[item.type] ?? TOP_RATED_MIN_VOTES.movie;
}

export function isTopRatedEligible(
  item: Pick<MediaItem, 'type' | 'rating' | 'voteCount' | 'releaseDate' | 'status' | 'year'>,
  today?: string
): boolean {
  if (isUpcomingItem(item, today)) return false;
  if (item.rating === null || item.rating <= 0) return false;
  const votes = item.voteCount ?? 0;
  if (votes < minimumVotes(item)) {
    // Older titles with a real rating but an unavailable vote count still belong
    // in the ranking; they sort below vote-qualified titles.
    const currentYear = Number((today ?? new Date().toISOString()).slice(0, 4));
    if (!(votes === 0 && item.year > 0 && item.year < currentYear)) return false;
  }
  return weightedRating(item) >= TOP_RATED_FLOOR;
}

/** Stable, deterministic order with explicit tie-breakers. */
export function compareTopRated(a: MediaItem, b: MediaItem): number {
  const tierA = (a.voteCount ?? 0) >= minimumVotes(a) ? 0 : 1;
  const tierB = (b.voteCount ?? 0) >= minimumVotes(b) ? 0 : 1;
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
