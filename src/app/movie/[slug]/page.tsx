import type { Metadata } from 'next';
import { TitleRoutePage, titleRouteMetadata } from '@/components/sites/nextmax/TitleRoutePage';
import { NOINDEX_ROBOTS } from '@/lib/seo';

interface MovieRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: MovieRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const meta = await titleRouteMetadata('movie', slug);
  if (!meta.description) {
    return {
      title: { absolute: 'Title Not Found | MovieDekho' },
      description: 'The requested movie could not be found in the MovieDekho catalogue.',
      robots: NOINDEX_ROBOTS,
    };
  }
  return meta;
}

export default async function MovieTitlePage({ params }: MovieRouteProps) {
  const { slug } = await params;
  return <TitleRoutePage type="movie" segment={slug} />;
}
