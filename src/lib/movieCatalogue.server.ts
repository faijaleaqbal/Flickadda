import { cache } from 'react';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getMediaItem, getTitleDetail } from '@/data/catalog';
import type { MediaType } from '@/types/nextmax';
import { normalizeLiveMovie, normalizeLiveMovieDetail, normalizeLiveMoviePage, parseMovieFeedPage, type LiveMoviePage } from './liveMovies';

const origin = 'https://vidsrc.sh';

async function fetchJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' }, redirect: 'error',
      signal: AbortSignal.timeout(8000), next: { revalidate: 300 },
    });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return null;
    const raw = await response.text();
    if (raw.length > 2_000_000) return null;
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const fetchInfo = cache((type: MediaType, id: number) => fetchJson(origin + `/info/${type}/${id}.json`));

export async function loadLatestMovies(page: number, type: MediaType = 'movie') {
  if (!parseMovieFeedPage(page)) return null;
  const path = type === 'movie' ? 'movies' : 'tvshows';
  const data = await fetchJson(origin + `/${path}/latest/page-${page}.json`);
  return normalizeLiveMoviePage(data, page, new Date(), type);
}

async function loadCard(type: MediaType, id: number) {
  const row = await fetchInfo(type, id);
  const item = normalizeLiveMovie(row, type);
  return row?.status_code === 200 && row.type === type && item?.id === id ? item : null;
}

export async function resolveTitleCard(type: MediaType, id: number) {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  return getMediaItem(type, id) ?? await loadCard(type, id);
}

export async function loadLatestLibrary(type: MediaType, page: number) {
  const feedPage = Math.ceil(page / 5);
  const feed = await loadLatestMovies(feedPage, type);
  if (!feed) return null;
  const offset = ((page - 1) % 5) * 10;
  const rows = feed.items.slice(offset, offset + 10);
  const items = await Promise.all(rows.map(async item => await loadCard(type, item.id) ?? item));
  const lastPage = feedPage >= feed.totalPages;
  const totalPages = lastPage
    ? (feed.totalPages - 1) * 5 + Math.max(1, Math.ceil(feed.items.length / 10))
    : feed.totalPages * 5;
  return { ...feed, items, page, totalPages };
}

// The bundled provider ID lists from 2026-12-10 cover a cold start during an upstream outage.
async function loadIndex(type: MediaType) {
  try {
    const response = await fetch(origin + `/ids/${type}_tmdb.txt`, {
      signal: AbortSignal.timeout(8000), next: { revalidate: 86400 },
    });
    if (response.ok) {
      const body = (await response.text()).trim();
      if (body.length && body.split(/\s+/).every(id => /^[1-9]\d{0,7}$/.test(id))) return body;
    }
  } catch {
    // Every card from the snapshot still goes through the provider's title lookup.
  }
  return readFile(path.join(process.cwd(), 'src/data/provider-index', type + '.txt'), 'utf8');
}

export async function loadFullLibrary(type: MediaType, page: number): Promise<LiveMoviePage | null> {
  try {
    const ids = [...new Set((await loadIndex(type)).trim().split(/\s+/).map(Number))];
    const pageSize = 20;
    const selection = ids.slice((page - 1) * pageSize, page * pageSize);
    const rows = await Promise.all(selection.map(id => loadCard(type, id)));
    const items = rows.filter(item => item !== null);
    if (selection.length && !items.length) return null;
    return { items, page, totalPages: Math.ceil(ids.length / pageSize), totalItems: ids.length, checkedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}

export const resolveTitleDetail = cache(async (type: MediaType, id: number) => {
  if (!Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return null;
  const local = getTitleDetail(type, id);
  const row = await fetchInfo(type, id);
  const live = normalizeLiveMovieDetail(row, id, type);
  if (!live || !row) return local;
  const sameTitle = local?.title.toLowerCase() === live.title.toLowerCase() && local.year === live.year;
  const detail = sameTitle && local ? { ...local, title: live.title, rating: live.rating,
    posterPath: live.posterPath ?? local.posterPath } : live;
  if (sameTitle && local && live.seasons.length > 0) {
    detail.seasons = live.seasons.map(season => {
      const saved = local.seasons.find(s => s.seasonNumber === season.seasonNumber);
      const byEpisode = new Map(saved?.episodes.map(ep => [ep.episodeNumber, ep]));
      return { ...season, name: saved?.name || season.name,
        episodes: season.episodes.map(ep => byEpisode.get(ep.episodeNumber) ?? ep) };
    });
  }
  if (typeof row.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id)) {
    const kind = type === 'movie' ? 'movie' : 'series';
    const data = await fetchJson(`https://v3-cinemeta.strem.io/meta/${kind}/${row.imdb_id}.json`);
    const meta = data?.meta;
    if (meta && typeof meta === 'object' && 'imdb_id' in meta && meta.imdb_id === row.imdb_id &&
      'type' in meta && meta.type === kind && (!('moviedb_id' in meta) || Number(meta.moviedb_id) === id) &&
      'description' in meta && typeof meta.description === 'string' && meta.description.trim()) {
      detail.overview = meta.description.trim();
    }
  }
  return detail;
});
export async function searchProviderTitles(type: MediaType, query: string) {
  const kind = type === 'movie' ? 'movie' : 'series';
  const url = `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(query)}.json`;
  const data = await fetchJson(url);
  if (!Array.isArray(data?.metas)) return [];
  const imdbIds = data.metas.slice(0, 8).flatMap(meta =>
    typeof meta?.id === 'string' && /^tt\d{5,12}$/.test(meta.id) && meta.type === kind ? [meta.id as string] : []
  );
  const hits = await Promise.all(imdbIds.map(async imdb => {
    const row = await fetchJson(origin + `/info/${type}/${imdb}.json`);
    return row?.status_code === 200 && row.type === type && row.imdb_id === imdb
      ? normalizeLiveMovie(row, type) : null;
  }));
  return hits.filter(item => item !== null);
}
