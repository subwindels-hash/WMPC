import { describe, expect, it } from 'vitest';
import http from 'node:http';
import { describeDb, itDb, beforeAllDb, afterAllDb, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { requireDeveloperApi, resetDeveloperApiRateState, assertEnvironmentAccess } from '../src/middleware/developerApiAuth.middleware.js';
import {
  beginIdempotent,
  completeIdempotent,
  releaseIdempotent,
  sweepExpiredIdempotencyKeys,
  hashRequestBody,
  requireIdempotencyKey,
} from '../src/services/apiIdempotency.service.js';
import {
  signGiftCardWebhook,
  verifyGiftCardWebhook,
  dispatchGiftCardEvent,
  retryDueWebhookDeliveries,
  GIFT_CARD_EVENTS,
} from '../src/services/giftCardWebhook.service.js';
import {
  issueCard,
  validateCard,
  redeemCardForApi,
  cancelCard,
  listTransactions,
  getDeveloperMe,
  rotateApiKey,
  createScopedApiKey,
  revokeScopedApiKey,
  publicCardView,
  type ApiActor,
} from '../src/services/giftCardPublicApi.service.js';

/**
 * Gift Card Public API — developer integration surface against REAL
 * PostgreSQL. Proves the acceptance-critical behaviour:
 *   1. scoped API-key authentication (least privilege, sandbox/production
 *      separation, instant revocation, brute-force shield);
 *   2. issuance / validation / redemption / cancellation land in the SAME
 *      authoritative gift-card records as the marketplace;
 *   3. idempotency keys make duplicate financial requests safe (incl.
 *      concurrency);
 *   4. double-redemption races cannot overspend;
 *   5. signed webhooks with event ids + replay protection;
 *   6. security-sensitive actions are audited; secrets appear only at
 *      creation/rotation.
 *
 * Owned id range: 8692xx.
 */

const DEV_SANDBOX = 869201;
const DEV_PROD = 869202;
const DEV_OTHER = 869203;

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}
async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

function fakeReq(overrides: Record<string, unknown> = {}) {
  return {
    headers: {},
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  } as never;
}

type GuardResult = { error?: unknown };
function guardRunner() {
  const captured: GuardResult = {};
  const res = {} as never;
  return {
    captured,
    res,
    next: (error?: unknown) => {
      captured.error = error;
    },
  };
}

/* ================================================================== *
 * Pure contracts (run offline)
 * ================================================================== */

describe('gift card public API — pure contracts', () => {
  it('signs webhook bodies with timestamp binding and rejects replays', () => {
    const secret = 'whsec_test';
    const body = JSON.stringify({ type: 'gift_card.created', data: { card_id: 1 } });
    const ts = new Date().toISOString();
    const sig = signGiftCardWebhook(body, ts, secret);
    expect(verifyGiftCardWebhook(body, ts, sig, secret)).toBe(true);
    // Tampered body
    expect(verifyGiftCardWebhook(body + 'x', ts, sig, secret)).toBe(false);
    // Wrong secret
    expect(verifyGiftCardWebhook(body, ts, sig, 'other')).toBe(false);
    // Stale timestamp (replay) — outside the 5-minute skew window
    const old = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const oldSig = signGiftCardWebhook(body, old, secret);
    expect(verifyGiftCardWebhook(body, old, oldSig, secret)).toBe(false);
  });

  it('exposes exactly the supported gift_card event types', () => {
    expect(GIFT_CARD_EVENTS).toContain('gift_card.created');
    expect(GIFT_CARD_EVENTS).toContain('gift_card.redeemed');
    expect(GIFT_CARD_EVENTS).toContain('gift_card.cancelled');
    expect(GIFT_CARD_EVENTS).toContain('gift_card.balance_changed');
  });

  it('never exposes card codes through the public card view', () => {
    const view = publicCardView(
      {
        id: 1,
        card_number: 'WMPC-GC-123',
        status: 'ACTIVE',
        amount: 5000,
        currency: 'NGN',
        environment: 'SANDBOX',
        issued_at: new Date(),
        expires_at: null,
        activated_at: new Date(),
        redeemed_at: null,
        created_at: new Date(),
      },
      { balance: 5000, redeemed: 0 },
    );
    const json = JSON.stringify(view);
    expect(json).not.toMatch(/code/i);
    expect(json).not.toMatch(/pin/i);
    expect(json).not.toMatch(/hash/i);
    expect(view.balance).toBe(5000);
  });

  it('requires well-formed Idempotency-Key headers', () => {
    expect(() => requireIdempotencyKey({})).toThrow(/IDEMPOTENCY_KEY_REQUIRED|Idempotency-Key/);
    expect(() => requireIdempotencyKey({ 'idempotency-key': 'short' })).toThrow();
    expect(requireIdempotencyKey({ 'idempotency-key': 'order-2026-10-23-001' })).toBe('order-2026-10-23-001');
  });

  it('rejects cross-environment record access', () => {
    const sandboxPrincipal = { environment: 'SANDBOX' } as never;
    const prodPrincipal = { environment: 'PRODUCTION' } as never;
    expect(() => assertEnvironmentAccess(sandboxPrincipal, 'PRODUCTION')).toThrow();
    expect(() => assertEnvironmentAccess(prodPrincipal, 'SANDBOX')).toThrow();
    expect(() => assertEnvironmentAccess(sandboxPrincipal, 'SANDBOX')).not.toThrow();
    expect(() => assertEnvironmentAccess(prodPrincipal, 'PRODUCTION')).not.toThrow();
  });

  it('hashes request bodies deterministically for idempotency', () => {
    expect(hashRequestBody({ a: 1, b: 2 })).toBe(hashRequestBody({ a: 1, b: 2 }));
    expect(hashRequestBody({ a: 1 })).not.toBe(hashRequestBody({ a: 2 }));
  });

  it('pins the public API route wiring (mount order, scopes, numeric ids)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(__dirname, '..');
    const index = fs.readFileSync(path.join(root, 'src', 'routes', 'index.ts'), 'utf8');
    // Public API router must mount BEFORE the session-auth platform router.
    expect(index.indexOf("router.use('/gift-cards', giftCardPublicApiRoutes)"))
      .toBeLessThan(index.indexOf("router.use('/gift-cards', giftCardPlatformRoutes)"));
    expect(index).toContain("router.use('/developers', developerApiRoutes)");

    const routes = fs.readFileSync(path.join(root, 'src', 'routes', 'giftCardPublicApi.routes.ts'), 'utf8');
    expect(routes).toContain("requireDeveloperApi('gift_cards:write')"); // issue + cancel
    expect(routes).toContain("requireDeveloperApi('gift_cards:redeem')");
    expect(routes).toContain("requireDeveloperApi('gift_cards:read')");
    expect(routes).toContain("requireDeveloperApi('gift_cards:refund')"); // reversal
    // Non-numeric :id segments must fall through (never shadow /mine, /policy).
    expect(routes).toContain('numericIdOnly');
  });
});

/* ================================================================== *
 * DB-backed behaviour (real PostgreSQL)
 * ================================================================== */

describeDb('gift card public API — database', () => {
  let sandboxKey = '';
  let prodKey = '';
  let otherKey = '';
  let sandboxKeyId = 0;
  let prodKeyId = 0;
  const sandboxActor = (): ApiActor => ({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX' });

  beforeAllDb(async () => {
    resetDeveloperApiRateState();
    const users: Array<[number, string]> = [
      [DEV_SANDBOX, 'gcapi-sandbox'],
      [DEV_PROD, 'gcapi-prod'],
      [DEV_OTHER, 'gcapi-other'],
    ];
    const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
    const roleId = roles.find((r) => r.name === 'CUSTOMER')?.id ?? roles[0]?.id;
    for (const [id, slug] of users) {
      await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
        VALUES (${id}, 1, '${slug}-${id}@example.test', 'x', 'Gift', 'Developer', ${roleId}, 'ACTIVE', true, NOW())
        ON CONFLICT (id) DO NOTHING`);
    }
    // Production access requires an approved developer application.
    await raw(`INSERT INTO developer_accounts (tenant_id, user_id, organization_name, verified, production_issuance_enabled)
      VALUES (1, ${DEV_PROD}, 'GC API Prod Org', true, true)
      ON CONFLICT (user_id) DO UPDATE SET verified = true, production_issuance_enabled = true`);
    // Production issuance is wallet-funded (face value is debited).
    await raw(`INSERT INTO wallets (tenant_id, user_id, balance, currency, updated_at)
      VALUES (1, ${DEV_PROD}, 100000, 'NGN', NOW())
      ON CONFLICT (user_id) DO UPDATE SET balance = 100000`);
    await raw(`INSERT INTO developer_accounts (tenant_id, user_id, organization_name, verified)
      VALUES (1, ${DEV_SANDBOX}, 'GC API Sandbox Org', false)
      ON CONFLICT (user_id) DO UPDATE SET verified = false`);

    const s = await createScopedApiKey(DEV_SANDBOX, { name: `sandbox-app-${uniq()}`, scopes: ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read'], environment: 'SANDBOX' });
    sandboxKey = s.rawKey;
    sandboxKeyId = s.apiKey.id;
    const p = await createScopedApiKey(DEV_PROD, { name: `prod-app-${uniq()}`, scopes: ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read'], environment: 'PRODUCTION' });
    prodKey = p.rawKey;
    prodKeyId = p.apiKey.id;
    // Read-only SANDBOX key for least-privilege checks (sandbox needs no
    // production approval, so scope enforcement is what's under test).
    const o = await createScopedApiKey(DEV_OTHER, { name: `other-app-${uniq()}`, scopes: ['gift_cards:read'], environment: 'SANDBOX' });
    otherKey = o.rawKey;
  });

  afterAllDb(async () => {
    // Best-effort cleanup of rows created via the API (independent of asserts).
    await raw(`DELETE FROM webhook_deliveries WHERE event_type LIKE 'gift_card.%'`).catch(() => undefined);
    await raw(`DELETE FROM api_idempotency_keys WHERE api_key_id IN (${sandboxKeyId}, ${prodKeyId})`).catch(() => undefined);
    await raw(`DELETE FROM api_keys WHERE user_id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER})`).catch(() => undefined);
    await raw(`DELETE FROM gift_cards WHERE issuer_user_id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER})`).catch(() => undefined);
    await raw(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER}))`).catch(() => undefined);
    await raw(`DELETE FROM wallets WHERE user_id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER})`).catch(() => undefined);
    await raw(`DELETE FROM developer_accounts WHERE user_id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER})`).catch(() => undefined);
    await raw(`DELETE FROM users WHERE id IN (${DEV_SANDBOX}, ${DEV_PROD}, ${DEV_OTHER})`).catch(() => undefined);
  });

  /* ---------------- authentication ---------------- */

  itDb('auth: valid key authenticates with scopes and environment', async () => {
    resetDeveloperApiRateState();
    const guard = requireDeveloperApi('gift_cards:read');
    const r = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${sandboxKey}` } }), r.res, r.next);
    expect(r.captured.error).toBeUndefined();
  });

  itDb('auth: missing/invalid/revoked keys are rejected uniformly', async () => {
    resetDeveloperApiRateState();
    const guard = requireDeveloperApi('gift_cards:read');

    const noKey = guardRunner();
    await guard(fakeReq(), noKey.res, noKey.next);
    expect((noKey.captured.error as { statusCode?: number })?.statusCode).toBe(401);

    const badKey = guardRunner();
    await guard(fakeReq({ headers: { authorization: 'Bearer wmck_deadbeefdeadbeefdeadbeefdeadbeef' } }), badKey.res, badKey.next);
    expect((badKey.captured.error as { statusCode?: number })?.statusCode).toBe(401);

    // Revoke then immediately unusable (instant revocation).
    await revokeScopedApiKey(DEV_SANDBOX, sandboxKeyId);
    const revoked = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${sandboxKey}` } }), revoked.res, revoked.next);
    expect((revoked.captured.error as { statusCode?: number })?.statusCode).toBe(401);
    // Re-issue a working sandbox key for later tests.
    const s = await createScopedApiKey(DEV_SANDBOX, { name: `sandbox-app-2-${uniq()}`, scopes: ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read'], environment: 'SANDBOX' });
    sandboxKey = s.rawKey;
    sandboxKeyId = s.apiKey.id;
  });

  itDb('auth: insufficient scope is 403 (least privilege)', async () => {
    resetDeveloperApiRateState();
    const guard = requireDeveloperApi('gift_cards:redeem'); // otherKey only has read
    const r = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${otherKey}` } }), r.res, r.next);
    expect((r.captured.error as { statusCode?: number })?.statusCode).toBe(403);
    expect((r.captured.error as { code?: string })?.code).toBe('INSUFFICIENT_SCOPE');
  });

  itDb('auth: sandbox credential cannot reach production', async () => {
    resetDeveloperApiRateState();
    const guard = requireDeveloperApi('gift_cards:read');
    const r = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${sandboxKey}`, 'x-wmpc-environment': 'production' } }), r.res, r.next);
    expect((r.captured.error as { code?: string })?.code).toBe('ENVIRONMENT_FORBIDDEN');
  });

  itDb('auth: brute-force attempts are throttled per client', async () => {
    resetDeveloperApiRateState();
    const guard = requireDeveloperApi('gift_cards:read');
    let last: GuardResult['error'];
    for (let i = 0; i < 12; i++) {
      const r = guardRunner();
      await guard(fakeReq({ headers: { authorization: 'Bearer wmck_badbadbadbadbadbadbadbadbadbadbad' }, ip: '10.9.9.9' }), r.res, r.next);
      last = r.captured.error;
    }
    expect((last as { statusCode?: number })?.statusCode).toBe(429);
    resetDeveloperApiRateState();
  });

  /* ---------------- issuance + read + validate ---------------- */

  itDb('issue: creates an authoritative sandbox card with no code exposure', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 25000, currency: 'NGN' });
    expect(card.id).toBeGreaterThan(0);
    expect(card.status).toBe('ACTIVE');
    expect(card.balance).toBe(25000);
    expect(card.environment).toBe('SANDBOX');
    expect(JSON.stringify(card)).not.toMatch(/code_hash|pin_hash|"code"/);

    // Same row visible through the marketplace tables (no duplicate engine).
    const rows = await rawRows<{ id: number; status: string; environment: string }>(`SELECT id, status, environment FROM gift_cards WHERE id = ${card.id}`);
    expect(rows[0].status).toBe('ACTIVE');
    expect(rows[0].environment).toBe('SANDBOX');

    const validated = await validateCard(sandboxActor(), { cardId: card.id, amount: 1000 });
    expect(validated.valid).toBe(true);
  });

  itDb('validate: distinguishes insufficient / mismatched currency without mutating', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 5000, currency: 'NGN' });
    const before = await validateCard(sandboxActor(), { cardId: card.id });

    const insufficient = await validateCard(sandboxActor(), { cardId: card.id, amount: 9999 });
    expect(insufficient.valid).toBe(false);
    expect(insufficient.code).toBe('INSUFFICIENT_BALANCE');

    const wrongCurrency = await validateCard(sandboxActor(), { cardId: card.id, currency: 'USD' });
    expect(wrongCurrency.valid).toBe(false);
    expect(wrongCurrency.code).toBe('GIFT_CARD_CURRENCY_MISMATCH');

    const after = await validateCard(sandboxActor(), { cardId: card.id });
    expect(after.balance).toBe(before.balance); // validate is non-mutating

    const missing = await validateCard(sandboxActor(), { cardId: 99999999 });
    expect(missing.valid).toBe(false);
    expect(missing.code).toBe('NOT_FOUND');
  });

  itDb('environment: production records are unreachable from sandbox keys and vice versa', async () => {
    const sandboxCard = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 1000 });
    const prodCard = await issueCard({ userId: DEV_PROD, apiKeyId: prodKeyId, environment: 'PRODUCTION', amount: 1000 });

    // Production issuance is funded from the developer wallet (no free value).
    expect(prodCard.funding.source).toBe('DEVELOPER_WALLET');
    expect(prodCard.funding.amount_debited).toBe(1000);

    // Same developer, wrong environment → ENVIRONMENT_FORBIDDEN.
    await expect(getCardCross({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'PRODUCTION' }, sandboxCard.id)).rejects.toThrow(/production/i);
    await expect(getCardCross({ userId: DEV_PROD, apiKeyId: prodKeyId, environment: 'SANDBOX' }, prodCard.id)).rejects.toThrow(/sandbox/i);
    // Another developer → indistinguishable from a nonexistent card.
    await expect(getCardCross({ userId: DEV_OTHER, apiKeyId: sandboxKeyId, environment: 'SANDBOX' }, sandboxCard.id)).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  /* ---------------- redemption ---------------- */

  itDb('redeem: goes through the authoritative service and returns a unique reference', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 10000, currency: 'NGN' });
    const result = await redeemCardForApi({
      cardId: card.id,
      amount: 3000,
      environment: 'SANDBOX',
      apiKeyId: sandboxKeyId,
      actorUserId: DEV_SANDBOX,
    });
    expect(result.transaction_reference).toMatch(/^WGC-R-/);
    expect(result.status).toBe('PARTIAL');
    expect(result.balance_after).toBe(7000);

    // The redemption exists in the marketplace ledger.
    const rows = await rawRows<{ reference: string; amount: string; status: string }>(
      `SELECT reference, amount, status FROM gift_card_redemptions WHERE card_id = ${card.id}`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].reference).toBe(result.transaction_reference);
    expect(Number(rows[0].amount)).toBe(3000);
  });

  itDb('redeem: double-redemption race cannot overspend (atomic claim)', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 1000, currency: 'NGN' });
    const attempt = (amount: number) =>
      redeemCardForApi({ cardId: card.id, amount, environment: 'SANDBOX', apiKeyId: sandboxKeyId, actorUserId: DEV_SANDBOX })
        .then(() => 'ok' as const)
        .catch(() => 'failed' as const);
    const results = await Promise.all([attempt(600), attempt(600), attempt(600)]);
    expect(results.filter((r) => r === 'ok')).toHaveLength(1);

    const rows = await rawRows<{ total: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total FROM gift_card_redemptions WHERE card_id = ${card.id} AND status IN ('COMPLETED','PARTIAL')`,
    );
    expect(Number(rows[0].total)).toBeLessThanOrEqual(1000);
  });

  itDb('idempotency: duplicate redeem requests execute exactly once', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 8000, currency: 'NGN' });
    const idemKey = `idem-${uniq()}-0001`;
    const requestHash = hashRequestBody({ card_id: card.id, amount: 2000 });

    const first = await beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey, requestHash });
    expect(first.kind).toBe('CLAIMED');
    const result = await redeemCardForApi({ cardId: card.id, amount: 2000, environment: 'SANDBOX', apiKeyId: sandboxKeyId, actorUserId: DEV_SANDBOX });
    await completeIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey, statusCode: 200, body: result });

    const replay = await beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey, requestHash });
    expect(replay.kind).toBe('REPLAY');
    if (replay.kind === 'REPLAY') {
      expect((replay.stored.body as { transaction_reference: string }).transaction_reference).toBe(result.transaction_reference);
    }

    // Same key + different body → rejected.
    await expect(
      beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey, requestHash: hashRequestBody({ card_id: card.id, amount: 999 }) }),
    ).rejects.toThrow(/IDEMPOTENCY_KEY_REUSE|different request body/);

    // Only ONE redemption was written.
    const rows = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM gift_card_redemptions WHERE card_id = ${card.id}`);
    expect(rows[0].count).toBe('1');
  });

  itDb('idempotency: concurrent duplicates cannot double-execute', async () => {
    const key = `idem-${uniq()}-race`;
    const requestHash = hashRequestBody({ x: 1 });
    const outcomes = await Promise.allSettled([
      beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key, requestHash }),
      beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key, requestHash }),
    ]);
    const claimed = outcomes.filter((o) => o.status === 'fulfilled' && o.value.kind === 'CLAIMED');
    expect(claimed).toHaveLength(1);
  });

  itDb('idempotency: failed execution releases the claim for retry', async () => {
    const key = `idem-${uniq()}-fail`;
    const requestHash = hashRequestBody({ y: 1 });
    const claim = await beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key, requestHash });
    expect(claim.kind).toBe('CLAIMED');
    await releaseIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key });
    const retry = await beginIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key, requestHash });
    expect(retry.kind).toBe('CLAIMED');
    await releaseIdempotent({ apiKeyId: sandboxKeyId, endpoint: 'POST /gift-cards/redeem', idemKey: key });
  });

  /* ---------------- cancellation + transactions ---------------- */

  itDb('cancel: only the issuing application may cancel, via lifecycle rules', async () => {
    const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 1500, currency: 'NGN' });

    // Another application cannot cancel.
    await expect(
      cancelCard({ cardId: card.id, actorUserId: DEV_OTHER, apiKeyId: sandboxKeyId, environment: 'SANDBOX' }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });

    const cancelled = await cancelCard({ cardId: card.id, actorUserId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', reason: 'customer request' });
    expect(cancelled.status).toBe('REVOKED');

    // Terminal state: cannot cancel twice.
    await expect(
      cancelCard({ cardId: card.id, actorUserId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX' }),
    ).rejects.toThrow(/transition|cannot/i);

    // Cancelled card is not redeemable or valid.
    const validated = await validateCard(sandboxActor(), { cardId: card.id });
    expect(validated.valid).toBe(false);
    await expect(
      redeemCardForApi({ cardId: card.id, amount: 100, environment: 'SANDBOX', apiKeyId: sandboxKeyId, actorUserId: DEV_SANDBOX }),
    ).rejects.toThrow();
  });

  itDb('transactions: scoped to the issuing application only', async () => {
    const mine = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 9000, currency: 'NGN' });
    await redeemCardForApi({ cardId: mine.id, amount: 4000, environment: 'SANDBOX', apiKeyId: sandboxKeyId, actorUserId: DEV_SANDBOX });

    const { items: rows } = await listTransactions({ actorUserId: DEV_SANDBOX, environment: 'SANDBOX' });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.transaction_reference)).toBe(true);
    expect(rows.some((r) => r.card_id === mine.id)).toBe(true);

    // Another developer cannot see this card's history.
    await expect(
      listTransactions({ actorUserId: DEV_OTHER, environment: 'SANDBOX', cardId: mine.id }),
    ).rejects.toThrow(/not found/i);
  });

  /* ---------------- tenant isolation ---------------- */

  itDb('tenant RLS: idempotency responses and webhook payloads cannot cross tenant boundaries', async () => {
    const suffix = uniq().replace(/[^a-zA-Z0-9]/g, '');
    const idemKey = `rls-${suffix}`;
    const eventOne = `evt_rls_one_${suffix}`;
    const eventTwo = `evt_rls_two_${suffix}`;
    const context = (tenantId: number) => ({
      tenantId,
      userId: null,
      platformRole: 'CUSTOMER',
      tenantRole: null,
      serviceIdentity: 'vitest.gift-card-api-rls',
      requestId: undefined,
    });
    const execute = (tenantId: number, sql: string) => withTenantContext(context(tenantId), (tx) =>
      (tx as unknown as { $executeRawUnsafe: (query: string) => Promise<number> }).$executeRawUnsafe(sql));
    const query = <T>(tenantId: number, sql: string) => withTenantContext(context(tenantId), (tx) =>
      (tx as unknown as { $queryRawUnsafe: (query: string) => Promise<T[]> }).$queryRawUnsafe(sql));

    try {
      for (const tenantId of [1, 2]) {
        await execute(tenantId, `INSERT INTO api_idempotency_keys
          (tenant_id, api_key_id, endpoint, idem_key, request_hash, status_code, response_body, expires_at)
          VALUES (${tenantId}, ${980000 + tenantId}, '/gift-cards', '${idemKey}', 'hash-${tenantId}', 200, '{"tenant":${tenantId}}'::jsonb, NOW() + INTERVAL '1 day')`);
        await execute(tenantId, `INSERT INTO webhook_deliveries
          (tenant_id, endpoint_id, event_id, event_type, payload)
          VALUES (${tenantId}, ${970000 + tenantId}, '${tenantId === 1 ? eventOne : eventTwo}', 'gift_card.created', '{"tenant":${tenantId}}'::jsonb)`);
      }

      expect(await query<{ tenant_id: number }>(1, `SELECT tenant_id FROM api_idempotency_keys WHERE idem_key = '${idemKey}'`)).toEqual([{ tenant_id: 1 }]);
      expect(await query<{ tenant_id: number }>(2, `SELECT tenant_id FROM api_idempotency_keys WHERE idem_key = '${idemKey}'`)).toEqual([{ tenant_id: 2 }]);
      expect(await query<{ event_id: string }>(1, `SELECT event_id FROM webhook_deliveries WHERE event_id IN ('${eventOne}', '${eventTwo}')`)).toEqual([{ event_id: eventOne }]);
      expect(await query<{ event_id: string }>(2, `SELECT event_id FROM webhook_deliveries WHERE event_id IN ('${eventOne}', '${eventTwo}')`)).toEqual([{ event_id: eventTwo }]);

      expect(await execute(1, `UPDATE api_idempotency_keys SET status_code = 299 WHERE idem_key = '${idemKey}' AND tenant_id = 2`)).toBe(0);
      expect(await execute(1, `DELETE FROM webhook_deliveries WHERE event_id = '${eventTwo}'`)).toBe(0);
      await expect(execute(1, `INSERT INTO webhook_deliveries
        (tenant_id, endpoint_id, event_id, event_type, payload)
        VALUES (2, 970002, 'evt_rls_denied_${suffix}', 'gift_card.created', '{}'::jsonb)`)).rejects.toThrow(/row-level security/i);
    } finally {
      await raw(`DELETE FROM api_idempotency_keys WHERE idem_key = '${idemKey}'`);
      await raw(`DELETE FROM webhook_deliveries WHERE event_id IN ('${eventOne}', '${eventTwo}', 'evt_rls_denied_${suffix}')`);
    }
  });

  it('background idempotency cleanup retains worker access under FORCE RLS', async () => {
    const suffix = uniq().replace(/[^a-zA-Z0-9]/g, '');
    const keys = [`expired-one-${suffix}`, `expired-two-${suffix}`];
    try {
      for (const [index, tenantId] of [1, 2].entries()) {
        await raw(`INSERT INTO api_idempotency_keys
          (tenant_id, api_key_id, endpoint, idem_key, request_hash, status_code, response_body, expires_at)
          VALUES (${tenantId}, ${960000 + tenantId}, '/gift-cards', '${keys[index]}', 'hash', 200, '{}'::jsonb, NOW() - INTERVAL '1 hour')`);
      }
      // Deliberately no runInTenant wrapper: this is the ambient-free worker path.
      expect(await sweepExpiredIdempotencyKeys()).toBeGreaterThanOrEqual(2);
      const remaining = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM api_idempotency_keys WHERE idem_key IN ('${keys[0]}', '${keys[1]}')`);
      expect(Number(remaining[0].count)).toBe(0);
    } finally {
      await raw(`DELETE FROM api_idempotency_keys WHERE idem_key IN ('${keys[0]}', '${keys[1]}')`);
    }
  });

  it('background webhook retry reads and updates a due tenant delivery under FORCE RLS', async () => {
    const suffix = uniq().replace(/[^a-zA-Z0-9]/g, '');
    const eventId = `evt_worker_${suffix}`;
    let endpointId = 0;
    try {
      const endpoint = await rawRows<{ id: number }>(`INSERT INTO webhook_endpoints
        (tenant_id, user_id, url, events, secret, is_active)
        VALUES (1, ${DEV_SANDBOX}, 'http://127.0.0.1:9/unused', ARRAY['gift_card.created'], 'whsec_${suffix}', false)
        RETURNING id`);
      endpointId = endpoint[0].id;
      await raw(`INSERT INTO webhook_deliveries
        (tenant_id, endpoint_id, event_id, event_type, payload, next_retry_at)
        VALUES (1, ${endpointId}, '${eventId}', 'gift_card.created', '{}'::jsonb, NOW() - INTERVAL '1 minute')`);

      // Deliberately no runInTenant wrapper: this is the ambient-free worker path.
      const result = await retryDueWebhookDeliveries();
      expect(result.attempted).toBeGreaterThanOrEqual(1);
      const deliveries = await rawRows<{ status: string; attempts: number }>(`SELECT status, attempts FROM webhook_deliveries WHERE event_id = '${eventId}'`);
      // Disabled endpoints are dead-lettered before an HTTP attempt is made.
      expect(deliveries).toEqual([{ status: 'DEAD', attempts: 0 }]);
    } finally {
      await raw(`DELETE FROM webhook_deliveries WHERE event_id = '${eventId}'`);
      if (endpointId) await raw(`DELETE FROM webhook_endpoints WHERE id = ${endpointId}`);
    }
  });

  /* ---------------- webhooks ---------------- */

  itDb('webhooks: signed delivery with event id reaches the registered endpoint', async () => {
    const received: Array<{ body: string; signature: string; timestamp: string; eventId: string; type: string }> = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        received.push({
          body,
          signature: String(req.headers['x-wmpc-signature'] ?? '').replace(/^v1=/, ''),
          timestamp: String(req.headers['x-wmpc-timestamp'] ?? ''),
          eventId: String(req.headers['x-wmpc-event-id'] ?? ''),
          type: String(req.headers['x-wmpc-event-type'] ?? ''),
        });
        res.statusCode = 200;
        res.end('ok');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;

    try {
      const { createWebhook } = await import('../src/services/developerPlatform.service.js');
      const hook = await createWebhook(DEV_SANDBOX, {
        url: `http://127.0.0.1:${port}/hook`,
        // gift_card.cancelled is deliberately NOT subscribed.
        events: ['gift_card.created', 'gift_card.redeemed', 'gift_card.balance_changed'],
      });

      const card = await issueCard({ userId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX', amount: 3000, currency: 'NGN' });
      // issuance fires created + activated; wait for the async fan-out
      await new Promise((resolve) => setTimeout(resolve, 400));
      await redeemCardForApi({ cardId: card.id, amount: 1000, environment: 'SANDBOX', apiKeyId: sandboxKeyId, actorUserId: DEV_SANDBOX });
      await new Promise((resolve) => setTimeout(resolve, 400));

      expect(received.length).toBeGreaterThanOrEqual(2);
      const created = received.find((r) => r.type === 'gift_card.created');
      expect(created).toBeTruthy();
      // Signature verifies against the registered secret (timestamp-bound).
      expect(verifyGiftCardWebhook(created!.body, created!.timestamp, created!.signature, hook.secret)).toBe(true);
      // Event id present (receiver dedupe key) and stable in the payload.
      expect(created!.eventId).toMatch(/^evt_/);
      expect(JSON.parse(created!.body).event_id).toBe(created!.eventId);
      // Minimal payload: no sensitive card data.
      expect(created!.body).not.toMatch(/code_hash|pin_hash|"code"/);

      // Deliveries recorded with attempt bookkeeping.
      const deliveries = await rawRows<{ event_type: string; status: string; attempts: number }>(
        `SELECT event_type, status, attempts FROM webhook_deliveries WHERE endpoint_id = ${hook.webhook.id}`,
      );
      expect(deliveries.length).toBeGreaterThanOrEqual(2);
      expect(deliveries.every((d) => d.status === 'DELIVERED' || d.status === 'FAILED')).toBe(true);

      // Unsubscribed event types are NOT delivered.
      const deliveredBefore = deliveries.length;
      await cancelCard({ cardId: card.id, actorUserId: DEV_SANDBOX, apiKeyId: sandboxKeyId, environment: 'SANDBOX' });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(received.some((r) => r.type === 'gift_card.cancelled')).toBe(false);
      const deliveredAfter = await rawRows<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM webhook_deliveries WHERE endpoint_id = ${hook.webhook.id}`,
      );
      expect(Number(deliveredAfter[0].count)).toBe(deliveredBefore);
    } finally {
      server.close();
    }
  });

  /* ---------------- developer identity + key lifecycle ---------------- */

  itDb('developers/me: returns account + masked keys and webhook config', async () => {
    const me = await getDeveloperMe(DEV_PROD);
    expect(me.user_id).toBe(DEV_PROD);
    expect(me.approved_for_production).toBe(true);
    expect(me.api_keys.length).toBeGreaterThan(0);
    const key = me.api_keys.find((k) => k.id === prodKeyId)!;
    expect(key.key_prefix).toMatch(/^wmck_/);
    expect(JSON.stringify(me)).not.toMatch(/key_hash/);
    expect(me.webhooks.every((w) => !('secret' in w))).toBe(true);
  });

  itDb('rotation: new secret shown once; old credential dies immediately', async () => {
    resetDeveloperApiRateState();
    const created = await createScopedApiKey(DEV_SANDBOX, { name: `rotate-me-${uniq()}`, scopes: ['gift_cards:read'], environment: 'SANDBOX' });
    const guard = requireDeveloperApi('gift_cards:read');

    // Old secret works.
    const ok = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${created.rawKey}` } }), ok.res, ok.next);
    expect(ok.captured.error).toBeUndefined();

    const rotated = await rotateApiKey(DEV_SANDBOX, created.apiKey.id);
    expect(rotated.rawKey).not.toBe(created.rawKey);
    expect(rotated.rawKey).toMatch(/^wmck_/);

    // Old secret is dead; new secret works.
    const dead = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${created.rawKey}` } }), dead.res, dead.next);
    expect((dead.captured.error as { statusCode?: number })?.statusCode).toBe(401);

    const live = guardRunner();
    await guard(fakeReq({ headers: { authorization: `Bearer ${rotated.rawKey}` } }), live.res, live.next);
    expect(live.captured.error).toBeUndefined();
  });

  itDb('audit: security-sensitive actions are recorded', async () => {
    const rows = await rawRows<{ action_type: string }>(
      `SELECT action_type FROM audit_logs WHERE user_id IN (${DEV_SANDBOX}, ${DEV_PROD}) AND (action_type LIKE 'gift_card_api_%' OR action_type LIKE 'api_key_%')`,
    );
    const actions = new Set(rows.map((r) => r.action_type));
    expect(actions.has('gift_card_api_issued')).toBe(true);
    expect(actions.has('gift_card_api_redeemed')).toBe(true);
    expect(actions.has('api_key_created')).toBe(true);
    expect(actions.has('api_key_rotated')).toBe(true);
    expect(actions.has('api_key_revoked')).toBe(true);
  });
});

/** Cross-environment read used inside the DB suite. */
async function getCardCross(actor: ApiActor, cardId: number) {
  const { getCard } = await import('../src/services/giftCardPublicApi.service.js');
  return getCard(actor, cardId);
}
