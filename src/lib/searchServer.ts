import { libraryCard } from './rankedIndexes.server';
import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import { matchesCategory, type CatalogueFilter } from '@/lib/classification';
import { searchProviderTitles } from '@/lib/movieCatalogue.server';
import {
  collectFilterOptions,
  isCataloguePublished,
  type CatalogueFilterState,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import { searchCatalogue, type SearchResult } from '@/lib/search';
import { splitQueryYear } from '@/lib/searchQuery';
import { withTmdbVotesAll } from '@/lib/tmdbVotes.server';
import type { MediaItem } from '@/types/nextmax';

const PUBLIC_LOCAL_ITEMS = ALL_MEDIA_ITEMS.filter(isCataloguePublished);

export function getSearchFilterOptions(type: CatalogueFilter): FilterOptions {
  return collectFilterOptions(
    PUBLIC_LOCAL_ITEMS.filter((item) => matchesCategory(item, type))
  );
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

  const types = type === 'all'
    ? (['movie', 'tv'] as const)
    : type === 'movie' || type === 'tv'
      ? ([type] as const)
      : [];
  const { text: providerQuery } = splitQueryYear(trimmed);
  const live =
    providerQuery.length < 2
      ? []
      : (await Promise.all(types.map((kind) => searchProviderTitles(kind, providerQuery)))).flat();

  const searchOptions = {
    type,
    limit,
    filters: options.filters,
    page: options.page,
    pageSize: options.pageSize,
  };

  if (live.length === 0) {
    const local = searchCatalogue(PUBLIC_LOCAL_ITEMS, trimmed, searchOptions);
    return { ...local, items: await withTmdbVotesAll(local.items) };
  }

  // Provider cards have already reconciled identity and merged trusted local fields.
  const mergedLive = new Map<string, MediaItem>();
  for (const item of live) {
    const key = `${item.type}:${item.id}`;
    if (mergedLive.has(key)) continue;
    const card = libraryCard(item.type, item.id);
    mergedLive.set(key, card ? {
      ...item,
      originalLanguage: card.language || item.originalLanguage,
      country: card.country || item.country,
      genres: card.genres.length ? card.genres : item.genres,
      // Preserve the provider's display year for exact title/year searches.
      year: item.year || card.year,
      releaseDate: card.releaseDate || item.releaseDate,
      status: card.status || item.status,
      rating: card.rating || null,
      voteCount: card.voteCount,
    } : item);
  }

  const pool = [
    ...mergedLive.values(),
    ...PUBLIC_LOCAL_ITEMS.filter((item) => !mergedLive.has(`${item.type}:${item.id}`)),
  ];
  const result = searchCatalogue(pool, trimmed, {
    ...searchOptions,
    publishedOverrides: new Set(mergedLive.keys()),
  });
  return { ...result, items: await withTmdbVotesAll(result.items) };
}
