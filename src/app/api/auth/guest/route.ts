import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { appOrigin, guestAccessEnabled, isSameOriginPost, rateLimited, setSessionCookies } from '@/lib/account.server';

export async function POST(request: Request) {
  if (!guestAccessEnabled()) return new Response(null, { status: 403 });
  if (!isSameOriginPost(request) || request.headers.get('x-flickadda-login') !== '1') {
    return new Response(null, { status: 403 });
  }
  const ip = process.env.FLICKADDA_TRUST_REAL_IP === '1' && request.headers.get('x-real-ip');
  if (rateLimited('guest:' + (ip || 'shared'), ip ? 20 : 120)) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const guestSubject = `guest:${randomBytes(16).toString('hex')}`;
  const response = NextResponse.json({ ok: true });
  setSessionCookies(response, guestSubject, appOrigin(request).startsWith('https:'), true);
  return response;
}
