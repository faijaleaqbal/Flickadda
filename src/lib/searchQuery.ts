import type { CatalogueFilter } from './classification';
import {
  FILTER_PARAM_KEYS,
  type CatalogueFilterState,
} from './catalogueFilters';

export const SEARCH_PAGE_SIZE = 20;

export function parseSearchType(raw: string): CatalogueFilter {
  return raw === 'movie' || raw === 'tv' ? raw : 'all';
}

export function parseSearchPage(raw: string): number {
  return /^[1-9]\d{0,4}$/.test(raw) ? Number(raw) : 1;
}

/**
 * A trailing four-digit year in a search box is a year filter, not part of the
 * title. "Sketch 2024" means "the title Sketch, released in 2024", so the
 * remaining words are what actually gets matched against titles.
 */
export function splitQueryYear(raw: string): { text: string; year: number | null } {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  const match = /^(.*[^0-9\s])\s*\(?((?:19|20)\d{2})\)?$/.exec(trimmed);
  if (!match) return { text: trimmed, year: null };
  const text = match[1].trim();
  const year = Number(match[2]);
  if (!text || !Number.isFinite(year) || year < 1870 || year > 2100) {
    return { text: trimmed, year: null };
  }
  return { text, year };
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
