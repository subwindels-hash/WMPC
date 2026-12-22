import { describe, it, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';

/**
 * WMPC DB-integration suites are gated behind WMPC_RUN_DB_TESTS=1.
 *
 * Offline they are SKIPPED (not faked); with a real DATABASE_URL and a working
 * Prisma query engine they run for real:
 *
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
 *
 * ---------------------------------------------------------------------------
 * Status (updated 2026-08-15 — tenant-context test harness)
 *
 * The legacy DB suites were written before tenant isolation (RLS) existed and
 * created rows without establishing tenant context, so PostgreSQL correctly
 * rejected the writes ("new row violates row-level security policy").
 *
 * This module now ships the harness that fixes that WITHOUT weakening RLS:
 *
 *  - `itDb` / `beforeAllDb` / `afterAllDb` execute their callbacks inside
 *    `runWithTenantContext(TEST_TENANT_CONTEXT)`, so every service call they
 *    make picks up a real tenant via `getServiceContext()` and
 *    `withTenantId()` stamps `tenant_id` on creates — exactly like a real
 *    HTTP request does.
 *  - `tenantPrisma()` returns a PrismaClient proxy whose model operations run
 *    inside a GUC-scoped transaction (`SET LOCAL ROLE "wmpc_runtime"` +
 *    `app.tenant_id` etc.), so suites' direct fixture/cleanup/assert calls
 *    are RLS-visible too. It defaults to the SUPER_ADMIN cleanup context so
 *    beforeAll/afterAll can clear legacy rows (any tenant, including NULL).
 *  - `TEST_TENANT_CONTEXT` is a NON-super context on purpose: a service that
 *    forgets to stamp `tenant_id` will fail the test against real RLS, which
 *    is the regression signal these suites exist to produce.
 *
 * RLS itself is untouched. No policy, no GUC default, no FORCE setting was
 * relaxed to make suites pass.
 */

export const DB_TESTS_ENABLED = process.env.WMPC_RUN_DB_TESTS === '1';

const pgForLock = createRequire(import.meta.url)('pg') as typeof import('pg');

/**
 * Cross-process mutex serializing ALL DB suites against the one shared
 * database. Vitest's forks pool runs test files in parallel workers, and
 * the suites were authored against a private seeded engine: many wipe
 * whole tables (`giftCard.deleteMany({})`, `user.deleteMany({})`, …) or
 * mutate global singletons (the payout funding ledger / policy row) in
 * setup and cleanup. Running two such suites concurrently lets one
 * suite's wipe land mid-scenario in another — observed as phantom
 * NOT_FOUND / ALREADY_REVERSED mismatches, vanished fixture users, and
 * pool-balance drift that no single suite can reproduce alone.
 * `describeDb` therefore acquires this lock around every suite (see the
 * wrapper below); `acquireDbSuiteLock` remains available for suites that
 * need an explicit extra hold and is reference-counted, so nested or
 * additional acquires are harmless no-ops beyond the count. The lock is
 * a session-level pg_advisory_lock on a dedicated client: if a worker
 * dies while holding it, PostgreSQL releases it with the session.
 * Waiting uses pg_try_advisory_lock polling with a loud deadline instead
 * of one unbounded blocking query.
 */
const SUITE_LOCK_WAIT_MS = 25 * 60_000;
const SUITE_LOCK_POLL_MS = 250;
const SUITE_LOCK_HOOK_TIMEOUT_MS = 30 * 60_000;

let suiteLockDepth = 0;
let suiteLockClient: pgForLock.Client | null = null;
let suiteLockChain: Promise<void> = Promise.resolve();
let describeDbActiveDepth = 0;

function enqueueSuiteLockOp<T>(op: () => Promise<T>): Promise<T> {
  const run = suiteLockChain.then(op, op);
  suiteLockChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function acquireSessionAdvisoryLock(): Promise<void> {
  const client = new pgForLock.Client(process.env.DATABASE_URL);
  await client.connect();
  const deadline = Date.now() + SUITE_LOCK_WAIT_MS;
  for (;;) {
    const res = await client.query(
      `SELECT pg_try_advisory_lock(hashtext('wmpc-db-suite-serial'), 1) AS locked`,
    );
    if (res.rows[0]?.locked) {
      suiteLockClient = client;
      return;
    }
    if (Date.now() >= deadline) {
      await client.end().catch(() => undefined);
      throw new Error(
        `Timed out after ${SUITE_LOCK_WAIT_MS}ms waiting for the shared DB suite lock ` +
          `(wmpc-db-suite-serial); another DB suite appears wedged while holding it.`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, SUITE_LOCK_POLL_MS));
  }
}

async function releaseSessionAdvisoryLock(): Promise<void> {
  const client = suiteLockClient;
  suiteLockClient = null;
  if (!client) return;
  try {
    await client.query(`SELECT pg_advisory_unlock(hashtext('wmpc-db-suite-serial'), 1)`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** Reference-counted acquire of the shared DB-suite lock. Pair every acquire with its release. */
export async function acquireDbSuiteLock(): Promise<() => Promise<void>> {
  return enqueueSuiteLockOp(async () => {
    suiteLockDepth += 1;
    if (suiteLockDepth === 1) {
      try {
        await acquireSessionAdvisoryLock();
      } catch (error) {
        suiteLockDepth = 0;
        throw error;
      }
    }
    let released = false;
    return async () => {
      if (released) return;
      released = true;
      await enqueueSuiteLockOp(async () => {
        suiteLockDepth = Math.max(0, suiteLockDepth - 1);
        if (suiteLockDepth === 0) await releaseSessionAdvisoryLock();
      });
    };
  });
}

async function forceReleaseSuiteLock(): Promise<void> {
  await enqueueSuiteLockOp(async () => {
    if (suiteLockDepth === 0) return;
    console.warn(
      `[dbGate] force-releasing DB suite lock: ${suiteLockDepth} unpaired acquire(s) leaked by a suite`,
    );
    suiteLockDepth = 0;
    await releaseSessionAdvisoryLock();
  });
}

/** Non-super tenant context — exercises real tenant attribution end-to-end. */
export const TEST_TENANT_CONTEXT: RequestContext = {
  tenantId: 1,
  userId: 1,
  platformRole: 'CUSTOMER',
  tenantRole: 'CUSTOMER',
  serviceIdentity: 'vitest.db-suite',
  requestId: 'test-tenant',
};

/** SUPER_ADMIN context for suite-level fixture management (sees/clears all rows). */
export const TEST_SUPER_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'vitest.db-cleanup',
  requestId: 'test-super',
};

/**
 * Run a callback inside the ambient tenant context (AsyncLocalStorage).
 * Services called within the callback resolve their context from the ambient
 * store via `getServiceContext()`, matching the HTTP-request behaviour.
 */
export function runInTenant<T>(
  fn: () => T | Promise<T>,
  ctx: RequestContext = TEST_TENANT_CONTEXT,
): T | Promise<T> {
  return runWithTenantContext(ctx, fn);
}

/**
 * `describe`, skipped unless WMPC_RUN_DB_TESTS=1. When enabled, the suite
 * holds the shared DB-suite lock for its whole lifetime: acquired in a
 * `beforeAll` registered before any suite hook (so it precedes suite
 * setup) and released in an `afterAll` registered first — Vitest runs
 * `afterAll` hooks LIFO, so the release lands after every suite cleanup.
 * If an explicit in-suite acquire was never paired, the outermost
 * describeDb reclaims the lock loudly instead of wedging later suites.
 */
export const describeDb: typeof describe = DB_TESTS_ENABLED
  ? ((name: string, fn: () => void) => {
      describe(name, () => {
        let releaseSuiteLock: (() => Promise<void>) | undefined;
        beforeAll(async () => {
          describeDbActiveDepth += 1;
          releaseSuiteLock = await acquireDbSuiteLock();
        }, SUITE_LOCK_HOOK_TIMEOUT_MS);
        afterAll(async () => {
          await releaseSuiteLock?.();
          releaseSuiteLock = undefined;
          describeDbActiveDepth -= 1;
          if (describeDbActiveDepth === 0 && suiteLockDepth > 0) {
            await forceReleaseSuiteLock();
          }
        }, SUITE_LOCK_HOOK_TIMEOUT_MS);
        fn();
      });
    }) as typeof describe
  : describe.skip;

/** `it` that runs its body inside `runInTenant(TEST_TENANT_CONTEXT)`. */
export function itDb(name: string, fn: () => void | Promise<void>, timeout?: number) {
  return it(name, () => runInTenant(fn as () => void | Promise<void>), timeout);
}

// ---------------------------------------------------------------------------
// Parent-row fixtures for FK targets.
//
// The legacy DB suites were authored against a pre-seeded engine and reference
// parent rows by id (apiId: 1/42, appId: 1/2/42, modelId: 1/999,
// assessmentId: 1/42). Real PostgreSQL enforces those foreign keys, so the
// harness upserts the minimal parent rows the suites' FKs require. Idempotent
// (ON CONFLICT DO NOTHING); tenant-attributed to tenant 1 so tenant-scoped
// reads in tests can see them. RLS is NOT weakened — the inserts run under the
// SUPER_ADMIN cleanup context exactly like platform fixture seeding.
// ---------------------------------------------------------------------------
/**
 * Fixture seed/teardown on the DB OWNER connection with a local SUPER_ADMIN
 * GUC and NO role switch — for tables the runtime role may never write.
 *
 * (Removed: audit_logs cleanup. audit_logs is append-only at the database
 * level — the wmpc_audit_logs_guard trigger raises on DELETE for every role,
 * including the owner, and the immutability migration REVOKEs DELETE from
 * PUBLIC and wmpc_runtime. Suites must assert against the append-only trail
 * (existence or baseline deltas), never clear it.)
 */

/** Tables whose SERIAL sequences must be advanced past fixture-inserted explicit ids. */
const SEQUENCE_SYNC_TABLES = [
  'tenants',
  'roles',
  'users',
  'api_gateways',
  'certification_programs',
  'assessments',
  'app_store_apps',
  'ai_models',
] as const;

export async function ensureParentFixtures(): Promise<void> {
  const maxima = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const statements = [
      // Core tenants & standard roles — required by RLS/identity/commerce suites
      `INSERT INTO tenants (id, name, slug, plan, status, settings, created_at, updated_at)
         VALUES (1, 'Tenant Alpha', 'alpha', 'PRO', 'ACTIVE', '{}', NOW(), NOW()),
                (2, 'Tenant Beta', 'beta', 'PRO', 'ACTIVE', '{}', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO roles (id, name, created_at, updated_at)
         VALUES (9001, 'CUSTOMER', NOW(), NOW()),
                (9002, 'VENDOR', NOW(), NOW()),
                (9003, 'ADMIN', NOW(), NOW()),
                (9004, 'SUPER_ADMIN', NOW(), NOW())
         ON CONFLICT (name) DO NOTHING`,
      `INSERT INTO users (id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
         VALUES (1, 'alpha@example.com', 'x', 'Alpha', 'User', (SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1), 'ACTIVE', true, false, NOW(), NOW(), 1),
                (2, 'beta@example.com', 'x', 'Beta', 'User', (SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1), 'ACTIVE', true, false, NOW(), NOW(), 2)
         ON CONFLICT (id) DO NOTHING`,
      // api_gateways — FK target of api_lifecycles / api_marketplaces / api_monetizations
      `INSERT INTO api_gateways (id, tenant_id, name, endpoint, target_service, created_at)
         VALUES (1, 1, 'fixture-gateway-1', 'http://fixture.local/1', 'fixture-svc', NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO api_gateways (id, tenant_id, name, endpoint, target_service, created_at)
         VALUES (42, 1, 'fixture-gateway-42', 'http://fixture.local/42', 'fixture-svc', NOW())
         ON CONFLICT (id) DO NOTHING`,
      // certification_programs — parent of assessments
      `INSERT INTO certification_programs (id, tenant_id, name, created_at, updated_at)
         VALUES (1, 1, 'fixture-program-1', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO certification_programs (id, tenant_id, name, created_at, updated_at)
         VALUES (42, 1, 'fixture-program-42', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      // assessments — FK target of assessment_results
      `INSERT INTO assessments (id, tenant_id, program_id, title, created_at)
         VALUES (1, 1, 1, 'fixture-assessment-1', NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO assessments (id, tenant_id, program_id, title, created_at)
         VALUES (42, 1, 1, 'fixture-assessment-42', NOW())
         ON CONFLICT (id) DO NOTHING`,
      // app_store_apps — FK target of app_permissions / app_reviews / app_store_versions
      `INSERT INTO app_store_apps (id, tenant_id, name, slug, developer, created_at, updated_at)
         VALUES (1, 1, 'Fixture App 1', 'fixture-app-1', 'fixtures', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO app_store_apps (id, tenant_id, name, slug, developer, created_at, updated_at)
         VALUES (2, 1, 'Fixture App 2', 'fixture-app-2', 'fixtures', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO app_store_apps (id, tenant_id, name, slug, developer, created_at, updated_at)
         VALUES (42, 1, 'Fixture App 42', 'fixture-app-42', 'fixtures', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO app_store_apps (id, tenant_id, name, slug, developer, created_at, updated_at)
         VALUES (100, 1, 'Fixture App 100', 'fixture-app-100', 'fixtures', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO app_store_apps (id, tenant_id, name, slug, developer, created_at, updated_at)
         VALUES (200, 1, 'Fixture App 200', 'fixture-app-200', 'fixtures', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      // ai_models — FK target of ai_audit_logs / ai_model_versions
      `INSERT INTO ai_models (id, tenant_id, name, model_type, created_at, updated_at)
         VALUES (1, 1, 'fixture-model-1', 'LLM', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
      `INSERT INTO ai_models (id, tenant_id, name, model_type, created_at, updated_at)
         VALUES (999, 1, 'fixture-model-999', 'LLM', NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
    ];
    for (const sql of statements) {
      await q(sql);
    }
    // Read the maxima INSIDE the fixture transaction. The admin client used for
    // setval runs without a tenant context, so under FORCE RLS its MAX(id) sees
    // no rows and would reset the sequence to 1 (causing id collisions).
    const queryTx = (tx as unknown as { $queryRawUnsafe: (sql: string) => Promise<Array<{ m: bigint | number | null }>> }).$queryRawUnsafe.bind(tx);
    const result: Record<string, number> = {};
    for (const table of SEQUENCE_SYNC_TABLES) {
      const rows = await queryTx(`SELECT COALESCE(MAX(id), 1) AS m FROM ${table}`);
      result[table] = Number(rows[0]?.m ?? 1);
    }
    return result;
  });
  // SERIAL-sequence guard: the fixtures above insert EXPLICIT ids and PostgreSQL
  // does NOT advance a SERIAL sequence for explicit-id inserts. setval runs via
  // the owner connection AFTER the RLS-scoped insert commits, so wmpc_runtime
  // never holds sequence UPDATE/setval privileges. Only advance when the live
  // sequence is actually behind `maxima[table]`, so concurrent workers never
  // call setval backwards past another worker's uncommitted nextval().
  const adminClient = new PrismaClient(prismaClientOptions());
  try {
    await adminClient.$transaction(async (atx) => {
      await atx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext('wmpc_ensure_parent_fixtures_seq'))`);
      for (const table of SEQUENCE_SYNC_TABLES) {
        await atx.$queryRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('${table}','id'), $1::bigint)
           WHERE COALESCE((SELECT last_value FROM pg_sequences
             WHERE schemaname || '.' || sequencename = pg_get_serial_sequence('${table}','id')), 0) < $1::bigint`,
          maxima[table],
        );
      }
    });
  } finally {
    await adminClient.$disconnect();
  }
}

/**
 * Advance a SERIAL sequence past fixture-inserted explicit ids.
 *
 * The runtime role must never hold setval: securityAndDisasterRecoverySession5 asserts
 * that it is denied (production grants only USAGE, SELECT on sequences). A test that
 * calls setval through the tenant transaction therefore fails with 42501. This helper runs
 * the setval on the owner connection. The table maximum is read in the super context,
 * because FORCE RLS hides other tenants' rows otherwise. Only advances when behind.
 */
export async function advanceFixtureSequence(table: string, atLeast: number | bigint = 1): Promise<void> {
  if (!/^[a-z_]+$/.test(table)) throw new Error(`advanceFixtureSequence: unsafe table name ${table}`);
  const max = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const rows = await (tx as unknown as { $queryRawUnsafe: (sql: string) => Promise<Array<{ m: bigint | number | null }>> })
      .$queryRawUnsafe(`SELECT COALESCE(MAX(id), 1) AS m FROM ${table}`);
    return rows[0]?.m ?? 1;
  });
  const target = BigInt(max) > BigInt(atLeast) ? BigInt(max) : BigInt(atLeast);
  const adminClient = new PrismaClient(prismaClientOptions());
  try {
    await adminClient.$transaction(async (atx) => {
      await atx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext('wmpc_ensure_parent_fixtures_seq'))`);
      await atx.$queryRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('${table}','id'), $1::bigint)
         WHERE COALESCE((SELECT last_value FROM pg_sequences
           WHERE schemaname || '.' || sequencename = pg_get_serial_sequence('${table}','id')), 0) < $1::bigint`,
        target,
      );
    });
  } finally {
    await adminClient.$disconnect();
  }
}

/** `beforeAll` that seeds FK parent fixtures, then runs its body inside the ambient tenant context. */
export function beforeAllDb(fn: () => void | Promise<void>, timeout?: number) {
  return beforeAll(async () => {
    await ensureParentFixtures();
    await runInTenant(fn as () => void | Promise<void>);
  }, timeout);
}

// Monotonic unique suffix for test data. `Date.now()` alone collides when a
// suite creates several rows within the same millisecond (unique columns),
// and the WASM query engine is fast enough for that to happen constantly.
// `process.pid` adds worker entropy: vitest's forks pool runs suites in
// parallel workers, and two workers in the same millisecond would otherwise
// generate identical suffixes across tables.
let uniqueCounter = 0;
export function uniq(): string {
  uniqueCounter += 1;
  return `${process.pid}-${Date.now()}-${uniqueCounter}`;
}

/**
 * A unique handle for fixtures that must fit a bounded column (usernames are
 * 3–20 chars and must start with a letter — see validateUsername()).
 *
 * The obvious way to build one from `uniq()` is to strip the separators and take
 * the FIRST digits, then slice to the column width. That silently throws away
 * the counter and all but the top digits of the millisecond timestamp: `uniq()`
 * is `${pid}-${ms}-${counter}`, so for a 3-char prefix and an 18-char budget the
 * surviving digits are the pid plus the first 10 of 13 timestamp digits, which
 * only change once a second. Every fixture created in the same second then got
 * the SAME value and the second insert died on a unique index
 * (`users_username_key`) — which is how the Session-40 payout-protection and
 * security-identity suites failed on a clean database. A longer prefix is worse:
 * `renamed` left only the top 6 timestamp digits, stable for hours.
 *
 * So the counter goes FIRST, where no slice can remove it, then the low-order
 * timestamp digits, then a slice of the pid to keep the cross-worker entropy the
 * comment on `uniq()` is there for. `superAdminConfigurationDb.test.ts` already
 * took the tail for the same reason; this makes that the shared, explained rule.
 */
export function uniqueHandle(prefix: string, max = 18): string {
  const [pid = '', ms = '', counter = ''] = uniq().split('-');
  const budget = Math.max(0, max - prefix.length);
  const body = `${counter}${ms.slice(-8)}${pid.slice(-3)}`.slice(0, budget);
  return `${prefix}${body}`;
}

/**
 * Start the notification worker for a suite that asserts on DELIVERED
 * notifications, and return its stop function for afterAll.
 *
 * `notify()` only enqueues: a BullMQ worker is what writes the Notification row.
 * A suite that asserts an owner, vendor or finance admin "was told" therefore
 * needs a worker in its own process — without one the row never appears and the
 * assertion reads like a product bug while the product is fine. This is how the
 * Session-38/40 payout suites failed on a clean database with Redis up: they
 * polled for 30s (vendorPayoutTestKit.financeNotifications) for a row no worker
 * was ever going to write.
 *
 * The queue is drained first on purpose. Unrelated suites call notify() without
 * a worker, so their jobs sit in the queue; a worker started here would process
 * them and inflate this suite's notification counts (several assertions are
 * exactly-one-message checks).
 *
 * The queue modules are imported lazily: dbGate is loaded by every DB suite, and
 * importing the worker eagerly would open Redis connections in suites that never
 * send a notification.
 */
export async function startTestNotificationWorker(): Promise<() => Promise<void>> {
  const { getNotificationQueue, assertTestQueueNamespace, QUEUE_NAMESPACE } = await import('../src/queue/queue.js');
  const { startNotificationWorker } = await import('../src/queue/notification.worker.js');
  assertTestQueueNamespace();
  await getNotificationQueue().drain(true).catch(() => null);
  const worker = startNotificationWorker();
  await worker.waitUntilReady();
  return async () => {
    await worker.close();
    if (QUEUE_NAMESPACE !== 'test') {
      await getNotificationQueue().obliterate({ force: true }).catch(() => null);
    }
  };
}

/** `afterAll` that runs its body inside the ambient tenant context. */
export function afterAllDb(fn: () => void | Promise<void>, timeout?: number) {
  return afterAll(() => runInTenant(fn as () => void | Promise<void>), timeout);
}

// Client-level / $-prefixed PrismaClient members that must NOT be treated as
// model namespaces. $-prefixed members pass through untouched.
const CLIENT_PASSTHROUGH = new Set([
  '$connect',
  '$disconnect',
  '$executeRaw',
  '$executeRawUnsafe',
  '$extends',
  '$metrics',
  '$on',
  '$queryRaw',
  '$queryRawUnsafe',
  '$transaction',
  '$use',
]);

/**
 * PrismaClient proxy whose model operations execute inside a GUC-scoped
 * transaction (`SET LOCAL ROLE "wmpc_runtime"` + tenant GUCs) so RLS
 * evaluates them exactly as it would for a real request.
 *
 * Defaults to `TEST_SUPER_CONTEXT` — suite fixture setup/teardown needs to
 * see and delete rows regardless of their tenant attribution (including
 * legacy rows with tenant_id NULL from pre-RLS runs). Pass
 * `TEST_TENANT_CONTEXT` when the suite itself must assert tenant-scoped
 * visibility.
 */
export function tenantPrisma(ctx: RequestContext = TEST_SUPER_CONTEXT): PrismaClient {
  const base = new PrismaClient(prismaClientOptions());
  return new Proxy(base, {
    get(target: PrismaClient, prop: string | symbol) {
      if (typeof prop !== 'string') return undefined;
      // Prevent the proxy from being mistaken for a thenable.
      if (prop === 'then') return undefined;
      if (prop.startsWith('$') || CLIENT_PASSTHROUGH.has(prop)) {
        const member = (target as unknown as Record<string, unknown>)[prop];
        return typeof member === 'function' ? member.bind(target) : member;
      }
      const ns = (target as unknown as Record<string, unknown>)[prop];
      if (ns && typeof ns === 'object') {
        return new Proxy(ns, {
          get(_nsTarget, method: string | symbol) {
            if (typeof method !== 'string') return undefined;
            const fn = (ns as unknown as Record<string, unknown>)[method];
            if (typeof fn !== 'function') return fn;
            return (...args: unknown[]) =>
              withTenantContext(ctx, async (tx) => {
                const txNs = (tx as unknown as Record<string, unknown>)[prop];
                const txFn = (txNs as unknown as Record<string, unknown>)[method] as (
                  ...a: unknown[]
                ) => unknown;
                return txFn.apply(txNs, args);
              });
          },
        });
      }
      return undefined;
    },
  });
}
