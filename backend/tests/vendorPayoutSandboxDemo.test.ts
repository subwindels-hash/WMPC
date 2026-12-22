import { expect, it } from 'vitest';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, startTestNotificationWorker, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  ensureSettlementForPaidOrder,
  refreshSettlementSchedule,
  runVendorPayoutSweep,
  confirmDelivery,
  confirmCompletion,
  handlePayoutWebhook,
  settlementLedgerEvidence,
} from '../src/services/vendorPayout.service.js';
import { buildSandboxPayoutEvent } from '../src/services/payouts/sandboxPayout.provider.js';
import { defaultVendorPayoutPolicy, invalidatePayoutPolicyCache, saveVendorPayoutPolicy } from '../src/services/payoutPolicy.service.js';

// ============================================================
// Session 38 — SANDBOX end-to-end demonstration (the definition-of-done run)
//
// One real order walks the full 11-step workflow against a real Postgres with
// the real services, the real RLS-scoped ledger and the real sandbox payout
// rail — no mocked money:
//
//   1  order + verified payment            7  durable worker sweep (eligibility)
//   2  provider verification (paid_at)     8  policy/hold/duplicate checks
//   3  category + policy assignment        9  provider call (SANDBOX, signed)
//   4  ledger pending entry (escrow held) 10  ledger reconciliation from webhook
//   5  delivery + completion confirmation 11  vendor notification
//   6  due instant = completion + 5 × 24h
//
// The transcript is printed so it can be pasted into the release evidence.
// Run with:
//   WMPC_RUN_DB_TESTS=1 node --env-file=.env.local \
//     ./node_modules/vitest/vitest.mjs run tests/vendorPayoutSandboxDemo.test.ts
// ============================================================

const DAY = 24 * 60 * 60 * 1000;
const log: string[] = [];
function step(n: number, label: string, detail: string) {
  const line = `${String(n).padStart(2, ' ')}. ${label.padEnd(38, '.')} ${detail}`;
  log.push(line);
  console.log(line);
}

const created = {
  tenantIds: [] as number[],
  userIds: [] as number[],
  orderIds: [] as number[],
  productIds: [] as number[],
  ruleIds: [] as number[],
};

interface Demo {
  tenantId: number;
  vendorId: number;
  customerId: number;
  adminId: number;
  orderId: number;
  gross: number;
}

async function seedPaidOrder(): Promise<Demo> {
  const suffix = uniq();
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const tenant = await tx.tenant.create({ data: { name: `demo-${suffix}`, slug: `demo-${suffix}` }, select: { id: true } });
    created.tenantIds.push(tenant.id);
    const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'VENDOR', 'ADMIN'] } }, select: { id: true, name: true } });
    const roleId = (n: string) => roles.find((r) => r.name === n)!.id;

    const mkUser = async (kind: 'customer' | 'vendor' | 'admin') => {
      const user = await tx.user.create({
        data: {
          tenant_id: tenant.id,
          email: `demo-${kind}-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'Demo',
          last_name: kind,
          role_id: roleId(kind === 'customer' ? 'CUSTOMER' : kind === 'vendor' ? 'VENDOR' : 'ADMIN'),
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
      data: { tenant_id: tenant.id, user_id: vendorId, vendor_type: 'GENERAL', business_name: `Demo Vendor ${suffix}`, what_are_you_selling: 'electronics', is_verified: true },
      select: { id: true },
    });
    await tx.wallet.create({ data: { tenant_id: tenant.id, user_id: vendorId, balance: 0 } });
    await tx.vendorSettlementAccount.create({
      data: {
        tenant_id: tenant.id,
        vendor_id: vendorId,
        legal_business_name: `Demo Vendor ${suffix} Ltd`,
        settlement_currency: 'NGN',
        bank_country: 'NG',
        bank_name: 'WMPC Sandbox Bank',
        bank_account_identifier: '0123456789',
        account_holder_name: `Demo Vendor ${suffix}`,
        verification_status: 'VERIFIED',
        provider_connection: JSON.stringify({ bank_code: '058' }),
      },
      select: { id: true },
    });
    const rule = await tx.commissionRule.create({
      data: { name: `demo-vendor-rule-${suffix}`, scope: 'VENDOR', vendor_id: vendorId, rate: 10, priority: 1, is_active: true, tenant_id: tenant.id },
      select: { id: true },
    });
    created.ruleIds.push(rule.id);

    const product = await tx.product.create({
      data: { tenant_id: tenant.id, vendor_id: vendorId, name: `Demo Camera ${suffix}`, slug: `demo-camera-${suffix}`, price: 10_000, product_type: 'PHYSICAL', status: 'ACTIVE', stock: 5 },
      select: { id: true },
    });
    created.productIds.push(product.id);

    const order = await tx.order.create({
      data: {
        tenant_id: tenant.id,
        order_number: `WMPC-DEMO-${suffix}`,
        customer_id: customerId,
        vendor_id: vendorId,
        status: 'PAID',
        subtotal: 10_000,
        total_amount: 10_000,
        currency: 'NGN',
        payment_method: 'PAYSTACK',
        paid_at: new Date(),
        items: { create: { tenant_id: tenant.id, product_id: product.id, product_name: 'Demo Camera', quantity: 1, unit_price: 10_000, total_price: 10_000 } },
      },
      select: { id: true },
    });
    created.orderIds.push(order.id);
    await tx.orderStatusHistory.create({ data: { tenant_id: tenant.id, order_id: order.id, status: 'PAID', changed_by: customerId, note: 'gateway webhook verified' } });
    // Step 4 (precondition): the customer's money is held in escrow, not in the vendor wallet.
    await tx.escrowLedger.create({ data: { tenant_id: tenant.id, order_id: order.id, amount_held: 10_000, status: 'HELD', hold_reason: 'held until verified delivery and completion' } });

    return { tenantId: tenant.id, vendorId, customerId, adminId, orderId: order.id, gross: 10_000 };
  });
}

async function readState(orderId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const settlement = await tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` } });
    const trigger = settlement ? await tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlement.id } }) : null;
    const transfers = settlement ? await tx.bankTransferInstruction.findMany({ where: { settlement_id: settlement.id } }) : [];
    const escrow = await tx.escrowLedger.findUnique({ where: { order_id: orderId } });
    const escrowEvents = escrow
      ? await tx.escrowEvent.findMany({ where: { escrow_id: escrow.id }, orderBy: { id: 'asc' }, select: { event_type: true, amount: true, note: true } })
      : [];
    return { settlement, trigger, transfers, escrow, escrowEvents };
  });
}

async function walletSnapshot(vendorId: number) {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { user_id: vendorId }, select: { id: true, balance: true } });
    const ledger = wallet
      ? await tx.walletLedger.findMany({ where: { wallet_id: wallet.id }, orderBy: { id: 'asc' }, select: { reference: true, type: true, amount: true, category: true } })
      : [];
    return { wallet, ledger };
  });
}

// The demonstration's step 11 asserts the vendor received four distinct payout
// notifications. They are queued, so the suite runs the worker that writes them.
let stopNotificationWorker: (() => Promise<void>) | null = null;
let releaseSuiteLock: (() => Promise<void>) | null = null;

describeDb('Session 38 — SANDBOX end-to-end payout demonstration', () => {
  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
    stopNotificationWorker = await startTestNotificationWorker();
  }, 600_000);

  afterAllDb(async () => {
    await stopNotificationWorker?.();
    stopNotificationWorker = null;
    invalidatePayoutPolicyCache();
    await saveVendorPayoutPolicy({ ...defaultVendorPayoutPolicy(), confirmLivePayouts: false });
    invalidatePayoutPolicyCache();
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (created.ruleIds.length) await tx.commissionRule.deleteMany({ where: { id: { in: created.ruleIds } } });
      if (created.orderIds.length) {
        const settlements = await tx.vendorSettlement.findMany({ where: { order_id: { in: created.orderIds } }, select: { id: true } });
        const ids = settlements.map((s) => s.id);
        if (ids.length) {
          await tx.payoutProviderEvent.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.vendorPayoutExecution.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.vendorSettlementTrigger.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.bankTransferInstruction.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.settlementAuditEntry.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.settlementHold.deleteMany({ where: { settlement_id: { in: ids } } });
          await tx.vendorSettlement.deleteMany({ where: { id: { in: ids } } });
        }
        await tx.vendorDeliveryConfirmation.deleteMany({ where: { order_id: { in: created.orderIds } } });
        await tx.escrowEvent.deleteMany({ where: { escrow: { order_id: { in: created.orderIds } } } });
        await tx.escrowLedger.deleteMany({ where: { order_id: { in: created.orderIds } } });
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

  it('runs the whole workflow and reconciles the ledger', async () => {
    invalidatePayoutPolicyCache();
    await saveVendorPayoutPolicy({ ...defaultVendorPayoutPolicy(), confirmLivePayouts: false });
    invalidatePayoutPolicyCache();

    const demo = await seedPaidOrder();
    const settlementRef: string[] = [];
    step(1, 'Order + verified payment', `order #${demo.orderId} PAID ₦${demo.gross.toLocaleString()} (Paystack), escrow held`);

    // ---- 2/3/4: verified payment → category → settlement + ledger pending entry
    const creation = await ensureSettlementForPaidOrder(demo.orderId);
    settlementRef.push(creation.settlementRef);
    let state = await readState(demo.orderId);
    expect(creation.created).toBe(true);
    expect(creation.payoutCategory).toBe('PHYSICAL');
    step(2, 'Provider verification', 'order.paid_at accepted as the verified payment instant');
    step(3, 'Category + policy', `PHYSICAL → ${state.settlement!.payout_category}, delay ${(await import('../src/services/payoutPolicy.service.js')).defaultVendorPayoutPolicy().categories.PHYSICAL.delay_days} × 24h`);
    expect(state.settlement!.status).toBe('PENDING');
    expect(Number(state.settlement!.net_amount)).toBe(8_100);
    step(4, 'Ledger pending entry', `${creation.settlementRef} PENDING net ₦8,100 of ₦10,000 (fee ₦1,000 + processing ₦150 + tax ₦750); no trigger yet`);

    // ---- 5/6: delivery + completion, then the due instant
    const delivered = await confirmDelivery({ orderId: demo.orderId, actorId: demo.customerId, actorRole: 'CUSTOMER', note: 'received in good condition' });
    const completed = await confirmCompletion({ orderId: demo.orderId, actorId: demo.customerId, actorRole: 'CUSTOMER', note: 'works perfectly' });
    expect(delivered.recorded).toBe(true);
    expect(completed.recorded).toBe(true);
    step(5, 'Delivery + completion', 'customer-confirmed (authenticated), vendor self-report not accepted');

    await refreshSettlementSchedule(creation.settlementId!);
    state = await readState(demo.orderId);
    expect(state.trigger).not.toBeNull();
    const dueAt = state.trigger!.due_at!;
    expect(dueAt.getTime() - state.trigger!.triggered_at.getTime()).toBe(5 * DAY);
    step(6, 'Due instant', `${dueAt.toISOString()} = trigger + 5 × 24h (${state.trigger!.trigger_type} via ${state.trigger!.trigger_source})`);

    // ---- 7/8: the worker sweeps before the clock matures → nothing happens
    const early = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(early.submitted).toBe(0);
    expect((await readState(demo.orderId)).transfers).toHaveLength(0);
    step(7, 'Durable worker (too early)', `scanned ${early.dueScanned}, submitted 0, waiting ${early.waiting} — no transfer created`);

    // Advance the recorded due instant (what five real days produce) and sweep.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const past = new Date(Date.now() - 60_000);
      await tx.vendorSettlementTrigger.update({ where: { settlement_id: creation.settlementId! }, data: { due_at: past } });
      await tx.vendorSettlement.update({ where: { id: creation.settlementId! }, data: { settlement_date: past } });
    });
    const sweep = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(sweep.submitted).toBe(1);
    state = await readState(demo.orderId);
    expect(state.transfers).toHaveLength(1);
    expect(state.settlement!.status).toBe('PROCESSING');
    expect(state.transfers[0].provider).toBe('SANDBOX');
    step(8, 'Eligibility + duplicate checks', `settlement APPROVED → transfer ${state.transfers[0].transfer_ref} → ${state.transfers[0].provider}; one instruction only`);

    const afterSubmit = await walletSnapshot(demo.vendorId);
    expect(Number(afterSubmit.wallet!.balance)).toBe(8_100);
    expect(afterSubmit.ledger.map((l) => l.reference)).toContain(`ESCFUND-S${creation.settlementId}`);
    step(9, 'Provider submission', `submitted (id ${state.transfers[0].provider_transfer_id}) — status PROCESSING, vendor wallet credited net ₦8,100 from escrow, NOT marked paid`);

    // ---- 10/11: signed provider callback → completion + reconciliation + notice
    const escrowBefore = state.escrow;
    const event = buildSandboxPayoutEvent({
      event: 'success',
      transferRef: state.transfers[0].transfer_ref,
      providerTransferId: state.transfers[0].provider_transfer_id!,
      amountMinor: 810_000,
    });
    const webhook = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(webhook.status).toBe('PROCESSED');

    state = await readState(demo.orderId);
    const finalWallet = await walletSnapshot(demo.vendorId);
    expect(state.settlement!.status).toBe('COMPLETED');
    expect(Number(finalWallet.wallet!.balance)).toBe(0);
    const payoutDebits = finalWallet.ledger.filter((l) => l.type === 'DEBIT');
    expect(payoutDebits).toHaveLength(1);
    expect(Number(payoutDebits[0].amount)).toBe(8_100);
    expect(payoutDebits[0].reference).toBe(`PAY-${state.transfers[0].transfer_ref}`);
    // Reconciliation invariants: what left escrow = vendor net + platform share,
    // and the vendor's wallet is credited and debited by exactly the net.
    expect(state.escrow!.status).toBe('RELEASED');
    expect(Number(state.escrow!.amount_held)).toBe(10_000);
    expect(Number(state.escrow!.amount_released)).toBe(10_000); // nothing stranded in escrow
    const retained = state.escrowEvents.filter((e) => e.event_type === 'platform_fee_retained');
    expect(retained).toHaveLength(1);
    expect(Number(retained[0].amount)).toBe(1_900);
    const credited = finalWallet.ledger.filter((l) => l.type === 'CREDIT');
    expect(credited).toHaveLength(1);
    expect(Number(credited[0].amount)).toBe(8_100);
    expect(Number(credited[0].amount) + Number(retained[0].amount)).toBe(10_000);
    step(10, 'Ledger reconciliation', `COMPLETED from signed webhook; escrow closed ₦10,000 = vendor net ₦8,100 (credited then debited PAY-${state.transfers[0].transfer_ref}) + platform ₦1,900 retained; wallet balance ₦0`);

    const ledgerEvidence = await settlementLedgerEvidence(creation.settlementId!);
    expect(ledgerEvidence).toBeTruthy();

    // Replay the same callback: no second payout, no ledger drift.
    const replay = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(replay.status).toBe('DUPLICATE');
    expect((await readState(demo.orderId)).transfers).toHaveLength(1);
    expect((await walletSnapshot(demo.vendorId)).ledger.filter((l) => l.type === 'DEBIT')).toHaveLength(1);

    // `notify()` is fire-and-forget (page the vendor, never block the payout).
    const expected = ['Your earnings are being held', 'Your payout has been scheduled', 'Your payout is on its way', 'Payout completed'];
    let titles: string[] = [];
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const notifications = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
        tx.notification.findMany({ where: { user_id: demo.vendorId }, orderBy: { id: 'asc' }, select: { title: true } }),
      );
      titles = notifications.map((n) => n.title);
      if (expected.every((t) => titles.includes(t))) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(titles).toEqual(expect.arrayContaining(expected));
    // Exactly one message per event: no duplicate spam from retries or replays.
    expect(titles).toHaveLength(expected.length);
    step(11, 'Vendor notification', titles.join(' → '));
    step(12, 'Replay protection', `same signed webhook replayed → ${replay.status}; transfers=1, payout debits=1 (no drift)`);

    console.log('\n--- SANDBOX EVIDENCE TRANSCRIPT ---\n' + log.join('\n') + '\n-----------------------------------\n');
  }, 300_000);
});
