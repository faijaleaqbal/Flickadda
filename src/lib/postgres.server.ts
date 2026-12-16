import { Pool } from 'pg';

const globalForPostgres = globalThis as typeof globalThis & {
  __aniflickPgPool?: Pool;
  __aniflickPgSchemaPromise?: Promise<void>;
};

export interface ServiceHealth {
  configured: boolean;
  ok: boolean;
  error?: string;
}

/** Returns true when a PostgreSQL connection string is configured. */
export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Returns the shared PostgreSQL connection pool, or null when DATABASE_URL is unset.
 */
export function getPostgresPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;

  if (!globalForPostgres.__aniflickPgPool) {
    globalForPostgres.__aniflickPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  return globalForPostgres.__aniflickPgPool;
}

/**
 * Ensures the core AniFlick account, session, settings, and history tables exist in PostgreSQL.
 */
export async function ensurePostgresSchema(): Promise<boolean> {
  const pool = getPostgresPool();
  if (!pool) return false;

  if (!globalForPostgres.__aniflickPgSchemaPromise) {
    globalForPostgres.__aniflickPgSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          username TEXT PRIMARY KEY,
          password_hash TEXT NOT NULL,
          created_at BIGINT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY,
          account TEXT NOT NULL,
          expires BIGINT NOT NULL,
          is_guest BOOLEAN NOT NULL DEFAULT FALSE
        );

        CREATE TABLE IF NOT EXISTS settings (
          account TEXT NOT NULL,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          PRIMARY KEY (account, key)
        );

        CREATE TABLE IF NOT EXISTS history (
          account TEXT NOT NULL,
          profile TEXT NOT NULL,
          item TEXT NOT NULL,
          title TEXT,
          opened BIGINT NOT NULL,
          PRIMARY KEY (account, profile, item)
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires);
        CREATE INDEX IF NOT EXISTS idx_history_lookup ON history (account, profile, opened DESC);
      `);
    })().catch((error: unknown) => {
      globalForPostgres.__aniflickPgSchemaPromise = undefined;
      throw error;
    });
  }

  await globalForPostgres.__aniflickPgSchemaPromise;
  return true;
}

/** Checks PostgreSQL connectivity for health probes. */
export async function checkPostgresHealth(): Promise<ServiceHealth> {
  const pool = getPostgresPool();
  if (!pool) {
    return { configured: false, ok: true };
  }

  try {
    await pool.query('SELECT 1');
    return { configured: true, ok: true };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      error: error instanceof Error ? error.message : 'PostgreSQL health check failed',
    };
  }
}

/** Closes the shared PostgreSQL pool (used in tests and graceful shutdown). */
export async function closePostgresPool(): Promise<void> {
  const pool = globalForPostgres.__aniflickPgPool;
  globalForPostgres.__aniflickPgPool = undefined;
  globalForPostgres.__aniflickPgSchemaPromise = undefined;
  if (pool) {
    await pool.end();
  }
}
