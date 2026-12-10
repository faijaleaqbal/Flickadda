import { NextRequest, NextResponse } from 'next/server';
import { appOrigin, revokeSession, SESSION } from '@/lib/account.server';
export function POST(request: NextRequest) {
  if (request.headers.get('origin') !== appOrigin(request)) return new Response(null, { status: 403 });
  revokeSession(request.cookies.get(SESSION)?.value || '');
  const response = NextResponse.redirect(new URL('/login', appOrigin(request)), 303);
  for (const key of [SESSION, 'flickadda_profile_mode', 'flickadda_locale']) response.cookies.delete(key);
  return response;
}
