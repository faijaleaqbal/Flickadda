'use client';
import Script from 'next/script';
import { useRef, useState } from 'react';

interface GoogleIdentity {
  initialize(options: {client_id: string; callback: (result: {credential: string}) => void}): void;
  renderButton(element: HTMLElement, options: Record<string,string>): void;
}
export function GoogleLogin({clientId, next}: {clientId: string; next: string}) {
  const button = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState('');
  if (!clientId) return <p role="status">Google sign-in is awaiting site configuration.</p>;
  function renderButton() {
    const identity = (window as Window & {google?: {accounts: {id: GoogleIdentity}}}).google?.accounts.id;
    if (!identity || !button.current) return;
    identity.initialize({ client_id: clientId, callback: async ({credential}) => {
      setMessage('Signing in…');
      try {
        const response = await fetch('/api/auth/google', {method: 'POST', headers: {'X-FlickAdda-Login':'1'}, body: credential});
        if (response.ok) location.assign('/profiles?next=' + encodeURIComponent(next));
        else setMessage(response.status === 429 ? 'Too many attempts. Try again in a minute.' : 'Sign-in failed. Try again.');
      } catch { setMessage('Connection failed. Try again.'); }
    }});
    identity.renderButton(button.current, {theme:'filled_black', size:'large', shape:'pill'});
  }
  return <><Script src="https://accounts.google.com/gsi/client" onReady={renderButton} onError={() => setMessage('Google sign-in could not load. Reload to try again.')} />
    <div ref={button} /><p aria-live="polite">{message}</p></>;
}
