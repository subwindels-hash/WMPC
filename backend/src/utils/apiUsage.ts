// ============================================================
// Session 7 follow-up — API usage monitoring (Step 78)
// Lightweight in-memory rolling-window request counter. No DB writes on the
// hot path (a dedicated metrics store / Prometheus is the production target —
// Step 149 Observability). Pure helpers are exported (unit-tested).
// ============================================================

export interface ApiUsageBucket {
  method: string;
  route: string;
  statusClass: string; // 2xx | 4xx | 5xx
  count: number;
  totalLatencyMs: number;
}

const WINDOW_MS = 60 * 1000; // 1-minute rolling window
const buckets = new Map<string, ApiUsageBucket & { expiresAt: number }>();

function key(method: string, route: string, statusClass: string) {
  return `${method} ${route} ${statusClass}`;
}

export function statusClassOf(status: number): string {
  if (status >= 500) return '5xx';
  if (status >= 400) return '4xx';
  if (status >= 300) return '3xx';
  return '2xx';
}

/** Record a request. Pure side-effect on the module map (unit-tested indirectly via snapshot). */
export function recordApiUsage(method: string, route: string, status: number, latencyMs: number, now = Date.now()): void {
  const sc = statusClassOf(status);
  const k = key(method, route, sc);
  const existing = buckets.get(k);
  if (existing) {
    existing.count += 1;
    existing.totalLatencyMs += latencyMs;
    existing.expiresAt = now + WINDOW_MS;
  } else {
    buckets.set(k, { method, route, statusClass: sc, count: 1, totalLatencyMs: latencyMs, expiresAt: now + WINDOW_MS });
  }
}

/** Snapshot non-expired buckets, top-N by count. Pure (unit-tested). */
export function snapshotApiUsage(now = Date.now(), limit = 50): ApiUsageBucket[] {
  const live: ApiUsageBucket[] = [];
  for (const [k, b] of buckets) {
    if (b.expiresAt > now) {
      live.push({ method: b.method, route: b.route, statusClass: b.statusClass, count: b.count, totalLatencyMs: b.totalLatencyMs });
    } else {
      buckets.delete(k);
    }
  }
  return live.sort((a, b) => b.count - a.count).slice(0, limit);
}

/** Aggregate rollup: total requests + error rate over the live window. Pure (unit-tested). */
export function rollupApiUsage(snapshot: ApiUsageBucket[]): { totalRequests: number; errorRate: number; avgLatencyMs: number } {
  const totalRequests = snapshot.reduce((s, b) => s + b.count, 0);
  const errors = snapshot.filter((b) => b.statusClass === '4xx' || b.statusClass === '5xx').reduce((s, b) => s + b.count, 0);
  const totalLatency = snapshot.reduce((s, b) => s + b.totalLatencyMs, 0);
  return {
    totalRequests,
    errorRate: totalRequests > 0 ? Math.round((errors / totalRequests) * 10000) / 100 : 0,
    avgLatencyMs: totalRequests > 0 ? Math.round(totalLatency / totalRequests) : 0,
  };
}

// For tests: reset the in-memory map between runs.
export function _resetApiUsageForTests(): void {
  buckets.clear();
}
