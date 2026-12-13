import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('a short pool leaves the previous ranked indexes intact', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flickadda-ranked-'));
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
  assert.match(result.stderr, /popular-movie 1\/5000.*top-rated-movie 1\/1050.*latest-tv 0\/514/);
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
});
