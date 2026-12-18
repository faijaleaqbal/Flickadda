import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  SITE_ORIGIN,
  buildWatchMetadata,
  catalogueListingMetadata,
  privateMetadata,
  publicMetadata,
  searchPageMetadata,
} from '../src/lib/seoMetadata.ts';
import robots from '../src/app/robots.ts';
import { sitemapIndex, sitemapShard } from '../src/lib/catalogueSitemap.server.ts';
import { resolveTitleDetail, resolveWatchTitle } from '../src/lib/movieCatalogue.server.ts';
import { EMPTY_RANKED_FILTERS, libraryIndex, paginateRankedIndex } from '../src/lib/rankedIndexes.server.ts';
import { titlePath } from '../src/lib/slug.ts';

function titleText(title) {
  if (typeof title === 'string') return title.trim();
  if (title && typeof title === 'object' && 'absolute' in title) {
    return String(title.absolute ?? '').trim();
  }
  return '';
}

function isNoindex(robotsMeta) {
  if (!robotsMeta || typeof robotsMeta !== 'object') return false;
  return robotsMeta.index === false;
}

test('SITE_ORIGIN defaults to https://moviedekh.me and metadata helpers never emit blank title/description', () => {
  assert.equal(SITE_ORIGIN, 'https://moviedekh.me');

  const fallbackPublic = publicMetadata('/test', '   ', '   ');
  assert.ok(titleText(fallbackPublic.title).length > 0);
  assert.ok(String(fallbackPublic.description ?? '').trim().length > 0);
  assert.equal(fallbackPublic.alternates?.canonical, 'https://moviedekh.me/test');
  assert.equal(isNoindex(fallbackPublic.robots), false);

  const priv = privateMetadata('/profiles', '   ', '');
  assert.ok(titleText(priv.title).length > 0);
  assert.ok(String(priv.description ?? '').trim().length > 0);
  assert.equal(priv.alternates?.canonical, 'https://moviedekh.me/profiles');
  assert.equal(isNoindex(priv.robots), true);
});

test('catalogueListingMetadata handles clean pagination vs filter/sort noindex and clean canonicals', () => {
  const baseMovies = catalogueListingMetadata('movies', {});
  assert.equal(titleText(baseMovies.title), 'Movies | MovieDekho');
  assert.equal(baseMovies.alternates?.canonical, 'https://moviedekh.me/movies');
  assert.equal(isNoindex(baseMovies.robots), false);

  const page1 = catalogueListingMetadata('movies', { page: '1' });
  assert.equal(page1.alternates?.canonical, 'https://moviedekh.me/movies');
  assert.equal(isNoindex(page1.robots), false);

  const page3 = catalogueListingMetadata('movies', { page: '3' }, { clampedPage: 3 });
  assert.equal(titleText(page3.title), 'Movies · Page 3 | MovieDekho');
  assert.equal(page3.alternates?.canonical, 'https://moviedekh.me/movies?page=3');
  assert.equal(isNoindex(page3.robots), false);

  const clamped = paginateRankedIndex(libraryIndex('tv'), EMPTY_RANKED_FILTERS, 99999, 20).page;
  const clampedMeta = catalogueListingMetadata('shows', { page: '99999' }, { clampedPage: clamped });
  assert.equal(clampedMeta.alternates?.canonical, `https://moviedekh.me/shows?page=${clamped}`);
  assert.equal(isNoindex(clampedMeta.robots), false);

  const invalidPage = catalogueListingMetadata('movies', { page: '0' });
  assert.equal(invalidPage.alternates?.canonical, 'https://moviedekh.me/movies');
  assert.equal(isNoindex(invalidPage.robots), true);

  for (const [category, query] of [
    ['movies', { genre: 'Action' }],
    ['movies', { language: 'hi' }],
    ['movies', { country: 'US' }],
    ['movies', { year: '2024' }],
    ['movies', { decade: '2020' }],
    ['movies', { rating: '8' }],
    ['movies', { runtime: 'short' }],
    ['movies', { release: 'upcoming' }],
    ['movies', { sort: 'top' }],
    ['movies', { sort: 'latest' }],
    ['movies', { genre: 'Drama', page: '2' }],
    ['shows', { sort: 'popular' }],
    ['shows', { language: 'ja', country: 'JP' }],
  ]) {
    const meta = catalogueListingMetadata(category, query);
    assert.ok(titleText(meta.title).length > 0, `empty title for ${category} ${JSON.stringify(query)}`);
    assert.ok(String(meta.description ?? '').trim().length > 0);
    assert.equal(meta.alternates?.canonical, `https://moviedekh.me/${category}`);
    assert.equal(isNoindex(meta.robots), true, `expected noindex for ${category} ${JSON.stringify(query)}`);
  }
});

test('searchPageMetadata produces non-empty title/description, clean /search canonical, and noindex', () => {
  const empty = searchPageMetadata({});
  assert.equal(titleText(empty.title), 'Search | MovieDekho');
  assert.ok(String(empty.description ?? '').trim().length > 0);
  assert.equal(empty.alternates?.canonical, 'https://moviedekh.me/search');
  assert.equal(isNoindex(empty.robots), true);

  const withQuery = searchPageMetadata({ q: 'Inception' });
  assert.equal(titleText(withQuery.title), 'Search: Inception | MovieDekho');
  assert.match(String(withQuery.description ?? ''), /Inception/);
  assert.equal(withQuery.alternates?.canonical, 'https://moviedekh.me/search');
  assert.equal(isNoindex(withQuery.robots), true);
});

test('buildWatchMetadata produces non-empty title/description even when overview or title is empty', async () => {
  const movieResult = await resolveWatchTitle('movie', 27205);
  assert.ok(movieResult?.detail);
  const watchMovie = buildWatchMetadata(movieResult.detail, {});
  assert.match(titleText(watchMovie.title), /^Watch Inception/);
  assert.ok(String(watchMovie.description ?? '').trim().length > 0);
  assert.equal(watchMovie.alternates?.canonical, 'https://moviedekh.me/watch/movie/27205');
  assert.equal(isNoindex(watchMovie.robots), true);

  const tvResult = await resolveWatchTitle('tv', 1396);
  assert.ok(tvResult?.detail);
  const watchTv = buildWatchMetadata(tvResult.detail, { season: '1', episode: '2' });
  assert.match(titleText(watchTv.title), /^Watch Breaking Bad S1E2/);
  assert.ok(String(watchTv.description ?? '').trim().length > 0);
  assert.equal(watchTv.alternates?.canonical, 'https://moviedekh.me/watch/tv/1396?season=1&episode=2');
  assert.equal(isNoindex(watchTv.robots), true);

  const sparseWatch = buildWatchMetadata({
    type: 'movie',
    id: 999999,
    title: '   ',
    year: 0,
    overview: '   ',
    seasons: [],
  });
  assert.ok(titleText(sparseWatch.title).length > 0);
  assert.ok(String(sparseWatch.description ?? '').trim().length > 0);
  assert.equal(sparseWatch.alternates?.canonical, 'https://moviedekh.me/watch/movie/999999');
  assert.equal(isNoindex(sparseWatch.robots), true);
});

test('detail title resolution yields canonical movie/tv slugs matching publicMetadata', async () => {
  const inception = await resolveTitleDetail('movie', 27205);
  assert.ok(inception);
  const movieMeta = publicMetadata(
    titlePath('movie', inception.id, inception.title),
    `${inception.title} (${inception.year}) | MovieDekho`,
    inception.overview,
    inception.posterPath,
    { openGraphType: 'video.movie' }
  );
  assert.equal(movieMeta.alternates?.canonical, 'https://moviedekh.me/movie/27205-inception');
  assert.equal(isNoindex(movieMeta.robots), false);

  const breakingBad = await resolveTitleDetail('tv', 1396);
  assert.ok(breakingBad);
  const tvMeta = publicMetadata(
    titlePath('tv', breakingBad.id, breakingBad.title),
    `${breakingBad.title} (${breakingBad.year}) | MovieDekho`,
    breakingBad.overview,
    breakingBad.posterPath,
    { openGraphType: 'video.tv_show' }
  );
  assert.equal(tvMeta.alternates?.canonical, 'https://moviedekh.me/tv/1396-breaking-bad');
  assert.equal(isNoindex(tvMeta.robots), false);
});

test('all route modules declare expected metadata helpers, robots, and error-boundary head tags', () => {
  for (const [file, expectedPath] of [
    ['src/app/page.tsx', "'/'"],
    ['src/app/calendar/page.tsx', "'/calendar'"],
    ['src/app/contact/page.tsx', "'/contact'"],
    ['src/app/privacy/page.tsx', "'/privacy'"],
    ['src/app/terms/page.tsx', "'/terms'"],
    ['src/app/dmca/page.tsx', "'/dmca'"],
    ['src/app/credits/page.tsx', "'/credits'"],
  ]) {
    const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    assert.match(src, /export const metadata\b/, `${file} missing metadata export`);
    assert.ok(
      src.includes(`publicMetadata(${expectedPath}`) || src.includes(`publicMetadata(\n  ${expectedPath}`),
      `${file} must call publicMetadata with ${expectedPath}`
    );
  }

  for (const [file, fn] of [
    ['src/app/movies/page.tsx', 'catalogueListingMetadata'],
    ['src/app/shows/page.tsx', 'catalogueListingMetadata'],
    ['src/app/search/page.tsx', 'searchPageMetadata'],
    ['src/app/watch/[type]/[id]/page.tsx', 'buildWatchMetadata'],
  ]) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /export async function generateMetadata\b/, `${file} missing generateMetadata`);
    assert.ok(src.includes(fn), `${file} must call ${fn}`);
  }

  for (const [file, pathArg] of [
    ['src/app/my-list/page.tsx', "'/my-list'"],
    ['src/app/profiles/page.tsx', "'/profiles'"],
    ['src/app/login/page.tsx', "'/login'"],
    ['src/app/watchlist/page.tsx', 'null'],
    ['src/app/title/[type]/[id]/page.tsx', 'null'],
  ]) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /export const metadata\b/, `${file} missing metadata export`);
    assert.ok(src.includes(`privateMetadata(`) && src.includes(pathArg),
      `${file} must call privateMetadata with ${pathArg}`);
  }

  for (const file of ['src/app/movie/[slug]/page.tsx', 'src/app/tv/[slug]/page.tsx']) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /export async function generateMetadata\b/);
    assert.match(src, /NOINDEX_ROBOTS/);
  }

  const notFoundSrc = readFileSync('src/app/not-found.tsx', 'utf8');
  assert.match(notFoundSrc, /Page Not Found \| MovieDekho/);
  assert.match(notFoundSrc, /robots:\s*\{\s*index:\s*false,\s*follow:\s*true\s*\}/);

  const errorSrc = readFileSync('src/app/error.tsx', 'utf8');
  assert.match(errorSrc, /document\.title\s*=\s*['"][^'"]+MovieDekho['"]/);
  assert.match(errorSrc, /setMetaTag\(\s*['"]description['"]/);
  assert.match(errorSrc, /setMetaTag\(\s*['"]robots['"],\s*['"]noindex,\s*nofollow['"]/);

  const globalErrorSrc = readFileSync('src/app/global-error.tsx', 'utf8');
  assert.match(globalErrorSrc, /<title>[^<]+MovieDekho<\/title>/);
  assert.match(globalErrorSrc, /name="description"/);
  assert.match(globalErrorSrc, /name="robots"\s+content="noindex,\s*nofollow"/);

  const heroSrc = readFileSync('src/components/sites/nextmax/HeroCarousel.tsx', 'utf8');
  const homeSrc = readFileSync('src/components/sites/nextmax/HomeCatalogue.tsx', 'utf8');
  assert.doesNotMatch(heroSrc, /<h1[\s>]/);
  assert.match(homeSrc, /<h1\s+id="find-title"[^>]*>.*MovieDekho.*<\/h1>/);
});

test('robots.ts and sitemap shards expose only unique canonical indexable https://moviedekh.me URLs', async () => {
  const robotsConfig = robots();
  assert.equal(robotsConfig.sitemap, 'https://moviedekh.me/sitemap.xml');
  assert.equal(robotsConfig.host, 'https://moviedekh.me');
  const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules[0] : robotsConfig.rules;
  for (const disallowed of ['/api/', '/watch/', '/profiles', '/my-list', '/watchlist', '/search', '/title/', '/login', '/health']) {
    assert.ok(
      Array.isArray(rules.disallow) && rules.disallow.includes(disallowed),
      `robots.txt missing disallow for ${disallowed}`
    );
  }

  const indexResp = sitemapIndex();
  assert.equal(indexResp.status, 200);
  const indexXml = await indexResp.text();
  const shardUrls = Array.from(indexXml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
  assert.ok(shardUrls.length >= 3);
  assert.equal(new Set(shardUrls).size, shardUrls.length);

  const seenUrls = new Set();
  let totalUrls = 0;
  for (const shardUrl of shardUrls) {
    const parsed = new URL(shardUrl);
    assert.equal(parsed.origin, 'https://moviedekh.me');
    const file = parsed.pathname.replace(/^\/sitemap-/, '');
    const shardResp = sitemapShard(file);
    assert.equal(shardResp.status, 200, `missing shard ${file}`);
    const shardXml = await shardResp.text();
    const locs = Array.from(shardXml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
    assert.ok(locs.length > 0, `empty shard ${file}`);
    for (const loc of locs) {
      const u = new URL(loc);
      assert.equal(u.origin, 'https://moviedekh.me');
      assert.equal(u.search, '', `unexpected query string in sitemap: ${loc}`);
      assert.doesNotMatch(u.pathname, /^\/(search|watch|profiles|my-list|watchlist|login|title|api|health)(?:\/|$)/);
      assert.equal(seenUrls.has(loc), false, `duplicate sitemap URL: ${loc}`);
      seenUrls.add(loc);
      totalUrls++;
    }
  }
  assert.ok(totalUrls > 1000);

  assert.equal(sitemapShard('bad.xml').status, 404);
  assert.equal(sitemapShard('movie-0.xml').status, 404);
  assert.equal(sitemapShard('../etc').status, 404);
});
