import type { Metadata } from 'next';
import { searchPageMetadata } from '@/lib/seo';
import { Suspense } from 'react';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { SearchClient } from '@/components/sites/nextmax/SearchClient';
import { SearchSkeleton } from '@/components/sites/nextmax/Skeletons';
import { getSearchFilterOptions } from '@/lib/searchServer';
import { parseSearchType } from '@/lib/searchQuery';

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
  const activeType = parseSearchType(firstString(resolved.type));
  const options = getSearchFilterOptions(activeType);

  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={<SearchSkeleton />}>
          <SearchClient options={options} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
