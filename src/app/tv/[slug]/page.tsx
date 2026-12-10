import { TitleRoutePage, titleRouteMetadata } from '@/components/sites/nextmax/TitleRoutePage';

interface TvRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TvRouteProps) {
  const { slug } = await params;
  return titleRouteMetadata('tv', slug);
}

export default async function TvTitlePage({ params }: TvRouteProps) {
  const { slug } = await params;
  return <TitleRoutePage type="tv" segment={slug} />;
}
