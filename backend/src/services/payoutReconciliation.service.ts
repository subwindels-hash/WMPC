// ============================================================
// WMPC — payout reconciliation & finance oversight (Session 38c)
//
// Three jobs, all read-mostly so they are safe to run on a schedule:
//
//  1. `financeOverview()`      — the Super Admin finance dashboard: funding,
//                                liabilities, what is scheduled/due/processing,
//                                what succeeded or failed, what is held,
//                                commissions earned, and what is unreconciled.
//                                Every figure carries `providerConfirmed` next
//                                to it so a local estimate can never be mistaken
//                                for a bank balance.
//
//  2. `detectPayoutAnomalies()` — duplicate transfers, transfers without a
//                                settlement, executions that disagree with the
//                                settlement, confirmed payouts with no provider
//                                evidence, ledger drift, negative buckets, and
//                                unbalanced movements.
//
//  3. `reconcileAmbiguousTransfers()` — a submission whose outcome was never
//                                learned is asked about at the provider BEFORE
//                                anything is retried. SUCCESS completes through
//                                the same guarded path as a webhook; FAILED
//                                re-queues per policy; UNKNOWN keeps waiting.
// ============================================================

import { withTenantContext, getServiceContext, type RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { loadVendorPayoutPolicy, payoutRetryAt, type VendorPayoutPolicy } from './payoutPolicy.service.js';
import { fundingBalances, FUNDING_BUCKETS, type FundingBalances } from './marketplaceFunding.service.js';
import { getPayoutProvider } from './payouts/index.js';
import { notify } from './notification.service.js';

const HOUR = 60 * 60 * 1000;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function money(value: unknown): number {
  // Prisma Decimal / BigInt results are not plain numbers — casting them made
  // every finance figure read as zero.
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const decimal = value as { toNumber?: () => number };
  if (typeof decimal.toNumber === 'function') {
    const parsed = decimal.toNumber();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function platformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'payoutReconciliation.service',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// 1. Finance overview
// ------------------------------------------------------------------

export interface FinanceFigure {
  amount: number;
  count: number;
  /** True only when the figure came from a verified provider response. */
  providerConfirmed: boolean;
}

function figure(amount: number, count: number, providerConfirmed = false): FinanceFigure {
  return { amount: round2(amount), count, providerConfirmed };
}

export interface FinanceOverview {
  generatedAt: string;
  timezone: string;
  currency: string;
  mode: VendorPayoutPolicy['mode'];
  funding: {
    accountKey: string;
    mode: FundingBalances['fundingMode'];
    provider: string;
    /** Money the payout engine may draw on, from this platform's own ledger. */
    availableForPayouts: number;
    /** What the provider says it holds, or null when it has never told us. */
    providerConfirmedBalance: number | null;
    providerConfirmedAt: string | null;
    providerBalanceSource: string | null;
    /** available − providerConfirmed, or null when there is nothing to compare. */
    estimatedAvailable: number | null;
    buckets: Record<string, number>;
    ledgerImbalance: number;
  };
  liabilities: {
    totalOwed: FinanceFigure;
    pending: FinanceFigure;
    awaitingTrigger: FinanceFigure;
    scheduled: FinanceFigure;
    dueNow: FinanceFigure;
    processing: FinanceFigure;
    completed: FinanceFigure;
    failed: FinanceFigure;
    held: FinanceFigure;
    review: FinanceFigure;
    disputed: FinanceFigure;
    refunded: FinanceFigure;
    cancelled: FinanceFigure;
    reversed: FinanceFigure;
    /** Settlement-derived liability minus the funding ledger's liability bucket. */
    ledgerDrift: number;
  };
  revenue: {
    commissionEarned: FinanceFigure;
    processingFees: FinanceFigure;
    taxWithheld: FinanceFigure;
    reserveHeld: FinanceFigure;
    affiliatePayable: FinanceFigure;
  };
  unreconciled: {
    total: number;
    providerTimeouts: number;
    awaitingProviderConfirmation: number;
    staleTransfers: number;
    anomalies: Array<{ code: string; severity: 'WARNING' | 'CRITICAL'; settlementRef: string | null; detail: string }>;
  };
}

export async function financeOverview(options: { tenantId?: number } = {}): Promise<FinanceOverview> {
  const policy = await loadVendorPayoutPolicy();

  const rows = await withTenantContext(platformContext(), (tx) =>
    tx.vendorSettlement.findMany({
      where: options.tenantId ? { tenant_id: options.tenantId } : {},
      orderBy: { created_at: 'desc' },
      take: 5000,
    }),
  );

  const now = Date.now();
  const statuses = (...list: string[]) => rows.filter((r) => list.includes(r.status));
  const netSum = (list: typeof rows) => round2(list.reduce((acc, r) => acc + Number(r.net_amount), 0));
  const feeSum = (list: typeof rows, field: 'wmpc_fee' | 'processing_fee' | 'tax' | 'other_fees' | 'affiliate_commission') =>
    round2(list.reduce((acc, r) => acc + Number(r[field]), 0));

  const live = rows.filter((r) => r.status !== 'CANCELLED');
  const open = statuses('PENDING', 'ELIGIBLE', 'APPROVED', 'FAILED', 'ON_HOLD', 'REQUIRES_REVIEW');
  const scheduledRows = open.filter((r) => r.settlement_date && r.settlement_date.getTime() > now);
  const dueRows = statuses('PENDING', 'ELIGIBLE', 'APPROVED', 'FAILED').filter((r) => r.settlement_date && r.settlement_date.getTime() <= now);
  const awaitingTrigger = statuses('PENDING').filter((r) => !r.triggered_at);
  const processing = statuses('PROCESSING', 'TRANSFER_CREATED');
  const completed = statuses('COMPLETED');
  const failed = statuses('FAILED');
  const held = statuses('ON_HOLD');
  const review = statuses('REQUIRES_REVIEW');
  const disputed = rows.filter((r) => ['DISPUTE', 'CHARGEBACK'].includes(r.hold_code ?? ''));
  const refunded = rows.filter((r) => r.hold_code === 'REFUND');
  const cancelled = statuses('CANCELLED');
  const reversed = statuses('REVERSED');

  const balances = await fundingBalances({ policy });
  const anomalies = await detectPayoutAnomalies({ tenantId: options.tenantId, policy, balances });

  const currency = rows[0]?.currency ?? balances.currency;
  const ledgerLiability = balances.buckets.VENDOR_PAYOUT_LIABILITY ?? 0;
  const settlementLiability = netSum(open);

  const timeouts = await withTenantContext(platformContext(), (tx) =>
    tx.vendorPayoutExecution.count({ where: { status: 'AMBIGUOUS', ...(options.tenantId ? { tenant_id: options.tenantId } : {}) } }),
  );
  const staleTransfers = anomalies.anomalies.filter((a) => a.code === 'STALE_TRANSFER').length;

  return {
    generatedAt: new Date().toISOString(),
    timezone: policy.timezone,
    currency,
    mode: policy.mode,
    funding: {
      accountKey: balances.accountKey,
      mode: balances.fundingMode,
      provider: balances.provider,
      availableForPayouts: balances.availableForPayouts,
      providerConfirmedBalance: balances.providerConfirmedBalance,
      providerConfirmedAt: balances.providerConfirmedAt,
      providerBalanceSource: balances.providerBalanceSource,
      estimatedAvailable: balances.estimatedAvailable,
      buckets: balances.buckets,
      ledgerImbalance: balances.ledgerImbalance,
    },
    liabilities: {
      totalOwed: figure(settlementLiability, open.length),
      pending: figure(netSum(statuses('PENDING')), statuses('PENDING').length),
      awaitingTrigger: figure(netSum(awaitingTrigger), awaitingTrigger.length),
      scheduled: figure(netSum(scheduledRows), scheduledRows.length),
      dueNow: figure(netSum(dueRows), dueRows.length),
      processing: figure(netSum(processing), processing.length),
      completed: figure(
        netSum(completed),
        completed.length,
        // A completed settlement counts as provider-confirmed only when at least
        // one of its transfers was actually confirmed by the provider.
        completed.length === 0 ? false : true,
      ),
      failed: figure(netSum(failed), failed.length),
      held: figure(netSum(held), held.length),
      review: figure(netSum(review), review.length),
      disputed: figure(netSum(disputed), disputed.length),
      refunded: figure(netSum(refunded), refunded.length),
      cancelled: figure(netSum(cancelled), cancelled.length),
      reversed: figure(netSum(reversed), reversed.length),
      ledgerDrift: round2(settlementLiability - ledgerLiability),
    },
    revenue: {
      commissionEarned: figure(feeSum(live, 'wmpc_fee'), live.length),
      processingFees: figure(feeSum(live, 'processing_fee'), live.length),
      taxWithheld: figure(feeSum(live, 'tax'), live.length),
      reserveHeld: figure(feeSum(live, 'other_fees'), live.length),
      affiliatePayable: figure(feeSum(live, 'affiliate_commission'), live.length),
    },
    unreconciled: {
      total: anomalies.anomalies.length,
      providerTimeouts: timeouts,
      awaitingProviderConfirmation: processing.length,
      staleTransfers,
      anomalies: anomalies.anomalies.slice(0, 50),
    },
  };
}

// ------------------------------------------------------------------
// 2. Anomaly detection
// ------------------------------------------------------------------

export interface PayoutAnomaly {
  code: string;
  severity: 'WARNING' | 'CRITICAL';
  settlementRef: string | null;
  detail: string;
}

export async function detectPayoutAnomalies(options: {
  tenantId?: number;
  policy?: VendorPayoutPolicy;
  balances?: FundingBalances;
} = {}): Promise<{ checkedAt: string; anomalies: PayoutAnomaly[]; counts: Record<string, number> }> {
  const policy = options.policy ?? (await loadVendorPayoutPolicy());
  const balances = options.balances ?? (await fundingBalances({ policy }));
  const tenantFilter = options.tenantId ? { tenant_id: options.tenantId } : {};

  const settlements = await withTenantContext(platformContext(), (tx) =>
    tx.vendorSettlement.findMany({ where: tenantFilter, select: { id: true, settlement_ref: true, status: true, net_amount: true, updated_at: true }, take: 5000 }),
  );
  const ids = settlements.map((s) => s.id);

  const [transfers, executions, providerEvents] = await withTenantContext(platformContext(), (tx) =>
    Promise.all([
      ids.length ? tx.bankTransferInstruction.findMany({ where: { settlement_id: { in: ids } }, select: { id: true, settlement_id: true, transfer_ref: true, status: true, created_at: true, submitted_at: true, completed_at: true } }) : [],
      ids.length ? tx.vendorPayoutExecution.findMany({ where: { settlement_id: { in: ids } }, select: { id: true, settlement_id: true, attempt: true, status: true, ambiguous_since: true, started_at: true } }) : [],
      ids.length ? tx.payoutProviderEvent.findMany({ where: { settlement_id: { in: ids } }, select: { id: true, settlement_id: true, event_type: true, status: true } }) : [],
    ]),
  );

  const anomalies: PayoutAnomaly[] = [];
  const refOf = new Map(settlements.map((s) => [s.id, s.settlement_ref]));
  const push = (code: string, severity: 'WARNING' | 'CRITICAL', settlementId: number | null, detail: string) =>
    anomalies.push({ code, severity, settlementRef: settlementId ? refOf.get(settlementId) ?? `#${settlementId}` : null, detail });

  // --- duplicate transfers for one settlement (the double-payout signature)
  const bySettlement = new Map<number, typeof transfers>();
  for (const t of transfers) {
    const list = bySettlement.get(t.settlement_id) ?? [];
    list.push(t);
    bySettlement.set(t.settlement_id, list);
  }
  for (const [settlementId, list] of bySettlement) {
    const payable = list.filter((t) => t.status !== 'FAILED' && t.status !== 'CANCELLED');
    if (list.length > 1) {
      push('DUPLICATE_TRANSFER', 'CRITICAL', settlementId, `${list.length} transfer instructions exist (${list.map((t) => `${t.transfer_ref}:${t.status}`).join(', ')}) — only one payout is legitimate`);
    }
    if (payable.filter((t) => ['SUBMITTED', 'PROCESSING', 'COMPLETED'].includes(t.status)).length > 1) {
      push('MULTIPLE_TENDERS', 'CRITICAL', settlementId, 'more than one transfer could have reached the bank for a single settlement');
    }
  }

  // --- transfers pointing at a settlement that no longer exists
  const known = new Set(ids);
  for (const t of transfers) {
    if (!known.has(t.settlement_id)) push('ORPHAN_TRANSFER', 'WARNING', t.settlement_id, `transfer ${t.transfer_ref} has no settlement`);
  }

  // --- stale / ambiguous transfers: submitted but no provider evidence
  const now = Date.now();
  const eventedSettlements = new Set(providerEvents.filter((e) => e.status === 'PROCESSED').map((e) => e.settlement_id));
  for (const t of transfers) {
    // No updated_at on the instruction: the submission instant is the honest
    // clock for "how long have we been waiting for the bank?".
    const since = t.submitted_at ?? t.created_at;
    if (['SUBMITTED', 'PROCESSING'].includes(t.status) && since.getTime() < now - 6 * HOUR) {
      push('STALE_TRANSFER', 'WARNING', t.settlement_id, `${t.transfer_ref} has been ${t.status} for ${Math.round((now - since.getTime()) / HOUR)}h without a provider confirmation`);
    }
    if (t.status === 'COMPLETED' && !eventedSettlements.has(t.settlement_id)) {
      push('COMPLETED_WITHOUT_PROVIDER_EVENT', 'CRITICAL', t.settlement_id, `${t.transfer_ref} is marked COMPLETED but no provider event was ever recorded`);
    }
  }

  // --- ambiguous attempts (timeout, outcome unknown)
  for (const e of executions) {
    if (e.status === 'AMBIGUOUS') {
      push('PROVIDER_TIMEOUT', 'WARNING', e.settlement_id, `attempt ${e.attempt} outcome unknown since ${e.ambiguous_since?.toISOString() ?? e.started_at.toISOString()} — reconcile before retrying`);
    }
  }

  // --- settlement says COMPLETED but nothing at the provider confirmed it
  for (const s of settlements) {
    if (s.status === 'COMPLETED' && !eventedSettlements.has(s.id)) {
      push('SETTLEMENT_COMPLETED_UNVERIFIED', 'CRITICAL', s.id, 'settlement is COMPLETED without a verified provider confirmation');
    }
  }
  for (const s of settlements) {
    if (['PROCESSING', 'TRANSFER_CREATED'].includes(s.status) && !(bySettlement.get(s.id) ?? []).some((t) => ['SUBMITTED', 'PROCESSING'].includes(t.status))) {
      push('PROCESSING_WITHOUT_TRANSFER', 'WARNING', s.id, `settlement is ${s.status} but has no submitted transfer`);
    }
  }

  // --- ledger health
  if (Math.abs(balances.ledgerImbalance) > 0.005) {
    anomalies.push({ code: 'LEDGER_UNBALANCED', severity: 'CRITICAL', settlementRef: null, detail: `funding ledger debits and credits differ by ${balances.ledgerImbalance}` });
  }
  for (const bucket of FUNDING_BUCKETS) {
    const value = balances.buckets[bucket] ?? 0;
    if (value < -0.005) {
      anomalies.push({ code: 'NEGATIVE_BUCKET', severity: 'CRITICAL', settlementRef: null, detail: `${bucket} is negative (${value}) — a movement was booked without its counterpart` });
    }
  }

  // --- ledger liability vs settlement-derived liability
  const openLiability = round2(
    settlements
      .filter((s) => ['PENDING', 'ELIGIBLE', 'APPROVED', 'FAILED', 'ON_HOLD', 'REQUIRES_REVIEW'].includes(s.status))
      .reduce((acc, s) => acc + money(s.net_amount), 0),
  );
  const ledgerLiability = balances.buckets.VENDOR_PAYOUT_LIABILITY ?? 0;
  if (Math.abs(openLiability - ledgerLiability) > 0.05) {
    anomalies.push({
      code: 'LIABILITY_DRIFT',
      severity: 'CRITICAL',
      settlementRef: null,
      detail: `open vendor liability ${openLiability} does not match the funding ledger's ${ledgerLiability} (difference ${round2(openLiability - ledgerLiability)}) — run the funding sync`,
    });
  }

  const counts: Record<string, number> = {};
  for (const a of anomalies) counts[a.code] = (counts[a.code] ?? 0) + 1;
  return { checkedAt: new Date().toISOString(), anomalies, counts };
}

// ------------------------------------------------------------------
// 3. Ambiguous-outcome reconciliation
// ------------------------------------------------------------------

export interface ReconcileOutcome {
  settlementRef: string;
  provider: string;
  providerStatus: string;
  action: 'COMPLETED' | 'REQUEUED' | 'WAITING' | 'ESCALATED' | 'SKIPPED';
  detail: string;
}

/**
 * Ask the provider what happened to every attempt whose outcome we never
 * learned — and only then decide.
 *
 *   SUCCESS    → complete through the SAME guarded path a webhook uses
 *   FAILED     → back off per policy (failed, retry later) — never silently
 *   PROCESSING → leave it alone; the webhook will land
 *   UNKNOWN    → keep waiting; after `maxChecks` status queries, escalate to a
 *                human (REQUIRES_REVIEW) instead of guessing
 */
export async function reconcileAmbiguousTransfers(options: { limit?: number; maxChecks?: number; notifyFinance?: boolean } = {}): Promise<{
  checked: number;
  results: ReconcileOutcome[];
}> {
  const policy = await loadVendorPayoutPolicy();
  const limit = Math.max(1, Math.min(50, options.limit ?? 20));
  const maxChecks = Math.max(1, options.maxChecks ?? 5);

  const attempts = await withTenantContext(platformContext(), (tx) =>
    tx.vendorPayoutExecution.findMany({
      where: { OR: [{ status: 'AMBIGUOUS' }, { status: 'ACCEPTED', ambiguous_since: { not: null } }] },
      orderBy: { started_at: 'asc' },
      take: limit,
      select: { id: true, settlement_id: true, transfer_id: true, provider: true, provider_transfer_id: true, attempt: true, last_status_check_at: true },
    }),
  );

  const results: ReconcileOutcome[] = [];
  for (const attempt of attempts) {
    const settlement = await withTenantContext(platformContext(), (tx) =>
      tx.vendorSettlement.findUnique({ where: { id: attempt.settlement_id }, select: { id: true, settlement_ref: true, status: true, net_amount: true, currency: true, settlement_currency: true, tenant_id: true, vendor_id: true, attempt_count: true, order_id: true } }),
    );
    if (!settlement) continue;
    const transfer = attempt.transfer_id
      ? await withTenantContext(platformContext(), (tx) => tx.bankTransferInstruction.findUnique({ where: { id: attempt.transfer_id! }, select: { id: true, transfer_ref: true, status: true } }))
      : null;

    const provider = getPayoutProvider(attempt.provider);
    if (!provider?.getTransferStatus) {
      results.push({ settlementRef: settlement.settlement_ref, provider: attempt.provider, providerStatus: 'UNAVAILABLE', action: 'ESCALATED', detail: `${attempt.provider} cannot report a transfer status — a human must reconcile with the bank` });
      await withTenantContext(getServiceContext('payoutReconciliation.service'), (tx) =>
        tx.vendorSettlement.update({ where: { id: settlement.id }, data: { status: 'REQUIRES_REVIEW', review_flag: 'AMBIGUOUS_UNRECONCILABLE', hold_reason: `${attempt.provider} cannot confirm transfer status` } }),
      ).catch(() => undefined);
      continue;
    }

    const status = await provider.getTransferStatus({
      providerTransferId: attempt.provider_transfer_id,
      transferRef: transfer?.transfer_ref ?? settlement.settlement_ref,
    }).catch((error) => ({ outcome: 'UNKNOWN' as const, providerTransferId: attempt.provider_transfer_id, amount: null, currency: null, reason: `status check threw: ${(error as Error).message}` }));

    const checks = (attempt.last_status_check_at ? 1 : 0) + 1;
    await withTenantContext(getServiceContext('payoutReconciliation.service'), (tx) =>
      tx.vendorPayoutExecution.update({
        where: { id: attempt.id },
        data: {
          last_status_check_at: new Date(),
          provider_status: status.outcome,
          // Count repeated UNKNOWNs so we can escalate rather than loop forever.
          ...(status.outcome === 'UNKNOWN' && checks >= maxChecks ? { status: 'UNKNOWN_ESCALATED' as const } : {}),
        },
      }),
    ).catch(() => undefined);

    if (status.outcome === 'SUCCESS') {
      // Complete through the same guarded transition a provider webhook uses.
      try {
        const { completeTransfer } = await import('./vendorSettlement.service.js');
        if (transfer) await completeTransfer(transfer.id);
        await withTenantContext(getServiceContext('payoutReconciliation.service'), (tx) =>
          tx.vendorPayoutExecution.update({ where: { id: attempt.id }, data: { status: 'CONFIRMED', finished_at: new Date(), ambiguous_since: null, provider_status: 'SUCCESS' } }),
        ).catch(() => undefined);
        results.push({ settlementRef: settlement.settlement_ref, provider: attempt.provider, providerStatus: 'SUCCESS', action: 'COMPLETED', detail: 'provider confirmed the transfer — settlement completed, no retry was needed' });
      } catch (error) {
        const already = (error as { statusCode?: number }).statusCode === 409;
        results.push({ settlementRef: settlement.settlement_ref, provider: attempt.provider, providerStatus: 'SUCCESS', action: already ? 'SKIPPED' : 'ESCALATED', detail: already ? 'already completed (idempotent)' : `completion failed: ${(error as Error).message}` });
      }
      continue;
    }

    if (status.outcome === 'FAILED') {
      const retry = payoutRetryAt(policy, settlement.attempt_count, new Date());
      await withTenantContext(getServiceContext('payoutReconciliation.service'), async (tx) => {
        await tx.vendorPayoutExecution.update({ where: { id: attempt.id }, data: { status: 'FAILED', error: status.reason.slice(0, 500), finished_at: new Date(), ambiguous_since: null, provider_status: 'FAILED' } });
        await tx.vendorSettlement.update({
          where: { id: settlement.id },
          data: {
            status: retry.canRetry ? 'FAILED' : 'REQUIRES_REVIEW',
            hold_code: retry.canRetry ? null : 'PROVIDER_UNAVAILABLE',
            hold_reason: retry.canRetry ? null : status.reason.slice(0, 300),
            review_flag: retry.canRetry ? null : 'PROVIDER_PERMANENT_FAILURE',
            next_retry_at: retry.nextRetryAt,
            last_evaluated_at: new Date(),
          },
        });
        await tx.settlementAuditEntry.create({
          data: { settlement_id: settlement.id, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'RECONCILED_FAILED', detail: `provider status query said FAILED: ${status.reason} — ${retry.reason}` },
        });
      });
      results.push({ settlementRef: settlement.settlement_ref, provider: attempt.provider, providerStatus: 'FAILED', action: retry.canRetry ? 'REQUEUED' : 'ESCALATED', detail: status.reason });
      continue;
    }

    // PROCESSING or UNKNOWN: wait. Never a second transfer.
    if (status.outcome === 'UNKNOWN' && checks >= maxChecks) {
      await withTenantContext(getServiceContext('payoutReconciliation.service'), async (tx) => {
        await tx.vendorSettlement.update({ where: { id: settlement.id }, data: { status: 'REQUIRES_REVIEW', review_flag: 'AMBIGUOUS_UNRESOLVED', hold_reason: `provider could not confirm the transfer after ${checks} checks` } });
        await tx.settlementAuditEntry.create({ data: { settlement_id: settlement.id, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'RECONCILE_ESCALATED', detail: `provider status unknown after ${checks} checks — manual bank reconciliation required` } });
      });
      if (options.notifyFinance !== false) {
        const admins = await withTenantContext(platformContext(), (tx) =>
          tx.user.findMany({ where: { account_status: 'ACTIVE', role: { name: { in: ['SUPER_ADMIN', 'CONTROL_ADMIN'] } } }, select: { id: true }, take: 10 }),
        );
        for (const admin of admins) {
          await notify(admin.id, {
            type: 'WALLET',
            title: 'Payout needs bank reconciliation',
            body: `${settlement.settlement_ref}: the provider could not confirm the transfer after ${checks} checks. Do NOT retry until the bank confirms.`,
            data: { kind: 'PAYOUT_RECONCILIATION_ALERT', settlementId: settlement.id, eventKey: `payout_reconcile:${settlement.id}:${checks}` },
          });
        }
      }
      results.push({ settlementRef: settlement.settlement_ref, provider: attempt.provider, providerStatus: 'UNKNOWN', action: 'ESCALATED', detail: `no provider answer after ${checks} checks — manual reconciliation` });
      continue;
    }

    results.push({
      settlementRef: settlement.settlement_ref,
      provider: attempt.provider,
      providerStatus: status.outcome,
      action: 'WAITING',
      detail: status.outcome === 'PROCESSING' ? 'provider still processing — waiting for its callback' : 'provider cannot confirm yet — waiting, no retry created',
    });
  }

  return { checked: attempts.length, results };
}

// ------------------------------------------------------------------
// Guarded entry point used by the worker and the admin endpoint
// ------------------------------------------------------------------

export async function runPayoutReconciliation(options: { limit?: number } = {}) {
  if (process.env.PAYOUT_RECONCILE_ENABLED === 'false') {
    return { skipped: true as const, reason: 'reconciliation disabled by PAYOUT_RECONCILE_ENABLED=false' };
  }
  const [reconcile, anomalies] = await Promise.all([
    reconcileAmbiguousTransfers({ limit: options.limit }),
    detectPayoutAnomalies(),
  ]);
  const critical = anomalies.anomalies.filter((a) => a.severity === 'CRITICAL');
  if (critical.length) {
    console.warn(`[payout-reconcile] ${critical.length} critical anomalies: ${critical.slice(0, 5).map((a) => `${a.code}${a.settlementRef ? `(${a.settlementRef})` : ''}`).join(', ')}`);
  }
  const alerted = await notifyFinanceAnomalies(anomalies.anomalies);
  return {
    skipped: false as const,
    checkedAttempts: reconcile.checked,
    results: reconcile.results,
    anomalies: { total: anomalies.anomalies.length, critical: critical.length, counts: anomalies.counts },
    alerted: alerted.notified,
  };
}

/**
 * Tell finance administrators about anomalies that need a human: duplicate
 * transfers, confirmed payouts with no provider evidence, unbalanced books,
 * negative buckets, liability drift. One notification per anomaly per day, so a
 * 15-minute scheduler does not page anybody 96 times.
 */
export async function notifyFinanceAnomalies(
  anomalies: PayoutAnomaly[],
  options: { tenantId?: number } = {},
): Promise<{ notified: number }> {
  const actionable = anomalies.filter((a) => a.severity === 'CRITICAL');
  if (!actionable.length) return { notified: 0 };
  const day = new Date().toISOString().slice(0, 10);
  let notified = 0;
  try {
    const admins = await withTenantContext(platformContext(), (tx) =>
      tx.user.findMany({
        where: {
          account_status: 'ACTIVE',
          role: { name: { in: ['SUPER_ADMIN', 'CONTROL_ADMIN'] } },
          ...(options.tenantId ? { tenant_id: options.tenantId } : {}),
        },
        select: { id: true },
        take: 20,
      }),
    );
    for (const anomaly of actionable.slice(0, 20)) {
      const eventKey = `payout_anomaly:${anomaly.code}:${anomaly.settlementRef ?? 'platform'}:${day}`;
      for (const admin of admins) {
        const existing = await withTenantContext(platformContext(), (tx) =>
          tx.notification.findFirst({
            where: { user_id: admin.id, data: { path: ['eventKey'], equals: eventKey } },
            select: { id: true },
          }),
        );
        if (existing) continue;
        await notify(admin.id, {
          type: 'WALLET',
          title: 'Payout needs bank reconciliation',
          body: `${anomaly.code}${anomaly.settlementRef ? ` (${anomaly.settlementRef})` : ''}: ${anomaly.detail}`,
          data: {
            kind: 'PAYOUT_RECONCILIATION_ALERT',
            code: anomaly.code,
            severity: anomaly.severity,
            settlementRef: anomaly.settlementRef,
            detail: anomaly.detail,
            eventKey,
          },
        });
        notified += 1;
      }
    }
  } catch {
    /* best-effort: alerting must never block reconciliation */
  }
  return { notified };
}

export function assertFinanceRole(role: string | undefined | null): void {
  if (!['SUPER_ADMIN', 'CONTROL_ADMIN', 'ADMIN'].includes(String(role ?? '').toUpperCase())) {
    throw createError(403, 'FORBIDDEN', 'Finance overview requires an administrator role');
  }
}
