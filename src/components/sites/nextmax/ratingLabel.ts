import { formatVoteCount, getDisplayRating } from '@/lib/titleAvailability';
import type { MediaItem } from '@/types/nextmax';

type RatingMetadata = Pick<MediaItem, 'rating' | 'releaseDate' | 'status'> & {
  voteCount?: number | null;
};

export function formatRatingLabel(item: RatingMetadata, today?: string): string | null {
  const score = getDisplayRating(item, today);
  if (score === null) return null;
  const votes = formatVoteCount(item.voteCount);
  return votes ? `${score.toFixed(1)}/10 (${votes})` : null;
}
