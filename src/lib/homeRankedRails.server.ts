import type { MediaItem, MediaType, ShelfId, ShelfSection } from '@/types/nextmax';
import type { RankedSort } from '@/types/ranked';
import { enforceRailTypePurity, expectedShelfMediaType, titleKey } from './homeRails';
import { isLowQualityShow } from './showGenres';
import { loadRankedIndex, resolveRankedCard, topRatedIndex } from './rankedIndexes.server';
import { withCanonicalDisplayMetadata } from './titleAvailability';

const PER_RAIL = 20;

interface RailDefinition {
  id: ShelfId;
  type: MediaType;
  sort: RankedSort;
  title: string;
  moreLabel: string;
  moreHref: string;
}

const RAILS: RailDefinition[] = [
  {
    id: 'trending-movies',
    type: 'movie',
    sort: 'trending',
    title: 'Trending movies',
    moreLabel: 'View all trending movies',
    moreHref: '/movies?sort=trending',
  },
  {
    id: 'popular-movies',
    type: 'movie',
    sort: 'popular',
    title: 'Popular movies',
    moreLabel: 'View all popular movies',
    moreHref: '/movies?sort=popular',
  },
  {
    id: 'top-10',
    type: 'movie',
    sort: 'top-rated',
    title: 'Top rated movies',
    moreLabel: 'View all top rated movies',
    moreHref: '/movies?sort=top',
  },
  {
    id: 'trending-shows',
    type: 'tv',
    sort: 'trending',
    title: 'Trending shows',
    moreLabel: 'View all trending shows',
    moreHref: '/shows?sort=trending',
  },
  {
    id: 'popular-shows',
    type: 'tv',
    sort: 'popular',
    title: 'Popular shows',
    moreLabel: 'View all popular shows',
    moreHref: '/shows?sort=popular',
  },
  {
    id: 'top-rated-shows',
    type: 'tv',
    sort: 'top-rated',
    title: 'Top rated shows',
    moreLabel: 'View all top rated shows',
    moreHref: '/shows?sort=top',
  },
];

export interface RankedHomeRails {
  shelves: ShelfSection[];
  notes: Partial<Record<ShelfId, string>>;
}

export interface BuildRankedHomeRailsOptions {
  reservedKeys?: ReadonlySet<string>;
  dedupe?: boolean;
}

export async function buildRankedHomeRails(
  options: BuildRankedHomeRailsOptions = {}
): Promise<RankedHomeRails> {
  // Top Rated rails read the same derived-from-library index the listing pages
  // use, so a rail and its "see all" page always show the same catalogue.
  const indexes = await Promise.all(
    RAILS.map((rail) => (rail.sort === 'top-rated' ? Promise.resolve(topRatedIndex(rail.type)) : loadRankedIndex(rail.type, rail.sort)))
  );
  const shouldDedupe = Boolean(options.dedupe || options.reservedKeys);
  const seen = new Set<string>(options.reservedKeys ?? []);
  const builtByRail = new Map<ShelfId, ShelfSection>();
  const notes: Partial<Record<ShelfId, string>> = {};

  // When deduplicating across homepage rails, claim Top Rated rails first so
  // canonical weighted rankings remain intact, then fill Trending and Popular
  // with distinct titles from their full ranked pools.
  const claimOrder = RAILS.map((rail, railIndex) => ({ rail, railIndex })).sort((a, b) => {
    if (!shouldDedupe) return a.railIndex - b.railIndex;
    const aPriority = a.rail.sort === 'top-rated' ? 1 : 0;
    const bPriority = b.rail.sort === 'top-rated' ? 1 : 0;
    return bPriority - aPriority || a.railIndex - b.railIndex;
  });

  for (const { rail, railIndex } of claimOrder) {
    const index = indexes[railIndex];
    const expectedType = expectedShelfMediaType(rail.id);
    if (!index || index.type !== expectedType || rail.type !== expectedType) continue;

    const items: MediaItem[] = [];
    for (const card of index.items) {
      if (items.length >= PER_RAIL) break;
      if (card.type !== expectedType) continue;
      if (isLowQualityShow(card) || (card.language === 'ja' && card.genres.includes('Animation'))) continue;
      const item = withCanonicalDisplayMetadata(resolveRankedCard(card));
      if (item.type !== expectedType) continue;
      if (isLowQualityShow(item) || (item.originalLanguage === 'ja' && item.genres.includes('Animation'))) continue;
      if (shouldDedupe) {
        const key = titleKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
      }
      items.push(item);
    }
    if (items.length === 0) continue;

    builtByRail.set(rail.id, {
      id: rail.id,
      title: rail.title,
      moreLabel: rail.moreLabel,
      moreHref: rail.moreHref,
      items,
    });

    if (rail.sort === 'trending') {
      notes[rail.id] =
        index.basis === 'delta'
          ? 'Ranked by the daily change in popularity.'
          : index.basis === 'trending-signal'
            ? 'Ordered by the current TMDB trending signal (daily and weekly lists).'
            : 'Ranked by current popularity.';
    } else if (rail.sort === 'top-rated') {
      notes[rail.id] =
        rail.type === 'movie'
          ? 'Released films with 3,000+ votes and a weighted score of 7.0 or higher — ordered by weighted rating, so a 7.6 with more votes can sit above a 7.9.'
          : 'Released shows with 1,000+ votes and a weighted score of 7.0 or higher — ordered by weighted rating, so a 7.6 with more votes can sit above a 7.9.';
    } else {
      notes[rail.id] = 'Ranked by popularity and vote count.';
    }
  }

  const shelves = RAILS.map((rail) => builtByRail.get(rail.id)).filter(
    (section): section is ShelfSection => Boolean(section)
  );

  return { shelves: enforceRailTypePurity(shelves), notes };
}
