#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(PROJECT_ROOT, 'docs', 'research', 'nextmax', 'asset-manifest.json');

const CONCURRENCY = 12;
const MAX_RETRIES = 4;
const REQUEST_TIMEOUT_MS = 20000;

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: '*/*',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeUnicodeRange(range) {
  return range
    .split(',')
    .map((part) =>
      part
        .trim()
        .toUpperCase()
        .replace(/U\+0*([0-9A-F]+)/g, 'U+$1')
        .replace(/-0*([0-9A-F]+)/g, '-$1')
    )
    .join(',');
}

function isHtmlBuffer(buf) {
  const head = buf.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  return (
    head.startsWith('<!doctype html') ||
    head.startsWith('<html') ||
    head.startsWith('<?xml version="1.0"?><error')
  );
}

function verifyPayload(buf, contentType, expectedKind) {
  if (!buf || buf.length === 0) {
    return 'Empty 0-byte response';
  }
  if (isHtmlBuffer(buf)) {
    return `HTML/error response instead of ${expectedKind} (Content-Type: ${contentType})`;
  }

  if (expectedKind === 'font') {
    if (buf.length < 4 || buf.subarray(0, 4).toString('ascii') !== 'wOF2') {
      return `Invalid WOFF2 magic bytes (Content-Type: ${contentType})`;
    }
    return null;
  }

  if (expectedKind === 'svg') {
    const text = buf.subarray(0, 512).toString('utf8').trimStart();
    if (!text.includes('<svg')) {
      return `Invalid SVG markup (Content-Type: ${contentType})`;
    }
    return null;
  }

  if (expectedKind === 'image') {
    if (contentType && contentType.includes('text/html')) {
      return `Unexpected Content-Type: ${contentType}`;
    }
    const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47;
    const isWebp =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    const isSvg = buf.subarray(0, 256).toString('utf8').includes('<svg');
    if (!isJpg && !isPng && !isWebp && !isSvg) {
      return `Unrecognized image signature (Content-Type: ${contentType}, bytes: ${buf.length})`;
    }
    return null;
  }

  return null;
}

async function fetchWithRetries(url, expectedKind) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
      if (res.status === 429) {
        throw new Error('HTTP 429 Too Many Requests');
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const contentType = res.headers.get('content-type') || '';
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      const validationErr = verifyPayload(buf, contentType, expectedKind);
      if (validationErr) {
        throw new Error(validationErr);
      }
      return { buf, contentType };
    } catch (err) {
      lastError = err;
      if (String(err?.message || err).includes('429')) {
        // Don't hammer rate-limited endpoints; allow immediate fallback.
        break;
      }
      if (attempt < MAX_RETRIES) {
        await sleep(300 * attempt + Math.floor(Math.random() * 200));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

async function buildGoogleFontsFallbackMap() {
  const cssUrl =
    'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Encode+Sans:wght@400;500;600;700&family=Yeseva+One&display=swap';
  const res = await fetch(cssUrl, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`Google Fonts CSS fetch failed: HTTP ${res.status}`);
  }
  const css = await res.text();
  const map = new Map();
  const faceRegex = /@font-face\s*\{([^}]+)\}/g;
  let match;
  while ((match = faceRegex.exec(css)) !== null) {
    const block = match[1];
    const family = block.match(/font-family:\s*['"]([^'"]+)['"]/)?.[1];
    const weight = block.match(/font-weight:\s*(\d+)/)?.[1];
    const srcUrl = block.match(/src:\s*url\((https:\/\/[^)]+\.woff2)\)/)?.[1];
    const unicodeRange = block.match(/unicode-range:\s*([^;]+)/)?.[1];
    if (family && weight && srcUrl && unicodeRange) {
      const key = `${family}|${weight}|${normalizeUnicodeRange(unicodeRange)}`;
      map.set(key, srcUrl);
    }
  }
  return map;
}

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  const results = new Array(items.length);
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fileIsValidOnDisk(absPath, expectedKind) {
  try {
    const stat = await fs.stat(absPath);
    if (stat.size === 0) return false;
    const buf = await fs.readFile(absPath);
    return verifyPayload(buf, '', expectedKind) === null;
  } catch {
    return false;
  }
}

async function main() {
  const raw = await fs.readFile(MANIFEST_PATH, 'utf8');
  const manifest = JSON.parse(raw);

  const tasks = [];

  // 1. Fonts (group by sourceUrl, keep metadata for Google Fonts fallback)
  const fontUrlMap = new Map();
  for (const font of manifest.fonts || []) {
    if (!fontUrlMap.has(font.sourceUrl)) {
      fontUrlMap.set(font.sourceUrl, { meta: font, localPaths: [] });
    }
    fontUrlMap.get(font.sourceUrl).localPaths.push(font.localPath);
  }
  for (const [sourceUrl, entry] of fontUrlMap.entries()) {
    tasks.push({
      category: 'font',
      expectedKind: 'font',
      sourceUrl,
      localPaths: entry.localPaths,
      meta: entry.meta,
    });
  }

  // 2. Avatars
  for (const avatar of manifest.avatars || []) {
    tasks.push({
      category: 'avatar',
      expectedKind: 'svg',
      sourceUrl: avatar.sourceUrl,
      localPaths: [avatar.localPath],
      meta: avatar,
    });
  }

  // 3. Images
  const imageUrlMap = new Map();
  for (const img of manifest.images || []) {
    if (!imageUrlMap.has(img.sourceUrl)) {
      imageUrlMap.set(img.sourceUrl, new Set());
    }
    imageUrlMap.get(img.sourceUrl).add(img.localPath);
  }
  for (const [sourceUrl, localPathSet] of imageUrlMap.entries()) {
    tasks.push({
      category: 'media',
      expectedKind: 'image',
      sourceUrl,
      localPaths: [...localPathSet],
    });
  }

  console.log(
    `Preparing ${tasks.length} unique URL fetches (${manifest.fonts?.length || 0} font files, ${
      manifest.avatars?.length || 0
    } avatar files, ${manifest.images?.length || 0} media entries)...`
  );

  let googleFontMapPromise = null;
  const getGoogleFontMap = () => {
    if (!googleFontMapPromise) {
      googleFontMapPromise = buildGoogleFontsFallbackMap();
    }
    return googleFontMapPromise;
  };

  let downloadedFiles = 0;
  let skippedExisting = 0;
  const failures = [];

  await runPool(tasks, CONCURRENCY, async (task) => {
    const absPaths = task.localPaths.map((p) => path.join(PROJECT_ROOT, p));
    const allExistValid = (
      await Promise.all(absPaths.map((abs) => fileIsValidOnDisk(abs, task.expectedKind)))
    ).every(Boolean);

    if (allExistValid) {
      skippedExisting += absPaths.length;
      return;
    }

    try {
      let result;
      try {
        result = await fetchWithRetries(task.sourceUrl, task.expectedKind);
      } catch (primaryErr) {
        if (task.category === 'font' && task.meta) {
          const gfMap = await getGoogleFontMap();
          const key = `${task.meta.family}|${task.meta.weight}|${normalizeUnicodeRange(
            task.meta.unicodeRange
          )}`;
          const fallbackUrl = gfMap.get(key);
          if (!fallbackUrl) throw primaryErr;
          result = await fetchWithRetries(fallbackUrl, 'font');
        } else if (task.category === 'avatar' && task.meta) {
          const style = encodeURIComponent(task.meta.style || 'lorelei');
          const seed = encodeURIComponent(task.meta.seed || 'nextmax-default');
          const fallbackUrl = `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}`;
          result = await fetchWithRetries(fallbackUrl, 'svg');
        } else {
          throw primaryErr;
        }
      }

      for (const absPath of absPaths) {
        await fs.mkdir(path.dirname(absPath), { recursive: true });
        await fs.writeFile(absPath, result.buf);
        downloadedFiles++;
      }
    } catch (err) {
      failures.push({
        category: task.category,
        sourceUrl: task.sourceUrl,
        localPaths: task.localPaths,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  console.log(
    `Done. Downloaded/wrote ${downloadedFiles} files, skipped ${skippedExisting} valid existing files, failures: ${failures.length}.`
  );

  if (failures.length > 0) {
    console.error('Failed assets:');
    for (const f of failures) {
      console.error(` - [${f.category}] ${f.sourceUrl} -> ${f.localPaths.join(', ')}: ${f.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
