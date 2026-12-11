import { guestAccessEnabled, sanitizeAuthNext } from '@/lib/account.server';
import { LoginOptions } from './LoginOptions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in', robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = sanitizeAuthNext(typeof next === 'string' ? next : undefined);
  return (
    <main className="profile-entry">
      <LoginOptions allowGuest={guestAccessEnabled()} clientId={process.env.GOOGLE_CLIENT_ID || ''} next={safeNext} />
    </main>
  );
}
