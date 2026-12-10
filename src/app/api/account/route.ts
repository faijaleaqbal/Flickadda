import { NextRequest } from 'next/server';
import { db, isSameOriginPost, SESSION, sessionInfo } from '@/lib/account.server';
import { readBoundedText } from '@/lib/httpCache';
import { DEFAULT_PROFILE, PROFILES_STORAGE_KEY, PROGRESS_STORAGE_PREFIX, WATCHLISTS_STORAGE_PREFIX } from '@/lib/profileStorage';
import type { UserProfile, Watchlist } from '@/types/nextmax';

const MAX_ACCOUNT_BODY_BYTES = 1024 * 1024;
const PROFILE_ID_PATTERN = /^[a-z0-9-]{1,100}$/;
const MOVIE_PROGRESS_KEY_PATTERN = /^movie:\d{1,12}$/;
const TV_ITEM_PROGRESS_KEY_PATTERN = /^tv:\d{1,12}$/;
const TV_EPISODE_PROGRESS_KEY_PATTERN = /^tv:\d{1,12}:s\d{1,5}:e\d{1,5}$/;

function isValidProgressKey(key: string): boolean {
  return (
    MOVIE_PROGRESS_KEY_PATTERN.test(key) ||
    TV_ITEM_PROGRESS_KEY_PATTERN.test(key) ||
    TV_EPISODE_PROGRESS_KEY_PATTERN.test(key)
  );
}

function isSafeImagePath(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string' || value.length > 500) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  return value.startsWith('https://');
}

function profiles(account: string): UserProfile[] {
  const row = db().prepare('SELECT value FROM settings WHERE account=? AND key=?').get(account, PROFILES_STORAGE_KEY);
  if (!row) return [DEFAULT_PROFILE];
  try {
    const parsed: unknown = JSON.parse(String(row.value));
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as UserProfile[]) : [DEFAULT_PROFILE];
  } catch {
    return [DEFAULT_PROFILE];
  }
}

function validProfiles(value: unknown): value is UserProfile[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 3 &&
    value.some(p => p?.id === 'default') && new Set(value.map(p => p?.id)).size === value.length &&
    value.every(p => p && typeof p.id === 'string' && PROFILE_ID_PATTERN.test(p.id) &&
      typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 64 &&
      typeof p.avatarStyle === 'string' && p.avatarStyle.length <= 64 &&
      typeof p.avatarSeed === 'string' && p.avatarSeed.length <= 128 &&
      typeof p.isKids === 'boolean' &&
      typeof p.preferences?.locale === 'string' && p.preferences.locale.length <= 32);
}

function validLists(value: unknown): value is Watchlist[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 32 &&
    value.every(list => list && typeof list.id === 'string' && list.id.length > 0 && list.id.length <= 128 &&
      typeof list.name === 'string' && list.name.trim().length > 0 && list.name.length <= 128 &&
      Array.isArray(list.items) && list.items.length <= 500 &&
      list.items.every((item: Watchlist['items'][number]) =>
        item && Number.isSafeInteger(item.id) && item.id > 0 &&
        ['movie', 'tv'].includes(item.type) &&
        typeof item.title === 'string' && item.title.length <= 500 &&
        isSafeImagePath(item.posterPath) && isSafeImagePath(item.backdropPath)));
}

function validProgressMap(data: unknown): boolean {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return false;
  const entries = Object.entries(data);
  if (entries.length > 2000) return false;
  return entries.every(([k, v]) => {
    if (!isValidProgressKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) return false;
    const entry = v as Record<string, unknown>;
    return entry.key === k &&
      Number.isSafeInteger(entry.id) && (entry.id as number) > 0 &&
      (entry.type === 'movie' || entry.type === 'tv') &&
      typeof entry.positionSeconds === 'number' && Number.isFinite(entry.positionSeconds) && entry.positionSeconds >= 0 &&
      typeof entry.durationSeconds === 'number' && Number.isFinite(entry.durationSeconds) && entry.durationSeconds > 0 &&
      typeof entry.progressRatio === 'number' && Number.isFinite(entry.progressRatio) &&
      entry.progressRatio >= 0 && entry.progressRatio <= 1;
  });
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
  try {
    const parsed: unknown = JSON.parse(bounded.text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return new Response(null, { status: 400 });
    }
    const { key, value, previous, profile, item, title } = parsed as Record<string, unknown>;
    const current = profiles(account);
    if (key === 'history') {
      if (!current.some(p => p.id === profile && !p.isKids) || typeof item !== 'string' ||
        !/^(movie:\d{1,12}|tv:\d{1,12}:s\d{1,5}:e\d{1,5})$/.test(item) || typeof title !== 'string' || title.length > 500) {
        return new Response(null, { status: 400 });
      }
      db().prepare('INSERT OR REPLACE INTO history VALUES(?,?,?,?,?)').run(account, profile as string, item, title, Date.now());
      return new Response(null, { status: 204 });
    }
    if (typeof key !== 'string' || typeof value !== 'string' || !(previous === null || typeof previous === 'string')) {
      return new Response(null, { status: 400 });
    }
    const data: unknown = JSON.parse(value);
    const valid = key === PROFILES_STORAGE_KEY ? validProfiles(data) && current.every(p => data.some(n => n.id === p.id)) :
      current.some(p => key === WATCHLISTS_STORAGE_PREFIX + p.id) ? validLists(data) :
      current.some(p => key === PROGRESS_STORAGE_PREFIX + p.id) && validProgressMap(data);
    if (!valid) return new Response(null, { status: 400 });
    const result = previous === null ?
      db().prepare('INSERT OR IGNORE INTO settings VALUES(?,?,?)').run(account, key, value) :
      db().prepare('UPDATE settings SET value=? WHERE account=? AND key=? AND value=?').run(value, account, key, previous);
    return new Response(null, { status: result.changes ? 204 : 409 });
  } catch { return new Response(null, { status: 400 }); }
}

export function GET(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest) return Response.json([], { headers: { 'Cache-Control': 'no-store' } });
  const account = session.account;
  const profile = request.nextUrl.searchParams.get('profile') || 'default';
  if (!PROFILE_ID_PATTERN.test(profile)) {
    return new Response(null, { status: 400 });
  }
  const rows = db().prepare('SELECT item,title,opened FROM history WHERE account=? AND profile=? ORDER BY opened DESC LIMIT 200').all(account, profile);
  return Response.json(rows, { headers: { 'Cache-Control': 'no-store' } });
}
