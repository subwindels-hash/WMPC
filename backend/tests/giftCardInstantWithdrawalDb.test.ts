// ============================================================
// WMPC — Session 39 acceptance suite:
// verified gift card → wallet credit → instant bank withdrawal
//
// These tests use a real PostgreSQL schema (RLS on), the real wallet ledger,
// the real centralized funding ledger and real provider adapters pointed at a
// local mock PS(P). Nothing is simulated at the ledger level: a wallet balance
// only moves when a provider settlement confirms it, and a payout only completes
// when the provider says so.
//
// AC map (see docs/ops/gift-card-instant-withdrawal.md §9):
//   AC-01 release gate fails closed
//   AC-02 settlement credits wallet AND funding pool; unverified card credits nothing
//   AC-03 eligible withdrawal is submitted automatically (no admin approval)
//   AC-04 cannot withdraw more than the withdrawable balance / outside limits
//   AC-05 concurrent requests cannot double-pay
//   AC-06 fee is computed server-side and booked as revenue
//   AC-07 settlement hold keeps fresh proceeds non-withdrawable
//   AC-08 risk exception = the only manual gate (approve/reject)
//   AC-09 global and per-provider pause, provider permission
//   AC-10 empty funding pool can never be paid from thin air
//   AC-11 unknown outcome stays PROCESSING, never replayed, worker confirms
//   AC-12 definitive failure releases the reservation without a ledger debit
//   AC-13 provider reversal restores the wallet and reverses the funding
//   AC-14 daily limits + retired legacy withdrawal endpoint
// ============================================================

import { createHmac } from 'node:crypto';
import { expect } from 'vitest';
import { createServer, type Server } from 'node:http';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { storeSecret } from '../src/services/secretsKeyManagement.service.js';
import { getWallet } from '../src/services/wallet.service.js';
import { applyProviderOutcome, createQuote, submitRedemption } from '../src/services/giftCardTrading/giftCardTrading.service.js';
import {
  addVerifiedBankAccount,
  adminReviewWithdrawal,
  getMyWithdrawability,
  getWithdrawalOperationsSummary,
  initiateWalletWithdrawal,
  listAdminWithdrawalQueue,
  processPayoutWebhook,
  processPendingWithdrawals,
  verifyWithdrawalStatus,
  dispatchWithdrawal,
} from '../src/services/giftCardTrading/withdrawal.service.js';
import {
  defaultGiftCardPolicy,
  getInstantWithdrawalReleaseGate,
  loadGiftCardPolicy,
  saveGiftCardPolicy,
  type GiftCardWithdrawalPolicy,
} from '../src/services/giftCardTrading/giftCardPolicy.service.js';
import { fundingBalances } from '../src/services/marketplaceFunding.service.js';

const db = tenantPrisma();
void db;

let server: Server | null = null;
let releaseSuiteLock: (() => Promise<void>) | null = null;
let apiBaseUrl = '';
let productId = 0;
let providerCode = '';
let providerSecrets = { apiKey: '', apiSecret: '', webhookSecret: '' };
let secretPrefix = '';
let bankCodeSequence = 0;

/** Mock payout behaviour, switched per test. */
type PayoutBehavior = 'pending' | 'failed' | 'timeout' | 'duplicate';
let payoutBehavior: PayoutBehavior = 'pending';
let verifyBehavior: 'success' | 'pending' | 'failed' = 'success';
let transferAttempts = 0;
const transferAttemptsByReference = new Map<string, number>();
const transferAmounts = new Map<string, number>();
let lastTransferReference = '';

const originalEnvironment = {
  WMPC_GIFT_CARD_TRADING_ENABLED: process.env.WMPC_GIFT_CARD_TRADING_ENABLED,
  WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: process.env.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID,
  WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: process.env.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID,
  WMPC_INSTANT_WITHDRAWALS_ENABLED: process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED,
  WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID: process.env.WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID,
};

async function listenMockProviders() {
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const raw = Buffer.concat(chunks).toString('utf8');
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const send = (status: number, value: Record<string, unknown>) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };

    // ----- authorized gift-card buyback provider -----
    if (req.method === 'GET' && req.url === '/products') {
      send(200, {
        products: [{
          externalProductCode: 'MOCK-STEAM-USD',
          brand: 'Steam', name: 'Steam US', country: 'US', currency: 'USD',
          cardType: 'DIGITAL_CODE', cardFormat: 'DIGITAL', minValue: '10.00', maxValue: '500.00',
          allowVariableDenomination: true, requiresCode: true,
        }],
      });
      return;
    }
    if (req.method === 'POST' && req.url === '/quotes') {
      const cardAmountCents = BigInt(String(body.cardAmount).replace('.', ''));
      const grossKobo = cardAmountCents * 1000n;
      send(200, {
        providerQuoteRef: 'MOCK-QUOTE-1',
        exchangeRate: '1000.0000',
        grossAmountNgn: `${grossKobo / 100n}.${(grossKobo % 100n).toString().padStart(2, '0')}`,
        expiresAt: new Date(Date.now() + 240_000).toISOString(),
      });
      return;
    }
    if (req.method === 'POST' && req.url === '/redemptions') {
      const redemptionUid = String(body.redemptionUid ?? '');
      send(200, { providerReference: `PROVIDER-${redemptionUid}`, status: 'accepted' });
      return;
    }

    // ----- Paystack-compatible payout provider -----
    if (req.method === 'GET' && req.url?.startsWith('/bank/resolve')) {
      send(200, { status: true, data: { account_name: 'WMPC Test Beneficiary' } });
      return;
    }
    if (req.method === 'POST' && req.url === '/transferrecipient') {
      send(200, { status: true, data: { recipient_code: `RCP_${uniq()}` } });
      return;
    }
    if (req.method === 'POST' && req.url === '/transfer') {
      transferAttempts += 1;
      const reference = String(body.reference ?? '');
      transferAttemptsByReference.set(reference, (transferAttemptsByReference.get(reference) ?? 0) + 1);
      lastTransferReference = reference;
      transferAmounts.set(reference, Number(body.amount ?? 0));
      if (payoutBehavior === 'timeout') {
        send(503, { status: false, message: 'upstream provider timeout' });
        return;
      }
      if (payoutBehavior === 'failed') {
        send(400, { status: false, message: 'insufficient balance at provider' });
        return;
      }
      if (payoutBehavior === 'duplicate') {
        // A provider that already accepted this reference on a previous attempt.
        send(400, { status: false, message: 'Duplicate reference: transfer already exists' });
        return;
      }
      send(200, { status: true, data: { transfer_code: `TRF_${uniq()}`, status: 'pending' } });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/transfer/verify/')) {
      const reference = decodeURIComponent(req.url.split('/transfer/verify/')[1] ?? '');
      send(200, {
        status: true,
        data: {
          transfer_code: `TRF_${reference.slice(-8)}`,
          status: verifyBehavior,
          amount: transferAmounts.get(reference) ?? 0,
          reason_message: verifyBehavior === 'failed' ? 'beneficiary account closed' : undefined,
        },
      });
      return;
    }
    send(404, { error: 'not found' });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Mock provider failed to bind');
  apiBaseUrl = `http://127.0.0.1:${address.port}`;
}

async function resetPolicy(overrides: Record<string, unknown> = {}) {
  await saveGiftCardPolicy({
    ...defaultGiftCardPolicy(),
    confirmInstantWithdrawals: true,
    ...overrides,
  });
}

async function applyPolicy(overrides: Record<string, unknown>): Promise<GiftCardWithdrawalPolicy> {
  const current = await loadGiftCardPolicy({ fresh: true });
  return saveGiftCardPolicy({ ...current, confirmInstantWithdrawals: true, ...overrides });
}

async function createCustomer(tag: string): Promise<number> {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const role = await tx.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER', description: 'Customer' } });
    const user = await tx.user.create({
      data: {
        tenant_id: 1,
        email: `gc-instant-${tag}-${uniq()}@example.test`,
        password_hash: 'x',
        first_name: 'Instant',
        last_name: 'Trader',
        role_id: role.id,
        account_status: 'ACTIVE',
      },
    });
    return user.id;
  });
}

/** Verified bank account for a customer (provider-verified by the mock). */
async function verifiedBankAccount(userId: number) {
  bankCodeSequence += 1;
  return addVerifiedBankAccount({
    userId,
    gateway: 'PAYSTACK',
    bankCode: String(100 + bankCodeSequence).padStart(3, '0'),
    bankName: `Test Bank ${bankCodeSequence}`,
    accountNumber: String(7000000000 + bankCodeSequence),
    makeDefault: true,
  });
}

/**
 * Full redemption path for a card: quote → provider submission → provider
 * confirmed settlement → wallet credit + funding booking.
 */
async function settleRedemption(userId: number, cardAmount: string) {
  const quote = await createQuote({ userId, productId, cardAmount });
  const submitted = await submitRedemption({
    userId,
    quoteUid: quote.quoteUid,
    idempotencyKey: `gc-instant-${uniq()}`,
    authorizedConfirmed: true,
    code: `CARD-CODE-${uniq()}`,
  });
  const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.giftCardTradeRedemption.findUnique({ where: { redemption_uid: submitted.redemptionId }, select: { id: true } }),
  );
  const settled = await applyProviderOutcome({
    redemptionId: row!.id,
    tenantId: 1,
    userId,
    source: 'PROVIDER_WEBHOOK',
    result: {
      providerReference: submitted.providerReference,
      providerStatus: 'settlement_confirmed',
      mappedStatus: 'SETTLED',
      settlementReference: `SETTLE-${uniq()}`,
      settlementAmountNgn: quote.netPayoutNgn,
      approvedCardAmount: cardAmount,
      sanitizedPayload: { source: 'mock' },
    },
  });
  expect(settled.status).toBe('SETTLED');
  return { quote, submitted, settled };
}

/** Credits a wallet directly, WITHOUT any provider settlement (no funding). */
async function creditWalletWithoutFunding(userId: number, amount: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const wallet = await tx.wallet.upsert({
      where: { user_id: userId },
      update: {},
      create: { tenant_id: 1, user_id: userId, currency: 'NGN' },
    });
    await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: amount } } });
    await tx.walletLedger.create({
      data: {
        tenant_id: 1,
        wallet_id: wallet.id,
        type: 'CREDIT',
        category: 'DEPOSIT',
        amount,
        balance_before: wallet.balance,
        balance_after: Number(wallet.balance) + Number(amount),
        reference: `TEST-TOPUP-${uniq()}`,
        description: 'test fixture: wallet credit with no provider settlement',
        status: 'COMPLETED',
      },
    });
  });
}

/**
 * Raw double-entry legs booked under one funding movement key, per bucket.
 * Pool assertions use this instead of platform-wide bucket snapshots: the
 * evidence database is shared with parallel suites, whose own funding
 * movements land between any before/after snapshot pair.
 */
async function movementLegs(movementKey: string, bucket: string): Promise<{ credit: number; debit: number }> {
  const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.marketplaceFundingEntry.findMany({
      where: { movement_key: movementKey, bucket },
      select: { direction: true, amount: true },
    }),
  );
  return rows.reduce(
    (acc, r) => {
      if (r.direction === 'CREDIT') acc.credit += Number(r.amount);
      else acc.debit += Number(r.amount);
      return acc;
    },
    { credit: 0, debit: 0 },
  );
}

async function poolBalance(): Promise<number> {
  return (await fundingBalances({ currency: 'NGN' })).buckets.MARKETPLACE_SETTLEMENT;
}

async function poolBalances() {
  return (await fundingBalances({ currency: 'NGN' })).buckets;
}

describeDb('Instant gift-card redemption, wallet credit and automatic withdrawal (Session 39)', () => {
  beforeAllDb(async () => {
    // Serialize against the vendor payout/funding suites: they share the
    // global funding ledger this suite books gift-card movements into
    // (their resetLedger would erase them mid-scenario).
    releaseSuiteLock = await acquireDbSuiteLock();
    process.env.WMPC_GIFT_CARD_TRADING_ENABLED = 'true';
    process.env.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID = 'test-only-provider-authorization-approval';
    process.env.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID = 'test-only-provider-settlement-approval';
    process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED = 'true';
    process.env.WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID = 'test-only-instant-withdrawal-approval';
    process.env.SECRETS_MASTER_KEY = 'test-secrets-master-key-not-for-production';
    process.env.PAYSTACK_SECRET_KEY = 'test-paystack-key';
    process.env.PAYSTACK_API_BASE_URL = apiBaseUrl;
    await listenMockProviders();
    process.env.PAYSTACK_API_BASE_URL = apiBaseUrl;

    const tag = uniq();
    const seeded = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const provider = await tx.giftCardTradeProvider.create({
        data: {
          code: `mock-instant-${tag}`,
          name: 'Mock authorized buyback provider (test only)',
          provider_type: 'BUYBACK_API',
          environment: 'SANDBOX',
          base_url: apiBaseUrl,
          is_enabled: true,
          health_status: 'HEALTHY',
          secret_key_prefix: `gift-card-trading.provider.mock-instant-${tag}`,
          capabilities: { canQuote: true, canVerify: true, canRedeem: true, canSettle: true, canWebhook: true, canPollStatus: true, manualReviewOnly: false },
        },
      });
      const product = await tx.giftCardTradeProduct.create({
        data: {
          provider_id: provider.id,
          external_product_code: 'MOCK-STEAM-USD',
          brand: 'Steam', name: 'Steam US', country: 'US', currency: 'USD',
          card_type: 'DIGITAL_CODE', card_format: 'DIGITAL',
          min_value: '10.00', max_value: '500.00', allow_variable_denomination: true,
          rate_source: 'PROVIDER', rate_max_age_seconds: 3600, quote_ttl_seconds: 300,
          service_fee_type: 'PERCENT', service_fee_percent: '2.0000', service_fee_flat_ngn: '0.00', min_fee_ngn: '0.00',
          requires_code: true, availability_status: 'AVAILABLE', is_enabled: true,
        },
      });
      return { productId: product.id, providerCode: provider.code, prefix: provider.secret_key_prefix, providerId: provider.id };
    });
    productId = seeded.productId;
    providerCode = seeded.providerCode;
    secretPrefix = seeded.prefix;
    providerSecrets = { apiKey: `key-${tag}`, apiSecret: `sign-${tag}`, webhookSecret: `webhook-${tag}` };
    await storeSecret(`${secretPrefix}.api_key`, providerSecrets.apiKey, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
    await storeSecret(`${secretPrefix}.api_secret`, providerSecrets.apiSecret, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
    await storeSecret(`${secretPrefix}.webhook_secret`, providerSecrets.webhookSecret, process.env.SECRETS_MASTER_KEY!, { category: 'payment' });
    await resetPolicy();
  }, 600_000);

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.secretEntry.deleteMany({ where: { key: { startsWith: secretPrefix } } });
      // Scoped to this suite's own users: the evidence database is shared with
      // parallel suites, so unbounded deletes would erase their rows.
      const suiteWithdrawalIds = (
        await tx.walletWithdrawal.findMany({
          where: { user: { email: { startsWith: 'gc-instant-' } } },
          select: { id: true },
        })
      ).map((w) => w.id);
      if (suiteWithdrawalIds.length) {
        await tx.walletWithdrawalWebhookEvent.deleteMany({ where: { withdrawal_id: { in: suiteWithdrawalIds } } });
      }
      await tx.walletWithdrawal.deleteMany({ where: { user: { email: { startsWith: 'gc-instant-' } } } });
      await tx.customerBankAccount.deleteMany({ where: { user: { email: { startsWith: 'gc-instant-' } } } });
      await tx.giftCardTradeWebhookEvent.deleteMany({ where: { provider_code: providerCode } });
      await tx.giftCardTradeStatusEvent.deleteMany({ where: { redemption: { provider: { code: providerCode } } } });
      await tx.giftCardTradeReconciliation.deleteMany({ where: { redemption: { provider: { code: providerCode } } } });
      await tx.giftCardTradeRedemption.deleteMany({ where: { provider: { code: providerCode } } });
      await tx.giftCardTradeQuote.deleteMany({ where: { provider: { code: providerCode } } });
      await tx.giftCardTradeRateHistory.deleteMany({ where: { product: { provider: { code: providerCode } } } });
      await tx.giftCardTradeProduct.deleteMany({ where: { provider: { code: providerCode } } });
      await tx.giftCardTradeProvider.deleteMany({ where: { code: providerCode } });
      await tx.platformSetting.deleteMany({ where: { key: 'gift_card_redemption_policy' } });
      await tx.walletLedger.deleteMany({ where: { wallet: { user: { email: { startsWith: 'gc-instant-' } } } } });
      await tx.wallet.deleteMany({ where: { user: { email: { startsWith: 'gc-instant-' } } } });
      await tx.user.deleteMany({ where: { email: { startsWith: 'gc-instant-' } } });
    });
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => (error ? reject(error) : resolve())));
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete process.env.SECRETS_MASTER_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_API_BASE_URL;
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 120_000);

  itDb('AC-01: without the instant-withdrawal release gate nothing is reserved or submitted', async () => {
    const userId = await createCustomer('ac01');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    const attemptsBefore = transferAttempts;

    delete process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED;
    try {
      const gate = getInstantWithdrawalReleaseGate();
      expect(gate.enabled).toBe(false);
      await expect(initiateWalletWithdrawal({
        userId,
        bankAccountId: account.id,
        amountNgn: '1000.00',
        idempotencyKey: `ac01-${uniq()}`,
        gateway: 'PAYSTACK',
      })).rejects.toMatchObject({ code: 'INSTANT_WITHDRAWALS_NOT_RELEASED' });
    } finally {
      process.env.WMPC_INSTANT_WITHDRAWALS_ENABLED = 'true';
    }

    expect(transferAttempts).toBe(attemptsBefore);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { user_id: userId } }));
    expect(rows).toBe(0);
  }, 60_000);

  itDb('AC-02: only a provider-confirmed settlement credits the wallet and funds the payout pool', async () => {
    const userId = await createCustomer('ac02');
    // A submitted (but unverified) card must never create money.
    const quote = await createQuote({ userId, productId, cardAmount: '100.00' });
    const submitted = await submitRedemption({
      userId,
      quoteUid: quote.quoteUid,
      idempotencyKey: `ac02-${uniq()}`,
      authorizedConfirmed: true,
      code: `CARD-${uniq()}`,
    });
    expect(submitted.status).toBe('SUBMITTED');
    expect(Number((await getWallet(userId))?.balance ?? 0)).toBe(0);
    expect(await movementLegs(`giftcard_proceeds:${submitted.redemptionId}`, 'MARKETPLACE_SETTLEMENT')).toEqual({ credit: 0, debit: 0 });

    // Provider confirms the settlement -> wallet credit + funding booking.
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeRedemption.findUnique({ where: { redemption_uid: submitted.redemptionId }, select: { id: true } }),
    );
    await applyProviderOutcome({
      redemptionId: row!.id,
      tenantId: 1,
      userId,
      source: 'PROVIDER_WEBHOOK',
      result: {
        providerReference: submitted.providerReference,
        providerStatus: 'settlement_confirmed',
        mappedStatus: 'SETTLED',
        settlementReference: `SET-${uniq()}`,
        settlementAmountNgn: quote.netPayoutNgn,
        approvedCardAmount: '100.00',
        sanitizedPayload: { source: 'mock' },
      },
    });

    expect(Number((await getWallet(userId))?.balance)).toBe(98000);
    // Booked per-movement: assert this redemption's funding legs rather than
    // platform-wide pool snapshots (parallel suites book movements too).
    expect(await movementLegs(`giftcard_proceeds:${submitted.redemptionId}`, 'MARKETPLACE_SETTLEMENT')).toEqual({ credit: 0, debit: 98000 });
    expect(await movementLegs(`giftcard_proceeds:${submitted.redemptionId}`, 'CUSTOMER_WALLET_LIABILITY')).toEqual({ credit: 98000, debit: 0 });

    const withdrawability = await getMyWithdrawability(userId);
    expect(withdrawability.ledgerBalanceNgn).toBe('98000.00');
    expect(withdrawability.withdrawableNgn).toBe('98000.00');
    expect(withdrawability.holds).toHaveLength(0);
  }, 60_000);

  itDb('AC-03: an eligible withdrawal is submitted automatically, with no admin approval', async () => {
    const userId = await createCustomer('ac03');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    const attemptsBefore = transferAttempts;

    const startedAt = Date.now();
    const result = await initiateWalletWithdrawal({
      userId,
      bankAccountId: account.id,
      amountNgn: '25000.00',
      idempotencyKey: `ac03-${uniq()}`,
      gateway: 'PAYSTACK',
    });
    const elapsedMs = Date.now() - startedAt;

    expect(result.status).toBe('PROCESSING');
    expect(result.reviewStatus).toBe('NOT_REQUIRED');
    expect(transferAttempts).toBe(attemptsBefore + 1);
    // Initiation target is ≤ 60s; in staging it must be far inside that.
    expect(elapsedMs).toBeLessThan(60_000);
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletWithdrawal.findUnique({ where: { withdrawal_uid: String(result.withdrawalId) } }),
    );
    expect(row?.policy_snapshot).toBeTruthy();
    expect((row?.policy_snapshot as Record<string, unknown>)?.processingTargetSeconds).toBe(60);

    verifyBehavior = 'success';
    const completed = await verifyWithdrawalStatus({ userId, withdrawalUid: String(result.withdrawalId) });
    expect(completed.status).toBe('COMPLETED');
    expect(completed.statusDetail.stage).toBe('COMPLETED');
    verifyBehavior = 'success';
  }, 60_000);

  itDb('AC-04: cannot withdraw more than the withdrawable balance or outside the configured limits', async () => {
    const userId = await createCustomer('ac04');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00'); // 98,000 NGN
    await applyPolicy({ min_withdrawal_ngn: 500, max_withdrawal_ngn: 50000 });

    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '200000.00', idempotencyKey: `ac04-a-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'ABOVE_MAXIMUM_WITHDRAWAL' });

    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '100.00', idempotencyKey: `ac04-b-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'BELOW_MINIMUM_WITHDRAWAL' });

    // Above the requested amount but inside the limits: the balance wins.
    await applyPolicy({ min_withdrawal_ngn: 500, max_withdrawal_ngn: 200000 });
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '120000.00', idempotencyKey: `ac04-c-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'FUNDS_NOT_WITHDRAWABLE' });

    // A brand-new wallet cannot withdraw money it never had.
    const broke = await createCustomer('ac04b');
    const brokeAccount = await verifiedBankAccount(broke);
    await expect(initiateWalletWithdrawal({
      userId: broke, bankAccountId: brokeAccount.id, amountNgn: '5000.00', idempotencyKey: `ac04-d-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'FUNDS_NOT_WITHDRAWABLE' });

    expect(Number((await getWallet(userId))?.frozenBalance ?? 0)).toBe(0);
    await resetPolicy();
  }, 60_000);

  itDb('AC-05: two concurrent full-balance requests cannot both be paid', async () => {
    const userId = await createCustomer('ac05');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    const attemptsBefore = transferAttempts;

    const [first, second] = await Promise.allSettled([
      initiateWalletWithdrawal({ userId, bankAccountId: account.id, amountNgn: '98000.00', idempotencyKey: `ac05-a-${uniq()}`, gateway: 'PAYSTACK' }),
      initiateWalletWithdrawal({ userId, bankAccountId: account.id, amountNgn: '98000.00', idempotencyKey: `ac05-b-${uniq()}`, gateway: 'PAYSTACK' }),
    ]);
    const fulfilled = [first, second].filter((r) => r.status === 'fulfilled');
    const reasons = [first, second]
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => String((r.reason as { code?: string }).code ?? (r.reason as Error).message));
    expect(fulfilled.length, JSON.stringify(reasons)).toBe(1);
    expect(transferAttempts).toBe(attemptsBefore + 1);

    const wallet = await getWallet(userId);
    expect(Number(wallet?.frozenBalance)).toBe(98000);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { user_id: userId } }));
    expect(rows).toBe(1);

    // Completing it debits exactly once.
    const winner = fulfilled[0] as PromiseFulfilledResult<{ withdrawalId: string }>;
    verifyBehavior = 'success';
    const completed = await verifyWithdrawalStatus({ userId, withdrawalUid: String(winner.value.withdrawalId) });
    expect(completed.status).toBe('COMPLETED');
    const after = await getWallet(userId);
    expect(Number(after?.balance)).toBe(0);
    expect(Number(after?.frozenBalance)).toBe(0);
    const debits = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { wallet: { user_id: userId }, category: 'WITHDRAWAL' } }),
    );
    expect(debits).toBe(1);
  }, 90_000);

  itDb('AC-06: the withdrawal fee is computed server-side and recognised as platform revenue', async () => {
    const userId = await createCustomer('ac06');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    await applyPolicy({ fee_type: 'PERCENT', fee_percent: 1.5, fee_flat_ngn: 0, fee_min_ngn: 0, fee_max_ngn: null });

    // A client-supplied fee is rejected: the server decides the price.
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '10000.00', idempotencyKey: `ac06-a-${uniq()}`, gateway: 'PAYSTACK', feeNgn: '0.00',
    })).rejects.toMatchObject({ code: 'WITHDRAWAL_FEE_MISMATCH' });

    const result = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '10000.00', idempotencyKey: `ac06-b-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(Number(result.amountNgn)).toBe(10000);
    expect(Number(result.feeNgn)).toBe(150);
    expect(Number(result.totalDebitNgn)).toBe(10150);

    verifyBehavior = 'success';
    const completed = await verifyWithdrawalStatus({ userId, withdrawalUid: String(result.withdrawalId) });
    expect(completed.status).toBe('COMPLETED');

    const paidKey = `giftcard_withdrawal_paid:${result.reference}`;
    expect(await movementLegs(paidKey, 'MARKETPLACE_SETTLEMENT')).toEqual({ credit: 10000, debit: 0 });
    expect(await movementLegs(paidKey, 'CUSTOMER_WALLET_LIABILITY')).toEqual({ credit: 0, debit: 10150 });
    expect(await movementLegs(paidKey, 'WMPC_REVENUE')).toEqual({ credit: 150, debit: 0 });
    await resetPolicy();
  }, 90_000);

  itDb('AC-07: freshly settled proceeds stay non-withdrawable during the configured settlement hold', async () => {
    const userId = await createCustomer('ac07');
    const account = await verifiedBankAccount(userId);
    await applyPolicy({ settlement_hold_minutes: 30 });
    await settleRedemption(userId, '100.00');

    const held = await getMyWithdrawability(userId);
    expect(held.ledgerBalanceNgn).toBe('98000.00');
    expect(held.holdsNgn).toBe('98000.00');
    expect(held.withdrawableNgn).toBe('0.00');
    expect(held.holds[0]?.reason).toBe('SETTLEMENT_HOLD');
    expect(held.holds[0]?.releasesAt).toBeTruthy();

    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '5000.00', idempotencyKey: `ac07-a-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'FUNDS_NOT_WITHDRAWABLE' });

    // Once the window has passed the same funds are withdrawable.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.giftCardTradeRedemption.updateMany({
        where: { user_id: userId },
        data: { wallet_credited_at: new Date(Date.now() - 31 * 60_000) },
      }),
    );
    const released = await getMyWithdrawability(userId);
    expect(released.holdsNgn).toBe('0.00');
    expect(released.withdrawableNgn).toBe('98000.00');
    await resetPolicy();
  }, 60_000);

  itDb('AC-08: a risk exception is reserved, not paid, and is the only manual gate', async () => {
    const userId = await createCustomer('ac08');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    await applyPolicy({ review_threshold_ngn: 20000 });
    const attemptsBefore = transferAttempts;

    const held = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '30000.00', idempotencyKey: `ac08-a-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(held.status).toBe('PENDING');
    expect(held.reviewStatus).toBe('PENDING');
    expect(held.statusDetail.stage).toBe('RISK_REVIEW');
    expect(transferAttempts).toBe(attemptsBefore);
    expect(Number((await getWallet(userId))?.frozenBalance)).toBe(30000);

    const summary = await getWithdrawalOperationsSummary();
    expect(summary.reviewQueue).toBeGreaterThanOrEqual(1);

    const approved = await adminReviewWithdrawal({
      actorId: 1,
      withdrawalUid: String(held.withdrawalId),
      decision: 'APPROVE',
      note: 'verified with customer on staging',
    });
    expect(approved.reviewStatus).toBe('APPROVED');
    expect(transferAttempts).toBe(attemptsBefore + 1);
    expect(['PROCESSING', 'COMPLETED']).toContain(approved.status);

    // Reject path: reservation released, nothing sent.
    const second = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '25000.00', idempotencyKey: `ac08-b-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(second.reviewStatus).toBe('PENDING');
    const frozenBeforeReject = Number((await getWallet(userId))?.frozenBalance);
    const rejected = await adminReviewWithdrawal({
      actorId: 1,
      withdrawalUid: String(second.withdrawalId),
      decision: 'REJECT',
      note: 'beneficiary belongs to a third party',
    });
    expect(rejected.status).toBe('FAILED');
    expect(rejected.reviewStatus).toBe('REJECTED');
    expect(Number((await getWallet(userId))?.frozenBalance)).toBeLessThan(frozenBeforeReject);
    expect(transferAttempts).toBe(attemptsBefore + 1);
    await resetPolicy();
  }, 90_000);

  itDb('AC-09: global pause, per-provider pause and provider permission are enforced', async () => {
    const userId = await createCustomer('ac09');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');

    await applyPolicy({ paused_globally: true, pause_reason: 'bank network maintenance' });
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '1000.00', idempotencyKey: `ac09-a-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'WITHDRAWALS_PAUSED' });

    await applyPolicy({ paused_globally: false, paused_gateways: ['PAYSTACK'] });
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '1000.00', idempotencyKey: `ac09-b-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'PAYOUT_PROVIDER_PAUSED' });

    await applyPolicy({ paused_gateways: [], payout_gateways: ['FLUTTERWAVE'] });
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '1000.00', idempotencyKey: `ac09-c-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'PAYOUT_PROVIDER_NOT_PERMITTED' });

    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { user_id: userId } }));
    expect(rows).toBe(0);

    // A pause must also stop a withdrawal that is already QUEUED — otherwise a
    // worker tick would defeat the operator's stop switch.
    await resetPolicy();
    const queued = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '2000.00', idempotencyKey: `ac09-d-${uniq()}`, gateway: 'PAYSTACK',
    });
    const attemptsBeforePause = transferAttempts;
    await applyPolicy({ paused_globally: true, pause_reason: 'operator stop' });
    const queuedRow = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletWithdrawal.findFirst({ where: { user_id: userId, status: 'PENDING' }, orderBy: { created_at: 'desc' } }),
    );
    if (queuedRow) {
      const blocked = await dispatchWithdrawal({ withdrawalId: queuedRow.id, tenantId: 1, userId, source: 'WORKER' });
      expect(blocked.outcome).toBe('SKIPPED');
      expect(blocked.message).toContain('paused');
    } else {
      // The submission already completed inside the request: nothing queued.
      expect(['PROCESSING', 'COMPLETED']).toContain(queued.status);
    }
    expect(transferAttempts).toBe(attemptsBeforePause);
    await resetPolicy();
  }, 60_000);

  itDb('AC-10: a wallet balance with no provider settlement cannot be paid out', async () => {
    const userId = await createCustomer('ac10');
    const account = await verifiedBankAccount(userId);
    // Balance created without any provider-confirmed settlement.
    await creditWalletWithoutFunding(userId, '50000.00');
    const pool = await poolBalance();
    const attemptsBefore = transferAttempts;

    // Force the pool to be the binding constraint by asking for more than it holds.
    const requested = (pool + 1_000).toFixed(2);
    if (Number(requested) > 50000) {
      await creditWalletWithoutFunding(userId, (Number(requested) - 50000).toFixed(2));
    }
    await applyPolicy({ max_withdrawal_ngn: null, daily_withdrawal_limit_ngn: null });

    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: requested, idempotencyKey: `ac10-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'PAYOUT_FUNDING_UNAVAILABLE' });
    expect(transferAttempts).toBe(attemptsBefore);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { user_id: userId } }));
    expect(rows).toBe(0);
    await resetPolicy();
  }, 60_000);

  itDb('AC-11: an unknown provider outcome stays PROCESSING, is never re-sent, and the worker confirms it', async () => {
    const userId = await createCustomer('ac11');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    payoutBehavior = 'timeout';

    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '15000.00', idempotencyKey: `ac11-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'PAYOUT_OUTCOME_UNKNOWN' });

    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.findFirst({ where: { user_id: userId } }));
    expect(row?.status).toBe('PROCESSING');
    expect(row?.provider_status).toBe('INITIATION_UNKNOWN');
    expect(Number((await getWallet(userId))?.frozenBalance)).toBe(15000);
    // Exactly one provider attempt for THIS withdrawal. (A global attempt
    // counter also moves when the poll below processes other suites' rows in
    // the shared evidence database, so the contract is asserted per-reference.)
    expect(transferAttemptsByReference.get(row!.reference) ?? 0).toBe(1);

    // The worker polls on an interval; simulate that the interval has passed.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletWithdrawal.updateMany({ where: { user_id: userId }, data: { last_synced_at: new Date(Date.now() - 5 * 60_000) } }),
    );
    payoutBehavior = 'pending';
    verifyBehavior = 'success';
    const summary = await processPendingWithdrawals({ limit: 10, pollAfterSeconds: 30 });
    expect(summary.polled).toBeGreaterThanOrEqual(1);
    expect(transferAttemptsByReference.get(row!.reference) ?? 0).toBe(1); // still exactly one transfer — never re-sent

    const after = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.findUnique({ where: { id: row!.id } }));
    expect(after?.status).toBe('COMPLETED');
    expect(after?.funding_movement_key).toBe(`giftcard_withdrawal_paid:${after?.reference}`);
    expect(Number((await getWallet(userId))?.frozenBalance)).toBe(0);
  }, 90_000);

  itDb('AC-12: a definitive provider failure releases the reservation with no ledger debit', async () => {
    const userId = await createCustomer('ac12');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    payoutBehavior = 'failed';
    const balanceBefore = Number((await getWallet(userId))?.balance);

    const result = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '20000.00', idempotencyKey: `ac12-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(result.status).toBe('FAILED');
    expect(result.failureReason).toBeTruthy();

    const wallet = await getWallet(userId);
    expect(Number(wallet?.balance)).toBe(balanceBefore);
    expect(Number(wallet?.frozenBalance)).toBe(0);
    const debitCount = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { wallet: { user_id: userId }, category: 'WITHDRAWAL' } }),
    );
    expect(debitCount).toBe(0);
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.findFirst({ where: { user_id: userId } }));
    expect(row?.funding_movement_key).toBeNull();
    payoutBehavior = 'pending';
  }, 60_000);

  itDb('AC-13: a provider reversal after completion restores the wallet and reverses the funding', async () => {
    const userId = await createCustomer('ac13');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    verifyBehavior = 'success';
    const result = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '12000.00', idempotencyKey: `ac13-${uniq()}`, gateway: 'PAYSTACK',
    });
    const completed = await verifyWithdrawalStatus({ userId, withdrawalUid: String(result.withdrawalId) });
    expect(completed.status).toBe('COMPLETED');

    const payload = JSON.stringify({
      id: `reverse-${uniq()}`,
      event: 'transfer.reversed',
      data: { reference: String(result.reference), transfer_code: 'TRF_mock_reverse', status: 'reversed', amount: 1200000 },
    });
    const signature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!).update(payload).digest('hex');
    const reversed = await processPayoutWebhook({
      gateway: 'PAYSTACK',
      rawBody: payload,
      headers: { 'x-paystack-signature': signature },
    });
    expect((reversed as { withdrawal?: { status: string } }).withdrawal?.status).toBe('REVERSED');

    const wallet = await getWallet(userId);
    // 98,000 settled - 12,000 paid + 12,000 restored
    expect(Number(wallet?.balance)).toBe(98000);
    expect(Number(wallet?.frozenBalance)).toBe(0);
    const reversedKey = `giftcard_withdrawal_reversed:${result.reference}`;
    expect(await movementLegs(reversedKey, 'MARKETPLACE_SETTLEMENT')).toEqual({ credit: 0, debit: 12000 });
    expect(await movementLegs(reversedKey, 'CUSTOMER_WALLET_LIABILITY')).toEqual({ credit: 12000, debit: 0 });
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.findFirst({ where: { user_id: userId } }));
    expect(row?.funding_reversal_key).toBe(`giftcard_withdrawal_reversed:${row?.reference}`);
  }, 90_000);

  itDb('AC-14: daily count/amount limits stop abuse and the retired legacy endpoint stays closed', async () => {
    const userId = await createCustomer('ac14');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '100.00');
    await applyPolicy({ daily_withdrawal_count_limit: 2, daily_withdrawal_limit_ngn: 30000, max_withdrawal_ngn: null, review_threshold_ngn: null });

    await initiateWalletWithdrawal({ userId, bankAccountId: account.id, amountNgn: '10000.00', idempotencyKey: `ac14-a-${uniq()}`, gateway: 'PAYSTACK' });
    await initiateWalletWithdrawal({ userId, bankAccountId: account.id, amountNgn: '10000.00', idempotencyKey: `ac14-b-${uniq()}`, gateway: 'PAYSTACK' });
    await expect(initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '10000.00', idempotencyKey: `ac14-c-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'DAILY_WITHDRAWAL_COUNT_LIMIT' });

    const other = await createCustomer('ac14b');
    const otherAccount = await verifiedBankAccount(other);
    await settleRedemption(other, '100.00');
    await applyPolicy({ daily_withdrawal_count_limit: 10, daily_withdrawal_limit_ngn: 15000 });
    await expect(initiateWalletWithdrawal({
      userId: other, bankAccountId: otherAccount.id, amountNgn: '20000.00', idempotencyKey: `ac14-d-${uniq()}`, gateway: 'PAYSTACK',
    })).rejects.toMatchObject({ code: 'DAILY_WITHDRAWAL_LIMIT' });

    // The legacy direct-debit endpoint is retired unless explicitly re-enabled.
    expect(process.env.WMPC_LEGACY_WALLET_WITHDRAW_ENABLED).not.toBe('true');
    await resetPolicy();
  }, 90_000);

  itDb('AC-15: the finance queue exposes real states and the worker submits queued work automatically', async () => {
    const userId = await createCustomer('ac15');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '50.00');
    payoutBehavior = 'failed';

    const failed = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '5000.00', idempotencyKey: `ac15-a-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(failed.status).toBe('FAILED');
    payoutBehavior = 'pending';

    const queue = await listAdminWithdrawalQueue({ status: 'FAILED', limit: 50 });
    expect(queue.some((row) => row.reference === failed.reference)).toBe(true);
    expect(JSON.stringify(queue)).not.toContain('0123456789');

    const summary = await processPendingWithdrawals({ limit: 5, pollAfterSeconds: 30 });
    expect(summary.errors).toHaveLength(0);
    const ops = await getWithdrawalOperationsSummary();
    expect(ops.policyVersion).toBeGreaterThanOrEqual(1);
    expect(ops.funding.payoutPoolNgn).toBeGreaterThan(0);
    expect(typeof ops.averageSecondsToCompletion24h === 'number' || ops.averageSecondsToCompletion24h === null).toBe(true);
  }, 90_000);

  itDb('AC-16: a worker or admin retry cannot create a second transfer for one withdrawal', async () => {
    const userId = await createCustomer('ac16');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '40.00');
    const attemptsBefore = transferAttempts;
    const result = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '4000.00', idempotencyKey: `ac16-${uniq()}`, gateway: 'PAYSTACK',
    });
    expect(result.status).toBe('PROCESSING');
    expect(transferAttempts).toBe(attemptsBefore + 1);

    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletWithdrawal.findFirst({ where: { user_id: userId } }));
    const second = await dispatchWithdrawal({ withdrawalId: row!.id, tenantId: 1, userId, source: 'WORKER' });
    expect(second.outcome).toBe('SKIPPED');
    expect(transferAttempts).toBe(attemptsBefore + 1);
  }, 60_000);

  itDb('AC-17: a duplicate-reference rejection never releases funds while a transfer may exist', async () => {
    const userId = await createCustomer('ac17');
    const account = await verifiedBankAccount(userId);
    await settleRedemption(userId, '40.00');
    payoutBehavior = 'duplicate';
    verifyBehavior = 'success';
    const attemptsBefore = transferAttempts;

    const result = await initiateWalletWithdrawal({
      userId, bankAccountId: account.id, amountNgn: '4000.00', idempotencyKey: `ac17-${uniq()}`, gateway: 'PAYSTACK',
    });
    // The provider's duplicate rejection is resolved by asking what exists, so
    // the withdrawable money is never returned while a real transfer stands.
    expect(transferAttempts).toBe(attemptsBefore + 1);
    expect(result.status).toBe('COMPLETED');
    const wallet = await getWallet(userId);
    // 40.00 card → 40 000 gross − 2% quote fee = 39 200 net; minus the 4 000 payout.
    expect(Number(wallet?.balance)).toBe(35200);
    expect(Number(wallet?.frozenBalance)).toBe(0);
    const debits = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletLedger.count({ where: { wallet: { user_id: userId }, category: 'WITHDRAWAL' } }),
    );
    expect(debits).toBe(1);
    payoutBehavior = 'pending';
  }, 60_000);
});
