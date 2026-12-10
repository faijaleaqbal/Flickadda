export const SITE_NAME = 'FlickAdda';

export const DEFAULT_CONTACT_EMAIL = 'contact@flickadda.duckdns.org';

export type ContactCategory = 'general' | 'catalogue' | 'privacy' | 'dmca';

export interface ContactCategoryOption {
  value: ContactCategory;
  label: string;
  description: string;
}

export const CONTACT_CATEGORIES: readonly ContactCategoryOption[] = [
  {
    value: 'general',
    label: 'General inquiry',
    description: 'Site feedback, technical issues, or general questions.',
  },
  {
    value: 'catalogue',
    label: 'Catalogue correction',
    description: 'Report missing metadata, wrong release dates, or episode errors.',
  },
  {
    value: 'privacy',
    label: 'Privacy request',
    description: 'Questions about browser storage, embeds, or privacy requests.',
  },
  {
    value: 'dmca',
    label: 'Copyright or DMCA notice',
    description: 'Submit a formal copyright or takedown notice with the exact FlickAdda URL.',
  },
] as const;

export interface SmtpConfig {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  to: string;
}

export interface ValidatedContactSubmission {
  name: string;
  email: string;
  category: ContactCategory;
  subject: string;
  referenceUrl: string;
  message: string;
}

export type ContactValidationCode = 'missing' | 'email' | 'category' | 'url';

export type ContactValidationResult =
  | { ok: true; data: ValidatedContactSubmission }
  | { ok: false; code: ContactValidationCode; error: string };

export interface ContactNoticeRecord extends ValidatedContactSubmission {
  referenceId: string;
  site: string;
  receivedAt: string;
}

const VALID_CATEGORIES = new Set<ContactCategory>(['general', 'catalogue', 'privacy', 'dmca']);
const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const env = (value: string | undefined): string => value?.trim() ?? '';

function cleanSingleLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\0]+/g, ' ').trim().slice(0, max);
}

function cleanMessage(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').replace(/\0/g, '').trim().slice(0, max);
}

function isValidHttpUrlOrPath(value: string): boolean {
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getContactEmail(source: Record<string, string | undefined> = process.env): string {
  const candidate = env(source.CONTACT_EMAIL) || env(source.NEXT_PUBLIC_CONTACT_EMAIL);
  if (candidate && !/[\r\n]/.test(candidate) && EMAIL_PATTERN.test(candidate)) {
    return candidate;
  }
  return DEFAULT_CONTACT_EMAIL;
}

export function getContactFormEndpoint(source: Record<string, string | undefined> = process.env): string {
  const candidate = env(source.CONTACT_FORM_ENDPOINT);
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function getContactLogPath(source: Record<string, string | undefined> = process.env): string {
  return env(source.CONTACT_LOG_PATH);
}

export function getSmtpConfig(source: Record<string, string | undefined> = process.env): SmtpConfig {
  const host = env(source.SMTP_HOST);
  const secureEnv = env(source.SMTP_SECURE).toLowerCase();
  const parsedPort = Number(env(source.SMTP_PORT));
  const secure = secureEnv === 'true' || parsedPort === 465;
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : secure
      ? 465
      : 587;
  const user = env(source.SMTP_USER);
  const pass = source.SMTP_PASS ?? '';
  const contactEmail = getContactEmail(source);
  const fromCandidate = env(source.SMTP_FROM);
  const toCandidate = env(source.CONTACT_TO_EMAIL);

  return {
    configured: Boolean(host),
    host,
    port,
    secure,
    user,
    pass,
    from: fromCandidate && EMAIL_PATTERN.test(fromCandidate) ? fromCandidate : contactEmail,
    to: toCandidate && EMAIL_PATTERN.test(toCandidate) ? toCandidate : contactEmail,
  };
}

export function normalizeContactCategory(raw: unknown): ContactCategory | null {
  if (raw === undefined || raw === null) return 'general';
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return 'general';
  if (normalized === 'catalog') return 'catalogue';
  if (VALID_CATEGORIES.has(normalized as ContactCategory)) {
    return normalized as ContactCategory;
  }
  return null;
}

export function validateContactSubmission(input: {
  name?: unknown;
  email?: unknown;
  category?: unknown;
  topic?: unknown;
  subject?: unknown;
  title?: unknown;
  url?: unknown;
  referenceUrl?: unknown;
  message?: unknown;
}): ContactValidationResult {
  const name = cleanSingleLine(input.name, 120);
  const email = cleanSingleLine(input.email, 200);
  const rawCategory = input.category !== undefined && input.category !== '' ? input.category : input.topic;
  const category = normalizeContactCategory(rawCategory);
  const explicitSubject = cleanSingleLine(input.subject, 200) || cleanSingleLine(input.title, 200);
  const rawUrl = cleanSingleLine(input.url, 500);
  const subject = explicitSubject || rawUrl.slice(0, 200);
  const referenceUrl = cleanSingleLine(input.referenceUrl, 500) || (explicitSubject ? rawUrl : '');
  const message = cleanMessage(input.message, 5000);

  if (!name || !email || !subject || !message) {
    return {
      ok: false,
      code: 'missing',
      error: 'Please complete your name, email, subject, and message.',
    };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return {
      ok: false,
      code: 'email',
      error: 'Please enter a valid email address.',
    };
  }

  if (!category) {
    return {
      ok: false,
      code: 'category',
      error: 'Please choose a valid inquiry category.',
    };
  }

  if (referenceUrl && !isValidHttpUrlOrPath(referenceUrl)) {
    return {
      ok: false,
      code: 'url',
      error: 'Please enter a valid http(s) URL or FlickAdda path.',
    };
  }

  return {
    ok: true,
    data: {
      name,
      email,
      category,
      subject,
      referenceUrl,
      message,
    },
  };
}

export function generateNoticeReferenceId(now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomSource =
    globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 6) ??
    Math.random().toString(16).slice(2, 8);
  const randomPart = randomSource.toUpperCase().padEnd(6, '0');
  return `FA-${datePart}-${randomPart}`;
}

export function buildNoticeRecord(
  data: ValidatedContactSubmission,
  now = new Date(),
  referenceId = generateNoticeReferenceId(now)
): ContactNoticeRecord {
  return {
    referenceId,
    site: SITE_NAME,
    receivedAt: now.toISOString(),
    ...data,
  };
}

export function formatNoticeEmail(
  record: ContactNoticeRecord,
  from: string,
  to: string
): string {
  const safeFrom = cleanSingleLine(from, 200);
  const safeTo = cleanSingleLine(to, 200);
  const safeReplyTo = cleanSingleLine(record.email, 200);
  const safeSubject = cleanSingleLine(
    `[${SITE_NAME} ${record.category.toUpperCase()}] ${record.subject} (${record.referenceId})`,
    240
  );

  const lines = [
    `Reference ID: ${record.referenceId}`,
    `Received At: ${record.receivedAt}`,
    `Category: ${record.category}`,
    `Name: ${record.name}`,
    `Email: ${record.email}`,
    `Subject: ${record.subject}`,
    ...(record.referenceUrl ? [`Reference URL: ${record.referenceUrl}`] : []),
    '',
    'Message:',
    ...record.message.split('\n'),
  ];

  const body = lines
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');

  const headers = [
    `From: ${SITE_NAME} <${safeFrom}>`,
    `To: <${safeTo}>`,
    `Reply-To: <${safeReplyTo}>`,
    `Subject: ${safeSubject}`,
    `Date: ${new Date(record.receivedAt).toUTCString()}`,
    `Message-ID: <${record.referenceId}@flickadda.local>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
  ];

  return `${headers.join('\r\n')}\r\n\r\n${body}`;
}

export const CONTACT_EMAIL = getContactEmail();
export const CONTACT_FORM_ENDPOINT = getContactFormEndpoint();
export const CONTACT_CONFIGURED = true;
