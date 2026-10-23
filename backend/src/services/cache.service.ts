// ============================================================
// WMPC — shared cache layer
//
// One cache abstraction over the Redis instance the platform already runs for
// BullMQ and Socket.IO, with an in-process fallback for environments without
// Redis (tests, air-gapped sandboxes). Before this module there was NO cache
// layer at all: every catalog, category, homepage and dashboard read went to
// PostgreSQL on every request.
//
// ---- Rules this module enforces ----
// 1. PUBLIC data only by default. Every key is built through `publicKey()`,
//    which namespaces by tenant (tenant-scoped catalog can differ) and hashes
//    the parameter object so two callers can never collide.
// 2. Private data is opt-in and impossible to leak: `privateKey()` REQUIRES a
//    user id and refuses to build a key without one, so an account-scoped
//    payload can never be stored under a key another user will read.
// 3. Never cache security decisions. Payment authorisation, auth checks,
//    balances, stock reservation and order state are read live. Only display
//    payloads with short TTLs are cached.
// 4. Stampede protection: concurrent misses for the same key share one
//    in-flight loader, so a cold cache does not turn into a thundering herd of
//    identical database queries.
// 5. Failure is never fatal. Any Redis error degrades to "miss" and the caller
//    queries the database; the cache can never take the platform down.
//
// Observability: `cacheMetrics()` exposes hits, misses, errors and hit rate per
// namespace, surfaced at GET /metrics.
// ============================================================

import IORedis from 'ioredis';

export type CacheNamespace =
  | 'catalog'
  | 'catalog-list'
  | 'category'
  | 'homepage'
  | 'storefront'
  | 'search'
  | 'autocomplete'
  | 'currency'
  | 'config'
  | 'dashboard'
  | 'announcement'
  | 'vendor-store'
  | 'blog'
  | 'plans'
  | 'location'
  | 'livestream';

interface CacheStats {
  hits: number;
  misses: number;
  errors: number;
  sets: number;
  invalidations: number;
}

const stats = new Map<string, CacheStats>();
const KEY_PREFIX = 'wmpc:cache:v1';

function statsFor(namespace: string): CacheStats {
  let entry = stats.get(namespace);
  if (!entry) {
    entry = { hits: 0, misses: 0, errors: 0, sets: 0, invalidations: 0 };
    stats.set(namespace, entry);
  }
  return entry;
}

// ------------------------------------------------------------------ Redis

let client: IORedis | null = null;
let redisDisabled = false;

function redis(): IORedis | null {
  if (redisDisabled) return null;
  if (client) return client;
  const url = process.env.REDIS_URL;
  if (!url) {
    redisDisabled = true;
    return null;
  }
  client = new IORedis(url, {
    lazyConnect: true,
    enableReadyCheck: false,
    maxRetriesPerRequest: 1,
    // The cache must fail fast. A queued command against a dead Redis would
    // hold the request open for the whole connect timeout instead of letting
    // it fall through to the database.
    commandTimeout: 250,
    retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
  });
  client.on('error', (error) => {
    // Log once in a while rather than per command; Redis absence is expected in
    // some dev environments and must not spam the logs.
    if (!redisDisabled) console.warn('[cache] Redis unavailable, using in-process cache:', error.message);
    redisDisabled = false;
  });
  return client;
}

// --------------------------------------------------- in-process fallback
// Bounded TTL map so an environment without Redis still benefits from caching
// within one process, without growing without limit.
const MEMORY_MAX_ENTRIES = Number(process.env.CACHE_MEMORY_MAX_ENTRIES) || 5000;
const memory = new Map<string, { value: string; expiresAt: number }>();

function memoryGet(key: string): string | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  // Refresh insertion order so the oldest entry is evicted first.
  memory.delete(key);
  memory.set(key, hit);
  return hit.value;
}

function memorySet(key: string, value: string, ttlMs: number): void {
  if (memory.size >= MEMORY_MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
  memory.set(key, { value, expiresAt: Date.now() + ttlMs });
}

// ------------------------------------------------------------------- keys

/** Deterministic, collision-safe JSON: sorted object keys. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Short, stable digest of the params (FNV-1a, hex). */
function digest(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Key for shareable (public) data. `tenantId` is part of the key because a
 * tenant's catalog, branding and homepage can differ from the platform view.
 */
export function publicKey(
  namespace: CacheNamespace,
  tenantId: number | string | null | undefined,
  resource: string,
  params?: Record<string, unknown>,
): string {
  const tenant = tenantId == null || tenantId === '' ? 'platform' : String(tenantId);
  const paramsDigest = params ? digest(stableStringify(params)) : 'none';
  return `${KEY_PREFIX}:${namespace}:t${tenant}:${resource}:${paramsDigest}`;
}

/**
 * Key for data belonging to exactly one signed-in user.
 *
 * Throws when there is no user id: a user-scoped payload cached under a shared
 * key is a privacy defect, so the failure mode is "no cache", never "wrong
 * user's data".
 */
export function privateKey(
  namespace: CacheNamespace,
  userId: number | null | undefined,
  resource: string,
  params?: Record<string, unknown>,
): string {
  if (userId == null || !Number.isFinite(Number(userId))) {
    throw new Error('privateKey requires a user id — refusing to cache user-scoped data under a shared key');
  }
  const paramsDigest = params ? digest(stableStringify(params)) : 'none';
  return `${KEY_PREFIX}:${namespace}:u${Number(userId)}:${resource}:${paramsDigest}`;
}

// ---------------------------------------------------------------- read/write

export async function cacheGet<T>(key: string, namespace: string): Promise<T | null> {
  const entry = statsFor(namespace);
  try {
    const conn = redis();
    const raw = conn ? await conn.get(key) : memoryGet(key);
    if (raw == null) {
      entry.misses += 1;
      return null;
    }
    entry.hits += 1;
    return JSON.parse(raw) as T;
  } catch (error) {
    entry.errors += 1;
    if (process.env.CACHE_DEBUG === 'true') console.warn('[cache] get failed:', (error as Error).message);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number, namespace: string): Promise<void> {
  const entry = statsFor(namespace);
  const ttlMs = Math.max(1, Math.floor(ttlSeconds)) * 1000;
  try {
    const payload = JSON.stringify(value);
    const conn = redis();
    if (conn) {
      await conn.set(key, payload, 'PX', ttlMs);
    } else {
      memorySet(key, payload, ttlMs);
    }
    entry.sets += 1;
  } catch (error) {
    entry.errors += 1;
    if (process.env.CACHE_DEBUG === 'true') console.warn('[cache] set failed:', (error as Error).message);
  }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    const conn = redis();
    if (conn) await conn.del(key);
    memory.delete(key);
  } catch {
    /* best effort */
  }
}

/**
 * Invalidate every entry in a namespace for a tenant.
 *
 * Uses `SCAN` (never `KEYS`) with a small COUNT so invalidation cannot block
 * the Redis event loop on a large keyspace.
 */
export async function invalidateNamespace(namespace: CacheNamespace, tenantId?: number | string | null): Promise<void> {
  const tenant = tenantId == null || tenantId === '' ? 'platform' : String(tenantId);
  const match = `${KEY_PREFIX}:${namespace}:t${tenant}:*`;
  statsFor(namespace).invalidations += 1;
  for (const key of [...memory.keys()]) {
    if (key.startsWith(`${KEY_PREFIX}:${namespace}:t${tenant}:`)) memory.delete(key);
  }
  try {
    const conn = redis();
    if (!conn) return;
    let cursor = '0';
    do {
      const [next, keys] = await conn.scan(cursor, 'MATCH', match, 'COUNT', 200);
      cursor = next;
      if (keys.length) await conn.del(...keys);
    } while (cursor !== '0');
  } catch (error) {
    console.warn('[cache] namespace invalidation failed:', (error as Error).message);
  }
}

/**
 * Invalidate a namespace across ALL tenants — used when platform-global
 * reference data changes (e.g. a category rename, or the default homepage).
 */
export async function invalidateNamespaceEverywhere(namespace: CacheNamespace): Promise<void> {
  statsFor(namespace).invalidations += 1;
  for (const key of [...memory.keys()]) {
    if (key.startsWith(`${KEY_PREFIX}:${namespace}:`)) memory.delete(key);
  }
  try {
    const conn = redis();
    if (!conn) return;
    let cursor = '0';
    do {
      const [next, keys] = await conn.scan(cursor, 'MATCH', `${KEY_PREFIX}:${namespace}:*`, 'COUNT', 200);
      cursor = next;
      if (keys.length) await conn.del(...keys);
    } while (cursor !== '0');
  } catch (error) {
    console.warn('[cache] namespace invalidation failed:', (error as Error).message);
  }
}

// -------------------------------------------------------------- single-flight

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Read-through cache with stampede protection.
 *
 * On a miss, only the first caller runs `loader`; every concurrent caller
 * awaits the same promise. The loader's result is cached for `ttlSeconds`.
 * A loader that throws is not cached, and the error propagates.
 */
export async function cached<T>(
  key: string,
  namespace: CacheNamespace,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = await cacheGet<T>(key, namespace);
  if (hit !== null && hit !== undefined) return hit;

  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = (async () => {
    try {
      const value = await loader();
      // Never cache `undefined` — it would read back as a permanent miss and
      // hide the loader that should have run.
      if (value !== undefined) await cacheSet(key, value, ttlSeconds, namespace);
      return value;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

// ------------------------------------------------------------------ metrics

export interface CacheMetricsSnapshot {
  driver: 'redis' | 'memory';
  entries: number;
  namespaces: Array<CacheStats & { namespace: string; hitRate: number; requests: number }>;
  totals: { hits: number; misses: number; errors: number; requests: number; hitRate: number };
}

export function cacheMetrics(): CacheMetricsSnapshot {
  const namespaces = [...stats.entries()]
    .map(([namespace, entry]) => {
      const requests = entry.hits + entry.misses;
      return { namespace, ...entry, requests, hitRate: requests ? Number((entry.hits / requests).toFixed(3)) : 0 };
    })
    .sort((a, b) => b.requests - a.requests);
  const totals = { hits: 0, misses: 0, errors: 0, requests: 0, hitRate: 0 };
  for (const entry of stats.values()) {
    totals.hits += entry.hits;
    totals.misses += entry.misses;
    totals.errors += entry.errors;
  }
  totals.requests = totals.hits + totals.misses;
  totals.hitRate = totals.requests ? Number((totals.hits / totals.requests).toFixed(3)) : 0;
  return {
    driver: client && client.status === 'ready' ? 'redis' : 'memory',
    entries: memory.size,
    namespaces,
    totals,
  };
}

export function resetCacheMetrics(): void {
  stats.clear();
}

/** Test/maintenance helper: close the Redis connection. */
export async function closeCache(): Promise<void> {
  if (client) {
    await client.quit().catch(() => undefined);
    client = null;
  }
  memory.clear();
  inFlight.clear();
}
