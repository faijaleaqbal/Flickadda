import { getReleaseLabel, isUpcomingItem } from '@/lib/titleAvailability';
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
  item: Pick<MediaItem, 'status' | 'releaseDate'>;
  className?: string;
}) {
  const upcoming = isUpcomingItem(item);
  const status = item.status?.trim() ?? '';
  const label = STATUS_ONLY.test(status) ? status : upcoming ? getReleaseLabel(item) : '';

  if (!label) return null;

  return (
    <span
      className={`availability-badge${upcoming ? ' availability-badge-upcoming' : ''}${className ? ` ${className}` : ''}`}
    >
      {label}
    </span>
  );
}
