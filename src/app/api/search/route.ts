import { NextRequest, NextResponse } from 'next/server';
import type { CatalogueFilter } from '@/lib/classification';
import { cachedJsonResponse, toCompactMediaCard } from '@/lib/httpCache';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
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
  const kidsOnly = request.cookies.get(PROFILE_MODE_COOKIE)?.value === 'kids';

  const result = await executeSearch(query, { type, kidsOnly, limit: 60 });
  return cachedJsonResponse(
    request,
    { ...result, items: result.items.map(toCompactMediaCard) },
    {
      cacheControl: 'private, max-age=60, stale-while-revalidate=300',
      headers: { Vary: 'Cookie' },
    }
  );
}
