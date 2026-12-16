import assert from 'node:assert/strict';
import test from 'node:test';
import nextConfig from '../next.config.ts';

test('legacy hostname permanently redirects to the canonical MovieDekho domain', async () => {
  const redirects = await nextConfig.redirects();
  const legacy = redirects.find((rule) => (rule.has ?? []).some((condition) => condition.type === 'host' && condition.value === 'flickadda.duckdns.org'));
  assert.ok(legacy, 'missing legacy-host redirect');
  assert.equal(legacy.statusCode, 301);
  assert.equal(legacy.source, '/:path*');
  assert.equal(legacy.destination, 'https://moviedekho.me/:path*');
  // The retired-section redirects still follow it.
  assert.ok(redirects.some((rule) => rule.source === '/anime' && rule.statusCode === 301));
});

test('canonical origin, metadata and site name default to MovieDekho', async (t) => {
  const previous = process.env.MOVIDEKHO_ORIGIN;
  delete process.env.MOVIDEKHO_ORIGIN;
  t.after(() => {
    if (previous !== undefined) process.env.MOVIDEKHO_ORIGIN = previous;
  });
  const { SITE_ORIGIN, publicMetadata } = await import('../src/lib/seoMetadata.ts');
  assert.equal(SITE_ORIGIN, 'https://moviedekho.me');

  const home = publicMetadata('/', 'MovieDekho — film, series, sab yahin.', 'MovieDekho — film, series, sab yahin.');
  assert.equal(home.title.absolute, 'MovieDekho — film, series, sab yahin.');
  assert.equal(home.alternates.canonical, 'https://moviedekho.me/');
  assert.equal(home.openGraph.siteName, 'MovieDekho');
  assert.equal(home.openGraph.url, 'https://moviedekho.me/');
  assert.equal(home.openGraph.images[0].url, 'https://moviedekho.me/assets/brand/moviedekho-og.png');
  assert.equal(home.twitter.card, 'summary_large_image');
  assert.equal(home.twitter.images[0], 'https://moviedekho.me/assets/brand/moviedekho-og.png');

  const title = publicMetadata('/movie/27205-inception', 'Inception (2010) — MovieDekho', 'A thief who steals corporate secrets.', 'https://image.tmdb.org/t/p/w500/poster.jpg');
  assert.equal(title.alternates.canonical, 'https://moviedekho.me/movie/27205-inception');
  assert.equal(title.openGraph.images[0].url, 'https://image.tmdb.org/t/p/w500/poster.jpg');
});
