import assert from 'node:assert/strict';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server.js';
import { POST as login } from '../src/app/api/auth/password/route.ts';
import { POST as guest } from '../src/app/api/auth/guest/route.ts';
import { POST as logout } from '../src/app/api/auth/logout/route.ts';
import { POST as save, GET as history, DELETE as deleteAccount } from '../src/app/api/account/route.ts';
import { DELETE as deleteProfile } from '../src/app/api/account/profiles/[id]/route.ts';
import { POST as exportAccount } from '../src/app/api/account/export/route.ts';
import { db, createSession, sessionInfo, SESSION, isBreachedPassword, registerPasswordUser, loginBackoff, recordLoginFailure } from '../src/lib/account.server.ts';
import { PROFILES_STORAGE_KEY, WATCHLISTS_STORAGE_PREFIX, PROGRESS_STORAGE_PREFIX, DEFAULT_PROFILE } from '../src/lib/profileStorage.ts';
import { sanitizeAuthNext } from '../src/lib/authNext.ts';
import { modalData } from '../src/lib/titleModalData.ts';
import { proxy } from '../src/proxy.ts';
import { POST as clientError } from '../src/app/api/client-error/route.ts';
import { handleSearch } from '../src/lib/searchApi.ts';
import { executeSearch } from '../src/lib/searchServer.ts';

const origin = 'https://moviedekho.example.test';
const request = (route, options = {}) => new NextRequest(origin + route, options);
const cookie = token => `${SESSION}=${token}`;
const authHeaders = (token, account, requestOrigin = origin) => ({ origin: requestOrigin, cookie: cookie(token), 'x-account': account });
const noMatch = '0'.repeat(35) + ':0';

test('search dependency timeout, empty and normal results', async () => {
  const correlationId = 'c6e5012b-18bc-4fb7-85be-5bf6e3bbfedc';
  const hung = await handleSearch(request('/api/search?q=test', { headers: { 'x-correlation-id': correlationId } }), () => new Promise(() => {}), 20);
  assert.equal(hung.status, 503);
  assert.equal(hung.headers.get('x-correlation-id'), correlationId);
  assert.equal((await hung.json()).correlationId, correlationId);
  const empty = await handleSearch(request('/api/search?q='));
  assert.deepEqual((await empty.json()).items, []);
  // Warm the same index used by instrumentation before testing the normal API deadline.
  await executeSearch('Inception');
  const response = await handleSearch(request('/api/search?q=Inception'));
  assert.equal(response.status, 200);
  assert.ok((await response.json()).items.some(item => item.id === 27205));
});

test('client telemetry accepts only enumerated events and a correlation ID', async () => {
  const events = { event: 'title_modal_failed', correlationId: 'c6e5012b-18bc-4fb7-85be-5bf6e3bbfedc' };
  const send = (body, requestOrigin) => clientError(request('/api/client-error', { method: 'POST', headers: { origin: requestOrigin }, body: JSON.stringify(body) }));
  assert.equal((await send(events, origin)).status, 204);
  assert.equal((await send({ ...events, correlationId: 'bad' }, origin)).status, 400);
  assert.equal((await send(events, 'https://evil.test')).status, 403);
});

test('modal normalizes partial and malformed metadata', () => {
  const target = { id: 27205, type: 'movie', initial: { title: 'Inception' } };
  const partial = modalData(target, { id: 27205, title: 'Inception', releaseDate: 123, status: [], genres: {}, cast: [null, { id: 1 }], recommendations: [null, {}] }, true);
  assert.equal(partial.title, 'Inception');
  assert.equal(partial.releaseDate, '');
  assert.equal(partial.status, '');
  assert.deepEqual(partial.genres, []);
  assert.deepEqual(partial.cast, []);
  assert.deepEqual(partial.recommendations, []);
  assert.equal(modalData(target, null, true).sourceUnavailable, true);
  assert.equal(modalData(target, { id: 999, title: 'Mismatch' }, true).title, 'Inception');
});

test('shared redirect validator rejects offsite or ambiguous paths', () => {
  for (const raw of ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', '/%5cevil.test', '/%2fhost', '/a/..//evil.test', '/login']) {
    assert.equal(sanitizeAuthNext(raw), '/', raw);
  }
  assert.equal(sanitizeAuthNext('/my-list?sort=latest#list'), '/my-list?sort=latest#list');
});

test('route-scoped CSP and response headers', () => {
  const publicResponse = proxy(request('/search'));
  const watchResponse = proxy(request('/watch/movie/27205')); // authenticated redirect has the same route policy
  for (const response of [publicResponse, watchResponse]) {
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.ok(response.headers.has('strict-transport-security'));
    assert.ok(response.headers.has('permissions-policy'));
    assert.ok(response.headers.has('referrer-policy'));
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(response.headers.get('content-security-policy'), /https:\/\/image\.tmdb\.org/);
  }
  for (const host of ['nxsha.space', 'nhdapi.com', 'vidsrc.sh']) {
    assert.ok(!publicResponse.headers.get('content-security-policy').includes(host));
    assert.ok(watchResponse.headers.get('content-security-policy').includes(host));
  }
});

test('account security, policy, guest data validation, IDOR, deletion and export', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'moviedekho-p0-'));
  process.env.MOVIDEKHO_DATA_DIR = dir;
  process.env.MOVIDEKHO_ORIGIN = origin;
  t.after(async () => { db().close(); await rm(dir, { force: true, recursive: true }); });
  const email = 'fixture-p0@example.test';
  const password = 'short-fixture';
  const weakPassword = 'legacy';
  const salt = randomBytes(16).toString('hex');
  db().prepare('INSERT INTO users VALUES(?,?,?)').run(email, salt + ':' + scryptSync(weakPassword, salt, 64).toString('hex'), Date.now());
  const oldGuest = createSession('guest-fixture', true);
  const loginReq = (pwd, token, requestOrigin = origin) => request('/api/auth/password', {
    method: 'POST', headers: { ...authHeaders(token, '', requestOrigin), 'x-moviedekho-login': '1' },
    body: JSON.stringify({ mode: 'login', email, password: pwd }),
  });
  assert.equal((await login(loginReq(weakPassword, oldGuest, 'https://evil.test'))).status, 403);
  assert.equal((await guest(request('/api/auth/guest', { method: 'POST', headers: { 'x-moviedekho-login': '1' } }))).status, 403);
  const response = await login(loginReq(weakPassword, oldGuest));
  assert.equal(response.status, 200);
  const flags = response.cookies.get(SESSION);
  assert.equal(flags.httpOnly, true);
  assert.equal(flags.secure, true);
  assert.equal(flags.sameSite, 'lax');
  assert.equal(flags.path, '/');
  assert.ok(flags.maxAge > 0);
  assert.notEqual(flags.value, oldGuest);
  assert.equal(sessionInfo(oldGuest), null);
  assert.equal((await response.json()).passwordUpgradeRequired, true);
  const firstToken = flags.value;
  const rotated = await login(loginReq(weakPassword, firstToken));
  const tokenA = rotated.cookies.get(SESSION).value;
  assert.notEqual(tokenA, firstToken);
  assert.equal(sessionInfo(firstToken), null);
  const accountA = sessionInfo(tokenA).account;
  const tokenB = createSession('other-account');
  const accountB = sessionInfo(tokenB).account;
  const profileId = crypto.randomUUID();
  const profiles = [DEFAULT_PROFILE, { ...DEFAULT_PROFILE, id: profileId, name: 'A only' }];
  const post = (token, owner, body, requestOrigin = origin) => save(request('/api/account', {
    method: 'POST', headers: authHeaders(token, owner, requestOrigin), body: JSON.stringify(body),
  }));
  const setting = (key, value, previous = null) => ({ key, value: JSON.stringify(value), previous });
  assert.equal((await post(tokenA, accountA, setting(PROFILES_STORAGE_KEY, profiles), 'https://evil.test')).status, 403);
  assert.ok((await post(tokenA, accountA, setting(PROFILES_STORAGE_KEY, profiles))).ok);
  const listKey = WATCHLISTS_STORAGE_PREFIX + profileId;
  const progressKey = PROGRESS_STORAGE_PREFIX + profileId;
  const now = Date.now();
  const listId = crypto.randomUUID();
  const list = { id: listId, name: 'My list', createdAt: now, updatedAt: now, items: [
    { type: 'movie', id: 27205, title: 'Fake title', posterPath: 'https://attacker.test/fake', addedAt: now },
  ] };
  assert.equal((await post(tokenA, accountA, setting(listKey, [{ ...list, items: [{ ...list.items[0], id: 999999999999 }] }]))).status, 400);
  assert.equal((await post(tokenA, accountA, setting(listKey, [{ ...list, name: 'bad\nname' }]))).status, 400);
  assert.equal((await post(tokenA, accountA, setting(listKey, [{ ...list, items: Array(501).fill(list.items[0]) }]))).status, 400);
  const saved = await post(tokenA, accountA, setting(listKey, [list]));
  assert.equal(saved.status, 200);
  const canonical = JSON.parse((await saved.json()).value);
  assert.equal(canonical[0].items[0].title, 'Inception');
  assert.notEqual(canonical[0].items[0].posterPath, list.items[0].posterPath);
  const progress = { 'movie:27205': { key: 'movie:27205', id: 27205, type: 'movie', positionSeconds: 10, durationSeconds: 100, progressRatio: 0.1, updatedAt: now } };
  assert.ok((await post(tokenA, accountA, setting(progressKey, progress))).ok);
  assert.equal((await post(tokenA, accountA, { key: 'history', profile: profileId, item: 'movie:27205', title: 'fake' })).status, 204);
  // B knows the exact owner, profile and list IDs. Reads and writes remain scoped to the session.
  assert.equal(history(request('/api/account?profile=' + profileId, { headers: authHeaders(tokenB, accountB) })).status, 404);
  assert.equal((await post(tokenB, accountA, setting(listKey, [list]))).status, 403);
  assert.equal((await post(tokenB, accountB, setting(listKey, [list]))).status, 404);
  assert.equal((await post(tokenB, accountB, setting(progressKey, {}))).status, 404);
  assert.equal((await post(tokenB, accountB, { key: 'history', profile: profileId, item: 'movie:27205' })).status, 404);
  const deleteReq = (token, owner, id, requestOrigin = origin) => deleteProfile(request('/api/account/profiles/' + id, {
    method: 'DELETE', headers: authHeaders(token, owner, requestOrigin),
  }), { params: Promise.resolve({ id }) });
  assert.equal((await deleteReq(tokenB, accountB, profileId)).status, 404);
  assert.equal((await deleteReq(tokenA, accountA, profileId, 'https://evil.test')).status, 403);
  const getExport = (token, account, requestOrigin = origin) => exportAccount(request('/api/account/export', { method: 'POST', headers: authHeaders(token, account, requestOrigin) }));
  assert.equal(getExport(tokenA, accountA, 'https://evil.test').status, 403);
  assert.ok(!(await getExport(tokenB, accountB).json()).profiles.some(p => p.id === profileId));
  const exported = (await getExport(tokenA, accountA).json()).profiles.find(p => p.id === profileId);
  assert.equal(exported.lists[0].id, listId);
  assert.equal(exported.history[0].title, 'Inception');
  assert.ok(exported.progress['movie:27205']);
  assert.equal((await deleteReq(tokenA, accountA, profileId)).status, 204);
  assert.equal(history(request('/api/account?profile=' + profileId, { headers: authHeaders(tokenA, accountA) })).status, 404);
  assert.equal((await deleteReq(tokenA, accountA, 'default')).status, 409);
  const signout = logout(request('/api/auth/logout', { method: 'POST', headers: authHeaders(tokenB, accountB) }));
  assert.equal(signout.status, 303);
  assert.equal(sessionInfo(tokenB), null);
  const secondSession = createSession('user:' + email);
  const deleteReqA = request('/api/account', { method: 'DELETE', headers: authHeaders(tokenA, accountA) });
  assert.equal(deleteAccount(deleteReqA).status, 204);
  assert.equal(sessionInfo(tokenA), null);
  assert.equal(sessionInfo(secondSession), null);
  assert.equal(db().prepare('SELECT username FROM users WHERE username=?').get(email), undefined);

  for (let i = 0; i < 4; i++) assert.equal(recordLoginFailure('probe@example.test', now), 0);
  assert.equal(recordLoginFailure('probe@example.test', now), 15);
  assert.equal(loginBackoff('probe@example.test', now), 15);
  assert.equal(recordLoginFailure('probe@example.test', now + 16000), 30);
  assert.equal(loginBackoff('probe@example.test', now + 16000), 30);
  for (let i = 0; i < 4; i++) assert.equal((await login(loginReq(password, tokenA))).status, 401);
  const blocked = await login(loginReq(password, tokenA));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);

  assert.equal((await registerPasswordUser('new@example.test', 'short')).status, 400);
  const suffix = createHash('sha1').update(password).digest('hex').toUpperCase().slice(5);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(String(url), /^https:\/\/api\.pwnedpasswords\.com\/range\/[A-F0-9]{5}$/);
    assert.equal(options.headers['Add-Padding'], 'true');
    return new Response(suffix + ':5');
  });
  assert.equal(await isBreachedPassword(password), true);
  assert.equal((await registerPasswordUser('new@example.test', password)).status, 400);
  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async () => new Response(noMatch));
  assert.equal(await isBreachedPassword(password), false);
});
