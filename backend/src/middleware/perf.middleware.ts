// ============================================================
// WMPC — request performance monitoring
//
// Records per-route latency so the team can find and trace slow endpoints
// without guessing, and exposes the numbers at GET /metrics in Prometheus
// format alongside the cache and database pool statistics.
//
// Design notes:
//   - Fixed-size ring buffer per route shape: bounded memory, no leak under
//     sustained traffic.
//   - Routes are normalised (`/api/v1/products/123` → `/api/v1/products/:id`)
//     so cardinality stays bounded and one hot endpoint cannot create thousands
//     of time series.
//   - No request bodies, no query strings with values, no tokens, no personal
//     data: only method, route shape, status and duration. A slow-request log
//     shows the route shape and timing, never the payload.
// ============================================================

import type { Request, Response, NextFunction } from 'express';

const WINDOW_SIZE = 512;
const SLOW_REQUEST_MS = Number(process.env.SLOW_REQUEST_THRESHOLD_MS) || 500;

interface RouteStat {
  method: string;
  route: string;
  durations: Float64Array;
  cursor: number;
  count: number;
  total: number;
  errors: number;
  slow: number;
}

const routes = new Map<string, RouteStat>();

/** Collapse identifiers so `/products/123` and `/products/456` share a series. */
export function normalizeRoute(path: string): string {
  return (
    path
      .split('?')[0]
      // numeric ids
      .replace(/\/\d+(?=\/|$)/g, '/:id')
      // uuid-ish and long opaque tokens
      .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '/:id')
      .replace(/\/[A-Za-z0-9_-]{16,}(?=\/|$)/g, '/:token')
  );
}

function statFor(method: string, route: string): RouteStat {
  const key = `${method} ${route}`;
  let stat = routes.get(key);
  if (!stat) {
    stat = {
      method,
      route,
      durations: new Float64Array(WINDOW_SIZE),
      cursor: 0,
      count: 0,
      total: 0,
      errors: 0,
      slow: 0,
    };
    routes.set(key, stat);
  }
  return stat;
}

function record(method: string, route: string, durationMs: number, statusCode: number): void {
  const stat = statFor(method, route);
  stat.durations[stat.cursor] = durationMs;
  stat.cursor = (stat.cursor + 1) % WINDOW_SIZE;
  if (stat.count < WINDOW_SIZE) stat.count += 1;
  stat.total += 1;
  if (statusCode >= 500) stat.errors += 1;
  if (durationMs >= SLOW_REQUEST_MS) stat.slow += 1;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

/** Middleware: times the request and records it against the route shape. */
export function requestMetrics(req: Request, res: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    // Use the framework's route pattern when available (Express sets req.route
    // once a handler matched), so parameterised routes group correctly.
    const pattern = (req as Request & { route?: { path?: string } }).route?.path;
    const route = pattern ? normalizeRoute(`${req.baseUrl}${pattern === '/' ? '' : pattern}`) : normalizeRoute(req.path);
    record(req.method, route, durationMs, res.statusCode);
    if (durationMs >= SLOW_REQUEST_MS) {
      // Structured, PII-free line for log-based alerting.
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'slow_request',
          method: req.method,
          route,
          status: res.statusCode,
          durationMs: Number(durationMs.toFixed(1)),
          requestId: req.headers['x-request-id'] ?? undefined,
        }),
      );
    }
  });
  next();
}

export interface RouteSnapshot {
  method: string;
  route: string;
  requests: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  errors: number;
  slow: number;
}

export function routeSnapshot(limit = 50): RouteSnapshot[] {
  return [...routes.values()]
    .map((stat) => {
      const values = Array.from(stat.durations.slice(0, stat.count)).sort((a, b) => a - b);
      return {
        method: stat.method,
        route: stat.route,
        requests: stat.total,
        p50: Number(percentile(values, 50).toFixed(1)),
        p95: Number(percentile(values, 95).toFixed(1)),
        p99: Number(percentile(values, 99).toFixed(1)),
        max: Number((values[values.length - 1] ?? 0).toFixed(1)),
        errors: stat.errors,
        slow: stat.slow,
      };
    })
    .sort((a, b) => b.p95 - a.p95)
    .slice(0, limit);
}

/** Prometheus exposition of route latency (seconds), errors and slow counts. */
export function prometheusRouteMetrics(): string {
  const lines: string[] = [
    '# HELP wmpc_http_request_duration_seconds HTTP request latency by route (recent window)',
    '# TYPE wmpc_http_request_duration_seconds summary',
    '# HELP wmpc_http_requests_total HTTP requests handled by route',
    '# TYPE wmpc_http_requests_total counter',
    '# HELP wmpc_http_responses_error_total 5xx responses by route',
    '# TYPE wmpc_http_responses_error_total counter',
    '# HELP wmpc_http_requests_slow_total Requests above SLOW_REQUEST_THRESHOLD_MS',
    '# TYPE wmpc_http_requests_slow_total counter',
  ];
  for (const snap of routeSnapshot(200)) {
    const labels = `method="${snap.method}",route="${snap.route}"`;
    lines.push(`wmpc_http_request_duration_seconds{${labels},quantile="0.5"} ${(snap.p50 / 1000).toFixed(4)}`);
    lines.push(`wmpc_http_request_duration_seconds{${labels},quantile="0.95"} ${(snap.p95 / 1000).toFixed(4)}`);
    lines.push(`wmpc_http_request_duration_seconds{${labels},quantile="0.99"} ${(snap.p99 / 1000).toFixed(4)}`);
    lines.push(`wmpc_http_requests_total{${labels}} ${snap.requests}`);
    lines.push(`wmpc_http_responses_error_total{${labels}} ${snap.errors}`);
    lines.push(`wmpc_http_requests_slow_total{${labels}} ${snap.slow}`);
  }
  return `${lines.join('\n')}\n`;
}

export function resetRequestMetrics(): void {
  routes.clear();
}
