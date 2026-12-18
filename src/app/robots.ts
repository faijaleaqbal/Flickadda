import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/lib/seoMetadata';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/watch/', '/profiles', '/my-list', '/watchlist', '/search', '/title/', '/login', '/health'],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
    host: SITE_ORIGIN,
  };
}
