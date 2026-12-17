import { libraryCard } from './rankedIndexes.server';
import { EVOLUTION_ID } from './slug';
import { cache } from 'react';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getMediaItem, getTitleDetail } from '@/data/catalog';
import type { EpisodeItem, MediaItem, MediaType, SeasonData, TitleDetail } from '@/types/nextmax';
import { hasKnownIdentityConflict, officialDisplayTitle, sameCatalogueIdentity } from './catalogueIdentity';
import {
  catalogueHoldReasons,
  hasCatalogueRating,
  hasCatalogueYear,
  isCataloguePublished,
  latestMetadataGaps,
  type CatalogueMetadataGap,
} from './catalogueFilters';
import { canonicalGenreList } from './genres';
import {
  MOVIE_REFRESH_INTERVAL,
  normalizeConfirmedLiveMovie,
  normalizeLiveMovie,
  normalizeLiveMovieDetail,
  normalizeLiveMoviePage,
  parseMovieFeedPage,
  type LiveMoviePage,
} from './liveMovies';
import {
  decodeHtmlEntities,
  hasRealEpisodeMetadata,
  isCleanEnglishOverview,
  isValidProviderPoster,
  normalizeMediaStatus,
  parseRuntimeMinutes,
} from './metadataSanitize';
import {
  cleanCastName,
  dedupeCastMembers,
  prefetchTmdbCastProfiles,
  withTmdbCastProfiles,
} from './castProfiles.server';
import { libraryRecommendations } from './libraryRecommendations.server';
import { verifiedTrailerKey } from '@/data/trailers';
import { BoundedTtlCache } from './serverCache';
import { withTmdbVotes, withTmdbVotesAll } from './tmdbVotes.server';
import { isUpcomingItem, withCanonicalDisplayMetadata } from './titleAvailability';

const origin = 'https://vidsrc.sh';
const MAX_JSON_BYTES = 2_000_000;
const MAX_INDEX_BYTES = 5_000_000;
const UPSTREAM_TIMEOUT_MS = 5000;
const SYNOPSIS_TIMEOUT_MS = 3000;
const SEARCH_BUDGET_MS = 3500;
const SEARCH_INFO_TIMEOUT_MS = 1800;
const LATEST_INFO_TIMEOUT_MS = 2500;
const LATEST_INFO_CONCURRENCY = 12;
const LATEST_LIBRARY_PAGE_SIZE = 10;
const LATEST_LIBRARY_MAX_FEED_PAGES = 5;
// A failed upstream call is remembered this long so an outage costs one
// timeout instead of one timeout per visitor.
const NEGATIVE_TTL_MS = 30_000;
const LIBRARY_CARD_CONCURRENCY = 8;

export interface HeldLatestTitle {
  type: MediaType;
  id: number;
  title: string;
  reasons: Array<CatalogueMetadataGap | 'identity-conflict' | 'identity-unverified' | 'info-unavailable' | 'upcoming'>;
}

interface LatestPageReview {
  page: LiveMoviePage;
  held: HeldLatestTitle[];
}

const jsonCache = new BoundedTtlCache<Record<string, unknown>>({
  maxSize: 500,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});
const latestPageCache = new BoundedTtlCache<LatestPageReview>({
  maxSize: 100,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});
const detailCache = new BoundedTtlCache<TitleDetail>({
  maxSize: 300,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});
const indexCache = new BoundedTtlCache<number[]>({
  maxSize: 4,
  defaultTtlMs: 6 * 3600_000,
});
const providerSearchCache = new BoundedTtlCache<MediaItem[]>({
  maxSize: 200,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});

async function requestJson(url: string, timeoutMs: number, fresh = false) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: 300 } }),
    });
    if (fresh && (response.status === 404 || response.status === 410)) {
      return { status_code: response.status };
    }
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      return null;
    }
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BYTES) return null;
    const raw = await response.text();
    if (raw.length > MAX_JSON_BYTES) return null;
    const value: unknown = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function fetchJson(
  url: string,
  timeoutMs = UPSTREAM_TIMEOUT_MS,
  ttlMs = MOVIE_REFRESH_INTERVAL
): Promise<Record<string, unknown> | null> {
  return jsonCache.getOrLoad(url, () => requestJson(url, timeoutMs), ttlMs, NEGATIVE_TTL_MS);
}

/**
 * Cinemeta sits behind an edge that intermittently 307s between
 * v3-cinemeta.strem.io and cinemeta-live.strem.io, so these requests follow
 * redirects while still validating that the body is JSON.
 */
async function fetchCinemeta(
  url: string,
  timeoutMs = SYNOPSIS_TIMEOUT_MS
): Promise<Record<string, unknown> | null> {
  return jsonCache.getOrLoad(`cinemeta:${url}`, async () => {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        next: { revalidate: 300 },
      });
      if (!response.ok) return null;
      if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) return null;
      const raw = await response.text();
      if (raw.length > MAX_JSON_BYTES) return null;
      const value: unknown = JSON.parse(raw);
      return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }, MOVIE_REFRESH_INTERVAL, 60_000);
}

const fetchInfo = cache((type: MediaType, id: number, timeoutMs = UPSTREAM_TIMEOUT_MS) =>
  fetchJson(origin + `/info/${type}/${id}.json`, timeoutMs));

function consistentProviderItem(item: MediaItem, local = getMediaItem(item.type, item.id)) {
  return !hasKnownIdentityConflict(item) && (!local || sameCatalogueIdentity(local, item));
}

/**
 * Fills the gaps the provider leaves (it ships no synopsis, genres, runtime or
 * rating) using the Cinemeta record for the same IMDb id. Identity is verified
 * by TMDB id, so a mismatched Cinemeta entry is ignored rather than merged.
 */
async function enrichFromCinemeta(item: MediaItem, type: MediaType, timeoutMs: number): Promise<MediaItem> {
  if (!item.imdbId || !/^tt\d{5,12}$/.test(item.imdbId)) return item;
  const kind = type === 'movie' ? 'movie' : 'series';
  const data = await fetchCinemeta(
    `https://v3-cinemeta.strem.io/meta/${kind}/${item.imdbId}.json`,
    timeoutMs
  );
  const meta = data?.meta;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return item;
  const moviedbId = (meta as Record<string, unknown>).moviedb_id;
  if (moviedbId !== undefined && moviedbId !== null && Number(moviedbId) !== item.id) return item;

  const record = meta as Record<string, unknown>;
  const next: MediaItem = { ...item };
  const description = typeof record.description === 'string' ? record.description.trim() : '';
  if (!next.overview && description && isCleanEnglishOverview(description)) {
    next.overview = description;
  }
  if (next.genres.length === 0) {
    const rawGenres = Array.isArray(record.genres) ? record.genres : Array.isArray(record.genre) ? record.genre : [];
    next.genres = canonicalGenreList(rawGenres.filter((g): g is string => typeof g === 'string'));
  }
  if (next.runtime === null) next.runtime = parseRuntimeMinutes(record.runtime);
  if (next.rating === null) {
    const rating = Number(record.imdbRating);
    if (Number.isFinite(rating) && rating > 0) next.rating = rating;
  }
  return next;
}

function mergeCardMetadata<T extends MediaItem>(local: T, live: MediaItem): T {
  return {
    ...local,
    imdbId: live.imdbId ?? local.imdbId,
    year: hasCatalogueYear(local.year) ? local.year : live.year,
    rating: hasCatalogueRating(local.rating) ? local.rating : live.rating,
    // A poster may only come from the record whose title we display. When the
    // curated row no longer matches the live identity, its artwork can belong
    // to a different title, so the provider's poster for this exact id wins.
    posterPath:
      isValidProviderPoster(local.posterPath) && sameCatalogueIdentity(local, live)
        ? local.posterPath
        : live.posterPath,
    overview: isCleanEnglishOverview(local.overview) ? local.overview : live.overview,
  };
}

function displayProviderCard(item: MediaItem, local = getMediaItem(item.type, item.id)): MediaItem {
  const card = local ? mergeCardMetadata(local, item) : { ...item, title: officialDisplayTitle(item) };
  return withCanonicalDisplayMetadata(card);
}

function mergeTitle(local: TitleDetail | undefined, live: TitleDetail): TitleDetail {
  const detail = local ? mergeCardMetadata(local, live) : { ...live, title: officialDisplayTitle(live) };
  detail.streamQuality = live.streamQuality;
  detail.backdropPath = detail.backdropPath || live.backdropPath;
  if (local && live.seasons.length > 0) {
    const localIsReal = local.seasons.some((season) => hasRealEpisodeMetadata(season.episodes));
    if (!localIsReal || detail.seasons.length === 0) {
      detail.seasons = live.seasons;
    } else {
      // Local seasons win: they carry the real episode names and runtimes. Any
      // season the provider knows about but the catalogue does not is appended
      // so the stated counts, the season tabs and the episode lists agree.
      const known = new Set(detail.seasons.map((season) => season.seasonNumber));
      const extra = live.seasons.filter((season) => !known.has(season.seasonNumber));
      if (extra.length > 0) {
        detail.seasons = [...detail.seasons, ...extra].sort(
          (a, b) => a.seasonNumber - b.seasonNumber
        );
      }
    }
  }
  if (detail.seasons.length > 0) {
    detail.numberOfSeasons = detail.seasons.length;
    detail.numberOfEpisodes = detail.seasons.reduce(
      (sum, season) => sum + season.episodes.length,
      0
    );
  }
  return withCanonicalDisplayMetadata(detail);
}

const WATCH_INFO_TTL_MS = 45_000;
const watchInfoCache = new BoundedTtlCache<Record<string, unknown>>({
  maxSize: 500,
  defaultTtlMs: WATCH_INFO_TTL_MS,
});
const availableWatchTitles = new BoundedTtlCache<TitleDetail>({
  maxSize: 500,
  defaultTtlMs: 2 * 60_000,
});
const watchEpisodeRuntimes = new BoundedTtlCache<number>({
  maxSize: 500,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});

export async function resolveWatchEpisodeRuntime(id: number, season: number, episode: number) {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!apiKey) return null;
  return watchEpisodeRuntimes.getOrLoad(`${id}:${season}:${episode}`, async () => {
    const url = new URL(`https://api.themoviedb.org/3/tv/${id}/season/${season}/episode/${episode}`);
    url.searchParams.set('api_key', apiKey);
    const item = await requestJson(url.toString(), 2500, true);
    return item?.season_number === season && item?.episode_number === episode ? parseRuntimeMinutes(item.runtime) : null;
  }, MOVIE_REFRESH_INTERVAL, NEGATIVE_TTL_MS);
}

// Keep an independent, short cache for stream identity checks. Catalogue
// metadata can tolerate longer staleness than the decision to embed a stream.
export const resolveWatchTitle = cache(async (type: MediaType, id: number) => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  const local = getTitleDetail(type, id);
  const memoKey = `${type}:${id}`;
  const row = await watchInfoCache.getOrLoad(
    memoKey,
    () => requestJson(origin + `/info/${type}/${id}.json`, UPSTREAM_TIMEOUT_MS, true),
  );
  const live = normalizeLiveMovieDetail(row, id, type);
  if (!live || !consistentProviderItem(live, local)) {
    // A failed request can reuse recent confirmation. An explicit conflicting
    // identity or an unavailable response must never re-enable a stale source.
    const previous = row === null ? availableWatchTitles.get(memoKey) : undefined;
    if (previous) return { detail: previous, available: true };
    const cached = detailCache.get(`${type}:${id}:1`) ?? detailCache.get(`${type}:${id}:0`);
    const detail = local ?? cached;
    availableWatchTitles.delete(memoKey);
    if (detail) return { detail, available: false };
    return row === null ? { detail: null, available: false } : null;
  }
  const detail = mergeTitle(local, live);
  const available = type === 'movie' || live.seasons.length > 0;
  if (available) availableWatchTitles.set(memoKey, detail);
  else availableWatchTitles.delete(memoKey);
  return { detail, available };
});

function latestHoldReasons(item: MediaItem): HeldLatestTitle['reasons'] {
  const reasons: HeldLatestTitle['reasons'] = [...new Set([...latestMetadataGaps(item), ...catalogueHoldReasons(item)])];
  if (isUpcomingItem(item)) reasons.push('upcoming');
  return reasons;
}

/** Report and runtime use the same publication decisions. Held titles never enter the API response. */
export async function reviewLatestPage(page: number, type: MediaType = 'movie'): Promise<LatestPageReview | null> {
  if (!parseMovieFeedPage(page)) return null;
  return latestPageCache.getOrLoad(`${type}:${page}`, async () => {
    const feedPath = type === 'movie' ? 'movies' : 'tvshows';
    const data = await fetchJson(origin + `/${feedPath}/latest/page-${page}.json`);
    const held: HeldLatestTitle[] = [];
    const explicitYears = new Set<number>();
    const feed = normalizeLiveMoviePage(data, page, new Date(), type, (entry, hasExplicitYear) => {
      if (!consistentProviderItem(entry)) {
        held.push({ type, id: entry.id, title: entry.title, reasons: ['identity-conflict'] });
        return null;
      }
      if (hasExplicitYear) explicitYears.add(entry.id);
      return entry;
    });
    if (!feed) return null;

    async function publish(entry: MediaItem): Promise<MediaItem | null> {
      const local = getMediaItem(type, entry.id);
      const card = displayProviderCard(explicitYears.has(entry.id) ? entry : { ...entry, year: 0 }, local);
      const gaps = latestHoldReasons(card);
      if (!gaps.length) return card;
      const hold = (reasons: HeldLatestTitle['reasons']) => {
        held.push({ type, id: entry.id, title: card.title, reasons });
        return null;
      };
      if (gaps.includes('upcoming')) return hold(gaps);

      const row = await fetchInfo(type, entry.id, LATEST_INFO_TIMEOUT_MS);
      if (!row) return hold([...gaps, 'info-unavailable']);
      const info = normalizeConfirmedLiveMovie(row, entry.id, type);
      if (!info) return hold([...gaps, 'identity-unverified']);
      if (!consistentProviderItem(info, local) || !sameCatalogueIdentity(entry, info)) {
        return hold([...gaps, 'identity-conflict']);
      }

      const enriched = displayProviderCard({
        ...info,
        year: hasCatalogueYear(info.year) ? info.year : explicitYears.has(entry.id) ? entry.year : 0,
        rating: info.rating ?? entry.rating,
        posterPath: info.posterPath ?? entry.posterPath,
      }, local);
      const remaining = latestHoldReasons(enriched);
      return remaining.length ? hold(remaining) : enriched;
    }

    const items: MediaItem[] = [];
    for (let i = 0; i < feed.items.length; i += LATEST_INFO_CONCURRENCY) {
      const cards = await Promise.all(feed.items.slice(i, i + LATEST_INFO_CONCURRENCY).map(publish));
      items.push(...cards.filter((item): item is MediaItem => item !== null));
    }
    // A rejected duplicate is not held if a later, identity-correct row could be published.
    const published = new Set(items.map(({ id }) => id));
    return {
      page: { ...feed, items },
      held: held.filter(({ id }) => !published.has(id)).sort((a, b) => a.id - b.id),
    };
  });
}

export async function loadLatestMovies(page: number, type: MediaType = 'movie'): Promise<LiveMoviePage | null> {
  return (await reviewLatestPage(page, type))?.page ?? null;
}

async function loadCard(type: MediaType, id: number) {
  const row = await fetchInfo(type, id);
  const item = normalizeConfirmedLiveMovie(row, id, type);
  if (!item || !consistentProviderItem(item)) return null;
  const card = displayProviderCard(item);
  return isCataloguePublished(card) && latestHoldReasons(card).filter((r) => r !== 'upcoming').length === 0
    ? card
    : null;
}

export async function resolveTitleCard(type: MediaType, id: number) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  return resolveTitleDetail(type, id, false);
}

export async function loadLatestLibrary(type: MediaType, page: number) {
  if (!Number.isSafeInteger(page) || page < 1) return null;
  const startFeedPage = Math.ceil(page / 5);
  const firstFeed = await loadLatestMovies(startFeedPage, type);
  if (!firstFeed) return null;
  const offset = ((page - 1) % 5) * LATEST_LIBRARY_PAGE_SIZE;
  const collected = [...firstFeed.items];
  const seenIds = new Set(collected.map((item) => item.id));
  let nextFeedPage = startFeedPage + 1;
  let scannedPages = 1;
  while (
    collected.length < offset + LATEST_LIBRARY_PAGE_SIZE &&
    nextFeedPage <= firstFeed.totalPages &&
    scannedPages < LATEST_LIBRARY_MAX_FEED_PAGES
  ) {
    const extra = await loadLatestMovies(nextFeedPage, type);
    if (!extra) break;
    for (const item of extra.items) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        collected.push(item);
      }
    }
    nextFeedPage += 1;
    scannedPages += 1;
  }
  const items = collected.slice(offset, offset + LATEST_LIBRARY_PAGE_SIZE);
  const lastPage = startFeedPage >= firstFeed.totalPages;
  const totalPages = lastPage
    ? (firstFeed.totalPages - 1) * 5 + Math.max(1, Math.ceil(collected.length / LATEST_LIBRARY_PAGE_SIZE))
    : firstFeed.totalPages * 5;
  return { ...firstFeed, items, page, totalPages };
}

// The bundled provider ID lists from 2026-12-10 cover a cold start during an upstream outage.
async function loadIndexIds(type: MediaType): Promise<number[]> {
  const cached = await indexCache.getOrLoad(type, async () => {
    let body: string | null = null;
    try {
      const response = await fetch(origin + `/ids/${type}_tmdb.txt`, {
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
        next: { revalidate: 86400 },
      });
      const contentLength = Number(response.headers.get('content-length'));
      if (response.ok && (!Number.isFinite(contentLength) || contentLength <= MAX_INDEX_BYTES)) {
        const text = (await response.text()).trim();
        if (text.length > 0 && text.length <= MAX_INDEX_BYTES) {
          const tokens = text.split(/\s+/);
          if (tokens.every((id) => /^[1-9]\d{0,7}$/.test(id))) {
            body = text;
          }
        }
      }
    } catch {
      // Every card from the snapshot still goes through the provider's title lookup.
    }
    if (!body) {
      body = await readFile(path.join(process.cwd(), 'src/data/provider-index', type + '.txt'), 'utf8');
    }
    const seen = new Set<number>();
    const ids: number[] = [];
    for (const token of body.trim().split(/\s+/)) {
      const id = Number(token);
      if (Number.isSafeInteger(id) && id > 0 && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  });
  return cached ?? [];
}

export async function loadFullLibrary(type: MediaType, page: number): Promise<LiveMoviePage | null> {
  if (!Number.isSafeInteger(page) || page < 1) return null;
  try {
    const ids = await loadIndexIds(type);
    const pageSize = 20;
    const selection = ids.slice((page - 1) * pageSize, page * pageSize);
    // A bounded worker pool instead of 20 simultaneous cold fetches: the old
    // all-at-once burst stalled the event loop's upstream queue on cold caches
    // and showed up as slow pages and proxy 502s.
    const rows: (MediaItem | null)[] = new Array(selection.length).fill(null);
    let cursor = 0;
    const worker = async () => {
      while (cursor < selection.length) {
        const index = cursor;
        cursor += 1;
        rows[index] = await loadCard(type, selection[index]);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(LIBRARY_CARD_CONCURRENCY, selection.length) }, worker)
    );
    const items = rows.filter((item): item is MediaItem => item !== null);
    if (selection.length && !items.length) return null;
    return {
      items,
      page,
      totalPages: Math.max(1, Math.ceil(ids.length / pageSize)),
      totalItems: ids.length,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function buildSeasonsFromCinemetaVideos(
  videos: unknown[],
  existingSeasons: SeasonData[]
): SeasonData[] {
  const bySeason = new Map<number, EpisodeItem[]>();
  for (const raw of videos) {
    if (!raw || typeof raw !== 'object') continue;
    const v = raw as Record<string, unknown>;
    const season = typeof v.season === 'number' ? v.season : Number(v.season);
    const episode = typeof v.number === 'number' ? v.number : typeof v.episode === 'number' ? v.episode : Number(v.number ?? v.episode);
    if (!Number.isSafeInteger(season) || season < 1 || !Number.isSafeInteger(episode) || episode < 1) continue;
    const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim() : typeof v.title === 'string' && v.title.trim() ? v.title.trim() : '';
    const rawDate = typeof v.firstAired === 'string' ? v.firstAired : typeof v.released === 'string' ? v.released : '';
    const airDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : '';
    const rawOverview = typeof v.overview === 'string' ? v.overview : typeof v.description === 'string' ? v.description : '';
    const overview = isCleanEnglishOverview(rawOverview) ? rawOverview.trim() : '';
    const thumb = typeof v.thumbnail === 'string' && /^https:\/\//.test(v.thumbnail) ? v.thumbnail : null;
    const list = bySeason.get(season) ?? [];
    if (!list.some((ep) => ep.episodeNumber === episode)) {
      list.push({
        id: season * 10000 + episode,
        seasonNumber: season,
        episodeNumber: episode,
        name,
        overview,
        airDate,
        runtime: parseRuntimeMinutes(v.runtime),
        stillPath: thumb,
      });
      bySeason.set(season, list);
    }
  }
  if (bySeason.size === 0) return existingSeasons;
  const existingMap = new Map(existingSeasons.map((s) => [s.seasonNumber, s]));
  for (const [seasonNum, existing] of existingMap) {
    if (!bySeason.has(seasonNum) && hasRealEpisodeMetadata(existing.episodes)) {
      bySeason.set(seasonNum, existing.episodes);
    }
  }
  return [...bySeason.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([seasonNumber, episodes]) => {
      const sorted = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
      const saved = existingMap.get(seasonNumber);
      return {
        seasonNumber,
        name: saved?.name || `Season ${seasonNumber}`,
        episodeCount: sorted.length,
        airDate: sorted[0]?.airDate || saved?.airDate || '',
        episodes: sorted,
      };
    });
}

function applyCinemetaMetadata(
  detail: TitleDetail,
  meta: Record<string, unknown>,
  type: MediaType
): void {
  const upcoming = isUpcomingItem(detail);
  if (!detail.backdropPath && typeof meta.background === 'string') {
    const match = /^https:\/\/images\.metahub\.space\/background\/(?:medium|large)\/(tt\d{5,12})\/img$/.exec(meta.background);
    if (match?.[1] === detail.imdbId) detail.backdropPath = meta.background;
  }
  const desc = typeof meta.description === 'string' ? meta.description.trim() : '';
  if (desc && isCleanEnglishOverview(desc) && (!detail.overview || !isCleanEnglishOverview(detail.overview))) {
    detail.overview = desc;
  }
  if (detail.genres.length === 0) {
    const rawGenres = Array.isArray(meta.genres) ? meta.genres : Array.isArray(meta.genre) ? meta.genre : [];
    const normalized = canonicalGenreList(rawGenres.filter((g): g is string => typeof g === 'string'));
    detail.genres = normalized;
  }
  if (detail.runtime === null && !upcoming) {
    detail.runtime = parseRuntimeMinutes(meta.runtime);
  }
  if (type === 'tv' && !detail.status && typeof meta.status === 'string') {
    detail.status = normalizeMediaStatus(meta.status, 'tv', upcoming);
  }
  if (detail.cast.length === 0 && Array.isArray(meta.cast)) {
    const seenNames = new Set<string>();
    detail.cast = meta.cast
      .filter((name): name is string => typeof name === 'string')
      .map((name) => cleanCastName(name))
      .filter((name) => {
        if (!name) return false;
        const norm = name.toLowerCase();
        if (seenNames.has(norm)) return false;
        seenNames.add(norm);
        return true;
      })
      .slice(0, 12)
      .map((name, idx) => ({ id: idx + 1, name, character: '', profilePath: null }));
  }
  if (detail.directors.length === 0 && Array.isArray(meta.director)) {
    detail.directors = meta.director
      .filter((name): name is string => typeof name === 'string')
      .map((name) => decodeHtmlEntities(name).replace(/\s+/g, ' ').trim())
      .filter((name) => name.length > 0)
      .slice(0, 4);
  }
  if (type === 'tv' && Array.isArray(meta.videos) && meta.videos.length > 0) {
    const mergedSeasons = buildSeasonsFromCinemetaVideos(meta.videos, detail.seasons);
    if (mergedSeasons.length > 0 && !hasRealEpisodeMetadata(detail.seasons.flatMap((s) => s.episodes))) {
      detail.seasons = mergedSeasons;
      detail.numberOfSeasons = mergedSeasons.length;
      detail.numberOfEpisodes = mergedSeasons.reduce((sum, s) => sum + s.episodes.length, 0);
    }
  }
}

export const resolveTitleDetail = cache(async (type: MediaType, id: number, includeSynopsis = true) => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  const local = getTitleDetail(type, id);
  if (local && type === 'tv' && id === EVOLUTION_ID) {
    const series = await fetchInfo('tv', 4057);
    const original = normalizeLiveMovieDetail(series, 4057, 'tv');
    const seasons = original?.seasons.filter((season) => season.seasonNumber >= 16) ?? [];
    // TMDB lists Evolution under Criminal Minds season 16 onward. It has no independent series score.
    return withTmdbCastProfiles({ ...local, seasons, sourceUnavailable: !seasons.length });
  }
  const result = await detailCache.getOrLoad(`${type}:${id}:${includeSynopsis ? '1' : '0'}`, async () => {
    const castProfiles = !local || local.cast.some((member) => !member.profilePath)
      ? prefetchTmdbCastProfiles(type, id)
      : undefined;
    const row = await fetchInfo(type, id);
    const live = normalizeLiveMovieDetail(row, id, type);
    if (!live || !row || !consistentProviderItem(live, local)) return null;
    const detail = mergeTitle(local, live);
    if (includeSynopsis && typeof row.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id)) {
      const kind = type === 'movie' ? 'movie' : 'series';
      // Cinemeta moved to this host and the old v3 host now 307-redirects,
      // which the no-redirect fetch below treats as a hard failure.
      const data = await fetchCinemeta(`https://v3-cinemeta.strem.io/meta/${kind}/${row.imdb_id}.json`);
      const meta = data?.meta;
      if (
        meta &&
        typeof meta === 'object' &&
        !Array.isArray(meta) &&
        'imdb_id' in meta &&
        meta.imdb_id === row.imdb_id &&
        'type' in meta &&
        meta.type === kind &&
        (!('moviedb_id' in meta) || Number(meta.moviedb_id) === id)
      ) {
        applyCinemetaMetadata(detail, meta as Record<string, unknown>, type);
      }
    }
    return withTmdbCastProfiles(withCanonicalDisplayMetadata(detail), castProfiles);
  }, MOVIE_REFRESH_INTERVAL, NEGATIVE_TTL_MS);
  const fallback = result ?? (local
    ? await withTmdbCastProfiles(withCanonicalDisplayMetadata({ ...local, sourceUnavailable: true }))
    : null);
  if (!fallback) return null;
  const catalogue = libraryCard(type, id);
  // Curated suggestions first, then fill from the full library snapshot so
  // "More like this" never thins out to one card for titles the curated
  // recommendation list only partially covers (DDLJ, Dune: Part Two, Sinners…).
  const curatedRecommendations = fallback.recommendations;
  const recommendedKeys = new Set(curatedRecommendations.map((rec) => `${rec.type}:${rec.id}`));
  const recommendations = curatedRecommendations.length >= 12
    ? curatedRecommendations
    : [
        ...curatedRecommendations,
        ...libraryRecommendations(fallback, recommendedKeys, 12 - curatedRecommendations.length),
      ];
  return withTmdbVotes({
    ...fallback,
    // One row per person: curated lists can carry the same actor twice under
    // two spellings ("Kareena Kapoor" / "Kareena Kapoor Khan") or an
    // HTML-encoded name from an upstream feed.
    cast: dedupeCastMembers(fallback.cast),
    // A provider record never invents a trailer: only a verified key shows one.
    trailerKey: verifiedTrailerKey(type, id) ?? fallback.trailerKey,
    genres: catalogue?.genres.length ? catalogue.genres : fallback.genres,
    country: catalogue?.country || fallback.country,
    recommendations: await withTmdbVotesAll(recommendations),
    collection: fallback.collection
      ? { ...fallback.collection, items: await withTmdbVotesAll(fallback.collection.items) }
      : fallback.collection,
  });
});

export async function searchProviderTitles(type: MediaType, query: string): Promise<MediaItem[]> {
  const clean = query.trim().slice(0, 100);
  if (clean.length < 2) return [];
  const result = await providerSearchCache.getOrLoad(`${type}:${clean.toLowerCase()}`, async () => {
    const deadline = Date.now() + SEARCH_BUDGET_MS;
    const kind = type === 'movie' ? 'movie' : 'series';
    const url = `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(clean)}.json`;
    const data = await fetchCinemeta(url, SEARCH_BUDGET_MS);
    if (!data) return null;
    if (!Array.isArray(data.metas)) return [];
    const metas = data.metas.slice(0, 8).filter(
      (meta): meta is { id: string; name: string; releaseInfo?: string; moviedb_id?: string | number } =>
        typeof meta?.id === 'string' && /^tt\d{5,12}$/.test(meta.id) &&
        meta.type === kind && typeof meta.name === 'string' && Boolean(meta.name.trim())
    );
    const hits = await Promise.all(
      metas.map(async (meta) => {
        const lookup = (mediaType: MediaType) => {
          const timeLeft = deadline - Date.now();
          return timeLeft > 0
            ? fetchJson(origin + `/info/${mediaType}/${meta.id}.json`, Math.min(SEARCH_INFO_TIMEOUT_MS, timeLeft))
            : null;
        };
        let row = await lookup(type);
        let resolvedType: MediaType = type;
        if ((!row || row.status_code !== 200) && type === 'movie') {
          const tvRow = await lookup('tv');
          if (tvRow?.status_code === 200 && tvRow.type === 'tv' && tvRow.imdb_id === meta.id) {
            row = tvRow;
            resolvedType = 'tv';
          }
        }
        if (!row) return undefined;
        if (row.status_code !== 200 || row.type !== resolvedType || row.imdb_id !== meta.id) return null;
        const item = normalizeLiveMovie(row, resolvedType);
        if (!item || (meta.moviedb_id && Number(meta.moviedb_id) !== item.id)) return null;
        const year = typeof meta.releaseInfo === 'string' ? Number(/^\d{4}/.exec(meta.releaseInfo)?.[0]) || 0 : 0;
        if (!sameCatalogueIdentity({ type: resolvedType, id: item.id, title: meta.name, year }, item)) return null;
        const timeLeft = deadline - Date.now();
        const enriched = timeLeft > 0 ? await enrichFromCinemeta(item, resolvedType, timeLeft) : item;
        const card = displayProviderCard(enriched);
        // Provider search hits must stay findable even when the provider ships
        // no synopsis; identity has already been verified above.
        return card;
      })
    );
    const cards = hits.filter((item): item is MediaItem => item !== null && item !== undefined);
    return hits.includes(undefined) && !cards.length ? null : cards;
  }, MOVIE_REFRESH_INTERVAL, NEGATIVE_TTL_MS);
  return result ?? [];
}
