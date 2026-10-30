// ============================================================
// Non-blocking Redis health probe + request-scoped tenant reuse
//
// Two request-path optimisations are pinned here:
//  1. `probeQueueRedis` must answer immediately when the queue connection is
//     not ready (Redis absent is a normal development/staging state) and must
//     never throw. Measured effect: the admin health/operations endpoints went
//     from p95 ~2.6 s (waiting the old 2.5 s ping deadline) to <60 ms.
//  2. `requestTenantForUser` may only reuse a tenant that the request context
//     already resolved for that same user, and must refuse SUPER_ADMIN
//     requests (which legitimately operate under a tenant header that is not
//     their own) so authorization scope is never widened.
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import { probeQueueRedis, resetRedisProbeMemo } from '../src/utils/redisHealth.js';
import { requestTenantForUser, tenantContextStorage } from '../src/config/database.js';

beforeEach(() => {
  resetRedisProbeMemo();
});

describe('probeQueueRedis', () => {
  it('answers promptly without throwing when Redis is unreachable', async () => {
    const started = Date.now();
    const result = await probeQueueRedis();
    const elapsed = Date.now() - started;
    expect(result.ok).toBe(true); // Redis is optional: not a platform failure
    expect(result.usable).toBe(false);
    expect(typeof result.note).toBe('string');
    // The old code waited the full command deadline (2.5 s) here.
    expect(elapsed).toBeLessThan(1000);
  });

  it('memoises the probe so two dashboard widgets do not probe twice', async () => {
    const first = probeQueueRedis();
    const second = probeQueueRedis();
    expect(second).toBe(first);
    await first;
  });
});

describe('requestTenantForUser', () => {
  it('returns null outside a request context (background jobs, workers)', () => {
    expect(requestTenantForUser(42)).toBeNull();
  });

  it('reuses the tenant only for the same authenticated user', async () => {
    const context = {
      tenantId: 7,
      userId: 42,
      platformRole: 'CUSTOMER',
      tenantRole: null,
      serviceIdentity: null,
    };
    const value = await tenantContextStorage.run(context, async () => ({
      sameUser: requestTenantForUser(42),
      otherUser: requestTenantForUser(43),
    }));
    expect(value.sameUser).toBe(7);
    expect(value.otherUser).toBeNull();
  });

  it('never shortcuts SUPER_ADMIN requests (cross-tenant scope is intentional)', async () => {
    const context = {
      tenantId: 9,
      userId: 1,
      platformRole: 'SUPER_ADMIN',
      tenantRole: null,
      serviceIdentity: null,
    };
    const resolved = await tenantContextStorage.run(context, async () => requestTenantForUser(1));
    expect(resolved).toBeNull();
  });

  it('returns null when the context carries no tenant', async () => {
    const context = {
      tenantId: null,
      userId: 5,
      platformRole: 'CUSTOMER',
      tenantRole: null,
      serviceIdentity: null,
    };
    const resolved = await tenantContextStorage.run(context, async () => requestTenantForUser(5));
    expect(resolved).toBeNull();
  });
});
