// ============================================================
// WMPC — Prometheus exposition for cache + database pool health
//
// Kept separate from cache.service.ts so the cache module has no HTTP/metrics
// concerns, and separate from observability.routes.ts so it can be reused by
// the worker's private health listener.
// ============================================================

import { cacheMetrics } from './cache.service.js';
import { poolStats } from '../config/prismaAdapter.js';

/** Cache hit/miss counters and hit rate per namespace. */
export function prometheusCacheMetrics(): string {
  const snapshot = cacheMetrics();
  const lines: string[] = [
    '# HELP wmpc_cache_hits_total Cache hits by namespace',
    '# TYPE wmpc_cache_hits_total counter',
    '# HELP wmpc_cache_misses_total Cache misses by namespace',
    '# TYPE wmpc_cache_misses_total counter',
    '# HELP wmpc_cache_errors_total Cache operation errors by namespace',
    '# TYPE wmpc_cache_errors_total counter',
    '# HELP wmpc_cache_hit_rate Cache hit rate (0-1) by namespace',
    '# TYPE wmpc_cache_hit_rate gauge',
  ];
  for (const entry of snapshot.namespaces) {
    const labels = `namespace="${entry.namespace}"`;
    lines.push(`wmpc_cache_hits_total{${labels}} ${entry.hits}`);
    lines.push(`wmpc_cache_misses_total{${labels}} ${entry.misses}`);
    lines.push(`wmpc_cache_errors_total{${labels}} ${entry.errors}`);
    lines.push(`wmpc_cache_hit_rate{${labels}} ${entry.hitRate}`);
  }
  lines.push('# HELP wmpc_cache_driver 1 when the Redis driver is in use, 0 for in-process fallback');
  lines.push('# TYPE wmpc_cache_driver gauge');
  lines.push(`wmpc_cache_driver ${snapshot.driver === 'redis' ? 1 : 0}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Database connection-pool saturation. `waiting > 0` sustained means requests
 * are queuing for a connection: raise DB_POOL_MAX or reduce concurrent load.
 */
export function prometheusDatabasePoolMetrics(): string {
  const pools = poolStats();
  const lines: string[] = [
    '# HELP wmpc_db_pool_connections Database pool connections by state',
    '# TYPE wmpc_db_pool_connections gauge',
    '# HELP wmpc_db_pool_waiting Requests waiting for a pooled connection',
    '# TYPE wmpc_db_pool_waiting gauge',
  ];
  pools.forEach((pool, index) => {
    const labels = `pool="${index}"`;
    lines.push(`wmpc_db_pool_connections{${labels},state="total"} ${pool.total}`);
    lines.push(`wmpc_db_pool_connections{${labels},state="idle"} ${pool.idle}`);
    lines.push(`wmpc_db_pool_waiting{${labels}} ${pool.waiting}`);
  });
  return `${lines.join('\n')}\n`;
}
