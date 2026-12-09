import { cache } from 'react';
import { getTitleDetail } from '@/data/catalog';
import type { MediaType } from '@/types/nextmax';
import { normalizeLiveMovieDetail, normalizeLiveMoviePage, parseMovieFeedPage } from './liveMovies';

const origin = 'https://vidsrc.sh';

async function fetchCatalogueJson(path: string): Promise<unknown> {
  try {
    const response = await fetch(origin + path, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(6500),
      next: { revalidate: 300 },
    });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return null;
    const raw = await response.text();
    return raw.length <= 250_000 ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function loadLatestMovies(page: number) {
  if (!parseMovieFeedPage(page)) return null;
  return normalizeLiveMoviePage(await fetchCatalogueJson(`/movies/latest/page-${page}.json`), page);
}

export const resolveTitleDetail = cache(async (type: MediaType, id: number) => {
  const local = getTitleDetail(type, id);
  if (local || type !== 'movie' || !Number.isSafeInteger(id) || id < 1 || id > 100_000_000) return local;
  return normalizeLiveMovieDetail(await fetchCatalogueJson(`/info/movie/${id}.json`), id);
});
