import { isUpcomingItem } from '@/lib/titleAvailability';
import { NextRequest, NextResponse } from 'next/server';

import { cachedJsonResponse } from '@/lib/httpCache';
import { isRankedSort, loadRankedIndex, paginateRankedIndex, topRatedIndex } from '@/lib/rankedIndexes.server';
import { rankedPosterSources } from '@/lib/rankedPoster';
import type { MediaType } from '@/types/nextmax';
import type { RankedSort } from '@/types/ranked';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SORT_ALIASES: Record<string, RankedSort> = {
  popular: 'popular',
  trending: 'trending',
  latest: 'latest',
  top: 'top-rated',
  'top-rated': 'top-rated',
};

const PAGE_SIZE = 20;
const RUNTIME_FILTERS = new Set(['short', 'standard', 'long', 'under-30', '30-60', 'over-60']);

function clean(value: string | null, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

function normalizeDecade(value: string | null): string {
  const raw = clean(value, 8);
  return /^((?:18|19|20|21)\d0)s?$/i.exec(raw)?.[1] ?? '';
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  const rawType = params.get('type') ?? 'movie';
  if (rawType !== 'movie' && rawType !== 'tv') {
    return NextResponse.json(
      { error: 'type must be movie or tv' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const type: MediaType = rawType;

  const rawSort = params.get('sort') ?? 'popular';
  if (!isRankedSort(SORT_ALIASES[rawSort])) {
    return NextResponse.json(
      { error: 'sort must be popular, top-rated, trending or latest' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const sort = SORT_ALIASES[rawSort];

  const rawPage = params.get('page') ?? '1';
  const page = /^[1-9]\d{0,2}$/.test(rawPage) ? Number(rawPage) : 1;

  const filters = {
    genre: clean(params.get('genre'), 40),
    language: clean(params.get('language'), 8),
    country: clean(params.get('country'), 8),
    decade: normalizeDecade(params.get('decade')),
    rating: /^(?:10(?:\.0)?|[0-9](?:\.\d)?)$/.test(clean(params.get('rating'), 4))
      ? clean(params.get('rating'), 4)
      : '',
    runtime: RUNTIME_FILTERS.has(params.get('runtime') ?? '') ? (params.get('runtime') as string) : '',
    release: /^(?:released|upcoming)$/.test(params.get('release') ?? '')
      ? (params.get('release') as string)
      : '',
  };

  // Same source as the /movies and /shows pages: Top Rated covers the whole
  // library catalogue instead of a separately built 1,050-title file.
  const index = sort === 'top-rated' ? topRatedIndex(type) : await loadRankedIndex(type, sort);
  if (!index) {
    return NextResponse.json(
      { error: 'Ranked index is not available for this list yet.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const paged = paginateRankedIndex(index, filters, page, PAGE_SIZE);
  const items = paged.items.map((card) => {
    const poster = rankedPosterSources(card.posterPath);
    const upcoming = isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' });
    return {
      id: card.id,
      type: card.type,
      title: card.title,
      year: card.year,
      releaseDate: card.releaseDate,
      upcoming,
      rating: !upcoming && card.rating > 0 && card.voteCount > 0 ? card.rating : null,
      voteCount: upcoming ? 0 : card.voteCount,
      posterPath: poster.src,
      genres: card.genres,
      language: card.language,
      country: card.country,
    };
  });

  return cachedJsonResponse(
    request,
    {
      type,
      sort,
      page: paged.page,
      pageSize: PAGE_SIZE,
      total: paged.totalItems,
      totalPages: paged.totalPages,
      basis: paged.basis,
      generatedAt: paged.generatedAt,
      snapshotDate: paged.snapshotDate,
      previousSnapshotDate: paged.previousSnapshotDate,
      facets: paged.facets,
      items,
    },
    { cacheControl: 'public, s-maxage=300, stale-while-revalidate=600' }
  );
}
