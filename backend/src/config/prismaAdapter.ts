// ============================================================
// WMPC — Prisma driver-adapter wiring (Prisma 6 / WASM query compiler)
//
// Prisma 6 with `engineType = "client"` uses the embedded WASM query compiler
// instead of a downloaded native libquery_engine binary. That removes the
// binaries.prisma.sh dependency entirely — the reason 31 DB-gated suites
// (522 tests) could not run — but it makes a driver adapter MANDATORY:
// the WASM compiler builds SQL, and the adapter is what actually talks to
// PostgreSQL over a socket.
//
// This module centralises that wiring. There are ~270
// `new PrismaClient(prismaClientOptions())` call sites across src/ and tests/;
// rewriting each one to pass an adapter would be a large, regression-prone
// sweep for no behavioural gain. Instead every client is constructed through
// `prismaClientOptions()`, and the few hot paths import `basePrismaOptions`.
//
// CONNECTION POOLING (performance work, 2026-10):
// `pg.Pool` is now shared per connection string. Previously every adapter
// constructed its OWN pool (pg default max = 10 connections), so the ~270
// clients could legally open ~2,700 backend connections — far beyond
// Postgres' default max_connections (100) — with each pool keeping idle
// sockets open forever. All clients in a process point at the same
// DATABASE_URL, so they now share a single bounded pool; different URLs
// (tests/DR tooling) still get correctly isolated pools.
// ============================================================

import type { Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { env } from './env.js';

/**
 * Process-wide pool registry, keyed by connection string. Module state is
 * intentional: the pool must outlive any single PrismaClient and be reused
 * across all of them.
 */
const pools = new Map<string, pg.Pool>();

/**
 * Optional driver-level query observer (registered once at startup by
 * utils/perfMetrics via registerPoolQueryHook). Kept as an indirection so
 * this module has no dependency on the metrics layer.
 */
type PoolQueryHook = (durationMs: number, sql: string, success: boolean) => void;
let queryHook: PoolQueryHook | null = null;

export function registerPoolQueryHook(hook: PoolQueryHook | null): void {
  queryHook = hook;
}

const instrumentedClients = new WeakSet<pg.PoolClient>();

/** Wrap a client's query() once so every statement is timed at the driver. */
function instrumentClient(client: pg.PoolClient): pg.PoolClient {
  if (instrumentedClients.has(client)) return client;
  instrumentedClients.add(client);
  const originalQuery: (...args: any[]) => any = client.query.bind(client);
  // The pg client's query has several overloads; only the (text, params)
  // shape is used by Prisma. Wrap generically and extract the SQL text.
  const patchedQuery = function patchedQuery(this: pg.PoolClient, ...args: any[]): any {
    const started = performance.now();
    const sql = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: string })?.text ?? '';
    const done = (success: boolean) => {
      if (queryHook) {
        try {
          queryHook(performance.now() - started, sql, success);
        } catch {
          /* metrics must never break a query */
        }
      }
    };
    try {
      const result = originalQuery(...args);
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        return (result as Promise<unknown>).then(
          (value) => {
            done(true);
            return value;
          },
          (err) => {
            done(false);
            throw err;
          },
        );
      }
      done(true);
      return result;
    } catch (err) {
      done(false);
      throw err;
    }
  };
  client.query = patchedQuery as pg.PoolClient['query'];
  return client;
}

export interface PoolStats {
  connectionString: string;
  totalCount: number;
  idleCount: number;
  waitingCount: number;
}

function normalizeConnectionString(connectionString?: string): string {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set — the Prisma driver adapter needs a connection string. ' +
        'Prisma 6 with engineType="client" cannot fall back to an embedded engine.',
    );
  }
  return url;
}

/**
 * Return the shared pg pool for a connection string, creating it on first use.
 *
 * Pool sizing is process-wide:
 *  - max: hard cap on concurrent backend connections from this process.
 *  - idleTimeoutMillis: idle sockets are released instead of held forever,
 *    which matters for serverless/container restarts and bursty traffic.
 *  - connectionTimeoutMillis: a saturated pool fails fast with a queuing
 *    error instead of hanging a request indefinitely.
 */
export function getSharedPgPool(connectionString?: string): pg.Pool {
  const url = normalizeConnectionString(connectionString);
  const existing = pools.get(url);
  if (existing) return existing;

  const pool = new pg.Pool({
    connectionString: url,
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: env.DATABASE_POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DATABASE_POOL_CONNECTION_TIMEOUT_MS,
    allowExitOnIdle: false,
  });

  // A pool-level error with no listener would crash the process. Individual
  // query failures still reject their own promise; this only covers idle
  // client errors (e.g. the database restarting underneath an idle socket).
  pool.on('error', (err) => {
    console.error('[database] idle pg pool client error:', err.message);
  });

  // Driver-level timing for every statement, regardless of which of the
  // ~270 PrismaClients issued it. Both entry points pg's Pool exposes are
  // covered: pool.query() and pool.connect() → client.query().
  const originalConnect: (...args: any[]) => Promise<pg.PoolClient> = pool.connect.bind(pool);
  pool.connect = function patchedConnect(...args: any[]): any {
    const result = originalConnect(...args);
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      return (result as Promise<pg.PoolClient>).then((client) => instrumentClient(client));
    }
    return result;
  } as pg.Pool['connect'];

  const originalPoolQuery: (...args: any[]) => any = pool.query.bind(pool);
  pool.query = function patchedPoolQuery(this: pg.Pool, ...args: any[]): any {
    const started = performance.now();
    const sql = typeof args[0] === 'string' ? args[0] : (args[0] as { text?: string })?.text ?? '';
    const done = (success: boolean) => {
      if (queryHook) {
        try {
          queryHook(performance.now() - started, sql, success);
        } catch {
          /* metrics must never break a query */
        }
      }
    };
    try {
      const result = originalPoolQuery(...args);
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        return (result as Promise<unknown>).then(
          (value) => {
            done(true);
            return value;
          },
          (err) => {
            done(false);
            throw err;
          },
        );
      }
      done(true);
      return result;
    } catch (err) {
      done(false);
      throw err;
    }
  } as pg.Pool['query'];

  pools.set(url, pool);
  return pool;
}

/** Snapshot of every shared pool's occupancy (metrics/health endpoint). */
export function sharedPoolStats(): PoolStats[] {
  return [...pools.entries()].map(([connectionString, pool]) => ({
    connectionString: connectionString.replace(/\/\/([^:]+):[^@]+@/, '//$1:***@'),
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  }));
}

/** Test/DR helper: close all shared pools (never called on the request path). */
export async function closeSharedPgPools(): Promise<void> {
  const entries = [...pools.entries()];
  pools.clear();
  await Promise.all(entries.map(([, pool]) => pool.end().catch(() => undefined)));
}

/**
 * Build the adapter for a connection string.
 *
 * The pool is passed as an EXTERNAL pool: PrismaPg marks externally supplied
 * pools `disposeExternalPool = false`, so disposing one of the ~270 clients
 * never tears down the pool the other clients are still using.
 */
export function createPgAdapter(connectionString?: string): PrismaPg {
  return new PrismaPg(getSharedPgPool(connectionString));
}

/**
 * Standard constructor options for `new PrismaClient(...)`.
 *
 * Usage: `new PrismaClient(prismaClientOptions())`.
 */
export function prismaClientOptions(connectionString?: string): Prisma.PrismaClientOptions {
  return { adapter: createPgAdapter(connectionString) };
}
