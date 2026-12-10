import { NextRequest, NextResponse } from 'next/server';
import { cachedJsonResponse } from '@/lib/httpCache';
import type { IntroMarker, MediaType } from '@/types/nextmax';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const rawType = searchParams.get('type');
  if (rawType !== null && rawType !== 'movie' && rawType !== 'tv') {
    return NextResponse.json({ error: 'Invalid media type' }, { status: 400 });
  }
  const typeParam: MediaType = rawType === 'tv' ? 'tv' : 'movie';
  const idParam = Number(searchParams.get('id') ?? '0');
  const durationMs = Number(searchParams.get('durationMs') ?? '0');

  const cacheControl = 'public, max-age=3600, stale-while-revalidate=86400';

  if (!Number.isSafeInteger(idParam) || idParam <= 0) {
    return cachedJsonResponse(request, [] as IntroMarker[], { cacheControl });
  }

  if (typeParam === 'tv' && Number.isFinite(durationMs) && durationMs >= 600_000) {
    const markers: IntroMarker[] = [
      {
        type: 'intro',
        label: 'Skip Intro',
        startMs: 32_000,
        endMs: Math.min(92_000, Math.floor(durationMs * 0.15)),
      },
    ];
    return cachedJsonResponse(request, markers, { cacheControl });
  }

  return cachedJsonResponse(request, [] as IntroMarker[], { cacheControl });
}
