'use client';

import { lazy, Suspense, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, Mail, UserRoundCheck, UserRoundPlus } from 'lucide-react';
import styles from './login.module.css';

// The Google Identity wrapper (and its GSI script) is only downloaded after
// the visitor asks for it; lazy() keeps the chunk out of the first load.
const GoogleLogin = lazy(() =>
  import('./GoogleLogin').then((mod) => ({ default: mod.GoogleLogin }))
);

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

interface LoginOptionsProps {
  allowGuest: boolean;
  clientId: string;
  next: string;
}

function sanitizeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '/';
  const base = 'https://flickadda.invalid';
  try {
    const target = new URL(raw, base);
    if (target.origin !== base || /^\/{2,}/.test(target.pathname)) return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

export function LoginOptions({ clientId, next, allowGuest }: LoginOptionsProps) {
  const safeNext = sanitizeNextPath(next);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'guest' | null>(null);
  const [error, setError] = useState('');

  const [visible, setVisible] = useState(false);
  // The Google Identity script (~50 KB) and its iframe are only loaded when the
  // visitor asks for Google sign-in, so the first paint stays light on 4G.
  const [googleReady, setGoogleReady] = useState(false);
  const registering = mode === 'register';

  function switchMode(value: typeof mode) {
    if (busy || mode === value) return;
    setMode(value);
    setPassword('');
    setVisible(false);
    setError('');
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy('password');
    try {
      const response = await fetch('/api/auth/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FlickAdda-Login': '1',
        },
        body: JSON.stringify({ mode, email, password }),
      });
      if (response.ok) {
        // The auth endpoint sets a session cookie. Reload the document to discard the signed-out router cache.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        location.assign('/profiles?next=' + encodeURIComponent(safeNext));
        return;
      }
      const data = await response.json().catch(() => null);
      setError(
        typeof data?.error === 'string' && data.error
          ? data.error
          : 'Sign-in failed. Check your email and password.'
      );
    } catch {
      setError('Connection failed. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function handleGuestContinue() {
    if (busy) return;
    setError('');
    setBusy('guest');
    try {
      const response = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'X-FlickAdda-Login': '1' },
      });
      if (response.ok) {
        location.assign(safeNext);
        return;
      }
      setError('Could not start guest session. Please try again.');
    } catch {
      setError('Connection failed. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={styles.card} data-mode={mode} aria-label="FlickAdda account">
      <div className={styles.rail} role="group" aria-label="Account options">
        <Image alt="FlickAdda" src="/assets/brand/flickadda-mark.svg" width={44} height={44} />
        <button type="button" aria-pressed={!registering} disabled={!!busy} onClick={() => switchMode('login')}>
          <UserRoundCheck />Sign In
        </button>
        <button type="button" aria-pressed={registering} disabled={!!busy} onClick={() => switchMode('register')}>
          <UserRoundPlus />Sign Up
        </button>
      </div>

      <div className={styles.hero}>
        <div className={styles.heroTrack}>
          {(['login', 'register'] as const).map((view) => (
            <div key={view} className={styles.caption} inert={view !== mode}>
              <h1>{view === 'login' ? 'Welcome back' : 'Join us today'}</h1>
              <p>{view === 'login' ? 'Sign in to FlickAdda' : 'Create your FlickAdda account'}</p>
              <Link href="/terms" prefetch={false}>Terms &amp; Conditions <ArrowRight size={13} /></Link>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.panel}>
        <form key={mode} className={styles.form} onSubmit={handlePasswordSubmit}>
          <p className={styles.prompt}>
            {registering ? 'Already have an account?' : "Don’t have an account?"}{' '}
            <button type="button" disabled={!!busy} onClick={() => switchMode(registering ? 'login' : 'register')}>
              {registering ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
        <label className="login-field">
          <span>Email</span>
          <span className={styles.control}>
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="e.g. alex@example.com"
            disabled={busy !== null}
          />
          <Mail size={17} aria-hidden="true" />
          </span>
        </label>

        <div className="login-field">
          <label htmlFor="account-password">Password</label>
          <div className={styles.control}>
          <input
            id="account-password"
            type={visible ? "text" : "password"}
            name="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
            minLength={6}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            disabled={busy !== null}
          />
          <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
          </div>
        </div>

        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary login-submit" disabled={busy !== null}>
          {busy === 'password'
            ? mode === 'register'
              ? 'Creating account…'
              : 'Signing in…'
            : mode === 'register'
              ? 'Sign Up'
              : 'Sign In'} <ArrowRight size={17} />
        </button>
      </form>

      {allowGuest && <button
        type="button"
        className="btn btn-ghost login-guest-btn"
        onClick={handleGuestContinue}
        disabled={busy !== null}
      >
        {busy === 'guest' ? 'Opening guest session…' : 'Continue as Guest'}
      </button>}

      {(clientId || allowGuest) && <div className="login-divider" aria-hidden="true">
        <span>or</span>
      </div>}

      {clientId && (
        <div className="login-google-wrap">
          {googleReady ? (
            <Suspense fallback={<p role="status">Loading Google sign-in…</p>}>
              <GoogleLogin clientId={clientId} next={safeNext} />
            </Suspense>
          ) : (
            <button
              type="button"
              className="btn btn-ghost login-google-trigger"
              onClick={() => setGoogleReady(true)}
              disabled={busy !== null}
            >
              <GoogleGlyph />
              Continue with Google
            </button>
          )}
        </div>
      )}
      </div>
    </section>
  );
}
