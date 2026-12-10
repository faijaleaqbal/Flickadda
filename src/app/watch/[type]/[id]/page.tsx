import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { WatchPlayerClient } from '@/components/sites/nextmax/WatchPlayerClient';
import { resolveTitleDetail } from '@/lib/movieCatalogue.server';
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

  const detail = await resolveTitleDetail(parsed.type, parsed.id);
  if (!detail) return { title: 'Player Not Found' };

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

  const detail = await resolveTitleDetail(parsed.type, parsed.id);
  if (!detail) notFound();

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

  return (
    <WatchPlayerClient
      key={`${detail.type}:${detail.id}:${season}:${episode}`}
      detail={detail}
      season={season}
      episode={episode}
    />
  );
}
