import { formatVoteCount, getDisplayRating, isUpcomingItem } from '@/lib/titleAvailability';
import type { CardRating, MediaType } from '@/types/nextmax';

export const NOT_YET_RATED_LABEL = 'Not yet rated';

export function formatRatingLabel(
  item: CardRating & { type?: MediaType },
  today?: string
): string | null {
  const score = getDisplayRating(item, today);
  if (score === null) return null;
  const votes = formatVoteCount(item.voteCount);
  return votes ? `${score.toFixed(1)}/10 (${votes})` : null;
}

export function cardRatingLabel(
  item: CardRating & { type?: MediaType },
  today?: string
): string | null {
  return isUpcomingItem(item, today)
    ? null
    : formatRatingLabel(item, today) ?? NOT_YET_RATED_LABEL;
}
