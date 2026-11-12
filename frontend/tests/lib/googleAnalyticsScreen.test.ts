import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restrictedProducts, restrictedProductsIfKnown } from '@/lib/analytics/screen';
import { resetGoogleAnalytics, stubApi } from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — asking the server which products are pharmacy products.
// A product may be named only after the server has said it is not one.
// ---------------------------------------------------------------------------

beforeEach(resetGoogleAnalytics);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetGoogleAnalytics();
});

const sorted = (set: Set<number>) => [...set].sort((a, b) => a - b);

describe('product screening', () => {
  it('answers with the ids the server marks, out of the ones asked about', async () => {
    const api = stubApi({ restricted: [2, 9] });
    expect(sorted(await restrictedProducts([1, 2, 3]))).toEqual([2]);
    expect(api.screenCalls).toHaveLength(1);
    expect(api.screenCalls[0].ids).toEqual([1, 2, 3]);
  });

  it('asks with its own request: no cookies, no token, no tenant header', async () => {
    window.localStorage.setItem('wmpc_access_token', 'secret-token');
    window.localStorage.setItem('wmpc_tenant_id', 'tenant-1');
    const api = stubApi();
    await restrictedProducts([5]);
    const { url, init } = api.screenCalls[0];
    expect(url).toBe('/api/v1/analytics/google-analytics/products/screen?ids=5');
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('omit');
    expect(init?.headers).toBeUndefined();
    expect(JSON.stringify(init)).not.toContain('secret-token');
  });

  it('remembers an answer and does not ask again', async () => {
    const api = stubApi({ restricted: [2] });
    await restrictedProducts([1, 2]);
    expect(sorted(await restrictedProducts([2, 1]))).toEqual([2]);
    expect(sorted(restrictedProductsIfKnown([1, 2])!)).toEqual([2]);
    expect(api.screenCalls).toHaveLength(1);
  });

  it('asks only about the ids it does not know yet', async () => {
    const api = stubApi({ restricted: [4] });
    await restrictedProducts([1, 2]);
    expect(sorted(await restrictedProducts([1, 2, 3, 4]))).toEqual([4]);
    expect(api.screenCalls.map((call) => call.ids)).toEqual([[1, 2], [3, 4]]);
  });

  it('shares one request between callers asking at the same moment', async () => {
    const api = stubApi({ restricted: [7] });
    const [first, second] = await Promise.all([restrictedProducts([7, 8]), restrictedProducts([8, 7])]);
    expect(sorted(first)).toEqual([7]);
    expect(sorted(second)).toEqual([7]);
    expect(api.screenCalls).toHaveLength(1);
  });

  it('asks about at most 100 ids per request', async () => {
    const api = stubApi({ restricted: [150] });
    const ids = Array.from({ length: 230 }, (_, index) => index + 1);
    expect(sorted(await restrictedProducts(ids))).toEqual([150]);
    expect(api.screenCalls.map((call) => call.ids.length)).toEqual([100, 100, 30]);
  });

  it('has no synchronous answer until every id asked about is known', async () => {
    stubApi();
    expect(restrictedProductsIfKnown([1])).toBeNull();
    await restrictedProducts([1]);
    expect(restrictedProductsIfKnown([1])).toEqual(new Set());
    expect(restrictedProductsIfKnown([1, 2])).toBeNull();
    expect(restrictedProductsIfKnown([])).toEqual(new Set());
  });

  it.each(['http-error', 'network-error', 'malformed'] as const)('fails closed: on a %s every id asked about is treated as a pharmacy product', async (mode) => {
    const api = stubApi();
    api.screening = mode;
    expect(sorted(await restrictedProducts([1, 2, 3]))).toEqual([1, 2, 3]);
    expect(sorted(restrictedProductsIfKnown([1, 2, 3])!)).toEqual([1, 2, 3]);
  });

  it('fails closed when the answer names an id that was not asked about', async () => {
    stubApi();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ success: true, data: { restricted: [999] } }) }) as Response));
    expect(sorted(await restrictedProducts([1, 2]))).toEqual([1, 2]);
  });

  it.each([
    ['no data', { success: true }],
    ['null data', { success: true, data: null }],
    ['no list', { success: true, data: {} }],
    ['ids as text', { success: true, data: { restricted: ['1'] } }],
    ['a bare list', [1]],
    ['not an object', 'ok'],
  ])('fails closed on a malformed answer (%s)', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => body }) as Response));
    expect(sorted(await restrictedProducts([1, 2]))).toEqual([1, 2]);
  });

  it('fails closed when the answer cannot be read at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => { throw new SyntaxError('bad json'); } }) as unknown as Response));
    expect(sorted(await restrictedProducts([4]))).toEqual([4]);
  });

  it('after a failure, does not ask again for 30 seconds, then asks again and can clear the id', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    const api = stubApi();
    api.screening = 'http-error';
    await restrictedProducts([1]);
    api.screening = 'ok';
    vi.setSystemTime(new Date('2026-11-10T10:00:29Z'));
    expect(sorted(await restrictedProducts([1]))).toEqual([1]);
    expect(api.screenCalls).toHaveLength(1);
    vi.setSystemTime(new Date('2026-11-10T10:00:31Z'));
    expect(sorted(await restrictedProducts([1]))).toEqual([]);
    expect(api.screenCalls).toHaveLength(2);
  });

  it('trusts an answer for ten minutes: a listing can become a pharmacy listing later', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    const api = stubApi();
    await restrictedProducts([1]);
    vi.setSystemTime(new Date('2026-11-10T10:09:59Z'));
    expect(restrictedProductsIfKnown([1])).toEqual(new Set());
    api.restricted.add(1);
    vi.setSystemTime(new Date('2026-11-10T10:10:01Z'));
    expect(restrictedProductsIfKnown([1])).toBeNull();
    expect(sorted(await restrictedProducts([1]))).toEqual([1]);
    expect(api.screenCalls).toHaveLength(2);
  });

  it('fails closed when something unexpected breaks before the request is even made', async () => {
    const api = stubApi();
    vi.stubGlobal('AbortController', class { constructor() { throw new Error('no AbortController here'); } });
    expect(sorted(await restrictedProducts([1, 2, 3]))).toEqual([1, 2, 3]);
    expect(api.screenCalls).toEqual([]);
  });

  it('remembers a bounded number of answers: the oldest are forgotten and asked for again', async () => {
    const api = stubApi();
    const ids = Array.from({ length: 2_000 }, (_, index) => index + 1);
    expect(await restrictedProducts(ids)).toEqual(new Set());
    expect(api.screenCalls).toHaveLength(20);
    await restrictedProducts([5_000]);
    expect(api.screenCalls).toHaveLength(21);
    // The newest answers are still known…
    expect(restrictedProductsIfKnown([2_000, 5_000])).toEqual(new Set());
    // …the oldest were dropped to make room, and are simply asked about again.
    expect(restrictedProductsIfKnown([1])).toBeNull();
    expect(await restrictedProducts([1])).toEqual(new Set());
    expect(api.screenCalls).toHaveLength(22);
  });

  it('fails closed for an answer that was dropped before it could be used', async () => {
    // More ids in one call than are remembered: the earliest answers have been
    // dropped by the time the call returns. They count as pharmacy products.
    const api = stubApi();
    const ids = Array.from({ length: 2_100 }, (_, index) => index + 1);
    const restricted = await restrictedProducts(ids);
    expect(api.screenCalls).toHaveLength(21);
    expect(restricted.size).toBeGreaterThan(0);
    expect(restricted.has(1)).toBe(true);
    expect(restricted.has(2_100)).toBe(false);
  });

  it('ignores anything that is not a product id, and never asks about it', async () => {
    const api = stubApi();
    expect(sorted(await restrictedProducts([0, -1, 1.5, '7', null, undefined, Number.NaN, 1e13, 3]))).toEqual([]);
    expect(api.screenCalls.map((call) => call.ids)).toEqual([[3]]);
  });

  it('asks nothing for an empty list', async () => {
    const api = stubApi();
    expect(await restrictedProducts([])).toEqual(new Set());
    expect(api.screenCalls).toHaveLength(0);
  });

  it('never rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('fetch is broken'); }));
    await expect(restrictedProducts([1, 2])).resolves.toEqual(new Set([1, 2]));
  });
});
