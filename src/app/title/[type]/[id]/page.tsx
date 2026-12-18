import { notFound, permanentRedirect } from 'next/navigation';
import { resolveTitleDetail } from '@/lib/movieCatalogue.server';
import { privateMetadata } from '@/lib/seo';
import { titlePath } from '@/lib/slug';
import type { MediaType } from '@/types/nextmax';

export const metadata = privateMetadata(
  null,
  'Title Redirect | MovieDekho',
  'Redirecting to the canonical MovieDekho title page.'
);

interface LegacyTitlePageProps {
  params: Promise<{ type: string; id: string }>;
}

function parseLegacyParams(type: string, id: string): { type: MediaType; id: number } | null {
  if (type !== 'movie' && type !== 'tv') return null;
  const numericId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(numericId)) return null;
  return { type, id: numericId };
}

export default async function LegacyTitlePage({ params }: LegacyTitlePageProps) {
  const { type, id } = await params;
  const parsed = parseLegacyParams(type, id);
  if (!parsed) notFound();

  const detail = await resolveTitleDetail(parsed.type, parsed.id);
  if (!detail) notFound();

  permanentRedirect(titlePath(parsed.type, detail.id, detail.title));
}
