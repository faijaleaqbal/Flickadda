import { getMediaItem } from '@/data/catalog';
import { isCataloguePublished } from './catalogueFilters';
import { hasKnownIdentityConflict, officialDisplayTitle } from './catalogueIdentity';
import { legacyCatalogueId } from './legacyCatalogue';
import { libraryIndex, rankedCardToMediaItem } from './rankedIndexes.server';
import { SITE_ORIGIN } from './seoMetadata';
import { slugifyTitle, titlePath } from './slug';

const SHARD_SIZE = 25_000;
const TYPES = ['movie', 'tv'] as const;
const PAGES = ['/', '/movies', '/shows', '/calendar', '/contact', '/credits', '/privacy', '/terms', '/dmca'];
const XML_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';

const xmlEscape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

function xmlResponse(tag: string, entries: string[]) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<${tag} xmlns="${XML_NAMESPACE}">\n${entries.join('\n')}\n</${tag}>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

function entry(tag: string, path: string, lastmod?: string) {
  return `<${tag}><loc>${xmlEscape(new URL(path, SITE_ORIGIN).href)}</loc>${lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : ''}</${tag}>`;
}

const cataloguePaths = new Map<(typeof TYPES)[number], string[]>();

function titlePaths(type: (typeof TYPES)[number]) {
  const cached = cataloguePaths.get(type);
  if (cached) return cached;

  const paths: string[] = [];
  const seen = new Set<string>();
  for (const card of libraryIndex(type).items) {
    const local = getMediaItem(type, card.id);
    const item = local ?? rankedCardToMediaItem(card);
    if (!isCataloguePublished(item) || hasKnownIdentityConflict(item)) continue;
    const title = (local?.title ?? officialDisplayTitle(item)).trim();
    if (!title) continue;
    if (legacyCatalogueId(type, item.id, slugifyTitle(title), { slug: true }) !== item.id) continue;
    const canonicalPath = titlePath(type, item.id, title);
    if (seen.has(canonicalPath)) continue;
    seen.add(canonicalPath);
    paths.push(canonicalPath);
  }
  cataloguePaths.set(type, paths);
  return paths;
}

export function sitemapIndex() {
  const modified = process.env.MOVIDEKHO_SITEMAP_MODIFIED;
  const entries = [entry('sitemap', '/sitemap-pages.xml', modified)];
  for (const type of TYPES) {
    const count = Math.ceil(titlePaths(type).length / SHARD_SIZE);
    for (let page = 1; page <= count; page++) {
      entries.push(entry('sitemap', `/sitemap-${type}-${page}.xml`, modified));
    }
  }
  return xmlResponse('sitemapindex', entries);
}

export function sitemapShard(file: string) {
  if (file === 'pages.xml') return xmlResponse('urlset', PAGES.map((path) => entry('url', path)));
  const shard = /^(movie|tv)-([1-9]\d*)\.xml$/.exec(file);
  if (shard) {
    const offset = (Number(shard[2]) - 1) * SHARD_SIZE;
    const paths = titlePaths(shard[1] === 'movie' ? 'movie' : 'tv').slice(offset, offset + SHARD_SIZE);
    if (paths.length) return xmlResponse('urlset', paths.map((path) => entry('url', path)));
  }
  return new Response(null, { status: 404 });
}
