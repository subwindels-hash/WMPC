// ============================================================
// WMPC — shared fixtures for the vendor payout DB suites (Session 38b/38c)
//
// Creates a real tenant, users, vendor profile, verified settlement account,
// commission rule, paid order, escrow hold and pricing so a test can walk the
// whole settlement journey against the ACTUAL schema and RLS — no mocks.
//
// Every module instance is per test file (vitest isolation), so `created` and
// `ACCOUNT_KEY` are scoped to the suite that imports them.
// ============================================================

import { TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  ensureSettlementForPaidOrder,
  refreshSettlementSchedule,
  confirmDelivery,
  confirmCompletion,
} from '../src/services/vendorPayout.service.js';
import { defaultVendorPayoutPolicy, invalidatePayoutPolicyCache, saveVendorPayoutPolicy } from '../src/services/payoutPolicy.service.js';

export const DAY = 24 * 60 * 60 * 1000;
export const HOUR = 60 * 60 * 1000;
export const ACCOUNT_KEY = `test-marketplace-${process.pid.toString(36)}-${Date.now().toString(36)}`;
export const created = { tenantIds: [] as number[], userIds: [] as number[], orderIds: [] as number[], productIds: [] as number[], ruleIds: [] as number[], settlementIds: [] as number[] };

/** Name prefix for the rows this suite creates (cleanup + debuggability). */
export const PREFIX = 'payoutkit';

export async function settlementRow(orderId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` } }));
}

/**
 * Every case starts from a clean funding ledger. The ledger is append-only by
 * design, so the test harness (not the service) is what clears it; otherwise a
 * payable left open by one case would show up in the next case's balances.
 */
export async function resetLedger() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const account = await tx.marketplaceFundingAccount.findFirst({ where: { account_key: ACCOUNT_KEY }, select: { id: true } });
    if (!account) return;
    await tx.marketplaceFundingEntry.deleteMany({ where: { account_id: account.id } });
    await tx.marketplaceFundingAccount.update({
      where: { id: account.id },
      data: { provider_confirmed_balance: null, provider_confirmed_at: null, provider_balance_source: null },
    });
  });
}

export async function resetPolicy(overrides: Record<string, unknown> = {}) {
  invalidatePayoutPolicyCache();
  await saveVendorPayoutPolicy({ ...defaultVendorPayoutPolicy(), funding_account_key: ACCOUNT_KEY, ...overrides, confirmLivePayouts: false });
  invalidatePayoutPolicyCache();
}

export async function seedScenario(input: { vendorType: 'PHYSICAL' | 'DIGITAL' | 'FOOD' | 'SERVICE'; productType: 'PHYSICAL' | 'DIGITAL' | 'SERVICE'; gross?: number }) {
  const gross = input.gross ?? 10_000;
  const suffix = uniq();
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.create({ data: { name: `${PREFIX}-${suffix}`, slug: `${PREFIX}-${suffix}` }, select: { id: true } });
    created.tenantIds.push(tenant.id);
    const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'] } }, select: { id: true, name: true } });
    const roleId = (n: string) => roles.find((r) => r.name === n)!.id;
    const mkUser = async (kind: 'customer' | 'vendor' | 'admin' | 'super') => {
      const user = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          email: `${PREFIX}-${kind}-${suffix}-${Math.random().toString(16).slice(2, 8)}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: PREFIX,
          last_name: kind,
          role_id: roleId(kind === 'customer' ? 'CUSTOMER' : kind === 'vendor' ? 'VENDOR' : kind === 'admin' ? 'ADMIN' : 'SUPER_ADMIN'),
          account_status: 'ACTIVE',
        },
        select: { id: true },
      });
      created.userIds.push(user.id);
      return user.id;
    };
    const customerId = await mkUser('customer');
    const vendorId = await mkUser('vendor');
    const adminId = await mkUser('admin');
    const superAdminId = await mkUser('super');

    await tx.vendorProfile.create({
      data: { tenant_id: tenant.id, user_id: vendorId, vendor_type: input.vendorType === 'PHYSICAL' ? 'GENERAL' : input.vendorType, business_name: `Vendor ${suffix}`, what_are_you_selling: 'goods', is_verified: true },
      select: { id: true },
    });
    await tx.wallet.create({ data: { tenant_id: tenant.id, user_id: vendorId, balance: 0 } });
    await tx.vendorSettlementAccount.create({
      data: {
        tenant_id: tenant.id,
        vendor_id: vendorId,
        legal_business_name: `Vendor ${suffix} Ltd`,
        settlement_currency: 'NGN',
        bank_country: 'NG',
        bank_name: 'WMPC Test Bank',
        bank_account_identifier: '0123456789',
        account_holder_name: `Vendor ${suffix}`,
        verification_status: 'VERIFIED',
        provider_connection: JSON.stringify({ bank_code: '058' }),
      },
      select: { id: true },
    });
    const rule = await tx.commissionRule.create({
      data: { name: `${PREFIX}-vendor-rule-${suffix}`, scope: 'VENDOR', vendor_id: vendorId, rate: 10, priority: 1, is_active: true, tenant_id: tenant.id },
      select: { id: true },
    });
    created.ruleIds.push(rule.id);
    const product = await tx.product.create({
      data: { tenant_id: tenant.id, vendor_id: vendorId, name: `Fund Product ${suffix}`, slug: `${PREFIX}-product-${suffix}`, price: gross, product_type: input.productType, status: 'ACTIVE', stock: 10 },
      select: { id: true },
    });
    created.productIds.push(product.id);
    const order = await tx.order.create({
      data: {
        tenant_id: tenant.id,
        order_number: `WMPC-${PREFIX.toUpperCase()}-${suffix}`,
        customer_id: customerId,
        vendor_id: vendorId,
        status: 'PAID',
        subtotal: gross,
        total_amount: gross,
        currency: 'NGN',
        payment_method: 'PAYSTACK',
        paid_at: new Date(),
        items: { create: { tenant_id: tenant.id, product_id: product.id, product_name: 'Test Product', quantity: 1, unit_price: gross, total_price: gross } },
      },
      select: { id: true },
    });
    created.orderIds.push(order.id);
    await tx.orderStatusHistory.create({ data: { tenant_id: tenant.id, order_id: order.id, status: 'PAID', changed_by: customerId, note: 'verified payment' } });
    await tx.escrowLedger.create({ data: { tenant_id: tenant.id, order_id: order.id, amount_held: gross, status: 'HELD' } });
    return { tenantId: tenant.id, vendorId, customerId, adminId, superAdminId, orderId: order.id, gross };
  });
}

export async function settleAndComplete(scope: { orderId: number; customerId: number }) {
  const creation = await ensureSettlementForPaidOrder(scope.orderId);
  await confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
  await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
  await refreshSettlementSchedule(creation.settlementId!);
  // Move the recorded due instant into the past (what five real days produce).
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const past = new Date(Date.now() - 60_000);
    await tx.vendorSettlementTrigger.update({ where: { settlement_id: creation.settlementId! }, data: { due_at: past } });
    await tx.vendorSettlement.update({ where: { id: creation.settlementId! }, data: { settlement_date: past } });
  });
  return creation;
}

export async function entriesFor(settlementId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.marketplaceFundingEntry.findMany({ where: { settlement_id: settlementId }, orderBy: { id: 'asc' } }),
  );
}

export async function financeNotifications(userId: number, title: string) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    // Raw SQL on purpose: the notification row is written by a separate,
    // fire-and-forget transaction, and a parameterised read is the most direct
    // way to observe it without any client-side query shaping.
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.$queryRawUnsafe<Array<{ id: number; body: string | null }>>(
        'SELECT id, body FROM notifications WHERE user_id = $1 AND title = $2 ORDER BY id ASC',
        userId,
        title,
      ),
    );
    if (rows.length) return rows;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return [] as Array<{ id: number; body: string | null }>;
}


/** Full teardown for a suite: removes everything `seedScenario` created. */
export async function cleanupPayoutFixtures() {
  await resetPolicy();
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (created.orderIds.length) {
      const settlements = await tx.vendorSettlement.findMany({ where: { order_id: { in: created.orderIds } }, select: { id: true } });
      const ids = settlements.map((s) => s.id);
      if (ids.length) {
        await tx.marketplaceFundingEntry.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.payoutProviderEvent.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.vendorPayoutExecution.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.vendorSettlementTrigger.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.settlementHold.deleteMany({ where: { settlement_id: { in: ids } } });
        await tx.vendorSettlement.deleteMany({ where: { id: { in: ids } } });
      }
      await tx.refund.deleteMany({ where: { order_id: { in: created.orderIds } } });
      await tx.vendorDeliveryConfirmation.deleteMany({ where: { order_id: { in: created.orderIds } } });
      await tx.escrowEvent.deleteMany({ where: { escrow: { order_id: { in: created.orderIds } } } });
      await tx.escrowLedger.deleteMany({ where: { order_id: { in: created.orderIds } } });
      await tx.orderStatusHistory.deleteMany({ where: { order_id: { in: created.orderIds } } });
      await tx.orderItem.deleteMany({ where: { order_id: { in: created.orderIds } } });
      await tx.order.deleteMany({ where: { id: { in: created.orderIds } } });
    }
    if (created.ruleIds.length) await tx.commissionRule.deleteMany({ where: { id: { in: created.ruleIds } } });
    if (created.productIds.length) await tx.product.deleteMany({ where: { id: { in: created.productIds } } });
    if (created.userIds.length) {
      await tx.notification.deleteMany({ where: { user_id: { in: created.userIds } } });
      await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: created.userIds } } } });
      await tx.wallet.deleteMany({ where: { user_id: { in: created.userIds } } });
      await tx.vendorSettlementAccount.deleteMany({ where: { vendor_id: { in: created.userIds } } });
      await tx.vendorProfile.deleteMany({ where: { user_id: { in: created.userIds } } });
      await tx.user.deleteMany({ where: { id: { in: created.userIds } } });
    }
    const accounts = await tx.marketplaceFundingAccount.findMany({ where: { account_key: ACCOUNT_KEY }, select: { id: true } });
    if (accounts.length) await tx.marketplaceFundingEntry.deleteMany({ where: { account_id: { in: accounts.map((a) => a.id) } } });
    await tx.marketplaceFundingAccount.deleteMany({ where: { account_key: ACCOUNT_KEY } });
    if (created.tenantIds.length) await tx.tenant.deleteMany({ where: { id: { in: created.tenantIds } } });
  });
}

/** Reset the configured policy back to defaults, keeping the suite's account key. */
export async function resetPolicyToDefaults() {
  await resetPolicy();
}
