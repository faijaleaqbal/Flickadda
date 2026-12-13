import type { MediaItem, MediaType, ShelfId, ShelfSection } from '@/types/nextmax';
import type { RankedSort } from '@/types/ranked';
import { titleKey } from './homeRails';
import { loadRankedIndex, resolveRankedCard } from './rankedIndexes.server';
import { withCanonicalDisplayMetadata } from './titleAvailability';

const PER_RAIL = 20;
const PER_RAIL_SCAN = 120;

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

/**
 * Builds home rails from the ranked indexes. Titles already claimed by the hero
 * (or by a previous rail) are skipped and the rail backfills from the same
 * index, so a rail keeps its full length without repeating a poster.
 */
export async function buildRankedHomeRails(
  reservedKeys: ReadonlySet<string>
): Promise<RankedHomeRails> {
  const indexes = await Promise.all(RAILS.map((rail) => loadRankedIndex(rail.type, rail.sort)));
  const seen = new Set<string>(reservedKeys);
  const shelves: ShelfSection[] = [];
  const notes: Partial<Record<ShelfId, string>> = {};

  RAILS.forEach((rail, railIndex) => {
    const index = indexes[railIndex];
    if (!index) return;

    const items: MediaItem[] = [];
    for (const card of index.items.slice(0, PER_RAIL_SCAN)) {
      if (items.length >= PER_RAIL) break;
      if (seen.has(titleKey(card))) continue;
      const item = withCanonicalDisplayMetadata(resolveRankedCard(card));
      const key = titleKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    if (items.length === 0) return;

    shelves.push({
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
          ? 'Bayesian weighted rating — movies with 3,000+ votes.'
          : 'Bayesian weighted rating — shows with 1,000+ votes.';
    } else {
      notes[rail.id] = 'Ranked by popularity and vote count.';
    }
  });

  return { shelves, notes };
}
