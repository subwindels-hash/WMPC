/**
 * Regression: GET /admin/system-health must never hang.
 *
 * The queue Redis client runs with `maxRetriesPerRequest: null`, so a command
 * issued while Redis is down is buffered forever instead of rejecting. The
 * system-health probe awaited `redis.ping()` with no deadline, so the reports
 * and control-admin dashboards sat on a pending HTTP request indefinitely
 * whenever Redis was unreachable. The probe is now raced against
 * QUEUE_COMMAND_TIMEOUT_MS (same pattern as `withDeadline` in queue.ts).
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';

const queueState: {
  pingImpl: () => Promise<string>;
} = {
  pingImpl: () => Promise.resolve('PONG'),
};
const databaseState: { queryImpl: () => Promise<unknown> } = {
  queryImpl: () => Promise.resolve([{ '?column?': 1 }]),
};

// This is a controller unit test, not a live-database gate. The tenant-scoped
// helper owns the transaction envelope, so mocking `@prisma/client` alone left
// the real `withTenantContext` running against a live PostgreSQL: the probe
// then reported `degraded` in a local-database environment (and could not run
// at all without one). Double the helper itself and keep the probe honest —
// the test asserts health aggregation and the Redis deadline, not SQL.
vi.mock('../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/config/database.js')>();
  return {
    ...actual,
    withTenantContext: async <T>(
      _ctx: unknown,
      callback: (tx: { $queryRaw: () => Promise<unknown> }) => Promise<T>,
    ) => callback({ $queryRaw: () => databaseState.queryImpl() }),
  };
});

vi.mock('../src/queue/queue.js', () => ({
  getRedisConnection: () => ({
    ping: () => queueState.pingImpl(),
  }),
}));

import { getSystemHealth } from '../src/controllers/admin.controller.js';

function fakeRes() {
  const res: {
    statusCode?: number;
    body?: unknown;
    status: (code: number) => unknown;
    json: (payload: unknown) => unknown;
  } = {
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

const adminReq = { user: { userId: 'u-admin', roleName: 'ADMIN' } } as never;

beforeAll(() => {
  process.env.QUEUE_COMMAND_TIMEOUT_MS = '80';
});

beforeEach(() => {
  databaseState.queryImpl = () => Promise.resolve([{ '?column?': 1 }]);
  queueState.pingImpl = () => Promise.resolve('PONG');
});

afterAll(() => {
  delete process.env.QUEUE_COMMAND_TIMEOUT_MS;
});

describe('getSystemHealth', () => {
  it('responds within the deadline even when redis ping never settles', async () => {
    queueState.pingImpl = () => new Promise<string>(() => undefined); // hangs forever
    const res = fakeRes();
    const started = Date.now();
    let nextErr: unknown = null;
    await getSystemHealth(adminReq, res as never, ((e: unknown) => {
      nextErr = e;
    }) as never);
    const elapsed = Date.now() - started;

    expect(nextErr).toBeNull();
    // Deadline (80ms) plus generous slack — the endpoint must not hang for
    // the seconds/minutes the pre-fix handler did.
    expect(elapsed).toBeLessThan(2000);
    const body = res.body as {
      success: boolean;
      data: { status: string; checks: Record<string, { ok: boolean; note?: string; latencyMs?: number }> };
    };
    expect(body.success).toBe(true);
    expect(body.data.checks.redis.ok).toBe(true);
    expect(body.data.checks.redis.note).toContain('redis unreachable');
  });

  it('reports redis latency when ping answers', async () => {
    queueState.pingImpl = () => Promise.resolve('PONG');
    const res = fakeRes();
    let nextErr: unknown = null;
    await getSystemHealth(adminReq, res as never, ((e: unknown) => {
      nextErr = e;
    }) as never);
    expect(nextErr).toBeNull();
    const body = res.body as {
      data: { status: string; checks: Record<string, { ok: boolean; latencyMs?: number }> };
    };
    expect(body.data.checks.redis.ok).toBe(true);
    expect(typeof body.data.checks.redis.latencyMs).toBe('number');
    expect(body.data.status).toBe('healthy');
    expect(body.data.checks.database.ok).toBe(true);
  });

  it('reports degraded health when the required database probe fails', async () => {
    databaseState.queryImpl = () => Promise.reject(new Error('database unavailable'));
    const res = fakeRes();
    let nextErr: unknown = null;
    await getSystemHealth(adminReq, res as never, ((e: unknown) => { nextErr = e; }) as never);

    expect(nextErr).toBeNull();
    const body = res.body as { data: { status: string; checks: Record<string, { ok: boolean; note?: string }> } };
    expect(body.data.status).toBe('degraded');
    expect(body.data.checks.database).toMatchObject({ ok: false, note: 'database query failed' });
    expect(body.data.checks.redis.ok).toBe(true);
  });

  it('rejects non-admin callers before probing anything', async () => {
    const res = fakeRes();
    let nextErr: { statusCode?: number } | null = null;
    await getSystemHealth({ user: { userId: 'u-vendor', roleName: 'VENDOR' } } as never, res as never, ((e: { statusCode?: number }) => {
      nextErr = e;
    }) as never);
    expect(nextErr).not.toBeNull();
    expect(nextErr!.statusCode).toBe(403);
    expect(res.body).toBeUndefined();
  });
});
