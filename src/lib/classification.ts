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

type ClassificationInput = Pick<
  MediaItem,
  'id' | 'type' | 'title' | 'certification' | 'genres' | 'originalLanguage' | 'isAnime'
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

export function normalizeGenre(value: string): string {
  return normalizeTitle(value);
}

/**
 * Single source of truth for anime classification. Curated flags win; otherwise
 * Japanese animation is treated as anime so newly ingested titles cannot leak
 * into general TV rails.
 */
export function isAnimeItem(item: Pick<MediaItem, 'isAnime' | 'genres' | 'originalLanguage'>): boolean {
  if (item.isAnime) return true;
  const hasAnimation = item.genres.some((genre) => normalizeGenre(genre) === 'animation');
  return hasAnimation && normalizeTitle(item.originalLanguage ?? '') === 'ja';
}

export function isGeneralTv(item: Pick<MediaItem, 'type' | 'isAnime' | 'genres' | 'originalLanguage'>): boolean {
  return item.type === 'tv' && !isAnimeItem(item);
}

export function isGeneralMovie(
  item: Pick<MediaItem, 'type' | 'isAnime' | 'genres' | 'originalLanguage'>
): boolean {
  return item.type === 'movie' && !isAnimeItem(item);
}

export function isKidsCertification(type: MediaType, certification: string): boolean {
  const cert = certification.trim().toUpperCase();
  if (!cert) return false;
  return type === 'movie'
    ? KIDS_MOVIE_CERTIFICATIONS.has(cert)
    : KIDS_TV_CERTIFICATIONS.has(cert);
}

const DORAEMON_CANONICAL_KEY = 'tv:65733';
const DORAEMON_LEGACY_KEY = 'tv:57911';

/**
 * Curated allowlist + certification + genre checks. Unknown, unrated and
 * non-allowlisted titles are denied by default.
 */
export function isKidsEligible(item: ClassificationInput): boolean {
  const key = `${item.type}:${item.id}`;
  if (!KIDS_ALLOWED_KEYS.has(key)) return false;
  if (KIDS_BLOCKED_KEYS.has(key)) return false;
  if (key === DORAEMON_LEGACY_KEY && KIDS_ALLOWED_KEYS.has(DORAEMON_CANONICAL_KEY)) return false;

  const normalizedTitle = normalizeTitle(item.title);
  if (KIDS_BLOCKED_TITLES.some((blocked) => normalizedTitle === normalizeTitle(blocked))) return false;

  if (!isKidsCertification(item.type, item.certification)) return false;

  if (item.genres.length === 0) return false;
  const genres = item.genres.map(normalizeGenre);
  if (genres.some((genre) => KIDS_BLOCKED_GENRES.has(genre))) return false;
  return genres.some((genre) => KIDS_ALLOWED_GENRES.has(genre));
}

function normalizedKidsBaseTitle(title: string): string {
  return normalizeTitle(title.replace(/\s*\((?:18|19|20|21)\d{2}\)\s*$/g, ''));
}

/** Deduplicates Kids entries by media type and normalized base title (e.g. Doraemon). */
export function dedupeKidsItems<T extends Pick<MediaItem, 'type' | 'id' | 'title'>>(items: T[]): T[] {
  const seenKeys = new Set<string>();
  const seenTitles = new Map<string, number>();
  const result: T[] = [];

  for (const item of items) {
    const key = `${item.type}:${item.id}`;
    if (seenKeys.has(key)) continue;
    const base = `${item.type}:${normalizedKidsBaseTitle(item.title)}`;
    const existingIndex = seenTitles.get(base);
    if (existingIndex === undefined) {
      seenKeys.add(key);
      seenTitles.set(base, result.length);
      result.push(item);
      continue;
    }
    const existing = result[existingIndex];
    const existingHasYear = /\((?:18|19|20|21)\d{2}\)\s*$/.test(existing.title);
    const currentHasYear = /\((?:18|19|20|21)\d{2}\)\s*$/.test(item.title);
    if (existingHasYear && !currentHasYear) {
      seenKeys.add(key);
      result[existingIndex] = item;
    }
  }
  return result;
}

export function matchesCategory(
  item: Pick<MediaItem, 'type' | 'id' | 'title' | 'certification' | 'genres' | 'originalLanguage' | 'isAnime'>,
  category: CatalogueFilter
): boolean {
  switch (category) {
    case 'movie':
      return isGeneralMovie(item);
    case 'tv':
      return isGeneralTv(item);
    case 'anime':
      return isAnimeItem(item);
    case 'kids':
      return isKidsEligible(item);
    case 'all':
    default:
      return true;
  }
}

export interface ClassificationSummary {
  isAnime: boolean;
  isGeneralTv: boolean;
  isGeneralMovie: boolean;
  isKids: boolean;
}

export function classifyItem(item: ClassificationInput): ClassificationSummary {
  return {
    isAnime: isAnimeItem(item),
    isGeneralTv: isGeneralTv(item),
    isGeneralMovie: isGeneralMovie(item),
    isKids: isKidsEligible(item),
  };
}
