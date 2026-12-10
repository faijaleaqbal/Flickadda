import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION,
  appOrigin,
  isSameOriginPost,
  rateLimited,
  requestBudgetKey,
  sessionInfo,
} from '@/lib/account.server';

const PUBLIC_PATHS = new Set([
  '/login',
  '/api/auth/google',
  '/api/auth/password',
  '/api/auth/guest',
  '/api/auth/logout',
  '/privacy',
  '/terms',
  '/robots.txt',
  '/sitemap.xml',
  '/contact',
  '/dmca',
]);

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

function sanitizeNextTarget(raw: string): string {
  if (!raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127)) return '/';
  return raw;
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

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

  if (PUBLIC_PATHS.has(path)) {
    return applySecurityHeaders(request, NextResponse.next(), path);
  }

  if (path === '/api/contact') {
    if (request.method === 'POST' && rateLimited('contact:' + requestBudgetKey(request), 20)) {
      return applySecurityHeaders(
        request,
        new NextResponse('Too many requests', { status: 429, headers: { 'Retry-After': '60' } }),
        path
      );
    }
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

  const budget = session.isGuest ? 'guest-api:' + requestBudgetKey(request) : 'api:' + session.account;
  if (path.startsWith('/api/') && rateLimited(budget, 240)) {
    return applySecurityHeaders(
      request,
      new NextResponse('Too many requests', { status: 429, headers: { 'Retry-After': '60' } }),
      path
    );
  }

  return applySecurityHeaders(request, NextResponse.next(), path);
}

export const config = { matcher: ['/((?!_next/static/|_next/image$|assets/|favicon.ico$).*)'] };
