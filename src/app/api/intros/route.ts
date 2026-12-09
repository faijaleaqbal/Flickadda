import { NextRequest, NextResponse } from 'next/server';
import type { IntroMarker, MediaType } from '@/types/nextmax';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const typeParam = searchParams.get('type') === 'tv' ? 'tv' : ('movie' as MediaType);
  const idParam = Number(searchParams.get('id') ?? '0');
  const durationMs = Number(searchParams.get('durationMs') ?? '0');

  if (!Number.isFinite(idParam) || idParam <= 0) {
    return NextResponse.json<IntroMarker[]>([]);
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
    return NextResponse.json(markers);
  }

  return NextResponse.json<IntroMarker[]>([]);
}
