import type { MediaItem } from '../types/nextmax';
import { TMDB_IDENTITIES } from '../data/tmdbIdentities.generated';
import { matchesCategory, type CatalogueFilter } from './classification';
import {
  collectFilterOptions,
  isCataloguePublished,
  matchesFilters,
  type CatalogueFilterState,
} from './catalogueFilters';
import { withCanonicalDisplayMetadata } from './titleAvailability';
import { splitQueryYear } from './searchQuery';

// The live-action Mexican series, not the animated adaptation or similarly named shows.
const EXACT_TITLE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'tv:47': ['el chavo', 'el chavo del 8', 'el chavo del ocho', 'chavo del 8', 'chavo del ocho'],

};

export interface SearchOptions {
  type?: CatalogueFilter;
  limit?: number;
  filters?: CatalogueFilterState;
  page?: number;
  pageSize?: number;
  /**
   * Provider-resolved cards already passed identity checks upstream. They stay
   * searchable even when the provider ships no rating, instead of becoming
   * titles that exist but cannot be found by their exact name.
   */
  publishedOverrides?: ReadonlySet<string>;
  /**
   * The caller has already restricted the pool to searchable catalogue cards
   * (used by the deterministic library-wide search pool), so the per-curated-
   * record publication gate is skipped.
   */
  skipPublishedFilter?: boolean;
}

export interface SearchResult {
  facets?: ReturnType<typeof collectFilterOptions>;
  items: MediaItem[];
  total: number;
  query: string;
  suggestions: string[];
  didYouMean: string | null;
  page?: number;
  totalPages?: number;
}

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + cost
      );
    }
    previous = current;
  }
  return previous[b.length];
}

export function similarity(a: string, b: string): number {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const longest = Math.max(left.length, right.length);
  return Math.max(0, 1 - levenshtein(left, right) / longest);
}

interface NormalizedItemIndex {
  rawTitle: string;
  titleNorm: string;
  collapsedTitle: string;
  titleTokens: string[];
  secondaryNorm: string;
}

const itemIndexCache = new WeakMap<MediaItem, NormalizedItemIndex>();

function getNormalizedItem(item: MediaItem): NormalizedItemIndex {
  const cached = itemIndexCache.get(item);
  if (cached && cached.rawTitle === item.title) {
    return cached;
  }
  const titleNorm = normalize(item.title);
  const entry: NormalizedItemIndex = {
    rawTitle: item.title,
    titleNorm,
    collapsedTitle: titleNorm.replace(/\s+/g, ''),
    titleTokens: titleNorm ? titleNorm.split(' ') : [],
    secondaryNorm: normalize(
      [item.tagline, item.genres.join(' '), String(item.year)].filter(Boolean).join(' ')
    ),
  };
  itemIndexCache.set(item, entry);
  return entry;
}

function bestTokenSimilarityFromTokens(queryTokens: string[], titleTokens: string[]): number {
  if (queryTokens.length === 0 || titleTokens.length === 0) return 0;
  let total = 0;
  for (const qt of queryTokens) {
    let bestForToken = 0;
    for (const tt of titleTokens) {
      let whole = 0;
      if (qt === tt) {
        whole = 1;
      } else {
        const longest = Math.max(qt.length, tt.length);
        whole = longest > 0 ? Math.max(0, 1 - levenshtein(qt, tt) / longest) : 0;
      }
      const prefix = tt.startsWith(qt) || qt.startsWith(tt)
        ? Math.min(qt.length, tt.length) / Math.max(qt.length, tt.length)
        : 0;
      bestForToken = Math.max(bestForToken, whole, prefix * 0.92);
    }
    total += bestForToken;
  }
  return total / queryTokens.length;
}

function isExactAliasMatch(item: MediaItem, normalizedQuery: string, collapsedQuery: string): boolean {
  const key = `${item.type}:${item.id}`;
  const explicit = EXACT_TITLE_ALIASES[key];
  if (explicit?.some((alias) => {
    const norm = normalize(alias);
    return norm === normalizedQuery || (collapsedQuery.length >= 3 && norm.replace(/\s+/g, '') === collapsedQuery);
  })) {
    return true;
  }
  const official = TMDB_IDENTITIES[key];
  if (!official) return false;
  return official.titles.some((alias) => {
    const norm = normalize(alias);
    return norm === normalizedQuery || (collapsedQuery.length >= 3 && norm.replace(/\s+/g, '') === collapsedQuery);
  });
}

function scoreItemPrepared(
  item: MediaItem,
  normalizedQuery: string,
  collapsedQuery: string,
  queryTokens: string[]
): number {
  if (!normalizedQuery) return 0;

  const indexed = getNormalizedItem(item);
  const title = indexed.titleNorm;
  if (title === normalizedQuery || (collapsedQuery.length >= 3 && indexed.collapsedTitle === collapsedQuery)) {
    return 1050;
  }
  if (isExactAliasMatch(item, normalizedQuery, collapsedQuery)) {
    return 1025;
  }
  if (title.startsWith(normalizedQuery) || (collapsedQuery.length >= 3 && indexed.collapsedTitle.startsWith(collapsedQuery))) {
    return 850 + Math.min(80, (normalizedQuery.length / Math.max(1, title.length)) * 80);
  }
  if (title.includes(normalizedQuery) || (collapsedQuery.length >= 4 && indexed.collapsedTitle.includes(collapsedQuery))) {
    return 700;
  }

  const titleTokens = indexed.titleTokens;
  if (queryTokens.length > 0 && queryTokens.every((qt) => titleTokens.some((tt) => tt.startsWith(qt)))) {
    return 600;
  }

  const fuzzy = bestTokenSimilarityFromTokens(queryTokens, titleTokens);
  if (fuzzy >= 0.72) return 300 + fuzzy * 150;

  if (indexed.secondaryNorm.includes(normalizedQuery)) return 120;

  return 0;
}

function compareHits(
  a: { item: MediaItem; score: number },
  b: { item: MediaItem; score: number }
): number {
  if (b.score !== a.score) return b.score - a.score;
  const byPopularity = (b.item.popularity ?? 0) - (a.item.popularity ?? 0);
  if (byPopularity !== 0) return byPopularity;
  const byRating = (b.item.rating ?? 0) - (a.item.rating ?? 0);
  if (byRating !== 0) return byRating;
  const byYear = (b.item.year ?? 0) - (a.item.year ?? 0);
  if (byYear !== 0) return byYear;
  const byType = a.item.type.localeCompare(b.item.type);
  if (byType !== 0) return byType;
  return a.item.id - b.item.id;
}

function filterItems(items: MediaItem[], options: SearchOptions): MediaItem[] {
  const type = options.type ?? 'all';
  return items.filter((item) => {
    if (!matchesCategory(item, type)) return false;
    const overridden = options.skipPublishedFilter === true || options.publishedOverrides?.has(`${item.type}:${item.id}`);
    if (!overridden && !isCataloguePublished(item)) return false;
    if (options.filters && !matchesFilters(item, options.filters)) return false;
    return true;
  });
}

const ADULT_CERTIFICATIONS = new Set(['R', 'NC-17', 'TV-MA']);

function closestTitle(items: MediaItem[], query: string): string | null {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery || normalizedQuery.length < 3) return null;
  let best: { title: string; score: number } | null = null;
  for (const item of items) {
    const cert = item.certification?.trim().toUpperCase() ?? '';
    if (ADULT_CERTIFICATIONS.has(cert)) continue;

    const indexed = getNormalizedItem(item);
    const titleNorm = indexed.titleNorm;
    if (!titleNorm) continue;
    let whole = 0;
    if (normalizedQuery === titleNorm) {
      whole = 1;
    } else {
      const longest = Math.max(normalizedQuery.length, titleNorm.length);
      whole = Math.max(0, 1 - levenshtein(normalizedQuery, titleNorm) / longest);
    }
    if (whole >= 0.65 && (!best || whole > best.score)) {
      best = { title: item.title, score: whole };
    }
  }
  return best?.title ?? null;
}

function rankedHits(items: MediaItem[], query: string, options: SearchOptions) {
  const pool = filterItems(items, options);
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) {
    return { pool, hits: [] as Array<{ item: MediaItem; score: number }>, strong: [] as Array<{ item: MediaItem; score: number }> };
  }
  const collapsedQuery = normalizedQuery.replace(/\s+/g, '');
  const queryTokens = normalizedQuery.split(' ');
  const hits: Array<{ item: MediaItem; score: number }> = [];
  for (const item of pool) {
    const score = scoreItemPrepared(item, normalizedQuery, collapsedQuery, queryTokens);
    if (score > 0) hits.push({ item, score });
  }
  hits.sort(compareHits);
  const strong = hits.filter(({ score }) => score >= 600);
  return { pool, hits, strong };
}

/**
 * Eagerly builds the per-item normalisation cache for a search pool so the
 * first real query after server start does not pay for 100k+ title parses.
 */
export function warmSearchPool(items: MediaItem[]): void {
  for (const item of items) getNormalizedItem(item);
}

function suggestionItems(items: MediaItem[], query: string, options: SearchOptions): MediaItem[] {
  const { hits, strong } = rankedHits(items, query, options);
  const source = strong.length > 0 ? strong : hits.filter(({ score }) => score >= 300);
  return source.slice(0, options.limit ?? 8).map(({ item }) => item);
}

export function getSearchSuggestionItems(
  items: MediaItem[],
  query: string,
  options: SearchOptions = {}
): MediaItem[] {
  if (!query.trim()) return [];
  return suggestionItems(items, query, options);
}

export function getSearchSuggestions(
  items: MediaItem[],
  query: string,
  options: SearchOptions = {}
): string[] {
  return getSearchSuggestionItems(items, query, options).map((item) => item.title);
}

export function searchCatalogue(
  items: MediaItem[],
  query: string,
  options: SearchOptions = {}
): SearchResult {
  const trimmed = query.trim().slice(0, 100);
  if (!trimmed) {
    return { items: [], total: 0, query: trimmed, suggestions: [], didYouMean: null };
  }

  // "Sketch 2024" searches the title "Sketch" and keeps the 2024 records first.
  const { text: titleText, year } = splitQueryYear(trimmed);
  const effectiveQuery = titleText || trimmed;

  const { pool, hits, strong } = rankedHits(items, effectiveQuery, options);
  const matched = strong.length > 0 ? strong : hits;
  const yearMatches = year === null ? matched : matched.filter(({ item }) => item.year === year);
  // A year that matches nothing must not turn a real title into "No matches".
  const chosen = yearMatches.length > 0 ? yearMatches : matched;
  const total = chosen.length;
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? options.limit ?? 60));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Math.floor(options.page ?? 1)));
  const resultItems = chosen
    .slice((page - 1) * pageSize, page * pageSize)
    .map(({ item }) => withCanonicalDisplayMetadata(item));
  const hasStrong = strong.length > 0;
  const suggestionSource = hasStrong ? chosen : hits.filter(({ score }) => score >= 300);
  const suggestions = suggestionSource.slice(0, options.limit ?? 8).map(({ item }) => item.title);

  return {
    facets: collectFilterOptions(chosen.map(({ item }) => item), false),
    items: resultItems,
    total,
    query: trimmed,
    suggestions,
    didYouMean: hasStrong ? null : closestTitle(pool, effectiveQuery),
    page,
    totalPages,
  };
}
