// ============================================================
// WMPC — Platform cache service
//
// Two-tier cache for PUBLIC, non-sensitive read models:
//   • Redis (the platform's existing cache layer) when reachable, so every
//     API/worker instance shares entries and invalidations.
//   • An in-process TTL/LRU map as automatic fallback when Redis is absent
//     (local dev, tests, Redis incident) so the API never hard-depends on it.
//
// SAFETY CONTRACT (read before adding a caller):
//   • Cache ONLY public catalog/reference data and reusable aggregates:
//     categories, public product summaries, storefront feeds, tenant
//     reference rows, FX rates, feature metadata.
//   • NEVER cache authentication/session tokens, private orders, wallets,
//     payment authorizations, settlement decisions, user PII, or admin
//     secrets. A cache hit must never cross user or tenant boundaries —
//     build identity (userId/tenantId) into the key whenever a value is not
//     globally public, or simply do not cache it.
//   • Financial truth (price/charge/stock/settlement) is read from the
//     database on writes and on the checkout/payment path. Short TTLs on
//     public display reads plus explicit invalidation keep displays fresh
//     without making security-critical decisions stale.
// ============================================================

import IORedis, { type Redis } from 'ioredis';
import { env } from '../config/env.js';

export const CACHE_NAMESPACE = 'wmpc:cache';

// ---- Well-known key builders (single source of truth for key shape) ----

export const cacheKeys = {
  categories: () => `${CACHE_NAMESPACE}:catalog:categories:v1`,
  categoryNameIds: () => `${CACHE_NAMESPACE}:catalog:category-name-ids:v1`,
  tenant: (id: number | string) => `${CACHE_NAMESPACE}:tenant:${id}`,
  productDetail: (id: number | string) => `${CACHE_NAMESPACE}:catalog:product:${id}:v1`,
  productList: (fingerprint: string) => `${CACHE_NAMESPACE}:catalog:products:${fingerprint}:v1`,
  storefrontFeed: (fingerprint: string) => `${CACHE_NAMESPACE}:storefront:feed:${fingerprint}:v1`,
  search: (fingerprint: string) => `${CACHE_NAMESPACE}:search:${fingerprint}:v1`,
  autocomplete: (fingerprint: string) => `${CACHE_NAMESPACE}:search:autocomplete:${fingerprint}:v1`,
  vendorNameIds: () => `${CACHE_NAMESPACE}:catalog:vendor-name-ids:v1`,
};

// ---- Metrics (consumed by the Prometheus /observability/metrics endpoint) ----

export interface CacheMetrics {
  hits: number;
  misses: number;
  errors: number;
  sets: number;
  invalidations: number;
  singleFlightJoined: number;
  driver: 'redis' | 'memory';
  memoryEntries: number;
}

const metrics: CacheMetrics = {
  hits: 0,
  misses: 0,
  errors: 0,
  sets: 0,
  invalidations: 0,
  singleFlightJoined: 0,
  driver: 'memory',
  memoryEntries: 0,
};

export function getCacheMetrics(): Readonly<CacheMetrics> {
  return { ...metrics, memoryEntries: memoryCache.size };
}

export function resetCacheMetrics(): void {
  metrics.hits = 0;
  metrics.misses = 0;
  metrics.errors = 0;
  metrics.sets = 0;
  metrics.invalidations = 0;
  metrics.singleFlightJoined = 0;
}

// ---- In-process LRU/TTL fallback ----

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();

function memoryGet(key: string): string | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  // Re-insert to mark recency (Map preserves insertion order for LRU eviction).
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry.value;
}

function memorySet(key: string, value: string, ttlSeconds: number): void {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  while (memoryCache.size > env.CACHE_MEMORY_MAX_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest === undefined) break;
    memoryCache.delete(oldest);
  }
}

function memoryDelete(key: string): void {
  memoryCache.delete(key);
}

// ---- Lazy Redis connection (cache-dedicated; never blocks on an outage) ----

let redisClient: Redis | null = null;
let redisAttempted = false;

function getRedis(): Redis | null {
  if (env.CACHE_DRIVER === 'memory' || !env.REDIS_URL) return null;
  if (redisClient) return redisClient;
  if (redisAttempted) return null;
  redisAttempted = true;
  try {
    redisClient = new IORedis(env.REDIS_URL, {
      // Cache-specific posture: fail fast and fall back to memory instead of
      // queueing commands (BullMQ's connection deliberately uses different
      // settings and must not be reused for request-path reads).
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 1000,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => (times > 3 ? null : Math.min(200 * times, 1000)),
    });
    redisClient.on('error', () => {
      // Transient errors are counted per operation; the connection stays
      // usable if Redis recovers. No crash, no noisy stack trace.
      metrics.driver = 'memory';
    });
    redisClient.on('ready', () => {
      metrics.driver = 'redis';
    });
    void redisClient.connect().catch(() => {
      redisClient = null;
      metrics.driver = 'memory';
    });
  } catch {
    redisClient = null;
  }
  return redisClient;
}

/** Test/ops hook: drop the Redis handle and clear local state. */
export async function closeCacheConnection(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient?.disconnect();
    }
    redisClient = null;
  }
  redisAttempted = false;
  memoryCache.clear();
}

// ---- Core get/set with transparent fallback ----

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const TIMESTAMP_KEY = /(^|_)(at|At)$|^(createdAt|updatedAt|startsAt|endsAt|expiresAt)$/;

/**
 * Revive Prisma timestamp columns (snake_case `*_at` plus the few camelCase
 * date fields) back to Date instances so cached read models keep the exact
 * runtime shape their consumers expect. Other ISO-looking strings stay
 * strings — only timestamp-named keys are revived.
 */
function reviveDates(_key: string, value: unknown): unknown {
  if (typeof value === 'string' && ISO_DATETIME.test(value) && TIMESTAMP_KEY.test(_key)) {
    return new Date(value);
  }
  return value;
}

function parseCacheJson<T>(raw: string): T {
  return JSON.parse(raw, reviveDates) as T;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedis();
  if (redis && redis.status === 'ready') {
    try {
      const raw = await redis.get(key);
      if (raw !== null) {
        metrics.hits += 1;
        return parseCacheJson<T>(raw);
      }
      // Redis is authoritative when reachable: do not also serve a stale
      // local copy (the two tiers can diverge across instances).
      metrics.misses += 1;
      return null;
    } catch {
      metrics.errors += 1;
      // Fall through to the local tier on transport errors.
    }
  }
  const local = memoryGet(key);
  if (local !== null) {
    metrics.hits += 1;
    return parseCacheJson<T>(local);
  }
  metrics.misses += 1;
  return null;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  const ttl = ttlSeconds ?? env.CACHE_DEFAULT_TTL_SECONDS;
  const serialized = JSON.stringify(value);
  const redis = getRedis();
  if (redis && redis.status === 'ready') {
    try {
      await redis.set(key, serialized, 'EX', ttl);
      metrics.sets += 1;
      return;
    } catch {
      metrics.errors += 1;
    }
  }
  memorySet(key, serialized, ttl);
  metrics.sets += 1;
}

/** Delete exact keys. Missing keys are harmless. */
export async function cacheDelete(...keys: string[]): Promise<void> {
  const valid = keys.filter(Boolean);
  if (!valid.length) return;
  metrics.invalidations += valid.length;
  valid.forEach(memoryDelete);
  const redis = getRedis();
  if (redis && redis.status === 'ready') {
    try {
      await redis.del(...valid);
    } catch {
      metrics.errors += 1;
    }
  }
}

/**
 * Invalidate every key under a prefix (e.g. `wmpc:cache:catalog:product:`).
 * Uses SCAN on Redis so a large keyspace never blocks the server, and clears
 * matching local entries directly.
 */
export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
  let local = 0;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
      local += 1;
    }
  }
  metrics.invalidations += local;
  const redis = getRedis();
  if (redis && redis.status === 'ready') {
    try {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 200);
        cursor = next;
        if (keys.length) {
          await redis.del(...keys);
          metrics.invalidations += keys.length;
        }
      } while (cursor !== '0');
    } catch {
      metrics.errors += 1;
    }
  }
}

// ---- Single-flight loader (cache stampede protection) ----

const inflight = new Map<string, Promise<unknown>>();

/**
 * Return a cached value or compute it once and cache it. Concurrent callers
 * for the same key share ONE loader call (no stampede) and all receive the
 * same result. A loader failure is not cached and propagates to every caller.
 *
 * TTL is expressed in seconds. Pass a stable key from {@link cacheKeys} or
 * an explicitly namespaced string — never raw user input.
 */
export async function remember<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) {
    metrics.singleFlightJoined += 1;
    return existing;
  }

  const promise = (async () => {
    try {
      const value = await loader();
      await cacheSet(key, value, ttlSeconds);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, promise);
  return promise;
}
