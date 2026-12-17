import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BLOCKED_PROVIDER_STREAMS,
  DEFAULT_STREAM_PROVIDER,
  STREAM_PROVIDERS,
  buildAllowedProviderEmbedUrl,
  buildProviderEmbedUrl,
  getAllowedProvidersForTitle,
  getNextAllowedProvider,
  isProviderStreamBlocked,
  resolveAllowedProvider,
} from '../src/data/providers.ts';
import { getMediaItem, getTitleDetail, searchCatalogue } from '../src/data/catalog.ts';
import { normalizeIdentityTitle } from '../src/lib/catalogueIdentity.ts';
import { legacyCatalogueId } from '../src/lib/legacyCatalogue.ts';
import { slugifyTitle, titlePath, watchPath } from '../src/lib/slug.ts';

const paths = [
  ['nxsha.space', '/embed/movie/969681', '/embed/tv/2734/2/3', { autoplay: 'false' }, { autoplay: 'false' }],
  ['nhdapi.com', '/movie/969681', '/tv/2734/2/3', { autoplay: '0' }, { autoplay: '0' }],
  ['vidsrc.sh', '/embed/movie/969681', '/embed/tv/2734/2/3', { autoplay: '0' }, { autoplay: '0' }],
];

test('Nexus is the default and replaces a stored preference for Videasy', () => {
  assert.deepEqual(STREAM_PROVIDERS.map(({ id }) => id), ['nexus', 'filix', 'vidsrc']);
  assert.equal(DEFAULT_STREAM_PROVIDER.id, 'nexus');
  assert.equal(resolveAllowedProvider('videasy', { type: 'movie', id: 157336 })?.id, 'nexus');
  const url = new URL(buildAllowedProviderEmbedUrl(DEFAULT_STREAM_PROVIDER, { type: 'movie', id: 157336 }));
  assert.equal(url.searchParams.has('lang'), false);
  assert.equal(url.searchParams.get('autoplay'), 'false');
});

test('catalogue uses the verified trailer and artwork on Avengers: Doomsday', () => {
  const doomsday = getMediaItem('movie', 1003596);
  assert.equal(doomsday.trailerKey, 'irVNGjRFZGk');
  assert.match(doomsday.backdropPath, /avengers-doomsday-official\.webp$/);
  assert.equal(getMediaItem('movie', 157336).trailerKey, 'zSWdZVtXT7E');
});

test('the original anime uses East Blue numbering and the correct cast names', () => {
  const anime = getTitleDetail('tv', 37854);
  assert.equal(anime.year, 1999);
  assert.equal(anime.seasons[0].episodes.length, 61);
  assert.equal(anime.seasons[0].episodes.at(-1).episodeNumber, 61);
  assert.equal(anime.cast[0].character, 'Monkey D. Luffy (voice)');
  assert.equal(getTitleDetail('tv', 111110).year, 2023);
});

test('wrong-stream blocklist blocks only movie:438631 on Filix and supports optional TV season/episode rules', () => {
  assert.deepEqual(
    BLOCKED_PROVIDER_STREAMS.map(({ type, id, provider }) => ({ type, id, provider })),
    [{ type: 'movie', id: 438631, provider: 'filix' }]
  );

  // Blocked combination: movie:438631 + filix
  const duneMovie = { type: 'movie', id: 438631 };
  assert.equal(isProviderStreamBlocked({ ...duneMovie, provider: 'filix' }), true);
  assert.equal(isProviderStreamBlocked({ ...duneMovie, provider: 'nexus' }), false);
  assert.equal(isProviderStreamBlocked({ ...duneMovie, provider: 'vidsrc' }), false);

  const filix = STREAM_PROVIDERS.find((p) => p.id === 'filix');
  assert.ok(filix);
  assert.equal(buildAllowedProviderEmbedUrl(filix, duneMovie), null);
  assert.deepEqual(
    getAllowedProvidersForTitle(duneMovie).map((p) => p.id),
    ['nexus', 'vidsrc']
  );
  assert.equal(resolveAllowedProvider('filix', duneMovie)?.id, 'nexus');
  assert.equal(getNextAllowedProvider('nexus', duneMovie)?.id, 'vidsrc');

  // Other movies keep Filix available
  const otherMovie = { type: 'movie', id: 693134 };
  assert.equal(isProviderStreamBlocked({ ...otherMovie, provider: 'filix' }), false);
  assert.equal(resolveAllowedProvider('filix', otherMovie)?.id, 'filix');
  assert.ok(buildAllowedProviderEmbedUrl(filix, otherMovie)?.startsWith('https://nhdapi.com/movie/693134'));

  // Same numeric ID on TV is unaffected by movie:438631 rule
  const tvSameId = { type: 'tv', id: 438631, season: 1, episode: 1 };
  assert.equal(isProviderStreamBlocked({ ...tvSameId, provider: 'filix' }), false);
  assert.equal(resolveAllowedProvider('filix', tvSameId)?.id, 'filix');
  assert.deepEqual(
    getAllowedProvidersForTitle(tvSameId).map((p) => p.id),
    ['nexus', 'filix', 'vidsrc']
  );

  // Optional TV season/episode matching
  const episodeRules = [
    { type: 'tv', id: 2734, provider: 'filix', season: 2, episode: 3, reason: 'Episode test' },
    { type: 'tv', id: 84958, provider: 'nexus', season: 2, reason: 'Season test' },
  ];
  assert.equal(isProviderStreamBlocked({ type: 'tv', id: 2734, provider: 'filix', season: 2, episode: 3 }, episodeRules), true);
  assert.equal(isProviderStreamBlocked({ type: 'tv', id: 2734, provider: 'filix', season: 2, episode: 4 }, episodeRules), false);
  assert.equal(isProviderStreamBlocked({ type: 'tv', id: 84958, provider: 'nexus', season: 2, episode: 1 }, episodeRules), true);
  assert.equal(isProviderStreamBlocked({ type: 'tv', id: 84958, provider: 'nexus', season: 1, episode: 1 }, episodeRules), false);

  // All-blocked title resolves to null (Source unavailable state)
  const allBlockedRules = STREAM_PROVIDERS.map((p) => ({
    type: 'movie',
    id: 999,
    provider: p.id,
    reason: 'All blocked fixture',
  }));
  assert.equal(resolveAllowedProvider('videasy', { type: 'movie', id: 999 }, allBlockedRules), null);
  assert.equal(getNextAllowedProvider('videasy', { type: 'movie', id: 999 }, allBlockedRules), null);
});

for (const [host, moviePath, tvPath, tvQuery = {}, movieQuery = {}] of paths) {
  test(host + ' translates movie and TV identifiers into the observed paths', () => {
    const provider = STREAM_PROVIDERS.find((entry) => entry.host === host);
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

test('Godzilla Minus Zero opens its own TMDB movie on all players', () => {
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

test('verified trailer keys exist for DDLJ and Dune Part Two', async () => {
  const { VERIFIED_TRAILERS, verifiedTrailerKey } = await import('../src/data/trailers.ts');
  assert.equal(verifiedTrailerKey('movie', 19404), 'Ya1lIMPmmzA');
  assert.equal(verifiedTrailerKey('movie', 693134), 'Way9Dexny3w');
  for (const [titleKey, trailer] of Object.entries(VERIFIED_TRAILERS)) {
    assert.match(trailer.key, /^[A-Za-z0-9_-]{11}$/, titleKey);
    assert.ok(trailer.videoTitle.length > 0 && trailer.channel.length > 0, titleKey);
  }
});
