import { NextRequest, NextResponse } from 'next/server';
import { db, deleteAccount, isSameOriginPost, SESSION, sessionInfo } from '@/lib/account.server';
import { readBoundedText } from '@/lib/httpCache';
import { PROFILES_STORAGE_KEY, PROGRESS_STORAGE_PREFIX, WATCHLISTS_STORAGE_PREFIX, LIKES_STORAGE_PREFIX } from '@/lib/profileStorage';
import { accountProfiles, canonicalLists, canonicalProgress, ownsProfile, PROFILE_ID_PATTERN, PROGRESS_KEY, titleCard } from '@/lib/accountData.server';
import type { UserProfile } from '@/types/nextmax';

const MAX_ACCOUNT_BODY_BYTES = 1024 * 1024;
function validProfiles(value: unknown): value is UserProfile[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 3 &&
    new Set(value.map(p => p?.id)).size === value.length &&
    value.every(p => p && typeof p.id === 'string' && PROFILE_ID_PATTERN.test(p.id) &&
      typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 64 &&
      typeof p.avatarStyle === 'string' && p.avatarStyle.length <= 64 &&
      typeof p.avatarSeed === 'string' && p.avatarSeed.length <= 128 &&
      typeof p.preferences?.locale === 'string' && p.preferences.locale.length <= 32);
}

export async function POST(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest) return new Response(null, { status: 403 });
  const account = session.account;
  if (!isSameOriginPost(request) || request.headers.get('x-account') !== account) {
    return new Response(null, { status: 403 });
  }
  const bounded = await readBoundedText(request, MAX_ACCOUNT_BODY_BYTES);
  if (!bounded.ok) return new Response(null, { status: 413 });
  // The account may have been logged out or deleted while its request body was streaming.
  if (sessionInfo(request.cookies.get(SESSION)?.value)?.account !== account) return new Response(null, { status: 401 });
  try {
    const parsed: unknown = JSON.parse(bounded.text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return new Response(null, { status: 400 });
    }
    const { key, value, previous, profile, item } = parsed as Record<string, unknown>;
    const current = accountProfiles(account);
    if (key === 'history') {
      if (!ownsProfile(account, profile)) return new Response(null, { status: 404 });
      const match = typeof item === 'string' ? PROGRESS_KEY.exec(item) : null;
      const card = match && titleCard(match[1], Number(match[2]));
      if (!match || !card || (card.type === 'movie' ? match[3] !== undefined : match[3] === undefined)) {
        return new Response(null, { status: 400 });
      }
      db().prepare('INSERT OR REPLACE INTO history VALUES(?,?,?,?,?)').run(account, profile, item as string, card.title, Date.now());
      return new Response(null, { status: 204 });
    }
    if (typeof key !== 'string' || typeof value !== 'string' || !(previous === null || typeof previous === 'string')) {
      return new Response(null, { status: 400 });
    }
    const data: unknown = JSON.parse(value);
    let canonical: unknown;
    if (key === PROFILES_STORAGE_KEY) {
      if (!validProfiles(data) || !current.every(p => data.some(n => n.id === p.id))) return new Response(null, { status: 400 });
      canonical = data.map(p => ({ id: p.id, name: p.name, avatarStyle: p.avatarStyle, avatarSeed: p.avatarSeed,
        preferences: { locale: p.preferences.locale } }));
    } else {
      const prefix = [WATCHLISTS_STORAGE_PREFIX, PROGRESS_STORAGE_PREFIX, LIKES_STORAGE_PREFIX].find(p => key.startsWith(p));
      if (!prefix) return new Response(null, { status: 400 });
      if (!ownsProfile(account, key.slice(prefix.length))) return new Response(null, { status: 404 });
      if (prefix === WATCHLISTS_STORAGE_PREFIX) canonical = canonicalLists(data);
      else if (prefix === PROGRESS_STORAGE_PREFIX) canonical = canonicalProgress(data);
      else if (Array.isArray(data) && data.length <= 2000 && data.every(item => {
        const match = typeof item === 'string' ? /^(movie|tv):([1-9]\d{0,11})$/.exec(item) : null;
        return match && titleCard(match[1], Number(match[2]));
      })) canonical = [...new Set(data)];
      if (!canonical) return new Response(null, { status: 400 });
    }
    const storedValue = JSON.stringify(canonical);
    const result = previous === null ?
      db().prepare('INSERT OR IGNORE INTO settings VALUES(?,?,?)').run(account, key, storedValue) :
      db().prepare('UPDATE settings SET value=? WHERE account=? AND key=? AND value=?').run(storedValue, account, key, previous);
    if (!result.changes) return new Response(null, { status: 409 });
    return storedValue === value ? new Response(null, { status: 204 }) :
      Response.json({ value: storedValue }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return new Response(null, { status: 400 }); }
}

export function GET(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest) return Response.json([], { headers: { 'Cache-Control': 'no-store' } });
  const account = session.account;
  const profile = request.nextUrl.searchParams.get('profile') || accountProfiles(account)[0].id;
  if (!PROFILE_ID_PATTERN.test(profile)) {
    return new Response(null, { status: 400 });
  }
  if (!ownsProfile(account, profile)) return new Response(null, { status: 404 });
  const rows = db().prepare('SELECT item,title,opened FROM history WHERE account=? AND profile=? ORDER BY opened DESC LIMIT 200').all(account, profile);
  return Response.json(rows, { headers: { 'Cache-Control': 'no-store' } });
}

export function DELETE(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest || !isSameOriginPost(request)) return new Response(null, { status: 403 });
  deleteAccount(session.account);
  const response = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  for (const key of [SESSION, 'moviedekho_profile_mode', 'moviedekho_locale']) response.cookies.delete(key);
  return response;
}
