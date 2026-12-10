import type { MetadataRoute } from 'next';
import { ALL_MEDIA_ITEMS, getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import { SITE_ORIGIN } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = new Set(['/', '/movies', '/shows', '/anime', '/kids', '/privacy', '/terms', '/dmca', '/credits']);
  const kids = getKidsCatalogue();
  const pages = {
    shows: getCataloguePage({ category: 'tv' }).totalPages,
    anime: getCataloguePage({ category: 'anime' }).totalPages,
    kids: Math.ceil((kids.movies.length + kids.shows.length) / 20),
  };
  for (const [category, count] of Object.entries(pages)) {
    for (let page = 2; page <= count; page++) paths.add(`/${category}?page=${page}`);
  }
  for (const item of ALL_MEDIA_ITEMS) paths.add(`/title/${item.type}/${item.id}`);
  return Array.from(paths, path => ({ url: new URL(path, SITE_ORIGIN).href }));
}
