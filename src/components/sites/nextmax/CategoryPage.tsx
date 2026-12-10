import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { parseMovieFeedPage } from '@/lib/liveMovies';
import { loadLatestMovies } from '@/lib/movieCatalogue.server';
import { hasActiveFilters, parseFilters } from '@/lib/catalogueFilters';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { publicMetadata } from '@/lib/seo';
import { CatalogueGridClient, KidsCatalogueClient } from './CatalogueGridClient';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

const categories = {
  movies: ['movie', 'Movies', 'Browse recently added movies and explore popular, trending and top-rated films.'],
  shows: ['tv', 'TV Shows', 'Explore TV shows, browse popular and top-rated series, and find seasons and episodes.'],
  anime: ['anime', 'Anime', 'Discover Japanese animated movies and series, with title details and catalogue ratings.'],
  kids: ['kids', 'Kids Movies & Shows', 'Browse family movies and TV shows filtered by the FlickAdda Kids certification allowlist.'],
} as const;

type Category = keyof typeof categories;
export type CategoryProps = {
  searchParams: Promise<{
    sort?: string | string[];
    page?: string | string[];
    genre?: string | string[];
    decade?: string | string[];
    language?: string | string[];
    country?: string | string[];
    rating?: string | string[];
    runtime?: string | string[];
    release?: string | string[];
  }>;
};

export async function categoryMetadata(category: Category, { searchParams }: CategoryProps) {
  const query = await searchParams;
  const page = parseMovieFeedPage(query.page ?? 1) ?? 1;
  const [, name, description] = categories[category];
  const path = '/' + category + (page > 1 ? '?page=' + page : '');
  const metadata = publicMetadata(path, name + (page > 1 ? ' · Page ' + page : '') + ' — FlickAdda', description);
  // A sorted slice, or a saved movie list versus the live feed, can have different members.
  if (query.sort && (page > 1 || (category === 'movies' && query.sort !== 'latest'))) {
    return { ...metadata, alternates: undefined, robots: { index: false, follow: true } };
  }
  return metadata;
}

export async function CategoryPage({ category, searchParams }: CategoryProps & { category: Category }) {
  const query = await searchParams;
  const page = parseMovieFeedPage(query.page ?? 1);
  if (!page) notFound();
  const sort = typeof query.sort === 'string' ? query.sort : undefined;
  const filters = parseFilters(query);
  const filtered = hasActiveFilters(filters);
  const [kind] = categories[category];
  const kidsMode = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';
  const latest = kind === 'movie' && !kidsMode && !filtered && !['popular', 'trending', 'top'].includes(sort ?? '');
  const live = latest ? await loadLatestMovies(page) : null;
  const localTotalPages = kind === 'kids' ? 1 : getCataloguePage({ category: kind }).totalPages;
  const effectiveLive = live && live.totalPages >= page ? live : null;
  if (kind === 'kids') {
    const { movies, shows } = getKidsCatalogue();
    if (!filtered && (page - 1) * 20 >= movies.length + shows.length) notFound();
  } else if (!filtered) {
    const totalPages = effectiveLive?.totalPages ?? localTotalPages;
    if (page > totalPages) notFound();
  }

  return <>
    <SiteHeader />
    <main className="page page-body">
      {kind === 'kids' ? <KidsCatalogueClient page={page} filters={filters} />
        : <CatalogueGridClient category={kind} requestedPage={page} rawSort={sort} initialLive={effectiveLive} filters={filters} />}
    </main>
    <SiteFooter />
  </>;
}
