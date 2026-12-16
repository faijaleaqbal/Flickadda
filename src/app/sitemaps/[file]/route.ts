import { sitemapShard } from '@/lib/catalogueSitemap.server';

export async function GET(_request: Request, { params }: RouteContext<'/sitemaps/[file]'>) {
  return sitemapShard((await params).file);
}
