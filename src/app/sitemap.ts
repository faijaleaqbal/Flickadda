import { statSync } from 'node:fs';
import path from 'node:path';
import type { MetadataRoute } from 'next';
import { ALL_MEDIA_ITEMS, getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { LEGAL_PAGES } from '@/data/legal';
import { SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';
import { parseLegalUpdatedAt } from '@/lib/titleAvailability';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const todayDate = new Date(`${todayIso}T00:00:00.000Z`);

  const mtimeCache = new Map<string, Date | null>();
  const getFileMtime = (relPath: string): Date | null => {
    if (mtimeCache.has(relPath)) return mtimeCache.get(relPath) ?? null;
    try {
      const mtime = statSync(path.join(/*turbopackIgnore: true*/ process.cwd(), relPath)).mtime;
      mtimeCache.set(relPath, mtime);
      return mtime;
    } catch {
      mtimeCache.set(relPath, null);
      return null;
    }
  };

  const latestMtime = (relPaths: readonly string[], fallback: Date): Date => {
    let latestMs = 0;
    for (const relPath of relPaths) {
      const mtime = getFileMtime(relPath);
      if (mtime && mtime.getTime() > latestMs) {
        latestMs = mtime.getTime();
      }
    }
    return latestMs > 0 ? new Date(latestMs) : fallback;
  };

  const entries = new Map<string, MetadataRoute.Sitemap[number]>();

  const addEntry = (
    routePath: string,
    lastModified: Date,
    changeFrequency: 'daily' | 'weekly' = 'weekly',
    priority = 0.7
  ) => {
    if (entries.has(routePath)) return;
    entries.set(routePath, {
      url: new URL(routePath, SITE_ORIGIN).href,
      lastModified,
      changeFrequency,
      priority,
    });
  };

  const catalogFiles = [
    'src/data/catalog.ts',
    'src/data/catalogExtra.generated.ts',
  ] as const;

  addEntry(
    '/',
    latestMtime(
      [
        'src/app/page.tsx',
        'src/components/sites/nextmax/HomeCatalogue.tsx',
        'src/lib/homeRails.ts',
        ...catalogFiles,
      ],
      todayDate
    ),
    'daily',
    1
  );
  addEntry(
    '/calendar',
    latestMtime(['src/app/calendar/page.tsx', ...catalogFiles], todayDate),
    'daily',
    0.7
  );
  addEntry(
    '/credits',
    latestMtime(
      ['src/app/credits/page.tsx', 'src/data/legal.ts'],
      parseLegalUpdatedAt(LEGAL_PAGES.credits.updatedAt, todayDate)
    )
  );
  addEntry(
    '/privacy',
    latestMtime(
      ['src/app/privacy/page.tsx', 'src/data/legal.ts'],
      parseLegalUpdatedAt(LEGAL_PAGES.privacy.updatedAt, todayDate)
    )
  );
  addEntry(
    '/terms',
    latestMtime(
      ['src/app/terms/page.tsx', 'src/data/legal.ts'],
      parseLegalUpdatedAt(LEGAL_PAGES.terms.updatedAt, todayDate)
    )
  );
  addEntry(
    '/dmca',
    latestMtime(
      ['src/app/dmca/page.tsx', 'src/data/legal.ts'],
      parseLegalUpdatedAt(LEGAL_PAGES.dmca.updatedAt, todayDate)
    )
  );
  addEntry(
    '/contact',
    latestMtime(['src/app/contact/page.tsx', 'src/lib/siteConfig.ts'], todayDate)
  );

  const categorySpecs: Array<{ route: string; category: 'movie' | 'tv' | 'anime' }> = [
    { route: 'movies', category: 'movie' },
    { route: 'shows', category: 'tv' },
    { route: 'anime', category: 'anime' },
  ];

  for (const { route, category } of categorySpecs) {
    const first = getCataloguePage({ category, page: 1 });
    const categoryModDate = latestMtime(
      [
        `src/app/${route}/page.tsx`,
        'src/components/sites/nextmax/CategoryPage.tsx',
        'src/components/sites/nextmax/CatalogueGridClient.tsx',
        ...catalogFiles,
      ],
      todayDate
    );
    addEntry(`/${route}`, categoryModDate);
    for (let page = 2; page <= first.totalPages; page++) {
      addEntry(`/${route}?page=${page}`, categoryModDate);
    }
  }

  const kids = getKidsCatalogue();
  const kidsItems = [...kids.movies, ...kids.shows];
  const kidsPages = Math.max(1, Math.ceil(kidsItems.length / 20));
  const kidsModDate = latestMtime(
    ['src/app/kids/page.tsx', 'src/data/kidsCatalog.ts', ...catalogFiles],
    todayDate
  );
  for (let page = 1; page <= kidsPages; page++) {
    const routePath = page === 1 ? '/kids' : `/kids?page=${page}`;
    addEntry(routePath, kidsModDate);
  }

  const movieDetailModDate = latestMtime(
    [
      'src/app/movie/[slug]/page.tsx',
      'src/components/sites/nextmax/TitleRoutePage.tsx',
      'src/data/catalogDetails.ts',
      ...catalogFiles,
    ],
    todayDate
  );
  const tvDetailModDate = latestMtime(
    [
      'src/app/tv/[slug]/page.tsx',
      'src/components/sites/nextmax/TitleRoutePage.tsx',
      'src/data/catalogDetails.ts',
      ...catalogFiles,
    ],
    todayDate
  );
  const breakingBadModDate = latestMtime(
    ['src/data/breakingBadEpisodes.generated.ts'],
    tvDetailModDate
  );

  for (const item of ALL_MEDIA_ITEMS) {
    let lastMod = item.type === 'movie' ? movieDetailModDate : tvDetailModDate;
    if (item.type === 'tv' && item.id === 1396 && breakingBadModDate > lastMod) {
      lastMod = breakingBadModDate;
    }
    addEntry(titlePath(item.type, item.id, item.title), lastMod);
  }

  return Array.from(entries.values());
}
