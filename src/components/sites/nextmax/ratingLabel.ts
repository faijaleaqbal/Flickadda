import { formatVoteCount, getDisplayRating } from '@/lib/titleAvailability';
import type { MediaItem } from '@/types/nextmax';

type RatingMetadata = Pick<MediaItem, 'rating' | 'releaseDate' | 'status'> & {
  voteCount?: number | null;
};

/**
 * Display a catalogue score together with its vote count when that count is
 * known. A score without a vote count is still shown on its own — hiding a real
 * rating is worse than showing it unqualified — but no count is ever invented.
 */
export function formatRatingLabel(item: RatingMetadata, today?: string): string | null {
  const score = getDisplayRating(item, today);
  if (score === null) return null;
  const votes = formatVoteCount(item.voteCount);
  return votes ? `${score.toFixed(1)}/10 (${votes})` : `${score.toFixed(1)}/10`;
}
