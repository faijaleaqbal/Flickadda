import { EVOLUTION_ID } from './slug';
import type { MediaItem } from '../types/nextmax';
import { isUpcomingItem } from './titleAvailability';
import { countryForItem, countryLabel } from './countries';
import { isPublicGenre } from './genres';
import { isCleanEnglishOverview, isValidProviderPoster } from './metadataSanitize';

// Identity-scoped review list: other titles named Sketch, Marcos or Overkill are unaffected.
export const CATALOGUE_METADATA_REVIEW = [
  { type: 'movie', id: 1874449, imdbId: 'tt45579087', title: 'Sketch' },
  { type: 'movie', id: 1841173, imdbId: 'tt50986427', title: 'Marcos: Another World Is Possible' },
  { type: 'tv', id: 337058, imdbId: 'tt46082558', title: 'Chefs Ahoy' },
  { type: 'tv', id: 345210, imdbId: 'tt52829160', title: 'Overkill: What Happened to Todd Stermer?' },
  { type: 'movie', id: 1860468, imdbId: 'tt43354802', title: 'Alan Jackson: The Last Show' },
  { type: 'movie', id: 1860352, imdbId: 'tt52219324', title: 'Jagun Jagun 2 (War of Warriors)' },
] as const;

const reviewedKeys: ReadonlySet<string> = new Set(CATALOGUE_METADATA_REVIEW.map(({ type, id }) => `${type}:${id}`));
const reviewedImdbIds: ReadonlySet<string> = new Set(CATALOGUE_METADATA_REVIEW.map(({ imdbId }) => imdbId));

type ListingMetadata = Pick<
  MediaItem,
  'type' | 'id' | 'imdbId' | 'posterPath' | 'rating' | 'year' | 'overview' | 'runtime' | 'genres'
> & {
  releaseDate?: string;
  status?: string;
};
export type CatalogueMetadataGap = 'poster' | 'rating' | 'year' | 'overview' | 'runtime' | 'genres';

export function hasCatalogueYear(year: number): boolean {
  return Number.isInteger(year) && year >= 1800 && year <= 2199;
}

export function hasCatalogueRating(rating: number | null): rating is number {
  return rating !== null && Number.isFinite(rating) && rating > 0 && rating <= 10;
}

export function latestMetadataGaps(item: Pick<MediaItem, 'posterPath' | 'rating' | 'year'>): CatalogueMetadataGap[] {
  const missing: CatalogueMetadataGap[] = [];
  if (!isValidProviderPoster(item.posterPath)) missing.push('poster');
  if (!hasCatalogueRating(item.rating)) missing.push('rating');
  if (!hasCatalogueYear(item.year)) missing.push('year');
  return missing;
}

export function catalogueHoldReasons(item: ListingMetadata): CatalogueMetadataGap[] {
  if (!reviewedKeys.has(`${item.type}:${item.id}`) && !(item.imdbId && reviewedImdbIds.has(item.imdbId))) return [];
  const missing = latestMetadataGaps(item);
  if (!isCleanEnglishOverview(item.overview)) missing.push('overview');
  if (item.runtime === null || !Number.isFinite(item.runtime) || item.runtime <= 0) missing.push('runtime');
  if (!item.genres.some(isPublicGenre)) missing.push('genres');
  return missing;
}

/** Public discovery only; direct title and watch lookups must retain their normal identity checks. */
export function isCataloguePublished(item: ListingMetadata): boolean {
  if (catalogueHoldReasons(item).length > 0) return false;
  if (!hasCatalogueYear(item.year)) return false;
  const upcoming = isUpcomingItem({
    releaseDate: item.releaseDate ?? '',
    status: item.status ?? '',
  });
  if (upcoming) {
    return isValidProviderPoster(item.posterPath);
  }
  if (item.type === 'tv' && item.id === EVOLUTION_ID) return true;
  if (!hasCatalogueRating(item.rating)) return false;
  if (!isValidProviderPoster(item.posterPath) && !isCleanEnglishOverview(item.overview) && item.genres.length === 0) {
    return false;
  }
  return true;
}

/**
 * Presentation-only filter model for catalogue pages. It never mutates
 * catalogue metadata — it only narrows the already-loaded items.
 */
export interface CatalogueFilterState {
  genre: string;
  decade: string;
  language: string;
  country: string;
  rating: string;
  runtime: string;
  release: string;
}

export const EMPTY_FILTERS: CatalogueFilterState = {
  genre: '',
  decade: '',
  language: '',
  country: '',
  rating: '',
  runtime: '',
  release: '',
};

export const FILTER_PARAM_KEYS = [
  'genre',
  'decade',
  'language',
  'country',
  'rating',
  'runtime',
  'release',
] as const;

export type FilterParamKey = (typeof FILTER_PARAM_KEYS)[number];

type ParamSource =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParam(source: ParamSource, key: string): string {
  if (source instanceof URLSearchParams) return source.get(key) ?? '';
  const raw = source[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value : '';
}

function clean(value: string, maxLength = 40): string {
  return value.trim().slice(0, maxLength);
}

function normalizeDecade(value: string): string {
  return /^((?:18|19|20|21)\d0)s?$/i.exec(value)?.[1] ?? value;
}

export function parseFilters(source: ParamSource): CatalogueFilterState {
  return {
    genre: clean(readParam(source, 'genre')),
    decade: normalizeDecade(clean(readParam(source, 'decade'), 8)),
    language: clean(readParam(source, 'language'), 8),
    country: clean(readParam(source, 'country'), 8),
    rating: clean(readParam(source, 'rating'), 4),
    runtime: clean(readParam(source, 'runtime'), 12),
    release: clean(readParam(source, 'release'), 12),
  };
}

export function hasActiveFilters(filters: CatalogueFilterState): boolean {
  return FILTER_PARAM_KEYS.some((key) => Boolean(filters[key]));
}

export function activeFilterCount(filters: CatalogueFilterState): number {
  return FILTER_PARAM_KEYS.filter((key) => Boolean(filters[key])).length;
}

export const RUNTIME_BUCKETS = [
  { value: 'short', label: 'Under 90 min', min: 0, max: 90 },
  { value: 'standard', label: '90–150 min', min: 90, max: 150 },
  { value: 'long', label: 'Over 150 min', min: 150, max: Number.MAX_SAFE_INTEGER },
] as const;

export const TV_RUNTIME_BUCKETS = [
  { value: 'under-30', label: 'Under 30 min', min: 0, max: 29 },
  { value: '30-60', label: '30–60 min', min: 30, max: 60 },
  { value: 'over-60', label: 'Over 60 min', min: 61, max: Number.MAX_SAFE_INTEGER },
] as const;

const ALL_RUNTIME_BUCKETS = [...RUNTIME_BUCKETS, ...TV_RUNTIME_BUCKETS] as const;

export const RELEASE_OPTIONS = [
  { value: 'released', label: 'Released' },
  { value: 'upcoming', label: 'Upcoming' },
] as const;

export const CATALOGUE_DECADES = [
  '2020',
  '2010',
  '2000',
  '1990',
  '1980',
  '1970',
  '1960',
  '1950',
  '1940',
  '1930',
  '1920',
] as const;

export const DECADE_OPTIONS = CATALOGUE_DECADES.map((value) => ({
  value,
  label: `${value}s`,
}));

export const RATING_OPTIONS = [
  { value: '9', label: '9.0+' },
  { value: '8', label: '8.0+' },
  { value: '7', label: '7.0+' },
  { value: '6', label: '6.0+' },
] as const;

/** ISO-ish language codes used by the catalogue, with readable labels. */
export const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ja: 'Japanese',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  kn: 'Kannada',
  bn: 'Bengali',
  mr: 'Marathi',
  pa: 'Punjabi',
  ur: 'Urdu',
  ko: 'Korean',
  de: 'German',
  fr: 'French',
  es: 'Spanish',
  it: 'Italian',
  zh: 'Chinese',
  pt: 'Portuguese',
  ru: 'Russian',
  ar: 'Arabic',
  tr: 'Turkish',
  fa: 'Persian',
  he: 'Hebrew',
  yo: 'Yoruba',
  ig: 'Igbo',
  ha: 'Hausa',
  sw: 'Swahili',
  af: 'Afrikaans',
  zu: 'Zulu',
  am: 'Amharic',
  id: 'Indonesian',
  ms: 'Malay',
  fil: 'Filipino',
  tl: 'Filipino',
  th: 'Thai',
  vi: 'Vietnamese',
  nl: 'Dutch',
  pl: 'Polish',
  sv: 'Swedish',
  da: 'Danish',
  no: 'Norwegian',
  nb: 'Norwegian',
  fi: 'Finnish',
  is: 'Icelandic',
  hu: 'Hungarian',
  el: 'Greek',
  ro: 'Romanian',
  bg: 'Bulgarian',
  cs: 'Czech',
  sk: 'Slovak',
  sl: 'Slovenian',
  hr: 'Croatian',
  sr: 'Serbian',
  uk: 'Ukrainian',
  lt: 'Lithuanian',
  lv: 'Latvian',
  et: 'Estonian',
  ca: 'Catalan',
  eu: 'Basque',
  gl: 'Galician',
  ka: 'Georgian',
  hy: 'Armenian',
  az: 'Azerbaijani',
  kk: 'Kazakh',
  ky: 'Kyrgyz',
  uz: 'Uzbek',
  mn: 'Mongolian',
  ne: 'Nepali',
  si: 'Sinhala',
  my: 'Burmese',
  km: 'Khmer',
  lo: 'Lao',
  ps: 'Pashto',
  so: 'Somali',
};

const languageNames = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });

export function languageLabel(code: string): string {
  if (code.toLowerCase() === 'cn') return 'Cantonese';
  if (!/^[a-z]{2,3}$/i.test(code)) return code.toUpperCase();
  return LANGUAGE_LABELS[code.toLowerCase()] ?? languageNames.of(code) ?? code.toUpperCase();
}

export function facetKey(field: 'genre' | 'language' | 'country', value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const label = field === 'language' ? languageLabel(trimmed) : field === 'country' ? countryLabel(trimmed) : trimmed;
  return label.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
}

export function tallyFacet<T>(items: readonly T[], field: 'genre' | 'language' | 'country',
  getValues: (item: T) => readonly string[]) {
  const counts = new Map<string, { value: string; count: number }>();
  const keys = new Map<string, string>();
  for (const item of items) {
    const seen = new Set<string>();
    for (const raw of getValues(item)) {
      const value = raw.trim();
      if (!value) continue;
      const key = keys.get(value) ?? facetKey(field, value);
      keys.set(value, key);
      if (seen.has(key)) continue;
      seen.add(key);
      const found = counts.get(key);
      if (found) found.count++;
      else counts.set(key, { value, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function decadeLabel(decade: string): string {
  const normalized = normalizeDecade(decade);
  return /^\d{4}$/.test(normalized) ? `${normalized}s` : decade;
}

export function matchesFilters(
  item: MediaItem,
  filters: CatalogueFilterState,
  today?: string
): boolean {
  if (filters.genre) {
    const genre = facetKey('genre', filters.genre);
    if (!item.genres.some((entry) => facetKey('genre', entry) === genre)) return false;
  }

  if (filters.decade) {
    const decade = Number(normalizeDecade(filters.decade));
    if (!hasCatalogueYear(decade) || decade % 10 !== 0) return false;
    if (!hasCatalogueYear(item.year) || item.year < decade || item.year > decade + 9) return false;
  }

  if (filters.language) {
    if (facetKey('language', item.originalLanguage || '') !== facetKey('language', filters.language)) {
      return false;
    }
  }

  if (filters.country) {
    if (facetKey('country', countryForItem(item) || '') !== facetKey('country', filters.country)) {
      return false;
    }
  }

  if (filters.rating) {
    const minimum = Number(filters.rating);
    if (!Number.isFinite(minimum)) return false;
    if (item.rating === null || item.rating < minimum) return false;
  }

  if (filters.runtime) {
    const bucket = ALL_RUNTIME_BUCKETS.find((entry) => entry.value === filters.runtime);
    if (!bucket) return false;
    if (isUpcomingItem(item, today)) return false;
    if (item.runtime === null || item.runtime <= 0) return false;
    if (bucket.value === 'short' && item.runtime > 90) return false;
    if (bucket.value === 'standard' && (item.runtime < 90 || item.runtime > 150)) return false;
    if (bucket.value === 'long' && item.runtime <= 150) return false;
    if (bucket.value === 'under-30' && item.runtime >= 30) return false;
    if (bucket.value === '30-60' && (item.runtime < 30 || item.runtime > 60)) return false;
    if (bucket.value === 'over-60' && item.runtime <= 60) return false;
  }

  if (filters.release) {
    const upcoming = isUpcomingItem(item, today);
    if (filters.release === 'upcoming' && !upcoming) return false;
    if (filters.release === 'released' && upcoming) return false;
  }

  return true;
}

export function filterItems(
  items: MediaItem[],
  filters: CatalogueFilterState,
  today?: string
): MediaItem[] {
  const published = items.filter(isCataloguePublished);
  if (!hasActiveFilters(filters)) return published;
  const resolvedToday = filters.release ? (today ?? new Date().toISOString().slice(0, 10)) : today;
  return published.filter((item) => matchesFilters(item, filters, resolvedToday));
}

export interface PaginatedItems<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
}

export function paginate<T>(items: T[], page: number, pageSize: number): PaginatedItems<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page: safePage,
    totalPages,
    totalItems,
    pageSize: safeSize,
  };
}

export interface CountryOption {
  code: string;
  label: string;
  count: number;
}

export interface FilterOptions {
  genres: string[];
  decades: string[];
  languages: string[];
  countries: string[];
  countryOptions: CountryOption[];
  countryCounts: Record<string, number>;
  hasCountryData: boolean;
}

export function collectFilterOptions(items: MediaItem[], publishedOnly = true): FilterOptions {
  const decades = new Set<string>();
  const published = publishedOnly ? items.filter(isCataloguePublished) : items;
  for (const item of published) {
    if (hasCatalogueYear(item.year)) decades.add(String(Math.floor(item.year / 10) * 10));
  }
  const genres = tallyFacet(published, 'genre', (item) => item.genres.filter(isPublicGenre));
  const languages = tallyFacet(published, 'language', (item) => [item.originalLanguage?.toLowerCase() || '']);
  const countries = tallyFacet(published, 'country', (item) => [countryForItem(item) || '']);
  // The historical ladder is always offered, even when a decade has no titles
  // yet: an empty decade is honest, a missing option looks like a broken filter.
  for (const decade of CATALOGUE_DECADES) decades.add(decade);

  const countryOptions: CountryOption[] = countries
    .map(({ value: code, count }) => ({ code, label: countryLabel(code), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const countryCounts: Record<string, number> = {};
  for (const option of countryOptions) {
    countryCounts[option.code] = option.count;
  }

  return {
    genres: genres.map(({ value }) => value).sort((a, b) => a.localeCompare(b)),
    decades: [...decades].sort((a, b) => Number(b) - Number(a)),
    languages: languages.map(({ value }) => value).sort(
      (a, b) => languageLabel(a).localeCompare(languageLabel(b))
    ),
    countries: countryOptions.map((option) => option.code),
    countryOptions,
    countryCounts,
    hasCountryData: countryOptions.length > 0,
  };
}

export function buildQueryString(
  filters: CatalogueFilterState,
  page: number,
  defaultPage = 1
): string {
  const params = new URLSearchParams();
  for (const key of FILTER_PARAM_KEYS) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (page > defaultPage) params.set('page', String(page));
  return params.toString();
}

export function buildCatalogueHref(
  basePath: string,
  filters: CatalogueFilterState,
  page = 1,
  defaultPage = 1,
  extra: Record<string, string> = {}
): string {
  const params = new URLSearchParams();
  for (const key of FILTER_PARAM_KEYS) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  if (page > defaultPage) params.set('page', String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
