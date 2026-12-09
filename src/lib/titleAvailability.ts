import type { MediaItem } from '@/types/nextmax';

export function isUpcomingMovie(
  item: Pick<MediaItem, 'type' | 'releaseDate' | 'status'>,
  today = new Date().toISOString().slice(0, 10)
): boolean {
  return item.type === 'movie' && (
    item.releaseDate > today ||
    /^(planned|in production|post production|rumored|canceled)$/i.test(item.status)
  );
}
