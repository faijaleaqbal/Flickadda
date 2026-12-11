import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getCataloguePage, getCataloguePool, getKidsCatalogue, getMediaItem } from '@/data/catalog';
import { loadFullLibrary, loadLatestLibrary } from '@/lib/movieCatalogue.server';
import {
  collectFilterOptions,
  filterItems,
  hasActiveFilters,
  paginate,
  parseFilters,
} from '@/lib/catalogueFilters';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { publicMetadata } from '@/lib/seo';
import type { CatalogueSort } from '@/types/nextmax';
import {
  CatalogueGridClient,
  KidsCatalogueClient,
  type CatalogueCategory,
  type ListingSort,
  type SortOption,
} from './CatalogueGridClient';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

const PAGE_SIZE = 20;
function libraryPage(value: unknown) {
  return /^[1-9]\d{0,4}$/.test(String(value)) && !Array.isArray(value) ? Number(value) : null;
}

const categories = {
  movies: ['movie', 'Movies', 'Browse recently added movies and explore popular, trending and top-rated films.'],
  shows: ['tv', 'TV Shows', 'Explore TV shows, browse popular and top-rated series, and find seasons and episodes.'],
  anime: ['anime', 'Anime', 'Discover Japanese animated movies and series, with title details and catalogue ratings.'],
  kids: ['kids', 'Kids Movies & Shows', 'Browse family movies and TV shows filtered by age certification and genre.'],
} as const;

const SORTS_BY_CATEGORY: Record<CatalogueCategory, SortOption[]> = {
  movie: [
    { value: 'latest', label: 'LATEST ADDED' },
    { value: 'library', label: 'FULL LIBRARY' },
    { value: 'popular', label: 'POPULAR' },
    { value: 'trending', label: 'TRENDING' },
    { value: 'top', label: 'TOP RATED' },
  ],
  tv: [
    { value: 'latest', label: 'LATEST ADDED' },
    { value: 'library', label: 'FULL LIBRARY' },
    { value: 'popular', label: 'POPULAR' },
    { value: 'trending', label: 'TRENDING' },
    { value: 'top', label: 'TOP RATED' },
  ],
  anime: [
    { value: 'popular', label: 'POPULAR' },
    { value: 'top', label: 'TOP RATED' },
  ],
};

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
    ? Math.max(1, Math.ceil((getKidsCatalogue().movies.length + getKidsCatalogue().shows.length) / PAGE_SIZE))
    : getCataloguePage({ category: kind, kidsOnly: kidsMode }).totalPages;
  const liveSort = !filtered && !kidsMode && (kind === 'movie' || kind === 'tv')
    && (!sort || sort === 'latest' || sort === 'library');
  const rawLive = liveSort
    ? await (sort === 'library' ? loadFullLibrary(kind, page) : loadLatestLibrary(kind, page))
    : undefined;
  if (!filtered && page > (rawLive?.totalPages ?? (liveSort ? Infinity : totalPages))) notFound();

  const live = rawLive
    ? {
        ...rawLive,
        items: rawLive.items.map((item) => {
          const card = getMediaItem(item.type, item.id);
          if (!card || card.title.toLowerCase() !== item.title.toLowerCase()) return item;
          return {
            ...item,
            posterPath: card.posterPath ?? item.posterPath,
            rating: card.rating ?? item.rating,
            voteCount: card.voteCount || item.voteCount,
            releaseDate: card.releaseDate || item.releaseDate,
            status: card.status || item.status,
            certification: card.certification || item.certification,
            year: card.year || item.year,
          };
        }),
      }
    : rawLive;

  if (kind === 'kids') {
    const catalogue = getKidsCatalogue();
    const basePool = [...catalogue.movies, ...catalogue.shows];
    const options = collectFilterOptions(basePool);
    const pool = filterItems(basePool, filters);
    const paged = paginate(pool, page, PAGE_SIZE);
    return (
      <>
        <SiteHeader />
        <main className="page page-body">
          <KidsCatalogueClient
            paged={paged}
            options={options}
            filters={filters}
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  const allSorts = SORTS_BY_CATEGORY[kind];
  const sorts = kidsMode
    ? allSorts.filter(({ value }) => value !== 'latest' && value !== 'library')
    : allSorts;
  const defaultSort: ListingSort = kind !== 'anime' && !kidsMode ? 'latest' : 'popular';
  const activeSort = sorts.find(({ value }) => value === sort)?.value ?? defaultSort;
  const providerView = !kidsMode && live !== undefined;
  const basePool = providerView ? [] : getCataloguePool({ category: kind, sort: 'popular', kidsOnly: kidsMode });
  const options = collectFilterOptions(basePool);
  const catalogueSort: CatalogueSort = activeSort === 'library' ? 'latest' : activeSort;
  const paged = providerView
    ? live ?? { items: [], page, totalPages: 1, totalItems: null }
    : paginate(
        filterItems(getCataloguePool({ category: kind, sort: catalogueSort, kidsOnly: kidsMode }), filters),
        page,
        PAGE_SIZE
      );

  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <CatalogueGridClient
          category={kind}
          sorts={sorts}
          activeSort={activeSort}
          defaultSort={defaultSort}
          providerView={providerView}
          hasLive={Boolean(live)}
          paged={paged}
          options={options}
          filters={filters}
          initialKidsMode={kidsMode}
        />
      </main>
      <SiteFooter />
    </>
  );
}
