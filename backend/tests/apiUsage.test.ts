import { describe, it, expect, beforeEach } from 'vitest';
import {
  statusClassOf,
  recordApiUsage,
  snapshotApiUsage,
  rollupApiUsage,
  _resetApiUsageForTests,
} from '../src/utils/apiUsage.js';

describe('api usage: status classification', () => {
  it('maps status codes to classes', () => {
    expect(statusClassOf(200)).toBe('2xx');
    expect(statusClassOf(301)).toBe('3xx');
    expect(statusClassOf(404)).toBe('4xx');
    expect(statusClassOf(500)).toBe('5xx');
  });
});

describe('api usage: recording + snapshot', () => {
  beforeEach(() => _resetApiUsageForTests());

  it('records and counts requests per method/route/status', () => {
    recordApiUsage('GET', '/api/v1/products', 200, 12);
    recordApiUsage('GET', '/api/v1/products', 200, 8);
    recordApiUsage('GET', '/api/v1/products', 404, 5);
    const snap = snapshotApiUsage();
    const ok = snap.find((s) => s.statusClass === '2xx')!;
    expect(ok.count).toBe(2);
    expect(ok.totalLatencyMs).toBe(20);
    const nf = snap.find((s) => s.statusClass === '4xx')!;
    expect(nf.count).toBe(1);
  });

  it('expiry drops stale buckets', () => {
    const now = Date.now();
    recordApiUsage('GET', '/x', 200, 5, now - 120_000); // older than the 60s window
    recordApiUsage('GET', '/y', 200, 5, now); // live
    const snap = snapshotApiUsage(now);
    expect(snap.find((s) => s.route === '/x')).toBeUndefined();
    expect(snap.find((s) => s.route === '/y')).toBeDefined();
  });

  it('rollup computes total, error rate, avg latency', () => {
    const snap = [
      { method: 'GET', route: '/a', statusClass: '2xx', count: 90, totalLatencyMs: 900 },
      { method: 'GET', route: '/b', statusClass: '4xx', count: 10, totalLatencyMs: 100 },
    ];
    const r = rollupApiUsage(snap);
    expect(r.totalRequests).toBe(100);
    expect(r.errorRate).toBe(10);
    expect(r.avgLatencyMs).toBe(10);
  });

  it('rollup handles empty snapshot', () => {
    const r = rollupApiUsage([]);
    expect(r.totalRequests).toBe(0);
    expect(r.errorRate).toBe(0);
    expect(r.avgLatencyMs).toBe(0);
  });
});
