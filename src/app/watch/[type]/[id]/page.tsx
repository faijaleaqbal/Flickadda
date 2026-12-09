import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { WatchPlayerClient } from '@/components/sites/nextmax/WatchPlayerClient';
import { getTitleDetail } from '@/data/catalog';
import type { MediaType } from '@/types/nextmax';

interface WatchPageProps {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ season?: string; episode?: string }>;
}

function parseWatchParams(type: string, id: string): { type: MediaType; id: number } | null {
  if (type !== 'movie' && type !== 'tv') return null;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;
  return { type, id: numericId };
}

export async function generateMetadata({
  params,
}: WatchPageProps): Promise<Metadata> {
  const { type, id } = await params;
  const parsed = parseWatchParams(type, id);
  if (!parsed) return { title: 'Player Not Found' };

  const detail = getTitleDetail(parsed.type, parsed.id);
  if (!detail) return { title: 'Player Not Found' };

  return {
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

  const detail = getTitleDetail(parsed.type, parsed.id);
  if (!detail) notFound();

  let season = 1;
  let episode = 1;

  if (detail.type === 'tv' && detail.seasons.length > 0) {
    const requestedSeason = Number(resolvedSearch.season ?? '1');
    const matchedSeason =
      detail.seasons.find((s) => s.seasonNumber === requestedSeason) ??
      detail.seasons[0];
    season = matchedSeason.seasonNumber;

    const requestedEpisode = Number(resolvedSearch.episode ?? '1');
    const matchedEpisode =
      matchedSeason.episodes.find((ep) => ep.episodeNumber === requestedEpisode) ??
      matchedSeason.episodes[0];
    episode = matchedEpisode?.episodeNumber ?? 1;
  }

  return (
    <WatchPlayerClient detail={detail} season={season} episode={episode} />
  );
}
