import { NextRequest } from 'next/server';
import { appOrigin, db, SESSION, sessionInfo } from '@/lib/account.server';
import { DEFAULT_PROFILE, PROFILES_STORAGE_KEY, PROGRESS_STORAGE_PREFIX, WATCHLISTS_STORAGE_PREFIX } from '@/lib/profileStorage';
import type { UserProfile, Watchlist } from '@/types/nextmax';

function profiles(account: string): UserProfile[] {
  const row = db().prepare('SELECT value FROM settings WHERE account=? AND key=?').get(account, PROFILES_STORAGE_KEY);
  return row ? JSON.parse(String(row.value)) : [DEFAULT_PROFILE];
}
function validProfiles(value: unknown): value is UserProfile[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 3 &&
    value.some(p => p?.id === 'default') && new Set(value.map(p => p?.id)).size === value.length &&
    value.every(p => p && typeof p.id === 'string' && /^[a-z0-9-]{1,100}$/.test(p.id) &&
      typeof p.name === 'string' && p.name.trim() && p.name.length <= 64 &&
      typeof p.avatarStyle === 'string' && typeof p.avatarSeed === 'string' &&
      typeof p.isKids === 'boolean' && typeof p.preferences?.locale === 'string');
}
function validLists(value: unknown): value is Watchlist[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 32 &&
    value.every(list => list && typeof list.id === 'string' && typeof list.name === 'string' &&
      Array.isArray(list.items) && list.items.every((item: Watchlist['items'][number]) =>
        item && Number.isSafeInteger(item.id) && ['movie','tv'].includes(item.type) && typeof item.title === 'string'));
}
export async function POST(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest) return new Response(null, { status: 403 });
  const account = session.account;
  if (request.headers.get('origin') !== appOrigin(request) || request.headers.get('x-account') !== account) return new Response(null,{status:403});
  const raw = await request.text();
  if (raw.length > 1024 * 1024) return new Response(null,{status:413});
  try {
    const {key, value, previous, profile, item, title} = JSON.parse(raw);
    const current = profiles(account);
    if (key === 'history') {
      if (!current.some(p => p.id === profile && !p.isKids) || typeof item !== 'string' ||
        !/^(movie:\d{1,12}|tv:\d{1,12}:s\d{1,5}:e\d{1,5})$/.test(item) || typeof title !== 'string' || title.length > 500) return new Response(null,{status:400});
      db().prepare('INSERT OR REPLACE INTO history VALUES(?,?,?,?,?)').run(account,profile,item,title,Date.now());
      return new Response(null,{status:204});
    }
    if (typeof key !== 'string' || typeof value !== 'string' || !(previous === null || typeof previous === 'string')) return new Response(null,{status:400});
    const data: unknown = JSON.parse(value);
    const valid = key === PROFILES_STORAGE_KEY ? validProfiles(data) && current.every(p => data.some(n => n.id === p.id)) :
      current.some(p => key === WATCHLISTS_STORAGE_PREFIX + p.id) ? validLists(data) :
      current.some(p => key === PROGRESS_STORAGE_PREFIX + p.id) && data !== null &&
        typeof data === 'object' && !Array.isArray(data) && Object.entries(data).every(([k,v]) =>
          v && v.key === k && Number.isSafeInteger(v.id) && ['movie','tv'].includes(v.type) &&
          Number.isFinite(v.positionSeconds) && Number.isFinite(v.durationSeconds) && Number.isFinite(v.progressRatio));
    if (!valid) return new Response(null,{status:400});
    const result = previous === null ?
      db().prepare('INSERT OR IGNORE INTO settings VALUES(?,?,?)').run(account,key,value) :
      db().prepare('UPDATE settings SET value=? WHERE account=? AND key=? AND value=?').run(value,account,key,previous);
    return new Response(null,{status:result.changes ? 204 : 409});
  } catch { return new Response(null,{status:400}); }
}
export function GET(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest) return Response.json([], { headers: { 'Cache-Control': 'no-store' } });
  const account = session.account;
  const profile = request.nextUrl.searchParams.get('profile') || 'default';
  const rows = db().prepare('SELECT item,title,opened FROM history WHERE account=? AND profile=? ORDER BY opened DESC LIMIT 200').all(account, profile);
  return Response.json(rows, {headers:{'Cache-Control':'no-store'}});
}
