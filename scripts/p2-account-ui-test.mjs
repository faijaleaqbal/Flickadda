import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  ACCOUNT_DELETE_CONFIRMATION_PHRASE,
  ACCOUNT_DELETE_ENDPOINT,
  ACCOUNT_EXPORT_ENDPOINT,
  accountRead,
  buildExportFilename,
  configureAccountContract,
  currentAccount,
  deleteAccount,
  deleteAccountProfile,
  exportAccountData,
  initializeAccount,
  profileDeleteEndpoint,
  resetAccountContractConfig,
} from '../src/lib/accountClient.ts';
import {
  GUEST_LIKES_KEY,
  GUEST_PROGRESS_KEY,
  GUEST_WATCHLISTS_KEY,
  PROFILES_STORAGE_KEY,
  WATCHLISTS_STORAGE_PREFIX,
  LIKES_STORAGE_PREFIX,
  PROGRESS_STORAGE_PREFIX,
} from '../src/lib/profileStorage.ts';

function setupBrowserGlobals() {
  const localMap = new Map();
  const sessionMap = new Map();
  const events = [];
  globalThis.window = {
    dispatchEvent(event) {
      events.push(event?.type ?? 'unknown');
    },
    localStorage: {
      getItem: (key) => localMap.get(key) ?? null,
      setItem: (key, value) => localMap.set(key, String(value)),
      removeItem: (key) => localMap.delete(key),
    },
    sessionStorage: {
      getItem: (key) => sessionMap.get(key) ?? null,
      setItem: (key, value) => sessionMap.set(key, String(value)),
      removeItem: (key) => sessionMap.delete(key),
    },
  };
  globalThis.document = { cookie: 'moviedekho_locale=en-US' };
  return { localMap, sessionMap, events };
}

function sampleProfiles() {
  return [
    {
      id: 'default',
      name: 'You',
      avatarSeed: 'moviedekho-default',
      avatarStyle: 'lorelei',
      preferences: { locale: 'en-US' },
    },
    {
      id: 'alex-1',
      name: 'Alex',
      avatarSeed: 'alex-seed',
      avatarStyle: 'bottts',
      preferences: { locale: 'en-US' },
    },
  ];
}

function seededInitialValues() {
  const profiles = sampleProfiles();
  return {
    [PROFILES_STORAGE_KEY]: JSON.stringify(profiles),
    [`${WATCHLISTS_STORAGE_PREFIX}default`]: JSON.stringify([
      { id: 'my-watchlist', name: 'My Watchlist', items: [], createdAt: 1, updatedAt: 1 },
    ]),
    [`${WATCHLISTS_STORAGE_PREFIX}alex-1`]: JSON.stringify([
      {
        id: 'alex-list',
        name: 'Sci-Fi',
        items: [{ id: 27205, type: 'movie', title: 'Inception', posterPath: null, backdropPath: null, year: 2010, rating: 8.8, addedAt: 10 }],
        createdAt: 10,
        updatedAt: 10,
      },
    ]),
    [`${LIKES_STORAGE_PREFIX}alex-1`]: JSON.stringify(['movie:27205']),
    [`${PROGRESS_STORAGE_PREFIX}alex-1`]: JSON.stringify({
      'movie:27205': {
        key: 'movie:27205',
        id: 27205,
        type: 'movie',
        positionSeconds: 120,
        durationSeconds: 3600,
        progressRatio: 120 / 3600,
        updatedAt: 100,
      },
    }),
  };
}

test('profile deletion contract: guards, happy path, and error path', async (t) => {
  const { events } = setupBrowserGlobals();
  t.after(() => {
    resetAccountContractConfig();
  });

  initializeAccount('', {}, false);
  const signedOut = await deleteAccountProfile('alex-1');
  assert.equal(signedOut.ok, false);
  assert.equal(signedOut.code, 'UNAUTHORIZED');

  initializeAccount('guest-1', {}, true);
  const guestBlocked = await deleteAccountProfile('alex-1');
  assert.equal(guestBlocked.ok, false);
  assert.equal(guestBlocked.code, 'FORBIDDEN');

  initializeAccount('acct-hash-1', seededInitialValues(), false);
  const defaultBlocked = await deleteAccountProfile('default');
  assert.equal(defaultBlocked.ok, false);
  assert.equal(defaultBlocked.code, 'INVALID_INPUT');
  assert.match(defaultBlocked.error, /primary default profile/i);

  const missingProfile = await deleteAccountProfile('does-not-exist');
  assert.equal(missingProfile.ok, false);
  assert.equal(missingProfile.status, 404);

  // Error path: live endpoint missing (404) does not delete locally or trigger account-save-failed
  configureAccountContract({
    mode: 'live',
    fetcher: async (url, init) => {
      assert.equal(url, profileDeleteEndpoint('alex-1'));
      assert.equal(init?.method, 'DELETE');
      assert.equal(init?.headers?.['X-Account'], 'acct-hash-1');
      return new Response(null, { status: 404 });
    },
  });
  const missingEndpoint = await deleteAccountProfile('alex-1');
  assert.equal(missingEndpoint.ok, false);
  assert.equal(missingEndpoint.code, 'NOT_IMPLEMENTED');
  assert.equal(missingEndpoint.missingEndpoint, 'DELETE /api/account/profiles/:profileId');
  assert.equal(events.includes('account-save-failed'), false);
  assert.equal(JSON.parse(accountRead(PROFILES_STORAGE_KEY)).length, 2);

  // Error path: network failure
  configureAccountContract({
    mode: 'live',
    fetcher: async () => {
      throw new Error('offline');
    },
  });
  const netErr = await deleteAccountProfile('alex-1');
  assert.equal(netErr.ok, false);
  assert.equal(netErr.code, 'NETWORK_ERROR');
  assert.equal(events.includes('account-save-failed'), false);

  // Error path: configurable mock-error mode
  configureAccountContract({ mode: 'mock-error', mockErrorMessage: 'Simulated delete failure' });
  const mockErr = await deleteAccountProfile('alex-1');
  assert.equal(mockErr.ok, false);
  assert.equal(mockErr.error, 'Simulated delete failure');

  // Happy path: live 200 contract response removes profile & per-profile keys without account-save-failed
  configureAccountContract({
    mode: 'live',
    fetcher: async (url, init) => {
      assert.equal(url, '/api/account/profiles/alex-1');
      assert.equal(init?.method, 'DELETE');
      return Response.json({
        ok: true,
        deletedProfileId: 'alex-1',
        profiles: [sampleProfiles()[0]],
      });
    },
  });
  const deleted = await deleteAccountProfile('alex-1');
  assert.equal(deleted.ok, true);
  assert.equal(deleted.data.deletedProfileId, 'alex-1');
  assert.deepEqual(deleted.data.profiles.map((p) => p.id), ['default']);
  assert.equal(JSON.parse(accountRead(PROFILES_STORAGE_KEY)).length, 1);
  assert.equal(accountRead(`${WATCHLISTS_STORAGE_PREFIX}alex-1`), null);
  assert.equal(accountRead(`${LIKES_STORAGE_PREFIX}alex-1`), null);
  assert.equal(accountRead(`${PROGRESS_STORAGE_PREFIX}alex-1`), null);
  assert.equal(events.includes('account-save-failed'), false);

  // Happy path: configurable mock-success mode
  initializeAccount('acct-hash-2', seededInitialValues(), false);
  configureAccountContract({ mode: 'mock-success' });
  const mockDeleted = await deleteAccountProfile('alex-1');
  assert.equal(mockDeleted.ok, true);
  assert.equal(mockDeleted.data.mock, true);
  assert.deepEqual(mockDeleted.data.profiles.map((p) => p.id), ['default']);
});

test('account deletion contract: typed confirmation guard, happy path, and error path', async (t) => {
  const { sessionMap, events } = setupBrowserGlobals();
  t.after(() => {
    resetAccountContractConfig();
  });

  initializeAccount('guest-1', {}, true);
  const guestBlocked = await deleteAccount(ACCOUNT_DELETE_CONFIRMATION_PHRASE);
  assert.equal(guestBlocked.ok, false);
  assert.equal(guestBlocked.code, 'FORBIDDEN');

  initializeAccount('acct-hash-1', seededInitialValues(), false);
  sessionMap.set('moviedekho:selection:acct-hash-1', 'default');

  const wrongConfirm = await deleteAccount('delete');
  assert.equal(wrongConfirm.ok, false);
  assert.equal(wrongConfirm.code, 'INVALID_INPUT');
  assert.equal(currentAccount(), 'acct-hash-1');

  // Error path: 405 Method Not Allowed (current /api/account route lacks DELETE handler)
  configureAccountContract({
    mode: 'live',
    fetcher: async (url, init) => {
      assert.equal(url, ACCOUNT_DELETE_ENDPOINT);
      assert.equal(init?.method, 'DELETE');
      assert.equal(init?.headers?.['X-Account'], 'acct-hash-1');
      assert.deepEqual(JSON.parse(String(init?.body)), { confirmation: 'DELETE' });
      return new Response(null, { status: 405 });
    },
  });
  const notImpl = await deleteAccount('DELETE');
  assert.equal(notImpl.ok, false);
  assert.equal(notImpl.code, 'NOT_IMPLEMENTED');
  assert.equal(notImpl.missingEndpoint, 'DELETE /api/account');
  assert.equal(currentAccount(), 'acct-hash-1');
  assert.equal(events.includes('account-save-failed'), false);

  // Error path: 500 server error
  configureAccountContract({
    mode: 'live',
    fetcher: async () => Response.json({ error: 'Database locked' }, { status: 500 }),
  });
  const serverErr = await deleteAccount('DELETE');
  assert.equal(serverErr.ok, false);
  assert.equal(serverErr.code, 'SERVER_ERROR');
  assert.equal(serverErr.error, 'Database locked');
  assert.equal(currentAccount(), 'acct-hash-1');

  // Happy path: live 204 response clears session state
  configureAccountContract({
    mode: 'live',
    fetcher: async () => new Response(null, { status: 204 }),
  });
  const deleted = await deleteAccount('DELETE');
  assert.equal(deleted.ok, true);
  assert.equal(deleted.data.deleted, true);
  assert.equal(currentAccount(), '');
  assert.equal(sessionMap.has('moviedekho:selection:acct-hash-1'), false);
  assert.equal(events.includes('account-save-failed'), false);

  // Happy path: configurable mock-success mode
  initializeAccount('acct-hash-2', seededInitialValues(), false);
  configureAccountContract({ mode: 'mock-success' });
  const mockDeleted = await deleteAccount(' DELETE ');
  assert.equal(mockDeleted.ok, true);
  assert.equal(mockDeleted.data.mock, true);
  assert.equal(currentAccount(), '');
});

test('data export contract: signed-in happy/error paths and guest-mode export', async (t) => {
  const { localMap, events } = setupBrowserGlobals();
  t.after(() => {
    resetAccountContractConfig();
  });

  initializeAccount('', {}, false);
  const signedOut = await exportAccountData();
  assert.equal(signedOut.ok, false);
  assert.equal(signedOut.code, 'UNAUTHORIZED');

  // Guest mode happy path exports valid non-expired guest data + notice
  initializeAccount('guest-1', {}, true);
  const future = Date.now() + 86_400_000;
  localMap.set(
    GUEST_WATCHLISTS_KEY,
    JSON.stringify({
      expiresAt: future,
      data: [{ id: 'my-watchlist', name: 'Guest List', items: [{ id: 155, type: 'movie', title: 'The Dark Knight', posterPath: null, backdropPath: null, year: 2008, rating: 9.0, addedAt: 1 }], createdAt: 1, updatedAt: 1 }],
    })
  );
  localMap.set(GUEST_LIKES_KEY, JSON.stringify({ expiresAt: future, data: ['movie:155'] }));
  localMap.set(
    GUEST_PROGRESS_KEY,
    JSON.stringify({
      expiresAt: Date.now() - 1000, // expired entry should be ignored
      data: { 'movie:999': { key: 'movie:999', id: 999, type: 'movie', positionSeconds: 10, durationSeconds: 100, progressRatio: 0.1, updatedAt: 1 } },
    })
  );

  const guestExport = await exportAccountData();
  assert.equal(guestExport.ok, true);
  assert.equal(guestExport.data.accountType, 'guest');
  assert.equal(guestExport.data.source, 'browser-guest-storage');
  assert.match(guestExport.data.notice ?? '', /Guest mode/i);
  assert.equal(guestExport.data.profiles[0].watchlists[0].items[0].id, 155);
  assert.deepEqual(guestExport.data.profiles[0].likes, ['movie:155']);
  assert.deepEqual(guestExport.data.profiles[0].watchProgress, {});
  assert.match(buildExportFilename(guestExport.data), /^moviedekho-guest-export-\d{4}-\d{2}-\d{2}\.json$/);

  // Guest error path in mock-error mode
  configureAccountContract({ mode: 'mock-error', mockErrorMessage: 'Export blocked' });
  const guestErr = await exportAccountData();
  assert.equal(guestErr.ok, false);
  assert.equal(guestErr.error, 'Export blocked');

  // Signed-in error path (404 missing endpoint)
  initializeAccount('acct-hash-1', seededInitialValues(), false);
  configureAccountContract({
    mode: 'live',
    fetcher: async (url) => {
      assert.equal(url, ACCOUNT_EXPORT_ENDPOINT);
      return new Response(null, { status: 404 });
    },
  });
  const export404 = await exportAccountData();
  assert.equal(export404.ok, false);
  assert.equal(export404.code, 'NOT_IMPLEMENTED');
  assert.equal(export404.missingEndpoint, 'GET /api/account/export');
  assert.equal(events.includes('account-save-failed'), false);

  // Signed-in error path (invalid JSON payload)
  configureAccountContract({
    mode: 'live',
    fetcher: async () => Response.json(['not-an-object'], { status: 200 }),
  });
  const badJson = await exportAccountData();
  assert.equal(badJson.ok, false);
  assert.equal(badJson.code, 'SERVER_ERROR');

  // Signed-in happy path (mock-success mode)
  configureAccountContract({ mode: 'mock-success' });
  const mockExport = await exportAccountData();
  assert.equal(mockExport.ok, true);
  assert.equal(mockExport.data.accountType, 'signed-in');
  assert.equal(mockExport.data.profiles.length, 2);
  assert.equal(mockExport.data.profiles[1].profile.id, 'alex-1');
  assert.equal(mockExport.data.profiles[1].watchlists[0].items[0].title, 'Inception');
  assert.match(buildExportFilename(mockExport.data), /^moviedekho-account-export-\d{4}-\d{2}-\d{2}\.json$/);

  // Signed-in happy path (live 200 server response)
  configureAccountContract({
    mode: 'live',
    fetcher: async (url) => {
      assert.equal(url, ACCOUNT_EXPORT_ENDPOINT);
      return Response.json({
        schemaVersion: 1,
        exportedAt: '2026-12-18T12:00:00.000Z',
        accountType: 'signed-in',
        source: 'server',
        locale: 'en-US',
        profiles: [
          {
            profile: sampleProfiles()[0],
            watchlists: [],
            likes: [],
            watchProgress: {},
            watchHistory: [{ item: 'movie:27205', title: 'Inception', opened: 1700000000000 }],
          },
        ],
      });
    },
  });
  const liveExport = await exportAccountData();
  assert.equal(liveExport.ok, true);
  assert.equal(liveExport.data.source, 'server');
  assert.equal(liveExport.data.profiles[0].watchHistory[0].title, 'Inception');
});

test('UI components include required confirmation, guest notice, error, loading, and contract annotations', async () => {
  const [accountClientSrc, profileGateSrc, dangerZoneSrc, providerSrc] = await Promise.all([
    readFile(path.join(process.cwd(), 'src/lib/accountClient.ts'), 'utf8'),
    readFile(path.join(process.cwd(), 'src/components/sites/nextmax/ProfileGate.tsx'), 'utf8'),
    readFile(path.join(process.cwd(), 'src/components/sites/nextmax/AccountDangerZone.tsx'), 'utf8'),
    readFile(path.join(process.cwd(), 'src/components/sites/nextmax/ProfileProvider.tsx'), 'utf8'),
  ]);

  assert.match(accountClientSrc, /MOCK CONTRACT:.*DELETE \/api\/account\/profiles/);
  assert.match(accountClientSrc, /MOCK CONTRACT:.*DELETE \/api\/account/);
  assert.match(accountClientSrc, /MOCK CONTRACT:.*GET \/api\/account\/export/);

  assert.match(profileGateSrc, /Primary profile cannot be deleted/);
  assert.match(profileGateSrc, /role="alertdialog"/);
  assert.match(profileGateSrc, /Delete profile/);
  assert.match(profileGateSrc, /role="alert"/);
  assert.match(profileGateSrc, /<AccountDangerZone \/>/);

  assert.match(dangerZoneSrc, /role="note"/);
  assert.match(dangerZoneSrc, /Guest mode:/);
  assert.match(dangerZoneSrc, /ACCOUNT_DELETE_CONFIRMATION_PHRASE/);
  assert.match(dangerZoneSrc, /Permanently delete account/);
  assert.match(dangerZoneSrc, /aria-busy=\{exporting\}/);
  assert.match(dangerZoneSrc, /aria-busy=\{deletingAccount\}/);
  assert.match(dangerZoneSrc, /role="alert"/);

  assert.match(providerSrc, /deleteProfile:/);
  assert.match(providerSrc, /deleteAccount:/);
  assert.match(providerSrc, /exportAccountData:/);
});

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // starting
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test('Playwright E2E: /profiles profile deletion, account deletion, and data export happy & error paths', async (t) => {
  const hasBuild = existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'));
  if (!hasBuild) {
    if (process.env.REQUIRE_ACCOUNT_UI_BROWSER === '1') assert.fail('Run npm run build first');
    t.skip('Production build (.next/BUILD_ID) not present');
    return;
  }

  const { chromium } = await import('playwright');
  const { db } = await import('../src/lib/account.server.ts');

  const dataDir = await mkdtemp(path.join(tmpdir(), 'moviedekho-acct-ui-'));
  const prevDir = process.env.MOVIDEKHO_DATA_DIR;
  process.env.MOVIDEKHO_DATA_DIR = dataDir;
  const password = randomBytes(16).toString('hex');
  const salt = randomBytes(16).toString('hex');
  const email = 'account-ui-e2e@example.test';
  db().prepare('INSERT INTO users(username, password_hash, created_at) VALUES(?,?,?)').run(
    email,
    `${salt}:${scryptSync(password, salt, 64).toString('hex')}`,
    Date.now()
  );
  db().close();
  if (prevDir !== undefined) process.env.MOVIDEKHO_DATA_DIR = prevDir;
  else delete process.env.MOVIDEKHO_DATA_DIR;

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: process.cwd(),
      env: { ...process.env, MOVIDEKHO_DATA_DIR: dataDir, MOVIDEKHO_ORIGIN: base },
      stdio: 'ignore',
    }
  );
  t.after(async () => {
    if (!server.killed) server.kill('SIGTERM');
    await rm(dataDir, { force: true, recursive: true });
  });

  await waitForServer(`${base}/health`);

  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
  });

  // 1. Signed-in flows
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();

  await page.goto(`${base}/login`, { waitUntil: 'load' });
  await page.evaluate(
    async ({ userEmail, userPassword }) => {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-MovieDekho-Login': '1' },
        body: JSON.stringify({ mode: 'login', email: userEmail, password: userPassword }),
      });
      if (!res.ok) throw new Error(`Login failed: ${res.status}`);
    },
    { userEmail: email, userPassword: password }
  );

  await page.goto(`${base}/profiles`, { waitUntil: 'load' });
  const primaryDisabledBtn = page.getByRole('button', { name: 'Primary profile cannot be deleted' });
  await primaryDisabledBtn.waitFor();
  assert.equal(await primaryDisabledBtn.isDisabled(), true);

  // Create second profile
  await page.getByRole('button', { name: 'Add profile' }).click();
  await page.getByLabel('Profile name').fill('Alex');
  await page.getByRole('button', { name: 'CREATE PROFILE' }).click();
  const deleteAlexBtn = page.getByRole('button', { name: 'Delete profile Alex' });
  await deleteAlexBtn.waitFor();

  // Confirmation cancel keeps profile
  await deleteAlexBtn.click();
  const confirmDialog = page.getByRole('alertdialog');
  await confirmDialog.waitFor();
  await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await confirmDialog.count(), 0);
  await deleteAlexBtn.waitFor();

  // Profile deletion error path (404 from missing backend)
  await deleteAlexBtn.click();
  await confirmDialog.waitFor();
  await confirmDialog.getByRole('button', { name: 'Delete profile' }).click();
  const deleteErrAlert = confirmDialog.getByRole('alert');
  await deleteErrAlert.waitFor();
  assert.match(await deleteErrAlert.textContent(), /404|not implemented/i);

  // Profile deletion happy path (mocked 200 contract response)
  await page.route('**/api/account/profiles/*', async (route) => {
    if (route.request().method() === 'DELETE') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          deletedProfileId: 'alex',
          profiles: [sampleProfiles()[0]],
        }),
      });
      return;
    }
    await route.continue();
  });
  await confirmDialog.getByRole('button', { name: 'Delete profile' }).click();
  assert.equal(await page.getByRole('button', { name: 'Delete profile Alex' }).count(), 0);

  // Data export error path (500)
  await page.route('**/api/account/export', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Export service temporarily unavailable' }),
    });
  });
  await page.getByRole('button', { name: 'Export account data' }).click();
  const exportErrorAlert = page.getByRole('alert').filter({ hasText: 'Export service temporarily unavailable' });
  await exportErrorAlert.waitFor();

  // Data export happy path (200 JSON download)
  await page.unroute('**/api/account/export');
  await page.route('**/api/account/export', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        exportedAt: '2026-12-18T12:00:00.000Z',
        accountType: 'signed-in',
        source: 'server',
        locale: 'en-US',
        profiles: [],
      }),
    });
  });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export account data' }).click(),
  ]);
  assert.match(download.suggestedFilename(), /^moviedekho-account-export-.*\.json$/);

  // Account deletion typed confirmation + error path + happy path
  await page.getByRole('button', { name: 'Delete account' }).click();
  const permanentDeleteBtn = page.getByRole('button', { name: 'Permanently delete account' });
  await permanentDeleteBtn.waitFor();
  assert.equal(await permanentDeleteBtn.isDisabled(), true);

  await page.getByLabel(/Type DELETE to confirm/i).fill('DELETE');
  assert.equal(await permanentDeleteBtn.isDisabled(), false);

  // Error path: 405 from missing backend DELETE /api/account
  await permanentDeleteBtn.click();
  const acctErr = page.getByRole('alert').filter({ hasText: /DELETE \/api\/account|405/i });
  await acctErr.waitFor();

  // Happy path: mocked 200 contract response redirects to /login
  await page.route('**/api/account', async (route) => {
    if (route.request().method() === 'DELETE') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, deleted: true }),
      });
      return;
    }
    await route.continue();
  });
  await permanentDeleteBtn.click();
  await page.waitForURL('**/login?deleted=1');
  await ctx.close();

  // 2. Guest mode data export flow
  const guestCtx = await browser.newContext({ acceptDownloads: true });
  const guestPage = await guestCtx.newPage();
  await guestPage.goto(`${base}/login`, { waitUntil: 'load' });
  await guestPage.evaluate(async () => {
    const res = await fetch('/api/auth/guest', {
      method: 'POST',
      headers: { 'X-MovieDekho-Login': '1' },
    });
    if (!res.ok) throw new Error(`Guest login failed: ${res.status}`);
  });
  await guestPage.goto(`${base}/profiles`, { waitUntil: 'load' });
  await guestPage.getByRole('note').waitFor();
  assert.match(await guestPage.getByRole('note').textContent(), /Guest mode:/i);
  const [guestDownload] = await Promise.all([
    guestPage.waitForEvent('download'),
    guestPage.getByRole('button', { name: 'Export guest data' }).click(),
  ]);
  assert.match(guestDownload.suggestedFilename(), /^moviedekho-guest-export-.*\.json$/);
  await guestCtx.close();
});
