'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, Mail, UserRoundCheck, UserRoundPlus } from 'lucide-react';
import styles from './login.module.css';

// Keep the Google Identity wrapper (and its ~10 KB chunk) out of the first load.
const GoogleLogin = dynamic(() => import('./GoogleLogin').then((mod) => mod.GoogleLogin), {
  ssr: false,
  loading: () => <p role="status">Loading Google sign-in…</p>,
});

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
            <GoogleLogin clientId={clientId} next={safeNext} />
          ) : (
            <button
              type="button"
              className="btn btn-ghost login-google-trigger"
              onClick={() => setGoogleReady(true)}
              disabled={busy !== null}
            >
              Continue with Google
            </button>
          )}
        </div>
      )}
      </div>
    </section>
  );
}
