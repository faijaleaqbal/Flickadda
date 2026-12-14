import { formatVoteCount, getDisplayRating, isUpcomingItem } from '@/lib/titleAvailability';
import type { CardRating } from '@/types/nextmax';

export function formatRatingLabel(item: CardRating, today?: string): string | null {
  const score = getDisplayRating(item, today);
  if (score === null) return null;
  const votes = formatVoteCount(item.voteCount);
  return votes ? `${score.toFixed(1)}/10 (${votes})` : null;
}

export function cardRatingLabel(item: CardRating): string | null {
  return isUpcomingItem(item) ? null : formatRatingLabel(item) ?? 'No ratings yet';
}
