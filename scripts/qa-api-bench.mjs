import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const BASE = (process.env.MOVIDEKHO_URL || 'http://127.0.0.1:3117').replace(/\/$/, '');
const CONCURRENCY = Number(process.env.QA_CONCURRENCY || 8);
const ITERATIONS = Number(process.env.QA_ITERATIONS || 24);

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

async function fetchRaw(path, options = {}) {
  const start = performance.now();
  const res = await fetch(`${BASE}${path}`, options);
  const buf = await res.arrayBuffer();
  const ms = performance.now() - start;
  return {
    status: res.status,
    headers: res.headers,
    bytes: buf.byteLength,
    bodyText: new TextDecoder().decode(buf),
    ms,
  };
}

async function checkSecurityAndAuth() {
  const results = {};

  // 1. Unauthenticated API checks
  const unauthSearch = await fetchRaw('/api/search?q=Inception');
  const unauthTitle = await fetchRaw('/api/title/movie/27205');
  results.unauthBlocked = {
    searchStatus: unauthSearch.status,
    titleStatus: unauthTitle.status,
    ok: unauthSearch.status === 401 && unauthTitle.status === 401,
  };

  // 2. Guest POST CSRF/header checks
  const badOriginGuest = await fetchRaw('/api/auth/guest', {
    method: 'POST',
    headers: { Origin: 'https://evil.example', 'x-moviedekho-login': '1' },
  });
  const missingHeaderGuest = await fetchRaw('/api/auth/guest', {
    method: 'POST',
    headers: { Origin: BASE },
  });
  results.guestCsrfGuard = {
    badOriginStatus: badOriginGuest.status,
    missingHeaderStatus: missingHeaderGuest.status,
    ok: badOriginGuest.status === 403 && missingHeaderGuest.status === 403,
  };

  // 3. Valid guest session creation
  const validGuest = await fetchRaw('/api/auth/guest', {
    method: 'POST',
    headers: { Origin: BASE, 'x-moviedekho-login': '1' },
  });
  const setCookies = typeof validGuest.headers.getSetCookie === 'function'
    ? validGuest.headers.getSetCookie()
    : [validGuest.headers.get('set-cookie')].filter(Boolean);
  const sessionCookie = setCookies
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('moviedekho_session='));

  assert.equal(validGuest.status, 200, `Guest login failed with ${validGuest.status}`);
  assert.ok(sessionCookie, 'Missing moviedekho_session Set-Cookie');

  const sessionAttrs = setCookies.find((c) => c.startsWith('moviedekho_session=')) || '';
  results.guestSessionCookie = {
    status: validGuest.status,
    httpOnly: /httponly/i.test(sessionAttrs),
    sameSite: sessionAttrs.match(/samesite=([^;]+)/i)?.[1] || null,
  };

  // 4. Security headers on /, /login, and /api/search
  const loginRes = await fetchRaw('/login');
  const homeRes = await fetchRaw('/', { headers: { Cookie: sessionCookie } });
  const apiRes = await fetchRaw('/api/search?q=Inception', {
    headers: { Cookie: sessionCookie, Origin: 'https://evil.example' },
  });
  const preflightRes = await fetchRaw('/api/search?q=Inception', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://evil.example',
      'Access-Control-Request-Method': 'GET',
    },
  });

  const pickHeaders = (h) => ({
    'x-content-type-options': h.get('x-content-type-options'),
    'x-frame-options': h.get('x-frame-options'),
    'referrer-policy': h.get('referrer-policy'),
    'content-security-policy': h.get('content-security-policy') ? '[present]' : null,
    'permissions-policy': h.get('permissions-policy') ? '[present]' : null,
    'strict-transport-security': h.get('strict-transport-security'),
    'x-powered-by': h.get('x-powered-by'),
    'access-control-allow-origin': h.get('access-control-allow-origin'),
    'cache-control': h.get('cache-control'),
  });

  results.headers = {
    login: { status: loginRes.status, ...pickHeaders(loginRes.headers) },
    home: { status: homeRes.status, ...pickHeaders(homeRes.headers) },
    apiEvilOrigin: { status: apiRes.status, ...pickHeaders(apiRes.headers) },
    preflightEvilOrigin: { status: preflightRes.status, ...pickHeaders(preflightRes.headers) },
    corsSafe:
      apiRes.headers.get('access-control-allow-origin') !== '*' &&
      apiRes.headers.get('access-control-allow-origin') !== 'https://evil.example' &&
      preflightRes.headers.get('access-control-allow-origin') !== '*' &&
      preflightRes.headers.get('access-control-allow-origin') !== 'https://evil.example',
  };

  return { sessionCookie, security: results };
}

async function benchEndpoint(name, path, cookie, total, concurrency) {
  // Warmup 1 request
  const warm = await fetchRaw(path, { headers: { Cookie: cookie } });
  const warmEtag = warm.headers.get('etag');
  let revalidated304 = null;
  if (warmEtag) {
    const cond = await fetchRaw(path, {
      headers: { Cookie: cookie, 'If-None-Match': warmEtag },
    });
    revalidated304 = cond.status === 304;
  }
  const latencies = [];
  const statuses = {};
  let bytesSum = 0;

  let nextIdx = 0;
  async function worker() {
    while (nextIdx < total) {
      const idx = nextIdx++;
      if (idx >= total) break;
      const res = await fetchRaw(path, { headers: { Cookie: cookie } });
      latencies.push(res.ms);
      statuses[res.status] = (statuses[res.status] || 0) + 1;
      bytesSum += res.bytes;
    }
  }

  const wallStart = performance.now();
  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
  const wallMs = performance.now() - wallStart;

  const sorted = [...latencies].sort((a, b) => a - b);
  return {
    name,
    path,
    total,
    concurrency: Math.min(concurrency, total),
    warmMs: Number(warm.ms.toFixed(2)),
    warmStatus: warm.status,
    cacheControl: warm.headers.get('cache-control'),
    etag: warmEtag ? '[present]' : null,
    revalidated304,
    statuses,
    avgKB: Number((bytesSum / total / 1024).toFixed(2)),
    rps: Number(((total / wallMs) * 1000).toFixed(1)),
    minMs: Number((sorted[0] ?? 0).toFixed(2)),
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
}

async function main() {
  const { sessionCookie, security } = await checkSecurityAndAuth();

  const endpoints = [
    ['search', '/api/search?q=Inception', ITERATIONS, CONCURRENCY],
    ['title_card', '/api/title/movie/27205?view=card', ITERATIONS, CONCURRENCY],
    ['title_detail', '/api/title/movie/27205', ITERATIONS, CONCURRENCY],
    ['intros', '/api/intros?type=tv&id=1396&durationMs=2700000', ITERATIONS, CONCURRENCY],
    ['avatar', '/api/avatar?seed=qa&style=lorelei', 12, 4],
    ['movies_latest', '/api/movies/latest?page=1', 6, 3],
  ];

  const benchmarks = [];
  for (const [name, path, total, conc] of endpoints) {
    benchmarks.push(await benchEndpoint(name, path, sessionCookie, total, conc));
  }

  // Test guest auth throughput (low count so we don't trip 20/min or 120/min limiter)
  const guestStart = performance.now();
  const guestRes = await fetchRaw('/api/auth/guest', {
    method: 'POST',
    headers: { Origin: BASE, 'x-moviedekho-login': '1' },
  });
  const guestMs = Number((performance.now() - guestStart).toFixed(2));

  const report = {
    baseUrl: BASE,
    timestamp: new Date().toISOString(),
    security,
    guestAuthSingle: { status: guestRes.status, ms: guestMs },
    benchmarks,
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
