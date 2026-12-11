import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProviderEmbedUrl, DEFAULT_STREAM_PROVIDER, STREAM_PROVIDERS } from '../src/data/providers.ts';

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
  const { getMediaItem } = await import('../src/data/catalog.ts');
  const item = getMediaItem('movie', 1381071);
  assert.equal(item.title, 'Godzilla Minus Zero');
  assert.notEqual(getMediaItem('movie', 1317288)?.title, item.title);
  for (const provider of STREAM_PROVIDERS) {
    const url = new URL(buildProviderEmbedUrl(provider, item.type, item.id));
    assert.ok(url.pathname.endsWith('/movie/1381071'));
  }
});
