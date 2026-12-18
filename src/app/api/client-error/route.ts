import { isSameOriginPost, rateLimitCheck, requestBudgetKey } from '@/lib/account.server';
import { readBoundedText } from '@/lib/httpCache';

const EVENTS = new Set(['search_failed', 'title_modal_failed', 'route_error', 'global_error']);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function POST(request: Request) {
  if (!isSameOriginPost(request)) return new Response(null, { status: 403 });
  const budget = rateLimitCheck(`client-error:${requestBudgetKey(request)}`, 30);
  if (budget.limited) return new Response(null, { status: 429, headers: { 'Retry-After': String(budget.retryAfter) } });
  const body = await readBoundedText(request, 512);
  if (!body.ok) return new Response(null, { status: 413 });
  try {
    const data = JSON.parse(body.text);
    if (!EVENTS.has(data?.event) || typeof data.correlationId !== 'string' || !UUID.test(data.correlationId)) {
      return new Response(null, { status: 400 });
    }
    console.warn(data.event, { correlationId: data.correlationId });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch { return new Response(null, { status: 400 }); }
}
