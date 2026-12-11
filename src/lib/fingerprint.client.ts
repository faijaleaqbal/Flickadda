/**
 * Client-only FingerprintJS loader.
 *
 * Wraps the open-source `@fingerprintjs/fingerprintjs` agent (MIT, v5) so the rest
 * of the app never touches the browser during SSR: the package itself is imported
 * lazily inside the first call, and only in the browser.
 *
 * The raw visitor id stays in the browser. It is only ever POSTed once per device
 * to `/api/device`, which hashes it server-side (see `device.server.ts`) and stores
 * the digest in an HttpOnly cookie.
 */

type FingerprintAgent = { get: () => Promise<{ visitorId: string }> };
type FingerprintLib = { load: (options?: { monitoring?: boolean }) => Promise<FingerprintAgent> };

let pendingVisitorId: Promise<string | null> | null = null;
let registration: Promise<boolean> | null = null;

/** Resolves the FingerprintJS visitor id once per document, or null if unavailable. */
export function getVisitorId(): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (pendingVisitorId) return pendingVisitorId;
  pendingVisitorId = (async () => {
    try {
      const mod = (await import('@fingerprintjs/fingerprintjs')) as unknown as
        | FingerprintLib
        | { default: FingerprintLib };
      const lib = typeof (mod as FingerprintLib).load === 'function'
        ? (mod as FingerprintLib)
        : (mod as { default: FingerprintLib }).default;
      // monitoring: false — never ping FingerprintJS infrastructure from this app.
      const agent = await lib.load({ monitoring: false });
      const result = await agent.get();
      return typeof result.visitorId === 'string' && result.visitorId ? result.visitorId : null;
    } catch {
      return null;
    }
  })();
  return pendingVisitorId;
}

/**
 * Sends the visitor id to the server exactly once per document.
 * Returns true when the server accepted it (cookie is now set).
 */
export function registerDevice(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (registration) return registration;
  registration = (async () => {
    const visitorId = await getVisitorId();
    if (!visitorId) return false;
    try {
      const response = await fetch('/api/device', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ visitorId }),
      });
      return response.ok;
    } catch {
      return false;
    }
  })();
  return registration;
}
