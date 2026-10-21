import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The PWA service worker is the frontend's only long-lived cache. Its first
 * version applied stale-while-revalidate to every same-origin GET, which
 * included `/api/v1/...`. A dashboard list read right after a save was served
 * from Cache Storage, so a write that had committed looked unsaved until a
 * reload. These tests run the real `public/sw.js` in a stubbed worker scope
 * and pin the request routing rules.
 */

type FetchEventLike = {
  request: { method: string; mode: string; destination: string; url: string };
  respondWith: ReturnType<typeof vi.fn>;
};

function loadWorker() {
  const listeners: Record<string, Array<(event: unknown) => void>> = {};
  const cache = {
    addAll: vi.fn(async () => undefined),
    put: vi.fn(async () => undefined),
  };
  const caches = {
    open: vi.fn(async () => cache),
    keys: vi.fn(async () => ['wmpc-shell-v1', 'wmpc-shell-v2']),
    delete: vi.fn(async () => true),
    match: vi.fn(async () => undefined),
  };
  const self = {
    location: { origin: 'https://shop.test' },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      (listeners[type] ??= []).push(handler);
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  };
  const fetchMock = vi.fn(async () => ({
    ok: true,
    clone: () => ({ ok: true }),
  }));

  const source = fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
  // eslint-disable-next-line no-new-func -- the worker script is plain JS run in a stub scope
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchMock);

  const dispatch = (type: string, request: FetchEventLike['request']) => {
    const event: FetchEventLike = { request, respondWith: vi.fn() };
    for (const handler of listeners[type] ?? []) handler(event);
    return event.respondWith;
  };

  return { listeners, caches, cache, fetchMock, dispatch };
}

const get = (url: string, overrides: Partial<FetchEventLike['request']> = {}) => ({
  method: 'GET',
  mode: 'cors',
  destination: '',
  url,
  ...overrides,
});

describe('PWA service worker', () => {
  let worker: ReturnType<typeof loadWorker>;

  beforeEach(() => {
    worker = loadWorker();
  });

  it('never intercepts API requests', () => {
    for (const url of [
      'https://shop.test/api/v1/feature-flags/admin',
      'https://shop.test/api/v1/orders?page=2',
      'https://shop.test/api',
    ]) {
      const respondWith = worker.dispatch('fetch', get(url));
      expect(respondWith).not.toHaveBeenCalled();
    }
    expect(worker.caches.match).not.toHaveBeenCalled();
    expect(worker.cache.put).not.toHaveBeenCalled();
  });

  it('serves static assets from the cache and refreshes them in the background', async () => {
    const respondWith = worker.dispatch(
      'fetch',
      get('https://shop.test/_next/static/chunks/main.js', { destination: 'script' }),
    );
    expect(respondWith).toHaveBeenCalledTimes(1);
    await respondWith.mock.calls[0][0];
    expect(worker.fetchMock).toHaveBeenCalled();
    await vi.waitFor(() => expect(worker.cache.put).toHaveBeenCalled());
  });

  it('leaves documents, RSC payloads and other dynamic GETs to the network', () => {
    for (const request of [
      get('https://shop.test/dashboard/admin/feature-flags'),
      get('https://shop.test/dashboard/admin/feature-flags?_rsc=abc', { destination: '' }),
      get('https://shop.test/uploads/avatar.png', { destination: '' }),
    ]) {
      expect(worker.dispatch('fetch', request)).not.toHaveBeenCalled();
    }
  });

  it('skips cross-origin and non-GET requests', () => {
    expect(worker.dispatch('fetch', get('https://cdn.example.com/lib.js', { destination: 'script' }))).not.toHaveBeenCalled();
    expect(worker.dispatch('fetch', { ...get('https://shop.test/api/v1/orders'), method: 'POST' })).not.toHaveBeenCalled();
  });

  it('keeps navigations network-first with an offline fallback', async () => {
    const respondWith = worker.dispatch(
      'fetch',
      get('https://shop.test/dashboard', { mode: 'navigate', destination: 'document' }),
    );
    expect(respondWith).toHaveBeenCalledTimes(1);
    await respondWith.mock.calls[0][0];
    expect(worker.fetchMock).toHaveBeenCalled();
  });

  it('drops the pre-fix shell cache on activation', async () => {
    const waits: Array<Promise<unknown>> = [];
    for (const handler of worker.listeners.activate ?? []) {
      handler({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    }
    await Promise.all(waits);
    expect(worker.caches.delete).toHaveBeenCalledWith('wmpc-shell-v1');
    expect(worker.caches.delete).not.toHaveBeenCalledWith('wmpc-shell-v2');
  });
});
