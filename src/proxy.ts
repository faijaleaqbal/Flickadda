import { NextRequest, NextResponse } from 'next/server';
import { SESSION, appOrigin, sessionInfo, requestBudgetKey, rateLimited } from '@/lib/account.server';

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

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (PUBLIC_PATHS.has(path)) return NextResponse.next();
  if (path === '/api/contact') {
    if (request.method === 'POST' && rateLimited('contact:' + requestBudgetKey(request), 20)) {
      return new NextResponse('Too many requests', { status: 429, headers: { 'Retry-After': '60' } });
    }
    return NextResponse.next();
  }
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    const login = new URL('/login', appOrigin(request));
    login.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  const budget = session.isGuest ? 'guest-api:' + requestBudgetKey(request) : 'api:' + session.account;
  if (path.startsWith('/api/') && rateLimited(budget, 240)) {
    return new NextResponse('Too many requests', { status: 429, headers: { 'Retry-After': '60' } });
  }
  return NextResponse.next();
}
export const config = { matcher: ['/((?!_next/static/|_next/image$|assets/|favicon.ico$).*)'] };
