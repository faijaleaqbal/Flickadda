import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildProviderEmbedUrl, DEFAULT_STREAM_PROVIDER, STREAM_PROVIDERS } from '../src/data/providers.ts';
import { getMediaItem, searchCatalogue } from '../src/data/catalog.ts';
import { normalizeIdentityTitle } from '../src/lib/catalogueIdentity.ts';
import { legacyCatalogueId } from '../src/lib/legacyCatalogue.ts';
import { slugifyTitle, titlePath, watchPath } from '../src/lib/slug.ts';

const paths = [
  ['nxsha.space', '/embed/movie/969681', '/embed/tv/2734/2/3', { autoplay: 'false' }, { autoplay: 'false' }],
  ['nhdapi.com', '/movie/969681', '/tv/2734/2/3', { autoPlay: 'false' }, { autoPlay: 'false' }],
  ['vidsrc.sh', '/embed/movie/969681', '/embed/tv/2734/2/3', { autoplay: '0' }, { autoplay: '0' }],
  ['videasy.xyz', '/embed/movie/969681', '/embed/tv/2734/2/3'],
];

test('registry contains only the four requested providers and defaults to Videasy', () => {
  assert.deepEqual(STREAM_PROVIDERS.map(({ id }) => id), ['nexus', 'filix', 'vidsrc', 'videasy']);
  assert.equal(DEFAULT_STREAM_PROVIDER.id, 'videasy');
});

for (const [index, [host, moviePath, tvPath, tvQuery = {}, movieQuery = {}]] of paths.entries()) {
  test(host + ' translates movie and TV identifiers into the observed paths', () => {
    const provider = STREAM_PROVIDERS[index];
    const movie = new URL(buildProviderEmbedUrl(provider, 'movie', 969681));
    const tv = new URL(buildProviderEmbedUrl(provider, 'tv', 2734, 2, 3));
    for (const [url, path, query] of [[movie, moviePath, movieQuery], [tv, tvPath, tvQuery]]) {
      assert.equal(url.origin, 'https://' + host);
      assert.equal(url.pathname, path);
      for (const [key, value] of Object.entries(query)) assert.equal(url.searchParams.get(key), value);
      assert.doesNotMatch(url.href, /[{}]|%7B|%7D/i);
    }
  });
}

test('Godzilla Minus Zero opens its own TMDB movie on all four players', async () => {
  const item = getMediaItem('movie', 1381071);
  assert.equal(item.title, 'Godzilla Minus Zero');
  assert.notEqual(getMediaItem('movie', 1317288)?.title, item.title);
  for (const provider of STREAM_PROVIDERS) {
    const url = new URL(buildProviderEmbedUrl(provider, item.type, item.id));
    assert.ok(url.pathname.endsWith('/movie/1381071'));
  }
});

const audit = JSON.parse(readFileSync(new URL('../docs/tmdb-audit/reviewed.json', import.meta.url), 'utf8'));
const tested = new Set();
for (const { type, oldId, newId, titles, status } of audit) {
  if (!['corrected', 'source unavailable'].includes(status)) continue;
  const title = titles[0];
  const key = `${type}:${oldId}:${newId}`;
  if (tested.has(key)) continue;
  tested.add(key);
  test(`${type} ${title} uses TMDB ${newId} throughout the catalogue and players`, () => {
    const item = getMediaItem(type, newId);
    const name = normalizeIdentityTitle(title);
    assert.equal(normalizeIdentityTitle(item.title), name);
    const matches = searchCatalogue(title).items;
    assert.ok(matches.some(candidate => candidate.type === type && candidate.id === newId));
    assert.equal(titlePath(item.type, item.id, item.title), `/${type}/${newId}-${slugifyTitle(item.title)}`);
    assert.equal(watchPath({ type, id: item.id }), `/watch/${type}/${newId}`);
    for (const provider of STREAM_PROVIDERS) {
      const url = new URL(buildProviderEmbedUrl(provider, type, item.id, 1, 1));
      assert.ok(url.pathname.endsWith(type === 'tv' ? `/tv/${newId}/1/1` : `/movie/${newId}`));
    }
    const old = getMediaItem(type, oldId);
    if (title === 'One Piece') {
      assert.equal(old.year, 1999);
      assert.equal(item.year, 2023);
      assert.equal(legacyCatalogueId(type, oldId, slugifyTitle(title), { slug: true }), oldId);
      assert.equal(legacyCatalogueId(type, oldId, title, { year: 2023 }), newId);
    } else {
      assert.notEqual(normalizeIdentityTitle(old?.title ?? ''), name);
      assert.equal(legacyCatalogueId(type, oldId, slugifyTitle(title), { slug: true }), newId);
    }
    assert.equal(legacyCatalogueId(type, oldId, ''), oldId);
    assert.equal(legacyCatalogueId(type === 'tv' ? 'movie' : 'tv', oldId, title), oldId);
  });
}
