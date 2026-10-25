// ============================================================
// WMPC — Lightweight in-process performance metrics
//
// Request latency histograms (p50/p95/p99 per route), database query
// timings, cache hit/miss counters and connection-pool occupancy. Everything
// stays in memory with bounded ring buffers so the hot path never allocates
// unbounded state. Output feeds the existing Prometheus scrape endpoint
// (/observability/metrics) and a JSON summary for dashboards.
//
// No request bodies, headers, tokens, payment data or PII are recorded —
// route labels are normalized and numeric ids are replaced with :id.
// ============================================================

import { getCacheMetrics } from '../services/cache.service.js';
import { sharedPoolStats } from '../config/prismaAdapter.js';

const MAX_SAMPLES_PER_BUCKET = 1000;
const TOP_SLOW_QUERIES = 10;

export interface RouteLatencyBucket {
  method: string;
  route: string;
  samples: number;
  errors: number;
  ring: number[]; // bounded, most recent latencies (ms)
  minMs: number;
  maxMs: number;
  totalMs: number;
}

export interface DbMetrics {
  queries: number;
  errors: number;
  totalMs: number;
  slowQueries: number;
  inFlight: number;
  topSlow: Array<{ sql: string; durationMs: number }>;
}

const routeBuckets = new Map<string, RouteLatencyBucket>();

const db: DbMetrics = {
  queries: 0,
  errors: 0,
  totalMs: 0,
  slowQueries: 0,
  inFlight: 0,
  topSlow: [],
};

/** Queries slower than this are counted (and a trimmed sample is retained). */
export const SLOW_QUERY_MS = 100;

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[idx] * 100) / 100;
}

/** Normalize a request path so ids do not explode the label cardinality. */
export function normalizeRoute(method: string, path: string): string {
  return `${method} ${path.replace(/\/\d+(?=\/|$)/g, '/:id').replace(/\/[0-9a-f-]{20,}(?=\/|$)/g, '/:uuid')}`;
}

export function recordRequest(method: string, route: string, status: number, durationMs: number): void {
  const key = normalizeRoute(method, route);
  let bucket = routeBuckets.get(key);
  if (!bucket) {
    bucket = { method, route: key, samples: 0, errors: 0, ring: [], minMs: Infinity, maxMs: 0, totalMs: 0 };
    routeBuckets.set(key, bucket);
  }
  bucket.samples += 1;
  if (status >= 400) bucket.errors += 1;
  bucket.totalMs += durationMs;
  bucket.minMs = Math.min(bucket.minMs, durationMs);
  bucket.maxMs = Math.max(bucket.maxMs, durationMs);
  bucket.ring.push(durationMs);
  if (bucket.ring.length > MAX_SAMPLES_PER_BUCKET) bucket.ring.shift();
}

function shortenSql(sql: string): string {
  // Collapse whitespace and trim — keep the statement shape, never bind values.
  return sql.replace(/\s+/g, ' ').trim().slice(0, 180);
}

export function recordDbQuery(durationMs: number, sql: string, success: boolean): void {
  db.queries += 1;
  db.totalMs += durationMs;
  if (!success) db.errors += 1;
  if (durationMs >= SLOW_QUERY_MS) {
    db.slowQueries += 1;
    db.topSlow.push({ sql: shortenSql(sql), durationMs: Math.round(durationMs * 100) / 100 });
    db.topSlow.sort((a, b) => b.durationMs - a.durationMs);
    if (db.topSlow.length > TOP_SLOW_QUERIES) db.topSlow.length = TOP_SLOW_QUERIES;
  }
}

export function dbQueryStarted(): void {
  db.inFlight += 1;
}

export function dbQueryFinished(): void {
  db.inFlight = Math.max(0, db.inFlight - 1);
}

export interface RouteSnapshot {
  route: string;
  samples: number;
  errors: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  avgMs: number;
  maxMs: number;
}

export function getPerfSnapshot() {
  const routes: RouteSnapshot[] = [];
  for (const bucket of routeBuckets.values()) {
    const sorted = [...bucket.ring].sort((a, b) => a - b);
    routes.push({
      route: bucket.route,
      samples: bucket.samples,
      errors: bucket.errors,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      p99Ms: percentile(sorted, 99),
      avgMs: Math.round((bucket.totalMs / Math.max(1, bucket.samples)) * 100) / 100,
      maxMs: Math.round(bucket.maxMs * 100) / 100,
    });
  }
  routes.sort((a, b) => b.p95Ms - a.p95Ms);
  return {
    routes,
    database: {
      queries: db.queries,
      errors: db.errors,
      slowQueries: db.slowQueries,
      inFlight: db.inFlight,
      avgQueryMs: Math.round((db.totalMs / Math.max(1, db.queries)) * 100) / 100,
      topSlowQueries: [...db.topSlow],
    },
    cache: getCacheMetrics(),
    pools: sharedPoolStats(),
  };
}

/** Prometheus text exposition for the platform performance metrics. */
export function prometheusPerfText(): string {
  const snapshot = getPerfSnapshot();
  const lines: string[] = [
    '# HELP wmpc_http_route_latency_ms Request latency percentiles per normalized route.',
    '# TYPE wmpc_http_route_latency_ms gauge',
  ];
  for (const route of snapshot.routes) {
    const label = route.route.replace(/"/g, '\\"');
    for (const [quantile, value] of [['0.5', route.p50Ms], ['0.95', route.p95Ms], ['0.99', route.p99Ms]] as const) {
      lines.push(`wmpc_http_route_latency_ms{route="${label}",quantile="${quantile}"} ${value}`);
    }
    lines.push(`wmpc_http_route_requests_total{route="${label}"} ${route.samples}`);
    lines.push(`wmpc_http_route_errors_total{route="${label}"} ${route.errors}`);
  }
  lines.push(
    '# HELP wmpc_db_queries_total Database statements executed by the shared pool.',
    '# TYPE wmpc_db_queries_total counter',
    `wmpc_db_queries_total ${snapshot.database.queries}`,
    '# HELP wmpc_db_query_errors_total Database statement failures.',
    '# TYPE wmpc_db_query_errors_total counter',
    `wmpc_db_query_errors_total ${snapshot.database.errors}`,
    '# HELP wmpc_db_slow_queries_total Statements at or above the slow-query threshold.',
    '# TYPE wmpc_db_slow_queries_total counter',
    `wmpc_db_slow_queries_total ${snapshot.database.slowQueries}`,
    '# HELP wmpc_db_in_flight Database statements currently executing.',
    '# TYPE wmpc_db_in_flight gauge',
    `wmpc_db_in_flight ${snapshot.database.inFlight}`,
    '# HELP wmpc_db_avg_query_ms Average database statement latency.',
    '# TYPE wmpc_db_avg_query_ms gauge',
    `wmpc_db_avg_query_ms ${snapshot.database.avgQueryMs}`,
    '# HELP wmpc_cache_operations_total Cache hits/misses/errors by result.',
    '# TYPE wmpc_cache_operations_total counter',
    `wmpc_cache_operations_total{result="hit"} ${snapshot.cache.hits}`,
    `wmpc_cache_operations_total{result="miss"} ${snapshot.cache.misses}`,
    `wmpc_cache_operations_total{result="error"} ${snapshot.cache.errors}`,
    `wmpc_cache_operations_total{result="single_flight_joined"} ${snapshot.cache.singleFlightJoined}`,
    '# HELP wmpc_cache_entries Size of the in-process fallback cache.',
    '# TYPE wmpc_cache_entries gauge',
    `wmpc_cache_entries ${snapshot.cache.memoryEntries}`,
    '# HELP wmpc_pg_pool_connections pg pool occupancy per database.',
    '# TYPE wmpc_pg_pool_connections gauge',
  );
  for (const pool of snapshot.pools) {
    lines.push(`wmpc_pg_pool_connections{db="${pool.connectionString}",state="total"} ${pool.totalCount}`);
    lines.push(`wmpc_pg_pool_connections{db="${pool.connectionString}",state="idle"} ${pool.idleCount}`);
    lines.push(`wmpc_pg_pool_connections{db="${pool.connectionString}",state="waiting"} ${pool.waitingCount}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Test helper. */
export function resetPerfMetrics(): void {
  routeBuckets.clear();
  db.queries = 0;
  db.errors = 0;
  db.totalMs = 0;
  db.slowQueries = 0;
  db.inFlight = 0;
  db.topSlow = [];
}
