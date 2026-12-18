import type { Metadata } from 'next';
import { CategoryPage, type CategoryProps } from '@/components/sites/nextmax/CategoryPage';
import { EMPTY_RANKED_FILTERS, libraryIndex, paginateRankedIndex } from '@/lib/rankedIndexes.server';
import { catalogueListingMetadata } from '@/lib/seo';

export async function generateMetadata({ searchParams }: CategoryProps): Promise<Metadata> {
  const query = await searchParams;
  const rawPage = Array.isArray(query.page) ? query.page[0] : query.page;
  let clampedPage: number | undefined;
  if (rawPage && /^[1-9]\d{0,4}$/.test(rawPage) && !query.sort) {
    clampedPage = paginateRankedIndex(libraryIndex('movie'), EMPTY_RANKED_FILTERS, Number(rawPage), 20).page;
  }
  return catalogueListingMetadata('movies', query, { clampedPage });
}

function withDefaultLibrarySort(props: CategoryProps): CategoryProps {
  return {
    ...props,
    searchParams: props.searchParams.then((params) =>
      params.sort ? params : { ...params, sort: 'library' }
    ),
  };
}

export default function Page(props: CategoryProps) {
  return <CategoryPage category="movies" {...withDefaultLibrarySort(props)} />;
}
