import { NextRequest, NextResponse } from 'next/server';
import type { CatalogueFilter } from '@/lib/classification';
import { cachedJsonResponse, toCompactMediaCard } from '@/lib/httpCache';
import { parseFilters } from '@/lib/catalogueFilters';
import { executeSearch } from '@/lib/searchServer';

const FILTERS = new Set<CatalogueFilter>(['all', 'movie', 'tv', 'anime', 'kids']);

export async function GET(request: NextRequest) {
  const values = request.nextUrl.searchParams.getAll('q');
  if (values.length > 1) return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
  const query = (values[0] ?? '').trim().slice(0, 100);
  if (!query) {
    return cachedJsonResponse(
      request,
      { query: '', total: 0, items: [], suggestions: [], didYouMean: null },
      { cacheControl: 'public, max-age=3600, stale-while-revalidate=86400' }
    );
  }

  const typeParam = request.nextUrl.searchParams.get('type') ?? 'all';
  const type = FILTERS.has(typeParam as CatalogueFilter)
    ? (typeParam as CatalogueFilter)
    : 'all';

  const rawPage = request.nextUrl.searchParams.get('page') ?? '1';
  const page = /^[1-9]\d{0,4}$/.test(rawPage) ? Number(rawPage) : 1;
  const result = await executeSearch(query, {
    type,
    limit: 60,
    page,
    pageSize: 20,
    filters: parseFilters(request.nextUrl.searchParams),
  });
  return cachedJsonResponse(
    request,
    { ...result, items: result.items.map(toCompactMediaCard) },
    {
      cacheControl: 'private, max-age=60, stale-while-revalidate=300',
    }
  );
}
