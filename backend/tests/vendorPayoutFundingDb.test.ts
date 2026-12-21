import { beforeEach, expect, it } from 'vitest';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, startTestNotificationWorker, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  ensureSettlementForPaidOrder,
  refreshSettlementSchedule,
  runVendorPayoutSweep,
  confirmDelivery,
  confirmCompletion,
  holdPayout,
  releasePayoutHold,
  vendorEarnings,
} from '../src/services/vendorPayout.service.js';
import {
  bookPlatformAdjustment,
  fundingBalances,
  listFundingAccounts,
  recordProviderConfirmedBalance,
} from '../src/services/marketplaceFunding.service.js';
import { detectPayoutAnomalies, financeOverview, reconcileAmbiguousTransfers } from '../src/services/payoutReconciliation.service.js';
import { defaultVendorPayoutPolicy } from '../src/services/payoutPolicy.service.js';
import {
  ACCOUNT_KEY,
  DAY,
  cleanupPayoutFixtures,
  entriesFor,
  financeNotifications,
  resetLedger,
  resetPolicy,
  seedScenario,
  settlementRow,
  settleAndComplete,
} from './vendorPayoutTestKit.js';

// ============================================================
// Session 38c — centralized settlement funding, finance oversight and
// ambiguous-outcome safety.
//
// Proves the parts that a payout engine alone cannot promise:
//   • separated balances (settlement / liability / revenue / wallet / reserve)
//     with a double-entry ledger that must balance,
//   • payouts debited from the configured funding source, and an insufficient
//     source leaving the settlement PENDING (never failed, never paid) while
//     finance is alerted — then recovering once funded,
//   • a provider timeout blocking any second transfer until it is reconciled,
//   • duplicate-transfer / ledger-drift detection,
//   • a policy change affecting only FUTURE settlements,
//   • audits on every hold/release, and vendor-facing earnings/history.
// ============================================================

// The finance alerts these assertions look for are delivered by the BullMQ
// notification worker, so the suite runs one. financeNotifications() in the test
// kit already polls for 30s; without a worker it polled for a row that was never
// going to be written and then reported "0 alerts" as if finance had not been told.
let stopNotificationWorker: (() => Promise<void>) | null = null;
let releaseSuiteLock: (() => Promise<void>) | null = null;

describeDb('Session 38c — centralized settlement funding & finance oversight', () => {
  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
    stopNotificationWorker = await startTestNotificationWorker();
  }, 600_000);

  beforeEach(async () => {
    await resetLedger();
    await resetPolicy();
  });

  afterAllDb(async () => {
    await stopNotificationWorker?.();
    stopNotificationWorker = null;
    await cleanupPayoutFixtures();
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 180_000);

  it('books a verified payment into separated, balanced buckets and never twice', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);

    const entries = await entriesFor(creation.settlementId!);
    expect(entries.length).toBeGreaterThanOrEqual(7);
    // Double entry: debits and credits must be equal for every movement.
    const byMovement = new Map<string, { debit: number; credit: number }>();
    for (const e of entries) {
      const row = byMovement.get(e.movement_key) ?? { debit: 0, credit: 0 };
      if (e.direction === 'DEBIT') row.debit += Number(e.amount);
      else row.credit += Number(e.amount);
      byMovement.set(e.movement_key, row);
    }
    for (const [movement, totals] of byMovement) {
      expect(Math.abs(totals.debit - totals.credit), `${movement} must balance`).toBeLessThan(0.005);
    }

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.ledgerImbalance).toBe(0);
    // gross 10,000 − provider fee 150 actually remitted stays out of escrow
    expect(balances.buckets.CUSTOMER_ESCROW).toBe(9_850);
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(8_100);
    expect(balances.buckets.WMPC_REVENUE).toBe(1_000);
    expect(balances.buckets.TAX_WITHHOLDING).toBe(750);
    expect(balances.buckets.PROVIDER_FEES).toBe(0);
    // no money is available for payouts until it is released from escrow
    expect(balances.availableForPayouts).toBe(0);
    // an account that has never spoken to a provider must not claim a balance
    expect(balances.providerConfirmedBalance).toBeNull();

    // Replaying the same business event books nothing.
    await ensureSettlementForPaidOrder(scope.orderId);
    expect(await entriesFor(creation.settlementId!)).toHaveLength(entries.length);
    expect((await fundingBalances({ accountKey: ACCOUNT_KEY })).buckets.VENDOR_PAYOUT_LIABILITY).toBe(8_100);
  }, 180_000);

  it('debits the payout from the funding source and discharges the liability', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    const sweep = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(sweep.submitted).toBe(1);
    expect((await settlementRow(scope.orderId))!.status).toBe('PROCESSING');

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    // The pool funded and then paid out: nothing left sitting in it.
    expect(balances.buckets.MARKETPLACE_SETTLEMENT).toBe(0);
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(0);
    expect(balances.ledgerImbalance).toBe(0);

    const movements = (await entriesFor(creation.settlementId!)).map((e) => e.movement_key.replace(/VPAY-[A-Z0-9]+-[A-Z0-9]+/, '<ref>'));
    expect(movements.some((m) => m.startsWith('payment_held:'))).toBe(true);
    expect(movements.some((m) => m.startsWith('payout_funded:'))).toBe(true);
    expect(movements.some((m) => m.startsWith('payout_submitted:'))).toBe(true);

    // A second sweep cannot pay again.
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect((await fundingBalances({ accountKey: ACCOUNT_KEY })).buckets.VENDOR_PAYOUT_LIABILITY).toBe(0);
  }, 180_000);

  it('an under-funded source keeps the settlement pending, alerts finance, and pays once funded', async () => {
    // A provider-held balance is the funding source, and it is empty.
    await resetPolicy({ funding_mode: 'DEDICATED_BANK_ACCOUNT' });
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    const blocked = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(blocked.submitted).toBe(0);
    expect(blocked.errors).toHaveLength(0);

    const afterBlock = await settlementRow(scope.orderId);
    // Never FAILED, never COMPLETED: the payable is preserved and re-evaluated.
    expect(['APPROVED', 'ELIGIBLE']).toContain(afterBlock!.status);
    expect(afterBlock!.hold_code).toBe('FUNDING_UNAVAILABLE');
    expect(afterBlock!.hold_reason).toContain('funding source holds');
    expect(afterBlock!.next_retry_at).not.toBeNull();

    const transfers = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: creation.settlementId! } }));
    expect(transfers.some((t) => ['SUBMITTED', 'PROCESSING', 'COMPLETED'].includes(t.status))).toBe(false);

    // Finance admins were told, with the reason and the amount.
    const alerts = await financeNotifications(scope.superAdminId, 'Payout parked — funding required');
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].body).toContain(creation.settlementRef);

    // The ledger was not corrupted: the liability is intact, nothing left the pool.
    const blockedBalances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(blockedBalances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(8_100);
    expect(blockedBalances.buckets.MARKETPLACE_SETTLEMENT).toBe(0);

    // Now fund the account (escrow money moved into the payout pool) and retry.
    await bookPlatformAdjustment({
      reference: `test-fund-${creation.settlementRef}`,
      from: 'CUSTOMER_ESCROW',
      to: 'MARKETPLACE_SETTLEMENT',
      amount: 8_100,
      reason: 'finance topped up the payout pool',
    });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorSettlement.update({ where: { id: creation.settlementId! }, data: { next_retry_at: null } }));

    const funded = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(funded.submitted).toBe(1);
    expect((await settlementRow(scope.orderId))!.status).toBe('PROCESSING');
    expect((await fundingBalances({ accountKey: ACCOUNT_KEY })).buckets.MARKETPLACE_SETTLEMENT).toBe(0);
  }, 240_000);

  it('an unknown provider outcome blocks any second transfer until it is reconciled', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 6_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });

    const transfers = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: creation.settlementId! } }));
    expect(transfers).toHaveLength(1);

    // Simulate the lost response: the attempt exists but nobody learned the outcome.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutExecution.create({
        data: {
          settlement_id: creation.settlementId!,
          transfer_id: transfers[0].id,
          vendor_id: scope.vendorId,
          attempt: 9,
          provider: 'SANDBOX',
          idempotency_key: `PAYEXEC-TEST-AMBIG-${creation.settlementId}`,
          status: 'AMBIGUOUS',
          ambiguous_since: new Date(Date.now() - 10 * 60 * 1000),
        },
      }),
    );

    const retried = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(retried.submitted).toBe(0);
    const afterRetry = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: creation.settlementId! } }));
    expect(afterRetry).toHaveLength(1); // never a second tender

    const reconcile = await reconcileAmbiguousTransfers({ limit: 10 });
    const outcome = reconcile.results.find((r) => r.settlementRef === creation.settlementRef);
    expect(outcome).toBeDefined();
    // The sandbox has no bank to ask: the honest answer is UNKNOWN, so it waits.
    expect(['WAITING', 'ESCALATED']).toContain(outcome!.action);
    expect(outcome!.providerStatus).toBe('UNKNOWN');
    const tendersAfterReconcile = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: creation.settlementId! } }));
    expect(tendersAfterReconcile).toHaveLength(1);
  }, 240_000);

  it('detects a duplicate transfer and ledger drift instead of paying twice', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 5_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });

    const original = (await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.findMany({ where: { settlement_id: creation.settlementId! } })))[0];
    // A rogue second tender for the same settlement (the failure mode finance fears).
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.bankTransferInstruction.create({
        data: {
          settlement_id: creation.settlementId!,
          vendor_id: scope.vendorId,
          tenant_id: scope.tenantId,
          transfer_ref: `TRF-ROGUE-${creation.settlementId}`,
          idempotency_key: `TRF-ROGUE-${creation.settlementId}`,
          provider: 'SANDBOX',
          amount: original.amount,
          currency: 'NGN',
          status: 'SUBMITTED',
          submitted_at: new Date(),
        },
      }),
    );

    const anomalies = await detectPayoutAnomalies({ tenantId: scope.tenantId });
    const codes = anomalies.anomalies.map((a) => a.code);
    expect(codes).toContain('DUPLICATE_TRANSFER');
    expect(anomalies.anomalies.find((a) => a.code === 'DUPLICATE_TRANSFER')!.severity).toBe('CRITICAL');

    const overview = await financeOverview({ tenantId: scope.tenantId });
    expect(overview.unreconciled.total).toBeGreaterThan(0);
    expect(overview.unreconciled.anomalies.some((a) => a.code === 'DUPLICATE_TRANSFER')).toBe(true);
    // The engine itself still refuses to create a third tender.
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.bankTransferInstruction.count({ where: { settlement_id: creation.settlementId! } }))).toBe(2);
  }, 240_000);

  it('a policy change moves future settlements only — a started clock never moves', async () => {
    await resetPolicy();
    const first = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await ensureSettlementForPaidOrder(first.orderId);
    await confirmDelivery({ orderId: first.orderId, actorId: first.customerId, actorRole: 'CUSTOMER' });
    await confirmCompletion({ orderId: first.orderId, actorId: first.customerId, actorRole: 'CUSTOMER' });
    await refreshSettlementSchedule(creation.settlementId!);
    const before = await settlementRow(first.orderId);
    expect(before!.settlement_date!.getTime() - before!.triggered_at!.getTime()).toBe(5 * DAY);

    await resetPolicy({ categories: { ...defaultVendorPayoutPolicy().categories, PHYSICAL: { enabled: true, trigger: 'DELIVERED_AND_COMPLETED', delay_days: 10, min_amount: null } } });

    // Already-recorded clock is immutable.
    await refreshSettlementSchedule(creation.settlementId!);
    const after = await settlementRow(first.orderId);
    expect(after!.settlement_date!.getTime()).toBe(before!.settlement_date!.getTime());

    // A brand-new settlement uses the new policy.
    const second = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const secondCreation = await ensureSettlementForPaidOrder(second.orderId);
    await confirmDelivery({ orderId: second.orderId, actorId: second.customerId, actorRole: 'CUSTOMER' });
    await confirmCompletion({ orderId: second.orderId, actorId: second.customerId, actorRole: 'CUSTOMER' });
    await refreshSettlementSchedule(secondCreation.settlementId!);
    const secondRow = await settlementRow(second.orderId);
    expect(secondRow!.settlement_date!.getTime() - secondRow!.triggered_at!.getTime()).toBe(10 * DAY);
  }, 240_000);

  it('a manual hold needs a reason, is audited, stops the payout, and releasing resumes it', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 8_000 });
    const creation = await settleAndComplete(scope);

    await expect(
      holdPayout(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' }, { code: 'FRAUD', reason: 'short' }),
    ).rejects.toThrow(/reason/i);

    const held = await holdPayout(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' }, { code: 'FRAUD', reason: 'customer reported a fraudulent charge' });
    expect(held.status).toBe('ON_HOLD');
    expect(held.hold_code).toBe('FRAUD');

    const audit = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.settlementAuditEntry.findMany({ where: { settlement_id: creation.settlementId!, action: 'HELD' } }),
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].actor_id).toBe(scope.adminId);
    expect(audit[0].detail).toContain('fraudulent charge');
    const holdRows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.settlementHold.findMany({ where: { settlement_id: creation.settlementId!, released_at: null } }));
    expect(holdRows).toHaveLength(1);

    const sweep = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(sweep.submitted).toBe(0);
    expect((await fundingBalances({ accountKey: ACCOUNT_KEY })).buckets.MARKETPLACE_SETTLEMENT).toBe(0);

    // A vendor can never hold or release its own payout.
    await expect(releasePayoutHold(creation.settlementId!, { id: scope.vendorId, role: 'VENDOR' })).rejects.toThrow(/admin|forbidden|access/i);

    const released = await releasePayoutHold(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' });
    expect(released.status).toBe('PENDING');
    const releaseAudit = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.settlementAuditEntry.findMany({ where: { settlement_id: creation.settlementId!, action: 'RELEASED' } }),
    );
    expect(releaseAudit).toHaveLength(1);
  }, 240_000);

  it('reports provider-confirmed vs estimated balances and vendor earnings/history', async () => {
    await resetPolicy();
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });

    // Provider has not spoken: the dashboard must say "unknown", not zero.
    const before = await financeOverview({ tenantId: scope.tenantId });
    expect(before.funding.providerConfirmedBalance).toBeNull();
    expect(before.funding.estimatedAvailable).toBeNull();

    await recordProviderConfirmedBalance({ accountKey: ACCOUNT_KEY, balance: 25_000, source: 'PAYSTACK' });
    const after = await financeOverview({ tenantId: scope.tenantId });
    expect(after.funding.providerConfirmedBalance).toBe(25_000);
    expect(after.funding.providerBalanceSource).toBe('PAYSTACK');
    expect(after.funding.estimatedAvailable).toBe(-25_000); // ledger 0 vs provider 25,000

    const accounts = await listFundingAccounts();
    expect(accounts.some((a) => a.accountKey === ACCOUNT_KEY)).toBe(true);

    const earnings = await vendorEarnings({ vendorId: scope.vendorId });
    expect(earnings.grossSales).toBe(10_000);
    expect(earnings.marketplaceCommission).toBe(1_000);
    expect(earnings.netEarnings).toBe(8_100);
    expect(earnings.processing.amount).toBe(8_100);
    expect(earnings.wallet?.available).toBe(8_100);
    expect(earnings.bankAccount?.verified).toBe(true);
    expect(earnings.bankAccount?.maskedAccount).toBe('••••6789');
    const history = earnings.history.find((h) => h.settlementRef === creation.settlementRef);
    expect(history).toBeDefined();
    expect(history!.net).toBe(8_100);
    expect(history!.bankTransfer?.providerConfirmed).toBe(false); // submitted ≠ confirmed
    expect(history!.dueAtUtc).toBeTruthy();
  }, 240_000);
});
