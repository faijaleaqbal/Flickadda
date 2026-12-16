import { sitemapIndex } from '@/lib/catalogueSitemap.server';

export function GET() {
  return sitemapIndex();
}
