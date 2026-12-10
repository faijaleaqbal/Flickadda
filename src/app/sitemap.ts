import type { MetadataRoute } from 'next';
import { ALL_MEDIA_ITEMS, getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = new Set([
    '/',
    '/movies',
    '/shows',
    '/anime',
    '/kids',
    '/credits',
    '/privacy',
    '/terms',
    '/dmca',
    '/contact',
  ]);

  const kids = getKidsCatalogue();
  const pages = {
    movies: getCataloguePage({ category: 'movie' }).totalPages,
    shows: getCataloguePage({ category: 'tv' }).totalPages,
    anime: getCataloguePage({ category: 'anime' }).totalPages,
    kids: Math.ceil((kids.movies.length + kids.shows.length) / 20),
  };
  for (const [category, count] of Object.entries(pages)) {
    for (let page = 2; page <= count; page++) paths.add(`/${category}?page=${page}`);
  }

  for (const item of ALL_MEDIA_ITEMS) {
    paths.add(titlePath(item.type, item.id, item.title));
  }

  const lastModified = new Date();
  return Array.from(paths, (path) => ({
    url: new URL(path, SITE_ORIGIN).href,
    lastModified,
    changeFrequency: path === '/' ? 'daily' : 'weekly',
    priority: path === '/' ? 1 : 0.7,
  }));
}
