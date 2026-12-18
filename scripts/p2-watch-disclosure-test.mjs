import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, register } from 'node:module';
import net from 'node:net';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const WORKSPACE = process.cwd();
const SRC_ROOT = pathToFileURL(join(WORKSPACE, 'src')).href + '/';
const require = createRequire(import.meta.url);
const TS_URL = pathToFileURL(require.resolve('typescript')).href;
const REACT_URL = pathToFileURL(require.resolve('react')).href;

const LOADER_SOURCE = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from ${JSON.stringify(TS_URL)};

const SRC_ROOT = ${JSON.stringify(SRC_ROOT)};
const REACT_URL = ${JSON.stringify(REACT_URL)};
const STUBS = new Set(['next/link', 'next/image', 'next/navigation', 'next/dynamic']);

function withExtension(specifier, ext) {
  const [base, suffix] = specifier.split(/(?=[?#])/);
  return base + ext + (suffix ?? '');
}

export async function resolve(specifier, context, nextResolve) {
  if (STUBS.has(specifier)) {
    return { url: 'stub:' + specifier, shortCircuit: true };
  }
  const mapped = specifier.startsWith('@/')
    ? SRC_ROOT + specifier.slice(2)
    : specifier === 'next/server'
      ? 'next/server.js'
      : specifier;

  try {
    return await nextResolve(mapped, context);
  } catch (error) {
    if (!mapped.startsWith('.') && !mapped.startsWith('file:') && !mapped.startsWith('/')) {
      throw error;
    }
    for (const ext of ['.ts', '.tsx', '.js', '.mjs']) {
      try {
        return await nextResolve(withExtension(mapped, ext), context);
      } catch {
        // try next extension
      }
    }
    for (const ext of ['.ts', '.tsx']) {
      try {
        return await nextResolve(withExtension(mapped.replace(/\\/$/, '') + '/index', ext), context);
      } catch {
        // try next index extension
      }
    }
    throw error;
  }
}

export async function load(url, context, nextLoad) {
  if (url === 'stub:next/link') {
    return {
      format: 'module',
      shortCircuit: true,
      source: [
        'import { createElement } from ' + JSON.stringify(REACT_URL) + ';',
        'export default function Link({ href, children, prefetch, ...rest }) {',
        "  const resolved = typeof href === 'string' ? href : (href && href.pathname) || '#';",
        "  return createElement('a', { href: resolved, ...rest }, children);",
        '}',
      ].join('\\n'),
    };
  }
  if (url === 'stub:next/image') {
    return {
      format: 'module',
      shortCircuit: true,
      source: [
        'import { createElement } from ' + JSON.stringify(REACT_URL) + ';',
        'export default function Image({ src, alt, fill, priority, unoptimized, ...rest }) {',
        "  return createElement('img', { src: typeof src === 'string' ? src : '', alt: alt ?? '', ...rest });",
        '}',
      ].join('\\n'),
    };
  }
  if (url === 'stub:next/navigation') {
    return {
      format: 'module',
      shortCircuit: true,
      source: [
        "export function usePathname() { return '/watch/movie/693134'; }",
        'export function useRouter() { return { push() {}, replace() {}, refresh() {}, back() {} }; }',
        'export function useSearchParams() { return new URLSearchParams(); }',
      ].join('\\n'),
    };
  }
  if (url === 'stub:next/dynamic') {
    return {
      format: 'module',
      shortCircuit: true,
      source: [
        'export default function dynamic() {',
        '  return function DynamicStub() { return null; };',
        '}',
      ].join('\\n'),
    };
  }

  if (url.endsWith('.tsx') || (url.startsWith('file:') && url.endsWith('.ts'))) {
    const filePath = fileURLToPath(url);
    const raw = readFileSync(filePath, 'utf8');
    const transpiled = ts.transpileModule(raw, {
      fileName: filePath,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    return {
      format: 'module',
      shortCircuit: true,
      source: transpiled.outputText,
    };
  }

  return nextLoad(url, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(LOADER_SOURCE).toString('base64')}`, import.meta.url);

const React = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { ProfileProvider } = await import('../src/components/sites/nextmax/ProfileProvider.tsx');
const {
  WatchPlayerClient,
  WatchPrePlayFacade,
  WatchProviderDisclosure,
  WatchSession,
} = await import('../src/components/sites/nextmax/WatchPlayerClient.tsx');
const { STREAM_PROVIDERS, BLOCKED_PROVIDER_STREAMS } = await import('../src/data/providers.ts');

const SAMPLE_DETAIL = {
  type: 'movie',
  id: 693134,
  title: 'Dune: Part Two',
  releaseDate: '2024-02-27',
  status: 'Released',
  ambientColor: '#7c3aed',
  runtime: 166,
  streamQuality: 'HD',
  originalLanguage: 'en',
  posterPath: '/poster.jpg',
  seasons: [],
};

function renderWatchSession(props) {
  return renderToStaticMarkup(
    React.createElement(
      ProfileProvider,
      { isGuestAccount: true, accountReady: true },
      React.createElement(WatchSession, {
        detail: SAMPLE_DETAIL,
        available: true,
        season: 1,
        episode: 1,
        profileReady: true,
        ...props,
      }),
    ),
  );
}

function assertDisclosurePresent(html, provider) {
  assert.equal(/<iframe\b/i.test(html), false, 'iframe must not render before Play is clicked');
  assert.ok(html.includes(provider.label), `disclosure must include provider name ${provider.label}`);
  assert.ok(html.includes(provider.host), `disclosure must include provider domain ${provider.host}`);
  assert.match(html, /operates independently/i);
  assert.match(html, /cookies/i);
  assert.match(html, /advertisements/i);
  assert.ok(
    html.includes('href="/privacy#third-party-embeds"'),
    'disclosure must link to /privacy#third-party-embeds',
  );
}

test('pre-Play facade discloses default provider (Filix), cookies/ads, Privacy Policy link, and renders no iframe', () => {
  const filix = STREAM_PROVIDERS.find((p) => p.id === 'filix');
  assert.ok(filix);

  const html = renderWatchSession({});
  assertDisclosurePresent(html, filix);
  assert.ok(html.includes('class="player-play-overlay"'), 'pre-Play facade button must be present');
  assert.ok(
    html.includes('aria-describedby="watch-provider-disclosure"'),
    'Play button should reference the disclosure region',
  );

  // Ensure Privacy Policy link is never nested inside a <button>.
  const buttonMatches = html.match(/<button\b[\s\S]*?<\/button>/gi) ?? [];
  for (const buttonHtml of buttonMatches) {
    assert.equal(/<a\b/i.test(buttonHtml), false, 'must not nest <a> inside <button>');
  }
});

test('WatchPlayerClient SSR output includes pre-Play disclosure without auto-loading an iframe', () => {
  const filix = STREAM_PROVIDERS.find((p) => p.id === 'filix');
  assert.ok(filix);

  const html = renderToStaticMarkup(
    React.createElement(
      ProfileProvider,
      { isGuestAccount: true, accountReady: true },
      React.createElement(WatchPlayerClient, {
        detail: SAMPLE_DETAIL,
        available: true,
        season: 1,
        episode: 1,
      }),
    ),
  );
  assertDisclosurePresent(html, filix);
});

test('pre-Play disclosure updates across all providers (Filix, Nexus, VidSrc) and respects blocked rules', () => {
  for (const provider of STREAM_PROVIDERS) {
    const html = renderWatchSession({ initialProvider: provider.id });
    assertDisclosurePresent(html, provider);

    if (provider.id === 'vidsrc') {
      assert.ok(html.includes('Open VidSrc in a new tab'));
    } else {
      assert.ok(html.includes(`External player: ${provider.label} (${provider.host})`));
    }
  }

  // Blocked movie:438631 on Filix falls back to Nexus before Play is clicked.
  const nexus = STREAM_PROVIDERS.find((p) => p.id === 'nexus');
  assert.ok(nexus);
  const blockedHtml = renderWatchSession({
    detail: { ...SAMPLE_DETAIL, id: 438631, title: 'Dune' },
    initialProvider: 'filix',
    blockedRules: BLOCKED_PROVIDER_STREAMS,
  });
  assertDisclosurePresent(blockedHtml, nexus);
  assert.equal(
    blockedHtml.includes('nhdapi.com'),
    false,
    'blocked Filix domain must not appear in disclosure when Filix is disallowed',
  );
});

test('WatchPrePlayFacade and WatchProviderDisclosure render cleanly in isolation', () => {
  const nexus = STREAM_PROVIDERS.find((p) => p.id === 'nexus');
  assert.ok(nexus);

  const facadeHtml = renderToStaticMarkup(
    React.createElement(WatchPrePlayFacade, {
      provider: nexus,
      resumeSeconds: 95,
      onPlay: () => {},
    }),
  );
  assert.ok(facadeHtml.includes('Resume at 1:35'));
  assert.ok(facadeHtml.includes('External player: Nexus (nxsha.space)'));
  assert.equal(/<iframe\b/i.test(facadeHtml), false);

  const disclosureHtml = renderToStaticMarkup(
    React.createElement(WatchProviderDisclosure, { provider: nexus }),
  );
  assertDisclosurePresent(disclosureHtml, nexus);
});

test('WatchPlayerClient.tsx preserves iframe sandbox and referrerPolicy attributes unchanged', () => {
  const source = readFileSync(
    join(WORKSPACE, 'src', 'components', 'sites', 'nextmax', 'WatchPlayerClient.tsx'),
    'utf8',
  );
  assert.ok(
    source.includes("const SANDBOX = 'allow-scripts allow-same-origin allow-presentation';"),
    'SANDBOX constant must remain unchanged',
  );
  assert.ok(
    source.includes('const FILIX_SANDBOX = `${SANDBOX} allow-popups`;'),
    'FILIX_SANDBOX constant must remain unchanged',
  );
  assert.ok(
    source.includes('sandbox={isNexus ? SANDBOX : FILIX_SANDBOX}'),
    'iframe sandbox attribute binding must remain unchanged',
  );
  assert.ok(
    source.includes('referrerPolicy="no-referrer"'),
    'iframe referrerPolicy attribute must remain unchanged',
  );
  assert.ok(
    source.includes('allow="autoplay; encrypted-media; fullscreen"'),
    'iframe allow attribute must remain unchanged',
  );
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

async function waitForServer(url, server, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server && server.exitCode !== null) {
      throw new Error(`Server exited early with code ${server.exitCode} before ${url} was ready`);
    }
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // server starting
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function launchBrowser(chromium) {
  if (process.env.PLAYWRIGHT_EXECUTABLE || process.env.PLAYWRIGHT_CHANNEL) {
    return chromium.launch({
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
      channel: process.env.PLAYWRIGHT_CHANNEL,
    });
  }
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // try next browser option
    }
  }
  return null;
}

test('interactive Watch page updates pre-Play disclosure on provider switch without loading iframe (when built)', async (t) => {
  const externalBase = process.env.WATCH_DISCLOSURE_BASE_URL;
  const hasBuild =
    existsSync(join(WORKSPACE, '.next', 'BUILD_ID')) &&
    existsSync(join(WORKSPACE, '.next', 'prerender-manifest.json'));
  if (!externalBase && !hasBuild) {
    t.skip('Complete production build (.next/BUILD_ID + .next/prerender-manifest.json) and WATCH_DISCLOSURE_BASE_URL not present');
    return;
  }

  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await launchBrowser(chromium);
  if (!browser) {
    t.skip('No Playwright browser executable available');
    return;
  }
  t.after(() => browser.close());

  let base;
  if (externalBase) {
    base = new URL(externalBase).origin;
  } else {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    const server = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
      { cwd: WORKSPACE, env: { ...process.env }, stdio: 'ignore' },
    );
    t.after(() => {
      if (!server.killed) server.kill('SIGTERM');
    });
    await waitForServer(`${base}/health`, server);
  }

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  t.after(() => context.close());

  const guestRes = await context.request.post(`${base}/api/auth/guest`, {
    headers: { origin: base, 'x-moviedekho-login': '1' },
  });
  assert.ok(guestRes.ok(), `expected guest session setup to succeed, got ${guestRes.status()}`);
  await context.addInitScript(() => sessionStorage.setItem('moviedekho:profile-session:v1', '1'));

  const externalRequests = [];
  await context.route('**/*', async (route) => {
    const reqOrigin = new URL(route.request().url()).origin;
    if (reqOrigin === base) return route.continue();
    externalRequests.push(route.request().url());
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: 'text/html', body: '<title>Mock player</title><h1>Mock</h1>' });
    }
    return route.abort();
  });

  const page = await context.newPage();
  await page.goto(`${base}/watch/movie/693134`, { waitUntil: 'networkidle' });

  const frame = page.locator('main iframe');
  const disclosure = page.getByRole('region', { name: 'Third-party player disclosure' });
  const providerGroup = page.getByRole('group', { name: 'Stream providers' });

  await disclosure.waitFor({ state: 'visible' });
  assert.equal(await frame.count(), 0, 'no iframe should exist before Play is clicked');
  assert.equal(externalRequests.length, 0, 'no third-party request should happen before Play is clicked');

  const filixText = await disclosure.textContent();
  assert.ok(filixText?.includes('Filix') && filixText.includes('nhdapi.com'));
  assert.match(filixText ?? '', /operates independently/i);
  assert.match(filixText ?? '', /cookies/i);
  assert.match(filixText ?? '', /advertisements/i);

  const privacyLink = disclosure.getByRole('link', { name: /Privacy Policy/i });
  assert.equal(await privacyLink.getAttribute('href'), '/privacy#third-party-embeds');

  // Switch to Nexus before clicking Play -> disclosure updates, still no iframe or external request.
  await providerGroup.getByRole('button', { name: 'Nexus', exact: true }).click();
  const nexusText = await disclosure.textContent();
  assert.ok(nexusText?.includes('Nexus') && nexusText.includes('nxsha.space'));
  assert.equal(await frame.count(), 0);
  assert.equal(externalRequests.length, 0);

  // Switch to VidSrc before clicking Play -> disclosure updates, still no iframe or external request.
  await providerGroup.getByRole('button', { name: 'VidSrc', exact: true }).click();
  const vidsrcText = await disclosure.textContent();
  assert.ok(vidsrcText?.includes('VidSrc') && vidsrcText.includes('vidsrc.sh'));
  assert.equal(await frame.count(), 0);
  assert.equal(externalRequests.length, 0);

  // Switch back to Nexus and click Play -> iframe mounts and disclosure hides during active playback.
  await providerGroup.getByRole('button', { name: 'Nexus', exact: true }).click();
  await page.locator('button.player-play-overlay').click();
  await frame.waitFor({ state: 'attached' });
  assert.equal(await frame.count(), 1);
  assert.ok(externalRequests.some((url) => url.startsWith('https://nxsha.space/')));
});
