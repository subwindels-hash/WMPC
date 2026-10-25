import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/internal/web-vitals/route';

function postRequest(body: unknown): Request {
  return new Request('http://localhost/api/internal/web-vitals?token=secret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const validMetric = (overrides: Record<string, unknown> = {}) => ({
  name: 'LCP',
  id: 'load-1',
  rating: 'good',
  value: 2100.456,
  delta: 2100.456,
  navigationType: 'navigate',
  path: '/product/115?ref=email#reviews',
  ...overrides,
});

describe('web vitals collector route', () => {
  afterEach(() => vi.restoreAllMocks());

  it('accepts valid metrics, redacts ids/query/hash and emits structured log lines', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const res = await POST(postRequest([validMetric()]));

    expect(res.status).toBe(202);
    await expect(res.json()).resolves.toEqual({ accepted: 1 });

    const line = JSON.parse(logSpy.mock.calls[0][0] as string);
    expect(line).toMatchObject({
      type: 'web-vital',
      name: 'LCP',
      rating: 'good',
      value: 2100.46,
      delta: 2100.46,
      navigationType: 'navigate',
      path: '/product/:id',
      loadId: 'load-1',
    });
    expect(line).not.toHaveProperty('token');
    expect(JSON.stringify(line)).not.toContain('secret');
    expect(JSON.stringify(line)).not.toContain('ref=email');
    expect(line.emittedAt).toEqual(expect.any(String));
  });

  it('rejects non-array and unparseable payloads', async () => {
    const objectRes = await POST(postRequest({ name: 'LCP' }));
    expect(objectRes.status).toBe(400);

    const badRequest = new Request('http://localhost/x', {
      method: 'POST',
      body: 'not-json',
    });
    const badRes = await POST(badRequest);
    expect(badRes.status).toBe(400);
  });

  it('drops unknown metric names, bad numbers and oversized batches', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const oversized = Array.from({ length: 30 }, (_, i) =>
      validMetric({ id: `m-${i}`, name: i === 0 ? 'EVIL' : 'CLS', value: 0.05 }),
    );
    oversized[1] = validMetric({ name: 'INP', value: Number.NaN });

    const res = await POST(postRequest(oversized));
    expect(res.status).toBe(202);
    await expect(res.json()).resolves.toEqual({ accepted: 23 });
    // First slice of 25 minus the two invalid entries; the 26th+ never read.
    const names = logSpy.mock.calls.map((call) => JSON.parse(call[0] as string).name);
    expect(names).not.toContain('EVIL');
    expect(names.every((name) => ['CLS', 'INP'].includes(name))).toBe(true);
  });

  it('substitutes safe defaults for out-of-range enum fields', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const res = await POST(
      postRequest([
        validMetric({ rating: 'amazing', navigationType: 'teleport', path: 123 }),
      ]),
    );
    expect(res.status).toBe(202);
    const line = JSON.parse(logSpy.mock.calls[0][0] as string);
    expect(line.rating).toBe('unrated');
    expect(line.navigationType).toBe('unknown');
    expect(line.path).toBe('/');
  });
});
