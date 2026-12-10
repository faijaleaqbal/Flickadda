import { getDisplayRating, getReleaseLabel, isUpcomingItem } from '@/lib/titleAvailability';
import type { MediaItem } from '@/types/nextmax';

const STATUS_ONLY = /^(planned|in production|post production|rumored|returning series|on hiatus)$/i;

/**
 * Availability chip. Renders only when the catalogue data actually says
 * something ("Upcoming", "In Production", "Post Production", …). Titles with a
 * plain released status get no chip, so nothing is invented.
 */
export function AvailabilityBadge({
  item,
  className,
}: {
  item: Pick<MediaItem, 'type' | 'status' | 'releaseDate' | 'rating' | 'voteCount'>;
  className?: string;
}) {
  const upcoming = isUpcomingItem(item);
  const status = item.status?.trim() ?? '';
  const label = upcoming ? getReleaseLabel(item) : STATUS_ONLY.test(status) ? status : '';

  if (!label) return null;

  const rating = getDisplayRating(item);
  return (
    <span
      className={`availability-badge${upcoming ? ' availability-badge-upcoming' : ''}${className ? ` ${className}` : ''}`}
      title={rating !== null ? `Rated ${rating.toFixed(1)}` : undefined}
    >
      {label}
    </span>
  );
}
