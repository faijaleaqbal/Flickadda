import { OAuth2Client } from 'google-auth-library';
import { NextResponse } from 'next/server';
import { appOrigin, createSession, rateLimited, SESSION, SESSION_SECONDS } from '@/lib/account.server';

const google = new OAuth2Client();
export async function POST(request: Request) {
  if (request.headers.get('origin') !== appOrigin(request) || request.headers.get('x-flickadda-login') !== '1') return new Response(null, { status: 403 });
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
  response.cookies.set(SESSION, createSession(sub), { httpOnly: true, secure: appOrigin(request).startsWith('https:'), sameSite: 'lax', path: '/', maxAge: SESSION_SECONDS });
  response.cookies.delete('flickadda_profile_mode');
  response.cookies.delete('flickadda_locale');
  return response;
}
