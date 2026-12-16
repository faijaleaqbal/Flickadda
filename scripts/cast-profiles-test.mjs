import assert from 'node:assert/strict';
import test from 'node:test';
import { prefetchTmdbCastProfiles } from '../src/lib/castProfiles.server.ts';

test('TMDB credits failures are negatively cached for a short interval', async (t) => {
  const previousKey = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'fixture';
  t.after(() => {
    if (previousKey === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = previousKey;
  });

  let fetchCount = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    fetchCount += 1;
    return new Response(null, { status: 503 });
  });

  let elapsed = 0;
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + elapsed);

  assert.equal(await prefetchTmdbCastProfiles('movie', 987654321), null);
  assert.equal(await prefetchTmdbCastProfiles('movie', 987654321), null);
  assert.equal(fetchCount, 1);

  elapsed = 60_001;
  assert.equal(await prefetchTmdbCastProfiles('movie', 987654321), null);
  assert.equal(fetchCount, 2);
});
