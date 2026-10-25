// ============================================================
// WMPC — automatic vendor payout sweep worker (Session 38)
//
// Durable by construction: the queue is the PostgreSQL tables themselves
// (`vendor_settlements` + `vendor_settlement_triggers` + `vendor_payout_executions`).
// This scheduler only *pokes* the engine; it holds no state, and if the process
// dies mid-sweep every claim it made is either committed with a unique
// idempotency key or rolled back. A restarted process (or a second replica)
// therefore resumes exactly where the first stopped, without a second payout:
//   • `vendor_settlements.settlement_key` — one settlement per order
//   • `bank_transfer_instructions.idempotency_key` — one transfer per settlement
//   • `vendor_payout_executions.idempotency_key` — one provider call per attempt
//   • `payout_provider_events (provider, provider_event_id)` — one handling per webhook
//
// No browser, no Redis requirement: the sweep runs from the API process when
// PROCESS_ROLE=all, or from the dedicated worker process when PROCESS_ROLE=worker.
// ============================================================

import { loadVendorPayoutPolicy } from '../services/payoutPolicy.service.js';
import { runVendorPayoutSweep, type PayoutSweepSummary } from '../services/vendorPayout.service.js';
import { runPayoutReconciliation } from '../services/payoutReconciliation.service.js';

let running = false;
let reconciling = false;
let timer: NodeJS.Timeout | null = null;
let reconcileTimer: NodeJS.Timeout | null = null;
let lastSummary: PayoutSweepSummary | null = null;
let lastReconcile: Awaited<ReturnType<typeof runPayoutReconciliation>> | null = null;

export function lastVendorPayoutSweep(): PayoutSweepSummary | null {
  return lastSummary;
}

/** One sweep. Safe to call concurrently: the engine's claims are conditional. */
export async function runVendorPayoutJob(): Promise<PayoutSweepSummary> {
  const summary = await runVendorPayoutSweep();
  lastSummary = summary;
  if (summary.submitted || summary.failed || summary.errors.length) {
    console.log(
      `[VendorPayoutJob] submitted=${summary.submitted} failed=${summary.failed} waiting=${summary.waiting} review=${summary.review} ` +
        `triggers=${summary.triggersRecorded} holds=${summary.holdsApplied}/${summary.holdsCleared} errors=${summary.errors.length} in ${summary.durationMs}ms`,
    );
  }
  return summary;
}

export function lastPayoutReconciliation() {
  return lastReconcile;
}

/**
 * One reconciliation pass: ask the provider about every attempt whose outcome
 * was never learned, then scan for anomalies. Never creates a second transfer —
 * a SUCCESS completes through the guarded webhook path, FAILED re-queues per
 * policy, UNKNOWN keeps waiting.
 */
export async function runVendorPayoutReconcileJob() {
  const result = await runPayoutReconciliation();
  lastReconcile = result;
  if (!result.skipped && (result.checkedAttempts || result.anomalies.critical)) {
    console.log(
      `[VendorPayoutJob] reconciled=${result.checkedAttempts} critical=${result.anomalies.critical} alerted=${result.alerted}`,
    );
  }
  return result;
}

export function startVendorPayoutWorker(intervalMs?: number): void {
  if (timer) return; // already scheduled
  const configured = Number(process.env.VENDOR_PAYOUT_SWEEP_INTERVAL_MS ?? 0);
  const period = Math.max(10_000, intervalMs ?? (configured || 60_000));
  console.log(`[VendorPayoutJob] Scheduler started (every ${Math.round(period / 1000)}s)`);

  const tick = async () => {
    if (running) return; // single in-process sweep at a time
    running = true;
    try {
      // The policy decides whether the engine runs at all (Super Admin
      // enable/disable + mode). A disabled engine performs no work.
      const policy = await loadVendorPayoutPolicy();
      if (!policy.enabled || policy.mode === 'OFF') return;
      await runVendorPayoutJob();
    } catch (error) {
      console.error('[VendorPayoutJob] Tick failed:', (error as Error).message);
    } finally {
      running = false;
    }
  };

  timer = setInterval(() => void tick(), period);
  timer.unref();
  // First sweep shortly after boot so a restart catches up immediately.
  setTimeout(() => void tick(), 15_000).unref();

  // Reconciliation is a separate, slower loop: it talks to the provider, so it
  // must not run as often as the sweep. `PAYOUT_RECONCILE_ENABLED=false`
  // disables it entirely.
  if (reconcileTimer) return;
  const reconcileEvery = Math.max(60_000, Number(process.env.PAYOUT_RECONCILE_INTERVAL_MS ?? 0) || 15 * 60_000);
  const reconcileTick = async () => {
    if (reconciling) return;
    reconciling = true;
    try {
      const policy = await loadVendorPayoutPolicy();
      if (!policy.enabled || policy.mode === 'OFF') return;
      await runVendorPayoutReconcileJob();
    } catch (error) {
      console.error('[VendorPayoutJob] Reconciliation failed:', (error as Error).message);
    } finally {
      reconciling = false;
    }
  };
  console.log(`[VendorPayoutJob] Reconciliation scheduler started (every ${Math.round(reconcileEvery / 1000)}s)`);
  reconcileTimer = setInterval(() => void reconcileTick(), reconcileEvery);
  reconcileTimer.unref();
  setTimeout(() => void reconcileTick(), 45_000).unref();
}

export function stopVendorPayoutWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (reconcileTimer) {
    clearInterval(reconcileTimer);
    reconcileTimer = null;
  }
}
