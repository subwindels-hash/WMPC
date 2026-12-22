import { expect, it } from 'vitest';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, startTestNotificationWorker, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { ensureSettlementForPaidOrder, refreshSettlementSchedule, processSettlementPayout, handlePayoutWebhook, confirmCompletion, confirmDelivery, approvePayout, payoutDashboard, settlementLedgerEvidence, runVendorPayoutSweep } from '../src/services/vendorPayout.service.js';
import { defaultVendorPayoutPolicy, loadVendorPayoutPolicy, saveVendorPayoutPolicy, invalidatePayoutPolicyCache } from '../src/services/payoutPolicy.service.js';
import { buildSandboxPayoutEvent, sandboxSignature } from '../src/services/payouts/sandboxPayout.provider.js';

// ============================================================
// Session 38 — Automatic Vendor Payout engine (real PostgreSQL, real RLS)
//
// Proves the acceptance-critical behaviour end to end against the ACTUAL
// schema, ledger, escrow, policy and provider adapter — no mocks:
//   • exact eligibility timing for all four categories (5d / 2d / 0d / 0d)
//   • vendor self-delivery claims are not proof; customer/admin proof is
//   • dispute / refund / cancellation / chargeback handling
//   • duplicate worker runs and duplicate provider webhooks never double-pay
//   • provider failure retries / permanent-failure flagging without ledger drift
//   • commission + net math from CommissionRule
//   • a timezone change does not move the payout instant
//   • the Super Admin policy governs every delay
// ============================================================

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

type Scenario = {
  tenantId: number;
  vendorId: number;
  customerId: number;
  adminId: number;
  orderId: number;
  productId: number;
  settlementAccountId: number;
  escrowId: number;
  gross: number;
  paidAt: Date;
};

const created = {
  tenantIds: [] as number[],
  userIds: [] as number[],
  orderIds: [] as number[],
  productIds: [] as number[],
  settlementIds: [] as number[],
  ruleIds: [] as number[],
};

const ORIGINAL_POLICY = defaultVendorPayoutPolicy();

async function resetPolicy() {
  invalidatePayoutPolicyCache();
  await saveVendorPayoutPolicy({ ...ORIGINAL_POLICY, actorId: undefined, confirmLivePayouts: false });
  invalidatePayoutPolicyCache();
}

async function seedScenario(input: {
  vendorType: 'PHYSICAL' | 'DIGITAL' | 'FOOD' | 'SERVICE';
  productType: 'PHYSICAL' | 'DIGITAL' | 'SERVICE';
  gross?: number;
  paidAt?: Date;
  commissionPct?: number;
}): Promise<Scenario> {
  const gross = input.gross ?? 10_000;
  const paidAt = input.paidAt ?? new Date('2026-10-01T09:00:00.000Z');
  const suffix = uniq();

  const out = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.create({
      data: { name: `payout-${suffix}`, slug: `payout-${suffix}` },
      select: { id: true },
    });
    created.tenantIds.push(tenant.id);

    const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'] } }, select: { id: true, name: true } });
    const roleId = (name: string) => {
      const role = roles.find((r) => r.name === name);
      if (!role) throw new Error(`${name} role fixture missing`);
      return role.id;
    };

    const mkUser = async (kind: 'customer' | 'vendor' | 'admin') => {
      const user = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          email: `payout-${kind}-${suffix}-${Math.random().toString(16).slice(2, 8)}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'Payout',
          last_name: kind,
          role_id: roleId(kind === 'customer' ? 'CUSTOMER' : kind === 'vendor' ? 'VENDOR' : 'SUPER_ADMIN'),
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

    await tx.vendorProfile.create({
      data: { tenant_id: tenant.id, user_id: vendorId, vendor_type: input.vendorType === 'PHYSICAL' ? 'GENERAL' : input.vendorType, business_name: `Payout Vendor ${suffix}`, what_are_you_selling: 'goods', is_verified: true },
      select: { id: true },
    });
    await tx.wallet.create({ data: { tenant_id: tenant.id, user_id: vendorId, balance: 0 } });
    const account = await tx.vendorSettlementAccount.create({
      data: {
        tenant_id: tenant.id,
        vendor_id: vendorId,
        legal_business_name: `Payout Vendor ${suffix} Ltd`,
        settlement_currency: 'NGN',
        bank_country: 'NG',
        bank_name: 'WMPC Test Bank',
        bank_account_identifier: '0123456789',
        account_holder_name: `Payout Vendor ${suffix}`,
        verification_status: 'VERIFIED',
        provider_connection: JSON.stringify({ bank_code: '058' }),
      },
      select: { id: true },
    });

    // Vendor-scoped commission rule so the math is independent of whatever
    // global rule another test suite may have seeded.
    const rule = await tx.commissionRule.create({
      data: { name: `payout-vendor-rule-${suffix}`, scope: 'VENDOR', vendor_id: vendorId, rate: input.commissionPct ?? 10, priority: 1, is_active: true, tenant_id: tenant.id },
    });
    created.ruleIds.push(rule.id);

    const product = await tx.product.create({
      data: {
        tenant_id: tenant.id,
        vendor_id: vendorId,
        name: `Payout Product ${suffix}`,
        slug: `payout-product-${suffix}`,
        price: gross,
        product_type: input.productType,
        status: 'ACTIVE',
        stock: 100,
      },
      select: { id: true },
    });
    created.productIds.push(product.id);

    const order = await tx.order.create({
      data: {
        tenant_id: tenant.id,
        order_number: `WMPC-PAYOUT-${suffix}`,
        customer_id: customerId,
        vendor_id: vendorId,
        status: 'PAID',
        subtotal: gross,
        total_amount: gross,
        shipping_fee: 0,
        tax_amount: 0,
        currency: 'NGN',
        payment_method: 'PAYSTACK',
        paid_at: paidAt,
        items: { create: { tenant_id: tenant.id, product_id: product.id, product_name: `Payout Product ${suffix}`, quantity: 1, unit_price: gross, total_price: gross } },
      },
      select: { id: true },
    });
    created.orderIds.push(order.id);

    await tx.orderStatusHistory.create({
      data: { tenant_id: tenant.id, order_id: order.id, status: 'PAID', changed_by: customerId, note: 'verified gateway payment' },
    });

    const escrow = await tx.escrowLedger.create({
      data: {
        tenant_id: tenant.id,
        order_id: order.id,
        amount_held: gross,
        status: 'HELD',
        hold_reason: 'funds held until verified delivery and completion',
      },
    });

    return {
      tenantId: tenant.id,
      vendorId,
      customerId,
      adminId,
      orderId: order.id,
      productId: product.id,
      settlementAccountId: account.id,
      escrowId: escrow.id,
      gross,
      paidAt,
    };
  });

  return out;
}

async function settlementRow(orderId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` } }),
  );
}

async function triggerRow(settlementId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } }),
  );
}

async function markDelivered(scope: Scenario, at: Date, byRole: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const roles = await tx.role.findMany({ where: { name: { in: ['DELIVERY', 'VENDOR', 'CUSTOMER', 'ADMIN'] } }, select: { id: true, name: true } });
    const roleId = roles.find((r) => r.name === byRole)?.id;
    if (!roleId) throw new Error(`${byRole} role fixture missing`);
    const actor = await tx.user.create({
      data: {
        tenant_id: scope.tenantId,
        email: `payout-actor-${byRole}-${uniq()}@example.test`,
        password_hash: 'x',
        first_name: 'Actor',
        last_name: byRole,
        role_id: roleId,
        account_status: 'ACTIVE',
      },
      select: { id: true },
    });
    created.userIds.push(actor.id);
    await tx.order.update({ where: { id: scope.orderId }, data: { status: 'DELIVERED', delivered_at: at } });
    await tx.orderStatusHistory.create({
      data: { tenant_id: scope.tenantId, order_id: scope.orderId, status: 'DELIVERED', changed_by: actor.id, note: `${byRole} marked delivered`, created_at: at },
    });
  });
}

async function markCompleted(scope: Scenario, at: Date, byRole: 'CUSTOMER' | 'ADMIN' | 'VENDOR' = 'CUSTOMER') {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const actorId = byRole === 'CUSTOMER' ? scope.customerId : byRole === 'ADMIN' ? scope.adminId : scope.vendorId;
    await tx.order.update({ where: { id: scope.orderId }, data: { status: 'COMPLETED' } });
    await tx.orderStatusHistory.create({
      data: { tenant_id: scope.tenantId, order_id: scope.orderId, status: 'COMPLETED', changed_by: actorId, note: `${byRole} completed`, created_at: at },
    });
  });
}

async function walletBalance(userId: number) {
  const wallet = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.wallet.findUnique({ where: { user_id: userId } }));
  return Number(wallet?.balance ?? 0);
}

async function vendorNotifications(vendorId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.notification.findMany({ where: { user_id: vendorId, type: 'WALLET' }, orderBy: { id: 'asc' } }),
  );
}

/** `notify()` is fire-and-forget by design; give it a moment to land. */
async function waitForVendorNotification(vendorId: number, predicate: (n: { title: string; body: string }) => boolean) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const rows = await vendorNotifications(vendorId);
    const match = rows.find((n) => predicate({ title: n.title, body: n.body ?? '' }));
    if (match) return { rows, match };
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return { rows: await vendorNotifications(vendorId), match: null };
}

async function settlementTransfers(settlementId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId }, orderBy: { id: 'asc' } }));
}

async function payoutDebits(reference: string) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.walletLedger.findMany({ where: { reference, type: 'DEBIT' } }),
  );
}

// Vendor payout notifications are queued, not written inline, so the suite needs
// its own worker — see startTestNotificationWorker(). waitForVendorNotification()
// already polls; it was polling for a row nothing was going to write.
let stopNotificationWorker: (() => Promise<void>) | null = null;
let releaseSuiteLock: (() => Promise<void>) | null = null;

describeDb('Session 38 — automatic vendor payout engine', () => {
  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
    await resetPolicy();
    stopNotificationWorker = await startTestNotificationWorker();
  }, 600_000);

  afterAllDb(async () => {
    await stopNotificationWorker?.();
    stopNotificationWorker = null;
    await resetPolicy();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (created.ruleIds.length) await tx.commissionRule.deleteMany({ where: { id: { in: created.ruleIds } } });
      if (created.orderIds.length) {
        const settlements = await tx.vendorSettlement.findMany({ where: { order_id: { in: created.orderIds } }, select: { id: true } });
        const settlementIds = settlements.map((s) => s.id);
        if (settlementIds.length) {
          await tx.payoutProviderEvent.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.vendorPayoutExecution.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.vendorSettlementTrigger.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.settlementHold.deleteMany({ where: { settlement_id: { in: settlementIds } } });
          await tx.vendorSettlement.deleteMany({ where: { id: { in: settlementIds } } });
        }
        await tx.vendorDeliveryConfirmation.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.escrowEvent.deleteMany({ where: { escrow: { order_id: { in: created.orderIds } } } });
        await tx.escrowLedger.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.kitchenOrder.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.shipment.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.refund.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.dispute.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.orderStatusHistory.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.orderItem.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.order.deleteMany({ where: { id: { in: created.orderIds } } });
      }
      if (created.productIds.length) await tx.product.deleteMany({ where: { id: { in: created.productIds } } });
      if (created.userIds.length) {
        await tx.notification.deleteMany({ where: { user_id: { in: created.userIds } } });
        await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: created.userIds } } } });
        await tx.wallet.deleteMany({ where: { user_id: { in: created.userIds } } });
        await tx.vendorSettlementAccount.deleteMany({ where: { vendor_id: { in: created.userIds } } });
        await tx.vendorProfile.deleteMany({ where: { user_id: { in: created.userIds } } });
        await tx.user.deleteMany({ where: { id: { in: created.userIds } } });
      }
      if (created.tenantIds.length) await tx.tenant.deleteMany({ where: { id: { in: created.tenantIds } } });
    });
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 180_000);

  // ---------------------------------------------------------------- physical

  it('PHYSICAL: clock starts only at verified delivery+completion and pays exactly 5×24h later', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });

    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.created).toBe(true);
    expect(creation.payoutCategory).toBe('PHYSICAL');

    // Commission 10% + processing 1.5% + tax withholding 7.5% → 8,100 payable.
    const initial = await settlementRow(scope.orderId);
    expect(initial).not.toBeNull();
    expect(Number(initial!.gross_amount)).toBe(10_000);
    expect(Number(initial!.wmpc_fee)).toBe(1_000);
    expect(Number(initial!.processing_fee)).toBe(150);
    expect(Number(initial!.tax)).toBe(750);
    expect(Number(initial!.net_amount)).toBe(8_100);
    expect(initial!.status).toBe('PENDING');
    // No verified trigger yet → no scheduled date at all.
    expect(initial!.settlement_date).toBeNull();

    const T0 = new Date('2026-10-02T00:00:00.000Z');
    const afterPayment = await refreshSettlementSchedule(initial!.id, { now: T0 });
    expect(afterPayment.triggerRecorded).toBe(false);

    // Delivery alone must not start the clock.
    const deliveredAt = new Date('2026-10-03T10:00:00.000Z');
    await markDelivered(scope, deliveredAt, 'ADMIN');
    const afterDelivery = await refreshSettlementSchedule(initial!.id, { now: deliveredAt });
    expect(afterDelivery.triggerRecorded).toBe(false);
    expect((await triggerRow(initial!.id))).toBeNull();

    // Completion (customer) + verified delivery → trigger.
    const completedAt = new Date('2026-10-04T12:00:00.000Z');
    await markCompleted(scope, completedAt, 'CUSTOMER');
    const afterCompletion = await refreshSettlementSchedule(initial!.id, { now: completedAt });
    expect(afterCompletion.triggerRecorded).toBe(true);
    expect(afterCompletion.dueAt).toEqual(new Date(completedAt.getTime() + 5 * DAY));

    const trigger = await triggerRow(initial!.id);
    expect(trigger?.trigger_type).toBe('DELIVERED_AND_COMPLETED');
    expect(trigger?.delay_days).toBe(5);
    expect(trigger?.triggered_at).toEqual(completedAt);
    expect(trigger?.due_at).toEqual(new Date(completedAt.getTime() + 5 * DAY));

    // Not due yet → no transfer is created.
    const early = await processSettlementPayout(initial!.id, { now: new Date(completedAt.getTime() + 5 * DAY - 1_000) });
    expect(early.action, early.reason).toBe('WAITING');
    expect(await settlementTransfers(initial!.id)).toHaveLength(0);

    // Exactly due → submitted to the sandbox rail (never marked paid yet).
    const dueNow = new Date(completedAt.getTime() + 5 * DAY);
    const paid = await processSettlementPayout(initial!.id, { now: dueNow });
    expect(paid.action, paid.reason).toBe('PAID_SUBMITTED');
    expect(paid.provider).toBe('SANDBOX');

    const transfers = await settlementTransfers(initial!.id);
    expect(transfers).toHaveLength(1);
    expect(transfers[0].status).toBe('SUBMITTED');
    expect(Number(transfers[0].amount)).toBe(8_100);

    const inFlight = await settlementRow(scope.orderId);
    expect(inFlight!.status).toBe('PROCESSING');
    expect(inFlight!.paid_at).toBeNull();

    // A second claim while in flight must not create a second transfer.
    const again = await processSettlementPayout(initial!.id, { now: new Date(dueNow.getTime() + HOUR) });
    expect(again.action, again.reason).toBe('WAITING');
    expect(await settlementTransfers(initial!.id)).toHaveLength(1);

    // Provider webhook (signed) confirms the bank transfer.
    const amountMinor = Math.round(8_100 * 100);
    const event = buildSandboxPayoutEvent({ event: 'success', transferRef: transfers[0].transfer_ref, providerTransferId: transfers[0].provider_transfer_id!, amountMinor });
    const webhook = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(webhook.status).toBe('PROCESSED');

    const completed = await settlementRow(scope.orderId);
    expect(completed!.status).toBe('COMPLETED');
    expect(completed!.paid_at).not.toBeNull();

    // Exactly one ledger debit for the payout, for exactly the net amount.
    const debits = await payoutDebits(`PAY-${transfers[0].transfer_ref}`);
    expect(debits).toHaveLength(1);
    expect(Number(debits[0].amount)).toBe(8_100);

    // Escrow: net released to the vendor, remainder retained for the platform.
    const escrow = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.escrowLedger.findUnique({ where: { id: scope.escrowId } }));
    expect(Number(escrow!.amount_released)).toBe(10_000);
    expect(escrow!.status).toBe('RELEASED');

    // Vendor wallet nets to zero: +8,100 escrow release, −8,100 bank payout.
    expect(await walletBalance(scope.vendorId)).toBe(0);

    // Duplicate webhook → DUPLICATE, no second debit.
    const replay = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(replay.status).toBe('DUPLICATE');
    expect(await payoutDebits(`PAY-${transfers[0].transfer_ref}`)).toHaveLength(1);

    // A replayed settlement attempt after completion is a no-op.
    const afterComplete = await processSettlementPayout(initial!.id, { now: new Date(dueNow.getTime() + 2 * HOUR) });
    expect(afterComplete.action).toBe('SKIPPED');
    expect(await settlementTransfers(initial!.id)).toHaveLength(1);

    // Ledger evidence reconciles.
    const evidence = await settlementLedgerEvidence(initial!.id);
    expect(evidence.reconciled.matches).toBe(true);
    expect(evidence.reconciled.payoutDebitCount).toBe(1);
  }, 180_000);

  // ---------------------------------------------------------------- digital

  it('DIGITAL: clock starts at verified payment and pays exactly 2×24h later', async () => {
    const paidAt = new Date('2026-10-05T08:30:00.000Z');
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', paidAt, gross: 5_000 });

    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.payoutCategory).toBe('DIGITAL');
    const settlement = await settlementRow(scope.orderId);
    expect(Number(settlement!.net_amount)).toBe(4_050); // 5000 − 500 − 75 − 375

    // Digital payouts start their clock the moment the payment is verified, so
    // the trigger already exists by the time the settlement is created.
    const scheduled = await refreshSettlementSchedule(settlement!.id, { now: paidAt });
    expect(scheduled.dueAt).toEqual(new Date(paidAt.getTime() + 2 * DAY));

    const trigger = await triggerRow(settlement!.id);
    expect(trigger?.trigger_type).toBe('PAYMENT_CONFIRMED');
    expect(trigger?.delay_days).toBe(2);
    expect(trigger?.triggered_at).toEqual(paidAt);
    expect(trigger?.due_at).toEqual(new Date(paidAt.getTime() + 2 * DAY));

    const tooEarly = await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY - 1) });
    expect(tooEarly.action, tooEarly.reason).toBe('WAITING');

    const paid = await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY) });
    expect(paid.action, paid.reason).toBe('PAID_SUBMITTED');

    const transfers = await settlementTransfers(settlement!.id);
    const event = buildSandboxPayoutEvent({ event: 'success', transferRef: transfers[0].transfer_ref, providerTransferId: transfers[0].provider_transfer_id!, amountMinor: Math.round(Number(settlement!.net_amount) * 100) });
    expect((await handlePayoutWebhook('sandbox', event.headers, event.body)).status).toBe('PROCESSED');
    expect((await settlementRow(scope.orderId))!.status).toBe('COMPLETED');
  }, 180_000);

  // ---------------------------------------------------------------- food

  it('FOOD: pays on verified delivery+completion with no invented waiting period', async () => {
    const scope = await seedScenario({ vendorType: 'FOOD', productType: 'PHYSICAL', gross: 4_000 });

    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.payoutCategory).toBe('FOOD');

    const deliveredAt = new Date('2026-10-06T12:00:00.000Z');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.kitchenOrder.create({
        data: { tenant_id: scope.tenantId, order_id: scope.orderId, vendor_id: scope.vendorId, customer_id: scope.customerId, status: 'DELIVERED', delivered_at: deliveredAt },
      });
      await tx.order.update({ where: { id: scope.orderId }, data: { status: 'COMPLETED' } });
      await tx.orderStatusHistory.create({
        data: { tenant_id: scope.tenantId, order_id: scope.orderId, status: 'COMPLETED', changed_by: scope.customerId, note: 'customer accepted the meal', created_at: deliveredAt },
      });
    });

    const settlement = await settlementRow(scope.orderId);
    const refreshed = await refreshSettlementSchedule(settlement!.id, { now: deliveredAt });
    expect(refreshed.triggerRecorded).toBe(true);
    expect(refreshed.dueAt).toEqual(deliveredAt); // 0-day delay, no invented wait

    const trigger = await triggerRow(settlement!.id);
    expect(trigger?.trigger_type).toBe('DELIVERED_AND_COMPLETED');
    expect(trigger?.delay_days).toBe(0);
    expect(trigger?.trigger_source).toBe('KITCHEN_DELIVERY');

    const paid = await processSettlementPayout(settlement!.id, { now: deliveredAt });
    expect(paid.action, paid.reason).toBe('PAID_SUBMITTED');
  }, 180_000);

  // ---------------------------------------------------------------- service

  it('SERVICE: needs verified service completion; a vendor completion claim is not enough', async () => {
    const scope = await seedScenario({ vendorType: 'SERVICE', productType: 'SERVICE', gross: 6_000 });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);
    expect(settlement!.payout_category).toBe('SERVICE');

    // Vendor marks the order COMPLETED itself.
    await markCompleted(scope, new Date('2026-10-07T10:00:00.000Z'), 'VENDOR');
    const vendorOnly = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-07T10:00:00.000Z') });
    expect(vendorOnly.triggerRecorded).toBe(false);
    expect((await triggerRow(settlement!.id))).toBeNull();

    // Customer confirmation is authoritative.
    const confirmAt = new Date('2026-10-08T09:00:00.000Z');
    await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER', note: 'service delivered as agreed' });
    const refreshed = await refreshSettlementSchedule(settlement!.id, { now: confirmAt });
    const trigger = await triggerRow(settlement!.id);
    expect(trigger?.trigger_type).toBe('SERVICE_COMPLETED');
    expect(trigger?.delay_days).toBe(0);
    // 0-day policy: due exactly at the verified completion instant.
    expect(refreshed.dueAt!.getTime()).toBe(trigger!.triggered_at.getTime());
    expect(trigger!.due_at.getTime()).toBe(trigger!.triggered_at.getTime());
  }, 180_000);

  // ---------------------------------------------------------------- risk holds

  it('DISPUTE: pauses the payout, and resolution releases the hold', async () => {
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 3_000, paidAt: new Date('2026-10-09T00:00:00.000Z') });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);

    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.dispute.create({ data: { tenant_id: scope.tenantId, order_id: scope.orderId, opened_by: scope.customerId, reason: 'Item not as described' } }),
    );

    const held = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-12T00:00:00.000Z') });
    expect(held.holdApplied).toBe('DISPUTE');
    const onHold = await settlementRow(scope.orderId);
    expect(onHold!.status).toBe('ON_HOLD');
    expect(onHold!.hold_code).toBe('DISPUTE');

    const blocked = await processSettlementPayout(settlement!.id, { now: new Date('2026-10-20T00:00:00.000Z') });
    expect(blocked.action, blocked.reason).toBe('HELD');
    expect(await settlementTransfers(settlement!.id)).toHaveLength(0);

    // Resolve → hold cleared → clock preserved → due → paid.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.dispute.updateMany({ where: { order_id: scope.orderId }, data: { status: 'RESOLVED', resolution: 'vendor was right', resolved_by: scope.adminId } }),
    );
    const cleared = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-21T00:00:00.000Z') });
    expect(cleared.holdCleared).toBe(true);
    expect((await settlementRow(scope.orderId))!.status).toBe('PENDING');

    const paid = await processSettlementPayout(settlement!.id, { now: new Date('2026-10-21T00:00:00.000Z') });
    expect(paid.action, paid.reason).toBe('PAID_SUBMITTED');
  }, 180_000);

  it('CHARGEBACK: a provider payment dispute freezes the payout', async () => {
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 2_000, paidAt: new Date('2026-10-01T00:00:00.000Z') });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);

    const intent = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentIntent.create({
        data: {
          tenant_id: scope.tenantId,
          intent_key: `payintent-${uniq()}`,
          order_id: scope.orderId,
          amount: 2_000,
          currency: 'NGN',
          status: 'SUCCEEDED',
        },
        select: { id: true },
      }),
    );
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentDispute.create({ data: { tenant_id: scope.tenantId, intent_id: intent.id, provider: 'PAYSTACK', reason: 'chargeback', amount: 2_000, status: 'OPEN' } }),
    );

    const refreshed = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-05T00:00:00.000Z') });
    expect(refreshed.holdApplied).toBe('CHARGEBACK');
    expect((await settlementRow(scope.orderId))!.status).toBe('ON_HOLD');
  }, 180_000);

  it('REFUND: a completed refund reduces the payable; a full refund cancels the settlement', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);

    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.refund.create({ data: { tenant_id: scope.tenantId, order_id: scope.orderId, amount: 2_000, status: 'COMPLETED', reason: 'partial refund' } }),
    );
    const partial = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-02T00:00:00.000Z') });
    expect(partial.amountsUpdated).toBe(true);
    const afterPartial = await settlementRow(scope.orderId);
    expect(Number(afterPartial!.refund_adjustment)).toBe(2_000);
    expect(Number(afterPartial!.net_amount)).toBe(6_100);

    // Order fully refunded → terminal cancel, never paid.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.order.update({ where: { id: scope.orderId }, data: { status: 'REFUNDED' } }));
    const cancelled = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-03T00:00:00.000Z') });
    expect(cancelled.holdApplied).toBe('REFUND');
    expect((await settlementRow(scope.orderId))!.status).toBe('CANCELLED');
  }, 180_000);

  it('CANCELLED: a cancelled order can never be paid', async () => {
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 1_500 });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.order.update({ where: { id: scope.orderId }, data: { status: 'CANCELLED' } }));

    const result = await refreshSettlementSchedule(settlement!.id, { now: new Date('2026-10-25T00:00:00.000Z') });
    expect(result.holdApplied).toBe('CANCELLED');
    const row = await settlementRow(scope.orderId);
    expect(row!.status).toBe('CANCELLED');

    const pay = await processSettlementPayout(settlement!.id, { now: new Date('2026-10-26T00:00:00.000Z') });
    expect(pay.action).toBe('SKIPPED');
    expect(await settlementTransfers(settlement!.id)).toHaveLength(0);
  }, 180_000);

  // ---------------------------------------------------------------- reliability

  it('a provider failure retries on schedule without ledger drift', async () => {
    const paidAt = new Date('2026-10-01T00:00:00.000Z');
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 2_000, paidAt });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);
    await refreshSettlementSchedule(settlement!.id, { now: paidAt });

    const submit = await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY) });
    expect(submit.action).toBe('PAID_SUBMITTED');
    const [transfer] = await settlementTransfers(settlement!.id);

    const failure = buildSandboxPayoutEvent({ event: 'failed', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: Math.round(Number(settlement!.net_amount) * 100), reason: 'insufficient provider float' });
    expect((await handlePayoutWebhook('sandbox', failure.headers, failure.body)).status).toBe('PROCESSED');

    const failed = await settlementRow(scope.orderId);
    expect(failed!.status).toBe('FAILED');
    expect(failed!.next_retry_at).not.toBeNull();
    // No payout debit was posted for a failed transfer.
    expect(await payoutDebits(`PAY-${transfer.transfer_ref}`)).toHaveLength(0);

    // Retry after the scheduled instant re-submits the SAME settlement.
    const retried = await processSettlementPayout(settlement!.id, { now: new Date(failed!.next_retry_at!.getTime() + 1_000) });
    expect(retried.action, retried.reason).toBe('PAID_SUBMITTED');
    const transfers = await settlementTransfers(settlement!.id);
    expect(transfers).toHaveLength(1); // same instruction, never a second payout
    expect((await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorPayoutExecution.findMany({ where: { settlement_id: settlement!.id } }))).length).toBe(2);
  }, 180_000);

  it('permanent provider failures are flagged for review, never silently retried forever', async () => {
    const previous = await loadVendorPayoutPolicy({ fresh: true });
    await saveVendorPayoutPolicy({ retry: { max_attempts: 1, base_delay_minutes: 1 }, confirmLivePayouts: false });
    try {
      const paidAt = new Date('2026-10-01T00:00:00.000Z');
      const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 1_200, paidAt });
      await ensureSettlementForPaidOrder(scope.orderId);
      const settlement = await settlementRow(scope.orderId);
      await refreshSettlementSchedule(settlement!.id, { now: paidAt });
      await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY) });
      const [transfer] = await settlementTransfers(settlement!.id);

      const failure = buildSandboxPayoutEvent({ event: 'failed', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: Math.round(Number(settlement!.net_amount) * 100) });
      await handlePayoutWebhook('sandbox', failure.headers, failure.body);

      const row = await settlementRow(scope.orderId);
      expect(row!.status).toBe('REQUIRES_REVIEW');
      expect(row!.review_flag).toBe('PROVIDER_PERMANENT_FAILURE');
      expect(row!.next_retry_at).toBeNull();
    } finally {
      await saveVendorPayoutPolicy({ ...previous, confirmLivePayouts: false });
    }
  }, 180_000);

  it('duplicate provider callbacks and duplicate engine runs never create a second payout', async () => {
    const paidAt = new Date('2026-10-01T00:00:00.000Z');
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 2_500, paidAt });
    // Create the settlement twice (concurrent-safe by settlement_key).
    const a = await ensureSettlementForPaidOrder(scope.orderId);
    const b = await ensureSettlementForPaidOrder(scope.orderId);
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.settlementId).toBe(a.settlementId);

    const settlement = await settlementRow(scope.orderId);
    await refreshSettlementSchedule(settlement!.id, { now: paidAt });
    const first = await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY) });
    expect(first.action).toBe('PAID_SUBMITTED');
    // Concurrent worker on the same row.
    const second = await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY + 1) });
    expect(second.action, second.reason).toBe('WAITING');
    expect(await settlementTransfers(settlement!.id)).toHaveLength(1);

    const [transfer] = await settlementTransfers(settlement!.id);
    const success = buildSandboxPayoutEvent({ event: 'success', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: Math.round(Number(settlement!.net_amount) * 100) });
    expect((await handlePayoutWebhook('sandbox', success.headers, success.body)).status).toBe('PROCESSED');
    for (let i = 0; i < 3; i += 1) {
      expect((await handlePayoutWebhook('sandbox', success.headers, success.body)).status).toBe('DUPLICATE');
    }
    expect(await payoutDebits(`PAY-${transfer.transfer_ref}`)).toHaveLength(1);

    // Unsigned / tampered callbacks are rejected and mutate nothing.
    const bad = buildSandboxPayoutEvent({ event: 'reversed', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: 1 });
    await expect(handlePayoutWebhook('sandbox', { 'x-wmpc-payout-signature': 'deadbeef' }, bad.body)).rejects.toThrow(/signature/i);
    expect((await settlementRow(scope.orderId))!.status).toBe('COMPLETED');
  }, 180_000);

  it('a provider callback reporting the wrong amount blocks completion for review', async () => {
    const paidAt = new Date('2026-10-01T00:00:00.000Z');
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 2_000, paidAt });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);
    await refreshSettlementSchedule(settlement!.id, { now: paidAt });
    await processSettlementPayout(settlement!.id, { now: new Date(paidAt.getTime() + 2 * DAY) });
    const [transfer] = await settlementTransfers(settlement!.id);

    const wrong = buildSandboxPayoutEvent({ event: 'success', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: 1 });
    const result = await handlePayoutWebhook('sandbox', wrong.headers, wrong.body);
    expect(result.status).toBe('FAILED');
    const row = await settlementRow(scope.orderId);
    expect(row!.status).toBe('REQUIRES_REVIEW');
    expect(row!.review_flag).toBe('PROVIDER_AMOUNT_MISMATCH');
    expect(await payoutDebits(`PAY-${transfer.transfer_ref}`)).toHaveLength(0);
  }, 180_000);

  it('the durable sweep discovers, schedules, and submits a due payout on its own', async () => {
    // An order paid 3 days ago with a DIGITAL (2-day) policy is already due: the
    // worker must find it without any hook firing.
    const paidAt = new Date(Date.now() - 3 * DAY);
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 1_500, paidAt });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);

    const summary = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(summary.dueScanned).toBe(1);
    expect(summary.submitted).toBe(1);
    expect(summary.errors).toHaveLength(0);

    const settlement = await settlementRow(scope.orderId);
    expect(settlement!.status).toBe('PROCESSING');
    const transfers = await settlementTransfers(creation.settlementId!);
    expect(transfers).toHaveLength(1);
    expect(transfers[0].provider).toBe('SANDBOX');
    expect(transfers[0].status).toBe('SUBMITTED');

    // Running the sweep again (a second replica, or a restart) is a no-op.
    const again = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(again.submitted).toBe(0);
    expect(await settlementTransfers(creation.settlementId!)).toHaveLength(1);
  }, 180_000);

  it('a sweep with dryRun reports what it would pay without touching the rail', async () => {
    const paidAt = new Date(Date.now() - 3 * DAY);
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 900, paidAt });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);

    const summary = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10, dryRun: true });
    expect(summary.waiting).toBeGreaterThanOrEqual(1);
    expect(summary.submitted).toBe(0);
    expect(await settlementTransfers(creation.settlementId!)).toHaveLength(0);
    const settlement = await settlementRow(scope.orderId);
    expect(settlement!.status).toBe('APPROVED');
  }, 180_000);


  // ---------------------------------------------------------------- notifications

  it('notifies the vendor once per payout event — and never claims payment early', async () => {
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 4_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(await vendorNotifications(scope.vendorId)).toHaveLength(0);

    // First touch: the money is tracked (held in escrow), not yet payable.
    const tracked = await waitForVendorNotification(scope.vendorId, (n) => n.title.includes('being held'));
    expect(tracked.match).not.toBeNull();
    expect(tracked.match!.body).toContain(creation.settlementRef);

    // Digital clock starts at payment, so a refresh is a no-op and must NOT
    // produce a second "scheduled" message.
    await refreshSettlementSchedule(creation.settlementId!);
    expect(await vendorNotifications(scope.vendorId)).toHaveLength(1);

    // Submitting the transfer is explicitly NOT "paid".
    await processSettlementPayout(creation.settlementId!, { now: new Date(Date.now() + 3 * DAY) });
    const processing = await waitForVendorNotification(scope.vendorId, (n) => n.title.includes('on its way'));
    expect(processing.match).not.toBeNull();
    expect(processing.match!.body).toContain('not final until the provider confirms');

    // Only the signed provider callback produces "completed".
    expect((await vendorNotifications(scope.vendorId)).some((n) => n.title === 'Payout completed')).toBe(false);
    const transfer = (await settlementTransfers(creation.settlementId!))[0];
    const paidRow = await settlementRow(scope.orderId);
    const event = buildSandboxPayoutEvent({ event: 'success', transferRef: transfer.transfer_ref, providerTransferId: transfer.provider_transfer_id!, amountMinor: Math.round(Number(paidRow!.net_amount) * 100) });
    const result = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(result.status).toBe('PROCESSED');

    const completed = await waitForVendorNotification(scope.vendorId, (n) => n.title === 'Payout completed');
    expect(completed.match).not.toBeNull();
    expect(await vendorNotifications(scope.vendorId)).toHaveLength(3);
  }, 180_000);

  // ---------------------------------------------------------------- policy / timezone / access

  it('the Super Admin policy governs the delay (changing FOOD to 1 day moves the due date)', async () => {
    const previous = await loadVendorPayoutPolicy({ fresh: true });
    try {
      const policy = await saveVendorPayoutPolicy({
        categories: { ...previous.categories, FOOD: { ...previous.categories.FOOD, delay_days: 1, trigger: 'DELIVERED_AND_COMPLETED', enabled: true } },
        confirmLivePayouts: false,
      });
      expect(policy.categories.FOOD.delay_days).toBe(1);

      const scope = await seedScenario({ vendorType: 'FOOD', productType: 'PHYSICAL', gross: 1_000 });
      await ensureSettlementForPaidOrder(scope.orderId);
      const settlement = await settlementRow(scope.orderId);
      const at = new Date('2026-10-10T00:00:00.000Z');
      await markDelivered(scope, at, 'ADMIN');
      await markCompleted(scope, at, 'CUSTOMER');
      const refreshed = await refreshSettlementSchedule(settlement!.id, { now: at });
      expect(refreshed.dueAt).toEqual(new Date(at.getTime() + DAY));
      expect((await triggerRow(settlement!.id))!.delay_days).toBe(1);
    } finally {
      await saveVendorPayoutPolicy({ ...previous, confirmLivePayouts: false });
    }
  }, 180_000);

  it('switching the platform timezone does not move the payout instant', async () => {
    const previous = await loadVendorPayoutPolicy({ fresh: true });
    try {
      const paidAt = new Date('2026-10-05T08:30:00.000Z');
      const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 1_000, paidAt });
      await ensureSettlementForPaidOrder(scope.orderId);
      const settlement = await settlementRow(scope.orderId);

      await saveVendorPayoutPolicy({ timezone: 'UTC', confirmLivePayouts: false });
      const utc = await refreshSettlementSchedule(settlement!.id, { now: paidAt });
      const utcDue = utc.dueAt!.getTime();

      await saveVendorPayoutPolicy({ timezone: 'America/New_York', confirmLivePayouts: false });
      const shifted = await refreshSettlementSchedule(settlement!.id, { now: paidAt });
      // Trigger already recorded → the clock is immutable…
      expect(shifted.dueAt!.getTime()).toBe(utcDue);
      // …and equals exactly payment + 2 × 24h in UTC.
      expect(utcDue).toBe(paidAt.getTime() + 2 * DAY);

      const refreshedForDisplay = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorSettlement.findUnique({ where: { id: settlement!.id } }));
      expect(refreshedForDisplay!.settlement_date!.getTime()).toBe(utcDue);
    } finally {
      await saveVendorPayoutPolicy({ ...previous, confirmLivePayouts: false });
    }
  }, 180_000);

  it('vendors cannot approve, release, retry, or confirm their own payout', async () => {
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 1_000 });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);

    await expect(approvePayout(settlement!.id, { id: scope.vendorId, role: 'VENDOR' })).rejects.toThrow(/admin access required/i);
    await expect(approvePayout(settlement!.id, { id: scope.vendorId, role: 'ADMIN' })).rejects.toThrow(/vendor cannot approve/i);
    await expect(confirmDelivery({ orderId: scope.orderId, actorId: scope.vendorId, actorRole: 'VENDOR' })).rejects.toThrow(/cannot confirm/i);
    await expect(confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId + 1, actorRole: 'CUSTOMER' })).rejects.toThrow(/customer/i);

    // The vendor scoping in the dashboard is by authenticated principal.
    const dashboard = await payoutDashboard({ vendorId: scope.vendorId });
    expect(dashboard.totalRecords).toBeGreaterThanOrEqual(1);
    expect(dashboard.nextPayout?.dueAtUtc ?? null).toBeNull();
  }, 180_000);

  it('a vendor self-reported delivery is not proof, a customer confirmation is', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 3_000 });
    await ensureSettlementForPaidOrder(scope.orderId);
    const settlement = await settlementRow(scope.orderId);

    const at = new Date('2026-10-11T10:00:00.000Z');
    await markDelivered(scope, at, 'VENDOR');
    await markCompleted(scope, at, 'CUSTOMER');
    const vendorClaim = await refreshSettlementSchedule(settlement!.id, { now: at });
    expect(vendorClaim.triggerRecorded).toBe(false);
    expect((await triggerRow(settlement!.id))).toBeNull();

    const confirmedAt = new Date('2026-10-12T10:00:00.000Z');
    await confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER', note: 'received in good condition' });
    const confirmedTrigger = await triggerRow(settlement!.id);
    const confirmation = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorDeliveryConfirmation.findFirst({ where: { order_id: scope.orderId } }));
    expect(confirmedTrigger?.trigger_type).toBe('DELIVERED_AND_COMPLETED');
    expect(confirmedTrigger?.trigger_source).toBe('CUSTOMER_CONFIRMATION');
    // The clock starts at the AUTHENTICATED confirmation, not at the vendor's
    // earlier self-reported delivered_at.
    expect(confirmedTrigger!.triggered_at).toEqual(confirmation!.created_at);
    expect(confirmedTrigger!.due_at.getTime() - confirmation!.created_at.getTime()).toBe(5 * DAY);
    const refreshed = await refreshSettlementSchedule(settlement!.id, { now: confirmedAt });
    expect(refreshed.dueAt.getTime()).toBe(confirmedTrigger!.due_at.getTime());
  }, 180_000);
});
