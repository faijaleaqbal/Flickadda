import Redis from 'ioredis';
import type { ServiceHealth } from './postgres.server.ts';

const globalForRedis = globalThis as typeof globalThis & {
  __aniflickRedisClient?: Redis;
};

/** Returns true when a Redis connection URL is configured. */
export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim());
}

/**
 * Returns the shared Redis client, or null when REDIS_URL is unset.
 */
export function getRedisClient(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;

  if (!globalForRedis.__aniflickRedisClient) {
    globalForRedis.__aniflickRedisClient = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
    });
  }

  return globalForRedis.__aniflickRedisClient;
}

async function ensureConnected(client: Redis): Promise<void> {
  if (client.status === 'wait') {
    await client.connect();
  }
}

/** Reads and parses a JSON value from Redis, returning null when missing or unavailable. */
export async function getRedisJson<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    await ensureConnected(client);
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Writes a JSON-serialized value to Redis with a positive TTL in seconds. */
export async function setRedisJson<T>(key: string, value: T, ttlSeconds: number): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await ensureConnected(client);
    const ttl = Math.max(1, Math.floor(ttlSeconds));
    await client.set(key, JSON.stringify(value), 'EX', ttl);
    return true;
  } catch {
    return false;
  }
}

/** Deletes a key from Redis. */
export async function deleteRedisKey(key: string): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await ensureConnected(client);
    await client.del(key);
    return true;
  } catch {
    return false;
  }
}

/** Checks Redis connectivity for health probes. */
export async function checkRedisHealth(): Promise<ServiceHealth> {
  const client = getRedisClient();
  if (!client) {
    return { configured: false, ok: true };
  }

  try {
    await ensureConnected(client);
    const pong = await client.ping();
    return { configured: true, ok: pong === 'PONG' };
  } catch (error) {
    return {
      configured: true,
      ok: false,
      error: error instanceof Error ? error.message : 'Redis health check failed',
    };
  }
}

/** Disconnects the shared Redis client (used in tests and graceful shutdown). */
export async function closeRedisClient(): Promise<void> {
  const client = globalForRedis.__aniflickRedisClient;
  globalForRedis.__aniflickRedisClient = undefined;
  if (client) {
    client.disconnect();
  }
}
