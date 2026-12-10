'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, UserRound, UserRoundCheck, UserRoundPlus } from 'lucide-react';
import styles from './login.module.css';
import { GoogleLogin } from './GoogleLogin';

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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'guest' | null>(null);
  const [error, setError] = useState('');

  const [visible, setVisible] = useState(false);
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
        body: JSON.stringify({ mode, username, password }),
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
          : 'Sign-in failed. Check your username and password.'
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
              <Link href="/terms">Terms &amp; Conditions <ArrowRight size={13} /></Link>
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
          <span>Username</span>
          <span className={styles.control}>
          <input
            type="text"
            name="username"
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
            pattern="[a-zA-Z0-9._\-]{3,32}"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. alex.stream"
            disabled={busy !== null}
          />
          <UserRound size={17} aria-hidden="true" />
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

      {(clientId || allowGuest) && <div className="login-divider" aria-hidden="true">
        <span>or</span>
      </div>}

      {clientId && <div className="login-google-wrap">
        <GoogleLogin clientId={clientId} next={safeNext} />
      </div>}

      {allowGuest && <button
        type="button"
        className="btn btn-ghost login-guest-btn"
        onClick={handleGuestContinue}
        disabled={busy !== null}
      >
        {busy === 'guest' ? 'Opening guest session…' : 'Continue as Guest'}
      </button>}
      </div>
    </section>
  );
}
