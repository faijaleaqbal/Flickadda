import type { Metadata } from 'next';
import { searchPageMetadata } from '@/lib/seo';
import { Suspense } from 'react';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { SearchClient, type InitialSearchPayload } from '@/components/sites/nextmax/SearchClient';
import { SearchSkeleton } from '@/components/sites/nextmax/Skeletons';
import { parseFilters } from '@/lib/catalogueFilters';
import { executeSearch, getSearchFilterOptions } from '@/lib/searchServer';
import {
  parseSearchPage,
  parseSearchType,
  SEARCH_PAGE_SIZE,
  searchQueryKey,
} from '@/lib/searchQuery';

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  return searchPageMetadata(await searchParams);
}

type SearchParamValue = string | string[] | undefined;
interface SearchPageProps {
  searchParams: Promise<Record<string, SearchParamValue>>;
}

function firstString(value: SearchParamValue): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const resolved = await searchParams;
  const rawQuery = firstString(resolved.q).slice(0, 100);
  const trimmedQuery = rawQuery.trim();
  const activeType = parseSearchType(firstString(resolved.type));
  const filters = parseFilters(resolved);
  const page = parseSearchPage(firstString(resolved.page));
  const options = getSearchFilterOptions(activeType);

  let initialSearch: InitialSearchPayload | null = null;
  if (trimmedQuery) {
    initialSearch = {
      key: searchQueryKey(trimmedQuery, activeType, filters, page),
      result: await executeSearch(trimmedQuery, {
        type: activeType,
        limit: 60,
        filters,
        page,
        pageSize: SEARCH_PAGE_SIZE,
      }),
    };
  }

  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={<SearchSkeleton />}>
          <SearchClient initialSearch={initialSearch} options={options} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
