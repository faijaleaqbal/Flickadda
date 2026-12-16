import { NextRequest, NextResponse } from 'next/server';
import { appOrigin, isSameOriginPost, revokeSession, SESSION } from '@/lib/account.server';

function redirectToLogin(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/login', appOrigin(request)), 303);
  for (const key of [SESSION, 'moviedekho_profile_mode', 'moviedekho_locale']) response.cookies.delete(key);
  return response;
}

export function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) return new Response(null, { status: 403 });
  revokeSession(request.cookies.get(SESSION)?.value || '');
  return redirectToLogin(request);
}
