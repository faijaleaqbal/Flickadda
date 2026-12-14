import { NextRequest, NextResponse } from 'next/server';
import { getMediaItem } from '@/data/catalog';
import { slugForTitle, titlePath } from '@/lib/slug';
import {
  SESSION,
  appOrigin,
  isSameOriginPost,
  rateLimitCheck,
  requestBudgetKey,
  sessionInfo,
} from '@/lib/account.server';

const AUTH_REQUIRED_PREFIXES = [
  '/my-list',
  // /watchlist is not gated: it only issues a permanent redirect to /my-list,
  // which is itself gated. Gating it here turned the legacy URL into a login
  // bounce and hid the redirect.
  '/profiles',
  '/watch',
  '/api/account',
  '/api/avatar',
  '/api/intros',
] as const;

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

function requiresAuth(path: string): boolean {
  return AUTH_REQUIRED_PREFIXES.some((prefix) => matchesPrefix(path, prefix));
}

function expectsHtmlResponse(request: NextRequest): boolean {
  const accept = request.headers.get('accept') ?? '';
  const contentType = request.headers.get('content-type') ?? '';
  return (
    !contentType.includes('application/json') &&
    accept.includes('text/html') &&
    !accept.includes('application/json')
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rateLimitResponse(
  request: NextRequest,
  retryAfter: number,
  message: string,
  backHref = '/'
): NextResponse {
  const headers = {
    'Retry-After': String(retryAfter),
    'Cache-Control': 'no-store',
  };

  if (request.nextUrl.pathname.startsWith('/api/') && !expectsHtmlResponse(request)) {
    return NextResponse.json(
      { ok: false, error: message, retryAfter },
      { status: 429, headers }
    );
  }

  const safeMessage = escapeHtml(message);
  const safeHref = escapeHtml(backHref);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Too Many Requests — FlickAdda</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #06070c; color: #f7f7fb; font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
    main { max-width: 460px; background: #121521; border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; padding: 28px; text-align: center; }
    h1 { margin: 0 0 10px; font-size: 1.5rem; }
    p { margin: 0 0 18px; color: #b7bcd0; line-height: 1.55; }
    a { display: inline-block; padding: 10px 20px; border-radius: 999px; background: #7c3aed; color: #fff; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <h1>Slow down</h1>
    <p>${safeMessage} Please wait about ${retryAfter} seconds before trying again.</p>
    <a href="${safeHref}">Go back</a>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 429,
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}

const isDev = process.env.NODE_ENV === 'development';

const APP_CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://accounts.google.com/gsi/client`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://image.tmdb.org https://images.metahub.space https://static.tvmaze.com https://upload.wikimedia.org https://accounts.google.com",
  "font-src 'self'",
  `connect-src 'self' https://accounts.google.com${isDev ? ' ws: wss:' : ''}`,
  'frame-src https://nxsha.space https://nhdapi.com https://vidsrc.sh https://videasy.xyz https://accounts.google.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const AVATAR_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function isHttpsRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === 'https:') return true;
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  return forwardedProto === 'https';
}

function applySecurityHeaders(request: NextRequest, response: NextResponse, path: string): NextResponse {
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  response.headers.set('X-DNS-Prefetch-Control', 'off');
  response.headers.set('Content-Security-Policy', path === '/api/avatar' ? AVATAR_CSP : APP_CSP);

  if (isHttpsRequest(request)) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (
    (path.startsWith('/api/auth/') || path === '/api/account' || path === '/profiles' || path === '/my-list') &&
    !response.headers.has('Cache-Control')
  ) {
    response.headers.set('Cache-Control', 'no-store');
  }

  // Retire the old fingerprint cookie without using its value or touching the session cookie.
  const retiredDeviceCookie = 'flickadda_device';
  if (request.cookies.has(retiredDeviceCookie)) {
    response.cookies.set(retiredDeviceCookie, '', {
      path: '/',
      maxAge: 0,
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(request),
    });
    response.headers.set('Cache-Control', 'private, no-store');
  }

  return response;
}

function isValidHostHeader(host: string): boolean {
  if (!host || host.length > 259) return false;
  const colonIdx = host.indexOf(':');
  const hostname = colonIdx === -1 ? host : host.slice(0, colonIdx);
  const port = colonIdx === -1 ? '' : host.slice(colonIdx + 1);
  if (!hostname || !/^[a-z0-9.-]+$/i.test(hostname)) return false;
  if (colonIdx !== -1 && !/^\d{1,5}$/.test(port)) return false;
  return true;
}

function safeRedirectOrigin(request: NextRequest): string {
  if (process.env.FLICKADDA_ORIGIN) return appOrigin(request);
  const host = request.headers.get('host')?.trim();
  if (host && isValidHostHeader(host)) {
    const proto = isHttpsRequest(request) ? 'https:' : 'http:';
    return `${proto}//${host}`;
  }
  return appOrigin(request);
}

const LISTING_SORTS = new Set(['latest', 'library', 'popular', 'trending', 'top']);

function sanitizeNextTarget(raw: string): string {
  if (!raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127)) return '/';
  return raw;
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  const legacyTitle = /^\/title\/(movie|tv)\/([1-9]\d*)$/.exec(path);
  if (legacyTitle) {
    const type = legacyTitle[1] as 'movie' | 'tv';
    const item = getMediaItem(type, Number(legacyTitle[2]));
    if (item) {
      return applySecurityHeaders(
        request,
        NextResponse.redirect(new URL(titlePath(type, item.id, item.title), request.nextUrl.origin), 308),
        path
      );
    }
  }

  const detailSegment = /^\/(movie|tv)\/([1-9]\d*(?:-.+)?)$/.exec(path);
  if (detailSegment) {
    const type = detailSegment[1] as 'movie' | 'tv';
    const item = getMediaItem(type, Number(/^[1-9]\d*/.exec(detailSegment[2])?.[0]));
    if (item && detailSegment[2] !== slugForTitle(type, item.id, item.title)) {
      return applySecurityHeaders(
        request,
        NextResponse.redirect(new URL(titlePath(type, item.id, item.title), request.nextUrl.origin), 308),
        path
      );
    }
  }

  if (path.startsWith('/api/') && request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
    const origin = request.headers.get('origin');
    const fetchSite = request.headers.get('sec-fetch-site');
    if ((origin || fetchSite === 'cross-site' || fetchSite === 'same-site') && !isSameOriginPost(request)) {
      return applySecurityHeaders(
        request,
        NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
        path
      );
    }
  }

  const ipKey = requestBudgetKey(request);
  const isPerIp = ipKey !== 'shared';

  if (path === '/api/contact' && request.method === 'POST') {
    const check = rateLimitCheck(`contact:${ipKey}`, isPerIp ? 10 : 30);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many contact submissions. Please wait a moment and try again.',
          '/contact'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/api/search') {
    const check = rateLimitCheck(`search-api:${ipKey}`, isPerIp ? 60 : 180);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many search requests. Please wait a moment and try again.'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/search') {
    const check = rateLimitCheck(`search-page:${ipKey}`, isPerIp ? 60 : 180);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many search requests. Please wait a moment and try again.',
          '/'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/api/movies/latest' || path === '/api/list' || path === '/health') {
    const check = rateLimitCheck(`public:${path}:${ipKey}`, isPerIp ? 60 : 180);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many catalogue requests. Please wait a moment and try again.'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path.startsWith('/api/title/')) {
    const check = rateLimitCheck(`title-api:${ipKey}`, isPerIp ? 120 : 300);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many title requests. Please wait a moment and try again.'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/api/auth/password' || path === '/api/auth/google') {
    const check = rateLimitCheck(`auth-proxy:${ipKey}`, isPerIp ? 20 : 120);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many sign-in attempts. Please wait a minute and try again.',
          '/login'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/api/auth/guest') {
    const check = rateLimitCheck(`guest-proxy:${ipKey}`, isPerIp ? 25 : 120);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many guest session attempts. Please wait a minute and try again.',
          '/login'
        ),
        path
      );
    }
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  // An unrecognised ?sort= value is normalised with a real redirect, so the URL
  // always matches the heading the page renders (a render-time redirect would
  // only reach the browser after the shell had already streamed).
  if ((path === '/movies' || path === '/shows') && request.nextUrl.searchParams.has('sort')) {
    const sort = request.nextUrl.searchParams.get('sort') ?? '';
    if (sort === 'top-rated') {
      // ?sort=top-rated is the API spelling; the pages use ?sort=top.
      const target = new URL(path, request.url);
      request.nextUrl.searchParams.forEach((value, key) => {
        if (key !== 'sort') target.searchParams.append(key, value);
      });
      target.searchParams.set('sort', 'top');
      return applySecurityHeaders(request, NextResponse.redirect(target, 302), path);
    }
    if (!LISTING_SORTS.has(sort)) {
      const target = new URL(path, request.url);
      request.nextUrl.searchParams.forEach((value, key) => {
        if (key !== 'sort') target.searchParams.append(key, value);
      });
      return applySecurityHeaders(request, NextResponse.redirect(target, 302), path);
    }
  }

  if (!requiresAuth(path)) {
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) {
    if (path.startsWith('/api/')) {
      return applySecurityHeaders(
        request,
        NextResponse.json({ error: 'Sign in required' }, { status: 401 }),
        path
      );
    }
    const login = new URL('/login', safeRedirectOrigin(request));
    const safeNext = sanitizeNextTarget(path + request.nextUrl.search);
    if (safeNext !== '/') {
      login.searchParams.set('next', safeNext);
    }
    return applySecurityHeaders(request, NextResponse.redirect(login), path);
  }

  if (path.startsWith('/api/')) {
    const budget = session.isGuest ? `guest-api:${ipKey}` : `api:${session.account}`;
    const limit = session.isGuest ? (isPerIp ? 240 : 480) : 240;
    const check = rateLimitCheck(budget, limit);
    if (check.limited) {
      return applySecurityHeaders(
        request,
        rateLimitResponse(
          request,
          check.retryAfter,
          'Too many API requests. Please wait a moment and try again.'
        ),
        path
      );
    }
  }

  return applySecurityHeaders(request, NextResponse.next(), path);
}

export const config = { matcher: ['/((?!_next/static/|_next/image$|assets/|favicon.ico$).*)'] };
