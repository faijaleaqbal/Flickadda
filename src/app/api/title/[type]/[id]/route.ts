import { NextRequest, NextResponse } from 'next/server';
import { sameCatalogueIdentity } from '@/lib/catalogueIdentity';
import { cachedJsonResponse, toCompactMediaCard } from '@/lib/httpCache';
import { resolveTitleCard, resolveTitleDetail } from '@/lib/movieCatalogue.server';
import type { MediaType, TitleDetail } from '@/types/nextmax';

function compactTitleDetail(detail: TitleDetail, includeEpisodes: boolean) {
  return {
    id: detail.id,
    type: detail.type,
    title: detail.title,
    sourceUnavailable: detail.sourceUnavailable,
    overview: detail.overview,
    tagline: detail.tagline,
    year: detail.year,
    releaseDate: detail.releaseDate,
    rating: detail.rating,
    voteCount: detail.voteCount,
    certification: detail.certification,
    runtime: detail.runtime,
    genres: detail.genres,
    status: detail.status,
    originalLanguage: detail.originalLanguage,
    posterPath: detail.posterPath,
    backdropPath: detail.backdropPath,
    logoPath: detail.logoPath,
    ambientColor: detail.ambientColor,
    isAnime: detail.isAnime,
    isKids: detail.isKids,
    trailerKey: detail.trailerKey,
    cast: detail.cast,
    directors: detail.directors,
    creators: detail.creators,
    recommendations: detail.recommendations.map((rec) => ({
      id: rec.id,
      type: rec.type,
      title: rec.title,
      posterPath: rec.posterPath,
      year: rec.year,
      rating: rec.rating,
      originalLanguage: rec.originalLanguage,
    })),
    seasons: includeEpisodes
      ? detail.seasons
      : detail.seasons.map((season) => ({
          seasonNumber: season.seasonNumber,
          name: season.name,
          episodeCount: season.episodeCount,
          airDate: season.airDate,
          episodes: [],
        })),
  };
}

export async function GET(
  request: NextRequest,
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
  if (numericId > 100_000_000) {
    return NextResponse.json({ error: 'Title not found' }, { status: 404 });
  }

  const view = request.nextUrl.searchParams.get('view');
  if (view === 'card') {
    const card = await resolveTitleCard(type as MediaType, numericId);
    if (!card) {
      return NextResponse.json({ error: 'Title not found' }, { status: 404 });
    }
    return cachedJsonResponse(request, toCompactMediaCard(card), {
      cacheControl: 'public, max-age=300, stale-while-revalidate=3600',
    });
  }

  const detail = await resolveTitleDetail(type as MediaType, numericId);
  if (!detail) {
    return NextResponse.json({ error: 'Title not found' }, { status: 404 });
  }

  const expectedTitle = request.nextUrl.searchParams.get('title');
  const expectedYear = Number(request.nextUrl.searchParams.get('year')) || undefined;
  if (expectedTitle && !sameCatalogueIdentity({ type, id: numericId, title: expectedTitle, year: expectedYear }, detail)) {
    return NextResponse.json({ error: 'Title identity could not be confirmed' }, { status: 404 });
  }
  const includeEpisodes = request.nextUrl.searchParams.get('include') === 'episodes';
  return cachedJsonResponse(request, compactTitleDetail(detail, includeEpisodes), {
    cacheControl: 'public, max-age=300, stale-while-revalidate=3600',
  });
}
