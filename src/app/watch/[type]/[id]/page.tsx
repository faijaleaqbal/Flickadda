import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { WatchPlayerClient } from '@/components/sites/nextmax/WatchPlayerClient';
import { resolveWatchTitle } from '@/lib/movieCatalogue.server';
import type { MediaType } from '@/types/nextmax';

interface WatchPageProps {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ season?: string | string[]; episode?: string | string[] }>;
}

function parseWatchParams(type: string, id: string): { type: MediaType; id: number } | null {
  if (type !== 'movie' && type !== 'tv') return null;
  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numericId)) return null;
  return { type, id: numericId };
}

export async function generateMetadata({
  params,
}: WatchPageProps): Promise<Metadata> {
  const { type, id } = await params;
  const parsed = parseWatchParams(type, id);
  if (!parsed) return { title: 'Player Not Found' };

  const result = await resolveWatchTitle(parsed.type, parsed.id);
  if (!result) return { title: 'Player Not Found' };
  const { detail } = result;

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

  const result = await resolveWatchTitle(parsed.type, parsed.id);
  if (!result) notFound();
  const { detail, available } = result;

  let season = 1;
  let episode = 1;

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
  }

  if (detail.type === 'tv' && !detail.seasons.length) {
    const requestedSeason = resolvedSearch.season ?? '1';
    const requestedEpisode = resolvedSearch.episode ?? '1';
    if (typeof requestedSeason !== 'string' || typeof requestedEpisode !== 'string' ||
      !/^[1-9]\d{0,4}$/.test(requestedSeason) || !/^[1-9]\d{0,4}$/.test(requestedEpisode)) notFound();
    season = Number(requestedSeason);
    episode = Number(requestedEpisode);
  }

  return (
    <WatchPlayerClient
      key={`${detail.type}:${detail.id}:${season}:${episode}`}
      detail={{
        type: detail.type, id: detail.id, title: detail.title, releaseDate: detail.releaseDate,
        status: detail.status, ambientColor: detail.ambientColor, runtime: detail.runtime,
        seasons: detail.seasons.map(s => ({
          seasonNumber: s.seasonNumber,
          episodes: s.seasonNumber === season ? s.episodes : s.episodes.slice(0, 1),
        })),
      }}
      available={available}
      season={season}
      episode={episode}
    />
  );
}
