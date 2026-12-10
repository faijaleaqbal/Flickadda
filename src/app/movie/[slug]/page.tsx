import { TitleRoutePage, titleRouteMetadata } from '@/components/sites/nextmax/TitleRoutePage';

interface MovieRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: MovieRouteProps) {
  const { slug } = await params;
  return titleRouteMetadata('movie', slug);
}

export default async function MovieTitlePage({ params }: MovieRouteProps) {
  const { slug } = await params;
  return <TitleRoutePage type="movie" segment={slug} />;
}
