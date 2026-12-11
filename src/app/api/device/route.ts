import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  isHttpsRequest,
  isSameOriginPost,
  rateLimited,
  requestBudgetKey,
  sessionAccount,
  SESSION,
} from '@/lib/account.server';
import { DEVICE_COOKIE, DEVICE_SECONDS, hashVisitorId, recordDevice } from '@/lib/device.server';

const MAX_BODY_BYTES = 512;

/**
 * Accepts a FingerprintJS open-source visitor id from the browser, converts it to
 * an opaque sha256 digest, links it to the signed-in account when present, and
 * stores the digest in an HttpOnly cookie. The raw visitor id is never persisted.
 */
export async function POST(request: Request) {
  if (!isSameOriginPost(request)) return new Response(null, { status: 403 });
  if (rateLimited('device:' + requestBudgetKey(request), 30)) {
    return NextResponse.json(
      { error: 'Too many attempts. Try again in a minute.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const raw = await request.text();
  if (!raw || raw.length > MAX_BODY_BYTES) return new Response(null, { status: 400 });

  let visitorId: unknown;
  try {
    ({ visitorId } = JSON.parse(raw) as { visitorId?: unknown });
  } catch {
    return new Response(null, { status: 400 });
  }

  const device = hashVisitorId(visitorId);
  if (!device) return NextResponse.json({ error: 'Invalid visitor id' }, { status: 400 });

  const jar = await cookies();
  const account = sessionAccount(jar.get(SESSION)?.value);
  recordDevice(device, account);

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: DEVICE_COOKIE,
    value: device,
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(request),
    path: '/',
    maxAge: DEVICE_SECONDS,
  });
  return response;
}
