import type { MediaItem, MediaType } from '../types/nextmax';
import {
  KIDS_ALLOWED_GENRES,
  KIDS_ALLOWED_KEYS,
  KIDS_BLOCKED_GENRES,
  KIDS_BLOCKED_KEYS,
  KIDS_BLOCKED_TITLES,
  KIDS_MOVIE_CERTIFICATIONS,
  KIDS_TV_CERTIFICATIONS,
} from '../data/kidsCatalog';

export type CatalogueCategory = 'movie' | 'tv' | 'anime' | 'kids';
export type CatalogueFilter = 'all' | CatalogueCategory;

type CategoryInput = Pick<
  MediaItem,
  'id' | 'type' | 'title' | 'certification' | 'genres' | 'originalLanguage'
>;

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

/** One shared anime rule for rails, browse, search, rankings and detail recs. */
export function isAnimeItem(
  item: Pick<MediaItem, 'genres' | 'originalLanguage'>
): boolean {
  const japanese = normalizeTitle(item.originalLanguage ?? '') === 'ja';
  const animated = item.genres.some((genre) => normalizeTitle(genre) === 'animation');
  return japanese && animated;
}

export function isMovieItem(item: CategoryInput): boolean {
  return item.type === 'movie' && !isAnimeItem(item);
}

export function isShowItem(item: CategoryInput): boolean {
  return isGeneralTv(item);
}

export function isGeneralMovie(item: CategoryInput): boolean {
  return isMovieItem(item);
}

export function isGeneralTv(item: CategoryInput): boolean {
  return item.type === 'tv' && !isAnimeItem(item);
}

export function isKidsCertification(type: MediaType, certification: string): boolean {
  const cert = certification.trim().toUpperCase();
  if (!cert) return false;
  return type === 'movie'
    ? KIDS_MOVIE_CERTIFICATIONS.has(cert)
    : KIDS_TV_CERTIFICATIONS.has(cert);
}

/** Curated allowlist + certification + genres; everything else is denied. */
export function isKidsEligible(item: CategoryInput): boolean {
  const key = `${item.type}:${item.id}`;
  if (!KIDS_ALLOWED_KEYS.has(key) || KIDS_BLOCKED_KEYS.has(key)) return false;

  const title = normalizeTitle(item.title);
  if (KIDS_BLOCKED_TITLES.some((blocked) => normalizeTitle(blocked) === title)) return false;
  if (!isKidsCertification(item.type, item.certification)) return false;
  if (item.genres.length === 0) return false;

  const genres = item.genres.map(normalizeTitle);
  if (genres.some((genre) => KIDS_BLOCKED_GENRES.has(genre))) return false;
  return genres.some((genre) => KIDS_ALLOWED_GENRES.has(genre));
}

export function matchesCategory(item: CategoryInput, category: CatalogueFilter): boolean {
  switch (category) {
    case 'movie':
      return isMovieItem(item);
    case 'tv':
      return isShowItem(item);
    case 'anime':
      return isAnimeItem(item);
    case 'kids':
      return isKidsEligible(item);
    case 'all':
    default:
      return true;
  }
}
