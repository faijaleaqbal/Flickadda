import type { Metadata } from 'next';
import { TitleRoutePage, titleRouteMetadata } from '@/components/sites/nextmax/TitleRoutePage';
import { NOINDEX_ROBOTS } from '@/lib/seo';

interface TvRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TvRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const meta = await titleRouteMetadata('tv', slug);
  if (!meta.description) {
    return {
      title: { absolute: 'Title Not Found | MovieDekho' },
      description: 'The requested TV show could not be found in the MovieDekho catalogue.',
      robots: NOINDEX_ROBOTS,
    };
  }
  return meta;
}

export default async function TvTitlePage({ params }: TvRouteProps) {
  const { slug } = await params;
  return <TitleRoutePage type="tv" segment={slug} />;
}
