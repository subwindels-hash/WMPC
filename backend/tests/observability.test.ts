import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { prometheusMetricsText } from '../src/services/observability.service.js';
import { metricsTokenValid } from '../src/routes/observability.routes.js';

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
    expect(text).toContain('wmpc_route_responses_total{route="/products/:id",method="GET",status_class="unknown"} 42');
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

  it('registers the optionally token-protected /metrics route', () => {
    const routes = fs.readFileSync(path.resolve(__dirname, '../src/routes/observability.routes.ts'), 'utf8');
    expect(routes).toContain("router.get('/metrics'");
    expect(routes).toContain('text/plain; version=0.0.4');
    expect(routes).toContain('metricsTokenValid');
    const index = fs.readFileSync(path.resolve(__dirname, '../src/routes/index.ts'), 'utf8');
    expect(index).toContain("router.use('/observability', observabilityRoutes)");
  });

  it('uses constant-time bearer-token validation when a scrape secret is configured', () => {
    const secret = 'metrics-secret-at-least-24-characters';
    // Explicit empty token = no scrape secret configured. Passing `undefined` would
    // fall back to OBSERVABILITY_METRICS_TOKEN from the environment and make the test
    // depend on whatever .env is loaded.
    expect(metricsTokenValid(undefined, '')).toBe(true);
    expect(metricsTokenValid(undefined, secret)).toBe(false);
    expect(metricsTokenValid('Bearer wrong', secret)).toBe(false);
    expect(metricsTokenValid(`Bearer ${secret}`, secret)).toBe(true);
  });
});

describe('production observability deployment', () => {
  it('validates Prometheus, Grafana, Alertmanager, exporters, dashboard and alert rules', () => {
    expect(() => execFileSync(process.execPath, ['scripts/validate-observability.mjs'], { cwd: path.resolve(__dirname, '..'), stdio: 'pipe' })).not.toThrow();
  });

  it('provisions at least ten dashboard panels and ten actionable alerts', () => {
    const root = path.resolve(__dirname, '../..');
    const dashboard = JSON.parse(fs.readFileSync(path.join(root, 'infra/observability/grafana/dashboards/wmpc-overview.json'), 'utf8'));
    const rules = fs.readFileSync(path.join(root, 'infra/observability/prometheus/rules/wmpc-alerts.yml'), 'utf8');
    expect(dashboard.panels.length).toBeGreaterThanOrEqual(10);
    expect((rules.match(/- alert:/g) ?? []).length).toBeGreaterThanOrEqual(10);
    for (const dependency of ['WmpcApiDown', 'WmpcPostgresDown', 'WmpcRedisDown', 'WmpcDiskSpaceLow']) expect(rules).toContain(dependency);
  });

  it('executes the isolated incident lifecycle and preserves evidence', () => {
    const output = path.join(os.tmpdir(), `wmpc-observability-drill-${process.pid}.json`);
    try {
      execFileSync(process.execPath, ['scripts/observability-incident-drill.mjs', `--output=${output}`], { cwd: path.resolve(__dirname, '..'), stdio: 'pipe' });
      const report = JSON.parse(fs.readFileSync(output, 'utf8'));
      expect(report.passed).toBe(true);
      expect(report.productionTrafficTouched).toBe(false);
      expect(report.stages.map((stage: { stage: string }) => stage.stage)).toEqual(['BASELINE', 'FAULT_INJECTION', 'DETECTION', 'ALERT', 'INVESTIGATION', 'RECOVERY', 'VERIFICATION']);
    } finally { fs.rmSync(output, { force: true }); }
  });
});
