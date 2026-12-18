import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server.js';
import { POST as signIn } from '../src/app/api/auth/password/route.ts';
import { POST as signOut } from '../src/app/api/auth/logout/route.ts';
import { POST as save, GET as history } from '../src/app/api/account/route.ts';
import { accountValues, db, sessionInfo, SESSION } from '../src/lib/account.server.ts';
import { initializeAccount } from '../src/lib/accountClient.ts';
import { getWatchlists, GUEST_WATCHLISTS_KEY, mergeGuestLibraryIntoAccount, saveWatchlists } from '../src/lib/profileStorage.ts';

test('password session, guest migration, reload, logout and expiry use an isolated database', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'moviedekho-auth-'));
  process.env.MOVIDEKHO_DATA_DIR = dir;
  process.env.MOVIDEKHO_ORIGIN = 'https://moviedekho.example.test';
  t.after(async () => {
    db().close();
    await rm(dir, { force: true, recursive: true });
  });

  const origin = process.env.MOVIDEKHO_ORIGIN;
  const request = (route, options) => new NextRequest(origin + route, options);
  const password = randomBytes(20).toString('hex');
  const salt = randomBytes(16).toString('hex');
  const email = 'fixture@example.test';
  db().prepare('INSERT INTO users VALUES(?,?,?)').run(email, salt + ':' + scryptSync(password, salt, 64).toString('hex'), Date.now());

  const login = (passwordValue) => signIn(request('/api/auth/password', {
    method: 'POST',
    headers: { origin, 'x-moviedekho-login': '1' },
    body: JSON.stringify({ mode: 'login', email, password: passwordValue }),
  }));
  assert.equal((await login('wrong password')).status, 401);
  t.mock.method(globalThis, 'fetch', async () => new Response('0'.repeat(35) + ':0'));
  const response = await login(password);
  t.mock.restoreAll();
  assert.equal(response.status, 200);
  const token = response.cookies.get(SESSION).value;
  assert.equal(response.cookies.get(SESSION).httpOnly, true);
  assert.equal(response.cookies.get(SESSION).secure, true);
  const { account } = sessionInfo(token);
  const cookie = `${SESSION}=${token}`;

  const store = new Map();
  globalThis.window = {
    dispatchEvent() {},
    localStorage: { getItem: (key) => store.get(key), setItem: (key, value) => store.set(key, value), removeItem: (key) => store.delete(key) },
    sessionStorage: { getItem: () => null, setItem() {} },
  };
  globalThis.document = { cookie: '' };
  initializeAccount('guest-fixture', {}, true);
  const now = Date.now();
  const card = { type: 'movie', id: 27205, title: 'Inception', addedAt: now };
  saveWatchlists([{ id: 'my-list', name: 'My List', items: [card, card], createdAt: now, updatedAt: now }], 'guest');
  assert.ok(store.has(GUEST_WATCHLISTS_KEY));

  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 409 }));
  initializeAccount(account, {}, false);
  assert.equal(await mergeGuestLibraryIntoAccount(), false);
  assert.ok(store.has(GUEST_WATCHLISTS_KEY), 'failed write retains the guest list');

  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async (route, options) => save(request(route, {
    ...options, headers: { ...options.headers, origin, cookie },
  })));
  initializeAccount(account, accountValues(account));
  assert.equal(await mergeGuestLibraryIntoAccount(), true);
  assert.equal(store.has(GUEST_WATCHLISTS_KEY), false);
  initializeAccount(account, accountValues(account));
  assert.deepEqual(getWatchlists('default').flatMap((list) => list.items.map((item) => item.id)), [27205]);

  assert.equal(history(request('/api/account', { headers: { cookie } })).status, 200);
  assert.equal(signOut(request('/api/auth/logout', { method: 'POST', headers: { origin, cookie } })).status, 303);
  assert.equal(history(request('/api/account', { headers: { cookie } })).status, 401);

  const next = (await login(password)).cookies.get(SESSION).value;
  assert.equal(sessionInfo(next).account, account);
  db().prepare('UPDATE sessions SET expires = 0 WHERE account = ?').run(account);
  assert.equal(history(request('/api/account', { headers: { cookie: `${SESSION}=${next}` } })).status, 401);
});

test('public search, ranked and auth routes return 429 with a retry window', async () => {
  const { proxy } = await import('../src/proxy.ts');
  process.env.MOVIDEKHO_TRUST_REAL_IP = '1';
  for (const [route, limit, method] of [
    ['/api/search', 60, 'GET'], ['/api/list', 60, 'GET'], ['/health', 60, 'GET'],
    ['/api/auth/password', 20, 'POST'], ['/api/auth/guest', 25, 'POST'],
  ]) {
    const call = () => proxy(new NextRequest('https://moviedekho.example.test' + route, {
      method, headers: { origin: 'https://moviedekho.example.test', 'x-real-ip': '192.0.2.2', Accept: 'application/json' },
    }));
    for (let n = 0; n < limit; n++) assert.equal(call().status, 200, route);
    const blocked = call();
    assert.equal(blocked.status, 429, route);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.equal(blocked.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(blocked.headers.get('x-frame-options'), 'DENY');
    assert.equal(blocked.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(blocked.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  }
  delete process.env.MOVIDEKHO_TRUST_REAL_IP;
});
