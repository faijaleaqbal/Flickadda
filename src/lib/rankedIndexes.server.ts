import { rankedDirectory } from './rankedRelease';
import { isUpcomingItem } from './titleAvailability';
import { facetKey, tallyFacet } from './catalogueFilters';
import { statSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

import { COUNTRY_OVERRIDES_BY_KEY } from './countries';
import { ALL_MEDIA_ITEMS, getMediaItem } from '@/data/catalog';
import { compareTopRated, isTopRatedEligible } from './ranking';
import { normalizeTitle } from './classification';
import type { MediaItem, MediaType } from '@/types/nextmax';
import {
  RANKED_SORTS,
  type RankedCard,
  type RankedFacets,
  type RankedIndex,
  type RankedSort,
} from '@/types/ranked';

/**
 * Server-only access to the precomputed ranked indexes. Files are read once,
 * re-read when the mtime changes, and otherwise served from a 5-minute TTL
 * cache. Nothing here ever sends the whole list to the browser.
 */

const TTL_MS = 5 * 60_000;

interface CachedIndex {
  index: RankedIndex | null;
  mtimeMs: number;
  loadedAt: number;
}

const cache = new Map<string, CachedIndex>();
const inFlight = new Map<string, Promise<RankedIndex | null>>();

function fileFor(type: MediaType, sort: RankedSort): string {
  return path.join(rankedDirectory(), `${sort}-${type}.json`);
}

function isFacetList(value: unknown): value is RankedFacets['genres'] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        typeof (entry as { value?: unknown }).value === 'string' &&
        typeof (entry as { count?: unknown }).count === 'number'
    )
  );
}

function isRankedCard(value: unknown): value is RankedCard {
  if (!value || typeof value !== 'object') return false;
  const card = value as Partial<RankedCard>;
  return (
    Number.isSafeInteger(card.id) &&
    (card.type === 'movie' || card.type === 'tv') &&
    typeof card.title === 'string' &&
    typeof card.rating === 'number' &&
    typeof card.voteCount === 'number' &&
    Array.isArray(card.genres)
  );
}

function parseIndex(
  raw: string,
  expectedType?: MediaType,
  expectedSort?: RankedSort
): RankedIndex | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const index = parsed as Partial<RankedIndex>;
    if (
      index.version !== 1 ||
      !RANKED_SORTS.includes(index.sort as RankedSort) ||
      (index.type !== 'movie' && index.type !== 'tv') ||
      (expectedType !== undefined && index.type !== expectedType) ||
      (expectedSort !== undefined && index.sort !== expectedSort) ||
      !Array.isArray(index.items) ||
      !index.facets ||
      !isFacetList(index.facets.genres) ||
      !isFacetList(index.facets.languages) ||
      !isFacetList(index.facets.countries) ||
      !isFacetList(index.facets.decades)
    ) {
      return null;
    }
    const indexType = index.type;
    const items = (index.items as unknown[])
      .filter((card): card is RankedCard => isRankedCard(card) && card.type === indexType)
      .map((card) => {
        const country = COUNTRY_OVERRIDES_BY_KEY[`${card.type}:${card.id}`];
        return country && country !== card.country ? { ...card, country } : card;
      });
    return {
      ...(index as RankedIndex),
      total: items.length,
      items,
      facets: buildFacets(items),
    };
  } catch {
    return null;
  }
}

function readIndex(type: MediaType, sort: RankedSort): RankedIndex | null {
  const file = fileFor(type, sort);
  const key = `${type}:${sort}`;
  const now = Date.now();
  const cached = cache.get(key);

  let mtimeMs = 0;
  try {
    mtimeMs = statSync(file).mtimeMs;
  } catch {
    cache.delete(key);
    return null;
  }

  if (cached && cached.mtimeMs === mtimeMs && now - cached.loadedAt < TTL_MS) {
    return cached.index;
  }

  let index: RankedIndex | null = null;
  try {
    index = parseIndex(readFileSync(file, 'utf8'), type, sort);
  } catch {
    index = null;
  }
  if (index) {
    cache.set(key, { index, mtimeMs, loadedAt: now });
  } else {
    cache.delete(key);
  }
  return index;
}

export function isRankedSort(value: unknown): value is RankedSort {
  return typeof value === 'string' && RANKED_SORTS.includes(value as RankedSort);
}

export function loadRankedIndex(type: MediaType, sort: RankedSort): Promise<RankedIndex | null> {
  const key = `${type}:${sort}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const task = Promise.resolve()
    .then(() => readIndex(type, sort))
    .finally(() => {
      if (inFlight.get(key) === task) {
        inFlight.delete(key);
      }
    });
  inFlight.set(key, task);
  return task;
}

export function hasRankedIndex(type: MediaType, sort: RankedSort): boolean {
  return readIndex(type, sort) !== null;
}

/** Converts an index card into the card shape the grids already render. */
export function rankedCardToMediaItem(card: RankedCard): MediaItem {
  return {
    id: card.id,
    type: card.type,
    title: card.title,
    overview: '',
    tagline: '',
    year: card.year,
    releaseDate: card.releaseDate,
    rating: card.rating > 0 ? card.rating : null,
    voteCount: card.voteCount,
    certification: '',
    runtime: card.runtime,
    genres: card.genres,
    status: card.status || '',
    originalLanguage: card.language,
    country: card.country,
    posterPath: card.posterPath,
    backdropPath: null,
    logoPath: null,
    ambientColor: '',
    trailerKey: null,
    shelves: [],
    popularity: card.popularity,
    ...(card.type === 'tv' && card.seasons > 0 ? { numberOfSeasons: card.seasons } : {}),
  };
}

/**
 * The curated record wins for display metadata (overview, poster, backdrop) so
 * the card shows what the detail page shows. Score and vote count always come
 * from the ranked index — one vote source — and a title mismatch never
 * overrides the index card.
 */
export function resolveRankedCard(card: RankedCard): MediaItem {
  const curated = getMediaItem(card.type, card.id);
  if (curated && curated.type === card.type && normalizeTitle(curated.title) === normalizeTitle(card.title)) {
    return {
      ...curated,
      releaseDate: card.releaseDate || curated.releaseDate,
      status: card.status || curated.status,
      year: card.year || curated.year,
      originalLanguage: card.language,
      genres: card.genres,
      country: card.country,
      posterPath: card.posterPath || curated.posterPath,
      rating: card.rating > 0 ? card.rating : null,
      voteCount: card.voteCount,
      popularity: card.popularity || curated.popularity,
    };
  }
  return rankedCardToMediaItem(card);
}

export interface RankedFilters {
  genre: string;
  language: string;
  country: string;
  decade: string;
  rating: string;
  runtime: string;
  release: string;
}

export const EMPTY_RANKED_FILTERS: RankedFilters = {
  genre: '',
  language: '',
  country: '',
  decade: '',
  rating: '',
  runtime: '',
  release: '',
};

const RUNTIME_BUCKETS = [
  { value: 'short', min: 0, max: 90 },
  { value: 'standard', min: 90, max: 150 },
  { value: 'long', min: 150, max: Number.MAX_SAFE_INTEGER },
  { value: 'under-30', min: 0, max: 29 },
  { value: '30-60', min: 30, max: 60 },
  { value: 'over-60', min: 61, max: Number.MAX_SAFE_INTEGER },
] as const;

function decadeOf(year: number): string {
  return String(Math.floor(year / 10) * 10);
}

export function matchesRankedFilters(card: RankedCard, filters: RankedFilters): boolean {
  if (filters.genre) {
    const genre = facetKey('genre', filters.genre);
    if (!card.genres.some((entry) => facetKey('genre', entry) === genre)) return false;
  }
  if (filters.language && facetKey('language', card.language) !== facetKey('language', filters.language)) {
    return false;
  }
  if (filters.country && facetKey('country', card.country) !== facetKey('country', filters.country)) {
    return false;
  }
  if (filters.decade && decadeOf(card.year) !== filters.decade) return false;
  if (filters.rating) {
    if (isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }) || !card.voteCount) return false;
    const minimum = Number(filters.rating);
    if (!Number.isFinite(minimum) || card.rating < minimum) return false;
  }
  if (filters.runtime) {
    const bucket = RUNTIME_BUCKETS.find((entry) => entry.value === filters.runtime);
    if (!bucket || card.runtime === null || card.runtime <= 0) return false;
    if (card.runtime < bucket.min || card.runtime > bucket.max) return false;
  }
  if (filters.release) {
    const upcoming = isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' });
    if (filters.release === 'upcoming' && !upcoming) return false;
    if (filters.release === 'released' && upcoming) return false;
  }
  return true;
}

export interface PagedRankedIndex {
  items: RankedCard[];
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  facets: RankedFacets;
  basis: RankedIndex['basis'];
  generatedAt: string;
  snapshotDate: string;
  previousSnapshotDate: string | null;
}

const libraryCards = new Map<MediaType, Map<number, RankedCard>>();

export function libraryCard(type: MediaType, id: number) {
  libraryIndex(type);
  return libraryCards.get(type)?.get(id);
}

const libraries = new Map<MediaType, RankedIndex>();
const topRatedLibraries = new Map<MediaType, RankedIndex>();

/**
 * Top Rated is derived from the same library index the Movies/Shows pages
 * list, but restricted to titles that actually qualify:
 *   - released (no upcoming / in-production cards),
 *   - at least TOP_RATED_MIN_VOTES votes (3,000 films / 1,000 shows),
 *   - a Bayesian weighted score of at least TOP_RATED_FLOOR (7.0).
 * It used to sort the whole library without that gate, so the total reported
 * the full catalogue (96,986 movies including unrated and unreleased rows) and
 * unrated cards filled the tail. Rows are ordered by weighted rating (score
 * plus vote count), which is why a 7.6 with many votes can sit above a 7.9
 * with few — the page explains that right above the grid.
 */
export function topRatedIndex(type: MediaType): RankedIndex {
  const cached = topRatedLibraries.get(type);
  if (cached) return cached;
  const library = libraryIndex(type);
  const today = new Date().toISOString().slice(0, 10);
  const eligible = library.items.filter((card) => {
    if (card.type !== type) return false;
    if (!card.title.trim()) return false;
    if (card.language === 'ja' && card.genres.includes('Animation')) return false;
    return isTopRatedEligible(
      {
        type: card.type,
        rating: card.rating > 0 ? card.rating : null,
        voteCount: card.voteCount,
        releaseDate: card.releaseDate,
        status: card.status ?? '',
        year: card.year,
      },
      today
    );
  });
  const rows = eligible.map((card) => ({ card, item: rankedCardToMediaItem(card) }));
  rows.sort((a, b) => compareTopRated(a.item, b.item));
  const items = rows.map((row) => row.card);
  const index: RankedIndex = {
    ...library,
    sort: 'top-rated',
    basis: null,
    total: items.length,
    items,
    // Facet counts describe the titles Top Rated actually lists.
    facets: buildFacets(items),
  };
  topRatedLibraries.set(type, index);
  return index;
}


export function libraryIndex(type: MediaType): RankedIndex {
  const cached = libraries.get(type);
  if (cached) return cached;
  const file = path.join(process.cwd(), 'src', 'data', `library-${type}.json.gz`);
  const items: RankedCard[] = JSON.parse(gunzipSync(readFileSync(file)).toString());
  const byId = new Map(
    items
      .filter((card) => card.type === type)
      .map((card) => {
        const country = COUNTRY_OVERRIDES_BY_KEY[`${card.type}:${card.id}`];
        return [card.id, country ? { ...card, country } : card] as const;
      })
  );
  for (const sort of RANKED_SORTS) {
    for (const card of readIndex(type, sort)?.items ?? []) {
      if (card.type === type) byId.set(card.id, card);
    }
  }
  for (const item of ALL_MEDIA_ITEMS) {
    if (item.type !== type || byId.has(item.id) || (!isUpcomingItem(item) && (!item.posterPath || !item.releaseDate))) continue;
    byId.set(item.id, {
      id: item.id, type, title: item.title, year: item.year, releaseDate: item.releaseDate, status: item.status,
      rating: item.voteCount ? item.rating ?? 0 : 0, voteCount: item.voteCount ?? 0, popularity: item.popularity ?? 0,
      posterPath: item.posterPath, genres: item.genres, language: item.originalLanguage || '',
      country: item.country || '', runtime: item.runtime, seasons: item.numberOfSeasons ?? 0, rankScore: 0,
    });
  }
  // Released titles lead, newest first. Upcoming / in-production titles stay in
  // the library (and remain reachable through ?release=upcoming and the
  // calendar) but never fill the first page of the default Movies/Shows list.
  const today = new Date().toISOString().slice(0, 10);
  const upcomingRank = (card: RankedCard) =>
    isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }, today) ? 1 : 0;
  const cards = [...byId.values()].sort((a, b) => {
    const upcomingA = upcomingRank(a);
    const upcomingB = upcomingRank(b);
    if (upcomingA !== upcomingB) return upcomingA - upcomingB;
    if (upcomingA === 1) return a.releaseDate.localeCompare(b.releaseDate) || a.id - b.id;
    return b.releaseDate.localeCompare(a.releaseDate) || a.id - b.id;
  });
  const index: RankedIndex = {
    version: 1, type, sort: 'latest', basis: null, previousSnapshotDate: null,
    generatedAt: statSync(file).mtime.toISOString(), snapshotDate: '', total: cards.length, items: cards,
    facets: buildFacets(cards),
  };
  libraryCards.set(type, byId);
  libraries.set(type, index);
  return index;
}

function buildFacets(cards: RankedCard[]): RankedFacets {
  const decades = new Map<string, number>();
  for (const { year } of cards) {
    if (year) {
      const decade = decadeOf(year);
      decades.set(decade, (decades.get(decade) ?? 0) + 1);
    }
  }
  return {
    genres: tallyFacet(cards, 'genre', (card) => card.genres),
    languages: tallyFacet(cards, 'language', (card) => [card.language]),
    countries: tallyFacet(cards, 'country', (card) => [card.country]),
    decades: [...decades].map(([value, count]) => ({ value, count })),
  };
}

export function paginateRankedIndex(
  index: RankedIndex,
  filters: RankedFilters,
  page: number,
  pageSize = 20
): PagedRankedIndex {
  const upcoming = filters.release === 'upcoming';
  const source = upcoming ? libraryIndex(index.type) : index;
  const filtered = source.items.filter((card) =>
    card.type === index.type &&
    (!upcoming || index === source || !(card.language === 'ja' && card.genres.includes('Animation'))) &&
    matchesRankedFilters(card, filters)
  );
  if (upcoming) filtered.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalItems,
    pageSize,
    facets: filtered.length === source.items.length ? source.facets : buildFacets(filtered),
    basis: index.basis,
    generatedAt: index.generatedAt,
    snapshotDate: index.snapshotDate,
    previousSnapshotDate: index.previousSnapshotDate,
  };
}


