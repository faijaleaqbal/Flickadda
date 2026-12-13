import { notFound, redirect } from 'next/navigation';
import { getCataloguePage, getCataloguePool, getMediaItem } from '@/data/catalog';
import { loadFullLibrary, loadLatestLibrary } from '@/lib/movieCatalogue.server';
import {
  collectFilterOptions,
  EMPTY_FILTERS,
  filterItems,
  hasActiveFilters,
  languageLabel,
  paginate,
  parseFilters,
} from '@/lib/catalogueFilters';
import { publicMetadata } from '@/lib/seo';
import type { CatalogueSort } from '@/types/nextmax';
import {
  CatalogueGridClient,
  type CatalogueCategory,
  type ListingSort,
  type SortOption,
} from './CatalogueGridClient';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

const PAGE_SIZE = 20;
const INDIAN_LANGUAGES = ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa'] as const;

function libraryPage(value: unknown) {
  return /^[1-9]\d{0,4}$/.test(String(value)) && !Array.isArray(value) ? Number(value) : null;
}

const categories = {
  movies: ['movie', 'Movies', 'Browse recently added movies and explore popular, trending and top-rated films.'],
  shows: ['tv', 'TV Shows', 'Explore TV shows, browse popular and top-rated series, and find seasons and episodes.'],
} as const;

const SORT_OPTIONS: SortOption[] = [
  { value: 'latest', label: 'LATEST ADDED' },
  { value: 'library', label: 'FULL LIBRARY' },
  { value: 'popular', label: 'POPULAR' },
  { value: 'trending', label: 'TRENDING' },
  { value: 'top', label: 'TOP RATED' },
];

const SORTS_BY_CATEGORY: Record<CatalogueCategory, SortOption[]> = {
  movie: SORT_OPTIONS,
  tv: SORT_OPTIONS,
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
  const totalPages = getCataloguePage({ category: kind }).totalPages;
  const supportsProviderLibrary = kind === 'movie' || kind === 'tv';
  const liveSort = supportsProviderLibrary && !filtered && (!sort || sort === 'latest' || sort === 'library');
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

  const sorts = SORTS_BY_CATEGORY[kind];
  const defaultSort: ListingSort = 'latest';
  // An unrecognised ?sort= value must land on the default view, not silently
  // relabel curated data with a "Latest additions" heading.
  if (sort && !sorts.some(({ value }) => value === sort)) {
    redirect('/' + category);
  }
  const activeSort = sorts.find(({ value }) => value === sort)?.value ?? defaultSort;
  const providerView = live !== undefined;
  // Filter option counts come from the pool the page actually lists, so the
  // per-country counts always sum to the total shown for the active sort.
  const catalogueSort: CatalogueSort = activeSort === 'library' ? 'latest' : activeSort;
  const sortedPool = providerView
    ? []
    : getCataloguePool({ category: kind, sort: catalogueSort });
  const publishedPool = providerView ? [] : filterItems(sortedPool, EMPTY_FILTERS);
  const options = collectFilterOptions(publishedPool);
  const publishedMoviePool = kind === 'movie'
    ? filterItems(getCataloguePool({ category: 'movie', sort: 'popular' }), EMPTY_FILTERS)
    : [];
  const languageDiscovery = INDIAN_LANGUAGES.map((code) => ({
    code,
    label: languageLabel(code),
    count: publishedMoviePool.filter((item) => item.originalLanguage.toLowerCase() === code).length,
  })).filter((entry) => entry.count > 0);
  const paged = providerView
    ? live ?? { items: [], page, totalPages: 1, totalItems: null }
    : paginate(
        filterItems(sortedPool, filters),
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
          languageDiscovery={kind === 'movie' ? languageDiscovery : undefined}
        />
      </main>
      <SiteFooter />
    </>
  );
}
