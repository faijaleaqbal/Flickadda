import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProviderEmbedUrl, STREAM_PROVIDERS } from '../src/data/providers.ts';

const paths = [
  ['vidy.st', '/movie/969681', '/tv/2734/2/3'],
  ['bingeapi.st', '/embed/movie/969681', '/embed/tv/2734/2/3'],
  ['cinesrc.st', '/embed/movie/969681', '/embed/tv/2734', { s: '2', e: '3' }],
  ['vidlink.pro', '/movie/969681', '/tv/2734/2/3'],
  ['vidsrc.sh', '/embed/movie/969681', '/embed/tv/2734/2/3'],
  ['2embed.cc', '/embed/movie/969681', '/embed/tv/2734/2/3'],
  ['videasy.xyz', '/embed/movie/969681', '/embed/tv/2734/2/3'],
  ['multiembed.mov', '/', '/', { video_id: '2734', tmdb: '1', s: '2', e: '3' },
    { video_id: '969681', tmdb: '1' }],
  ['www.rivestream.app', '/embed', '/embed',
    { type: 'tv', id: '2734', season: '2', episode: '3' }, { type: 'movie', id: '969681' }],
  ['vaplayer.ru', '/embed/movie/969681', '/embed/tv/2734/2/3'],
  ['videm.cc', '/embed/movie/969681', '/embed/tv/2734/2/3'],
];

test('registry has precisely 11 unique stream IDs', () => {
  assert.equal(STREAM_PROVIDERS.length, paths.length);
  assert.equal(new Set(STREAM_PROVIDERS.map(({ id }) => id)).size, paths.length);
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
