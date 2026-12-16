import type { MediaItem, MediaType } from '../types/nextmax';

/**
 * MovieDekho lists exactly two kinds of record: movies and web series (shows).
 * There is no anime or kids category — an animated Japanese title is still a
 * movie or a show, and a family title is still a movie or a show.
 */
export type CatalogueCategory = 'movie' | 'tv';
export type CatalogueFilter = 'all' | CatalogueCategory;

type CategoryInput = Pick<MediaItem, 'id' | 'type' | 'title'>;

export function normalizeTitle(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMovieItem(item: CategoryInput): boolean {
  return item.type === 'movie';
}

export function isShowItem(item: CategoryInput): boolean {
  return item.type === 'tv';
}

export function isGeneralMovie(item: CategoryInput): boolean {
  return isMovieItem(item);
}

export function isGeneralTv(item: CategoryInput): boolean {
  return isShowItem(item);
}

export function isKidsCertification(_type: MediaType, _certification: string): boolean {
  return false;
}

export function matchesCategory(item: CategoryInput, category: CatalogueFilter): boolean {
  switch (category) {
    case 'movie':
      return isMovieItem(item);
    case 'tv':
      return isShowItem(item);
    case 'all':
      return true;
    default:
      // Retired or unknown categories match nothing at all.
      return false;
  }
}
