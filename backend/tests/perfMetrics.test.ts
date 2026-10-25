// ============================================================
// perfMetrics — in-process request/DB performance registry
//
// Verifies bounded per-route latency rings with p50/p95/p99 snapshots,
// numeric-id route normalization (label cardinality control), slow-query
// capture without bind values, in-flight accounting and Prometheus
// exposition. No request bodies, headers or PII are ever recorded.
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import {
  normalizeRoute,
  recordRequest,
  recordDbQuery,
  dbQueryStarted,
  dbQueryFinished,
  getPerfSnapshot,
  prometheusPerfText,
  resetPerfMetrics,
  SLOW_QUERY_MS,
} from '../src/utils/perfMetrics.js';
import { resetCacheMetrics } from '../src/services/cache.service.js';

beforeEach(() => {
  resetPerfMetrics();
  resetCacheMetrics();
});

describe('normalizeRoute', () => {
  it('collapses numeric ids and long uuids but keeps static segments', () => {
    expect(normalizeRoute('GET', '/api/v1/products/9001')).toBe('GET /api/v1/products/:id');
    expect(normalizeRoute('GET', '/api/v1/products/9001/reviews')).toBe(
      'GET /api/v1/products/:id/reviews',
    );
    expect(
      normalizeRoute('GET', '/api/v1/orders/550e8400-e29b-41d4-a716-446655440000'),
    ).toBe('GET /api/v1/orders/:uuid');
    expect(normalizeRoute('GET', '/api/v1/products/categories')).toBe(
      'GET /api/v1/products/categories',
    );
  });
});

describe('request latency buckets', () => {
  it('aggregates samples into percentiles and counts errors', () => {
    for (let i = 1; i <= 20; i += 1) {
      recordRequest('GET', '/api/v1/search', i % 17 === 0 ? 500 : 200, i * 5);
    }
    const route = getPerfSnapshot().routes.find((r) => r.route === 'GET /api/v1/search');
    expect(route).toBeDefined();
    expect(route?.samples).toBe(20);
    expect(route?.errors).toBe(1);
    expect(route?.p50Ms).toBeGreaterThan(0);
    expect(route?.p95Ms).toBeGreaterThanOrEqual(route?.p50Ms ?? 0);
    expect(route?.p99Ms).toBeGreaterThanOrEqual(route?.p95Ms ?? 0);
    expect(route?.maxMs).toBe(100);
  });

  it('merges different numeric ids into one route label', () => {
    recordRequest('GET', '/api/v1/products/1', 200, 10);
    recordRequest('GET', '/api/v1/products/2', 200, 12);
    recordRequest('GET', '/api/v1/products/3', 200, 14);
    const routes = getPerfSnapshot().routes;
    expect(routes).toHaveLength(1);
    expect(routes[0].route).toBe('GET /api/v1/products/:id');
    expect(routes[0].samples).toBe(3);
  });
});

describe('database query metrics', () => {
  it('counts queries, errors and slow queries and tracks in-flight', () => {
    dbQueryStarted();
    dbQueryStarted();
    recordDbQuery(5, 'SELECT 1', true);
    recordDbQuery(SLOW_QUERY_MS + 25, 'SELECT * FROM products WHERE id = $1', true);
    recordDbQuery(3, 'SELECT bad', false);
    dbQueryFinished();
    dbQueryFinished();

    const dbm = getPerfSnapshot().database;
    expect(dbm.queries).toBe(3);
    expect(dbm.errors).toBe(1);
    expect(dbm.slowQueries).toBe(1);
    expect(dbm.inFlight).toBe(0);
    expect(dbm.avgQueryMs).toBeGreaterThan(0);
    // Slow sample retains statement shape (with placeholder, never a value).
    expect(dbm.topSlowQueries[0].sql).toContain('SELECT * FROM products');
    expect(dbm.topSlowQueries[0].sql).toContain('$1');
    expect(dbm.topSlowQueries[0].durationMs).toBe(SLOW_QUERY_MS + 25);
  });

  it('never lets in-flight go negative on mismatched finish calls', () => {
    dbQueryFinished();
    expect(getPerfSnapshot().database.inFlight).toBe(0);
  });
});

describe('prometheus exposition', () => {
  it('emits quantile gauges, counters and pool/cache lines with sanitized labels', () => {
    recordRequest('GET', '/api/v1/search', 200, 12);
    recordDbQuery(200, 'SELECT 1', true);
    const text = prometheusPerfText();
    expect(text).toContain('wmpc_http_route_latency_ms{route="GET /api/v1/search",quantile="0.95"}');
    expect(text).toContain('wmpc_db_queries_total 1');
    expect(text).toContain('wmpc_db_slow_queries_total 1');
    expect(text).toMatch(/wmpc_cache_operations_total\{result="hit"\}/);
    expect(text).toContain('# TYPE wmpc_pg_pool_connections gauge');
  });
});
