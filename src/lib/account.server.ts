import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { resolveMx } from 'node:dns/promises';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { NextResponse } from 'next/server';

let connection: DatabaseSync | undefined;
export function db() {
  if (connection) return connection;
  const dir = process.env.FLICKADDA_DATA_DIR || '.account-data';
  mkdirSync(dir, { recursive: true });
  const database = new DatabaseSync(join(dir, 'accounts.sqlite'));
  database.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL, is_guest INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS settings(account TEXT, key TEXT, value TEXT NOT NULL, PRIMARY KEY(account,key));
    CREATE TABLE IF NOT EXISTS history(account TEXT, profile TEXT, item TEXT, title TEXT, opened INTEGER, PRIMARY KEY(account,profile,item));
    CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS devices(device TEXT PRIMARY KEY, account TEXT, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires);
    CREATE INDEX IF NOT EXISTS idx_history_lookup ON history(account, profile, opened DESC);
    CREATE INDEX IF NOT EXISTS idx_devices_account ON devices(account);
  `);
  try {
    database.exec('ALTER TABLE sessions ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0');
  } catch { /* Column already exists */ }
  return (connection = database);
}

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const SESSION = 'flickadda_session';
export const SESSION_SECONDS = 30 * 86400;
export const GUEST_SESSION_SECONDS = 24 * 3600;

export function createSession(sub: string, isGuest = false) {
  const token = randomBytes(32).toString('hex');
  const ttlSeconds = isGuest ? GUEST_SESSION_SECONDS : SESSION_SECONDS;
  db().prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
  db().prepare('INSERT INTO sessions(token, account, expires, is_guest) VALUES(?,?,?,?)').run(
    hash(token),
    hash(sub),
    Date.now() + ttlSeconds * 1000,
    isGuest ? 1 : 0
  );
  return token;
}

export function guestAccessEnabled() {
  return process.env.FLICKADDA_ALLOW_GUEST !== '0';
}

const TRUSTED_IP_HEADER_MAX = 128;

function extractClientIp(request: Request): string | null {
  if (process.env.FLICKADDA_TRUST_REAL_IP !== '1') return null;

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && realIp.length <= TRUSTED_IP_HEADER_MAX) {
    return realIp;
  }

  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    // Behind Caddy, the rightmost entry is appended by the trusted proxy.
    const parts = forwardedFor.split(',');
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const candidate = parts[i].trim();
      if (candidate && candidate.length <= TRUSTED_IP_HEADER_MAX) {
        return candidate;
      }
    }
  }

  return null;
}

export function requestBudgetKey(request: Request) {
  return extractClientIp(request) ?? 'shared';
}

export function sessionInfo(token?: string): { account: string; isGuest: boolean } | null {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = db()
    .prepare('SELECT account, is_guest FROM sessions WHERE token=? AND expires>?')
    .get(hash(token), Date.now()) as { account?: unknown; is_guest?: unknown } | undefined;
  if (!row?.account || (row.is_guest && !guestAccessEnabled())) return null;
  return { account: String(row.account), isGuest: Boolean(row.is_guest) };
}

export function sessionAccount(token?: string) {
  return sessionInfo(token)?.account ?? null;
}

export function revokeSession(token: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  db().prepare('DELETE FROM sessions WHERE token=?').run(hash(token));
}

export function accountValues(account: string) {
  return Object.fromEntries(db().prepare('SELECT key,value FROM settings WHERE account=?').all(account).map(row => [String(row.key), String(row.value)])) as Record<string, string>;
}

function isValidForwardedHost(value: string): boolean {
  if (!value || value.length > 253 || /[^a-z0-9.:-]/i.test(value)) return false;
  try {
    const parsed = new URL(`http://${value}`);
    return parsed.host === value.toLowerCase();
  } catch {
    return false;
  }
}

export function appOrigin(request: Request) {
  if (process.env.FLICKADDA_ORIGIN) {
    return process.env.FLICKADDA_ORIGIN.replace(/\/+$/, '');
  }
  const parsed = new URL(request.url);
  if (process.env.FLICKADDA_TRUST_REAL_IP === '1') {
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    if (forwardedHost && isValidForwardedHost(forwardedHost)) {
      const proto = forwardedProto === 'https' || forwardedProto === 'http'
        ? forwardedProto
        : parsed.protocol.replace(/:$/, '');
      return `${proto}://${forwardedHost}`;
    }
  }
  return parsed.origin;
}

export function isHttpsRequest(request: Request): boolean {
  if (appOrigin(request).startsWith('https:')) return true;
  return request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https';
}

export function isSameOriginPost(request: Request) {
  const origin = request.headers.get('origin');
  const expected = appOrigin(request);
  if (origin === expected) return true;
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'same-origin' && (!origin || origin === 'null')) return true;
  return false;
}

export function setSessionCookies(response: NextResponse, subject: string, secure: boolean, isGuest = false) {
  const maxAge = isGuest ? GUEST_SESSION_SECONDS : SESSION_SECONDS;
  response.cookies.set(SESSION, createSession(subject, isGuest), {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
  response.cookies.delete('flickadda_profile_mode');
  response.cookies.delete('flickadda_locale');
}

export function sanitizeAuthNext(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '/';
  const base = 'https://flickadda.invalid';
  try {
    const target = new URL(raw, base);
    if (target.origin !== base || /^\/{2,}/.test(target.pathname) || target.pathname === '/login') return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

function hashPassword(password: string, salt = randomBytes(16).toString('hex')): string {
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(expectedHex)) {
    return false;
  }
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validEmail(email: string): boolean {
  if (email.length < 5 || email.length > 254) return false;
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,}$/.test(tld)) return false;
  for (const label of labels) {
    if (label.length < 1 || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-') || !/^[a-z0-9-]+$/.test(label)) {
      return false;
    }
  }
  return true;
}

const mxCache = new Map<string, { valid: boolean; until: number }>();

export async function verifyEmailDomain(email: string): Promise<boolean> {
  const domain = email.slice(email.indexOf('@') + 1);
  if (!domain) return false;
  const now = Date.now();
  const cached = mxCache.get(domain);
  if (cached && cached.until > now) return cached.valid;

  let valid = false;
  try {
    const records = await Promise.race([
      resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 3000)),
    ]);
    valid = Array.isArray(records) && records.some((r) => Boolean(r.exchange && r.exchange.trim()));
  } catch {
    valid = false;
  }

  if (mxCache.size >= 2000) {
    for (const [k, v] of mxCache) if (v.until <= now) mxCache.delete(k);
    if (mxCache.size >= 2000) mxCache.clear();
  }
  mxCache.set(domain, { valid, until: now + (valid ? 10 * 60_000 : 60_000) });
  return valid;
}

export async function registerPasswordUser(rawEmail: string, password: string): Promise<{ ok: true; subject: string } | { ok: false; status: number; error: string }> {
  const email = normalizeEmail(rawEmail);
  if (!validEmail(email)) {
    return { ok: false, status: 400, error: 'Enter a valid email address (e.g. name@example.com).' };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, status: 400, error: 'Password must be 6–128 characters.' };
  }
  if (!(await verifyEmailDomain(email))) {
    return { ok: false, status: 400, error: 'Email domain cannot receive mail. Please use a valid email address.' };
  }
  const existing = db().prepare('SELECT username FROM users WHERE username=?').get(email);
  if (existing) {
    return { ok: false, status: 409, error: 'That email is already registered. Try signing in.' };
  }
  db().prepare('INSERT INTO users(username, password_hash, created_at) VALUES(?,?,?)').run(email, hashPassword(password), Date.now());
  return { ok: true, subject: `user:${email}` };
}

export function authenticatePasswordUser(rawEmail: string, password: string): { ok: true; subject: string } | { ok: false; status: number; error: string } {
  const email = normalizeEmail(rawEmail);
  if (!validEmail(email) || !password || password.length > 128) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  const row = db().prepare('SELECT password_hash FROM users WHERE username=?').get(email) as { password_hash?: string } | undefined;
  if (!row?.password_hash || !verifyPasswordHash(password, row.password_hash)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  return { ok: true, subject: `user:${email}` };
}

const counters = new Map<string, { count: number; until: number }>();

export function rateLimitCheck(
  key: string,
  limit: number,
  windowMs = 60_000
): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  const window = counters.get(key);
  if (window && window.until > now) {
    window.count += 1;
    const retryAfter = Math.max(1, Math.ceil((window.until - now) / 1000));
    return { limited: window.count > limit, retryAfter };
  }
  if (window) counters.delete(key);
  if (counters.size >= 10000) {
    for (const [k, v] of counters) if (v.until <= now) counters.delete(k);
    while (counters.size >= 10000) {
      const oldest = counters.keys().next().value;
      if (oldest === undefined) break;
      counters.delete(oldest);
    }
  }
  counters.set(key, { count: 1, until: now + windowMs });
  return { limited: false, retryAfter: Math.max(1, Math.ceil(windowMs / 1000)) };
}

export function rateLimited(key: string, limit: number) {
  return rateLimitCheck(key, limit).limited;
}
