import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const packaged = process.env.CHROMIUM_MODULE
  ? (await import(process.env.CHROMIUM_MODULE)).default : null;
const browser = await chromium.launch(packaged
  ? { args: packaged.args, executablePath: await packaged.executablePath() }
  : { headless: true });
const base = process.env.FLICKADDA_URL || 'http://127.0.0.1:3117';

async function start(page, isKids = false) {
  await page.addInitScript((kids) => {
    sessionStorage.setItem('flickadda:profile-session:v1', '1');
    if (kids) {
      localStorage.setItem('flickadda:active-profile:v1', 'kid');
      localStorage.setItem('flickadda:profiles:v1', JSON.stringify([{
        id: 'kid', name: 'Kids test', avatarSeed: 'kid', avatarStyle: 'lorelei', isKids: true,
        preferences: { locale: 'en-US' },
      }]));
    }
  }, isKids);
}
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 868 } });
  const page = await context.newPage();
  await start(page);
  const bad = await context.request.get(base + '/api/movies/latest?page=1&page=2');
  assert.equal(bad.status(), 400);

  const response = await context.request.get(base + '/api/movies/latest?page=1');
  assert.equal(response.status(), 200, 'live feed reached through FlickAdda API');
  const feed = await response.json();
  assert.ok(feed.items.length > 0 && feed.items.length <= 50);
  assert.ok(feed.items.every(({ status }) => status === 'Catalogue listing'));
  await page.goto(base + '/movies');
  await page.getByText(/Latest added · VidSrc catalogue/).waitFor();
  assert.equal(await page.locator('.grid .poster').count(), feed.items.length);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  if (feed.totalPages > 1) {
    await page.getByRole('link', { name: 'NEXT', exact: true }).click();
    await page.waitForURL('**/movies?page=2');
    await page.getByText(/^PAGE 2 OF /i).first().waitFor();
  }
  const card = feed.items[0];
  const details = await context.request.get(base + '/api/title/movie/' + card.id);
  assert.equal(details.status(), 200, 'feed item resolves to existing or live details');
  const detail = await details.json();
  assert.equal(detail.id, card.id);
  await page.goto(base + '/title/movie/' + card.id);
  await page.getByRole('heading', { name: detail.title, exact: true }).first().waitFor();
  console.log('Live API, title details, movie pagination and 390px layout passed');
  await context.close();

  const offline = await browser.newContext();
  const savedPage = await offline.newPage();
  await start(savedPage);
  await savedPage.route('**/api/movies/latest?*', route => route.fulfill({
    status: 503, json: { error: 'Live catalogue unavailable' },
  }));
  await savedPage.goto(base + '/movies');
  await savedPage.getByText(/Live catalogue unavailable. Showing saved movies.|Showing the last successful live listing./).waitFor();
  assert.ok(await savedPage.locator('.grid .poster').count() > 0);
  console.log('Refresh outage retains a usable movie list');
  await offline.close();

  const kidsContext = await browser.newContext();
  const kidsPage = await kidsContext.newPage();
  await start(kidsPage, true);
  let called = false;
  kidsPage.on('request', r => { if (r.url().includes('/api/movies/latest')) called = true; });
  await kidsPage.goto(base + '/movies?sort=latest');
  await kidsPage.getByRole('link', { name: 'LATEST ADDED' }).waitFor({ state: 'hidden' });
  assert.equal(called, false);
  assert.ok(await kidsPage.locator('.grid .poster').count() > 0);
  console.log('Kids profile cannot fetch live listings, including via a direct Latest Added URL');
  await kidsContext.close();
} finally {
  await browser.close();
}
