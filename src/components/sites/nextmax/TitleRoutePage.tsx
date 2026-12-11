import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getMediaItem } from '@/data/catalog';
import { EPISODE_RUNTIME_SOURCE_BY_KEY } from '@/data/catalogDetails';
import { hasRealEpisodeMetadata } from '@/lib/metadataSanitize';
import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';
import { resolveTitleDetail } from '@/lib/movieCatalogue.server';
import { matchesCatalogueSlug } from '@/lib/catalogueIdentity';
import { legacyCatalogueId } from '@/lib/legacyCatalogue';
import { parseTitleSegment, slugForTitle, titlePath } from '@/lib/slug';
import type { MediaType, RecommendationItem, TitleDetail } from '@/types/nextmax';
import { TitleDetailClient } from './TitleDetailClient';

function fallbackDescription(title: string): string {
  return `Explore ${title} on FlickAdda: cast, release details, genres and related titles.`;
}

function enrichRecommendationPosters(items: RecommendationItem[]): RecommendationItem[] {
  return items.map((rec) => ({
    ...rec,
    posterPath: rec.posterPath ?? getMediaItem(rec.type, rec.id)?.posterPath ?? null,
  }));
}

function prepareDetailForClient(detail: TitleDetail): TitleDetail {
  const runtimeOverride = EPISODE_RUNTIME_SOURCE_BY_KEY[`${detail.type}:${detail.id}`];
  const hasRealEpisodes = hasRealEpisodeMetadata(detail.seasons.flatMap((s) => s.episodes));
  return {
    ...detail,
    recommendations: enrichRecommendationPosters(detail.recommendations),
    collection: detail.collection
      ? {
          ...detail.collection,
          items: enrichRecommendationPosters(detail.collection.items),
        }
      : undefined,
    seasons: hasRealEpisodes
      ? detail.seasons.map((season) => ({
          ...season,
          episodes: hasRealEpisodeMetadata(season.episodes)
            ? season.episodes.map((ep) => ({
                ...ep,
                runtime: runtimeOverride ?? ep.runtime ?? null,
              }))
            : [],
        }))
      : [],
  };
}

async function detailForSegment(type: MediaType, segment: string) {
  const parsed = parseTitleSegment(segment);
  if (!parsed) return null;
  const id = legacyCatalogueId(type, parsed.id, parsed.slug, { slug: true });
  const detail = await resolveTitleDetail(type, id);
  return detail && (id !== parsed.id || matchesCatalogueSlug(detail, parsed.slug)) ? detail : null;
}

export async function titleRouteMetadata(type: MediaType, segment: string): Promise<Metadata> {
  const detail = await detailForSegment(type, segment);
  if (!detail) return { title: 'Title Not Found' };

  return publicMetadata(
    titlePath(type, detail.id, detail.title),
    `${detail.title}${detail.year ? ` (${detail.year})` : ''} — FlickAdda`,
    detail.overview || fallbackDescription(detail.title),
    detail.posterPath || detail.backdropPath,
    { openGraphType: type === 'movie' ? 'video.movie' : 'video.tv_show' }
  );
}

export async function TitleRoutePage({
  type,
  segment,
}: {
  type: MediaType;
  segment: string;
}) {
  const detail = await detailForSegment(type, segment);
  if (!detail) notFound();

  const canonicalSegment = slugForTitle(type, detail.id, detail.title);
  if (segment !== canonicalSegment) {
    permanentRedirect(titlePath(type, detail.id, detail.title));
  }

  return (
    <>
      <JsonLd
        data={{
          '@type': type === 'movie' ? 'Movie' : 'TVSeries',
          name: detail.title,
          url: `${SITE_ORIGIN}${titlePath(type, detail.id, detail.title)}`,
          ...(detail.year > 0 && { dateCreated: String(detail.year) }),
          ...(detail.overview && { description: detail.overview }),
          ...(detail.genres.length > 0 && { genre: detail.genres }),
          ...(detail.posterPath && { image: new URL(detail.posterPath, SITE_ORIGIN).href }),
        }}
      />
      <TitleDetailClient detail={prepareDetailForClient(detail)} />
    </>
  );
}
