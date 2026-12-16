import { ALL_MEDIA_ITEMS, getMediaItem } from '@/data/catalog';
import {
  catalogueHoldReasons,
  collectFilterOptions,
  isCataloguePublished,
  type CatalogueFilterState,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import { matchesCategory, type CatalogueFilter } from '@/lib/classification';
import { libraryIndex, resolveRankedCard, topRatedIndex } from '@/lib/rankedIndexes.server';
import { searchCatalogue, warmSearchPool, type SearchResult } from '@/lib/search';
import { withTmdbVotesAll } from '@/lib/tmdbVotes.server';
import type { MediaItem } from '@/types/nextmax';

const PUBLIC_LOCAL_ITEMS = ALL_MEDIA_ITEMS.filter(isCataloguePublished);
const SEARCH_TYPES = ['movie', 'tv'] as const;

export function getSearchFilterOptions(type: CatalogueFilter): FilterOptions {
  return collectFilterOptions(
    PUBLIC_LOCAL_ITEMS.filter((item) => matchesCategory(item, type))
  );
}

/**
 * Deterministic search pool: the full catalogue snapshot the Movies and Shows
 * pages list (library indexes, one card per title), plus any curated record
 * that the snapshot does not carry yet.
 *
 * Search used to merge live provider search results on top of the curated
 * records. Those lookups are best-effort (a 1.8s per-title timeout against a
 * flaky upstream), so the same query returned 5 hits when the lookups answered
 * and 1 when they timed out. The pool below only depends on files shipped with
 * the build, so a query always returns the same count and order.
 */
let searchPool: MediaItem[] | null = null;

function buildSearchPool(): MediaItem[] {
  const byKey = new Map<string, MediaItem>();
  for (const type of SEARCH_TYPES) {
    for (const card of libraryIndex(type).items) {
      if (card.type !== type) continue;
      const curated = getMediaItem(type, card.id);
      // A curated record that is held back from public discovery stays out.
      if (curated && !isCataloguePublished(curated)) continue;
      const item = resolveRankedCard(card);
      if (!item || !item.title.trim()) continue;
      if (!Number.isFinite(item.year) || item.year < 1870) continue;
      // Held curated records (reviewed but missing metadata) are not searchable.
      if (catalogueHoldReasons(item).length > 0) continue;
      byKey.set(`${item.type}:${item.id}`, item);
    }
  }
  for (const item of PUBLIC_LOCAL_ITEMS) {
    const key = `${item.type}:${item.id}`;
    if (!byKey.has(key)) byKey.set(key, item);
  }
  return [...byKey.values()];
}

export async function getSearchPool(): Promise<MediaItem[]> {
  if (!searchPool) searchPool = buildSearchPool();
  return searchPool;
}

/**
 * Called once from instrumentation when the server boots: loads the library
 * indexes, builds the search pool and normalises every title so the first
 * search request is already warm instead of paying ~4s of cold work.
 */
export async function warmSearchIndexes(): Promise<void> {
  const pool = await getSearchPool();
  warmSearchPool(pool);
  // Home rails ask for these on the first render; build them in the background.
  topRatedIndex('movie');
  topRatedIndex('tv');
}

export async function executeSearch(
  query: string,
  options: {
    type?: CatalogueFilter;
    limit?: number;
    filters?: CatalogueFilterState;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<SearchResult> {
  const trimmed = query.trim().slice(0, 100);
  const type = options.type ?? 'all';
  const limit = options.limit ?? 60;

  if (!trimmed) {
    return { query: '', total: 0, items: [], suggestions: [], didYouMean: null, page: 1, totalPages: 1 };
  }

  const pool = await getSearchPool();
  const result = searchCatalogue(pool, trimmed, {
    type,
    limit,
    filters: options.filters,
    page: options.page,
    pageSize: options.pageSize,
    skipPublishedFilter: true,
  });
  return { ...result, items: await withTmdbVotesAll(result.items) };
}
