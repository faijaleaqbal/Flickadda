import { guestAccessEnabled, sanitizeAuthNext } from '@/lib/account.server';
import { LoginOptions } from './LoginOptions';

export const metadata = { title: 'Sign in', robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = sanitizeAuthNext(typeof next === 'string' ? next : undefined);
  return (
    <main className="profile-entry">
      <section className="profile-entry-panel login-panel">
        <img alt="FlickAdda" src="/assets/brand/flickadda-mark.svg" width="48" height="48" />
        <h1>Sign in to FlickAdda</h1>
        <p>Sign in with your username or Google account.</p>
        <LoginOptions allowGuest={guestAccessEnabled()} clientId={process.env.GOOGLE_CLIENT_ID || ''} next={safeNext} />
      </section>
    </main>
  );
}
