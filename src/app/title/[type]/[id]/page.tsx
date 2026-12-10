import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TitleDetailClient } from '@/components/sites/nextmax/TitleDetailClient';
import { resolveTitleDetail } from '@/lib/movieCatalogue.server';
import type { MediaType } from '@/types/nextmax';

interface TitlePageProps {
  params: Promise<{ type: string; id: string }>;
}

function parseTitleParams(type: string, id: string): { type: MediaType; id: number } | null {
  if (type !== 'movie' && type !== 'tv') return null;
  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numericId)) return null;
  return { type, id: numericId };
}

export async function generateMetadata({
  params,
}: TitlePageProps): Promise<Metadata> {
  const { type, id } = await params;
  const parsed = parseTitleParams(type, id);
  if (!parsed) return { title: 'Title Not Found' };

  const detail = await resolveTitleDetail(parsed.type, parsed.id);
  if (!detail) return { title: 'Title Not Found' };

  return publicMetadata(`/title/${type}/${id}`, `${detail.title} — FlickAdda`,
    detail.overview || `Explore ${detail.title} on FlickAdda.`, detail.posterPath || detail.backdropPath);
}

export default async function TitleDetailPage({ params }: TitlePageProps) {
  const { type, id } = await params;
  const parsed = parseTitleParams(type, id);
  if (!parsed) notFound();

  const detail = await resolveTitleDetail(parsed.type, parsed.id);
  if (!detail) notFound();

  return <>
    <JsonLd data={{
      '@type': type === 'movie' ? 'Movie' : 'TVSeries',
      name: detail.title, url: `${SITE_ORIGIN}/title/${type}/${id}`,
      ...(detail.overview && { description: detail.overview }),
      ...(detail.genres.length > 0 && { genre: detail.genres }),
    }} />
    <TitleDetailClient detail={detail} />
  </>;
}
