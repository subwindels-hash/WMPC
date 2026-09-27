// ============================================================
// WMPC — Business / financial observability metrics.
//
// Phase 5 shipped a complete TECHNICAL observability stack: API latency,
// error rate, heap, worker liveness, queue depth, PostgreSQL, Redis, disk.
// Every one of those can be green while the business is broken. None of
// them fire when payments start failing, settlements stop moving, refunds
// age past their promise, or a Nigerian provider silently degrades.
//
// For a platform that moves money, "the API is up" is not health. These
// gauges close that gap so Alertmanager can page on commercial failure,
// not just infrastructure failure.
//
// Three non-negotiable properties:
//
//  1. A scrape must never take the metrics endpoint down. Collection is
//     bounded by a timeout and every failure degrades to the last known
//     snapshot plus an explicit error counter.
//  2. Silence must never look healthy. `wmpc_business_metrics_stale` and
//     `wmpc_business_metrics_age_seconds` are exported ALWAYS — including
//     when collection has never succeeded — so a dead collector is a
//     firing alert rather than a flat, reassuring line.
//  3. Reads are cached. Prometheus scrapes every 15s; these are aggregate
//     queries over financial tables and must not run per-scrape.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Payment window used for the failure-rate gauge. */
export const PAYMENT_WINDOW_MINUTES = 15;
/** A settlement still unpaid after this long is "stuck", not "in flight". */
export const SETTLEMENT_STUCK_MINUTES = 60;
/** Refund requests are measured against the customer-facing promise. */
export const REFUND_AGING_HOURS = 24;
/** A paid order with no fulfilment movement after this long needs a human. */
export const FULFILMENT_AGING_HOURS = 48;

const CACHE_TTL_MS = 30_000;
const COLLECTION_TIMEOUT_MS = 5_000;

export interface ProviderHealthGauge {
  provider: string;
  successRate: number;
  availability: number;
}

export interface BusinessMetricsSnapshot {
  collectedAtMs: number;
  payments: {
    windowMinutes: number;
    succeeded: number;
    failed: number;
    pending: number;
    failureRatePct: number;
  };
  settlements: {
    stuck: number;
    failed: number;
    onHold: number;
    oldestUnpaidAgeSeconds: number;
  };
  refunds: {
    pending: number;
    agedBeyondPromise: number;
    oldestPendingAgeSeconds: number;
  };
  orders: {
    awaitingFulfilment: number;
    agedBeyondPromise: number;
  };
  providers: ProviderHealthGauge[];
  alerts: {
    activeBySeverity: Record<string, number>;
  };
  support: {
    openTickets: number;
  };
}

interface CacheState {
  snapshot: BusinessMetricsSnapshot | null;
  collecting: Promise<BusinessMetricsSnapshot> | null;
  errors: number;
  lastError: string | null;
}

const state: CacheState = { snapshot: null, collecting: null, errors: 0, lastError: null };

/** Test seam: resets the module cache. */
export function resetBusinessMetricsCache(): void {
  state.snapshot = null;
  state.collecting = null;
  state.errors = 0;
  state.lastError = null;
}

function ratePct(succeeded: number, failed: number): number {
  const settled = succeeded + failed;
  // No settled payments is not a 0% failure rate and not a 100% one. It is
  // an absence of evidence, reported as 0 and guarded by a volume threshold
  // in the alert rule so a quiet night cannot page anyone.
  if (settled === 0) return 0;
  return Math.round((failed / settled) * 10_000) / 100;
}

function ageSeconds(from: Date | null | undefined, now: number): number {
  if (!from) return 0;
  return Math.max(0, Math.round((now - new Date(from).getTime()) / 1000));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs)),
  ]);
}

/**
 * Aggregate the financial and operational state of the platform.
 *
 * Runs under an explicit platform-observability service identity: these are
 * cross-tenant operational totals, so RLS must not silently hide rows and
 * make a platform-wide outage look like zero problems.
 */
export async function collectBusinessMetrics(now = Date.now()): Promise<BusinessMetricsSnapshot> {
  const paymentsSince = new Date(now - PAYMENT_WINDOW_MINUTES * 60_000);
  const settlementStuckBefore = new Date(now - SETTLEMENT_STUCK_MINUTES * 60_000);
  const refundAgedBefore = new Date(now - REFUND_AGING_HOURS * 3_600_000);
  const fulfilmentAgedBefore = new Date(now - FULFILMENT_AGING_HOURS * 3_600_000);

  return withTenantContext(getServiceContext('observability.business-metrics'), async (db) => {
    const [
      paymentGroups,
      stuckSettlements,
      failedSettlements,
      onHoldSettlements,
      oldestUnpaidSettlement,
      pendingRefunds,
      agedRefunds,
      oldestPendingRefund,
      awaitingFulfilment,
      agedFulfilment,
      providerRows,
      alertGroups,
      openTickets,
    ] = await Promise.all([
      db.paymentTransaction.groupBy({
        by: ['status'],
        where: { created_at: { gte: paymentsSince } },
        _count: { _all: true },
      }),
      db.vendorSettlement.count({
        where: { status: { in: ['PENDING', 'ELIGIBLE', 'APPROVED', 'TRANSFER_CREATED', 'PROCESSING'] }, created_at: { lt: settlementStuckBefore } },
      }),
      db.vendorSettlement.count({ where: { status: { in: ['FAILED', 'REVERSED'] } } }),
      db.vendorSettlement.count({ where: { status: { in: ['ON_HOLD', 'REQUIRES_REVIEW'] } } }),
      db.vendorSettlement.findFirst({
        where: { status: { in: ['PENDING', 'ELIGIBLE', 'APPROVED', 'TRANSFER_CREATED', 'PROCESSING'] } },
        orderBy: { created_at: 'asc' },
        select: { created_at: true },
      }),
      db.refund.count({ where: { status: 'PENDING' } }),
      db.refund.count({ where: { status: 'PENDING', created_at: { lt: refundAgedBefore } } }),
      db.refund.findFirst({ where: { status: 'PENDING' }, orderBy: { created_at: 'asc' }, select: { created_at: true } }),
      db.order.count({ where: { status: { in: ['PAID', 'PROCESSING'] } } }),
      db.order.count({ where: { status: { in: ['PAID', 'PROCESSING'] }, created_at: { lt: fulfilmentAgedBefore } } }),
      db.providerHealthMetric.findMany({
        orderBy: { created_at: 'desc' },
        take: 200,
        select: { provider: true, success_rate: true, availability: true, created_at: true },
      }),
      db.operationalAlert.groupBy({ by: ['severity'], where: { status: 'ACTIVE' }, _count: { _all: true } }),
      db.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);

    const paymentCount = (status: string): number =>
      paymentGroups.filter((row) => String(row.status) === status).reduce((sum, row) => sum + row._count._all, 0);

    const succeeded = paymentCount('SUCCESS') + paymentCount('COMPLETED');
    const failed = paymentCount('FAILED') + paymentCount('ABANDONED');
    const pending = paymentGroups.reduce((sum, row) => sum + row._count._all, 0) - succeeded - failed;

    // Latest health row per provider. The table is append-only per period,
    // so the most recent row for each provider is the current reading.
    const latestByProvider = new Map<string, ProviderHealthGauge>();
    for (const row of providerRows) {
      if (latestByProvider.has(row.provider)) continue;
      latestByProvider.set(row.provider, {
        provider: row.provider,
        successRate: Number(row.success_rate),
        availability: Number(row.availability),
      });
    }

    const activeBySeverity: Record<string, number> = {};
    for (const row of alertGroups) activeBySeverity[String(row.severity)] = row._count._all;

    return {
      collectedAtMs: now,
      payments: {
        windowMinutes: PAYMENT_WINDOW_MINUTES,
        succeeded,
        failed,
        pending: Math.max(0, pending),
        failureRatePct: ratePct(succeeded, failed),
      },
      settlements: {
        stuck: stuckSettlements,
        failed: failedSettlements,
        onHold: onHoldSettlements,
        oldestUnpaidAgeSeconds: ageSeconds(oldestUnpaidSettlement?.created_at, now),
      },
      refunds: {
        pending: pendingRefunds,
        agedBeyondPromise: agedRefunds,
        oldestPendingAgeSeconds: ageSeconds(oldestPendingRefund?.created_at, now),
      },
      orders: {
        awaitingFulfilment,
        agedBeyondPromise: agedFulfilment,
      },
      providers: [...latestByProvider.values()].sort((a, b) => a.provider.localeCompare(b.provider)),
      alerts: { activeBySeverity },
      support: { openTickets },
    } satisfies BusinessMetricsSnapshot;
  });
}

/**
 * Cached accessor. Concurrent scrapes share one in-flight collection, and a
 * failed collection returns the previous snapshot rather than nothing — the
 * staleness gauges make the degradation visible instead of hiding it.
 */
export async function getBusinessMetricsSnapshot(
  now = Date.now(),
  collector: (now: number) => Promise<BusinessMetricsSnapshot> = collectBusinessMetrics,
): Promise<{ snapshot: BusinessMetricsSnapshot | null; errors: number; lastError: string | null }> {
  const fresh = state.snapshot && now - state.snapshot.collectedAtMs < CACHE_TTL_MS;
  if (fresh) return { snapshot: state.snapshot, errors: state.errors, lastError: state.lastError };

  if (!state.collecting) {
    state.collecting = withTimeout(collector(now), COLLECTION_TIMEOUT_MS, 'business metrics collection')
      .then((snapshot) => {
        state.snapshot = snapshot;
        state.lastError = null;
        return snapshot;
      })
      .finally(() => { state.collecting = null; });
  }

  try {
    await state.collecting;
  } catch (error) {
    state.errors += 1;
    state.lastError = error instanceof Error ? error.message : String(error);
  }
  return { snapshot: state.snapshot, errors: state.errors, lastError: state.lastError };
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '');
}

/**
 * Prometheus exposition for the business snapshot. PURE — no I/O, so the
 * exact output is unit-testable.
 *
 * When `snapshot` is null (collection has never succeeded) the function
 * still emits the staleness and error metrics. That is the whole point:
 * a monitoring system that emits nothing when it is broken teaches
 * operators that an empty graph means "fine".
 */
export function renderBusinessMetrics(
  snapshot: BusinessMetricsSnapshot | null,
  options: { now?: number; errors?: number; stalenessThresholdMs?: number } = {},
): string {
  const now = options.now ?? Date.now();
  const errors = options.errors ?? 0;
  const stalenessThresholdMs = options.stalenessThresholdMs ?? CACHE_TTL_MS * 4;
  const ageSec = snapshot ? Math.max(0, Math.round((now - snapshot.collectedAtMs) / 1000)) : -1;
  const stale = !snapshot || now - snapshot.collectedAtMs > stalenessThresholdMs;

  const lines: string[] = [
    '# HELP wmpc_business_metrics_age_seconds Age of the business metrics snapshot (-1 when never collected).',
    '# TYPE wmpc_business_metrics_age_seconds gauge',
    `wmpc_business_metrics_age_seconds ${ageSec}`,
    '# HELP wmpc_business_metrics_stale Whether business metrics are stale or missing (1 = yes).',
    '# TYPE wmpc_business_metrics_stale gauge',
    `wmpc_business_metrics_stale ${stale ? 1 : 0}`,
    '# HELP wmpc_business_metrics_collection_errors_total Failed business metric collections since start.',
    '# TYPE wmpc_business_metrics_collection_errors_total counter',
    `wmpc_business_metrics_collection_errors_total ${errors}`,
  ];

  if (!snapshot) return `${lines.join('\n')}\n`;

  lines.push(
    '# HELP wmpc_payments_total Payment transactions in the recent window by outcome.',
    '# TYPE wmpc_payments_total gauge',
    `wmpc_payments_total{outcome="succeeded"} ${snapshot.payments.succeeded}`,
    `wmpc_payments_total{outcome="failed"} ${snapshot.payments.failed}`,
    `wmpc_payments_total{outcome="pending"} ${snapshot.payments.pending}`,
    '# HELP wmpc_payment_failure_rate Payment failure percentage over the recent window (0-100).',
    '# TYPE wmpc_payment_failure_rate gauge',
    `wmpc_payment_failure_rate ${snapshot.payments.failureRatePct}`,
    '# HELP wmpc_payment_window_minutes Width of the payment measurement window.',
    '# TYPE wmpc_payment_window_minutes gauge',
    `wmpc_payment_window_minutes ${snapshot.payments.windowMinutes}`,

    '# HELP wmpc_settlements_stuck Settlements unpaid beyond the stuck threshold.',
    '# TYPE wmpc_settlements_stuck gauge',
    `wmpc_settlements_stuck ${snapshot.settlements.stuck}`,
    '# HELP wmpc_settlements_by_state Settlements requiring operator attention.',
    '# TYPE wmpc_settlements_by_state gauge',
    `wmpc_settlements_by_state{state="failed"} ${snapshot.settlements.failed}`,
    `wmpc_settlements_by_state{state="on_hold"} ${snapshot.settlements.onHold}`,
    '# HELP wmpc_settlement_oldest_unpaid_age_seconds Age of the oldest unpaid settlement.',
    '# TYPE wmpc_settlement_oldest_unpaid_age_seconds gauge',
    `wmpc_settlement_oldest_unpaid_age_seconds ${snapshot.settlements.oldestUnpaidAgeSeconds}`,

    '# HELP wmpc_refunds_pending Refund requests awaiting processing.',
    '# TYPE wmpc_refunds_pending gauge',
    `wmpc_refunds_pending ${snapshot.refunds.pending}`,
    '# HELP wmpc_refunds_aged Refund requests older than the customer promise.',
    '# TYPE wmpc_refunds_aged gauge',
    `wmpc_refunds_aged ${snapshot.refunds.agedBeyondPromise}`,
    '# HELP wmpc_refund_oldest_pending_age_seconds Age of the oldest pending refund.',
    '# TYPE wmpc_refund_oldest_pending_age_seconds gauge',
    `wmpc_refund_oldest_pending_age_seconds ${snapshot.refunds.oldestPendingAgeSeconds}`,

    '# HELP wmpc_orders_awaiting_fulfilment Paid orders not yet shipped.',
    '# TYPE wmpc_orders_awaiting_fulfilment gauge',
    `wmpc_orders_awaiting_fulfilment ${snapshot.orders.awaitingFulfilment}`,
    '# HELP wmpc_orders_fulfilment_aged Paid orders past the fulfilment promise.',
    '# TYPE wmpc_orders_fulfilment_aged gauge',
    `wmpc_orders_fulfilment_aged ${snapshot.orders.agedBeyondPromise}`,

    '# HELP wmpc_support_tickets_open Open or in-progress support tickets.',
    '# TYPE wmpc_support_tickets_open gauge',
    `wmpc_support_tickets_open ${snapshot.support.openTickets}`,
  );

  lines.push(
    '# HELP wmpc_provider_success_rate Latest recorded provider success rate (0-100).',
    '# TYPE wmpc_provider_success_rate gauge',
  );
  for (const provider of snapshot.providers) {
    lines.push(`wmpc_provider_success_rate{provider="${escapeLabel(provider.provider)}"} ${provider.successRate}`);
  }
  lines.push(
    '# HELP wmpc_provider_availability Latest recorded provider availability (0-100).',
    '# TYPE wmpc_provider_availability gauge',
  );
  for (const provider of snapshot.providers) {
    lines.push(`wmpc_provider_availability{provider="${escapeLabel(provider.provider)}"} ${provider.availability}`);
  }

  lines.push(
    '# HELP wmpc_operational_alerts_active Active operational alerts by severity.',
    '# TYPE wmpc_operational_alerts_active gauge',
  );
  const severities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
  for (const severity of severities) {
    lines.push(`wmpc_operational_alerts_active{severity="${severity}"} ${snapshot.alerts.activeBySeverity[severity] ?? 0}`);
  }

  return `${lines.join('\n')}\n`;
}

/** Scrape-facing entrypoint: never throws, always returns exposition text. */
export async function businessMetricsText(now = Date.now()): Promise<string> {
  try {
    const { snapshot, errors } = await getBusinessMetricsSnapshot(now);
    return renderBusinessMetrics(snapshot, { now, errors });
  } catch (error) {
    // Defence in depth: getBusinessMetricsSnapshot already swallows collection
    // failures, so reaching here means something unexpected broke. The scrape
    // must still succeed and must still say that it is blind.
    state.errors += 1;
    state.lastError = error instanceof Error ? error.message : String(error);
    return renderBusinessMetrics(null, { now, errors: state.errors });
  }
}
