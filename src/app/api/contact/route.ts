import { NextRequest, NextResponse } from 'next/server';
import { CONTACT_FORM_ENDPOINT } from '@/lib/siteConfig';

export const runtime = 'nodejs';

interface ContactPayload {
  name: string;
  email: string;
  topic: string;
  message: string;
}

const TOPICS = new Set(['catalogue', 'privacy', 'dmca']);

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

async function readPayload(request: NextRequest): Promise<ContactPayload> {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const body = await request.json().catch(() => ({}));
    return {
      name: clean(body.name, 120),
      email: clean(body.email, 200),
      topic: clean(body.topic, 40),
      message: clean(body.message, 5000),
    };
  }
  const form = await request.formData().catch(() => null);
  return {
    name: clean(form?.get('name'), 120),
    email: clean(form?.get('email'), 200),
    topic: clean(form?.get('topic'), 40),
    message: clean(form?.get('message'), 5000),
  };
}

export async function POST(request: NextRequest) {
  if (!CONTACT_FORM_ENDPOINT) {
    return NextResponse.json(
      { error: 'Contact form destination is not configured' },
      { status: 503 }
    );
  }

  const payload = await readPayload(request);
  if (!payload.name || !payload.email || !payload.message) {
    return NextResponse.json({ error: 'Name, email and message are required' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
  }
  const topic = TOPICS.has(payload.topic) ? payload.topic : 'catalogue';

  try {
    const response = await fetch(CONTACT_FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, topic, site: 'FlickAdda', receivedAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: 'Contact destination rejected the message' }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: 'Contact destination unavailable' }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
