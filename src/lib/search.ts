import type { MediaItem } from '../types/nextmax';
import { isKidsEligible, matchesCategory, type CatalogueFilter } from './classification';

export interface SearchOptions {
  type?: CatalogueFilter;
  kidsOnly?: boolean;
  limit?: number;
}

export interface SearchResult {
  items: MediaItem[];
  total: number;
  query: string;
  suggestions: string[];
  didYouMean: string | null;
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

function tokens(value: string): string[] {
  const normalized = normalize(value);
  return normalized ? normalized.split(' ') : [];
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

function bestTokenSimilarity(query: string, title: string): number {
  const queryTokens = tokens(query);
  const titleTokens = tokens(title);
  if (queryTokens.length === 0 || titleTokens.length === 0) return 0;
  let best = 0;
  for (const qt of queryTokens) {
    for (const tt of titleTokens) {
      const whole = similarity(qt, tt);
      const prefix = tt.startsWith(qt) || qt.startsWith(tt)
        ? Math.min(qt.length, tt.length) / Math.max(qt.length, tt.length)
        : 0;
      best = Math.max(best, whole, prefix * 0.92);
    }
  }
  return best;
}

function scoreItem(item: MediaItem, query: string): number {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return 0;

  const title = normalize(item.title);
  if (title === normalizedQuery) return 1000;
  if (title.startsWith(normalizedQuery)) {
    return 850 + Math.min(80, (normalizedQuery.length / Math.max(1, title.length)) * 80);
  }
  if (title.includes(normalizedQuery)) return 700;

  const queryTokens = tokens(query);
  const titleTokens = tokens(item.title);
  if (queryTokens.length > 0 && queryTokens.every((qt) => titleTokens.some((tt) => tt.startsWith(qt)))) {
    return 600;
  }

  const fuzzy = bestTokenSimilarity(query, item.title);
  if (fuzzy >= 0.72) return 300 + fuzzy * 150;

  const secondary = normalize(
    [item.tagline, item.genres.join(' '), String(item.year)].filter(Boolean).join(' ')
  );
  if (secondary.includes(normalizedQuery)) return 120;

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
    if (options.kidsOnly && !isKidsEligible(item)) return false;
    return true;
  });
}

function closestTitle(items: MediaItem[], query: string): string | null {
  let best: { title: string; score: number } | null = null;
  for (const item of items) {
    const score = Math.max(similarity(query, item.title), bestTokenSimilarity(query, item.title));
    if (score >= 0.62 && (!best || score > best.score)) {
      best = { title: item.title, score };
    }
  }
  return best?.title ?? null;
}

function rankedHits(items: MediaItem[], query: string, options: SearchOptions) {
  const pool = filterItems(items, options);
  const hits = pool
    .map((item) => ({ item, score: scoreItem(item, query) }))
    .filter(({ score }) => score > 0)
    .sort(compareHits);
  const strong = hits.filter(({ score }) => score >= 600);
  return { pool, hits, strong };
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

  const { hits, strong } = rankedHits(items, trimmed, options);
  const chosen = strong.length > 0 ? strong : hits;
  const total = chosen.length;
  const limit = options.limit ?? 60;
  const resultItems = chosen.slice(0, limit).map(({ item }) => item);
  const hasStrong = strong.length > 0;

  return {
    items: resultItems,
    total,
    query: trimmed,
    suggestions: getSearchSuggestions(items, trimmed, options),
    didYouMean: hasStrong ? null : closestTitle(filterItems(items, options), trimmed),
  };
}
