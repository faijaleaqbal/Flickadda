'use client';

import { useState } from 'react';
import { GoogleLogin } from './GoogleLogin';

interface LoginOptionsProps {
  allowGuest: boolean;
  clientId: string;
  next: string;
}

export function LoginOptions({ clientId, next, allowGuest }: LoginOptionsProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'guest' | null>(null);
  const [error, setError] = useState('');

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
        location.assign('/profiles?next=' + encodeURIComponent(next));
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
        location.assign(next || '/');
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
    <div className="login-options">
      <div className="login-tabs" role="tablist" aria-label="Account sign-in mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`login-tab${mode === 'login' ? ' is-active' : ''}`}
          onClick={() => {
            setMode('login');
            setError('');
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={`login-tab${mode === 'register' ? ' is-active' : ''}`}
          onClick={() => {
            setMode('register');
            setError('');
          }}
        >
          Create account
        </button>
      </div>

      <form className="login-form" onSubmit={handlePasswordSubmit}>
        <label className="login-field">
          <span>Username</span>
          <input
            type="text"
            name="username"
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
            pattern="[a-zA-Z0-9._-]{3,32}"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. alex.stream"
            disabled={busy !== null}
          />
        </label>

        <label className="login-field">
          <span>Password</span>
          <input
            type="password"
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
        </label>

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
              ? 'Create account & continue'
              : 'Sign in with username'}
        </button>
      </form>

      <div className="login-divider" aria-hidden="true">
        <span>or</span>
      </div>

      <div className="login-google-wrap">
        <GoogleLogin clientId={clientId} next={next} />
      </div>

      {allowGuest && <button
        type="button"
        className="btn btn-ghost login-guest-btn"
        onClick={handleGuestContinue}
        disabled={busy !== null}
      >
        {busy === 'guest' ? 'Opening guest session…' : 'Continue as Guest'}
      </button>}
    </div>
  );
}
