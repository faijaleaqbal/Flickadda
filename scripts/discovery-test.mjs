import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_MEDIA_ITEMS, searchCatalogue } from '../src/data/catalog.ts';
import { EMPTY_FILTERS } from '../src/lib/catalogueFilters.ts';
import { normalizeLiveMovieDetail } from '../src/lib/liveMovies.ts';
import { buildManualProgressInput } from '../src/lib/watchProgress.ts';

test('search exposes only All, Movies and Shows tabs after the Anime/Kids removal', () => {
  const shows = searchCatalogue('Doraemon', { type: 'tv' });
  assert.ok(shows.items.some((item) => item.id === 65733));

  // Retired categories are not filters any more: nothing matches them.
  assert.equal(searchCatalogue('Doraemon', { type: 'anime' }).total, 0);
  assert.equal(searchCatalogue('Doraemon', { type: 'kids' }).total, 0);
  assert.equal(searchCatalogue('WWE Raw', { type: 'kids' }).total, 0);
});

test('search applies URL filter state before reporting total results', () => {
  const hindi = searchCatalogue('Dangal', {
    type: 'movie',
    filters: { ...EMPTY_FILTERS, language: 'hi' },
  });
  assert.equal(hindi.total, 1);
  assert.equal(hindi.items[0]?.title, 'Dangal');

  const telugu = searchCatalogue('Dangal', {
    type: 'movie',
    filters: { ...EMPTY_FILTERS, language: 'te' },
  });
  assert.equal(telugu.total, 0);
});

test('search pagination is deterministic and exposes page totals', () => {
  const options = { type: 'all', pageSize: 5 };
  const first = searchCatalogue('the', { ...options, page: 1 });
  const second = searchCatalogue('the', { ...options, page: 2 });
  assert.ok(first.total > 5);
  assert.equal(first.page, 1);
  assert.equal(second.page, 2);
  assert.equal(first.totalPages, Math.ceil(first.total / 5));
  assert.equal(first.items.length, 5);
  assert.equal(second.items.length, 5);
  const firstKeys = new Set(first.items.map((item) => `${item.type}:${item.id}`));
  assert.ok(second.items.every((item) => !firstKeys.has(`${item.type}:${item.id}`)));
  assert.deepEqual(
    searchCatalogue('the', { ...options, page: 2 }).items.map((item) => item.id),
    second.items.map((item) => item.id)
  );
});

test('provider episode placeholders stay empty instead of inventing names', () => {
  const detail = normalizeLiveMovieDetail({
    status_code: 200,
    type: 'tv',
    tmdb_id: 1396,
    title: 'Breaking Bad',
    seasons: [{ season: 1, first_episode: 1, last_episode: 2, episodes: 2 }],
  }, 1396, 'tv');
  assert.ok(detail);
  assert.deepEqual(detail.seasons[0].episodes.map((episode) => episode.name), ['', '']);
});

test('manual watch progress uses only viewer-supplied minutes and real runtime', () => {
  const input = buildManualProgressInput({
    id: 27205,
    type: 'movie',
    runtimeMinutes: 148,
    positionMinutes: 74,
  });
  assert.equal(input.durationSeconds, 8880);
  assert.equal(input.positionSeconds, 4440);

  const clamped = buildManualProgressInput({
    id: 1396,
    type: 'tv',
    season: 1,
    episode: 1,
    runtimeMinutes: 47,
    positionMinutes: 100,
  });
  assert.equal(clamped.positionSeconds, clamped.durationSeconds);
});

test('catalogue keeps Japanese animation as ordinary Movies and Shows', () => {
  const animated = ALL_MEDIA_ITEMS.filter(
    (item) => item.type === 'movie' && item.originalLanguage === 'ja' && item.genres.includes('Animation')
  );
  assert.ok(animated.length >= 20);
  assert.ok(animated.every((item) => !('anime' in item)));
});
