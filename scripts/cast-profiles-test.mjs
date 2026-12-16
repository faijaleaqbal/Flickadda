import assert from 'node:assert/strict';
import test from 'node:test';
import { prefetchTmdbCastProfiles } from '../src/lib/castProfiles.server.ts';

import { dedupeCastMembers, cleanCastName } from '../src/lib/castProfiles.server.ts';
import { decodeHtmlEntities } from '../src/lib/metadataSanitize.ts';

test('cast names decode HTML entities and merge the same actor across TMDB ids', () => {
  assert.equal(decodeHtmlEntities('Jack O&apos;Connell'), "Jack O'Connell");
  assert.equal(decodeHtmlEntities('Robert Downey&nbsp;Jr.'), 'Robert Downey Jr.');
  assert.equal(decodeHtmlEntities('A &amp; B &#39;C&#39;'), "A & B 'C'");
  assert.equal(cleanCastName(' Jack O&apos;Connell '), "Jack O'Connell");

  const merged = dedupeCastMembers([
    { id: 2, name: 'Jack O&apos;Connell', character: '', profilePath: null },
    { id: 85065, name: "Jack O'Connell", character: 'Remmick', profilePath: '/jack.jpg' },
    { id: 11, name: 'Michael B. Jordan', character: 'Stack', profilePath: '/mbj.jpg' },
    { id: 12, name: 'Michael B Jordan', character: 'Stack (voice)', profilePath: '/mbj2.jpg' },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 85065, 'the real TMDB id and photo win over a placeholder row');
  assert.equal(merged[0].name, "Jack O'Connell");
  assert.equal(merged[1].character, 'Stack');
  assert.equal(merged[1].profilePath, '/mbj.jpg');
});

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
