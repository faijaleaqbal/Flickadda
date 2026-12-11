import { createHash } from 'node:crypto';
import { db } from './account.server';

/** HttpOnly cookie that carries the hashed device identifier. */
export const DEVICE_COOKIE = 'flickadda_device';
export const DEVICE_SECONDS = 365 * 86400;

/** FingerprintJS open-source visitor ids are 32 lowercase hex characters. */
const VISITOR_ID_PATTERN = /^[a-f0-9]{32}$/;
/** What we persist is a sha256 digest (64 lowercase hex characters). */
const DEVICE_HASH_PATTERN = /^[a-f0-9]{64}$/;

/**
 * Converts a raw FingerprintJS visitor id into an opaque digest.
 * The raw visitor id never leaves the browser or gets stored.
 */
export function hashVisitorId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const visitorId = raw.trim().toLowerCase();
  if (!VISITOR_ID_PATTERN.test(visitorId)) return null;
  return createHash('sha256').update(`flickadda:device:${visitorId}`).digest('hex');
}

/** Validates a device cookie value without recomputing it. */
export function readDeviceCookie(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  return DEVICE_HASH_PATTERN.test(value) ? value : null;
}

/**
 * Upserts a device row and links it to the current account when signed in.
 * A guest visit never clears an existing account link (COALESCE keeps it).
 */
export function recordDevice(device: string, account: string | null): void {
  const now = Date.now();
  db()
    .prepare(
      `INSERT INTO devices(device, account, first_seen, last_seen) VALUES(?,?,?,?)
       ON CONFLICT(device) DO UPDATE SET
         last_seen = excluded.last_seen,
         account = COALESCE(excluded.account, devices.account)`
    )
    .run(device, account, now, now);
}

/** Returns the account previously linked to this device, if any. */
export function accountForDevice(device: string): string | null {
  const row = db().prepare('SELECT account FROM devices WHERE device=?').get(device) as
    | { account?: unknown }
    | undefined;
  return row?.account ? String(row.account) : null;
}
