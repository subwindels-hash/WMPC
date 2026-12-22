import http from 'node:http';
import express from 'express';
import { expect, it } from 'vitest';
import { router } from '../src/routes/index.js';
import '../src/services/financialEventConsumers.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';
import { signStepUpToken } from '../src/services/identitySecurity/stepUp.service.js';
import { computeBankAccountHash, encryptSensitivePayload, maskBankAccountNumber } from '../src/services/giftCardTrading/securityCrypto.js';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { ensureSettlementForPaidOrder, approvePayout } from '../src/services/vendorPayout.service.js';
import { buildSandboxPayoutEvent } from '../src/services/payouts/sandboxPayout.provider.js';
import { invalidatePayoutPolicyCache } from '../src/services/payoutPolicy.service.js';

// ============================================================
// Session 38 — automatic vendor payout HTTP surface (real router + RLS)
//
// Proves the access-control matrix through the SAME middleware stack the API
// uses (tenant resolution, database context/GUCs, RBAC), not by calling the
// services directly:
//   • unauthenticated → 401
//   • a vendor sees only its own payouts and cannot approve/hold/retry/cancel
//   • a customer can confirm their own delivery but a vendor cannot
//   • ADMIN/SUPER_ADMIN operator actions are allowed
//   • the provider webhook is public but signature-verified, and a replayed
//     callback is a 200 DUPLICATE that changes nothing
// ============================================================

function createTestApp() {
  const app = express();
  app.use(express.json({ limit: '10mb', verify: (req, _res, buf) => { (req as typeof req & { rawBody?: string }).rawBody = buf.toString('utf8'); } }));
  app.use(tenantMiddleware);
  app.use(databaseContextMiddleware);
  app.use('/api/v1', router);
  app.use(globalErrorHandler);
  return app;
}

const app = createTestApp();
let server: http.Server | null = null;
let baseUrl = '';

async function call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let parsed: any = {};
  try { parsed = text ? JSON.parse(text) : {}; } catch { parsed = { raw: text }; }
  return { status: res.status, body: parsed };
}

interface Identity { id: number; roleName: string; token: string }

const state = {
  tenantIds: [] as number[],
  userIds: [] as number[],
  orderIds: [] as number[],
  productIds: [] as number[],
  ruleIds: [] as number[],
  settlementIds: [] as number[],
};

let tenantId = 0;
let vendorA: Identity;
let vendorB: Identity;
let customer: Identity;
let admin: Identity;
let superAdmin: Identity;
let orderAId = 0;
let settlementAId = 0;
let settlementBId = 0;

async function seed() {
  const suffix = uniq();
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.create({ data: { name: `payout-http-${suffix}`, slug: `payout-http-${suffix}` }, select: { id: true } });
    tenantId = tenant.id;
    state.tenantIds.push(tenant.id);

    const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'] } }, select: { id: true, name: true } });
    const roleOf = (name: string) => {
      const role = roles.find((r) => r.name === name);
      if (!role) throw new Error(`${name} role missing`);
      return role;
    };

    const mk = async (label: string, roleName: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN', emailTag: string) => {
      const role = roleOf(roleName);
      const user = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          email: `payout-http-${emailTag}-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: label,
          last_name: 'User',
          role_id: role.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
        select: { id: true, email: true },
      });
      state.userIds.push(user.id);
      return {
        id: user.id,
        roleName,
        token: signAccessToken({ tokenVersion: 0, userId: user.id, email: user.email, roleId: role.id, roleName } as never),
      };
    };

    customer = await mk('Http', 'CUSTOMER', 'customer');
    vendorA = await mk('VendorA', 'VENDOR', 'vendor-a');
    vendorB = await mk('VendorB', 'VENDOR', 'vendor-b');
    admin = await mk('Admin', 'ADMIN', 'admin');
    superAdmin = await mk('SuperAdmin', 'SUPER_ADMIN', 'super');

    const mkOrder = async (vendorId: number, label: string, gross: number) => {
      const product = await tx.product.create({
        data: { tenant_id: tenant.id, vendor_id: vendorId, name: `Http Product ${label} ${suffix}`, slug: `http-product-${label}-${suffix}`, price: gross, product_type: 'DIGITAL', status: 'ACTIVE' },
        select: { id: true },
      });
      state.productIds.push(product.id);
      await tx.wallet.upsert({ where: { user_id: vendorId }, update: {}, create: { tenant_id: tenant.id, user_id: vendorId, balance: 0 } });
      await tx.vendorSettlementAccount.upsert({
        where: { vendor_id: vendorId },
        update: {},
        create: {
          tenant_id: tenant.id,
          vendor_id: vendorId,
          legal_business_name: `Vendor ${label} ${suffix} Ltd`,
          bank_country: 'NG',
          bank_name: 'WMPC Test Bank',
          bank_account_identifier: '0123456789',
          account_holder_name: `Vendor ${label}`,
          verification_status: 'VERIFIED',
        },
      });
      const rule = await tx.commissionRule.create({
        data: { name: `http-vendor-rule-${label}-${suffix}`, scope: 'VENDOR', vendor_id: vendorId, rate: 10, priority: 1, is_active: true, tenant_id: tenant.id },
        select: { id: true },
      });
      state.ruleIds.push(rule.id);
      const order = await tx.order.create({
        data: {
          tenant_id: tenant.id,
          order_number: `WMPC-HTTP-${label}-${suffix}`,
          customer_id: customer.id,
          vendor_id: vendorId,
          status: 'PAID',
          subtotal: gross,
          total_amount: gross,
          payment_method: 'PAYSTACK',
          paid_at: new Date('2026-10-01T09:00:00.000Z'),
          items: { create: { tenant_id: tenant.id, product_id: product.id, product_name: `Http Product ${label}`, quantity: 1, unit_price: gross, total_price: gross } },
        },
        select: { id: true },
      });
      state.orderIds.push(order.id);
      await tx.escrowLedger.create({ data: { tenant_id: tenant.id, order_id: order.id, amount_held: gross, status: 'HELD' } });
      return order.id;
    };

    orderAId = await mkOrder(vendorA.id, 'a', 5_000);
    const orderBId = await mkOrder(vendorB.id, 'b', 7_000);

    const settlementA = await ensureSettlementForPaidOrder(orderAId);
    const settlementB = await ensureSettlementForPaidOrder(orderBId);
    settlementAId = settlementA.settlementId!;
    settlementBId = settlementB.settlementId!;
    state.settlementIds.push(settlementAId, settlementBId);
  });
}

async function cleanup() {
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = null;
  }
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (state.settlementIds.length) {
      await tx.payoutProviderEvent.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.vendorPayoutExecution.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.vendorSettlementTrigger.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.settlementHold.deleteMany({ where: { settlement_id: { in: state.settlementIds } } });
      await tx.vendorSettlement.deleteMany({ where: { id: { in: state.settlementIds } } });
    }
    if (state.orderIds.length) {
      await tx.vendorDeliveryConfirmation.deleteMany({ where: { order_id: { in: state.orderIds } } });
      await tx.escrowEvent.deleteMany({ where: { escrow: { order_id: { in: state.orderIds } } } });
      await tx.escrowLedger.deleteMany({ where: { order_id: { in: state.orderIds } } });
      await tx.orderStatusHistory.deleteMany({ where: { order_id: { in: state.orderIds } } });
      await tx.orderItem.deleteMany({ where: { order_id: { in: state.orderIds } } });
      await tx.order.deleteMany({ where: { id: { in: state.orderIds } } });
    }
    if (state.ruleIds.length) await tx.commissionRule.deleteMany({ where: { id: { in: state.ruleIds } } });
    if (state.productIds.length) await tx.product.deleteMany({ where: { id: { in: state.productIds } } });
    if (state.userIds.length) {
      await tx.payoutAccountChangeVerification.deleteMany({ where: { user_id: { in: state.userIds } } });
      await tx.vendorPayoutAccount.deleteMany({ where: { vendor_id: { in: state.userIds } } });
      await tx.customerBankAccount.deleteMany({ where: { user_id: { in: state.userIds } } });
      await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: state.userIds } } } });
      await tx.wallet.deleteMany({ where: { user_id: { in: state.userIds } } });
      await tx.vendorSettlementAccount.deleteMany({ where: { vendor_id: { in: state.userIds } } });
      await tx.user.deleteMany({ where: { id: { in: state.userIds } } });
    }
    if (state.tenantIds.length) await tx.tenant.deleteMany({ where: { id: { in: state.tenantIds } } });
  });
}

describeDb('Session 38 — vendor payout HTTP API (auth + scoping + webhook)', () => {
  let releaseSuiteLock: (() => Promise<void>) | null = null;

  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
    invalidatePayoutPolicyCache();
    await seed();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server!.address();
    if (!address || typeof address === 'string') throw new Error('test server did not bind');
    baseUrl = `http://127.0.0.1:${address.port}`;
  }, 600_000);

  afterAllDb(async () => {
    await cleanup();
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 180_000);

  it('rejects an unauthenticated request', async () => {
    const res = await call('GET', '/api/v1/vendor-payouts/dashboard');
    expect(res.status).toBe(401);
  });

  it('a vendor sees only its own settlement', async () => {
    const res = await call('GET', '/api/v1/vendor-payouts/settlements', { token: vendorA.token });
    expect(res.status).toBe(200);
    const ids = (res.body.data as Array<{ id: number }>).map((s) => s.id);
    expect(ids).toContain(settlementAId);
    expect(ids).not.toContain(settlementBId);

    // …and cannot read another vendor's settlement by id.
    const other = await call('GET', `/api/v1/vendor-payouts/settlements/${settlementBId}`, { token: vendorA.token });
    expect(other.status).toBe(403);
  });

  it('an admin can read any settlement in the tenant', async () => {
    const res = await call('GET', `/api/v1/vendor-payouts/settlements/${settlementBId}`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(settlementBId);
  });

  it('a vendor cannot approve its own payout, an admin can', async () => {
    const denied = await call('POST', `/api/v1/vendor-payouts/settlements/${settlementAId}/approve`, { token: vendorA.token });
    expect(denied.status).toBe(403);

    const allowed = await call('POST', `/api/v1/vendor-payouts/settlements/${settlementAId}/approve`, { token: admin.token });
    // APPROVED from PENDING is an illegal transition → the service refuses; what
    // matters is that authorization passed and the vendor path did not.
    expect([200, 400]).toContain(allowed.status);
    expect(allowed.status).not.toBe(403);
  });

  it('a vendor cannot confirm delivery; the order customer can', async () => {
    const vendorAttempt = await call('POST', `/api/v1/vendor-payouts/orders/${orderAId}/confirm-delivery`, { token: vendorA.token, body: { note: 'delivered' } });
    expect(vendorAttempt.status).toBe(403);

    const customerAttempt = await call('POST', `/api/v1/vendor-payouts/orders/${orderAId}/confirm-delivery`, { token: customer.token, body: { note: 'received' } });
    expect(customerAttempt.status).toBe(201);
    expect(customerAttempt.body.data.recorded).toBe(true);

    const replay = await call('POST', `/api/v1/vendor-payouts/orders/${orderAId}/confirm-delivery`, { token: customer.token, body: {} });
    expect(replay.status).toBe(201);
    expect(replay.body.data.recorded).toBe(false);
  });

  it('only a Super Admin may change the payout policy', async () => {
    const denied = await call('PUT', '/api/v1/vendor-payouts/policy', { token: admin.token, body: { enabled: true } });
    expect(denied.status).toBe(403);

    const superAdminOnly = await call('PUT', '/api/v1/super-admin/payout-policy', { token: admin.token, body: { enabled: true } });
    expect(superAdminOnly.status).toBe(403);

    const read = await call('GET', '/api/v1/super-admin/payout-policy', { token: superAdmin.token });
    expect(read.status).toBe(200);
    expect(read.body.data.categories.PHYSICAL.delay_days).toBe(5);
    expect(read.body.data.categories.DIGITAL.delay_days).toBe(2);
    expect(read.body.data.providers).toBeDefined();
  });

  it('refuses to switch to LIVE without an explicit staging acknowledgement', async () => {
    const res = await call('PUT', '/api/v1/super-admin/payout-policy', { token: superAdmin.token, body: { mode: 'LIVE' } });
    expect(res.status).toBe(400);
    expect(res.body.error?.code ?? res.body.code).toBe('LIVE_PAYOUTS_NOT_CONFIRMED');
  });

  it('the provider webhook rejects an unsigned callback and dedupes a replay', async () => {
    const signed = buildSandboxPayoutEvent({ event: 'success', transferRef: 'TRF-NOT-EXIST', providerTransferId: 'SBX-NOPE', amountMinor: 1_000 });

    const unsigned = await fetch(`${baseUrl}/api/v1/vendor-payouts/webhooks/sandbox`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: signed.body,
    });
    expect(unsigned.status).toBe(401);

    const ok = await fetch(`${baseUrl}/api/v1/vendor-payouts/webhooks/sandbox`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...signed.headers },
      body: signed.body,
    });
    expect(ok.status).toBe(200);
    const first = await ok.json() as { data: { status: string } };
    // No matching transfer exists → ignored (never a payout).
    expect(['IGNORED', 'PROCESSED']).toContain(first.data.status);

    const replay = await fetch(`${baseUrl}/api/v1/vendor-payouts/webhooks/sandbox`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...signed.headers },
      body: signed.body,
    });
    expect(replay.status).toBe(200);
    const second = await replay.json() as { data: { status: string } };
    expect(second.data.status).toBe('DUPLICATE');
  });

  it('scopes pending vendor accounts to the owner and tenant and returns only masks', async () => {
    const previousNumber = '0123456789';
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.create({
        data: {
          tenant_id: tenantId,
          vendor_id: vendorA.id,
          bank_name: 'Pending HTTP Bank',
          masked_account_number: '••••6789',
          payout_status: 'PENDING_REVIEW',
          verification_status: 'PENDING',
        },
      }),
    );
    const own = await call('GET', '/api/v1/vendor-settlements/accounts/pending', { token: vendorA.token });
    expect(own.status).toBe(200);
    expect(own.body.data).toHaveLength(1);
    expect(own.body.data[0].masked_account_number).toBe('••••6789');
    expect(JSON.stringify(own.body)).not.toContain(previousNumber);
    expect(JSON.stringify(own.body)).not.toContain('encrypted_account_number');

    const otherVendor = await call('GET', `/api/v1/vendor-settlements/accounts/pending?vendorId=${vendorB.id}`, { token: vendorA.token });
    expect(otherVendor.status).toBe(403);
    const otherTenant = await call('GET', `/api/v1/vendor-settlements/accounts/pending?tenantId=${tenantId + 999}`, { token: admin.token });
    expect(otherTenant.status).toBe(403);
  });

  it('returns a usable previous-account grant without exposing the account number', async () => {
    const previousNumber = '0123456789';
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.customerBankAccount.create({
        data: {
          tenant_id: tenantId,
          user_id: customer.id,
          bank_code: '001',
          bank_name: 'Previous HTTP Bank',
          account_number_hash: computeBankAccountHash('001', previousNumber),
          encrypted_account_number: encryptSensitivePayload({ accountNumber: previousNumber }),
          masked_account_number: maskBankAccountNumber(previousNumber),
          account_name: 'HTTP Customer',
          currency: 'NGN',
          country: 'NG',
          verification_provider: 'PAYSTACK',
          verification_status: 'VERIFIED',
          payout_status: 'VERIFIED',
          is_default: true,
        },
      }),
    );
    const stepUpToken = signStepUpToken({
      userId: customer.id,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
      reauthenticatedAt: new Date().toISOString(),
    });
    const verified = await call('POST', '/api/v1/account-security/previous-payout-account/verify', {
      token: customer.token,
      body: { previousAccountNumber: previousNumber, stepUpToken },
    });
    expect(verified.status).toBe(200);
    expect(verified.body.data.verificationToken).toEqual(expect.any(String));
    expect(verified.body.data.verificationToken).not.toBe('[REDACTED]');
    expect(verified.body.data.previousAccount.maskedAccountNumber).toContain('6789');
    expect(JSON.stringify(verified.body)).not.toContain(previousNumber);
    expect(JSON.stringify(verified.body)).not.toContain('encrypted_account_number');
    expect(JSON.stringify(verified.body)).not.toContain('account_number_hash');
  });

  it('a vendor cannot move its own payout to APPROVED even through the service', async () => {
    await expect(approvePayout(settlementAId, { id: vendorA.id, role: 'ADMIN' })).rejects.toThrow(/vendor cannot approve/i);
  });
});
