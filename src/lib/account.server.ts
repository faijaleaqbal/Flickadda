import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let connection: DatabaseSync | undefined;
export function db() {
  if (connection) return connection;
  const dir = process.env.FLICKADDA_DATA_DIR || '.account-data';
  mkdirSync(dir, { recursive: true });
  const database = new DatabaseSync(join(dir, 'accounts.sqlite'));
  database.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings(account TEXT, key TEXT, value TEXT NOT NULL, PRIMARY KEY(account,key));
    CREATE TABLE IF NOT EXISTS history(account TEXT, profile TEXT, item TEXT, title TEXT, opened INTEGER, PRIMARY KEY(account,profile,item));
  `);
  return connection = database;
}
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const SESSION = 'flickadda_session';
export const SESSION_SECONDS = 30 * 86400;
export function createSession(sub: string) {
  const token = randomBytes(32).toString('hex');
  db().prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
  db().prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token), hash(sub), Date.now() + SESSION_SECONDS * 1000);
  return token;
}
export function sessionAccount(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db().prepare('SELECT account FROM sessions WHERE token=? AND expires>?').get(hash(token), Date.now())?.account as string | undefined;
}
export function revokeSession(token: string) {
  db().prepare('DELETE FROM sessions WHERE token=?').run(hash(token));
}
export function accountValues(account: string) {
  return Object.fromEntries(db().prepare('SELECT key,value FROM settings WHERE account=?').all(account).map(row => [String(row.key), String(row.value)])) as Record<string,string>;
}
export function appOrigin(request: Request) {
  return process.env.FLICKADDA_ORIGIN || new URL(request.url).origin;
}

const counters = new Map<string, { count: number; until: number }>();
export function rateLimited(key: string, limit: number) {
  const now = Date.now();
  const window = counters.get(key);
  if (window && window.until > now) return ++window.count > limit;
  if (counters.size >= 10000) {
    for (const [k,v] of counters) if (v.until <= now) counters.delete(k);
    if (counters.size >= 10000) return true;
  }
  counters.set(key, { count: 1, until: now + 60000 });
  return false;
}
