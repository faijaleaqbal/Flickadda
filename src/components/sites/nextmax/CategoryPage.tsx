import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { loadFullLibrary, loadLatestLibrary } from '@/lib/movieCatalogue.server';
import { hasActiveFilters, parseFilters } from '@/lib/catalogueFilters';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { publicMetadata } from '@/lib/seo';
import { CatalogueGridClient, KidsCatalogueClient } from './CatalogueGridClient';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

function libraryPage(value: unknown) {
  return /^[1-9]\d{0,4}$/.test(String(value)) && !Array.isArray(value) ? Number(value) : null;
}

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
  const page = libraryPage(query.page ?? 1) ?? 1;
  const [, name, description] = categories[category];
  const path = '/' + category + (page > 1 ? '?page=' + page : '');
  const metadata = publicMetadata(path, name + (page > 1 ? ' · Page ' + page : '') + ' — FlickAdda', description);
  // Sorted or filtered views can have different members.
  if (query.sort && (page > 1 || (category === 'movies' && query.sort !== 'latest'))) {
    return { ...metadata, alternates: undefined, robots: { index: false, follow: true } };
  }
  return metadata;
}

export async function CategoryPage({ category, searchParams }: CategoryProps & { category: Category }) {
  const query = await searchParams;
  const page = libraryPage(query.page ?? 1);
  if (!page) notFound();
  const sort = typeof query.sort === 'string' ? query.sort : undefined;
  const filters = parseFilters(query);
  const filtered = hasActiveFilters(filters);
  const [kind] = categories[category];
  const kidsMode = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';
  const totalPages = kind === 'kids'
    ? Math.max(1, Math.ceil((getKidsCatalogue().movies.length + getKidsCatalogue().shows.length) / 20))
    : getCataloguePage({ category: kind, kidsOnly: kidsMode }).totalPages;
  const liveSort = !filtered && !kidsMode && (kind === 'movie' || kind === 'tv')
    && (!sort || sort === 'latest' || sort === 'library');
  const live = liveSort
    ? await (sort === 'library' ? loadFullLibrary(kind, page) : loadLatestLibrary(kind, page))
    : undefined;
  if (!filtered && page > (live?.totalPages ?? (liveSort ? Infinity : totalPages))) notFound();

  return <>
    <SiteHeader />
    <main className="page page-body">
      {kind === 'kids' ? <KidsCatalogueClient page={page} filters={filters} />
        : <CatalogueGridClient live={live} category={kind} requestedPage={page} rawSort={sort} filters={filters} />}
    </main>
    <SiteFooter />
  </>;
}
