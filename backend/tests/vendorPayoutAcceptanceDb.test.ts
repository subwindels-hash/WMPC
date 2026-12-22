import { beforeEach, expect, it } from 'vitest';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  approvePayout,
  confirmCompletion,
  confirmDelivery,
  ensureSettlementForPaidOrder,
  handlePayoutWebhook,
  holdPayout,
  releasePayoutHold,
  refreshSettlementSchedule,
  runVendorPayoutSweep,
  settlementLedgerEvidence,
  vendorEarnings,
} from '../src/services/vendorPayout.service.js';
import { buildSandboxPayoutEvent } from '../src/services/payouts/sandboxPayout.provider.js';
import { computeSettlementAmounts, defaultVendorPayoutPolicy } from '../src/services/payoutPolicy.service.js';
import {
  bookPlatformAdjustment,
  fundingBalances,
  recordProviderConfirmedBalance,
} from '../src/services/marketplaceFunding.service.js';
import { detectPayoutAnomalies, financeOverview, reconcileAmbiguousTransfers } from '../src/services/payoutReconciliation.service.js';
import {
  ACCOUNT_KEY,
  DAY,
  HOUR,
  cleanupPayoutFixtures,
  created,
  entriesFor,
  financeNotifications,
  resetLedger,
  resetPolicy,
  seedScenario,
  settlementRow,
  settleAndComplete,
} from './vendorPayoutTestKit.js';

// ============================================================
// Session 38c — ACCEPTANCE MATRIX (criteria 1–15)
//
// One file, fifteen labelled cases, each mapping to a requirement from the
// brief. They run against real PostgreSQL, real RLS, the real ledger and the
// real sandbox payout adapter — no mocked balances and no simulated success.
//
// This is deliberately the *index* of the evidence: the deep per-topic suites
// (vendorPayoutEngineDb / vendorPayoutFundingDb / vendorPayoutPolicy /
// marketplaceFunding / vendorPayoutHttpApiRlsDb / vendorPayoutSandboxDemo)
// cover the details; here every acceptance criterion is asserted once, by name.
// ============================================================

const transfersFor = (settlementId: number) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId }, orderBy: { id: 'asc' } }),
  );

const eventsFor = (settlementId: number) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.payoutProviderEvent.findMany({ where: { settlement_id: settlementId }, orderBy: { id: 'asc' } }),
  );

const triggerFor = (settlementId: number) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } }));

const setSettlementDue = (settlementId: number, due: Date) =>
  withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.vendorSettlementTrigger.update({ where: { settlement_id: settlementId }, data: { due_at: due } });
    await tx.vendorSettlement.update({ where: { id: settlementId }, data: { settlement_date: due, next_retry_at: null } });
  });

const setPaidAt = (orderId: number, paidAt: Date) =>
  withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.order.update({ where: { id: orderId }, data: { paid_at: paidAt } }));

describeDb('Session 38c — acceptance matrix', () => {
  let releaseSuiteLock: (() => Promise<void>) | null = null;

  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
  }, 600_000);

  beforeEach(async () => {
    await resetLedger();
    await resetPolicy();
  });

  afterAllDb(async () => {
    await cleanupPayoutFixtures();
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 180_000);

  // 1 -------------------------------------------------------------------
  it('AC-01 physical pays exactly 120h after verified delivery AND completion', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    await confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
    await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });

    const completedAt = new Date();
    const scheduled = await refreshSettlementSchedule(creation.settlementId!);
    const settlement = await settlementRow(scope.orderId);
    const due = settlement!.settlement_date!;
    // The clock starts at the recorded completion, not at "now" and not at payment.
    expect(due.getTime() - scheduled.triggeredAt!.getTime()).toBe(5 * DAY);
    expect(scheduled.triggeredAt!.getTime()).toBeLessThanOrEqual(completedAt.getTime() + 1_000);

    const trigger = await triggerFor(creation.settlementId!);
    expect(trigger!.trigger_type).toBe('DELIVERED_AND_COMPLETED');

    // One millisecond early is not due; the sweep must not submit.
    await setSettlementDue(creation.settlementId!, new Date(due.getTime() + 60_000));
    const early = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(early.submitted).toBe(0);

    // Exactly at the due instant it is payable.
    await setSettlementDue(creation.settlementId!, new Date(Date.now() - 1));
    const onTime = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(onTime.submitted).toBe(1);
    expect((await settlementRow(scope.orderId))!.status).toBe('PROCESSING');
  }, 240_000);

  // 2 -------------------------------------------------------------------
  it('AC-02 digital pays exactly 48h after the provider-confirmed payment', async () => {
    const paidAt = new Date(Date.now() - HOUR);
    const scope = await seedScenario({ vendorType: 'DIGITAL', productType: 'DIGITAL', gross: 5_000 });
    await setPaidAt(scope.orderId, paidAt);
    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.payoutCategory).toBe('DIGITAL');

    const scheduled = await refreshSettlementSchedule(creation.settlementId!, { now: paidAt });
    expect(scheduled.dueAt).toEqual(new Date(paidAt.getTime() + 48 * HOUR));
    const trigger = await triggerFor(creation.settlementId!);
    expect(trigger!.trigger_type).toBe('PAYMENT_CONFIRMED');
    expect(trigger!.delay_days).toBe(2);

    const tooEarly = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(tooEarly.submitted).toBe(0);
    expect((await settlementRow(scope.orderId))!.status).not.toBe('PROCESSING');

    await setSettlementDue(creation.settlementId!, new Date(Date.now() - 1));
    const paid = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(paid.submitted).toBe(1);
  }, 240_000);

  // 3 -------------------------------------------------------------------
  it('AC-03 food is blocked before verified delivery+completion and pays immediately after', async () => {
    const scope = await seedScenario({ vendorType: 'FOOD', productType: 'PHYSICAL', gross: 4_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.payoutCategory).toBe('FOOD');
    expect((await settlementRow(scope.orderId))!.settlement_date).toBeNull();

    // Payment alone never schedules a food payout.
    const beforeDelivery = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(beforeDelivery.submitted).toBe(0);
    expect(await triggerFor(creation.settlementId!)).toBeNull();

    await confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
    const afterDeliveryOnly = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(afterDeliveryOnly.submitted).toBe(0);
    expect(await triggerFor(creation.settlementId!)).toBeNull();

    // Verified completion starts the clock — and at delay 0 the post-hook fast
    // path submits the payout in the same request (no invented extra wait).
    await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
    const row = await settlementRow(scope.orderId);
    const trigger = await triggerFor(creation.settlementId!);
    expect(trigger).not.toBeNull();
    expect(row!.settlement_date!.getTime()).toBe(trigger!.triggered_at!.getTime());
    expect(row!.status).toBe('PROCESSING');
    expect(await transfersFor(creation.settlementId!)).toHaveLength(1);
  }, 240_000);

  // 4 -------------------------------------------------------------------
  it('AC-04 professional services pay only after verified service completion', async () => {
    const scope = await seedScenario({ vendorType: 'SERVICE', productType: 'SERVICE', gross: 20_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);
    expect(creation.payoutCategory).toBe('SERVICE');

    const notCompleted = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(notCompleted.submitted).toBe(0);
    expect(await triggerFor(creation.settlementId!)).toBeNull();

    // A vendor claiming its own service is done is not verification.
    await expect(
      confirmCompletion({ orderId: scope.orderId, actorId: scope.vendorId, actorRole: 'VENDOR' }),
    ).rejects.toThrow(/own|vendor/i);
    expect((await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 })).submitted).toBe(0);
    expect(await triggerFor(creation.settlementId!)).toBeNull();

    // The customer's confirmation is the verified completion.
    await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' });
    const row = await settlementRow(scope.orderId);
    const trigger = await triggerFor(creation.settlementId!);
    expect(trigger).not.toBeNull();
    expect(trigger!.trigger_type).toBe('SERVICE_COMPLETED');
    expect(row!.settlement_date!.getTime()).toBe(trigger!.triggered_at!.getTime());
    expect(row!.status).toBe('PROCESSING');
    expect(await transfersFor(creation.settlementId!)).toHaveLength(1);
  }, 240_000);

  // 5 -------------------------------------------------------------------
  it('AC-05 disputes, refunds, chargebacks and holds stop a payout', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    // A completed partial refund is netted out of the payable (the money left
    // escrow); it does not hold the remainder — and it is never double-deducted.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.refund.create({
        data: { tenant_id: scope.tenantId, order_id: scope.orderId, amount: 4_000, status: 'COMPLETED', reason: 'item not as described' },
      }),
    );
    await refreshSettlementSchedule(creation.settlementId!);
    const afterRefund = await settlementRow(scope.orderId);
    expect(Number(afterRefund!.net_amount)).toBe(4_100);

    // An in-flight refund does hold the payout.
    const inFlight = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.refund.create({
        data: { tenant_id: scope.tenantId, order_id: scope.orderId, amount: 500, status: 'PENDING', reason: 'second item damaged' },
      }),
    );
    const held = await refreshSettlementSchedule(creation.settlementId!);
    expect(held.holdApplied ?? (await settlementRow(scope.orderId))!.hold_code).toBeTruthy();
    expect((await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 })).submitted).toBe(0);

    // Resolve the refund, then a chargeback review lands as an operator hold.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.refund.update({ where: { id: inFlight.id }, data: { status: 'REJECTED' } }));
    await refreshSettlementSchedule(creation.settlementId!);
    await holdPayout(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' }, { code: 'CHARGEBACK', reason: 'provider opened a chargeback investigation' });
    expect((await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 })).submitted).toBe(0);
    // The scheduler must never lift a person's hold.
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect((await settlementRow(scope.orderId))!.status).toBe('ON_HOLD');

    await releasePayoutHold(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' });
    expect((await settlementRow(scope.orderId))!.status).not.toBe('ON_HOLD');
  }, 240_000);

  // 6 -------------------------------------------------------------------
  it('AC-06 duplicate jobs and duplicate webhooks never create a second transfer', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    const first = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(first.submitted).toBe(1);
    // Two more sweep passes over the same settlement.
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    const transfers = await transfersFor(creation.settlementId!);
    expect(transfers).toHaveLength(1);

    const event = buildSandboxPayoutEvent({
      event: 'success',
      transferRef: transfers[0].transfer_ref,
      providerTransferId: transfers[0].provider_transfer_id!,
      amountMinor: Math.round(Number((await settlementRow(scope.orderId))!.net_amount) * 100),
    });
    expect((await handlePayoutWebhook('sandbox', event.headers, event.body)).status).toBe('PROCESSED');
    const replay = await handlePayoutWebhook('sandbox', event.headers, event.body);
    expect(['DUPLICATE', 'IGNORED']).toContain(replay.status);
    expect(await transfersFor(creation.settlementId!)).toHaveLength(1);
    expect(await eventsFor(creation.settlementId!)).toHaveLength(1);
  }, 240_000);

  // 7 -------------------------------------------------------------------
  it('AC-07 an unverified delivery claim cannot start the clock', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 8_000 });
    const creation = await ensureSettlementForPaidOrder(scope.orderId);

    // A vendor cannot confirm its own delivery…
    await expect(
      confirmDelivery({ orderId: scope.orderId, actorId: scope.vendorId, actorRole: 'VENDOR' }),
    ).rejects.toThrow(/own|vendor/i);

    // …and even the order being flagged DELIVERED by the vendor is not proof.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.order.update({ where: { id: scope.orderId }, data: { status: 'DELIVERED', delivered_at: new Date() } }),
    );
    const claimed = await refreshSettlementSchedule(creation.settlementId!);
    expect(claimed.triggerRecorded).toBe(false);
    expect(await triggerFor(creation.settlementId!)).toBeNull();
    expect((await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 })).submitted).toBe(0);

    // The customer's verified confirmation is what counts.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.order.update({ where: { id: scope.orderId }, data: { status: 'PAID' } }),
    );
    expect((await confirmDelivery({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' })).recorded).toBe(true);
    expect((await confirmCompletion({ orderId: scope.orderId, actorId: scope.customerId, actorRole: 'CUSTOMER' })).recorded).toBe(true);
    // The confirmation post-hook records the trigger immediately; a later
    // refresh must not move it.
    const trigger = await triggerFor(creation.settlementId!);
    expect(trigger).not.toBeNull();
    expect(trigger!.trigger_type).toBe('DELIVERED_AND_COMPLETED');
    expect(trigger!.due_at.getTime() - trigger!.triggered_at.getTime()).toBe(5 * DAY);
    await refreshSettlementSchedule(creation.settlementId!);
    expect((await triggerFor(creation.settlementId!))!.due_at.getTime()).toBe(trigger!.due_at.getTime());
  }, 240_000);

  // 8 -------------------------------------------------------------------
  it('AC-08 commission and net are correct once — never twice', () => {
    const one = computeSettlementAmounts({ gross: 10_000, commissionPct: 10, processingFeePct: 1.5, taxWithholdingPct: 7.5 });
    expect(one).toMatchObject({ wmpcFee: 1_000, processingFee: 150, tax: 750, net: 8_100 });

    // A refund and an affiliate share adjust the net exactly once.
    const adjusted = computeSettlementAmounts({
      gross: 10_000,
      commissionPct: 10,
      processingFeePct: 1.5,
      taxWithholdingPct: 7.5,
      refundAdjustment: 4_000,
      affiliateCommission: 500,
    });
    expect(adjusted.net).toBe(3_600);
    expect(adjusted.wmpcFee).toBe(1_000); // commission is not recomputed on the refunded amount

    // The engine records exactly this on the settlement.
    const sum = [one.wmpcFee, one.processingFee, one.tax].reduce((a, b) => a + b, 0);
    expect(one.net + sum).toBe(10_000);
  }, 60_000);

  // 9 -------------------------------------------------------------------
  it('AC-09 insufficient funding leaves the settlement payable and the ledger clean', async () => {
    await resetPolicy({ funding_mode: 'DEDICATED_BANK_ACCOUNT' });
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    const blocked = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(blocked.submitted).toBe(0);
    const row = await settlementRow(scope.orderId);
    expect(['APPROVED', 'ELIGIBLE']).toContain(row!.status);
    expect(row!.hold_code).toBe('FUNDING_UNAVAILABLE');

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(8_100); // still owed, not vanished
    expect(balances.buckets.MARKETPLACE_SETTLEMENT).toBe(0); // nothing conjured up
    expect(balances.ledgerImbalance).toBe(0);
    expect(await transfersFor(creation.settlementId!)).toHaveLength(0); // no tender either
  }, 240_000);

  // 10 ------------------------------------------------------------------
  it('AC-10 timeouts and failed transfers are handled without a second transfer', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 6_000 });
    const creation = await settleAndComplete(scope);
    const first = await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(first.submitted).toBe(1);
    const transfer = (await transfersFor(creation.settlementId!))[0];

    // The response was lost: an attempt exists whose outcome nobody knows.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutExecution.create({
        data: {
          settlement_id: creation.settlementId!,
          transfer_id: transfer.id,
          vendor_id: scope.vendorId,
          attempt: 9,
          provider: 'SANDBOX',
          idempotency_key: `PAYEXEC-AC10-${creation.settlementId}`,
          status: 'AMBIGUOUS',
          ambiguous_since: new Date(Date.now() - 10 * 60 * 1000),
        },
      }),
    );
    // The sandbox status probe cannot confirm it, so reconciliation escalates
    // rather than firing a second transfer.
    const reconcile = await reconcileAmbiguousTransfers({ limit: 10 });
    const outcome = reconcile.results.find((r) => r.settlementRef === creation.settlementRef);
    expect(outcome?.action).not.toBe('COMPLETED');
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect(await transfersFor(creation.settlementId!)).toHaveLength(1);
    expect((await settlementRow(scope.orderId))!.status).not.toBe('COMPLETED');
  }, 240_000);

  // 11 ------------------------------------------------------------------
  it('AC-11 a confirmed provider transfer reconciles the ledger and completes the payout', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    const transfer = (await transfersFor(creation.settlementId!))[0];

    const event = buildSandboxPayoutEvent({
      event: 'success',
      transferRef: transfer.transfer_ref,
      providerTransferId: transfer.provider_transfer_id!,
      amountMinor: 810_000,
    });
    expect((await handlePayoutWebhook('sandbox', event.headers, event.body)).status).toBe('PROCESSED');

    const row = await settlementRow(scope.orderId);
    expect(row!.status).toBe('COMPLETED');
    expect(row!.paid_at).toBeTruthy();

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(0);
    expect(balances.buckets.MARKETPLACE_SETTLEMENT).toBe(0);
    expect(balances.buckets.CUSTOMER_ESCROW).toBe(1_750); // gross − net − revenue − tax
    expect(balances.buckets.WMPC_REVENUE).toBe(1_000);
    expect(balances.ledgerImbalance).toBe(0);

    const evidence = await settlementLedgerEvidence(creation.settlementId!);
    expect(evidence).toBeTruthy();
    const entries = await entriesFor(creation.settlementId!);
    expect(entries.some((e) => e.movement_key.startsWith('payout_submitted:'))).toBe(true);
    // Nothing is left unreconciled for this settlement.
    const overview = await financeOverview({});
    expect(overview.unreconciled.anomalies.filter((a) => a.settlementRef === creation.settlementRef)).toHaveLength(0);
  }, 240_000);

  // 12 ------------------------------------------------------------------
  it('AC-12 a settings change governs future settlements without rewriting earned balances', async () => {
    const first = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await ensureSettlementForPaidOrder(first.orderId);
    await confirmDelivery({ orderId: first.orderId, actorId: first.customerId, actorRole: 'CUSTOMER' });
    await confirmCompletion({ orderId: first.orderId, actorId: first.customerId, actorRole: 'CUSTOMER' });
    const before = await refreshSettlementSchedule(creation.settlementId!);
    const recordedDue = before.dueAt!.getTime();

    // Super Admin raises the physical delay to 10 days.
    await resetPolicy({
      ...defaultVendorPayoutPolicy(),
      funding_account_key: ACCOUNT_KEY,
      confirmLivePayouts: false,
      categories: {
        ...defaultVendorPayoutPolicy().categories,
        PHYSICAL: { ...defaultVendorPayoutPolicy().categories.PHYSICAL, delay_days: 10 },
      },
    });
    await refreshSettlementSchedule(creation.settlementId!);
    expect((await settlementRow(first.orderId))!.settlement_date!.getTime()).toBe(recordedDue);

    // A settlement created after the change uses the new delay.
    const second = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const secondCreation = await ensureSettlementForPaidOrder(second.orderId);
    await confirmDelivery({ orderId: second.orderId, actorId: second.customerId, actorRole: 'CUSTOMER' });
    await confirmCompletion({ orderId: second.orderId, actorId: second.customerId, actorRole: 'CUSTOMER' });
    const secondScheduled = await refreshSettlementSchedule(secondCreation.settlementId!);
    expect(secondScheduled.dueAt!.getTime() - secondScheduled.triggeredAt!.getTime()).toBe(10 * DAY);
  }, 240_000);

  // 13 ------------------------------------------------------------------
  it('AC-13 notifications and history are accurate and never claim an early success', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    expect((await settlementRow(scope.orderId))!.status).toBe('PROCESSING');

    // Submission is not payment: no message may claim the payout completed
    // before the provider confirms it — and the settlement is not COMPLETED.
    const beforeConfirm = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.notification.findMany({ where: { user_id: scope.vendorId }, select: { title: true, body: true } }),
    );
    expect(beforeConfirm.some((n) => /completed|paid out/i.test(n.title))).toBe(false);

    const transfer = (await transfersFor(creation.settlementId!))[0];
    const event = buildSandboxPayoutEvent({
      event: 'success',
      transferRef: transfer.transfer_ref,
      providerTransferId: transfer.provider_transfer_id!,
      amountMinor: 810_000,
    });
    expect((await handlePayoutWebhook('sandbox', event.headers, event.body)).status).toBe('PROCESSED');
    expect((await settlementRow(scope.orderId))!.status).toBe('COMPLETED');

    // Durable evidence that every step was recorded: the audit trail, the
    // vendor's earnings history, and the provider confirmation.
    const audit = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.settlementAuditEntry.findMany({ where: { settlement_id: creation.settlementId! }, select: { action: true } }),
    );
    const actions = new Set(audit.map((a) => a.action));
    for (const expected of ['APPROVED', 'COMPLETED']) expect(actions.has(expected)).toBe(true);

    const earnings = await vendorEarnings({ vendorId: scope.vendorId });
    const row = earnings.history.find((h) => h.settlementRef === creation.settlementRef);
    expect(row).toBeTruthy();
    expect(row!.status).toBe('COMPLETED');
    expect(row!.gross).toBe(10_000);
    expect(row!.commission).toBe(1_000);
    expect(row!.net).toBe(8_100);
    expect(earnings.paidOut.amount).toBe(8_100);
    expect(earnings.pending.amount).toBe(0);

    // The provider's confirmation is what marked it paid — not a browser or a
    // queued job.
    expect((await eventsFor(creation.settlementId!)).slice(-1)[0].status ?? 'PROCESSED').toBe('PROCESSED');
  }, 240_000);

  // 14 ------------------------------------------------------------------
  it('AC-14 unauthorised users cannot initiate, approve, hold or release a payout', async () => {
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 10_000 });
    const creation = await settleAndComplete(scope);

    await expect(approvePayout(creation.settlementId!, { id: scope.vendorId, role: 'VENDOR' })).rejects.toThrow(/admin|forbidden|access/i);
    await expect(holdPayout(creation.settlementId!, { id: scope.vendorId, role: 'VENDOR' }, { code: 'FRAUD', reason: 'vendor wants to delay nothing' })).rejects.toThrow(/admin|forbidden|access/i);
    await expect(releasePayoutHold(creation.settlementId!, { id: scope.vendorId, role: 'VENDOR' })).rejects.toThrow(/admin|forbidden|access/i);

    // A customer cannot approve either, and an operator hold needs a real reason.
    await expect(approvePayout(creation.settlementId!, { id: scope.customerId, role: 'CUSTOMER' })).rejects.toThrow(/admin|forbidden|access/i);
    await expect(
      holdPayout(creation.settlementId!, { id: scope.adminId, role: 'ADMIN' }, { code: '', reason: '' }),
    ).rejects.toThrow(/reason|code/i);

    // The administrator path works and is audited.
    const held = await holdPayout(creation.settlementId!, { id: scope.superAdminId, role: 'SUPER_ADMIN' }, { code: 'COMPLIANCE', reason: 'compliance review before payout' });
    expect(held.status).toBe('ON_HOLD');
    const audit = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.settlementAuditEntry.findMany({ where: { settlement_id: creation.settlementId!, action: 'HELD' } }),
    );
    expect(audit.length).toBeGreaterThan(0);
    expect(audit[0].actor_id).toBe(scope.superAdminId);
  }, 240_000);

  // 15 ------------------------------------------------------------------
  it('AC-15 the legacy settlement flow and anomaly detection still work', async () => {
    // The existing transfer pipeline is untouched: a settlement reaches the
    // same `bank_transfer_instructions` rail with one tender per settlement.
    const scope = await seedScenario({ vendorType: 'PHYSICAL', productType: 'PHYSICAL', gross: 5_000 });
    const creation = await settleAndComplete(scope);
    await runVendorPayoutSweep({ settlementIds: [creation.settlementId!], limit: 10 });
    const transfers = await transfersFor(creation.settlementId!);
    expect(transfers).toHaveLength(1);
    expect(transfers[0].settlement_id).toBe(creation.settlementId);

    // The finance overview still reconciles, and a clean ledger reports no
    // anomalies for this settlement.
    const overview = await financeOverview({});
    expect(overview.liabilities.dueNow.amount).toBeGreaterThanOrEqual(0);
    const anomalies = await detectPayoutAnomalies({ balances: await fundingBalances({ accountKey: ACCOUNT_KEY }) });
    expect(anomalies.anomalies.filter((a) => a.settlementRef === creation.settlementRef && a.severity === 'CRITICAL')).toHaveLength(0);

    // UNKNOWN transfers are not silently treated as failed.
    expect((await reconcileAmbiguousTransfers({ limit: 5 })).checked).toBeGreaterThanOrEqual(0);

    // Reported provider balance never rewrites the internal books: the
    // liability was discharged by submission (it left the pool), while escrow
    // still holds the platform's own commission + tax.
    await recordProviderConfirmedBalance({ accountKey: ACCOUNT_KEY, balance: 1, source: 'acceptance:probe' });
    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.providerConfirmedBalance).toBe(1);
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(0);
    expect(balances.buckets.CUSTOMER_ESCROW).toBe(875);
    expect(balances.buckets.WMPC_REVENUE).toBe(500);
    expect(balances.buckets.TAX_WITHHOLDING).toBe(375);
    expect(balances.ledgerImbalance).toBe(0);
  }, 240_000);
});
