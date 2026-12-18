import { NextRequest, NextResponse } from 'next/server';
import type { CatalogueFilter } from '@/lib/classification';
import { cachedJsonResponse, toCompactMediaCard } from '@/lib/httpCache';
import { parseFilters } from '@/lib/catalogueFilters';
import { SEARCH_SERVER_TIMEOUT_MS, withTimeout } from '@/lib/searchTimeout';
import { executeSearch } from '@/lib/searchServer';

const FILTERS = new Set<CatalogueFilter>(['all', 'movie', 'tv']);

export async function handleSearch(request: NextRequest, search = executeSearch, timeoutMs = SEARCH_SERVER_TIMEOUT_MS) {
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
  const correlationId = /^[a-f0-9-]{36}$/i.test(request.headers.get('x-correlation-id') ?? '')
    ? request.headers.get('x-correlation-id')! : crypto.randomUUID();
  try {
    const result = await withTimeout(() => search(query, {
      type,
      limit: 60,
      page,
      pageSize: 20,
      filters: parseFilters(request.nextUrl.searchParams),
    }), timeoutMs);
    return cachedJsonResponse(
      request,
      { ...result, items: result.items.map(toCompactMediaCard) },
      { cacheControl: 'private, max-age=60, stale-while-revalidate=300' }
    );
  } catch {
    console.warn('search_failed', { correlationId });
    return NextResponse.json({ error: 'Search unavailable', correlationId }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'X-Correlation-ID': correlationId },
    });
  }
}
