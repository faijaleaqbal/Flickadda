import type { MediaItem, MediaType, SeasonData, TitleDetail } from '../types/nextmax';
import { cleanProviderTitle, isCleanEnglishOverview, isValidProviderPoster } from './metadataSanitize';

export const LIVE_FEED_ROWS_PER_PAGE = 50;

export const LIVE_MOVIE_STATUS = '';
export const MOVIE_REFRESH_INTERVAL = 300_000;
export const MAX_MOVIE_FEED_PAGE = 500;

export interface LiveMoviePage {
  items: MediaItem[];
  page: number;
  totalPages: number;
  /** The feed exposes page counts, not an exact row count. */
  totalItems: number | null;
  checkedAt: string;
}

type ObjectRow = Record<string, unknown>;

function record(input: unknown): ObjectRow | null {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
    ? input as ObjectRow : null;
}

function positiveInt(input: unknown, max: number): number | null {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  if (!/^[1-9]\d*$/.test(String(input))) return null;
  const n = Number(input);
  return Number.isSafeInteger(n) && n <= max ? n : null;
}

export function parseMovieFeedPage(input: unknown): number | null {
  return positiveInt(input, MAX_MOVIE_FEED_PAGE);
}

function posterUrl(input: unknown): string | null {
  if (typeof input !== 'string' || !input.startsWith('https://')) return null;
  return isValidProviderPoster(input) ? input : null;
}

export function normalizeLiveMovie(input: unknown, type: MediaType = 'movie'): MediaItem | null {
  const row = record(input);
  if (!row) return null;
  if (row.type !== undefined && row.type !== type) return null;
  const id = positiveInt(row.tmdb_id, 100_000_000);
  if (!id || typeof row.title !== 'string' || row.adult === true) return null;
  const rawTitle = row.title.trim().slice(0, 200);
  if (!rawTitle) return null;

  const knownYear = positiveInt(row.year, 2199) ?? 0;
  const cleaned = cleanProviderTitle(rawTitle, knownYear || undefined);
  const year = knownYear || cleaned.extractedYear;
  const title = type === 'tv' && year
    ? cleaned.title.replace(
      new RegExp(`\\s+\\((?:(?:TV (?:Mini )?Series|TV Special|Podcast Series) )?\\d{4}(?:\\s*[–-]\\s*\\d{0,4})?\\)$`, 'i'),
      match => match.includes(String(year)) ? '' : match
    ).trim() || cleaned.title
    : cleaned.title;
  const imdbId = typeof row.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id)
    ? row.imdb_id : undefined;
  if (!title) return null;
  const ratingNum = typeof row.imdb_rating === 'string' || typeof row.imdb_rating === 'number'
    ? Number(row.imdb_rating) : NaN;
  return {
    id,
    type,
    title,
    imdbId,
    overview: '',
    tagline: '',
    year,
    releaseDate: '',
    rating: Number.isFinite(ratingNum) && ratingNum > 0 && ratingNum <= 10 ? ratingNum : null,
    voteCount: 0,
    certification: '',
    runtime: null,
    genres: [],
    status: LIVE_MOVIE_STATUS,
    originalLanguage: '',
    posterPath: posterUrl(row.poster),
    backdropPath: null,
    logoPath: null,
    ambientColor: '#7c3aed',
    trailerKey: null,
    shelves: [],
  };
}

export function normalizeLiveMoviePage(
  input: unknown,
  page: number,
  now = new Date(),
  type: MediaType = 'movie',
  select: (item: MediaItem, hasExplicitYear: boolean) => MediaItem | null = item => item,
): LiveMoviePage | null {
  const data = record(input);
  if (!data || !Array.isArray(data.result)) return null;
  const totalPages = positiveInt(data.pages, Number.MAX_SAFE_INTEGER);
  if (!totalPages) return null;
  const byId = new Map<number, MediaItem>();
  for (const row of data.result.slice(0, LIVE_FEED_ROWS_PER_PAGE)) {
    const entry = normalizeLiveMovie(row, type);
    if (!entry || byId.has(entry.id)) continue;
    const selected = select(entry, positiveInt(record(row)?.year, 2199) !== null);
    if (selected) byId.set(entry.id, selected);
  }
  return {
    items: [...byId.values()],
    page,
    totalPages: Math.min(totalPages, MAX_MOVIE_FEED_PAGE),
    totalItems: null,
    checkedAt: now.toISOString(),
  };
}

/** Normalizes an exact typed provider response. Callers still reconcile its identity with their expected title. */
export function normalizeConfirmedLiveMovie(input: unknown, id: number, type: MediaType): MediaItem | null {
  const row = record(input);
  if (!row || row.status_code !== 200 || row.type !== type) return null;
  const item = normalizeLiveMovie(row, type);
  if (!item || item.id !== id) return null;
  const overview = [row.overview, row.synopsis, row.description].find(
    (text): text is string => typeof text === 'string' && isCleanEnglishOverview(text)
  );
  // A title suffix is an identity hint, not a verified release year.
  return { ...item, year: positiveInt(row.year, 2199) ?? 0, overview: overview?.trim() ?? '' };
}

export function normalizeLiveMovieDetail(input: unknown, id: number, type: MediaType = 'movie'): TitleDetail | null {
  const row = record(input);
  const item = normalizeConfirmedLiveMovie(row, id, type);
  if (!row || !item) return null;
  const seasons: SeasonData[] = [];
  if (type === 'tv' && Array.isArray(row.seasons)) {
    for (const raw of row.seasons.slice(0, 200)) {
      const season = record(raw);
      const number = positiveInt(season?.season, 1000);
      const first = positiveInt(season?.first_episode, 100_000);
      const last = positiveInt(season?.last_episode, 100_000);
      const count = positiveInt(season?.episodes, 10000);
      if (!number || !first || !last || !count || last < first) continue;
      // A sparse range only establishes the two endpoints.
      const numbers = last - first + 1 === count
        ? Array.from({ length: count }, (_, i) => first + i)
        : [...new Set([first, last])];
      seasons.push({ seasonNumber: number, name: `Season ${number}`, episodeCount: count, airDate: '',
        episodes: numbers.map(n => ({ id: n, seasonNumber: number, episodeNumber: n,
          name: '', overview: '', airDate: '', runtime: null, stillPath: null })),
      });
    }
  }
  // Honest quality display: the provider's own reported ceiling (e.g. "720p"
  // for titles that never ship 1080p), not an assumption.
  const streamQuality = typeof row.quality === 'string' && /^\d{3,4}p$/i.test(row.quality.trim())
    ? row.quality.trim().toLowerCase()
    : undefined;
  return { ...item, cast: [], directors: [], creators: [], recommendations: [], seasons, collection: null, ...(streamQuality ? { streamQuality } : {}) };
}
