import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  APPLAUSE_TARGET_TYPES,
  isApplauseTarget,
  configuredApplauseTargets,
  resolveApplauseLimits,
  normalizeClapRequest,
  resolveRateBudget,
  clapsPerMinute,
  applauseRateCeiling,
  shouldFlagApplause,
  contentAcceptsApplause,
  applyApplause,
  getApplauseState,
  setApplauseEnabled,
  vendorApplauseStats,
  listSuspiciousApplause,
  type ApplauseContentSnapshot,
  type ApplauseTarget,
} from '../src/services/applause.service.js';
import {
  clearFeatureControlCache,
  seedFeatureRegistry,
  setFeatureStatus,
  FEATURE_KEYS,
} from '../src/services/platformFeatureControl.service.js';

const prisma = tenantPrisma();

// ============================================================
// Marketplace Applause — Live Clap-to-Engage
//
// Two halves:
//
//   1. Pure logic (always runs). The clamp, the budget, the idempotency
//      predicate and the eligibility rules are the abuse controls, so they
//      are unit-tested directly rather than only through HTTP.
//   2. DB-gated integration (WMPC_RUN_DB_TESTS=1). Drives the real service
//      chain against PostgreSQL under RLS: persistence, duplicate/retry
//      safety, concurrency, the rate budget, the vendor kill switch and the
//      platform feature toggle.
//
// Fixture id range 867xxx (unclaimed — the §31 matrix owns 866xxx).
// ============================================================

const VENDOR = 867001;
const CUSTOMER_A = 867002;
const CUSTOMER_B = 867003;
const OTHER_VENDOR = 867004;
const ADMIN = 867005;
const STREAM = 867101;
const STREAM_ENDED = 867102;
const PRODUCT = 867103;
const PRODUCT_DRAFT = 867104;
// Dedicated stream for the rate-budget case: the budget is a sliding window
// keyed on (content, user), so reusing STREAM would inherit claps the earlier
// persistence tests already spent in the same window.
const STREAM_BUDGET = 867105;

const LIMITS = { maxPerRequest: 20, maxPerWindow: 120, windowMs: 60_000 };

// ------------------------------------------------------------------
// Pure: targets
// ------------------------------------------------------------------

describe('applause target types', () => {
  it('accepts exactly the three applaudable content types', () => {
    expect(APPLAUSE_TARGET_TYPES).toEqual(['LIVE_STREAM', 'STREAM_SESSION', 'PRODUCT']);
    for (const t of APPLAUSE_TARGET_TYPES) expect(isApplauseTarget(t)).toBe(true);
  });

  it('rejects anything that is not an applaudable content type', () => {
    for (const bad of ['ORDER', 'wallet', '', null, undefined, 7, {}]) {
      expect(isApplauseTarget(bad)).toBe(false);
    }
  });
});

describe('configuredApplauseTargets', () => {
  it('parses, uppercases and de-duplicates a target list', () => {
    expect(configuredApplauseTargets('live_stream, PRODUCT ,live_stream')).toEqual([
      'LIVE_STREAM',
      'PRODUCT',
    ]);
  });

  it('treats an empty list as applause everywhere being off', () => {
    expect(configuredApplauseTargets('')).toEqual([]);
    expect(configuredApplauseTargets('   ')).toEqual([]);
  });

  it('refuses a typo rather than silently disabling everything', () => {
    // A misspelt target that silently enabled nothing would look identical
    // to applause being switched off — so it throws instead.
    expect(() => configuredApplauseTargets('LIVE_STREAM,PRODUKT')).toThrow(/unknown target/i);
  });
});

// ------------------------------------------------------------------
// Pure: limit clamping
// ------------------------------------------------------------------

describe('resolveApplauseLimits', () => {
  it('passes through sane configured values', () => {
    expect(resolveApplauseLimits({ maxPerRequest: 10, maxPerWindow: 50, windowMs: 5_000 })).toEqual({
      maxPerRequest: 10,
      maxPerWindow: 50,
      windowMs: 5_000,
    });
  });

  it('never lets a zero/negative window disable the rate limit', () => {
    // With windowMs <= 0 every submission looks "outside the window" and the
    // budget resets forever. Misconfiguration must not remove the control.
    const r = resolveApplauseLimits({ maxPerRequest: 0, maxPerWindow: -5, windowMs: 0 });
    expect(r.maxPerRequest).toBeGreaterThanOrEqual(1);
    expect(r.maxPerWindow).toBeGreaterThanOrEqual(1);
    expect(r.windowMs).toBeGreaterThanOrEqual(1_000);
  });

  it('caps absurd values', () => {
    const r = resolveApplauseLimits({ maxPerRequest: 9_999_999, maxPerWindow: 9_999_999, windowMs: 9_999_999 });
    expect(r.maxPerRequest).toBeLessThanOrEqual(200);
    expect(r.maxPerWindow).toBeLessThanOrEqual(100_000);
    expect(r.windowMs).toBeLessThanOrEqual(3_600_000);
  });

  it('falls back to the default when a value is not a number', () => {
    const r = resolveApplauseLimits({ maxPerRequest: 'nonsense' as unknown as number });
    expect(Number.isFinite(r.maxPerRequest)).toBe(true);
  });
});

// ------------------------------------------------------------------
// Pure: request validation
// ------------------------------------------------------------------

describe('normalizeClapRequest', () => {
  const ref = 'ref-abcdef0123';

  it('accepts a positive integer delta with a valid ref', () => {
    const r = normalizeClapRequest(5, ref, LIMITS);
    expect(r).toEqual({ ok: true, count: 5, clientRef: ref, clamped: false });
  });

  it('rejects zero, negative, fractional and non-numeric counts', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity, 'abc', null, undefined, {}]) {
      const r = normalizeClapRequest(bad, ref, LIMITS);
      expect(r.ok, `count ${String(bad)} should be rejected`).toBe(false);
      if (!r.ok) expect(r.code).toBe('INVALID_COUNT');
    }
  });

  it('clamps an oversized delta instead of trusting it', () => {
    // This is the control that stops a caller posting count: 1_000_000 to a
    // public counter. The response reports what was really accepted.
    const r = normalizeClapRequest(1_000_000, ref, LIMITS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.count).toBe(LIMITS.maxPerRequest);
      expect(r.clamped).toBe(true);
    }
  });

  it('rejects a missing or malformed idempotency ref', () => {
    for (const bad of [undefined, null, '', 'short', '-leadwithdash', 'a'.repeat(65), 'spaced ref', 'ref\nwith\ncr']) {
      const r = normalizeClapRequest(1, bad, LIMITS);
      expect(r.ok, `ref ${JSON.stringify(bad)} should be rejected`).toBe(false);
      if (!r.ok) expect(r.code).toBe('INVALID_CLIENT_REF');
    }
  });

  it('accepts a 64-character ref and rejects 65', () => {
    expect(normalizeClapRequest(1, 'a'.repeat(64), LIMITS).ok).toBe(true);
    expect(normalizeClapRequest(1, 'a'.repeat(65), LIMITS).ok).toBe(false);
  });
});

// ------------------------------------------------------------------
// Pure: sliding-window budget
// ------------------------------------------------------------------

describe('resolveRateBudget', () => {
  const now = new Date('2026-10-16T12:00:00Z');
  const base = { now, windowMs: 60_000, maxPerWindow: 120 };

  it('opens a fresh window when there is none', () => {
    const d = resolveRateBudget({ ...base, windowStart: null, windowCount: 0, requested: 5 });
    expect(d).toMatchObject({ allowed: true, accepted: 5, windowCount: 5, retryAfterSec: 0 });
    expect(d.windowStart.toISOString()).toBe(now.toISOString());
  });

  it('rolls the window over once it has elapsed', () => {
    const stale = new Date(now.getTime() - 61_000);
    const d = resolveRateBudget({ ...base, windowStart: stale, windowCount: 120, requested: 5 });
    expect(d.allowed).toBe(true);
    expect(d.accepted).toBe(5);
    expect(d.windowCount).toBe(5); // previous tally discarded, not carried
  });

  it('accumulates inside a live window', () => {
    const start = new Date(now.getTime() - 10_000);
    const d = resolveRateBudget({ ...base, windowStart: start, windowCount: 30, requested: 20 });
    expect(d.windowCount).toBe(50);
    expect(d.windowStart).toBe(start);
  });

  it('accepts only what fits and reports the rest as limited', () => {
    const start = new Date(now.getTime() - 10_000);
    const d = resolveRateBudget({ ...base, windowStart: start, windowCount: 115, requested: 20 });
    expect(d.allowed).toBe(true);
    expect(d.accepted).toBe(5);
    expect(d.windowCount).toBe(120);
  });

  it('refuses and returns a retry-after once the budget is spent', () => {
    const start = new Date(now.getTime() - 10_000);
    const d = resolveRateBudget({ ...base, windowStart: start, windowCount: 120, requested: 1 });
    expect(d.allowed).toBe(false);
    expect(d.accepted).toBe(0);
    expect(d.retryAfterSec).toBe(50); // 60s window, 10s elapsed
  });

  it('never returns a retry-after below one second', () => {
    const start = new Date(now.getTime() - 59_999);
    const d = resolveRateBudget({ ...base, windowStart: start, windowCount: 120, requested: 1 });
    expect(d.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});

describe('clapsPerMinute', () => {
  it('normalises a partial window to a per-minute rate', () => {
    const start = new Date('2026-10-16T12:00:00Z');
    const now = new Date('2026-10-16T12:00:30Z');
    expect(clapsPerMinute(30, start, now, 60_000)).toBe(60);
  });

  it('does not divide by zero on a same-instant window', () => {
    const t = new Date('2026-10-16T12:00:00Z');
    expect(Number.isFinite(clapsPerMinute(10, t, t, 60_000))).toBe(true);
  });

  it('returns 0 for a non-positive window', () => {
    const t = new Date('2026-10-16T12:00:00Z');
    expect(clapsPerMinute(10, t, t, 0)).toBe(0);
  });

  it('never extrapolates a fresh window past the budget ceiling', () => {
    const t = new Date('2026-10-16T12:00:00Z');
    const oneMsLater = new Date(t.getTime() + 1);
    // Unclamped this reads as 180000/min: 3 claps 1 ms into a fresh window.
    expect(clapsPerMinute(3, t, oneMsLater, 60_000)).toBeGreaterThan(1000);
    expect(clapsPerMinute(3, t, oneMsLater, 60_000, 120)).toBe(120);
  });

  it('leaves rates under the ceiling untouched', () => {
    const start = new Date('2026-10-16T12:00:00Z');
    const now = new Date('2026-10-16T12:00:30Z');
    expect(clapsPerMinute(30, start, now, 60_000, 120)).toBe(60);
  });

  it('treats a non-finite ceiling as no ceiling', () => {
    const start = new Date('2026-10-16T12:00:00Z');
    const now = new Date('2026-10-16T12:00:30Z');
    expect(clapsPerMinute(30, start, now, 60_000, Number.NaN)).toBe(60);
  });
});

describe('applauseRateCeiling', () => {
  it('expresses the per-window cap as a per-minute rate', () => {
    expect(applauseRateCeiling(120, 60_000)).toBe(120);
    expect(applauseRateCeiling(60, 30_000)).toBe(120);
  });

  it('returns 0 for a window the limiter cannot use', () => {
    expect(applauseRateCeiling(120, 0)).toBe(0);
    expect(applauseRateCeiling(0, 60_000)).toBe(0);
  });
});

describe('shouldFlagApplause', () => {
  it('flags a viewer who saturates their per-window budget', () => {
    const r = shouldFlagApplause({ windowCount: 120, maxPerWindow: 120, alreadyFlagged: false });
    expect(r.flagged).toBe(true);
    expect(r.reason).toMatch(/^budget_saturated_/);
  });

  it('leaves an ordinary viewer alone', () => {
    const r = shouldFlagApplause({ windowCount: 20, maxPerWindow: 120, alreadyFlagged: false });
    expect(r.flagged).toBe(false);
    expect(r.reason).toBeNull();
  });

  it('keeps an existing flag when activity drops (moderation state is not silently cleared)', () => {
    const r = shouldFlagApplause({ windowCount: 5, maxPerWindow: 120, alreadyFlagged: true });
    expect(r.flagged).toBe(true);
    expect(r.reason).toBeNull();
  });

  it('does not flag when no budget is configured', () => {
    const r = shouldFlagApplause({ windowCount: 50, maxPerWindow: 0, alreadyFlagged: false });
    expect(r.flagged).toBe(false);
    expect(r.reason).toBeNull();
  });
});

// ------------------------------------------------------------------
// Pure: content eligibility
// ------------------------------------------------------------------

describe('contentAcceptsApplause', () => {
  const stream = (status: string): ApplauseContentSnapshot => ({
    targetType: 'LIVE_STREAM', id: 1, tenantId: 1, vendorId: 1, title: 'S', status,
  });
  const session = (startedAt: Date | null, endedAt: Date | null): ApplauseContentSnapshot => ({
    targetType: 'STREAM_SESSION', id: 1, tenantId: 1, vendorId: 1, title: 'S', startedAt, endedAt,
  });
  const product = (status: string): ApplauseContentSnapshot => ({
    targetType: 'PRODUCT', id: 1, tenantId: 1, vendorId: 1, title: 'P', status,
  });
  const now = new Date('2026-10-16T12:00:00Z');

  it('only allows applause while a stream is actually LIVE', () => {
    expect(contentAcceptsApplause(stream('LIVE')).ok).toBe(true);
    for (const s of ['SCHEDULED', 'ENDED', 'CANCELLED']) {
      expect(contentAcceptsApplause(stream(s)).reason).toBe('STREAM_NOT_LIVE');
    }
  });

  it('only allows applause during a live showcase session', () => {
    expect(contentAcceptsApplause(session(now, null)).ok).toBe(true);
    expect(contentAcceptsApplause(session(null, null)).reason).toBe('SESSION_NOT_LIVE');
    expect(contentAcceptsApplause(session(now, now)).reason).toBe('SESSION_NOT_LIVE');
  });

  it('only allows applause on a product that is on the storefront', () => {
    expect(contentAcceptsApplause(product('ACTIVE')).ok).toBe(true);
    expect(contentAcceptsApplause(product('PUBLISHED')).ok).toBe(true);
    for (const s of ['DRAFT', 'SUSPENDED', 'REJECTED', 'INACTIVE', 'EXPIRED']) {
      expect(contentAcceptsApplause(product(s)).reason).toBe('PRODUCT_NOT_AVAILABLE');
    }
  });

  it('honours an operator narrowing the enabled content types', () => {
    const onlyStreams: ApplauseTarget[] = ['LIVE_STREAM'];
    expect(contentAcceptsApplause(stream('LIVE'), onlyStreams).ok).toBe(true);
    expect(contentAcceptsApplause(product('ACTIVE'), onlyStreams).reason).toBe('TARGET_TYPE_DISABLED');
  });

  it('turns applause off everywhere when no content type is enabled', () => {
    expect(contentAcceptsApplause(stream('LIVE'), []).reason).toBe('TARGET_TYPE_DISABLED');
  });
});

// ------------------------------------------------------------------
// DB-gated integration
// ------------------------------------------------------------------

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) =>
      (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown;

    // Shared fixture convention: EVERY DB suite in this repo seeds roles with
    // the SAME fixed id↔name pairing (9001 CUSTOMER, 9002 VENDOR, 9003 ADMIN)
    // under `ON CONFLICT (id) DO NOTHING`, so whichever suite runs first wins
    // and the rest no-op. Deviating from those ids breaks that convergence in
    // a direction that is invisible in isolation: a role created here under a
    // sequence-assigned id makes a later suite's `INSERT (9001,'CUSTOMER')`
    // miss the id conflict and die on the `roles_name_key` unique index.
    // Proven 2026-10-16 — an `ON CONFLICT (name)` variant of this fixture
    // passed on its own and failed giftCardWalletRedemption + webrtcCall in a
    // full-suite run.
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9003, 'ADMIN', NOW()) ON CONFLICT (id) DO NOTHING`);
    const roleId = async (name: string, fallback: number): Promise<number> => {
      const rows = (await run(`SELECT id FROM roles WHERE name = '${name}' LIMIT 1`)) as Array<{ id: number }>;
      return rows[0]?.id ?? fallback;
    };
    const vendorRole = await roleId('VENDOR', 9002);
    const customerRole = await roleId('CUSTOMER', 9001);
    const adminRole = await roleId('ADMIN', 9003);

    const user = (id: number, email: string, role: number) =>
      `INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, updated_at)
       VALUES (${id}, 1, '${email}', 'x', 'Applause', 'Fixture', ${role}, 'ACTIVE', NOW()) ON CONFLICT (id) DO NOTHING`;
    await q(user(VENDOR, `applause-vendor-${uniq()}@example.com`, vendorRole));
    await q(user(OTHER_VENDOR, `applause-other-${uniq()}@example.com`, vendorRole));
    await q(user(CUSTOMER_A, `applause-a-${uniq()}@example.com`, customerRole));
    await q(user(CUSTOMER_B, `applause-b-${uniq()}@example.com`, customerRole));
    await q(user(ADMIN, `applause-admin-${uniq()}@example.com`, adminRole));

    // A LIVE stream, an ENDED stream, an ACTIVE product and a DRAFT product:
    // the four eligibility states the feature must distinguish.
    const stream = (id: number, status: string) =>
      `INSERT INTO live_streams (id, tenant_id, vendor_id, title, status, updated_at)
       VALUES (${id}, 1, ${VENDOR}, 'Applause ${status} stream', '${status}', NOW())
       ON CONFLICT (id) DO UPDATE SET status = '${status}'`;
    await q(stream(STREAM, 'LIVE'));
    await q(stream(STREAM_ENDED, 'ENDED'));
    await q(stream(STREAM_BUDGET, 'LIVE'));

    const product = (id: number, status: string) =>
      `INSERT INTO products (id, tenant_id, vendor_id, name, slug, price, currency, status, updated_at)
       VALUES (${id}, 1, ${VENDOR}, 'Applause product ${id}', 'applause-product-${id}-${uniq()}', 1000, 'NGN', '${status}', NOW())
       ON CONFLICT (id) DO UPDATE SET status = '${status}'`;
    await q(product(PRODUCT, 'ACTIVE'));
    await q(product(PRODUCT_DRAFT, 'DRAFT'));

    // Start from a clean slate so a re-run cannot inherit a previous tally.
    const ids = `${STREAM}, ${STREAM_ENDED}, ${STREAM_BUDGET}, ${PRODUCT}, ${PRODUCT_DRAFT}`;
    await q(`DELETE FROM content_applause WHERE target_id IN (${ids})`);
    await q(`DELETE FROM applause_counters WHERE target_id IN (${ids})`);

    for (const [table, max] of [['users', ADMIN], ['live_streams', STREAM_BUDGET], ['products', PRODUCT_DRAFT]] as Array<[string, number]>) {
      await q(`SELECT setval(pg_get_serial_sequence('${table}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${table}), ${max}))`);
    }
  });

  // The feature registry is the control plane for the toggle test.
  await runWithTenantContext(TEST_SUPER_CONTEXT, () => seedFeatureRegistry());
  clearFeatureControlCache();
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const ids = `${STREAM}, ${STREAM_ENDED}, ${STREAM_BUDGET}, ${PRODUCT}, ${PRODUCT_DRAFT}`;
    await q(`DELETE FROM content_applause WHERE target_id IN (${ids})`);
    await q(`DELETE FROM applause_counters WHERE target_id IN (${ids})`);
    await q(`DELETE FROM products WHERE id IN (${PRODUCT}, ${PRODUCT_DRAFT})`);
    await q(`DELETE FROM live_streams WHERE id IN (${STREAM}, ${STREAM_ENDED}, ${STREAM_BUDGET})`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR}, ${OTHER_VENDOR}, ${CUSTOMER_A}, ${CUSTOMER_B}, ${ADMIN})`);
  });
  // Leave the registry ENABLED for any suite that runs after this one.
  // Guarded: if seeding never got as far as registering the catalog, there is
  // nothing to restore, and throwing here would mask the original failure.
  const registered = await runWithTenantContext(TEST_SUPER_CONTEXT, async () => {
    const row = await prisma.platformFeature.findUnique({
      where: { key: FEATURE_KEYS.STREAMING_APPLAUSE },
      select: { id: true },
    });
    return Boolean(row);
  });
  if (registered) {
    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      setFeatureStatus(FEATURE_KEYS.STREAMING_APPLAUSE, 'development', 'ENABLED', {
        source: 'seed',
        reason: 'restore after applause suite',
      }),
    );
  }
  clearFeatureControlCache();
}

let refCounter = 0;
const ref = () => `ref${process.pid}${Date.now()}${(refCounter += 1)}`;

describeDb('Marketplace Applause — persistence, idempotency, limits, controls (DB)', () => {
  beforeAllDb(async () => {
    await seedFixtures();
  });

  afterAllDb(async () => {
    await cleanup();
  });

  itDb('records claps and the total survives a fresh read', async () => {
    const first = await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 3, clientRef: ref(), limits: LIMITS,
    });
    expect(first.accepted).toBe(3);
    expect(first.duplicate).toBe(false);
    expect(first.total).toBe(3);
    expect(first.myTotal).toBe(3);

    const second = await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 4, clientRef: ref(), limits: LIMITS,
    });
    expect(second.total).toBe(7);
    expect(second.myTotal).toBe(7);

    // "Survives a refresh" = a brand-new read path agrees with the writes.
    const state = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_A);
    expect(state.total).toBe(7);
    expect(state.myTotal).toBe(7);
    expect(state.uniqueUsers).toBe(1);
  });

  itDb('a retried submission with the same ref does not inflate the count', async () => {
    const clientRef = ref();
    const first = await applyApplause({
      targetType: 'PRODUCT', targetId: PRODUCT, userId: CUSTOMER_B, count: 5, clientRef, limits: LIMITS,
    });
    expect(first.accepted).toBe(5);

    const retry = await applyApplause({
      targetType: 'PRODUCT', targetId: PRODUCT, userId: CUSTOMER_B, count: 5, clientRef, limits: LIMITS,
    });
    expect(retry.duplicate).toBe(true);
    expect(retry.accepted).toBe(0);
    expect(retry.total).toBe(first.total);

    const state = await getApplauseState('PRODUCT', PRODUCT, CUSTOMER_B);
    expect(state.total).toBe(5);
    expect(state.myTotal).toBe(5);
  });

  itDb('concurrent submissions carrying one ref are counted once', async () => {
    const before = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_B);
    const clientRef = ref();
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        applyApplause({
          targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_B, count: 2, clientRef, limits: LIMITS,
        }),
      ),
    );
    const accepted = results.filter((r) => !r.duplicate);
    expect(accepted).toHaveLength(1);
    expect(accepted[0].accepted).toBe(2);

    // The invariant that matters: the batch is applied exactly ONCE. The
    // per-call `total` is NOT asserted to be identical across callers — under
    // read-committed a duplicate that lost the race legitimately reports the
    // total as it was when its own transaction started, which is one behind
    // the winner's. Demanding identical totals would be demanding
    // linearisable reads this design does not offer and does not need: the
    // next read (and the next broadcast) converges, which is what this checks.
    const after = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_B);
    expect(after.total).toBe(before.total + 2);
    expect(after.myTotal).toBe(before.myTotal + 2);
  });

  itDb('counts a viewer once in unique_users no matter how often they applaud', async () => {
    const before = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_B);
    await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_B, count: 1, clientRef: ref(), limits: LIMITS,
    });
    const after = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_B);
    // CUSTOMER_A and CUSTOMER_B have both applauded this stream.
    expect(after.uniqueUsers).toBe(2);
    expect(after.total).toBe(before.total + 1);
  });

  itDb('refuses applause on content that is not live', async () => {
    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM_ENDED, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'STREAM_NOT_LIVE' });

    await expect(
      applyApplause({
        targetType: 'PRODUCT', targetId: PRODUCT_DRAFT, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'PRODUCT_NOT_AVAILABLE' });
  });

  itDb('404s on content that does not exist', async () => {
    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: 999_999_111, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  itDb('rejects a malformed payload before touching the database', async () => {
    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 0, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_COUNT' });

    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 1, clientRef: 'bad', limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_CLIENT_REF' });
  });

  itDb('enforces the per-viewer clap budget and reports a retry-after', async () => {
    const tight = { maxPerRequest: 5, maxPerWindow: 5, windowMs: 60_000 };
    const first = await applyApplause({
      targetType: 'PRODUCT', targetId: PRODUCT, userId: CUSTOMER_A, count: 5, clientRef: ref(), limits: tight,
    });
    expect(first.accepted).toBe(5);

    await expect(
      applyApplause({
        targetType: 'PRODUCT', targetId: PRODUCT, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: tight,
      }),
    ).rejects.toMatchObject({ statusCode: 429, code: 'APPLAUSE_RATE_LIMITED' });

    // The budget is per (content, user): the same viewer on OTHER content is
    // unaffected, which is what makes the limit an abuse control rather than
    // a platform-wide throttle.
    const elsewhere = await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM_BUDGET, userId: CUSTOMER_A, count: 5, clientRef: ref(), limits: tight,
    });
    expect(elsewhere.accepted).toBe(5);
  });

  itDb('clamps an oversized delta instead of letting a caller set the total', async () => {
    const state0 = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_B);
    const r = await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_B, count: 1_000_000, clientRef: ref(), limits: LIMITS,
    });
    expect(r.accepted).toBe(LIMITS.maxPerRequest);
    expect(r.total).toBe(state0.total + LIMITS.maxPerRequest);
  });

  itDb('lets the owning vendor turn applause off, and blocks everyone else', async () => {
    await expect(
      setApplauseEnabled('LIVE_STREAM', STREAM, false, { userId: OTHER_VENDOR, role: 'VENDOR' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    await setApplauseEnabled('LIVE_STREAM', STREAM, false, { userId: VENDOR, role: 'VENDOR' });
    const state = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_A);
    expect(state.enabled).toBe(false);

    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'APPLAUSE_DISABLED' });

    await setApplauseEnabled('LIVE_STREAM', STREAM, true, { userId: VENDOR, role: 'VENDOR' });
    expect((await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_A)).enabled).toBe(true);
  });

  itDb('lets a platform admin disable applause on content they do not own', async () => {
    await setApplauseEnabled('PRODUCT', PRODUCT, false, { userId: ADMIN, role: 'ADMIN' });
    expect((await getApplauseState('PRODUCT', PRODUCT, CUSTOMER_A)).enabled).toBe(false);
    await setApplauseEnabled('PRODUCT', PRODUCT, true, { userId: ADMIN, role: 'ADMIN' });
    expect((await getApplauseState('PRODUCT', PRODUCT, CUSTOMER_A)).enabled).toBe(true);
  });

  itDb('a customer cannot disable applause on someone else\'s content', async () => {
    await expect(
      setApplauseEnabled('PRODUCT', PRODUCT, false, { userId: CUSTOMER_A, role: 'CUSTOMER' }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  itDb('gives a vendor totals for their own content only', async () => {
    const stats = await vendorApplauseStats(VENDOR);
    expect(stats.totals.contents).toBeGreaterThan(0);
    expect(stats.items.every((i) => i.applauseCount >= 0)).toBe(true);
    expect(stats.items.find((i) => i.targetType === 'LIVE_STREAM' && i.targetId === STREAM)?.applauseCount).toBeGreaterThan(0);

    const other = await vendorApplauseStats(OTHER_VENDOR);
    expect(other.items.find((i) => i.targetId === STREAM)).toBeUndefined();
  });

  itDb('surfaces burst-rate abuse to moderation', async () => {
    // One submission at the ceiling is enough to trip the heuristic.
    const saturated = { maxPerRequest: 20, maxPerWindow: 20, windowMs: 60_000 };
    await applyApplause({
      targetType: 'PRODUCT', targetId: PRODUCT, userId: CUSTOMER_B, count: 20, clientRef: ref(), limits: saturated,
    });
    const suspicious = await listSuspiciousApplause({ page: 1, limit: 100 });
    expect(suspicious.items.some((i) => i.user_id === CUSTOMER_B && i.flagged)).toBe(true);
  });

  itDb('the platform feature toggle blocks applause at the service layer', async () => {
    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      setFeatureStatus(FEATURE_KEYS.STREAMING_APPLAUSE, 'development', 'DISABLED', {
        source: 'api', reason: 'applause suite toggle test', confirmDependents: true,
      }),
    );
    clearFeatureControlCache();

    await expect(
      applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
      }),
    ).rejects.toMatchObject({ statusCode: 423, code: 'FEATURE_DISABLED' });

    // Reads stay available: a viewer looking at a stream while applause is
    // off should see the existing total, not an error.
    const state = await getApplauseState('LIVE_STREAM', STREAM, CUSTOMER_A);
    expect(state.total).toBeGreaterThan(0);

    await runWithTenantContext(TEST_SUPER_CONTEXT, () =>
      setFeatureStatus(FEATURE_KEYS.STREAMING_APPLAUSE, 'development', 'ENABLED', {
        source: 'api', reason: 'restore after toggle test',
      }),
    );
    clearFeatureControlCache();

    const restored = await applyApplause({
      targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 1, clientRef: ref(), limits: LIMITS,
    });
    expect(restored.accepted).toBe(1);
  });

  itDb('applause rows are attributed to the content tenant, so cross-tenant viewers are all counted', async () => {
    // A viewer from ANOTHER tenant applauding the same stream must land on the
    // same counter row. If the row were attributed to the viewer's tenant, the
    // RLS WITH CHECK would reject the write and the clap would silently vanish.
    const before = await getApplauseState('LIVE_STREAM', STREAM, null);
    const r = await withTenantContext(
      { tenantId: 2, userId: CUSTOMER_A, platformRole: 'CUSTOMER', tenantRole: 'CUSTOMER', serviceIdentity: 'vitest.applause', requestId: 'x' },
      () => applyApplause({
        targetType: 'LIVE_STREAM', targetId: STREAM, userId: CUSTOMER_A, count: 2, clientRef: ref(), limits: LIMITS,
      }),
    );
    expect(r.accepted).toBe(2);
    const after = await getApplauseState('LIVE_STREAM', STREAM, null);
    expect(after.total).toBe(before.total + 2);

    const counter = await prisma.applauseCounter.findFirst({
      where: { target_type: 'LIVE_STREAM', target_id: STREAM },
    });
    expect(counter?.tenant_id).toBe(1); // the stream's tenant, not the viewer's
  });
});
