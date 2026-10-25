import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { act, render } from '@testing-library/react';

let capturedReporter: ((metric: unknown) => void) | null = null;

vi.mock('next/web-vitals', () => ({
  useReportWebVitals: (cb: (metric: unknown) => void) => {
    capturedReporter = cb;
  },
}));

import WebVitalsReporter from '@/components/observability/WebVitalsReporter';

describe('WebVitalsReporter', () => {
  let beacon: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    capturedReporter = null;
    window.sessionStorage.clear();
    beacon = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      writable: true,
      value: beacon,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('stays silent outside production even when mounted', () => {
    vi.stubEnv('NODE_ENV', 'test');
    render(<WebVitalsReporter />);
    act(() => {
      capturedReporter?.({
        name: 'LCP', id: 'a', rating: 'good', value: 1200, delta: 1200, navigationType: 'navigate',
      });
    });
    expect(beacon).not.toHaveBeenCalled();
  });

  it('batches sampled metrics and beacons a flat, query-free payload on visibility change', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    window.sessionStorage.setItem('wmpc:vitals-sampled', '1');

    render(<WebVitalsReporter />);

    act(() => {
      capturedReporter?.({
        name: 'INP', id: 'load-7', rating: 'needs-improvement',
        value: 320.555, delta: 320.555, navigationType: 'navigate',
      });
      capturedReporter?.({
        name: 'CLS', id: 'load-7', rating: 'good',
        value: 0.042, delta: 0.01, navigationType: 'navigate',
      });
    });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, body] = beacon.mock.calls[0];
    expect(url).toBe('/api/internal/web-vitals');
    // Batching: both metrics travel in one beacon, not two requests.
    expect(body).toBeInstanceOf(Blob);
    const payload = JSON.parse(await (body as Blob).text()) as unknown[];
    expect(payload).toHaveLength(2);
    expect(payload.map((m) => (m as { name: string }).name)).toEqual(['INP', 'CLS']);
    // Only the fixed flat shape — no free-text or identifying fields.
    expect(Object.keys(payload[0] as object).sort()).toEqual(
      ['delta', 'id', 'name', 'navigationType', 'path', 'rating', 'value'].sort(),
    );
  });

  it('falls back to keepalive fetch when sendBeacon is unavailable', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    window.sessionStorage.setItem('wmpc:vitals-sampled', '1');
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());

    render(<WebVitalsReporter />);
    act(() => {
      capturedReporter?.({
        name: 'LCP', id: 'load-9', rating: 'good',
        value: 2100, delta: 2100, navigationType: 'reload',
      });
    });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await Promise.resolve();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/internal/web-vitals');
    expect(init).toMatchObject({ method: 'POST', keepalive: true });
    const payload = JSON.parse((init?.body as string) ?? '[]') as unknown[];
    expect(payload).toHaveLength(1);
    expect(payload[0]).toMatchObject({
      name: 'LCP', rating: 'good', value: 2100, delta: 2100,
      navigationType: 'reload', path: '/',
    });
  });
});
