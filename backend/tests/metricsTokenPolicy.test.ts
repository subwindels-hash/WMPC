// /metrics scrape-token policy (no database needed).
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { evaluateMetricsToken } from '../src/routes/observability.routes.js';

const SECRET = 'metrics-secret-at-least-24-characters';

describe('evaluateMetricsToken policy', () => {
  it('no token configured: open in development and test', () => {
    expect(evaluateMetricsToken(undefined, undefined, 'development')).toBe(true);
    expect(evaluateMetricsToken(undefined, undefined, 'test')).toBe(true);
    expect(evaluateMetricsToken('Bearer anything', '', 'development')).toBe(true);
  });

  it('no token configured in production: fails closed for every request', () => {
    expect(evaluateMetricsToken(undefined, undefined, 'production')).toBe(false);
    expect(evaluateMetricsToken(`Bearer ${SECRET}`, undefined, 'production')).toBe(false);
    expect(evaluateMetricsToken('Bearer ', '', 'production')).toBe(false);
  });

  it('configured token: missing, empty, wrong-scheme, wrong, prefix and extended values are rejected', () => {
    expect(evaluateMetricsToken(undefined, SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken('', SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken('Bearer ', SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken(`Basic ${SECRET}`, SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken('Bearer wrong', SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken(`Bearer ${SECRET}x`, SECRET, 'production')).toBe(false);
    expect(evaluateMetricsToken(`Bearer ${SECRET.slice(0, -1)}`, SECRET, 'production')).toBe(false);
  });

  it('configured token: the exact value is accepted', () => {
    expect(evaluateMetricsToken(`Bearer ${SECRET}`, SECRET, 'production')).toBe(true);
  });
});

describe('GET /metrics over HTTP with a configured token', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    // Set the secret before the route module reads env (lazy, cached on first use).
    process.env.OBSERVABILITY_METRICS_TOKEN = SECRET;
    // env is parsed once and cached per module instance (setup files load it first),
    // so reset the registry to re-read the secret set above.
    vi.resetModules();
    const { observabilityRoutes } = await import('../src/routes/observability.routes.js');
    const app = express();
    app.use(observabilityRoutes);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((r) => server.once('listening', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    delete process.env.OBSERVABILITY_METRICS_TOKEN;
  });

  it.each([
    ['no authorization header', undefined],
    ['empty bearer value', 'Bearer '],
    ['wrong bearer value', 'Bearer wrong-token-value-here-xyz'],
    ['token with a suffix', `Bearer ${SECRET}x`],
    ['non-bearer scheme', `Basic ${SECRET}`],
  ])('rejects %s with 401 and does not echo the secret', async (_label, authorization) => {
    const res = await fetch(`${base}/metrics`, { headers: authorization ? { authorization } : {} });
    expect(res.status).toBe(401);
    const body = await res.text();
    expect(body).not.toContain(SECRET);
    expect(body).toContain('METRICS_UNAUTHORIZED');
  });

  it('accepts the exact token (not 401)', async () => {
    const res = await fetch(`${base}/metrics`, { headers: { authorization: `Bearer ${SECRET}` } });
    expect(res.status).not.toBe(401);
  }, 30_000);
});
