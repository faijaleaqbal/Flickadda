import type { MediaItem, ShelfId, ShelfSection } from '../types/nextmax';
import { isCataloguePublished, latestMetadataGaps } from './catalogueFilters';
import { dedupeKidsItems, isAnimeItem, isGeneralMovie, isGeneralTv, isKidsEligible } from './classification';
import { compareTopRated, rankTopRated } from './ranking';
import { isUpcomingItem, withCanonicalDisplayMetadata } from './titleAvailability';

export interface DedupeOptions {
  kidsOnly?: boolean;
  reservedKeys?: ReadonlySet<string>;
}

export function titleKey(item: Pick<MediaItem, 'type' | 'id'>): string {
  return `${item.type}:${item.id}`;
}

function shelfMatches(shelfId: ShelfId, item: MediaItem): boolean {
  if (shelfId === 'anime') return isAnimeItem(item);
  if (shelfId === 'trending-shows' || shelfId === 'popular-shows' || shelfId === 'top-rated-shows' || shelfId === 'on-the-air') {
    return isGeneralTv(item);
  }
  return isGeneralMovie(item);
}

function isRankedShelf(section: Pick<ShelfSection, 'id' | 'ranked'>): boolean {
  return Boolean(section.ranked) || section.id === 'top-rated-shows';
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
  const kidsOnly = Boolean(options.kidsOnly);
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
      shelfMatches(section.id, item) &&
      (!kidsOnly || isKidsEligible(item));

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

    const finalItems = kidsOnly ? dedupeKidsItems(items) : items;
    if (isRankedShelf(section)) {
      finalItems.sort(compareTopRated);
    }

    assigned.set(section.id, finalItems);
  }

  return shelves
    .map((section) => ({ ...section, items: assigned.get(section.id) ?? [] }))
    .filter((section) => section.items.length > 0);
}
