import { createHash } from 'node:crypto';

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

/**
 * Bounded in-memory LRU+TTL cache with in-flight promise deduplication.
 * Prevents unbounded memory growth while coalescing concurrent upstream fetches.
 */
export class BoundedTtlCache<V> {
  private readonly maxSize: number;
  private readonly defaultTtlMs: number;
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly inFlight = new Map<string, Promise<V | null>>();

  constructor(options: { maxSize: number; defaultTtlMs: number }) {
    this.maxSize = Math.max(1, options.maxSize);
    this.defaultTtlMs = Math.max(1, options.defaultTtlMs);
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order on hit.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.defaultTtlMs): void {
    const now = Date.now();
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxSize) {
      this.evictExpiredOrOldest(now);
    }
    this.store.set(key, { value, expiresAt: now + ttlMs });
  }

  async getOrLoad(
    key: string,
    loader: () => Promise<V | null>,
    ttlMs = this.defaultTtlMs
  ): Promise<V | null> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = loader()
      .then((value) => {
        if (value !== null && value !== undefined) {
          this.set(key, value, ttlMs);
        }
        return value ?? null;
      })
      .finally(() => {
        if (this.inFlight.get(key) === promise) {
          this.inFlight.delete(key);
        }
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  private evictExpiredOrOldest(now: number): void {
    for (const [k, v] of this.store) {
      if (v.expiresAt <= now) {
        this.store.delete(k);
      }
    }
    while (this.store.size >= this.maxSize) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
  }
}

export function computeEtag(payload: string): string {
  const digest = createHash('sha1').update(payload).digest('base64url').slice(0, 16);
  return `"${digest}"`;
}

export function etagMatches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const trimmed = ifNoneMatch.trim();
  if (trimmed === '*') return true;
  const normalizedTarget = etag.startsWith('W/') ? etag.slice(2) : etag;
  for (const part of trimmed.split(',')) {
    const candidate = part.trim();
    if (!candidate) continue;
    const normalizedCandidate = candidate.startsWith('W/') ? candidate.slice(2) : candidate;
    if (normalizedCandidate === normalizedTarget) return true;
  }
  return false;
}
