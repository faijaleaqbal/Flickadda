import { NextResponse } from 'next/server';
import {
  appOrigin,
  authenticatePasswordUser,
  isSameOriginPost,
  rateLimited,
  registerPasswordUser,
  setSessionCookies,
} from '@/lib/account.server';

export async function POST(request: Request) {
  if (!isSameOriginPost(request) || request.headers.get('x-flickadda-login') !== '1') {
    return new Response(null, { status: 403 });
  }
  const ip = process.env.FLICKADDA_TRUST_REAL_IP === '1' && request.headers.get('x-real-ip');
  if (rateLimited('password:' + (ip || 'shared'), ip ? 15 : 120)) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  let body: { mode?: unknown; email?: unknown; username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      (body.mode !== undefined && body.mode !== 'register' && body.mode !== 'login')) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const mode = body.mode === 'register' ? 'register' : 'login';
  const email = typeof body.email === 'string'
    ? body.email
    : typeof body.username === 'string'
      ? body.username
      : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const result = mode === 'register'
    ? await registerPasswordUser(email, password)
    : authenticatePasswordUser(email, password);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const response = NextResponse.json({ ok: true });
  setSessionCookies(response, result.subject, appOrigin(request).startsWith('https:'));
  return response;
}
