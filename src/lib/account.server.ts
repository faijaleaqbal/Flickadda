import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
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
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires);
    CREATE INDEX IF NOT EXISTS idx_history_lookup ON history(account, profile, opened DESC);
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
  return process.env.FLICKADDA_ALLOW_GUEST === '1';
}

export function requestBudgetKey(request: Request) {
  if (process.env.FLICKADDA_TRUST_REAL_IP === '1') {
    return request.headers.get('x-real-ip') || 'shared';
  }
  return 'shared';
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

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}

export function registerPasswordUser(rawUsername: string, password: string): { ok: true; subject: string } | { ok: false; status: number; error: string } {
  const username = normalizeUsername(rawUsername);
  if (!validUsername(username)) {
    return { ok: false, status: 400, error: 'Username must be 3–32 characters (letters, numbers, ., _, -).' };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, status: 400, error: 'Password must be 6–128 characters.' };
  }
  const existing = db().prepare('SELECT username FROM users WHERE username=?').get(username);
  if (existing) {
    return { ok: false, status: 409, error: 'That username is already registered. Try signing in.' };
  }
  db().prepare('INSERT INTO users(username, password_hash, created_at) VALUES(?,?,?)').run(username, hashPassword(password), Date.now());
  return { ok: true, subject: `user:${username}` };
}

export function authenticatePasswordUser(rawUsername: string, password: string): { ok: true; subject: string } | { ok: false; status: number; error: string } {
  const username = normalizeUsername(rawUsername);
  if (!validUsername(username) || !password || password.length > 128) {
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }
  const row = db().prepare('SELECT password_hash FROM users WHERE username=?').get(username) as { password_hash?: string } | undefined;
  if (!row?.password_hash || !verifyPasswordHash(password, row.password_hash)) {
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }
  return { ok: true, subject: `user:${username}` };
}

const counters = new Map<string, { count: number; until: number }>();
export function rateLimited(key: string, limit: number) {
  const now = Date.now();
  const window = counters.get(key);
  if (window && window.until > now) return ++window.count > limit;
  if (window) counters.delete(key);
  if (counters.size >= 10000) {
    for (const [k, v] of counters) if (v.until <= now) counters.delete(k);
    while (counters.size >= 10000) {
      const oldest = counters.keys().next().value;
      if (oldest === undefined) break;
      counters.delete(oldest);
    }
  }
  counters.set(key, { count: 1, until: now + 60000 });
  return false;
}
