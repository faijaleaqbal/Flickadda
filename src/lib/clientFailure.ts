export type ClientFailure = 'search_failed' | 'title_modal_failed' | 'route_error' | 'global_error';

export function reportClientFailure(event: ClientFailure, correlationId = crypto.randomUUID()) {
  console.warn(event, { correlationId });
  void fetch('/api/client-error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, correlationId }),
    keepalive: true,
  }).catch(() => {});
}
