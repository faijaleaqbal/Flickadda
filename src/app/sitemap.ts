import type { MetadataRoute } from 'next';
import { ALL_MEDIA_ITEMS, getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { LEGAL_PAGES } from '@/data/legal';
import { SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';
import {
  getLatestMediaLastModified,
  getTitleLastModified,
  parseLegalUpdatedAt,
} from '@/lib/titleAvailability';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const todayDate = new Date(`${todayIso}T00:00:00.000Z`);

  const catalogLatest = getLatestMediaLastModified(
    ALL_MEDIA_ITEMS,
    todayIso,
    todayDate,
    todayDate
  );
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();

  const addEntry = (
    path: string,
    lastModified: Date,
    changeFrequency: 'daily' | 'weekly' = 'weekly',
    priority = 0.7
  ) => {
    if (entries.has(path)) return;
    entries.set(path, {
      url: new URL(path, SITE_ORIGIN).href,
      lastModified,
      changeFrequency,
      priority,
    });
  };

  addEntry('/', catalogLatest, 'daily', 1);
  addEntry('/calendar', todayDate, 'daily', 0.7);
  addEntry('/credits', parseLegalUpdatedAt(LEGAL_PAGES.credits.updatedAt, todayDate));
  addEntry('/privacy', parseLegalUpdatedAt(LEGAL_PAGES.privacy.updatedAt, todayDate));
  addEntry('/terms', parseLegalUpdatedAt(LEGAL_PAGES.terms.updatedAt, todayDate));
  addEntry('/dmca', parseLegalUpdatedAt(LEGAL_PAGES.dmca.updatedAt, todayDate));
  addEntry('/contact', parseLegalUpdatedAt(LEGAL_PAGES.privacy.updatedAt, todayDate));

  const categorySpecs: Array<{ route: string; category: 'movie' | 'tv' | 'anime' }> = [
    { route: 'movies', category: 'movie' },
    { route: 'shows', category: 'tv' },
    { route: 'anime', category: 'anime' },
  ];

  for (const { route, category } of categorySpecs) {
    const first = getCataloguePage({ category, page: 1 });
    addEntry(
      `/${route}`,
      getLatestMediaLastModified(first.items, todayIso, todayDate, catalogLatest)
    );
    for (let page = 2; page <= first.totalPages; page++) {
      const pageData = getCataloguePage({ category, page });
      addEntry(
        `/${route}?page=${page}`,
        getLatestMediaLastModified(pageData.items, todayIso, todayDate, catalogLatest)
      );
    }
  }

  const kids = getKidsCatalogue();
  const kidsItems = [...kids.movies, ...kids.shows];
  const kidsPages = Math.max(1, Math.ceil(kidsItems.length / 20));
  for (let page = 1; page <= kidsPages; page++) {
    const slice = kidsItems.slice((page - 1) * 20, page * 20);
    const path = page === 1 ? '/kids' : `/kids?page=${page}`;
    addEntry(path, getLatestMediaLastModified(slice, todayIso, todayDate, catalogLatest));
  }

  for (const item of ALL_MEDIA_ITEMS) {
    addEntry(
      titlePath(item.type, item.id, item.title),
      getTitleLastModified(item, todayIso, todayDate)
    );
  }

  return Array.from(entries.values());
}
