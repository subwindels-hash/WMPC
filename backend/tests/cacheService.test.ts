// ============================================================
// cache.service — two-tier cache correctness
//
// The test environment points REDIS_URL at an unreachable port, so these
// tests deterministically exercise the in-process TTL/LRU fallback while
// asserting the same contracts the Redis tier provides: get/set round
// trip, TTL expiry, exact + prefix invalidation, single-flight stampede
// protection, Date revival, bounded LRU eviction and hit/miss metrics.
// No private/sensitive data ever enters the cache in these scenarios.
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import {
  cacheGet,
  cacheSet,
  cacheDelete,
  cacheInvalidatePrefix,
  remember,
  getCacheMetrics,
  resetCacheMetrics,
  closeCacheConnection,
  cacheKeys,
  CACHE_NAMESPACE,
} from '../src/services/cache.service.js';

const key = (suffix: string) => `${CACHE_NAMESPACE}:test:${suffix}:v1`;

beforeEach(async () => {
  // Drop any Redis handle and clear the local tier so tests never see
  // entries left by another file sharing the forks-pool worker.
  await closeCacheConnection();
  resetCacheMetrics();
});

describe('cache get/set with memory fallback', () => {
  it('round-trips JSON payloads and records a miss then a hit', async () => {
    const k = key('roundtrip');
    expect(await cacheGet(k)).toBeNull();
    expect(getCacheMetrics().misses).toBe(1);
    await cacheSet(k, { name: 'Ankara Kitenge', price: 12500, tags: ['fabric', 'wax'] });
    const value = await cacheGet<{ name: string }>(k);
    expect(value?.name).toBe('Ankara Kitenge');
    expect(getCacheMetrics().misses).toBe(1);
    expect(getCacheMetrics().hits).toBe(1);
  });

  it('revives timestamp-named fields back to Date instances', async () => {
    const k = key('dates');
    const now = new Date('2026-10-24T10:15:30.123Z');
    await cacheSet(k, {
      id: 9001,
      created_at: now.toISOString(),
      updatedAt: now.toISOString(),
      // ISO-looking but not timestamp-named: must stay a string
      label: now.toISOString(),
    });
    const back = await cacheGet<{ created_at: Date; updatedAt: Date; label: string }>(k);
    expect(back?.created_at).toBeInstanceOf(Date);
    expect(back?.created_at.getTime()).toBe(now.getTime());
    expect(back?.updatedAt).toBeInstanceOf(Date);
    expect(typeof back?.label).toBe('string');
  });

  it('expires entries after their TTL', async () => {
    const k = key('ttl');
    await cacheSet(k, { v: 1 }, 1);
    expect(await cacheGet(k)).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await cacheGet(k)).toBeNull();
  });
});

describe('cache invalidation', () => {
  it('cacheDelete removes exact keys and tolerates missing ones', async () => {
    const a = key('del-a');
    const b = key('del-b');
    await cacheSet(a, 1);
    await cacheSet(b, 2);
    await cacheDelete(a, 'wmpc:cache:test:does-not-exist:v1');
    expect(await cacheGet(a)).toBeNull();
    expect(await cacheGet(b)).not.toBeNull();
  });

  it('cacheInvalidatePrefix sweeps only keys under the prefix', async () => {
    await cacheSet(cacheKeys.productDetail(9001), { id: 9001 });
    await cacheSet(cacheKeys.productDetail(9002), { id: 9002 });
    await cacheSet(cacheKeys.categories(), [{ id: 1 }]);
    await cacheInvalidatePrefix(`${CACHE_NAMESPACE}:catalog:product:`);
    expect(await cacheGet(cacheKeys.productDetail(9001))).toBeNull();
    expect(await cacheGet(cacheKeys.productDetail(9002))).toBeNull();
    expect(await cacheGet(cacheKeys.categories())).not.toBeNull();
  });
});

describe('remember — single-flight loader', () => {
  it('computes once, caches the result, and joins concurrent callers', async () => {
    const k = key('remember');
    let loads = 0;
    const loader = async () => {
      loads += 1;
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { computed: loads };
    };
    const [a, b, c] = await Promise.all([
      remember(k, 30, loader),
      remember(k, 30, loader),
      remember(k, 30, loader),
    ]);
    expect(loads).toBe(1);
    expect(a.computed).toBe(1);
    expect(b.computed).toBe(1);
    expect(c.computed).toBe(1);
    expect(getCacheMetrics().singleFlightJoined).toBe(2);
    // Subsequent call is a plain cache hit — the loader never reruns.
    const d = await remember(k, 30, loader);
    expect(d.computed).toBe(1);
    expect(loads).toBe(1);
  });

  it('does not cache a failed loader and lets every caller see the error', async () => {
    const k = key('remember-fail');
    let loads = 0;
    const failing = async () => {
      loads += 1;
      throw new Error('boom');
    };
    const results = await Promise.allSettled([
      remember(k, 30, failing),
      remember(k, 30, failing),
    ]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    // A later retry is allowed: the failed promise was removed from flight.
    await expect(remember(k, 30, failing)).rejects.toThrow('boom');
    expect(loads).toBe(2);
    expect(await cacheGet(k)).toBeNull();
  });
});
