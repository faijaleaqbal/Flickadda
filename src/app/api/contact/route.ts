import { appendFile, mkdir } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { NextRequest, NextResponse } from 'next/server';
import { readBoundedBuffer } from '@/lib/httpCache';
import {
  buildNoticeRecord,
  formatNoticeEmail,
  getContactFormEndpoint,
  getContactLogPath,
  getSmtpConfig,
  normalizeContactCategory,
  validateContactSubmission,
  type ContactNoticeRecord,
  type SmtpConfig,
} from '@/lib/siteConfig';

export const runtime = 'nodejs';

const MAX_CONTACT_BODY_BYTES = 65_536;

const DELIVERY_ERROR_MESSAGE =
  'Unable to deliver your message right now. Please try again or email us directly.';

type RawInput = Record<string, unknown>;

async function readRawInput(request: NextRequest): Promise<{ ok: true; data: RawInput } | { ok: false; status: 413 }> {
  const bounded = await readBoundedBuffer(request, MAX_CONTACT_BODY_BYTES);
  if (!bounded.ok) return bounded;

  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('application/json')) {
    try {
      const body: unknown = JSON.parse(new TextDecoder().decode(bounded.buffer));
      if (body && typeof body === 'object' && !Array.isArray(body)) {
        return { ok: true, data: body as RawInput };
      }
    } catch {
      return { ok: true, data: {} };
    }
    return { ok: true, data: {} };
  }

  const form = await new Response(bounded.buffer, {
    headers: contentType ? { 'content-type': contentType } : undefined,
  })
    .formData()
    .catch(() => null);
  if (!form) return { ok: true, data: {} };

  return {
    ok: true,
    data: {
      name: form.get('name'),
      email: form.get('email'),
      category: form.get('category'),
      topic: form.get('topic'),
      subject: form.get('subject'),
      title: form.get('title'),
      url: form.get('url'),
      referenceUrl: form.get('referenceUrl'),
      message: form.get('message'),
    },
  };
}

async function appendJsonl(filePath: string, notice: ContactNoticeRecord): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(notice)}\n`, 'utf8');
}

async function persistNotice(notice: ContactNoticeRecord): Promise<void> {
  const configuredPath = getContactLogPath();
  if (configuredPath) {
    await appendJsonl(configuredPath, notice);
    return;
  }

  const primaryPath = path.join(process.cwd(), 'temp', 'contact-notices.jsonl');
  try {
    await appendJsonl(primaryPath, notice);
  } catch {
    const fallbackPath = path.join(os.tmpdir(), 'flickadda-contact-notices.jsonl');
    await appendJsonl(fallbackPath, notice);
  }
}

async function deliverWebhook(endpoint: string, notice: ContactNoticeRecord): Promise<void> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(notice),
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Webhook returned ${response.status}`);
  }
}

function createSmtpReader(socket: net.Socket | tls.TLSSocket) {
  let buffer = '';
  let terminalError: Error | null = null;
  const pending: Array<{
    resolve: (value: { code: number; lines: string[] }) => void;
    reject: (err: Error) => void;
  }> = [];

  const failAll = (err: Error) => {
    terminalError = err;
    while (pending.length > 0) {
      pending.shift()?.reject(err);
    }
  };

  const flush = () => {
    while (pending.length > 0) {
      const lines = buffer.split(/\r?\n/);
      if (lines.length < 2) break;
      const completeLines = lines.slice(0, -1);
      const lastCompleteIdx = completeLines.findIndex((line) => /^\d{3} /.test(line));
      if (lastCompleteIdx === -1) break;

      const block = completeLines.slice(0, lastCompleteIdx + 1);
      let cursor = 0;
      for (let i = 0; i <= lastCompleteIdx; i++) {
        const idx = buffer.indexOf('\n', cursor);
        if (idx === -1) break;
        cursor = idx + 1;
      }
      buffer = buffer.slice(cursor);
      const code = Number(block[block.length - 1].slice(0, 3));
      pending.shift()?.resolve({ code, lines: block });
    }
  };

  const onData = (chunk: Buffer | string) => {
    buffer += chunk.toString('utf8');
    flush();
  };

  const onClose = () => failAll(new Error('SMTP connection closed'));

  socket.on('data', onData);
  socket.on('error', failAll);
  socket.on('close', onClose);

  return {
    readResponse(): Promise<{ code: number; lines: string[] }> {
      if (terminalError) {
        return Promise.reject(terminalError);
      }
      return new Promise((resolve, reject) => {
        pending.push({ resolve, reject });
        flush();
      });
    },
    detach(): void {
      socket.off('data', onData);
      socket.off('error', failAll);
      socket.off('close', onClose);
    },
  };
}

async function sendSmtpCommand(
  socket: net.Socket | tls.TLSSocket,
  reader: ReturnType<typeof createSmtpReader>,
  command: string,
  expectedCodes: number[]
): Promise<{ code: number; lines: string[] }> {
  socket.write(`${command}\r\n`);
  const res = await reader.readResponse();
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP unexpected status ${res.code}`);
  }
  return res;
}

async function deliverSmtp(smtp: SmtpConfig, notice: ContactNoticeRecord): Promise<void> {
  if (/[<>\r\n\0]/.test(smtp.from) || /[<>\r\n\0]/.test(smtp.to)) {
    throw new Error('Invalid SMTP envelope address');
  }

  const connectPlain = () =>
    new Promise<net.Socket>((resolve, reject) => {
      const sock = net.connect({ host: smtp.host, port: smtp.port }, () => resolve(sock));
      sock.setTimeout(10_000, () => sock.destroy(new Error('SMTP connection timed out')));
      sock.once('error', reject);
    });

  const connectTls = (existingSocket?: net.Socket) =>
    new Promise<tls.TLSSocket>((resolve, reject) => {
      const sock = existingSocket
        ? tls.connect({ socket: existingSocket, servername: smtp.host }, () => resolve(sock))
        : tls.connect({ host: smtp.host, port: smtp.port, servername: smtp.host }, () => resolve(sock));
      sock.setTimeout(10_000, () => sock.destroy(new Error('SMTP TLS timed out')));
      sock.once('error', reject);
    });

  let socket: net.Socket | tls.TLSSocket = smtp.secure ? await connectTls() : await connectPlain();
  let reader = createSmtpReader(socket);

  try {
    const greeting = await reader.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting status ${greeting.code}`);
    }

    const ehlo = await sendSmtpCommand(socket, reader, 'EHLO flickadda.local', [250]);
    const supportsStartTls = ehlo.lines.some((line) => /STARTTLS/i.test(line));

    if (!smtp.secure && supportsStartTls) {
      await sendSmtpCommand(socket, reader, 'STARTTLS', [220]);
      reader.detach();
      socket = await connectTls(socket as net.Socket);
      reader = createSmtpReader(socket);
      await sendSmtpCommand(socket, reader, 'EHLO flickadda.local', [250]);
    }

    if (smtp.user && smtp.pass) {
      const token = Buffer.from(`\0${smtp.user}\0${smtp.pass}`, 'utf8').toString('base64');
      await sendSmtpCommand(socket, reader, `AUTH PLAIN ${token}`, [235]);
    }

    await sendSmtpCommand(socket, reader, `MAIL FROM:<${smtp.from}>`, [250]);
    await sendSmtpCommand(socket, reader, `RCPT TO:<${smtp.to}>`, [250, 251]);
    await sendSmtpCommand(socket, reader, 'DATA', [354]);

    const rawMessage = formatNoticeEmail(notice, smtp.from, smtp.to);
    await sendSmtpCommand(socket, reader, `${rawMessage}\r\n.`, [250]);
    await sendSmtpCommand(socket, reader, 'QUIT', [221]).catch(() => undefined);
  } finally {
    reader.detach();
    socket.destroy();
  }
}

function redirectToContact(params: Record<string, string>): NextResponse {
  const search = new URLSearchParams(params);
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: `/contact?${search.toString()}`,
    },
  });
}

export async function POST(request: NextRequest) {
  const accept = request.headers.get('accept') ?? '';
  const contentType = request.headers.get('content-type') ?? '';
  const expectsHtmlRedirect =
    !contentType.includes('application/json') &&
    accept.includes('text/html') &&
    !accept.includes('application/json');

  const input = await readRawInput(request);
  if (!input.ok) {
    if (expectsHtmlRedirect) {
      return redirectToContact({ error: 'missing', category: 'general' });
    }
    return NextResponse.json({ ok: false, error: 'Request payload is too large.' }, { status: 413 });
  }
  const raw = input.data;
  const validation = validateContactSubmission(raw);

  if (!validation.ok) {
    if (expectsHtmlRedirect) {
      const fallbackCategory = normalizeContactCategory(raw.category ?? raw.topic) ?? 'general';
      return redirectToContact({
        error: validation.code,
        category: fallbackCategory,
      });
    }
    return NextResponse.json({ ok: false, error: validation.error }, { status: 400 });
  }

  const notice = buildNoticeRecord(validation.data);

  try {
    await persistNotice(notice);
    console.info('[contact] notice received', {
      referenceId: notice.referenceId,
      category: notice.category,
    });
  } catch (error) {
    console.error('[contact] failed to persist notice', error);
    if (expectsHtmlRedirect) {
      return redirectToContact({
        error: 'delivery',
        category: notice.category,
      });
    }
    return NextResponse.json({ ok: false, error: DELIVERY_ERROR_MESSAGE }, { status: 502 });
  }

  const endpoint = getContactFormEndpoint();
  const smtp = getSmtpConfig();

  try {
    const tasks: Promise<void>[] = [];
    if (endpoint) tasks.push(deliverWebhook(endpoint, notice));
    if (smtp.configured) tasks.push(deliverSmtp(smtp, notice));
    if (tasks.length > 0) await Promise.all(tasks);
  } catch (error) {
    console.error('[contact] external delivery failed', error);
    if (expectsHtmlRedirect) {
      return redirectToContact({
        error: 'delivery',
        category: notice.category,
      });
    }
    return NextResponse.json({ ok: false, error: DELIVERY_ERROR_MESSAGE }, { status: 502 });
  }

  if (expectsHtmlRedirect) {
    return redirectToContact({
      sent: '1',
      ref: notice.referenceId,
      category: notice.category,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      referenceId: notice.referenceId,
      category: notice.category,
      receivedAt: notice.receivedAt,
      message: 'Your message has been received.',
    },
    { status: 200 }
  );
}
