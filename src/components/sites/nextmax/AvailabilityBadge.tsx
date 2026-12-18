import { resolveTitleStatus } from '@/lib/titleAvailability';
import type { MediaItem, MediaType } from '@/types/nextmax';

/**
 * Availability chip driven by the single canonical status resolver.
 * Renders only for pre-release states ("Upcoming", "In Production",
 * "Post Production", "Planned", "Rumored") or "On Hiatus". Plain released,
 * ended, or returning titles get no chip and never contradict status facts.
 */
export function AvailabilityBadge({
  item,
  className,
}: {
  item: Pick<MediaItem, 'status' | 'releaseDate'> & { type?: MediaType };
  className?: string;
}) {
  const { isUpcoming, badgeLabel } = resolveTitleStatus(item);

  if (!badgeLabel) return null;

  return (
    <span
      className={`availability-badge${isUpcoming ? ' availability-badge-upcoming' : ''}${className ? ` ${className}` : ''}`}
    >
      {badgeLabel}
    </span>
  );
}
