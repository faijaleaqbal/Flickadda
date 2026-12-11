import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import type { CatalogueFilter } from '@/lib/classification';
import { searchProviderTitles } from '@/lib/movieCatalogue.server';
import { isCataloguePublished } from '@/lib/catalogueFilters';
import { searchCatalogue, type SearchResult } from '@/lib/search';
import type { MediaItem } from '@/types/nextmax';

const PUBLIC_LOCAL_ITEMS = ALL_MEDIA_ITEMS.filter(isCataloguePublished);

export async function executeSearch(
  query: string,
  options: { type?: CatalogueFilter; kidsOnly?: boolean; limit?: number } = {}
): Promise<SearchResult> {
  const trimmed = query.trim().slice(0, 100);
  const type = options.type ?? 'all';
  const kidsOnly = Boolean(options.kidsOnly);
  const limit = options.limit ?? 60;

  if (!trimmed) {
    return { query: '', total: 0, items: [], suggestions: [], didYouMean: null };
  }

  const types = (['movie', 'tv'] as const).filter(
    (kind) => type === 'all' || type === kind
  );
  const live =
    kidsOnly || type === 'kids' || trimmed.length < 2
      ? []
      : (await Promise.all(types.map((kind) => searchProviderTitles(kind, trimmed)))).flat();

  if (live.length === 0) {
    return searchCatalogue(PUBLIC_LOCAL_ITEMS, trimmed, { type, kidsOnly, limit });
  }

  // Provider cards have already reconciled identity and merged trusted local fields.
  const mergedLive = new Map<string, MediaItem>();
  for (const item of live) {
    const key = `${item.type}:${item.id}`;
    if (isCataloguePublished(item) && !mergedLive.has(key)) mergedLive.set(key, item);
  }

  const pool = [
    ...mergedLive.values(),
    ...PUBLIC_LOCAL_ITEMS.filter((item) => !mergedLive.has(`${item.type}:${item.id}`)),
  ];
  return searchCatalogue(pool, trimmed, { type, kidsOnly, limit });
}
