import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { WatchLookupUnavailable, WatchPlayerClient } from '@/components/sites/nextmax/WatchPlayerClient';
import { sameCatalogueIdentity } from '@/lib/catalogueIdentity';
import { legacyCatalogueId } from '@/lib/legacyCatalogue';
import { resolveWatchEpisodeRuntime, resolveWatchTitle } from '@/lib/movieCatalogue.server';
import { watchPath } from '@/lib/slug';
import type { MediaType } from '@/types/nextmax';

interface WatchPageProps {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{
    season?: string | string[];
    episode?: string | string[];
    title?: string | string[];
    year?: string | string[];
    provider?: string | string[];
  }>;
}

function watchIdentity(type: MediaType, id: number, search: Awaited<WatchPageProps['searchParams']>) {
  const { title, year } = search;
  if (title === undefined && year === undefined) return undefined;
  if (typeof title !== 'string' || !title.trim() || title.length > 200 ||
    (year !== undefined && (typeof year !== 'string' || !/^\d{4}$/.test(year)))) return null;
  const expectedYear = year ? Number(year) : undefined;
  return { type, id: legacyCatalogueId(type, id, title, { year: expectedYear }), title, year: expectedYear };
}

function parseWatchParams(type: string, id: string): { type: MediaType; id: number } | null {
  if (type !== 'movie' && type !== 'tv') return null;
  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numericId)) return null;
  return { type, id: numericId };
}

export async function generateMetadata({
  params,
  searchParams,
}: WatchPageProps): Promise<Metadata> {
  const { type, id } = await params;
  const parsed = parseWatchParams(type, id);
  if (!parsed) return { title: 'Player Not Found' };

  const expected = watchIdentity(parsed.type, parsed.id, await searchParams);
  if (expected === null) return { title: 'Player Not Found' };
  const result = await resolveWatchTitle(parsed.type, expected?.id ?? parsed.id);
  if (!result) return { title: 'Player Not Found' };
  if (!result.detail) return { title: 'Playback temporarily unavailable', robots: { index: false, follow: true } };
  const { detail } = result;
  if (expected && !sameCatalogueIdentity(expected, detail)) return { title: 'Player Not Found' };

  return {
    robots: { index: false, follow: true },
    title: `Watch ${detail.title}`,
    description: detail.overview,
  };
}

export default async function WatchPage({
  params,
  searchParams,
}: WatchPageProps) {
  const { type, id } = await params;
  const resolvedSearch = await searchParams;

  const parsed = parseWatchParams(type, id);
  if (!parsed) notFound();

  const expected = watchIdentity(parsed.type, parsed.id, resolvedSearch);
  if (expected === null) notFound();
  const result = await resolveWatchTitle(parsed.type, expected?.id ?? parsed.id);
  if (!result) notFound();
  if (!result.detail) return <WatchLookupUnavailable />;
  const { detail, available } = result;
  if (expected && !sameCatalogueIdentity(expected, detail)) notFound();

  let season = 1;
  let episode = 1;
  let episodeRuntimeMinutes: number | null = null;

  if (detail.type === 'tv' && detail.seasons.length > 0) {
    const matchedSeason = resolvedSearch.season === undefined
      ? detail.seasons[0]
      : detail.seasons.find((item) => String(item.seasonNumber) === resolvedSearch.season);
    if (!matchedSeason) notFound();
    season = matchedSeason.seasonNumber;

    const matchedEpisode = resolvedSearch.episode === undefined
      ? matchedSeason.episodes[0]
      : matchedSeason.episodes.find((item) => String(item.episodeNumber) === resolvedSearch.episode);
    if (!matchedEpisode) notFound();
    episode = matchedEpisode.episodeNumber;
    episodeRuntimeMinutes = matchedEpisode.runtime;
  }

  if (detail.type === 'tv' && !detail.seasons.length) {
    const requestedSeason = resolvedSearch.season ?? '1';
    const requestedEpisode = resolvedSearch.episode ?? '1';
    if (typeof requestedSeason !== 'string' || typeof requestedEpisode !== 'string' ||
      !/^[1-9]\d{0,4}$/.test(requestedSeason) || !/^[1-9]\d{0,4}$/.test(requestedEpisode)) notFound();
    season = Number(requestedSeason);
    episode = Number(requestedEpisode);
  }

  if (detail.id !== parsed.id) {
    permanentRedirect(watchPath(detail, detail.type === 'tv' ? { season, episode } : undefined));
  }

  if (detail.type === 'tv' && available && !episodeRuntimeMinutes) {
    episodeRuntimeMinutes = await resolveWatchEpisodeRuntime(detail.id, season, episode);
  }

  return (
    <WatchPlayerClient
      key={`${detail.type}:${detail.id}:${season}:${episode}`}
      detail={{
        type: detail.type, id: detail.id, title: detail.title, releaseDate: detail.releaseDate,
        status: detail.status, ambientColor: detail.ambientColor, runtime: detail.runtime,
        streamQuality: detail.streamQuality, originalLanguage: detail.originalLanguage,
        posterPath: detail.posterPath,
        seasons: detail.seasons.map(s => ({
          seasonNumber: s.seasonNumber,
          episodes: s.seasonNumber === season ? s.episodes : s.episodes.slice(0, 1),
        })),
      }}
      available={available}
      season={season}
      episode={episode}
      episodeRuntimeMinutes={episodeRuntimeMinutes}
      initialProvider={typeof resolvedSearch.provider === 'string' ? resolvedSearch.provider : undefined}
    />
  );
}
