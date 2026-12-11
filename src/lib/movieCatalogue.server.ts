import { cache } from 'react';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getMediaItem, getTitleDetail } from '@/data/catalog';
import type { MediaItem, MediaType, TitleDetail } from '@/types/nextmax';
import { hasKnownIdentityConflict, officialDisplayTitle, sameCatalogueIdentity } from './catalogueIdentity';
import {
  MOVIE_REFRESH_INTERVAL,
  normalizeLiveMovie,
  normalizeLiveMovieDetail,
  normalizeLiveMoviePage,
  parseMovieFeedPage,
  type LiveMoviePage,
} from './liveMovies';
import { BoundedTtlCache } from './serverCache';

const origin = 'https://vidsrc.sh';
const MAX_JSON_BYTES = 2_000_000;
const MAX_INDEX_BYTES = 5_000_000;
const UPSTREAM_TIMEOUT_MS = 5000;
const SYNOPSIS_TIMEOUT_MS = 3000;
const SEARCH_TIMEOUT_MS = 2500;

const jsonCache = new BoundedTtlCache<Record<string, unknown>>({
  maxSize: 500,
  defaultTtlMs: MOVIE_REFRESH_INTERVAL,
});
const latestPageCache = new BoundedTtlCache<LiveMoviePage>({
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
  return jsonCache.getOrLoad(
    url,
    () => requestJson(url, timeoutMs),
    ttlMs
  );
}

const fetchInfo = cache((type: MediaType, id: number) => fetchJson(origin + `/info/${type}/${id}.json`));

function consistentProviderItem(item: MediaItem, local = getMediaItem(item.type, item.id)) {
  return !hasKnownIdentityConflict(item) && (!local || sameCatalogueIdentity(local, item));
}

function displayProviderCard(item: MediaItem): MediaItem | null {
  const local = getMediaItem(item.type, item.id);
  if (!consistentProviderItem(item, local)) return null;
  return { ...item, title: local?.title ?? officialDisplayTitle(item) };
}

function mergeTitle(local: TitleDetail | undefined, live: TitleDetail): TitleDetail {
  const detail: TitleDetail =
    local
      ? { ...local, imdbId: live.imdbId, rating: live.rating ?? local.rating, posterPath: live.posterPath ?? local.posterPath }
      : { ...live, title: officialDisplayTitle(live) };
  if (local && live.seasons.length > 0) {
    detail.seasons = live.seasons.map((season) => {
      const saved = local.seasons.find((s) => s.seasonNumber === season.seasonNumber);
      const byEpisode = new Map(saved?.episodes.map((ep) => [ep.episodeNumber, ep]));
      return {
        ...season,
        name: saved?.name || season.name,
        episodes: season.episodes.map((ep) => byEpisode.get(ep.episodeNumber) ?? ep),
      };
    });
  }
  return detail;
}

// Check the selected title on each watch request, including visits from saved links.
export const resolveWatchTitle = cache(async (type: MediaType, id: number) => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  const local = getTitleDetail(type, id);
  const row = await requestJson(origin + `/info/${type}/${id}.json`, UPSTREAM_TIMEOUT_MS, true);
  const live = normalizeLiveMovieDetail(row, id, type);
  if (!live || !consistentProviderItem(live, local)) {
    const cached = detailCache.get(`${type}:${id}:1`) ?? detailCache.get(`${type}:${id}:0`);
    const detail = local ?? cached;
    return detail ? { detail, available: false } : null;
  }
  const detail = mergeTitle(local, live);
  const available = type === 'movie' || live.seasons.length > 0;
  return { detail, available };
});

export async function loadLatestMovies(page: number, type: MediaType = 'movie'): Promise<LiveMoviePage | null> {
  if (!parseMovieFeedPage(page)) return null;
  return latestPageCache.getOrLoad(`${type}:${page}`, async () => {
    const feedPath = type === 'movie' ? 'movies' : 'tvshows';
    const data = await fetchJson(origin + `/${feedPath}/latest/page-${page}.json`);
    return normalizeLiveMoviePage(data, page, new Date(), type, displayProviderCard);
  });
}

async function loadCard(type: MediaType, id: number) {
  const row = await fetchInfo(type, id);
  const item = normalizeLiveMovie(row, type);
  return row?.status_code === 200 && row.type === type && item?.id === id ? displayProviderCard(item) : null;
}

export async function resolveTitleCard(type: MediaType, id: number) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  return resolveTitleDetail(type, id, false);
}

export async function loadLatestLibrary(type: MediaType, page: number) {
  if (!Number.isSafeInteger(page) || page < 1) return null;
  const feedPage = Math.ceil(page / 5);
  const feed = await loadLatestMovies(feedPage, type);
  if (!feed) return null;
  const offset = ((page - 1) % 5) * 10;
  const items = feed.items.slice(offset, offset + 10);
  const lastPage = feedPage >= feed.totalPages;
  const totalPages = lastPage
    ? (feed.totalPages - 1) * 5 + Math.max(1, Math.ceil(feed.items.length / 10))
    : feed.totalPages * 5;
  return { ...feed, items, page, totalPages };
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
    const rows = await Promise.all(selection.map((id) => loadCard(type, id)));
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

export const resolveTitleDetail = cache(async (type: MediaType, id: number, includeSynopsis = true) => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  const local = getTitleDetail(type, id);
  const result = await detailCache.getOrLoad(`${type}:${id}:${includeSynopsis ? '1' : '0'}`, async () => {
    const row = await fetchInfo(type, id);
    const live = normalizeLiveMovieDetail(row, id, type);
    if (!live || !row || !consistentProviderItem(live, local)) return null;
    const detail = mergeTitle(local, live);
    if (includeSynopsis && typeof row.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id)) {
      const kind = type === 'movie' ? 'movie' : 'series';
      const data = await fetchJson(`https://v3-cinemeta.strem.io/meta/${kind}/${row.imdb_id}.json`, SYNOPSIS_TIMEOUT_MS);
      const meta = data?.meta;
      if (
        meta &&
        typeof meta === 'object' &&
        'imdb_id' in meta &&
        meta.imdb_id === row.imdb_id &&
        'type' in meta &&
        meta.type === kind &&
        (!('moviedb_id' in meta) || Number(meta.moviedb_id) === id) &&
        'description' in meta &&
        typeof meta.description === 'string' &&
        meta.description.trim()
      ) {
        detail.overview = meta.description.trim();
      }
    }
    return detail;
  });
  return result ?? (local ? { ...local, sourceUnavailable: true } : null);
});

export async function searchProviderTitles(type: MediaType, query: string): Promise<MediaItem[]> {
  const clean = query.trim().slice(0, 100);
  if (clean.length < 2) return [];
  const result = await providerSearchCache.getOrLoad(`${type}:${clean.toLowerCase()}`, async () => {
    const kind = type === 'movie' ? 'movie' : 'series';
    const url = `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(clean)}.json`;
    const data = await fetchJson(url, SEARCH_TIMEOUT_MS);
    if (!data) return null;
    if (!Array.isArray(data.metas)) return [];
    const metas = data.metas.slice(0, 8).filter(
      (meta): meta is { id: string; name: string; releaseInfo?: string; moviedb_id?: string | number } =>
        typeof meta?.id === 'string' && /^tt\d{5,12}$/.test(meta.id) &&
        meta.type === kind && typeof meta.name === 'string' && Boolean(meta.name.trim())
    );
    const hits = await Promise.all(
      metas.map(async (meta) => {
        const row = await fetchJson(origin + `/info/${type}/${meta.id}.json`, SEARCH_TIMEOUT_MS);
        if (!row) return undefined;
        if (row?.status_code !== 200 || row.type !== type || row.imdb_id !== meta.id) return null;
        const item = normalizeLiveMovie(row, type);
        if (!item || (meta.moviedb_id && Number(meta.moviedb_id) !== item.id)) return null;
        const year = typeof meta.releaseInfo === 'string' ? Number(/^\d{4}/.exec(meta.releaseInfo)?.[0]) || 0 : 0;
        if (!sameCatalogueIdentity({ type, id: item.id, title: meta.name, year }, item)) return null;
        return displayProviderCard(item);
      })
    );
    const cards = hits.filter((item): item is MediaItem => item !== null && item !== undefined);
    return hits.includes(undefined) && !cards.length ? null : cards;
  });
  return result ?? [];
}
