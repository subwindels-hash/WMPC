// ============================================================
// publicDataCache — client single-flight + TTL cache for PUBLIC read models.
//
// The network is faked through api.defaults.adapter (same convention as
// api.test.ts) so we can count real axios calls while exercising the cache.
// Covers: concurrent de-duplication, TTL expiry, error non-caching, tenant
// key isolation and prefix invalidation.
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import api from '@/lib/api';
import { cachedGet, clearPublicDataCache, publicDataCacheSize, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';

function fakeAdapter(handler: (config: { url?: string }) => { data: unknown; status?: number }) {
  return vi.fn(async (config) => ({
    data: handler(config as { url?: string }).data,
    status: handler(config as { url?: string }).status ?? 200,
    statusText: 'OK',
    headers: {},
    config,
  }));
}

beforeEach(() => {
  window.localStorage.clear();
  clearPublicDataCache();
  vi.useRealTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cachedGet', () => {
  it('coalesces concurrent identical calls into one network request', async () => {
    const adapter = fakeAdapter(() => ({ data: { data: { template: 'MARKETPLACE' } } }));
    // Hold the adapter gate open until all callers have subscribed.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    adapter.mockImplementationOnce(async (config) => {
      await gate;
      return { data: { data: { template: 'MARKETPLACE' } }, status: 200, statusText: 'OK', headers: {}, config };
    });
    api.defaults.adapter = adapter as never;

    const calls = Promise.all([
      cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
      cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
      cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
    ]);
    release();
    const results = await calls;

    expect(adapter).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.data.data.template === 'MARKETPLACE')).toBe(true);
  });

  it('serves repeat reads from the TTL cache without another request', async () => {
    const adapter = fakeAdapter(() => ({ data: { data: [{ id: 1 }] } }));
    api.defaults.adapter = adapter as never;

    await cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories);
    await cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(publicDataCacheSize()).toBe(1);
  });

  it('refetches after the TTL elapses', async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter(() => ({ data: { data: 'ok' } }));
    api.defaults.adapter = adapter as never;

    await cachedGet('/x', undefined, 1_000);
    await vi.advanceTimersByTimeAsync(999);
    await cachedGet('/x', undefined, 1_000);
    expect(adapter).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2);
    await cachedGet('/x', undefined, 1_000);
    // Past the TTL the cache serves the stale value and refreshes behind the
    // caller (stale-while-revalidate), so the second request lands shortly
    // after the call resolves rather than inside it.
    await vi.waitFor(() => expect(adapter).toHaveBeenCalledTimes(2));
  });

  it('never caches failed responses and lets callers retry', async () => {
    const adapter = vi.fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ data: { data: 'recovered' }, status: 200, statusText: 'OK', headers: {}, config: {} });
    api.defaults.adapter = adapter as never;

    await expect(cachedGet('/flaky', undefined, 5_000)).rejects.toThrow('network down');
    const retry = await cachedGet('/flaky', undefined, 5_000);
    expect(retry.data.data).toBe('recovered');
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(publicDataCacheSize()).toBe(1);
  });

  it('serves the last known good copy when a refresh fails (stale-if-error)', async () => {
    // The category tree / homepage config must survive a transient backend
    // failure (rate limited, API restarting, flaky connection) instead of
    // blanking the storefront's menus and filters.
    const adapter = vi.fn()
      .mockResolvedValueOnce({ data: { data: [{ id: 7, name: 'Appliances' }] }, status: 200, statusText: 'OK', headers: {}, config: {} })
      .mockRejectedValueOnce(new Error('429 Too Many Requests'));
    api.defaults.adapter = adapter as never;

    const first = await cachedGet('/products/categories', undefined, 10);
    expect(first.data.data).toHaveLength(1);

    // Move past the TTL *and* past the stale-while-revalidate window so the
    // next read genuinely goes to the network — which now fails.
    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(10 * 3 + 50);
    const recovered = await cachedGet('/products/categories', undefined, 10);
    vi.useRealTimers();

    expect(adapter).toHaveBeenCalledTimes(2);
    expect(recovered.data.data).toEqual([{ id: 7, name: 'Appliances' }]);
  });

  it('keeps tenant caches isolated by the stored tenant id', async () => {
    const adapter = fakeAdapter((config) => ({
      data: { data: { tenant: (config as { headers?: Record<string, string> }).headers?.['X-Tenant-ID'] } },
    }));
    api.defaults.adapter = adapter as never;

    window.localStorage.setItem('wmpc_tenant_id', '1');
    await cachedGet('/products/categories', undefined, 60_000);
    window.localStorage.setItem('wmpc_tenant_id', '2');
    await cachedGet('/products/categories', undefined, 60_000);

    expect(adapter).toHaveBeenCalledTimes(2);
    expect(publicDataCacheSize()).toBe(2);
  });

  it('clearPublicDataCache(prefix) evicts only matching urls', async () => {
    const adapter = fakeAdapter(() => ({ data: {} }));
    api.defaults.adapter = adapter as never;
    await cachedGet('/products/categories', undefined, 60_000);
    await cachedGet('/storefront/homepage', undefined, 60_000);
    expect(publicDataCacheSize()).toBe(2);

    clearPublicDataCache('/products/categories');
    await cachedGet('/products/categories', undefined, 60_000);
    await cachedGet('/storefront/homepage', undefined, 60_000);
    // Categories refetched; homepage still served from cache.
    expect(adapter).toHaveBeenCalledTimes(3);
  });

  it('ttlMs=0 still de-duplicates concurrent calls but caches nothing', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const adapter = vi.fn(async (config) => {
      await gate;
      return { data: { data: 'fresh' }, status: 200, statusText: 'OK', headers: {}, config };
    });
    api.defaults.adapter = adapter as never;

    const calls = Promise.all([cachedGet('/preview', undefined, 0), cachedGet('/preview', undefined, 0)]);
    release();
    await calls;
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(publicDataCacheSize()).toBe(0);
  });
});
