import { NextResponse } from 'next/server';
import type { MediaItem } from '@/types/nextmax';
import { computeEtag, etagMatches } from './serverCache';

export interface CompactMediaCard {
  id: number;
  type: MediaItem['type'];
  title: string;
  year: number;
  releaseDate: string;
  rating: number | null;
  voteCount: number;
  status: string;
  posterPath: string | null;
  isAnime: boolean;
}

/** Projects a MediaItem down to the fields needed by cards, search grids, and saved-title lookups. */
export function toCompactMediaCard(item: MediaItem): CompactMediaCard {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    year: item.year,
    releaseDate: item.releaseDate,
    rating: item.rating,
    voteCount: item.voteCount,
    status: item.status,
    posterPath: item.posterPath,
    isAnime: item.isAnime,
  };
}

export function cachedJsonResponse(
  request: Request,
  data: unknown,
  options: {
    cacheControl: string;
    status?: number;
    headers?: Record<string, string>;
  }
): NextResponse {
  const json = JSON.stringify(data);
  const etag = computeEtag(json);
  const headers: Record<string, string> = {
    'Cache-Control': options.cacheControl,
    ETag: etag,
    ...options.headers,
  };

  if (etagMatches(request.headers.get('if-none-match'), etag)) {
    return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(json, {
    status: options.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

export async function readBoundedBuffer(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; buffer: Uint8Array<ArrayBuffer> } | { ok: false; status: 413 }> {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413 };
  }
  const reader = request.body?.getReader();
  if (!reader) {
    return { ok: true, buffer: new Uint8Array(new ArrayBuffer(0)) };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const buffer = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, buffer };
}

export async function readBoundedText(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; status: 413 }> {
  const res = await readBoundedBuffer(request, maxBytes);
  if (!res.ok) return res;
  return { ok: true, text: new TextDecoder().decode(res.buffer) };
}
