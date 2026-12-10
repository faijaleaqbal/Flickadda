import { NextRequest, NextResponse } from 'next/server';
import { cachedJsonResponse, toCompactMediaCard } from '@/lib/httpCache';
import { parseMovieFeedPage } from '@/lib/liveMovies';
import { loadLatestMovies } from '@/lib/movieCatalogue.server';

export async function GET(request: NextRequest) {
  const values = request.nextUrl.searchParams.getAll('page');
  const page = values.length === 0 ? 1 : values.length === 1 ? parseMovieFeedPage(values[0]) : null;
  if (page === null) return NextResponse.json({ error: 'Invalid page' }, { status: 400 });
  const result = await loadLatestMovies(page);
  if (!result) return NextResponse.json({ error: 'Live catalogue unavailable' }, { status: 503 });
  return cachedJsonResponse(
    request,
    { ...result, items: result.items.map(toCompactMediaCard) },
    { cacheControl: 'public, max-age=120, stale-while-revalidate=300' }
  );
}
