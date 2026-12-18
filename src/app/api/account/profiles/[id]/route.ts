import { NextRequest } from 'next/server';
import { db, isSameOriginPost, SESSION, sessionInfo } from '@/lib/account.server';
import { accountProfiles, ownsProfile, PROFILE_DATA_PREFIXES } from '@/lib/accountData.server';
import { PROFILES_STORAGE_KEY } from '@/lib/profileStorage';

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = sessionInfo(request.cookies.get(SESSION)?.value);
  if (!session) return new Response(null, { status: 401 });
  if (session.isGuest || !isSameOriginPost(request)) return new Response(null, { status: 403 });
  const account = session.account;
  if (!ownsProfile(account, id)) return new Response(null, { status: 404 });
  const database = db();
  database.exec('BEGIN IMMEDIATE');
  try {
    const remaining = accountProfiles(account).filter(p => p.id !== id);
    if (!remaining.length) {
      database.exec('ROLLBACK');
      return Response.json({ error: 'Keep at least one profile.' }, { status: 409 });
    }
    database.prepare('INSERT OR REPLACE INTO settings VALUES(?,?,?)').run(account, PROFILES_STORAGE_KEY, JSON.stringify(remaining));
    for (const prefix of PROFILE_DATA_PREFIXES) {
      database.prepare('DELETE FROM settings WHERE account=? AND key=?').run(account, prefix + id);
    }
    database.prepare('DELETE FROM history WHERE account=? AND profile=?').run(account, id);
    database.exec('COMMIT');
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
