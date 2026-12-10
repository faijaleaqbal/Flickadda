import { HomeCatalogue } from '@/components/sites/nextmax/HomeCatalogue';
import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';

export const metadata = publicMetadata('/', 'FlickAdda | Movies, TV Shows & Anime Catalogue',
  'Explore movies, TV shows and anime on FlickAdda. Browse featured titles, discover series and save favourites to your watchlist.');

export default function HomePage() {
  return <>
    <JsonLd data={{ '@type': 'WebSite', name: 'FlickAdda', url: SITE_ORIGIN + '/' }} />
    <HomeCatalogue />
  </>;
}
