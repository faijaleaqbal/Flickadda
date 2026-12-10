import { OAuth2Client } from 'google-auth-library';
import { NextResponse } from 'next/server';
import { appOrigin, isSameOriginPost, rateLimited, setSessionCookies } from '@/lib/account.server';

const google = new OAuth2Client();
export async function POST(request: Request) {
  if (!isSameOriginPost(request) || request.headers.get('x-flickadda-login') !== '1') {
    return new Response(null, { status: 403 });
  }
  const ip = process.env.FLICKADDA_TRUST_REAL_IP === '1' && request.headers.get('x-real-ip');
  if (rateLimited('login:' + (ip || 'shared'), ip ? 15 : 120)) return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) return new Response(null, { status: 503 });
  const credential = await request.text();
  if (!credential || credential.length > 8192) return new Response(null, { status: 400 });
  let sub;
  try {
    sub = (await google.verifyIdToken({ idToken: credential, audience })).getPayload()?.sub;
  } catch { return new Response(null, { status: 401 }); }
  if (!sub) return new Response(null, { status: 401 });
  const response = NextResponse.json({ ok: true });
  setSessionCookies(response, sub, appOrigin(request).startsWith('https:'));
  return response;
}
