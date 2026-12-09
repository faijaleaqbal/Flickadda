import { NextRequest, NextResponse } from 'next/server';
import { loadLatestMovies } from '@/lib/movieCatalogue.server';
import { parseMovieFeedPage } from '@/lib/liveMovies';

export async function GET(request: NextRequest) {
  const values = request.nextUrl.searchParams.getAll('page');
  const page = values.length === 0 ? 1 : values.length === 1 ? parseMovieFeedPage(values[0]) : null;
  if (page === null) return NextResponse.json({ error: 'Invalid page' }, { status: 400 });
  const result = await loadLatestMovies(page);
  if (!result) return NextResponse.json({ error: 'Live catalogue unavailable' }, { status: 503 });
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
