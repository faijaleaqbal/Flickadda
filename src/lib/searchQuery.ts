import type { CatalogueFilter } from './classification';
import {
  FILTER_PARAM_KEYS,
  type CatalogueFilterState,
} from './catalogueFilters';

export const SEARCH_PAGE_SIZE = 20;

export function parseSearchType(raw: string): CatalogueFilter {
  return raw === 'movie' || raw === 'tv' || raw === 'anime' || raw === 'kids'
    ? raw
    : 'all';
}

export function parseSearchPage(raw: string): number {
  return /^[1-9]\d{0,4}$/.test(raw) ? Number(raw) : 1;
}

export function searchQueryKey(
  query: string,
  type: CatalogueFilter,
  filters: CatalogueFilterState,
  page = 1
): string {
  const params = new URLSearchParams();
  const trimmed = query.trim().slice(0, 100);
  if (trimmed) params.set('q', trimmed);
  params.set('type', type);
  for (const key of FILTER_PARAM_KEYS) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (page > 1) params.set('page', String(page));
  return params.toString();
}

export function searchHref(
  query: string,
  type: CatalogueFilter,
  filters: CatalogueFilterState,
  page = 1
): string {
  const key = searchQueryKey(query, type, filters, page);
  return key ? `/search?${key}` : '/search';
}
