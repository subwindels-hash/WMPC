import { describe, expect, it } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { requireDeveloperApi, resetDeveloperApiRateState, SANDBOX_SIMULATIONS } from '../src/middleware/developerApiAuth.middleware.js';
import { assertWebhookUrl, isPrivateAddress, normalizeWebhookEvents } from '../src/services/giftCardWebhook.service.js';
import {
  issueCard,
  getCard,
  getCardBalanceView,
  validateCard,
  redeemCardForApi,
  reverseRedemption,
  cancelCard,
  listTransactions,
  provisionSandboxTestCards,
  createScopedApiKey,
  getDeveloperMe,
  getDeveloperUsage,
  resetCodeAttemptState,
  CODE_FAILURE_LIMIT,
  SANDBOX_TEST_PIN,
  type ApiActor,
} from '../src/services/giftCardPublicApi.service.js';
import { configureDeveloperAccount } from '../src/services/giftCardApiAdmin.service.js';

/**
 * Gift Card Public API — security hardening (audit follow-up).
 *
 *  • Per-application data scoping: a developer can act on a card by id only
 *    if THEY issued it (previously any sandbox key could read/redeem/cancel
 *    any card by guessing sequential ids). Everything else is a uniform 404.
 *  • Holder access requires the secret card code (+ PIN); assigned cards are
 *    never redeemable by an integration; code guessing is throttled + audited.
 *  • Reversals (refunds) of the developer's own redemptions: atomic, bounded
 *    by the original amount and face value, never double-applied.
 *  • Production issuance is funded from the developer wallet (face value is
 *    debited exactly once); cancellation returns the unredeemed balance.
 *  • Account kill switches, HTTPS enforcement, RateLimit headers, sandbox
 *    simulations, webhook destination (SSRF) validation, admin governance.
 *
 * Owned id range: 8693xx.
 */

const DEV_A = 869301; // sandbox developer (issuer)
const DEV_B = 869302; // unrelated sandbox developer
const DEV_P = 869303; // production developer, issuance enabled + funded
const DEV_Q = 869304; // production developer, issuance NOT enabled
const CUSTOMER = 869305;
const ADMIN = 869306;

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}
async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

function fakeReq(overrides: Record<string, unknown> = {}) {
  return { headers: {}, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' }, secure: false, ...overrides } as never;
}
function fakeRes() {
  const headers: Record<string, string> = {};
  return { headers, res: { headersSent: false, setHeader: (k: string, v: string) => { headers[k.toLowerCase()] = String(v); } } as never };
}
async function runGuard(scope: string, req: unknown) {
  const out: { error?: { statusCode?: number; code?: string } } = {};
  const { headers, res } = fakeRes();
  await requireDeveloperApi(scope)(req as never, res, (e?: unknown) => { out.error = e as never; });
  return { error: out.error, headers };
}
async function withNodeEnv<T>(value: string, fn: () => Promise<T>): Promise<T> {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = value;
  try { return await fn(); } finally { process.env.NODE_ENV = previous; }
}

/* ================================================================== *
 * Pure contracts
 * ================================================================== */

describe('gift card API hardening — pure contracts', () => {
  it('classifies private / loopback / link-local addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) expect(isPrivateAddress(ip)).toBe(false);
  });

  it('webhook URLs: production requires public HTTPS; local http allowed only outside production', async () => {
    await withNodeEnv('production', async () => {
      expect(() => assertWebhookUrl('http://example.com/hook')).toThrow(/HTTPS/);
      expect(() => assertWebhookUrl('https://127.0.0.1/hook')).toThrow(/publicly reachable/);
      expect(() => assertWebhookUrl('https://169.254.169.254/latest/meta-data')).toThrow(/publicly reachable/);
      expect(() => assertWebhookUrl('https://localhost/hook')).toThrow(/publicly reachable/);
      expect(() => assertWebhookUrl('https://user:pass@example.com/hook')).toThrow(/credentials/);
      expect(assertWebhookUrl('https://hooks.example.com/wmpc')).toBe('https://hooks.example.com/wmpc');
    });
    await withNodeEnv('test', async () => {
      expect(assertWebhookUrl('http://127.0.0.1:9999/hook')).toContain('127.0.0.1');
      expect(() => assertWebhookUrl('http://example.com/hook')).toThrow(/HTTPS/);
      expect(() => assertWebhookUrl('not a url')).toThrow(/absolute URL/);
    });
  });

  it('webhook subscriptions accept only supported gift_card events', () => {
    expect(normalizeWebhookEvents(undefined)).toEqual(['*']);
    expect(normalizeWebhookEvents(['gift_card.redeemed', 'gift_card.redeemed'])).toEqual(['gift_card.redeemed']);
    expect(() => normalizeWebhookEvents(['order.created'])).toThrow(/Unsupported/);
  });

  it('defines the documented sandbox simulations', () => {
    expect(Object.keys(SANDBOX_SIMULATIONS).sort()).toEqual(['internal_error', 'rate_limited', 'service_unavailable', 'timeout']);
    expect(SANDBOX_SIMULATIONS.service_unavailable.status).toBe(503);
  });

  it('pins admin route gating: grants are SUPER_ADMIN only', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const routes = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'routes', 'giftCardApiAdmin.routes.ts'), 'utf8');
    expect(routes).toContain("router.post('/apps/:userId/approval', superAdminOnly");
    expect(routes).toContain("router.patch('/apps/:userId', superAdminOnly");
    expect(routes).toContain("router.patch('/keys/:keyId', superAdminOnly");
    const publicRoutes = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'routes', 'giftCardPublicApi.routes.ts'), 'utf8');
    expect(publicRoutes.indexOf("'/redemptions/:reference/reverse'")).toBeLessThan(publicRoutes.indexOf("'/:id'"));
    expect(publicRoutes.indexOf("'/sandbox/test-cards'")).toBeLessThan(publicRoutes.indexOf("'/:id'"));
  });
});

/* ================================================================== *
 * DB-backed
 * ================================================================== */

describeDb('gift card API hardening — database', () => {
  const ALL_SCOPES = ['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'gift_cards:refund', 'developers:read'];
  let keyA = { id: 0, raw: '' };
  let keyB = { id: 0, raw: '' };
  let keyP = { id: 0, raw: '' };
  let keyQ = { id: 0, raw: '' };
  const A = (): ApiActor => ({ userId: DEV_A, apiKeyId: keyA.id, environment: 'SANDBOX' });
  const B = (): ApiActor => ({ userId: DEV_B, apiKeyId: keyB.id, environment: 'SANDBOX' });
  const P = (): ApiActor => ({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION' });
  const issueA = (amount: number, extra: Record<string, unknown> = {}) =>
    issueCard({ userId: DEV_A, apiKeyId: keyA.id, environment: 'SANDBOX', amount, currency: 'NGN', ...extra });
  const redeemAs = (actor: ApiActor, input: { cardId?: number; code?: string; amount: number; pin?: string; customerUserId?: number }) =>
    redeemCardForApi({ ...input, environment: actor.environment, apiKeyId: actor.apiKeyId, actorUserId: actor.userId });
  const walletBalance = async (userId: number) =>
    Number((await rawRows<{ balance: string }>(`SELECT balance::text FROM wallets WHERE user_id = ${userId}`))[0]?.balance ?? 0);
  const codeOf = async (cardId: number) =>
    (await rawRows<{ code: string }>(`SELECT code FROM gift_cards WHERE id = ${cardId}`))[0].code;

  beforeAllDb(async () => {
    resetDeveloperApiRateState();
    resetCodeAttemptState();
    const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
    const roleId = roles.find((r) => r.name === 'CUSTOMER')?.id ?? roles[0]?.id;
    for (const id of [DEV_A, DEV_B, DEV_P, DEV_Q, CUSTOMER, ADMIN]) {
      await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
        VALUES (${id}, 1, 'gchard-${id}@example.test', 'x', 'Hardening', 'Test', ${roleId}, 'ACTIVE', true, NOW())
        ON CONFLICT (id) DO NOTHING`);
    }
    for (const [id, verified, issuance] of [[DEV_A, false, false], [DEV_B, false, false], [DEV_P, true, true], [DEV_Q, true, false]] as const) {
      await raw(`INSERT INTO developer_accounts (tenant_id, user_id, organization_name, verified, production_issuance_enabled)
        VALUES (1, ${id}, 'Hardening Org ${id}', ${verified}, ${issuance})
        ON CONFLICT (user_id) DO UPDATE SET verified = ${verified}, production_issuance_enabled = ${issuance},
          api_access_enabled = true, sandbox_access_enabled = true, max_issue_amount = NULL, daily_issue_limit = NULL, allowed_currencies = ARRAY['NGN']`);
    }
    await raw(`INSERT INTO wallets (tenant_id, user_id, balance, currency, updated_at)
      VALUES (1, ${DEV_P}, 50000, 'NGN', NOW()) ON CONFLICT (user_id) DO UPDATE SET balance = 50000, is_frozen = false`);
    await raw(`INSERT INTO wallets (tenant_id, user_id, balance, currency, updated_at)
      VALUES (1, ${DEV_Q}, 50000, 'NGN', NOW()) ON CONFLICT (user_id) DO UPDATE SET balance = 50000`);

    const mk = async (userId: number, environment: 'SANDBOX' | 'PRODUCTION') => {
      const k = await createScopedApiKey(userId, { name: `hardening-${userId}-${uniq()}`, scopes: ALL_SCOPES, environment });
      return { id: k.apiKey.id, raw: k.rawKey };
    };
    keyA = await mk(DEV_A, 'SANDBOX');
    keyB = await mk(DEV_B, 'SANDBOX');
    keyP = await mk(DEV_P, 'PRODUCTION');
    keyQ = await mk(DEV_Q, 'PRODUCTION');
  });

  afterAllDb(async () => {
    const users = [DEV_A, DEV_B, DEV_P, DEV_Q, CUSTOMER, ADMIN].join(', ');
    await raw(`DELETE FROM webhook_endpoints WHERE user_id IN (${users})`).catch(() => undefined);
    await raw(`DELETE FROM api_keys WHERE user_id IN (${users})`).catch(() => undefined);
    await raw(`DELETE FROM gift_cards WHERE issuer_user_id IN (${users})`).catch(() => undefined);
    await raw(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id IN (${users}))`).catch(() => undefined);
    await raw(`DELETE FROM wallets WHERE user_id IN (${users})`).catch(() => undefined);
    await raw(`DELETE FROM developer_accounts WHERE user_id IN (${users})`).catch(() => undefined);
    await raw(`DELETE FROM users WHERE id IN (${users})`).catch(() => undefined);
  });

  /* ---------------- per-application data scoping ---------------- */

  itDb('scoping: another developer cannot read, validate, redeem or cancel a card by id (uniform 404)', async () => {
    const card = await issueA(5000);
    const notFound = { statusCode: 404, code: 'NOT_FOUND' };

    await expect(getCard(B(), card.id)).rejects.toMatchObject(notFound);
    await expect(getCardBalanceView(B(), card.id)).rejects.toMatchObject(notFound);
    await expect(redeemAs(B(), { cardId: card.id, amount: 4000 })).rejects.toMatchObject(notFound);
    await expect(cancelCard({ cardId: card.id, actorUserId: DEV_B, apiKeyId: keyB.id, environment: 'SANDBOX' })).rejects.toMatchObject(notFound);
    const v = await validateCard(B(), { cardId: card.id });
    expect(v).toMatchObject({ valid: false, code: 'NOT_FOUND', card_id: null });
    expect(JSON.stringify(v)).not.toContain(String(card.card_number));
    // Nonexistent ids look identical.
    await expect(getCard(B(), 2_000_000_000)).rejects.toMatchObject(notFound);

    // The issuer still has full access and the balance is untouched.
    expect((await getCardBalanceView(A(), card.id)).balance).toBe(5000);
    const reds = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM gift_card_redemptions WHERE card_id = ${card.id}`);
    expect(reds[0].count).toBe('0');
  });

  itDb('scoping: transactions never include other developers\' activity', async () => {
    const card = await issueA(3000);
    await redeemAs(A(), { cardId: card.id, amount: 1000 });
    const pageB = await listTransactions({ actorUserId: DEV_B, environment: 'SANDBOX' });
    expect(pageB.items.some((r) => r.card_id === card.id)).toBe(false);
    await expect(listTransactions({ actorUserId: DEV_B, environment: 'SANDBOX', cardId: card.id })).rejects.toMatchObject({ statusCode: 404 });
    // Usage counters are per-application.
    const usageB = await getDeveloperUsage(DEV_B);
    expect(JSON.stringify(usageB)).not.toContain(card.transaction_reference);
  });

  /* ---------------- holder access (code) ---------------- */

  itDb('holder: presenting the secret code authorizes validate + redeem for an unassigned card', async () => {
    const card = await issueA(6000);
    const code = await codeOf(card.id);

    const v = await validateCard(B(), { code, amount: 1000 });
    expect(v).toMatchObject({ valid: true, access: 'HOLDER', card_id: card.id, pin_required: false });
    const r = await redeemAs(B(), { code, amount: 1000 });
    expect(r.transaction_reference).toMatch(/^WGC-R-/);
    expect(r.balance_after).toBe(5000);
    // Holder access never grants read-by-id or cancellation.
    await expect(getCard(B(), card.id)).rejects.toMatchObject({ statusCode: 404 });
    // Redemption is attributed to the redeeming credential.
    const rows = await rawRows<{ api_key_id: number }>(`SELECT api_key_id FROM gift_card_redemptions WHERE reference = '${r.transaction_reference}'`);
    expect(rows[0].api_key_id).toBe(keyB.id);
  });

  itDb('holder: a card assigned to a WMPC account cannot be redeemed by an integration', async () => {
    const card = await issueA(4000, { recipientUserId: CUSTOMER });
    const code = await codeOf(card.id);
    await expect(redeemAs(B(), { code, amount: 100 })).rejects.toMatchObject({ statusCode: 403, code: 'GIFT_CARD_OWNERSHIP' });
    expect((await validateCard(B(), { code })).code).toBe('GIFT_CARD_OWNERSHIP');
    // The issuer cannot cancel a customer's stored value either.
    await expect(cancelCard({ cardId: card.id, actorUserId: DEV_A, apiKeyId: keyA.id, environment: 'SANDBOX' })).rejects.toMatchObject({ code: 'GIFT_CARD_ASSIGNED' });
  });

  itDb('anti-enumeration: unknown codes are audited and throttled per credential', async () => {
    resetCodeAttemptState();
    for (let i = 0; i < CODE_FAILURE_LIMIT; i++) {
      const v = await validateCard(B(), { code: `WMPC-NOPE-${i}-${uniq()}` });
      expect(v.code).toBe('NOT_FOUND');
    }
    await expect(validateCard(B(), { code: 'WMPC-NOPE-FINAL' })).rejects.toMatchObject({ statusCode: 429, code: 'CODE_ATTEMPTS_EXCEEDED' });
    await expect(redeemAs(B(), { code: 'WMPC-NOPE-FINAL', amount: 1 })).rejects.toMatchObject({ statusCode: 429 });
    // Other credentials are unaffected.
    const card = await issueA(100);
    expect((await validateCard(A(), { code: await codeOf(card.id) })).valid).toBe(true);
    const audits = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM audit_logs WHERE user_id = ${DEV_B} AND action_type = 'gift_card_api_code_lookup_failed'`);
    expect(Number(audits[0].count)).toBeGreaterThanOrEqual(CODE_FAILURE_LIMIT);
    resetCodeAttemptState();
  });

  /* ---------------- reversals ---------------- */

  itDb('reversal: partial then full; bounded; card returns to ACTIVE; never double-applied', async () => {
    const card = await issueA(2000);
    const red = await redeemAs(A(), { cardId: card.id, amount: 2000 });
    expect(red.status).toBe('COMPLETED');

    const part = await reverseRedemption({ actor: A(), reference: red.transaction_reference, amount: 500, reason: 'item returned' });
    expect(part).toMatchObject({ status: 'PARTIALLY_REVERSED', amount: 500, balance_after: 500 });
    expect(part.transaction_reference).toMatch(/^WGC-V-/);
    expect((await getCard(A(), card.id)).status).toBe('ACTIVE');

    await expect(reverseRedemption({ actor: A(), reference: red.transaction_reference, amount: 1600 })).rejects.toMatchObject({ code: 'REVERSAL_EXCEEDS_REDEMPTION' });
    const rest = await reverseRedemption({ actor: A(), reference: red.transaction_reference });
    expect(rest).toMatchObject({ status: 'REVERSED', amount: 1500, balance_after: 2000, reversed_total: 2000 });
    await expect(reverseRedemption({ actor: A(), reference: red.transaction_reference })).rejects.toMatchObject({ code: 'ALREADY_REVERSED' });

    // Ledger: balance = face − Σ(redemptions incl. negative reversal rows).
    expect((await getCardBalanceView(A(), card.id)).balance).toBe(2000);
    const page = await listTransactions({ actorUserId: DEV_A, environment: 'SANDBOX', cardId: card.id });
    expect(page.items.filter((t) => t.type === 'REVERSAL')).toHaveLength(2);
  });

  itDb('reversal: concurrent full reversals restore value exactly once', async () => {
    const card = await issueA(1000);
    const red = await redeemAs(A(), { cardId: card.id, amount: 800 });
    const results = await Promise.allSettled([1, 2, 3].map(() => reverseRedemption({ actor: A(), reference: red.transaction_reference })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await getCardBalanceView(A(), card.id)).balance).toBe(1000);
  });

  itDb('reversal: only the developer who performed the redemption may reverse it; not onto cancelled cards', async () => {
    const card = await issueA(3000);
    const code = await codeOf(card.id);
    const byB = await redeemAs(B(), { code, amount: 1000 });
    // The issuer (A) did not perform B's redemption → 404.
    await expect(reverseRedemption({ actor: A(), reference: byB.transaction_reference })).rejects.toMatchObject({ statusCode: 404 });
    const byA = await redeemAs(A(), { cardId: card.id, amount: 500 });
    await expect(reverseRedemption({ actor: B(), reference: byA.transaction_reference })).rejects.toMatchObject({ statusCode: 404 });
    await cancelCard({ cardId: card.id, actorUserId: DEV_A, apiKeyId: keyA.id, environment: 'SANDBOX' });
    await expect(reverseRedemption({ actor: A(), reference: byA.transaction_reference })).rejects.toMatchObject({ code: 'GIFT_CARD_CANCELLED' });
  });

  /* ---------------- production issuance funding ---------------- */

  itDb('production: issuance debits the developer wallet exactly once; cancel returns the unredeemed balance', async () => {
    const before = await walletBalance(DEV_P);
    const card = await issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: 10000, currency: 'NGN' });
    expect(card.transaction_reference).toMatch(/^WGC-I-/);
    expect(card.funding).toMatchObject({ source: 'DEVELOPER_WALLET', amount_debited: 10000, wallet_balance_after: before - 10000 });
    expect(await walletBalance(DEV_P)).toBe(before - 10000);

    await redeemAs(P(), { cardId: card.id, amount: 2500 });
    const cancelled = await cancelCard({ cardId: card.id, actorUserId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', reason: 'unused' });
    expect(cancelled).toMatchObject({ status: 'REVOKED', voided_balance: 7500, refunded_amount: 7500, refunded_to: 'DEVELOPER_WALLET' });
    expect(cancelled.transaction_reference).toMatch(/^WGC-X-/);
    expect(await walletBalance(DEV_P)).toBe(before - 2500);

    // Exactly one debit and one credit in the authoritative wallet ledger.
    const ledger = await rawRows<{ reference: string }>(
      `SELECT l.reference FROM wallet_ledger l JOIN wallets w ON w.id = l.wallet_id WHERE w.user_id = ${DEV_P} AND l.reference IN ('${card.transaction_reference}', '${cancelled.transaction_reference}')`,
    );
    expect(ledger.map((l) => l.reference).sort()).toEqual([card.transaction_reference, cancelled.transaction_reference].sort());
  });

  itDb('production: insufficient funds, disabled issuance, disallowed currency and limits are enforced without side effects', async () => {
    const before = await walletBalance(DEV_P);
    await expect(issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: before + 1 })).rejects.toMatchObject({ statusCode: 402, code: 'INSUFFICIENT_FUNDS' });
    await expect(issueCard({ userId: DEV_Q, apiKeyId: keyQ.id, environment: 'PRODUCTION', amount: 100 })).rejects.toMatchObject({ statusCode: 403, code: 'ISSUANCE_NOT_ENABLED' });
    await expect(issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: 100, currency: 'USD' })).rejects.toMatchObject({ code: 'CURRENCY_NOT_ALLOWED' });

    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_P, { max_issue_amount: 500, daily_issue_limit: 100000 });
    await expect(issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: 600 })).rejects.toMatchObject({ code: 'ISSUANCE_LIMIT_EXCEEDED' });
    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_P, { max_issue_amount: null, daily_issue_limit: 1 });
    await expect(issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: 100 })).rejects.toMatchObject({ code: 'DAILY_ISSUANCE_LIMIT_EXCEEDED' });
    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_P, { daily_issue_limit: null });

    expect(await walletBalance(DEV_P)).toBe(before);
    const audit = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM audit_logs WHERE user_id = ${ADMIN} AND action_type = 'developer_app_configured'`);
    expect(Number(audit[0].count)).toBeGreaterThanOrEqual(3);
  });

  itDb('production: concurrent issuance cannot overdraw the wallet', async () => {
    await raw(`UPDATE wallets SET balance = 3000 WHERE user_id = ${DEV_P}`);
    const results = await Promise.allSettled([1, 2, 3].map(() => issueCard({ userId: DEV_P, apiKeyId: keyP.id, environment: 'PRODUCTION', amount: 1500 })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    expect(await walletBalance(DEV_P)).toBe(0);
  });

  /* ---------------- transactions pagination ---------------- */

  itDb('transactions: cursor pagination is stable and complete', async () => {
    const card = await issueA(1000);
    for (const amount of [100, 100, 100]) await redeemAs(A(), { cardId: card.id, amount });
    const first = await listTransactions({ actorUserId: DEV_A, environment: 'SANDBOX', cardId: card.id, limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.next_before).toBeTruthy();
    const second = await listTransactions({ actorUserId: DEV_A, environment: 'SANDBOX', cardId: card.id, limit: 2, before: first.next_before! });
    const refs = [...first.items, ...second.items].map((t) => t.transaction_reference);
    expect(new Set(refs).size).toBe(refs.length); // no duplicates across pages
    expect(refs).toHaveLength(4); // 1 issuance + 3 redemptions
    await expect(listTransactions({ actorUserId: DEV_A, environment: 'SANDBOX', before: 'garbage' })).rejects.toMatchObject({ code: 'INVALID_CURSOR' });
  });

  /* ---------------- sandbox test cards ---------------- */

  itDb('sandbox: test cards exercise every documented scenario', async () => {
    resetCodeAttemptState();
    const { cards } = await provisionSandboxTestCards(A());
    const by = Object.fromEntries(cards.map((c) => [c.scenario, c]));
    expect(Object.keys(by).sort()).toEqual(['ACTIVE', 'ASSIGNED_TO_ACCOUNT', 'CANCELLED', 'EXPIRED', 'LOW_BALANCE', 'PIN_PROTECTED', 'SUSPENDED', 'USD_CURRENCY']);

    expect((await validateCard(B(), { code: by.EXPIRED.code })).code).toBe('GIFT_CARD_EXPIRED');
    expect((await validateCard(B(), { code: by.CANCELLED.code })).code).toBe('GIFT_CARD_CANCELLED');
    expect((await validateCard(B(), { code: by.SUSPENDED.code })).code).toBe('GIFT_CARD_SUSPENDED');
    expect((await validateCard(B(), { code: by.LOW_BALANCE.code, amount: 500 })).code).toBe('INSUFFICIENT_BALANCE');
    expect((await validateCard(B(), { code: by.USD_CURRENCY.code, currency: 'NGN' })).code).toBe('GIFT_CARD_CURRENCY_MISMATCH');
    await expect(redeemAs(B(), { code: by.PIN_PROTECTED.code, amount: 100 })).rejects.toMatchObject({ code: 'GIFT_CARD_PIN_REQUIRED' });
    expect((await redeemAs(B(), { code: by.PIN_PROTECTED.code, amount: 100, pin: SANDBOX_TEST_PIN })).balance_after).toBe(4900);
    await expect(redeemAs(B(), { code: by.LOW_BALANCE.code, amount: 500 })).rejects.toThrow();
    expect((await redeemAs(A(), { cardId: by.ASSIGNED_TO_ACCOUNT.card_id, amount: 100, customerUserId: DEV_A })).balance_after).toBe(4900);

    await expect(provisionSandboxTestCards(P())).rejects.toMatchObject({ code: 'SANDBOX_ONLY' });
  });

  /* ---------------- middleware controls ---------------- */

  itDb('middleware: account kill switches disable access immediately and independently', async () => {
    resetDeveloperApiRateState();
    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_A, { sandbox_access_enabled: false });
    let r = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}` } }));
    expect(r.error).toMatchObject({ statusCode: 403, code: 'SANDBOX_ACCESS_DISABLED' });
    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_A, { sandbox_access_enabled: true, api_access_enabled: false });
    r = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}` } }));
    expect(r.error).toMatchObject({ statusCode: 403, code: 'API_ACCESS_DISABLED' });
    await configureDeveloperAccount(ADMIN, 'SUPER_ADMIN', DEV_A, { api_access_enabled: true });
    r = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}` } }));
    expect(r.error).toBeUndefined();
    const me = await getDeveloperMe(DEV_A);
    expect(me.access.api_access_enabled).toBe(true);
  });

  itDb('middleware: RateLimit headers are emitted and Retry-After accompanies 429', async () => {
    resetDeveloperApiRateState();
    await raw(`UPDATE api_keys SET rate_limit_per_min = 2 WHERE id = ${keyB.id}`);
    try {
      const req = () => fakeReq({ headers: { authorization: `Bearer ${keyB.raw}` } });
      const one = await runGuard('gift_cards:read', req());
      expect(one.error).toBeUndefined();
      expect(one.headers['ratelimit-limit']).toBe('2');
      expect(one.headers['ratelimit-remaining']).toBe('1');
      await runGuard('gift_cards:read', req());
      const limited = await runGuard('gift_cards:read', req());
      expect(limited.error).toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
      expect(limited.headers['ratelimit-remaining']).toBe('0');
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    } finally {
      await raw(`UPDATE api_keys SET rate_limit_per_min = NULL WHERE id = ${keyB.id}`);
      resetDeveloperApiRateState();
    }
  });

  itDb('middleware: HTTPS is required in production runtimes', async () => {
    resetDeveloperApiRateState();
    await withNodeEnv('production', async () => {
      const insecure = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}` } }));
      expect(insecure.error).toMatchObject({ statusCode: 403, code: 'HTTPS_REQUIRED' });
      const secure = await runGuard('gift_cards:read', fakeReq({ secure: true, headers: { authorization: `Bearer ${keyA.raw}` } }));
      expect(secure.error).toBeUndefined();
    });
  });

  itDb('middleware: X-WMPC-Simulate works in sandbox only', async () => {
    resetDeveloperApiRateState();
    const sim = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}`, 'x-wmpc-simulate': 'service_unavailable' } }));
    expect(sim.error).toMatchObject({ statusCode: 503, code: 'SERVICE_UNAVAILABLE' });
    expect(sim.headers['retry-after']).toBe('30');
    const unknown = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyA.raw}`, 'x-wmpc-simulate': 'meteor' } }));
    expect(unknown.error).toMatchObject({ statusCode: 400, code: 'INVALID_SIMULATION' });
    const prod = await runGuard('gift_cards:read', fakeReq({ headers: { authorization: `Bearer ${keyP.raw}`, 'x-wmpc-environment': 'production', 'x-wmpc-simulate': 'timeout' } }));
    expect(prod.error).toMatchObject({ statusCode: 400, code: 'SIMULATION_NOT_ALLOWED' });
  });

  /* ---------------- webhooks management ---------------- */

  itDb('webhooks: registration validates destination + events; delete and rotate are owner-only and audited', async () => {
    const { createWebhook, deleteWebhook, rotateWebhookSecret, listWebhooks } = await import('../src/services/developerPlatform.service.js');
    await expect(createWebhook(DEV_A, { url: 'http://example.com/hook' })).rejects.toMatchObject({ code: 'INVALID_WEBHOOK_URL' });
    await expect(createWebhook(DEV_A, { url: 'http://127.0.0.1:9/hook', events: ['payment.captured'] })).rejects.toMatchObject({ code: 'INVALID_WEBHOOK_EVENT' });
    const hook = await createWebhook(DEV_A, { url: 'http://127.0.0.1:9/hook', events: ['gift_card.redeemed'] });
    expect(hook.secret).toMatch(/^whsec_/);
    expect(JSON.stringify(await listWebhooks(DEV_A))).not.toContain(hook.secret);

    await expect(rotateWebhookSecret(DEV_B, hook.webhook.id)).rejects.toMatchObject({ statusCode: 404 });
    const rotated = await rotateWebhookSecret(DEV_A, hook.webhook.id);
    expect(rotated.secret).not.toBe(hook.secret);
    await expect(deleteWebhook(DEV_B, hook.webhook.id)).rejects.toMatchObject({ statusCode: 404 });
    expect((await deleteWebhook(DEV_A, hook.webhook.id)).is_active).toBe(false);

    const audit = await rawRows<{ action_type: string }>(`SELECT action_type FROM audit_logs WHERE user_id = ${DEV_A} AND entity_type = 'webhook_endpoint' AND entity_id = ${hook.webhook.id}`);
    expect(new Set(audit.map((a) => a.action_type))).toEqual(new Set(['webhook_endpoint_created', 'webhook_secret_rotated', 'webhook_endpoint_disabled']));
  });
});
