import { NextRequest, NextResponse } from 'next/server';
import {
  authenticatePasswordUser,
  checkPasswordUpgrade,
  clearLoginFailures,
  loginBackoff,
  recordLoginFailure,
  PASSWORD_POLICY,
  passwordUserExists,
  isSameOriginPost,
  normalizeEmail,
  rateLimited,
  registerPasswordUser,
  setSessionCookies,
  validEmail,
} from '@/lib/account.server';
import { readBoundedText } from '@/lib/httpCache';

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request) || request.headers.get('x-moviedekho-login') !== '1') {
    return new Response(null, { status: 403 });
  }
  const ip = process.env.MOVIDEKHO_TRUST_REAL_IP === '1' && request.headers.get('x-real-ip');
  if (rateLimited('password:' + (ip || 'shared'), ip ? 15 : 120)) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const bounded = await readBoundedText(request, 8192);
  if (!bounded.ok) {
    return NextResponse.json({ error: 'Request too large.' }, { status: 413 });
  }
  let body: { mode?: unknown; email?: unknown; username?: unknown; password?: unknown };
  try {
    body = JSON.parse(bounded.text);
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

  const normalized = normalizeEmail(email);
  if (validEmail(normalized) && rateLimited('password-user:' + normalized, 15)) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }

  const retryAfter = mode === 'login' && validEmail(normalized) ? loginBackoff(normalized) : 0;
  if (retryAfter) return locked(retryAfter);

  const result = mode === 'register'
    ? await registerPasswordUser(email, password)
    : authenticatePasswordUser(email, password);

  if (!result.ok) {
    if (mode === 'login' && validEmail(normalized)) {
      const delay = recordLoginFailure(normalized);
      if (delay) return locked(delay);
    }
    return NextResponse.json({ error: result.error, passwordPolicy: PASSWORD_POLICY }, { status: result.status });
  }

  clearLoginFailures(normalized);
  const passwordUpgradeRequired = await checkPasswordUpgrade(result.subject, password);
  if (!passwordUserExists(normalized)) return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  const response = NextResponse.json({ ok: true, passwordUpgradeRequired, passwordPolicy: PASSWORD_POLICY });
  setSessionCookies(response, result.subject, request);
  return response;
}

function locked(retryAfter: number) {
  return NextResponse.json({ error: 'Sign-in temporarily locked after repeated failures. Try again later.', retryAfter }, {
    status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' },
  });
}
