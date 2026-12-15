import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LIVE_MOVIE_STATUS, normalizeLiveMoviePage, normalizeLiveMovieDetail, parseMovieFeedPage,
} from '../src/lib/liveMovies.ts';

const row = { tmdb_id: '603', title: 'The Matrix 1999', embed_url: 'https://ignored.invalid/file' };

test('feed page validation is bounded and rejects invalid input', () => {
  assert.equal(parseMovieFeedPage('1'), 1);
  for (const input of ['5000', '1e2', '-1', '2.5', '', ['2'], null]) {
    assert.equal(parseMovieFeedPage(input), null);
  }
});

test('normalization deduplicates IDs, ignores embed URLs, and leaves unrated data without flags', () => {
  const result = normalizeLiveMoviePage({ result: [row, row, { tmdb_id: null, title: 'Invalid' }, { ...row, tmdb_id: 604, adult: true }], pages: 9 }, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, 'The Matrix');
  assert.equal(result.items[0].year, 1999);
  assert.equal(result.items[0].status, LIVE_MOVIE_STATUS);
  assert.equal('embed_url' in result.items[0], false);
  assert.equal(result.totalPages, 9);
  assert.equal(normalizeLiveMoviePage({ result: [], pages: 'invalid' }, 1), null);
});

test('details require a matching confirmed ID and only allow TMDB image URLs', () => {
  const metadata = { ...row, type: 'movie', status_code: 200, title: 'The Matrix', year: 1999, imdb_rating: '8.7' };
  assert.equal(normalizeLiveMovieDetail(metadata, 1), null);
  assert.equal(normalizeLiveMovieDetail({ ...metadata, type: 'episode' }, 603), null);
  assert.equal(normalizeLiveMovieDetail({ ...metadata, poster: 'https://untrusted.invalid/poster.jpg' }, 603).posterPath, null);
  assert.equal(normalizeLiveMovieDetail({ ...metadata, poster: 'https://image.tmdb.org/t/p/w500/movie.jpg' }, 603).posterPath, 'https://image.tmdb.org/t/p/w500/movie.jpg');
  assert.equal(normalizeLiveMovieDetail(metadata, 603).rating, 8.7);
});

test('live series retain provider season and episode numbers', () => {
  const row = { type: 'tv', status_code: 200, tmdb_id: 1396, title: 'Breaking Bad',
    seasons: [{ season: 2, first_episode: 3, last_episode: 5, episodes: 3 }] };
  assert.equal(normalizeLiveMovieDetail(row, 1396, 'movie'), null);
  const detail = normalizeLiveMovieDetail(row, 1396, 'tv');
  assert.equal(detail.type, 'tv');
  assert.deepEqual(detail.seasons[0].episodes.map(ep => [ep.seasonNumber, ep.episodeNumber]),
    [[2, 3], [2, 4], [2, 5]]);
});
test('latest listings and watch pages load without waiting for enrichment', async (t) => {
  const { loadLatestLibrary, resolveTitleDetail } = await import('../src/lib/movieCatalogue.server.ts');
  const calls = [];
  const movie = {
    type: 'movie',
    tmdb_id: 98765000,
    imdb_id: 'tt98765000',
    title: 'Fixture',
    year: 2025,
    imdb_rating: '7.4',
    poster: 'https://image.tmdb.org/t/p/w500/fixture.jpg',
    status_code: 200,
  };
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    return Response.json(url.includes('/latest/') ? { result: [movie], pages: 1 } : movie);
  });
  assert.equal((await loadLatestLibrary('movie', 1)).items[0].title, 'Fixture');
  assert.equal((await resolveTitleDetail('movie', movie.tmdb_id, false)).title, 'Fixture');
  assert.deepEqual(calls, [
    'https://vidsrc.sh/movies/latest/page-1.json',
    'https://vidsrc.sh/info/movie/98765000.json',
  ]);
});

test('unenriched shells and sparse reviewed titles are held out of latest listings', async (t) => {
  const { loadLatestLibrary, reviewLatestPage } = await import('../src/lib/movieCatalogue.server.ts');
  const shell = { type: 'movie', tmdb_id: 98765001, imdb_id: 'tt98765001', title: 'Unenriched Shell', status_code: 200 };
  const sketch = {
    type: 'movie',
    tmdb_id: 1874449,
    imdb_id: 'tt45579087',
    title: 'Sketch',
    year: 2025,
    imdb_rating: '6.8',
    poster: 'https://image.tmdb.org/t/p/w500/sketch.jpg',
    status_code: 200,
  };
  const enriched = {
    type: 'movie',
    tmdb_id: 98765002,
    imdb_id: 'tt98765002',
    title: 'Enriched Latest Film',
    year: 2025,
    imdb_rating: '7.6',
    poster: 'https://image.tmdb.org/t/p/w500/enriched.jpg',
    status_code: 200,
  };
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/latest/page-3.json')) {
      return Response.json({ result: [shell, sketch], pages: 4 });
    }
    if (url.includes('/latest/page-4.json')) {
      return Response.json({ result: [enriched], pages: 4 });
    }
    if (url.includes('98765001')) return Response.json(shell);
    if (url.includes('1874449')) return Response.json(sketch);
    return Response.json({ status_code: 404 });
  });
  const review = await reviewLatestPage(3, 'movie');
  assert.equal(review.page.items.length, 0);
  assert.equal(review.held.some(entry => entry.id === 98765001), true);
  assert.equal(review.held.some(entry => entry.id === 1874449), true);
  const lib = await loadLatestLibrary('movie', 11);
  assert.deepEqual(lib.items.map(item => item.title), ['Enriched Latest Film']);
});
test('watch briefly caches confirmed identity and blocks a mismatch or a missing listing after refresh', async (t) => {
  const { resolveWatchTitle } = await import('../src/lib/movieCatalogue.server.ts');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let calls = 0;
  let row = { status_code: 200, type: 'movie', tmdb_id: 1765072, title: 'You Can See Everything', year: 2026 };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls += 1;
    assert.equal(options.cache, 'no-store');
    assert.equal(url, 'https://vidsrc.sh/info/movie/1765072.json');
    return Response.json(row);
  });
  assert.equal((await resolveWatchTitle('movie', 1765072)).available, true);
  assert.equal((await resolveWatchTitle('movie', 1765072)).available, true);
  assert.equal(calls, 1);
  row = { ...row, title: 'Level Up 3' };
  t.mock.timers.tick(46_000);
  const mismatch = await resolveWatchTitle('movie', 1765072);
  assert.equal(mismatch.detail.title, 'You Can See Everything');
  assert.equal(mismatch.available, false);
  row = { status_code: 404 };
  t.mock.timers.tick(46_000);
  assert.equal((await resolveWatchTitle('movie', 1765072)).available, false);
});

test('known conflicts are rejected while a verified alias survives a temporary provider failure', async (t) => {
  const { loadLatestMovies, resolveWatchTitle } = await import('../src/lib/movieCatalogue.server.ts');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const alias = { status_code: 200, type: 'movie', tmdb_id: 916224, imdb_id: 'tt16428256',
    title: 'Suzume no Tojimari', year: 2022 };
  const wrong = { ...alias, title: 'Migration' };
  let response = wrong;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('/latest/')) return Response.json({ pages: 2, result: [wrong, alias] });
    return response ? Response.json(response) : new Response(null, { status: 503 });
  });
  const page = await loadLatestMovies(2, 'movie');
  assert.deepEqual(page.items.map(({ id, title }) => [id, title]), [[916224, 'Suzume']]);
  assert.equal((await resolveWatchTitle('movie', 916224)).available, false);
  response = null;
  t.mock.timers.tick(46_000);
  assert.equal((await resolveWatchTitle('movie', 916224)).available, false);
  response = alias;
  const recovered = await resolveWatchTitle('movie', 916224);
  assert.equal(recovered.available, true);
  assert.equal(recovered.detail.title, 'Suzume');
  response = null;
  t.mock.timers.tick(46_000);
  assert.equal((await resolveWatchTitle('movie', 916224)).available, true);
  response = wrong;
  assert.equal((await resolveWatchTitle('movie', 916224)).available, false);
});

test('an uncached watch lookup can retry a temporary failure immediately', async (t) => {
  const { resolveWatchTitle } = await import('../src/lib/movieCatalogue.server.ts');
  const id = 98765003;
  const row = { status_code: 200, type: 'movie', tmdb_id: id, title: 'Recovering Title', year: 2025 };
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  assert.deepEqual(await resolveWatchTitle('movie', id), { detail: null, available: false });
  fetch.mock.mockImplementation(async () => Response.json(row));
  const recovered = await resolveWatchTitle('movie', id);
  assert.equal(recovered.detail.title, row.title);
  assert.equal(recovered.available, true);
  assert.equal(fetch.mock.callCount(), 2);
});

test('provider search reconciles Cinemeta and VidSrc and can recover after a failed lookup', async (t) => {
  const { searchProviderTitles } = await import('../src/lib/movieCatalogue.server.ts');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let providerUp = false;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.startsWith('https://v3-cinemeta.strem.io/')) {
      return Response.json({ metas: [
        { type: 'movie', id: 'tt16428256', moviedb_id: 916224, name: 'Suzume', releaseInfo: '2022' },
        { type: 'movie', id: 'tt99999123', name: 'Independent title', releaseInfo: '2004' },
      ] });
    }
    if (!providerUp) return new Response(null, { status: 503 });
    return Response.json(url.includes('tt16428256')
      ? { status_code: 200, type: 'movie', tmdb_id: 916224, imdb_id: 'tt16428256', title: 'Suzume no Tojimari', year: 2022 }
      : { status_code: 200, type: 'movie', tmdb_id: 99999123, imdb_id: 'tt99999123', title: 'Unrelated title', year: 2004 });
  });
  assert.deepEqual(await searchProviderTitles('movie', 'typed identity fixture'), []);
  providerUp = true;
  assert.deepEqual(await searchProviderTitles('movie', 'typed identity fixture'), []);
  t.mock.timers.tick(31_000);
  const hits = await searchProviderTitles('movie', 'typed identity fixture');
  assert.deepEqual(hits.map(item => [item.id, item.title]), [[916224, 'Suzume']]);
});
