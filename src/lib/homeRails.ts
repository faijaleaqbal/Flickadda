import type { MediaItem, MediaType, ShelfId, ShelfSection } from '../types/nextmax';
import { isCataloguePublished, latestMetadataGaps } from './catalogueFilters';
import { compareTopRated, rankTopRated } from './ranking';
import { isLowQualityShow } from './showGenres';
import { isUpcomingItem, withCanonicalDisplayMetadata } from './titleAvailability';

export interface DedupeOptions {
  reservedKeys?: ReadonlySet<string>;
}

export function titleKey(item: Pick<MediaItem, 'type' | 'id'>): string {
  return `${item.type}:${item.id}`;
}

export const SHELF_MEDIA_TYPE: Record<ShelfId, MediaType> = {
  'trending-movies': 'movie',
  'in-cinemas-now': 'movie',
  'popular-movies': 'movie',
  'top-10': 'movie',
  'trending-shows': 'tv',
  'popular-shows': 'tv',
  'top-rated-shows': 'tv',
  'on-the-air': 'tv',
};

/** Returns the single allowed MediaType ('movie' or 'tv') for a home shelf ID. */
export function expectedShelfMediaType(shelfId: ShelfId): MediaType {
  return SHELF_MEDIA_TYPE[shelfId];
}

export function shelfMatches(shelfId: ShelfId, item: Pick<MediaItem, 'type'>): boolean {
  return item.type === expectedShelfMediaType(shelfId);
}

/** Filters each rail to items matching its expected media type without mutating inputs. */
export function enforceRailTypePurity(shelves: readonly ShelfSection[]): ShelfSection[] {
  return shelves
    .map((section) => {
      const expectedType = expectedShelfMediaType(section.id);
      const pureItems = section.items.filter((item) => item.type === expectedType);
      return { ...section, items: pureItems };
    })
    .filter((section) => section.items.length > 0);
}

/**
 * Deduplicates pre-built shelves across rails (preserving ranked/Top Rated
 * rails first, then remaining rails in display order) and excluding any
 * reserved keys (e.g. hero slides and Latest additions).
 */
export function dedupeDisplayShelves(
  shelves: readonly ShelfSection[],
  reservedKeys?: ReadonlySet<string>
): ShelfSection[] {
  const seen = new Set<string>(reservedKeys ?? []);
  const assigned = new Map<ShelfId, MediaItem[]>();

  const claimOrder = shelves
    .map((section, index) => ({ section, index }))
    .sort((a, b) => Number(isRankedShelf(b.section)) - Number(isRankedShelf(a.section)) || a.index - b.index);

  for (const { section } of claimOrder) {
    const expectedType = expectedShelfMediaType(section.id);
    const uniqueItems: MediaItem[] = [];
    for (const item of section.items) {
      if (item.type !== expectedType) continue;
      const key = titleKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      uniqueItems.push(item);
    }
    assigned.set(section.id, uniqueItems);
  }

  return shelves
    .map((section) => ({ ...section, items: assigned.get(section.id) ?? [] }))
    .filter((section) => section.items.length > 0);
}

function isRankedShelf(section: Pick<ShelfSection, 'id' | 'ranked'>): boolean {
  return Boolean(section.ranked) || section.id === 'top-10' || section.id === 'top-rated-shows';
}

function backfillPool(shelfId: ShelfId, items: MediaItem[]): MediaItem[] {
  const pool = items.filter((item) => shelfMatches(shelfId, item));
  if (shelfId === 'top-10' || shelfId === 'top-rated-shows') {
    const ranked = rankTopRated(pool);
    const rankedKeys = new Set(ranked.map(titleKey));
    return [...ranked, ...pool.filter((item) => !rankedKeys.has(titleKey(item))).sort(compareTopRated)];
  }
  return [...pool].sort((a, b) => {
    const byPopularity = (b.popularity ?? 0) - (a.popularity ?? 0);
    if (byPopularity !== 0) return byPopularity;
    const byYear = (b.year ?? 0) - (a.year ?? 0);
    if (byYear !== 0) return byYear;
    return a.id - b.id;
  });
}

/**
 * Deduplicates rails by media type + ID in section order. The first rail to
 * claim a title keeps it; later rails backfill with different eligible titles.
 */
export function dedupeHomeShelves(
  shelves: ShelfSection[],
  allItems: MediaItem[],
  options: DedupeOptions = {}
): ShelfSection[] {
  const seen = new Set<string>(options.reservedKeys ?? []);
  const assigned = new Map<ShelfId, MediaItem[]>();

  // Ranked rails (Top 10 movies and Top Rated TV) claim their titles first so
  // they always reflect the deterministic weighted ranking; ordinary rails
  // backfill around them.
  const claimOrder = shelves
    .map((section, index) => ({ section, index }))
    .sort((a, b) => Number(isRankedShelf(b.section)) - Number(isRankedShelf(a.section)) || a.index - b.index);

  for (const { section } of claimOrder) {
    const desiredLength = section.items.length;
    const eligible = (item: MediaItem) =>
      isCataloguePublished(item) &&
      (isUpcomingItem(item) || latestMetadataGaps(item).length === 0) &&
      !isLowQualityShow(item) &&
      !(item.originalLanguage === 'ja' && item.genres.includes('Animation')) &&
      shelfMatches(section.id, item);

    const items: MediaItem[] = [];
    for (const item of section.items) {
      const key = titleKey(item);
      if (!eligible(item) || seen.has(key)) continue;
      seen.add(key);
      items.push(withCanonicalDisplayMetadata(item));
    }

    if (items.length < desiredLength) {
      for (const item of backfillPool(section.id, allItems)) {
        if (items.length >= desiredLength) break;
        const key = titleKey(item);
        if (!eligible(item) || seen.has(key)) continue;
        seen.add(key);
        items.push(withCanonicalDisplayMetadata(item));
      }
    }

    const finalItems = items;
    if (isRankedShelf(section)) {
      finalItems.sort(compareTopRated);
    }

    assigned.set(section.id, finalItems);
  }

  return shelves
    .map((section) => ({ ...section, items: assigned.get(section.id) ?? [] }))
    .filter((section) => section.items.length > 0);
}
