import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { snapshotApiUsage, rollupApiUsage } from '../utils/apiUsage.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 16 Step 149 — Observability & Monitoring Platform
// Centralized logging, metrics, distributed tracing, service dependency maps, health checks, perf monitoring, error tracking, RUM, synthetic monitoring, infra/DB/queue/API monitoring. AIOps: anomaly detection, failure prediction, incident correlation, remediation suggestions, alert prioritization.
// ============================================================

export function ingestLog(service: string, level: string, message: string, metadata?: Record<string, unknown>, traceId?: string, spanId?: string) {
  const validLevels = ['INFO', 'WARN', 'ERROR', 'DEBUG'];
  if (!validLevels.includes(level)) level = 'INFO';
  return { service, level, message, metadata, trace_id: traceId, span_id: spanId, timestamp: new Date() };
}

export function aggregateMetrics(metrics: Array<{ value: number }>): { avg: number; min: number; max: number; count: number } {
  if (metrics.length === 0) return { avg: 0, min: 0, max: 0, count: 0 };
  const values = metrics.map(m => m.value);
  const sum = values.reduce((a, b) => a + b, 0);
  return { avg: Math.round((sum / values.length) * 100) / 100, min: Math.min(...values), max: Math.max(...values), count: values.length };
}

export function traceDuration(startedAt: Date, endedAt?: Date): number {
  const end = endedAt ?? new Date();
  return end.getTime() - startedAt.getTime();
}

export function buildDependencyMap(calls: Array<{ from: string; to: string; latency: number; error?: boolean }>): Array<{ from_service: string; to_service: string; call_count: number; avg_latency: number; error_rate: number }> {
  const map = new Map<string, { from: string; to: string; latencies: number[]; errors: number; count: number }>();
  for (const c of calls) {
    const key = `${c.from}->${c.to}`;
    const existing = map.get(key) ?? { from: c.from, to: c.to, latencies: [], errors: 0, count: 0 };
    existing.latencies.push(c.latency);
    if (c.error) existing.errors++;
    existing.count++;
    map.set(key, existing);
  }
  return Array.from(map.values()).map(v => ({
    from_service: v.from,
    to_service: v.to,
    call_count: v.count,
    avg_latency: Math.round(v.latencies.reduce((a, b) => a + b, 0) / v.latencies.length),
    error_rate: Math.round((v.errors / v.count) * 10000) / 100,
  }));
}

export function healthCheckStatus(latencyMs: number, errorRate: number): 'UP' | 'DEGRADED' | 'DOWN' {
  if (errorRate > 10 || latencyMs > 2000) return 'DOWN';
  if (errorRate > 2 || latencyMs > 500) return 'DEGRADED';
  return 'UP';
}

export function performanceP95(latencies: number[]): number {
  if (latencies.length === 0) return 0;
  const sorted = [...latencies].sort((a, b) => a - b);
  const idx = Math.ceil(sorted.length * 0.95) - 1;
  return sorted[idx] ?? 0;
}

export function groupErrors(errors: Array<{ message: string; type: string }>): Array<{ type: string; message: string; count: number }> {
  const map = new Map<string, { type: string; message: string; count: number }>();
  for (const e of errors) {
    const key = `${e.type}:${e.message}`;
    const existing = map.get(key) ?? { type: e.type, message: e.message, count: 0 };
    existing.count++;
    map.set(key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export function detectAnomaly(expected: number, actual: number, thresholdPct = 30): { isAnomaly: boolean; deviationPct: number; severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' } {
  if (expected === 0) return { isAnomaly: actual !== 0, deviationPct: actual === 0 ? 0 : 100, severity: actual > 0 ? 'MEDIUM' : 'LOW' };
  const deviation = Math.abs(actual - expected) / expected * 100;
  const isAnomaly = deviation >= thresholdPct;
  let severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  if (deviation >= 100) severity = 'CRITICAL';
  else if (deviation >= 50) severity = 'HIGH';
  else if (deviation >= 30) severity = 'MEDIUM';
  return { isAnomaly, deviationPct: Math.round(deviation * 100) / 100, severity };
}

export function correlateIncidents(incidents: Array<{ id: number; service: string; error: string; timestamp: Date }>): { correlationScore: number; rootCause?: string; remediation?: string } {
  if (incidents.length < 2) return { correlationScore: 0 };
  // Simple: if same service or error pattern close in time (<5 min), high correlation
  const timeDiffs = incidents.map((inc, i) => i === 0 ? 0 : inc.timestamp.getTime() - incidents[i - 1].timestamp.getTime());
  const avgDiff = timeDiffs.reduce((a, b) => a + b, 0) / Math.max(1, timeDiffs.length - 1);
  const sameService = new Set(incidents.map(i => i.service)).size === 1;
  const correlationScore = sameService && avgDiff < 5 * 60 * 1000 ? 90 : avgDiff < 10 * 60 * 1000 ? 60 : 20;
  const rootCause = sameService ? `Service ${incidents[0].service} appears to be root cause` : 'Multiple services affected, possible downstream dependency failure';
  const remediation = correlationScore > 80 ? 'Check recent deployments and rollback if needed' : 'Investigate service dependencies and error logs';
  return { correlationScore, rootCause, remediation };
}

export async function createLog(service: string, level: string, message: string, metadata?: Record<string, unknown>, traceId?: string, spanId?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.logEntry.create({ data: withTenantId({ service, level, message, metadata: metadata as any, trace_id: traceId, span_id: spanId }) });
  });}

export async function createMetric(service: string, metricName: string, value: number, labels?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.metricEntry.create({ data: withTenantId({ service, metric_name: metricName, value, labels: labels as any }) });
  });}

export async function createTrace(traceId: string, spanId: string, service: string, operation: string, durationMs: number, parentSpanId?: string, status = 'OK', tags?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.traceEntry.create({ data: withTenantId({ trace_id: traceId, span_id: spanId, parent_span_id: parentSpanId, service, operation, duration_ms: durationMs, status, tags: tags as any }) });
  });}

export async function recordHealth(service: string, endpoint: string, latencyMs: number, errorRate: number, details?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  const status = healthCheckStatus(latencyMs, errorRate);
  return prisma.healthCheck.upsert({ where: { service_endpoint: { service, endpoint } }, create: { service, endpoint, status, latency_ms: latencyMs, details: details as any }, update: { status, latency_ms: latencyMs, last_check_at: new Date(), details: details as any } });
  });}

export async function recordPerformance(endpoint: string, latencies: number[], rps: number, errorRate: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  const p50 = performanceP95(latencies.slice(0, Math.ceil(latencies.length * 0.5)));
  const p95 = performanceP95(latencies);
  const p99 = performanceP95(latencies.slice().sort((a, b) => b - a).slice(0, Math.ceil(latencies.length * 0.01)));
  const avg = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
  return prisma.performanceMetric.create({ data: withTenantId({ endpoint, p50, p95, p99, avg, rps, error_rate: errorRate }) });
  });}

export async function detectAndRecordAnomaly(metricName: string, expected: number, actual: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('observability.service'), async (dbtx) => {
  const prisma = dbtx;

  const detection = detectAnomaly(expected, actual);
  if (detection.isAnomaly) {
    return prisma.anomalyDetection.create({ data: withTenantId({ metric_name: metricName, expected_value: expected, actual_value: actual, deviation_pct: detection.deviationPct, severity: detection.severity }) });
  }
  return null;
  });}

export function observabilitySummary(now = Date.now()) {
  const snapshot = snapshotApiUsage(now, 100);
  const rollup = rollupApiUsage(snapshot);
  const heap = process.memoryUsage();
  return {
    status: rollup.errorRate > 5 || rollup.avgLatencyMs > 750 ? 'DEGRADED' : 'HEALTHY',
    requests: rollup.totalRequests,
    errorPercentage: rollup.errorRate,
    averageLatencyMs: rollup.avgLatencyMs,
    uptimeSeconds: Math.round(process.uptime()),
    heapUsedBytes: heap.heapUsed,
    routes: snapshot.slice(0, 10),
    generatedAt: new Date(now).toISOString(),
  };
}

/**
 * Prometheus scrape exposition (Session 7 seam — completed 2026-08-12).
 * Emits Prometheus text format from the EXISTING in-memory API usage monitor
 * plus process metrics. This is the endpoint the hosted Prometheus/Grafana
 * stack scrapes — no second metrics pipeline.
 */
export function prometheusMetricsText(now = Date.now()): string {
  const snapshot = snapshotApiUsage(now, 100);
  const rollup = rollupApiUsage(snapshot);
  const lines: string[] = [
    '# HELP wmpc_requests_total Total API requests observed (in-memory window).',
    '# TYPE wmpc_requests_total counter',
    `wmpc_requests_total ${rollup.totalRequests}`,
    '# HELP wmpc_error_rate Error percentage observed in the window (0-100).',
    '# TYPE wmpc_error_rate gauge',
    `wmpc_error_rate ${rollup.errorRate}`,
    '# HELP wmpc_avg_latency_ms Average request latency in the window.',
    '# TYPE wmpc_avg_latency_ms gauge',
    `wmpc_avg_latency_ms ${rollup.avgLatencyMs}`,
    '# HELP wmpc_route_requests_total Requests per normalized route bucket.',
    '# TYPE wmpc_route_requests_total counter',
  ];
  for (const bucket of snapshot.slice(0, 50)) {
    const label = bucket.route.replace(/"/g, '\\"').replace(/\n/g, '');
    lines.push(`wmpc_route_requests_total{route="${label}",method="${bucket.method}"} ${bucket.count}`);
  }
  lines.push(
    '# HELP wmpc_route_responses_total Responses by normalized route and status class.',
    '# TYPE wmpc_route_responses_total counter',
  );
  for (const bucket of snapshot.slice(0, 50)) {
    const label = bucket.route.replace(/"/g, '\\"').replace(/\n/g, '');
    const statusClass = (bucket as { statusClass?: string }).statusClass ?? 'unknown';
    lines.push(`wmpc_route_responses_total{route="${label}",method="${bucket.method}",status_class="${statusClass}"} ${bucket.count}`);
  }
  const heap = process.memoryUsage();
  lines.push(
    '# HELP wmpc_process_uptime_seconds Process uptime.',
    '# TYPE wmpc_process_uptime_seconds gauge',
    `wmpc_process_uptime_seconds ${Math.round(process.uptime())}`,
    '# HELP wmpc_process_heap_bytes Process heap usage.',
    '# TYPE wmpc_process_heap_bytes gauge',
    `wmpc_process_heap_bytes ${heap.heapUsed}`
  );
  return `${lines.join('\n')}\n`;
}
