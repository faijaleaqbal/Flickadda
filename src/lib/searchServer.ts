import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import type { CatalogueFilter } from '@/lib/classification';
import { searchProviderTitles } from '@/lib/movieCatalogue.server';
import { searchCatalogue, type SearchResult } from '@/lib/search';
import type { MediaItem } from '@/types/nextmax';

const LOCAL_BY_KEY = new Map<string, MediaItem>(
  ALL_MEDIA_ITEMS.map((item) => [`${item.type}:${item.id}`, item])
);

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
    kidsOnly || trimmed.length < 2
      ? []
      : (await Promise.all(types.map((kind) => searchProviderTitles(kind, trimmed)))).flat();

  if (live.length === 0) {
    return searchCatalogue(ALL_MEDIA_ITEMS, trimmed, { type, kidsOnly, limit });
  }

  const seenKeys = new Set<string>();
  const mergedLive: MediaItem[] = [];
  for (const item of live) {
    const key = `${item.type}:${item.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    mergedLive.push(LOCAL_BY_KEY.get(key) ?? item);
  }

  const pool = [
    ...mergedLive,
    ...ALL_MEDIA_ITEMS.filter((item) => !seenKeys.has(`${item.type}:${item.id}`)),
  ];
  return searchCatalogue(pool, trimmed, { type, kidsOnly, limit });
}
