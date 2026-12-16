// ============================================================
// serverContext — root-layout localization resolution.
//
// The layout awaits this before the first byte of EVERY page, so the cache
// contract is a TTFB contract: a warm key must not touch the network, a cold
// key must coalesce concurrent renders into one backend call, header changes
// (cookie / geo / language) must never share an answer, and a briefly-stale
// entry must survive an API blip instead of blanking every page.
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('next/headers', () => ({ headers: vi.fn() }));

import { headers } from 'next/headers';
import {
  fetchServerLocalization,
  resetServerLocalizationCacheForTests,
} from '@/lib/localization/serverContext';

const mockedHeaders = vi.mocked(headers);

function requestHeaders(overrides: Record<string, string> = {}): void {
  const map = new Map<string, string>(Object.entries(overrides));
  mockedHeaders.mockResolvedValue({
    get: (name: string) => map.get(name.toLowerCase()) ?? null,
  } as Awaited<ReturnType<typeof headers>>);
}

function okResponse(payload: unknown): Response {
  return new Response(JSON.stringify({ data: payload }), { status: 200 });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetServerLocalizationCacheForTests();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  requestHeaders();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchServerLocalization', () => {
  it('returns the backend payload on a cold cache', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'GBP', country: 'GB' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serves a warm key from cache without touching the network', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await fetchServerLocalization();
    await fetchServerLocalization();
    await fetchServerLocalization();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('coalesces concurrent cold calls into one backend request', async () => {
    let release: (value: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => { release = resolve; }),
    );
    const pending = Promise.all([
      fetchServerLocalization(),
      fetchServerLocalization(),
      fetchServerLocalization(),
    ]);
    // Wait until the single-flight request is actually on the wire, then let it answer.
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    release(okResponse({ currency: 'NGN', country: 'NG' }));
    const results = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results).toEqual([
      { currency: 'NGN', country: 'NG' },
      { currency: 'NGN', country: 'NG' },
      { currency: 'NGN', country: 'NG' },
    ]);
  });

  it('keys the cache on the visitor headers so answers never cross', async () => {
    requestHeaders({ cookie: 'wmpc_currency=GBP' });
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'GBP', country: 'GB' });

    requestHeaders({ cookie: 'wmpc_currency=USD' });
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'USD', country: 'US' }));
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'USD', country: 'US' });

    requestHeaders({ cookie: 'wmpc_currency=GBP' });
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'GBP', country: 'GB' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('re-fetches once the fresh TTL expires', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(okResponse({ currency: 'GBP', country: 'GB' }));
    await fetchServerLocalization();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 31_000);
    await fetchServerLocalization();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('serves a stale answer while refreshing in the background', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await fetchServerLocalization();

    // Past the fresh window, still inside the stale window.
    vi.setSystemTime(Date.now() + 60_000);
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'GBP', country: 'GB' });
    // The refresh is fire-and-forget; let its microtasks drain.
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('keeps serving the last good answer when the backend goes down', async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(okResponse({ currency: 'GBP', country: 'GB' }));
    await fetchServerLocalization();

    // Past fresh TTL: the background refresh fails, the stale value must win.
    vi.setSystemTime(Date.now() + 60_000);
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(fetchServerLocalization()).resolves.toEqual({ currency: 'GBP', country: 'GB' });
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
  });

  it('negative-caches a failed cold start so a dead API costs one probe, not one per page', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(fetchServerLocalization()).resolves.toBeNull();
    await expect(fetchServerLocalization()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats an ok response without a currency as a real null answer', async () => {
    fetchMock.mockResolvedValueOnce(okResponse(undefined));
    await expect(fetchServerLocalization()).resolves.toBeNull();
    await expect(fetchServerLocalization()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('soft-fails to null when headers() itself throws', async () => {
    mockedHeaders.mockRejectedValueOnce(new Error('outside request scope'));
    await expect(fetchServerLocalization()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
