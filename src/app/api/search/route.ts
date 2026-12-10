import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { ALL_MEDIA_ITEMS, searchCatalogue } from '@/data/catalog';
import type { CatalogueFilter } from '@/lib/classification';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';

const FILTERS = new Set<CatalogueFilter>(['all', 'movie', 'tv', 'anime', 'kids']);

export async function GET(request: NextRequest) {
  const values = request.nextUrl.searchParams.getAll('q');
  if (values.length > 1) return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
  const query = (values[0] ?? '').trim().slice(0, 100);
  if (!query) {
    return NextResponse.json({ query: '', total: 0, items: [], suggestions: [], didYouMean: null });
  }

  const typeParam = request.nextUrl.searchParams.get('type') ?? 'all';
  const type = FILTERS.has(typeParam as CatalogueFilter)
    ? (typeParam as CatalogueFilter)
    : 'all';
  const kidsOnly = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';

  const result = searchCatalogue(query, { type, kidsOnly, limit: 60 });
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
