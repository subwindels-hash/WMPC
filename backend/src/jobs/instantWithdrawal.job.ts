// ============================================================
// WMPC — instant withdrawal worker (Session 39)
//
// The "instant" promise is a *provider* promise. WMPC can guarantee that a
// verified, eligible request is submitted automatically within its configured
// target; it cannot guarantee that a bank confirms within a minute. This worker
// therefore does three things, and deliberately nothing else:
//
//   1. repair any payout-funding booking that failed after a commit,
//   2. ask the provider about transfers whose outcome was never learned
//      (PROCESSING rows) — never re-submit, because a second transfer would be
//      a duplicate payout,
//   3. submit queued (PENDING, not risk-held) withdrawals automatically.
//
// Durable by construction: PostgreSQL is the queue. Every claim is either
// committed with a unique idempotency key (`wallet_withdrawals.idempotency_key`,
// `.reference`) or rolled back, so a restart or a second replica resumes without
// paying twice. Redis is not required for correctness.
//
// Disabled unless `WMPC_WITHDRAWAL_WORKER_ENABLED=true`, and inert unless the
// instant-withdrawal release gate and policy both allow withdrawals.
// ============================================================

import { loadGiftCardPolicy, getInstantWithdrawalReleaseGate } from '../services/giftCardTrading/giftCardPolicy.service.js';
import { processPendingWithdrawals, type WithdrawalWorkerSummary } from '../services/giftCardTrading/withdrawal.service.js';

let running = false;
let timer: NodeJS.Timeout | null = null;
let lastSummary: WithdrawalWorkerSummary | null = null;

export function lastInstantWithdrawalRun(): WithdrawalWorkerSummary | null {
  return lastSummary;
}

export function withdrawalWorkerEnabled(): boolean {
  return process.env.WMPC_WITHDRAWAL_WORKER_ENABLED === 'true';
}

/** One pass. Safe to call concurrently: every claim is conditional. */
export async function runInstantWithdrawalJob(): Promise<WithdrawalWorkerSummary> {
  const summary = await processPendingWithdrawals({
    limit: Number(process.env.WMPC_WITHDRAWAL_WORKER_BATCH ?? 0) || 25,
    pollAfterSeconds: Number(process.env.WMPC_WITHDRAWAL_POLL_SECONDS ?? 0) || 60,
  });
  lastSummary = summary;
  if (summary.dispatched || summary.polled || summary.fundingRepaired || summary.errors.length) {
    console.log(
      `[InstantWithdrawalJob] dispatched=${summary.dispatched} polled=${summary.polled} completed=${summary.completed} ` +
        `failed=${summary.failed} blockedFunding=${summary.blockedFunding} fundingRepaired=${summary.fundingRepaired} errors=${summary.errors.length}`,
    );
  }
  return summary;
}

export function startInstantWithdrawalWorker(intervalMs?: number): void {
  if (timer || !withdrawalWorkerEnabled()) return;
  const configured = Number(process.env.WMPC_WITHDRAWAL_WORKER_INTERVAL_MS ?? 0);
  // 30s floor: the initiation target is 60s, so a slower tick would already
  // miss it; a faster one just burns provider rate limit for no benefit.
  const period = Math.max(30_000, intervalMs ?? (configured || 45_000));
  console.log(`[InstantWithdrawalJob] Scheduler started (every ${Math.round(period / 1000)}s)`);

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      // Two independent switches: the deployment release gate, then the policy.
      if (!getInstantWithdrawalReleaseGate().enabled) return;
      const policy = await loadGiftCardPolicy();
      if (!policy.instant_withdrawals_enabled) return;
      await runInstantWithdrawalJob();
    } catch (error) {
      console.error('[InstantWithdrawalJob] Tick failed:', (error as Error).message);
    } finally {
      running = false;
    }
  };

  timer = setInterval(() => void tick(), period);
  timer.unref();
  setTimeout(() => void tick(), 10_000).unref();
}

export function stopInstantWithdrawalWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
