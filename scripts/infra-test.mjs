import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkPostgresHealth,
  closePostgresPool,
  ensurePostgresSchema,
  getPostgresPool,
  isPostgresConfigured,
} from '../src/lib/postgres.server.ts';
import {
  checkRedisHealth,
  closeRedisClient,
  deleteRedisKey,
  getRedisClient,
  getRedisJson,
  isRedisConfigured,
  setRedisJson,
} from '../src/lib/redis.server.ts';

test('postgres and redis clients degrade gracefully when env vars are unset', async (t) => {
  const prevDb = process.env.DATABASE_URL;
  const prevRedis = process.env.REDIS_URL;
  delete process.env.DATABASE_URL;
  delete process.env.REDIS_URL;

  t.after(async () => {
    await closePostgresPool();
    await closeRedisClient();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevRedis !== undefined) process.env.REDIS_URL = prevRedis;
  });

  assert.equal(isPostgresConfigured(), false);
  assert.equal(getPostgresPool(), null);
  assert.equal(await ensurePostgresSchema(), false);
  assert.deepEqual(await checkPostgresHealth(), { configured: false, ok: true });

  assert.equal(isRedisConfigured(), false);
  assert.equal(getRedisClient(), null);
  assert.equal(await getRedisJson('test:key'), null);
  assert.equal(await setRedisJson('test:key', { ok: true }, 60), false);
  assert.equal(await deleteRedisKey('test:key'), false);
  assert.deepEqual(await checkRedisHealth(), { configured: false, ok: true });
});
