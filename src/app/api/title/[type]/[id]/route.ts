import { NextRequest, NextResponse } from 'next/server';
import { resolveTitleDetail } from '@/lib/movieCatalogue.server';
import type { MediaType } from '@/types/nextmax';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const { type, id } = await context.params;
  if (type !== 'movie' && type !== 'tv') {
    return NextResponse.json({ error: 'Invalid media type' }, { status: 400 });
  }

  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numericId)) {
    return NextResponse.json({ error: 'Invalid title id' }, { status: 400 });
  }

  const detail = await resolveTitleDetail(type as MediaType, numericId);
  if (!detail) {
    return NextResponse.json({ error: 'Title not found' }, { status: 404 });
  }

  return NextResponse.json(detail);
}
