import { NextRequest } from 'next/server';
import { accountValues, db, isSameOriginPost, passwordUpgradeRequired, SESSION, sessionInfo } from '@/lib/account.server';
import { accountProfiles } from '@/lib/accountData.server';
import { LIKES_STORAGE_PREFIX, PROGRESS_STORAGE_PREFIX, WATCHLISTS_STORAGE_PREFIX } from '@/lib/profileStorage';

export function POST(request: NextRequest) {
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest || !isSameOriginPost(request)) return new Response(null, { status: 403 });
  const account = session.account;
  const values = accountValues(account);
  function read(key: string, fallback: unknown) {
    try { return values[key] ? JSON.parse(values[key]) : fallback; } catch { return fallback; }
  }
  const profiles = accountProfiles(account).map(profile => ({
    ...profile,
    lists: read(WATCHLISTS_STORAGE_PREFIX + profile.id, []),
    progress: read(PROGRESS_STORAGE_PREFIX + profile.id, {}),
    likes: read(LIKES_STORAGE_PREFIX + profile.id, []),
    history: db().prepare('SELECT item,title,opened FROM history WHERE account=? AND profile=? ORDER BY opened DESC').all(account, profile.id),
  }));
  return Response.json({ version: 1, profiles, passwordUpgradeRequired: passwordUpgradeRequired(account) }, {
    headers: { 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="moviedekho-export.json"' },
  });
}
