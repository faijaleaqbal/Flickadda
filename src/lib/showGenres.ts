import type { MediaItem } from '../types/nextmax';

export const EXCLUDED_SHOW_GENRES = new Set(['talk', 'news', 'soap', 'reality', 'wrestling', 'variety']);

export function isLowQualityShow(item: Pick<MediaItem, 'type' | 'genres' | 'id' | 'title'>): boolean {
  return (
    item.type === 'tv' &&
    (item.id === 4656 ||
      /^(Running Man|Infinite Challenge|Law of the Jungle|Men on a Mission|Knowing Bros)$|\b(WWE|AEW|wrestling|smackdown)\b/i.test(item.title) ||
      item.genres.some((genre) => EXCLUDED_SHOW_GENRES.has(genre.toLowerCase())))
  );
}
