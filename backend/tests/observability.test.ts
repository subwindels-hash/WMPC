import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { prometheusMetricsText } from '../src/services/observability.service.js';

vi.mock('../src/utils/apiUsage.js', () => ({
  snapshotApiUsage: () => [
    { route: '/products/:id', method: 'GET', count: 42, statusCounts: { 200: 40, 500: 2 } },
    { route: '/search', method: 'GET', count: 8, statusCounts: { 200: 8 } },
  ],
  rollupApiUsage: () => ({ totalRequests: 50, errorRate: 0.04, avgLatencyMs: 23.5 }),
}));

beforeEach(() => vi.clearAllMocks());

describe('observability — Prometheus scrape endpoint (Session 7 seam)', () => {
  it('emits valid Prometheus text exposition from the existing usage monitor', () => {
    const text = prometheusMetricsText();
    expect(text).toContain('# TYPE wmpc_requests_total counter');
    expect(text).toContain('wmpc_requests_total 50');
    expect(text).toContain('wmpc_error_rate 0.04');
    expect(text).toContain('wmpc_avg_latency_ms 23.5');
    expect(text).toContain('wmpc_route_requests_total{route="/products/:id",method="GET"} 42');
    expect(text).toContain('wmpc_process_uptime_seconds');
    expect(text).toContain('wmpc_process_heap_bytes');
  });

  it('escapes quotes and newlines in route labels', () => {
    vi.resetModules();
    vi.doMock('../src/utils/apiUsage.js', () => ({
      snapshotApiUsage: () => [{ route: 'bad"route\nx', method: 'POST', count: 1, statusCounts: {} }],
      rollupApiUsage: () => ({ totalRequests: 1, errorRate: 0, avgLatencyMs: 1 }),
    }));
    // Re-import with the fresh mock via dynamic import.
    return import('../src/services/observability.service.js').then((mod) => {
      const text = mod.prometheusMetricsText();
      expect(text).toContain('route="bad\\"routex"'); // quotes escaped, newlines stripped
    });
  });

  it('registers the public /metrics route on the observability mount', () => {
    const routes = fs.readFileSync(path.resolve(__dirname, '../src/routes/observability.routes.ts'), 'utf8');
    expect(routes).toContain("router.get('/metrics'");
    expect(routes).toContain('text/plain; version=0.0.4');
    const index = fs.readFileSync(path.resolve(__dirname, '../src/routes/index.ts'), 'utf8');
    expect(index).toContain("router.use('/observability', observabilityRoutes)");
  });
});
