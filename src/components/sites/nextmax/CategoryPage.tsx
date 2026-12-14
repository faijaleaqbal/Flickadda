import { notFound, redirect } from 'next/navigation';
import { getCataloguePage, getCataloguePool, getMediaItem } from '@/data/catalog';
import { loadFullLibrary, loadLatestLibrary } from '@/lib/movieCatalogue.server';
import {
  buildCatalogueHref,
  CATALOGUE_DECADES,
  collectFilterOptions,
  EMPTY_FILTERS,
  filterItems,
  facetKey,
  hasActiveFilters,
  languageLabel,
  paginate,
  parseFilters,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import { countryLabel } from '@/lib/countries';
import {
  libraryIndex,
  loadRankedIndex,
  paginateRankedIndex,
  resolveRankedCard,
} from '@/lib/rankedIndexes.server';
import { publicMetadata } from '@/lib/seo';
import { withTmdbVotesAll } from '@/lib/tmdbVotes.server';
import type { CatalogueSort } from '@/types/nextmax';
import type { RankedFacets, RankedIndex, RankedSort } from '@/types/ranked';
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

const RANKED_SORT_BY_LISTING: Partial<Record<ListingSort, RankedSort>> = {
  latest: 'latest',
  popular: 'popular',
  trending: 'trending',
  top: 'top-rated',
};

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

/** Filter menus for an index-backed list come from its precomputed facets. */
function rankedFilterOptions(facets: RankedFacets): FilterOptions {
  const countryOptions = facets.countries.map(({ value, count }) => ({
    code: value,
    label: countryLabel(value),
    count,
  }));
  const decades = new Set<string>([
    ...facets.decades.map(({ value }) => value),
    ...CATALOGUE_DECADES,
  ]);
  return {
    genres: facets.genres.map(({ value }) => value),
    decades: [...decades].sort((a, b) => Number(b) - Number(a)),
    languages: facets.languages.map(({ value }) => value),
    countries: countryOptions.map((option) => option.code),
    countryOptions,
    countryCounts: Object.fromEntries(countryOptions.map((option) => [option.code, option.count])),
    hasCountryData: countryOptions.length > 0,
  };
}

function indianLanguageDiscovery(
  source: RankedFacets | null,
  counts?: Map<string, number>
): Array<{ code: string; label: string; count: number }> | undefined {
  const entries = INDIAN_LANGUAGES.map((code) => ({
    code,
    label: languageLabel(code),
    count: source
      ? source.languages.find((facet) => facetKey('language', facet.value) === facetKey('language', code))?.count ?? 0
      : counts?.get(code) ?? 0,
  })).filter((entry) => entry.count > 0);
  return entries.length > 0 ? entries : undefined;
}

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

/** A page past the end is redirected to the clamped page, so the title must clamp too. */
async function clampedListingPage(
  kind: CatalogueCategory,
  page: number,
  query: Record<string, string | string[] | undefined>
): Promise<number> {
  if (page <= 1) return page;
  const rawSort = typeof query.sort === 'string' ? query.sort : undefined;
  const sort = rawSort === 'top-rated' ? 'top' : rawSort;
  const activeSort = SORTS_BY_CATEGORY[kind].find((option) => option.value === sort)?.value ?? 'latest';
  const rankedSort = RANKED_SORT_BY_LISTING[activeSort];
  const index = rankedSort ? await loadRankedIndex(kind, rankedSort) : libraryIndex(kind);
  if (!index) return page;
  const filters = parseFilters(query as Parameters<typeof parseFilters>[0]);
  return paginateRankedIndex(index, filters, page, PAGE_SIZE).page;
}

export async function categoryMetadata(category: Category, { searchParams }: CategoryProps) {
  const query = await searchParams;
  const requestedPage = libraryPage(query.page ?? 1) ?? 1;
  const [kind, name, description] = categories[category];
  const page = await clampedListingPage(kind, requestedPage, query);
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
  const rawSort = typeof query.sort === 'string' ? query.sort : undefined;
  const sort = rawSort === 'top-rated' ? 'top' : rawSort;
  const filters = parseFilters(query);
  const filtered = hasActiveFilters(filters);
  const [kind] = categories[category];

  const sorts = SORTS_BY_CATEGORY[kind];
  const defaultSort: ListingSort = 'latest';
  // An unrecognised ?sort= value must land on the default view, not silently
  // relabel curated data with a "Latest additions" heading.
  if (sort && !sorts.some(({ value }) => value === sort)) {
    redirect('/' + category);
  }
  const activeSort = sorts.find(({ value }) => value === sort)?.value ?? defaultSort;

  const rankedSort = RANKED_SORT_BY_LISTING[activeSort] ?? null;
  const activeIndex = rankedSort ? await loadRankedIndex(kind, rankedSort) : libraryIndex(kind);

  const totalPages = getCataloguePage({ category: kind }).totalPages;
  const supportsProviderLibrary = kind === 'movie' || kind === 'tv';
  const liveSort =
    !activeIndex &&
    supportsProviderLibrary &&
    !filtered &&
    (!sort || sort === 'latest' || sort === 'library');
  const rawLive = liveSort
    ? await (sort === 'library' ? loadFullLibrary(kind, page) : loadLatestLibrary(kind, page))
    : undefined;
  if (!filtered && !activeIndex && page > (rawLive?.totalPages ?? (liveSort ? Infinity : totalPages))) {
    notFound();
  }

  const live = rawLive
    ? {
        ...rawLive,
        items: await withTmdbVotesAll(
          await Promise.all(
            rawLive.items.map(async (item) => {
              const card = getMediaItem(item.type, item.id);
              if (!card || card.title.toLowerCase() !== item.title.toLowerCase()) return item;
              // Artwork and dates can come from the curated record; score and
              // vote count are resolved from TMDB below, never from a second source.
              return {
                ...item,
                posterPath: card.posterPath ?? item.posterPath,
                releaseDate: card.releaseDate || item.releaseDate,
                status: card.status || item.status,
                certification: card.certification || item.certification,
                year: card.year || item.year,
              };
            })
          )
        ),
      }
    : rawLive;

  const providerView = live !== undefined;

  let paged: {
    items: ReturnType<typeof resolveRankedCard>[];
    page: number;
    totalPages: number;
    totalItems: number | null;
  };
  let options: FilterOptions;
  let indexBacked = false;
  let chipFacets: RankedFacets | null = null;
  let rankedBasis: RankedIndex['basis'] = null;
  const catalogueSort: CatalogueSort = activeSort === 'library' ? 'latest' : activeSort;

  if (activeIndex) {
    const view = paginateRankedIndex(activeIndex, filters, page, PAGE_SIZE);
    paged = {
      items: view.items.map(resolveRankedCard),
      page: view.page,
      totalPages: view.totalPages,
      totalItems: view.totalItems,
    };
    options = rankedFilterOptions(view.facets);
    if (kind === 'movie') {
      chipFacets = filters.language
        ? paginateRankedIndex(activeIndex, { ...filters, language: '' }, 1).facets
        : view.facets;
    }
    indexBacked = true;
    rankedBasis = activeIndex.basis;
  } else {
    // Filter option counts come from the pool the page actually lists, so the
    // per-country counts always sum to the total shown for the active sort.
    const sortedPool = providerView
      ? []
      : getCataloguePool({ category: kind, sort: catalogueSort });
    const publishedPool = providerView ? [] : filterItems(sortedPool, EMPTY_FILTERS);
    options = collectFilterOptions(publishedPool);
    paged = providerView
      ? live ?? { items: [], page, totalPages: 1, totalItems: null }
      : paginate(filterItems(sortedPool, filters), page, PAGE_SIZE);
  }

  // An out-of-range page is clamped by the pagers, but the document title is
  // built from the URL. Redirect to the clamped page so URL, heading and title
  // agree instead of saying "Page 50" while showing page 20.
  if (paged.page !== page) {
    redirect(
      buildCatalogueHref(
        '/' + category,
        filters,
        paged.page,
        1,
        activeSort !== defaultSort ? { sort: activeSort } : {}
      )
    );
  }

  let languageDiscovery;
  if (kind === 'movie') {
    if (chipFacets) {
      languageDiscovery = indianLanguageDiscovery(chipFacets);
    } else if (!providerView && !activeIndex) {
      const publishedMoviePool = filterItems(
        getCataloguePool({ category: 'movie', sort: catalogueSort }),
        { ...filters, language: '' }
      );
      const counts = new Map<string, number>();
      for (const item of publishedMoviePool) {
        const code = (item.originalLanguage || '').toLowerCase();
        counts.set(code, (counts.get(code) ?? 0) + 1);
      }
      languageDiscovery = indianLanguageDiscovery(null, counts);
    }
    // A provider-backed full-library page has no per-language totals for the
    // whole feed, so it shows no chip counts rather than curated ones.
  }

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
          indexBacked={indexBacked}
          rankedBasis={rankedBasis}
        />
      </main>
      <SiteFooter />
    </>
  );
}
