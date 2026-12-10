import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { SearchClient, type InitialSearchPayload } from '@/components/sites/nextmax/SearchClient';
import { SearchSkeleton } from '@/components/sites/nextmax/Skeletons';
import type { CatalogueFilter } from '@/lib/classification';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { searchCatalogue } from '@/lib/search';

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  title: 'Search',
};

interface SearchPageProps {
  searchParams: Promise<{ q?: string | string[]; type?: string | string[] }>;
}

function firstString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const resolved = await searchParams;
  const rawQuery = firstString(resolved.q).slice(0, 100);
  const trimmedQuery = rawQuery.trim();
  const rawType = firstString(resolved.type);
  const activeType: CatalogueFilter =
    rawType === 'movie' || rawType === 'tv' || rawType === 'anime' || rawType === 'kids'
      ? rawType
      : 'all';
  const kidsOnly = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';

  let initialSearch: InitialSearchPayload | null = null;
  if (trimmedQuery) {
    const key = new URLSearchParams({ q: trimmedQuery, type: activeType }).toString();
    initialSearch = {
      key,
      kidsOnly,
      result: searchCatalogue(ALL_MEDIA_ITEMS, trimmedQuery, {
        type: activeType,
        kidsOnly,
        limit: 60,
      }),
    };
  }

  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={<SearchSkeleton />}>
          <SearchClient initialSearch={initialSearch} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
