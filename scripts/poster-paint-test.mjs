import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

/**
 * Guards the P0 poster regression: a card must paint its real artwork as soon
 * as the image loads. The placeholder tile is a background layer, so the <img>
 * must fill the card frame (overlap ~100%) and be opaque. Natural size alone is
 * not enough — the bug shipped with naturalWidth > 0 and zero painted cards.
 *
 * Usage: FLICKADDA_URL=http://127.0.0.1:3117 node scripts/poster-paint-test.mjs
 */

const BASE = (process.env.FLICKADDA_URL || 'http://127.0.0.1:3117').replace(/\/$/, '');
assert.ok(
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(BASE).hostname),
  'Run against a local server; this test writes screenshots and needs no credentials.'
);
const OUT = process.env.POSTER_EVIDENCE_DIR || join('reports', 'posters', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(OUT, { recursive: true });

const TARGETS = [
  { name: 'shows-popular', path: '/shows', card: '.grid .poster' },
  { name: 'shows-top-rated', path: '/shows?sort=top', card: '.grid .poster' },
  { name: 'shows-trending', path: '/shows?sort=trending', card: '.grid .poster' },
  { name: 'movies-latest', path: '/movies', card: '.grid .poster' },
  { name: 'home-rails', path: '/', card: '.watch-shelf-first .watch-card' },
  { name: 'search', path: '/search?q=the', card: '.grid .poster' },
];

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false, dpr: 1 },
  { name: '360', width: 360, height: 800, isMobile: true, dpr: 2 },
  { name: '390', width: 390, height: 844, isMobile: true, dpr: 2 },
];

const LIMIT = 20;

async function measure(page, selector) {
  return page.evaluate(
    ({ selector, limit }) => {
      const cards = Array.from(document.querySelectorAll(selector)).slice(0, limit);
      const rows = cards.map((card) => {
        const media = card.querySelector('.poster-media, .watch-poster, .media-frame') || card;
        const img = media.querySelector('img');
        const frame = media.getBoundingClientRect();
        let overlap = 0;
        let opaque = false;
        let objectFit = null;
        if (img) {
          const r = img.getBoundingClientRect();
          const w = Math.max(0, Math.min(frame.right, r.right) - Math.max(frame.left, r.left));
          const h = Math.max(0, Math.min(frame.bottom, r.bottom) - Math.max(frame.top, r.top));
          overlap = frame.width && frame.height ? (w * h) / (frame.width * frame.height) : 0;
          const cs = getComputedStyle(img);
          opaque = Number(cs.opacity) > 0.05 && cs.visibility !== 'hidden' && cs.display !== 'none';
          objectFit = cs.objectFit;
        }
        const loaded = Boolean(img && img.complete && img.naturalWidth > 0);
        return {
          title: (card.querySelector('.poster-title, .watch-name') || card).textContent.trim().slice(0, 48),
          naturalWidth: img ? img.naturalWidth : 0,
          currentSrc: img ? img.currentSrc : '',
          overlap: +overlap.toFixed(2),
          opaque,
          objectFit,
          loaded,
          painted: loaded && opaque && overlap > 0.95,
          inViewport: (() => {
            const r = media.getBoundingClientRect();
            const w = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left));
            const h = Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
            // A card only counts as in view when a meaningful part is on screen;
            // a card clipped to the rail edge is not visible yet.
            return w * h > 1500;
          })(),
        };
      });
      return {
        total: rows.length,
        painted: rows.filter((r) => r.painted).length,
        loaded: rows.filter((r) => r.loaded).length,
        failures: rows.filter((r) => !r.painted),
        rows,
      };
    },
    { selector, limit: LIMIT }
  );
}

async function scrollEachCardIntoView(page, selector) {
  const count = await page.locator(selector).count();
  const total = Math.min(count, LIMIT);
  for (let i = 0; i < total; i += 1) {
    await page.locator(selector).nth(i).evaluate((el) => {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    });
    await page.waitForTimeout(90);
  }
}

async function waitForImages(page, selector) {
  await page.waitForFunction(
    ({ selector, limit }) => {
      const cards = Array.from(document.querySelectorAll(selector)).slice(0, limit);
      return cards.every((card) => {
        const img = card.querySelector('.poster-media img, .watch-poster img, .media-frame img');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      });
    },
    { selector, limit: LIMIT },
    { timeout: 45_000 }
  );
}

/** Screenshot the card with and without its <img>; identical pixels = not painted. */
async function pixelsChangeWhenImageHidden(page, card) {
  const media = card.locator('.poster-media, .watch-poster, .media-frame').first();
  const before = await media.screenshot();
  await media.evaluate((el) => {
    const img = el.querySelector('img');
    if (img) img.style.visibility = 'hidden';
  });
  await page.waitForTimeout(80);
  const after = await media.screenshot();
  await media.evaluate((el) => {
    const img = el.querySelector('img');
    if (img) img.style.visibility = '';
  });
  return !before.equals(after);
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const results = [];

try {
  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.dpr,
      isMobile: viewport.isMobile,
      hasTouch: viewport.isMobile,
    });

    for (const target of TARGETS) {
      const page = await context.newPage();
      const response = await page.goto(BASE + target.path, { waitUntil: 'domcontentloaded' });
      assert.equal(response?.status(), 200, `${target.name} must respond 200`);
      await page.waitForSelector(target.card, { timeout: 60_000 });

      await scrollEachCardIntoView(page, target.card);
      await waitForImages(page, target.card);
      await page.waitForTimeout(400);

      const afterScroll = await measure(page, target.card);
      assert.equal(afterScroll.total, LIMIT, `${target.name}: expected ${LIMIT} cards`);
      assert.equal(
        afterScroll.painted,
        LIMIT,
        `${target.name}/${viewport.name}: only ${afterScroll.painted}/${LIMIT} cards painted after scrolling. ${afterScroll.failures
          .slice(0, 4)
          .map((f) => `${f.title} (naturalWidth=${f.naturalWidth}, overlap=${f.overlap}, opaque=${f.opaque})`)
          .join('; ')}`
      );
      for (const row of afterScroll.rows) {
        assert.ok(row.naturalWidth > 0, `${row.title}: naturalWidth must be > 0`);
        assert.notEqual(row.objectFit, 'none', `${row.title}: object-fit must not be none`);
      }

      const visibleCard = page.locator(target.card).first();
      const paintedPixels = await pixelsChangeWhenImageHidden(page, visibleCard);
      assert.ok(paintedPixels, `${target.name}/${viewport.name}: card pixels do not change when the poster is hidden`);

      await page.screenshot({ path: join(OUT, `${target.name}-${viewport.name}.png`) });

      // Cache-warm reload: in-viewport cards must paint with no scrolling at all.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector(target.card, { timeout: 60_000 });
      await page.waitForTimeout(2500);
      // Give lazy observers + network/decode a fair window, still with zero user input.
      await page
        .waitForFunction(
          ({ selector, limit }) => {
            const cards = Array.from(document.querySelectorAll(selector)).slice(0, limit);
            const visible = cards.filter((card) => {
              const media = card.querySelector('.poster-media, .watch-poster, .media-frame') || card;
              const r = media.getBoundingClientRect();
              const w = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left));
              const h = Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
              return w * h > 1500;
            });
            return (
              visible.length > 0 &&
              visible.every((card) => {
                const img = card.querySelector('.poster-media img, .watch-poster img, .media-frame img');
                return Boolean(img && img.complete && img.naturalWidth > 0);
              })
            );
          },
          { selector: target.card, limit: LIMIT },
          { timeout: 8000 }
        )
        .catch(() => {});
      const warm = await measure(page, target.card);
      const visible = warm.rows.filter((row) => row.inViewport);
      assert.ok(visible.length > 0, `${target.name}/${viewport.name}: no card is in the initial viewport`);
      const unpaintedVisible = visible.filter((row) => !row.painted);
      assert.equal(
        unpaintedVisible.length,
        0,
        `${target.name}/${viewport.name}: ${unpaintedVisible.length} in-viewport cards did not paint without scrolling`
      );

      results.push({
        viewport: viewport.name,
        target: target.name,
        afterScroll: { painted: afterScroll.painted, total: afterScroll.total },
        warmInViewport: { painted: visible.filter((r) => r.painted).length, total: visible.length },
        pixelsChangeWhenImageHidden: paintedPixels,
        screenshot: join(OUT, `${target.name}-${viewport.name}.png`),
        failures: afterScroll.failures.map(({ title, naturalWidth, overlap, opaque, currentSrc }) => ({
          title,
          naturalWidth,
          overlap,
          opaque,
          currentSrc,
        })),
      });
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}

await writeFile(join(OUT, 'results.json'), JSON.stringify({ base: BASE, results }, null, 2));
for (const entry of results) {
  console.log(
    `${entry.viewport.padEnd(8)} ${entry.target.padEnd(16)} after-scroll=${entry.afterScroll.painted}/${entry.afterScroll.total} ` +
      `warm-in-viewport=${entry.warmInViewport.painted}/${entry.warmInViewport.total} pixel-proof=${entry.pixelsChangeWhenImageHidden}`
  );
}
console.log(`Poster evidence: ${OUT}`);
