import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_STREAM_PROVIDER, STREAM_PROVIDERS, buildProviderEmbedUrl } from '../src/data/providers.ts';

const BASE = (process.env.FLICKADDA_URL || 'http://127.0.0.1:3117').replace(/\/$/, '');
const ORIGIN = new URL(BASE).origin;

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_MODULE) {
    return import(process.env.PLAYWRIGHT_MODULE);
  }
  try {
    return await import('playwright');
  } catch {
    const npxCache = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
    if (fs.existsSync(npxCache)) {
      for (const entry of fs.readdirSync(npxCache)) {
        const candidate = path.join(npxCache, entry, 'node_modules', 'playwright', 'index.mjs');
        if (fs.existsSync(candidate)) {
          return import(pathToFileURL(candidate).href);
        }
      }
    }
  }
  throw new Error('Playwright not found. Set PLAYWRIGHT_MODULE or install playwright.');
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function launchBrowser() {
  const { chromium } = await loadPlaywright();
  if (process.env.CHROMIUM_MODULE) {
    const packaged = (await import(process.env.CHROMIUM_MODULE)).default;
    return chromium.launch({ args: packaged.args, executablePath: await packaged.executablePath() });
  }
  try {
    return await chromium.launch({ headless: true });
  } catch {
    const executablePath = findChromeExecutable();
    if (!executablePath) throw new Error('No Chromium/Chrome/Edge executable found');
    return chromium.launch({ executablePath, headless: true });
  }
}

async function createAuthenticatedContext(browser, opts = {}) {
  const context = await browser.newContext(opts);
  const externalRequests = [];
  const failedSameOrigin = [];

  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === ORIGIN) {
      return route.continue();
    }
    externalRequests.push(req.url());
    if (req.isNavigationRequest()) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<title>Player fixture</title><h1>Mock player</h1>',
      });
    }
    if (req.resourceType() === 'image') {
      return route.fulfill({
        status: 200,
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
      });
    }
    return route.abort();
  });

  // Obtain guest session cookie via API
  const res = await context.request.post(`${BASE}/api/auth/guest`, {
    headers: { Origin: BASE, 'x-flickadda-login': '1' },
  });
  assert.equal(res.status(), 200, `Guest auth failed with ${res.status()}`);

  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    const reason = req.failure()?.errorText || 'failed';
    if (url.startsWith(ORIGIN) && reason !== 'net::ERR_ABORTED') {
      failedSameOrigin.push({ url, reason });
    }
  });
  page.on('response', (resp) => {
    const url = resp.url();
    if (url.startsWith(ORIGIN) && resp.status() >= 400 && !url.includes('/api/movies/latest')) {
      failedSameOrigin.push({ url, status: resp.status() });
    }
  });

  // Install CLS observer
  await page.addInitScript(() => {
    window.__qaCls = 0;
    try {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__qaCls += entry.value;
          }
        }
      });
      po.observe({ type: 'layout-shift', buffered: true });
    } catch {
      // ignore if unsupported
    }
  });

  return { context, page, consoleErrors, pageErrors, failedSameOrigin, externalRequests };
}

async function measureRoute(page, routePath) {
  console.error(`[qa-browser] visiting ${routePath}`);
  await page.evaluate(() => { window.__qaCls = 0; });
  const t0 = performance.now();
  await page.goto(`${BASE}${routePath}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  const loadMs = Number((performance.now() - t0).toFixed(1));
  const metrics = await page.evaluate(() => ({
    cls: Number((window.__qaCls || 0).toFixed(4)),
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    domNodes: document.querySelectorAll('*').length,
    heapMB: performance.memory
      ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2))
      : null,
  }));
  return { routePath, loadMs, ...metrics };
}

async function runViewportAudit(browser, label, viewportOpts) {
  console.error(`[qa-browser] starting ${label} audit`);
  const { context, page, consoleErrors, pageErrors, failedSameOrigin, externalRequests } =
    await createAuthenticatedContext(browser, viewportOpts);

  const routes = [];
  for (const r of ['/', '/movies', '/search?q=Inception', '/title/movie/693134', '/watch/movie/693134']) {
    routes.push(await measureRoute(page, r));
  }

  console.error(`[qa-browser] ${label}: checking player controls`);
  // Test Watch player controls on movie 693134
  const group = page.getByRole('group', { name: 'Stream providers' });
  await group.waitFor();
  const frame = page.locator('main iframe');
  await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();

  for (const provider of STREAM_PROVIDERS) {
    const btn = group.getByRole('button', { name: provider.label, exact: true });
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    if (provider.id === 'vidsrc') {
      assert.equal(await frame.count(), 0);
      assert.equal(await page.getByRole('link', { name: 'Open VidSrc in a new tab' }).getAttribute('href'),
        buildProviderEmbedUrl(provider, 'movie', 693134));
      continue;
    }
    assert.equal(await frame.getAttribute('src'), buildProviderEmbedUrl(provider, 'movie', 693134));
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox');
    await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
  }
  await group.getByRole('button', { name: DEFAULT_STREAM_PROVIDER.label, exact: true }).click();
  await page.getByRole('button', { name: 'Reload player', exact: true }).click();
  await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();

  // Test TV episode & season switching
  await page.goto(`${BASE}/watch/tv/2734?season=1&episode=1`, { waitUntil: 'domcontentloaded' });
  await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
  await page.getByRole('link', { name: /^2\./ }).click();
  await page.waitForURL('**/watch/tv/2734?season=1&episode=2');
  assert.equal(
    await frame.getAttribute('src'),
    buildProviderEmbedUrl(DEFAULT_STREAM_PROVIDER, 'tv', 2734, 1, 2)
  );
  await page.getByRole('link', { name: 'Season 2', exact: true }).click();
  await page.waitForURL('**/watch/tv/2734?season=2&episode=1');
  assert.equal(
    await frame.getAttribute('src'),
    buildProviderEmbedUrl(DEFAULT_STREAM_PROVIDER, 'tv', 2734, 2, 1)
  );

  // Test DOM node & memory stability across Hero modal open/close cycles on /
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  const moreInfoBtn = page.locator('.hero-slide[data-active="true"] button.hero-more-info').first();
  await moreInfoBtn.waitFor();
  const beforeStability = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
  }));
  for (let i = 0; i < 3; i++) {
    await page.locator('.hero-slide[data-active="true"] button.hero-more-info').first().click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button', { name: 'Close modal' }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  }
  const afterStability = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
  }));

  await context.close();

  return {
    label,
    viewport: viewportOpts.viewport,
    routes,
    playerControlsPassed: true,
    stability: {
      domNodesBefore: beforeStability.domNodes,
      domNodesAfter: afterStability.domNodes,
      domDelta: afterStability.domNodes - beforeStability.domNodes,
      heapBeforeMB: beforeStability.heapMB,
      heapAfterMB: afterStability.heapMB,
    },
    consoleErrors,
    pageErrors,
    failedSameOrigin,
    externalRequestsCount: externalRequests.length,
  };
}

async function runSlow3gAudit(browser) {
  const { context, page, consoleErrors, pageErrors, failedSameOrigin } =
    await createAuthenticatedContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    downloadThroughput: (50 * 1024), // 400 kbps
    uploadThroughput: (25 * 1024),
    latency: 400,
  });

  const t0 = performance.now();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.getByRole('heading', { name: 'Explore movies, TV shows and anime' }).waitFor({ timeout: 30000 });
  const homeMs = Number((performance.now() - t0).toFixed(1));

  const t1 = performance.now();
  await page.goto(`${BASE}/watch/movie/693134`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.getByRole('group', { name: 'Stream providers' }).waitFor({ timeout: 30000 });
  const watchMs = Number((performance.now() - t1).toFixed(1));

  await context.close();
  return {
    homeDomReadyMs: homeMs,
    watchPlayerReadyMs: watchMs,
    consoleErrors,
    pageErrors,
    failedSameOrigin,
  };
}

async function runKidsWatchCheck(browser) {
  const { context, page, consoleErrors, pageErrors, failedSameOrigin } =
    await createAuthenticatedContext(browser, { viewport: { width: 1280, height: 720 } });

  // Register a throwaway account (non-guest) so Kids profile creation & persistence can be tested
  const regRes = await context.request.post(`${BASE}/api/auth/password`, {
    headers: { Origin: BASE, 'x-flickadda-login': '1', 'Content-Type': 'application/json' },
    data: { mode: 'register', email: `qa_kids_${Date.now().toString(36)}@gmail.com`, password: 'qa_password_123' },
  });
  assert.equal(regRes.status(), 200, `Password register failed with ${regRes.status()}`);

  await page.goto(`${BASE}/profiles?next=%2Fwatch%2Fmovie%2F693134`, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Add profile' }).click();
  await page.getByLabel('Profile name').fill('Kids QA');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create profile' }).click();
  await page.locator('.profile-entry-continue').click();
  await page.waitForURL('**/watch/movie/693134');
  await page.getByText('External players and their ads are not available in Kids profiles.').waitFor();
  const iframeCount = await page.locator('main iframe').count();
  const providerGroupCount = await page.getByRole('group', { name: 'Stream providers' }).count();
  assert.equal(iframeCount, 0);
  assert.equal(providerGroupCount, 0);
  await context.close();
  return { kidsBlocked: true, iframeCount, providerGroupCount, consoleErrors, pageErrors, failedSameOrigin };
}

async function main() {
  const browser = await launchBrowser();
  try {
    const desktop = await runViewportAudit(browser, 'desktop', { viewport: { width: 1366, height: 860 } });
    const mobile = await runViewportAudit(browser, 'mobile', {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const slow3g = await runSlow3gAudit(browser);
    const kidsWatch = await runKidsWatchCheck(browser);

    const summary = { baseUrl: BASE, desktop, mobile, slow3g, kidsWatch };
    console.log(JSON.stringify(summary, null, 2));

    const allErrors = [
      ...desktop.pageErrors,
      ...mobile.pageErrors,
      ...slow3g.pageErrors,
      ...kidsWatch.pageErrors,
    ];
    assert.equal(allErrors.length, 0, `Page errors detected: ${JSON.stringify(allErrors)}`);
    assert.equal(desktop.failedSameOrigin.length, 0);
    assert.equal(mobile.failedSameOrigin.length, 0);
    assert.equal(slow3g.failedSameOrigin.length, 0);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
