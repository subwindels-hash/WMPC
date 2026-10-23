// ============================================================
// WMPC — Prisma driver-adapter wiring (Prisma 6 / WASM query compiler)
//
// Prisma 6 with `engineType = "client"` uses the embedded WASM query compiler
// instead of a downloaded native libquery_engine binary. That makes a driver
// adapter MANDATORY: the WASM compiler builds SQL, and the adapter is what
// actually talks to PostgreSQL over a socket.
//
// ---- Connection pooling (performance fix, 2026-10-23) ----
// This module used to build a BRAND NEW `pg.Pool` for every
// `new PrismaClient(prismaClientOptions())` call. The backend has ~270 such
// call sites (one per service/controller module), so a single API process
// opened up to 270 independent pools — each holding its own connections.
// PostgreSQL's default `max_connections` is 100, so the platform could exhaust
// the server's connection slots before it served meaningful traffic, and every
// pool also paid its own TCP + TLS handshake per new connection.
//
// Pools are now memoised per connection string and shared by every client in
// the process (PrismaPg accepts a `pg.Pool` instance directly). One pool per
// process, sized from `DB_POOL_MAX`, is the correct shape for a Node service:
//   - no per-module connection storms,
//   - a bounded, observable number of connections,
//   - warm connections reused across requests.
// Tests and DR tooling that point at a different database still get their own
// pool, because the key is the connection string.
// ============================================================

import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Pool sizing. `DB_POOL_MAX` is the ceiling for ONE process; keep
 * (api replicas + worker replicas) × DB_POOL_MAX below the database's
 * max_connections, leaving headroom for migrations and admin sessions.
 * `DB_POOL_CONNECT_TIMEOUT_MS` bounds how long a request waits for a free
 * connection before failing fast instead of hanging.
 */
function poolSize(): number {
  const parsed = Number(process.env.DB_POOL_MAX);
  if (Number.isFinite(parsed) && parsed > 0) return Math.min(Math.floor(parsed), 100);
  return 10;
}

const pools = new Map<string, pg.Pool>();

/**
 * The process-wide pool for a connection string.
 *
 * `application_name` is set so `pg_stat_activity` shows which WMPC process owns
 * a connection — the first thing to check when the database reports
 * connection saturation.
 */
export function getSharedPool(connectionString?: string): pg.Pool {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set — the Prisma driver adapter needs a connection string. ' +
        'Prisma 6 with engineType="client" cannot fall back to an embedded engine.',
    );
  }
  const existing = pools.get(url);
  if (existing) return existing;

  const pool = new pg.Pool({
    connectionString: url,
    max: poolSize(),
    idleTimeoutMillis: Number(process.env.DB_POOL_IDLE_MS) || 30_000,
    connectionTimeoutMillis: Number(process.env.DB_POOL_CONNECT_TIMEOUT_MS) || 10_000,
    application_name: process.env.PROCESS_ROLE ? `wmpc-${process.env.PROCESS_ROLE}` : 'wmpc-api',
  });
  // A pool-level error (server restart, network blip) must not crash the
  // process: pg emits it here, in-flight queries reject normally, and the pool
  // replaces the dead connection on the next checkout.
  pool.on('error', (error) => {
    console.error('[db-pool] idle client error:', error.message);
  });

  pools.set(url, pool);
  return pool;
}

/** Reference to the shared adapter factory for a connection string. */
const adapters = new Map<string, PrismaPg>();

/**
 * Build the adapter for a connection string.
 *
 * Kept as a factory (not a module-level singleton) because tests and the DR
 * tooling legitimately point at different databases within one process, and a
 * shared adapter would silently bind them all to whichever URL loaded first.
 */
export function createPgAdapter(connectionString?: string): PrismaPg {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set — the Prisma driver adapter needs a connection string. ' +
        'Prisma 6 with engineType="client" cannot fall back to an embedded engine.',
    );
  }
  const existing = adapters.get(url);
  if (existing) return existing;
  const adapter = new PrismaPg(getSharedPool(url));
  adapters.set(url, adapter);
  return adapter;
}

/**
 * Standard constructor options for `new PrismaClient(...)`.
 *
 * Usage: `new PrismaClient(prismaClientOptions())`.
 */
export function prismaClientOptions(connectionString?: string) {
  return { adapter: createPgAdapter(connectionString) };
}

/** Diagnostics for /health and the metrics endpoint. */
export function poolStats(): Array<{ total: number; idle: number; waiting: number }> {
  return [...pools.values()].map((pool) => ({
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  }));
}

/** Graceful shutdown (worker/API drain). */
export async function closeAllPools(): Promise<void> {
  await Promise.all([...pools.values()].map((pool) => pool.end().catch(() => undefined)));
  pools.clear();
  adapters.clear();
}
