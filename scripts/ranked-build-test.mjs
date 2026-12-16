import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('a short pool leaves the previous ranked indexes intact', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'moviedekho-ranked-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'popular-movie.json');
  const id = Number((await readFile('src/data/provider-index/movie.txt', 'utf8')).trim().split(/\s+/)[0]);
  const card = { type: 'movie', id, genres: ['Drama'], posterPath: '/poster.jpg', rating: 8, voteCount: 4000, popularity: 1 };
  const before = JSON.stringify({ items: [card, card, { ...card, id: 999999999 }] });
  await writeFile(file, before);
  const result = spawnSync(process.execPath, [
    '--experimental-strip-types', '--experimental-loader', './scripts/ts-resolve-loader.mjs',
    'scripts/build-ranked-indexes.mjs', '--from-index', dir, '--out', dir, '--cache', join(dir, 'cache.jsonl'),
  ], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /movie: 2 unique, 1 after provider intersection/);
  assert.match(result.stderr, /popular-movie 1\/5000.*top-rated-movie 1\/1050.*latest-tv 0\/549/);
  assert.equal(await readFile(file, 'utf8'), before);
});

test('server library filters include historical and Hindi records and paginate before rendering', async () => {
  const { libraryIndex, paginateRankedIndex, EMPTY_RANKED_FILTERS } = await import('../src/lib/rankedIndexes.server.ts');
  for (const type of ['movie', 'tv']) {
    const index = libraryIndex(type);
    assert.ok(index.total > (type === 'movie' ? 95000 : 18000));
    for (const field of ['countries', 'genres', 'languages']) assert.ok(index.facets[field].length > 1);
    const hindi = paginateRankedIndex(index, { ...EMPTY_RANKED_FILTERS, language: 'hi' }, 1);
    assert.equal(hindi.items.length, 20);
    assert.ok(hindi.items.every((item) => item.language === 'hi'));
  }
  const historical = paginateRankedIndex(libraryIndex('movie'), { ...EMPTY_RANKED_FILTERS, decade: '1930' }, 1);
  assert.ok(historical.totalItems > 0);

  // The default Movies/Shows list opens on released titles, newest first; upcoming
  // and in-production cards stay in the library but never lead the first page.
  const { isUpcomingItem } = await import('../src/lib/titleAvailability.ts');
  const today = new Date().toISOString().slice(0, 10);
  for (const type of ['movie', 'tv']) {
    const library = libraryIndex(type);
    const firstPage = paginateRankedIndex(library, EMPTY_RANKED_FILTERS, 1).items;
    assert.ok(firstPage.length > 0);
    assert.ok(
      firstPage.every((card) => card.releaseDate && card.releaseDate <= today && !isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }, today)),
      `${type} library must not lead with unreleased titles`
    );
    const releasedTail = library.items.findLastIndex((card) => !isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }, today));
    const leftovers = library.items.slice(releasedTail + 1);
    assert.ok(leftovers.every((card) => isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }, today)), `${type} upcoming titles sit after every released title`);
  }
});

test('ranked pools stay unique, vote-qualified and in rail order', async () => {
  const { loadRankedIndex, libraryIndex, topRatedIndex } = await import('../src/lib/rankedIndexes.server.ts');
  const { buildRankedHomeRails } = await import('../src/lib/homeRankedRails.server.ts');
  const { isLowQualityShow } = await import('../src/lib/showGenres.ts');
  const { compareTopRated, isTopRatedEligible } = await import('../src/lib/ranking.ts');
  const { shelves } = await buildRankedHomeRails();
  for (const type of ['movie', 'tv']) {
    for (const sort of ['popular', 'trending', 'top-rated', 'latest']) {
      // Top Rated is derived from the library index at runtime as an
      // eligibility-gated subset (released, enough votes, weighted score).
      const { items, total } = sort === 'top-rated' ? topRatedIndex(type) : await loadRankedIndex(type, sort);
      assert.equal(new Set(items.map((card) => card.id)).size, total);
      assert.equal(items.length, total);
      if (sort === 'top-rated') {
        const libraryTotal = libraryIndex(type).total;
        assert.ok(total > 0 && total < libraryTotal, 'Top Rated lists only eligible titles, not the whole library');
        for (const card of items) {
          assert.ok(
            isTopRatedEligible(
              {
                type: card.type,
                rating: card.rating > 0 ? card.rating : null,
                voteCount: card.voteCount,
                releaseDate: card.releaseDate,
                status: card.status ?? '',
                year: card.year,
              },
              new Date().toISOString().slice(0, 10)
            ),
            `Top Rated includes ineligible ${type}:${card.id}`
          );
        }
        for (let i = 1; i < items.length; i += 1) {
          // Ranked cards carry every field compareTopRated reads, so the order
          // is verified against the same comparator the index was built with.
          assert.ok(
            compareTopRated(items[i - 1], items[i]) <= 0,
            `Top Rated order breaks at ${items[i - 1].id} -> ${items[i].id}`
          );
        }
      }
      for (const card of items) {
        assert.equal(card.type, type);
        assert.ok(!(card.language === 'ja' && card.genres.includes('Animation')));
        assert.ok(card.releaseDate <= new Date().toISOString().slice(0, 10));
        if (sort === 'popular' || sort === 'trending') {
          assert.ok(card.voteCount >= 25 && card.rating > 0 && !isLowQualityShow(card));
        }
        if (sort === 'latest') assert.ok(card.voteCount >= (type === 'movie' ? 150 : 75));
      }
      const href = '/' + (type === 'tv' ? 'shows' : 'movies') + '?sort=' + (sort === 'top-rated' ? 'top' : sort);
      const shelf = shelves.find((rail) => rail.moreHref === href);
      if (sort !== 'latest') {
        // Rails drop low-quality shows and anime; the index itself keeps them.
        const railItems = items
          .filter((x) => !isLowQualityShow(x) && !(x.language === 'ja' && x.genres.includes('Animation')))
          .slice(0, 20);
        assert.deepEqual(shelf.items.map((x) => x.id), railItems.map((x) => x.id));
      }
    }
  }
});

test('facets merge alternate codes, count each title once and use filtered results', async () => {
  const { facetKey, tallyFacet } = await import('../src/lib/catalogueFilters.ts');
  const { loadRankedIndex, paginateRankedIndex, EMPTY_RANKED_FILTERS } = await import('../src/lib/rankedIndexes.server.ts');
  assert.deepEqual(tallyFacet([['Drama', 'drama'], [' Drama ']], 'genre', (values) => values), [{ value: 'Drama', count: 2 }]);
  assert.equal(tallyFacet(['GB', 'UK', 'GB'], 'country', (value) => [value])[0].count, 3);
  const view = paginateRankedIndex(await loadRankedIndex('movie', 'popular'), { ...EMPTY_RANKED_FILTERS, language: 'hi' }, 1);
  assert.equal(view.facets.languages.length, 1);
  assert.equal(view.facets.languages[0].count, view.totalItems);
  for (const [field, values] of [['genre', view.facets.genres], ['language', view.facets.languages], ['country', view.facets.countries]]) {
    assert.equal(new Set(values.map(({ value }) => facetKey(field, value))).size, values.length);
  }
});

test('result facets include metadata for provider-published cards without votes', async () => {
  const { searchCatalogue } = await import('../src/lib/search.ts');
  const { libraryCard, rankedCardToMediaItem } = await import('../src/lib/rankedIndexes.server.ts');
  const card = { ...rankedCardToMediaItem(libraryCard('movie', 1032892)), rating: null, voteCount: 0 };
  const result = searchCatalogue([card], card.title, { publishedOverrides: new Set(['movie:1032892']) });
  assert.equal(result.total, 1);
  assert.deepEqual(result.facets.languages, ['en']);
});

test('historical provider cache gaps have typed library metadata and curated P0 identities are absent', async () => {
  const { libraryCard, libraryIndex } = await import('../src/lib/rankedIndexes.server.ts');
  const { getMediaItem } = await import('../src/data/catalog.ts');
  const ids = (await readFile('scripts/fixtures/legacy-metadata-gaps.txt', 'utf8')).trim().split(/\s+/);
  assert.equal(ids.length, 156);
  for (const key of ids) {
    const [type, id] = key.split(':');
    assert.ok(libraryCard(type, Number(id))?.title, key);
  }
  assert.equal(libraryIndex('movie').total, 96986);
  assert.equal(libraryIndex('tv').total, 21049);
  for (const id of [1388741, 1325011, 1351908, 1384402, 1408812]) assert.equal(getMediaItem('movie', id), undefined);
  for (const id of [277102, 274201, 273801]) assert.equal(getMediaItem('tv', id), undefined);
  const inception = libraryCard('movie', 27205);
  assert.deepEqual(inception.genres, ['Action', 'Science Fiction', 'Crime']);
  assert.equal(inception.country, 'US');
});

test('production health rejects a missing or undersized ranked generation', async (t) => {
  const { inspectRankedDirectory } = await import('../src/lib/rankedRelease.ts');
  const { GET } = await import('../src/app/health/route.ts');
  const dir = await mkdtemp(join(tmpdir(), 'moviedekho-health-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const healthy = GET();
  assert.equal(healthy.status, 200);
  assert.equal((await healthy.json()).indexCounts['popular-movie'], 5000);
  assert.equal(healthy.headers.get('cache-control'), 'no-store');
  const posterCounts = inspectRankedDirectory().missingTop100Posters;
  assert.equal(Object.keys(posterCounts).length, 8);
  assert.ok(Object.values(posterCounts).every((count) => count === 0));
  await writeFile(join(dir, 'popular-movie.json'), JSON.stringify({
    version: 1, sort: 'popular', type: 'movie', total: 0, items: [],
    facets: { genres: [], languages: [], countries: [], decades: [] }, generatedAt: new Date().toISOString(),
  }));
  assert.match(inspectRankedDirectory(dir).errors.join(' '), /popular-movie has 0 items.*trending-movie could not be read/);
  const broken = JSON.parse(await readFile(join(dir, 'popular-movie.json'), 'utf8'));
  broken.total = 1;
  broken.items = [{ posterPath: 'https://image.tmdb.org/t/p/w342/' }];
  await writeFile(join(dir, 'popular-movie.json'), JSON.stringify(broken));
  assert.match(inspectRankedDirectory(dir).errors.join(' '), /popular-movie has 1 missing or invalid TMDB posters/);
  const previous = process.env.RANKED_INDEX_DIR;
  process.env.RANKED_INDEX_DIR = dir;
  try {
    const unhealthy = GET();
    assert.equal(unhealthy.status, 503);
    assert.equal((await unhealthy.json()).status, 'unavailable');
  } finally {
    if (previous === undefined) delete process.env.RANKED_INDEX_DIR;
    else process.env.RANKED_INDEX_DIR = previous;
  }
});

test('show language facet counts match the filtered catalogue', async () => {
  const { libraryIndex, loadRankedIndex, paginateRankedIndex, EMPTY_RANKED_FILTERS } = await import('../src/lib/rankedIndexes.server.ts');
  for (const index of [libraryIndex('tv'), await loadRankedIndex('tv', 'popular')]) {
    for (const filters of [EMPTY_RANKED_FILTERS, { ...EMPTY_RANKED_FILTERS, country: 'IN' }]) {
      const { facets } = paginateRankedIndex(index, filters, 1);
      for (const code of ['hi', 'ta', 'te']) {
        const count = facets.languages.find(({ value }) => value === code)?.count ?? 0;
        assert.equal(paginateRankedIndex(index, { ...filters, language: code }, 1).totalItems, count);
      }
    }
  }
});

test('search is deterministic and recommendations fill sparse curated titles', async () => {
  const { executeSearch, getSearchPool } = await import('../src/lib/searchServer.ts');
  const counts = [];
  const orders = [];
  for (let i = 0; i < 3; i += 1) {
    const result = await executeSearch('3 Idiots');
    counts.push(result.total);
    orders.push(result.items.map((item) => `${item.type}:${item.id}`).join(','));
  }
  assert.deepEqual(counts, [1, 1, 1], 'the same query must return the same count every time');
  assert.equal(new Set(orders).size, 1);
  const pool = await getSearchPool();
  assert.ok(pool.length > 100000, 'search covers the whole library snapshot');
  const keys = new Set(pool.map((item) => `${item.type}:${item.id}`));
  assert.equal(keys.size, pool.length, 'search pool has no duplicates');

  const { libraryRecommendations } = await import('../src/lib/libraryRecommendations.server.ts');
  const ddlj = libraryRecommendations({ id: 19404, type: 'movie', genres: ['Drama', 'Comedy', 'Romance'], originalLanguage: 'hi' }, new Set(), 12);
  assert.ok(ddlj.length >= 6, `DDLJ should have a full More Like This rail, got ${ddlj.length}`);
  assert.ok(ddlj.every((rec) => rec.id !== 19404 && rec.type === 'movie' && rec.posterPath));
  assert.ok(ddlj.filter((rec) => rec.originalLanguage === 'hi').length >= Math.ceil(ddlj.length / 2), 'Hindi cinema leads DDLJ suggestions');
  assert.ok(ddlj.some((rec) => rec.id === 19404) === false);
  const dune = libraryRecommendations({ id: 693134, type: 'movie', genres: ['Science Fiction', 'Adventure'], originalLanguage: 'en' }, new Set(), 12);
  assert.ok(dune.length >= 6, `Dune Part Two should have a full More Like This rail, got ${dune.length}`);
  assert.ok(dune.every((rec) => rec.id !== 693134 && rec.posterPath));
});
