'use client';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: Record<string, string>): void;
}

function sanitizeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '/';
  const base = 'https://moviedekho.invalid';
  try {
    const target = new URL(raw, base);
    if (target.origin !== base || /^\/{2,}/.test(target.pathname)) return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

export function GoogleLogin({ clientId, next }: { clientId: string; next: string }) {
  const button = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const [message, setMessage] = useState('');
  const safeNext = sanitizeNextPath(next);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  if (!clientId) return <p role="status">Google sign-in is awaiting site configuration.</p>;

  function renderButton() {
    const identity = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
    if (!identity || !button.current || initialized.current) return;
    initialized.current = true;
    identity.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        if (!mountedRef.current) return;
        setMessage('Signing in…');
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        try {
          const response = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'X-MovieDekho-Login': '1' },
            body: credential,
            signal: controller.signal,
          });
          if (!mountedRef.current || controller.signal.aborted) return;
          if (response.ok) {
            // The auth endpoint sets a session cookie. Reload the document to discard the signed-out router cache.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            location.assign('/profiles?next=' + encodeURIComponent(safeNext));
            return;
          }
          setMessage(response.status === 429 ? 'Too many attempts. Try again in a minute.' : 'Sign-in failed. Try again.');
        } catch {
          if (mountedRef.current && !controller.signal.aborted) {
            setMessage('Connection failed. Try again.');
          }
        }
      },
    });
    identity.renderButton(button.current, { theme: 'filled_black', size: 'large', shape: 'pill' });
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        onReady={renderButton}
        onError={() => {
          if (mountedRef.current) {
            setMessage('Google sign-in could not load. Reload to try again.');
          }
        }}
      />
      <div ref={button} />
      <p aria-live="polite">{message}</p>
    </>
  );
}
