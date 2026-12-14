import { execFileSync } from 'node:child_process';
import type { MetadataRoute } from 'next';
import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import { LEGAL_PAGES } from '@/data/legal';
import { isCataloguePublished } from '@/lib/catalogueFilters';
import { SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';

function lastContentCommit(...files: string[]) {
  try {
    const value = execFileSync('git', ['log', '-1', '--format=%cI', '--', ...files], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (Number.isFinite(Date.parse(value))) return new Date(value);
  } catch { /* A build outside a Git checkout omits unverifiable dates. */ }
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_ORIGIN + '/', lastModified: lastContentCommit('src/app/page.tsx', 'src/data/ranked') },
    ...['movies', 'shows', 'calendar', 'contact'].map((route) => ({
      url: `${SITE_ORIGIN}/${route}`,
      lastModified: lastContentCommit(`src/app/${route}/page.tsx`, ...(route === 'movies' || route === 'shows' ? ['src/data/ranked'] : [])),
    })),
    ...(['credits', 'privacy', 'terms', 'dmca'] as const).map((route) => ({
      url: `${SITE_ORIGIN}/${route}`,
      lastModified: lastContentCommit(`src/app/${route}/page.tsx`, 'src/data/legal.ts'),
    })),
    // The single catalogue file has no per-title change timestamps.
    ...ALL_MEDIA_ITEMS.filter(isCataloguePublished).map((item) => ({
      url: new URL(titlePath(item.type, item.id, item.title), SITE_ORIGIN).href,
    })),
  ];
}
