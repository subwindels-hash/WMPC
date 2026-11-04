import { Worker, Job } from 'bullmq';
import { QUEUES } from '../queue/queueNames.js';
import { getRedisConnection } from '../queue/queueConnection.js';
import type { SubscriptionRenewalJobPayload } from '../queue/queueTypes.js';
import { renewSubscription, scheduleRenewal } from '../services/subscription.service.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { redactError } from '../utils/redact.js';

// ---- Step 11 — Recurring billing sweep ----
// Runs on an interval: finds subscriptions whose next_billing_date has passed,
// attempts renewal (wallet charge). Failures → PAST_DUE + retried daily;
// subscriptions stay PAST_DUE for a 7-day grace period, then are cancelled.
//
// FORCE-RLS phase 5a (2026-08-12): jobs have NO request ALS context.
//  • The due-subscription discovery read runs under a platform context
//    (platformRole 'SUPER_ADMIN' GUC) — the sweep spans ALL tenants and
//    must stay correct after per-domain FORCE flips.
//  • Per-subscription work runs under THAT subscription's tenant GUC so
//    renewSubscription's internal wallet/ledger writes satisfy WITH CHECK
//    (nested withTenantContext reuses the tx + ALS context).
//  • `scheduleRenewal` (Redis enqueue) is never called inside a PG tx.

const GRACE_PERIOD_DAYS = 7;

export async function processDueRenewals(): Promise<{ processed: number; renewed: number }> {
  const now = new Date();
  // Cross-tenant discovery read under the platform context (see header).
  const due = await withTenantContext(
    getServiceContext('job.subscriptionRenewal', { platformRole: 'SUPER_ADMIN' }),
    async (dbtx) =>
      dbtx.userSubscription.findMany({
        where: {
          status: { in: ['ACTIVE', 'PAST_DUE'] },
          next_billing_date: { lte: now },
        },
      }),
  );

  let renewed = 0;
  for (const sub of due) {
    if (sub.status === 'PAST_DUE') {
      const pastDueSince = sub.next_billing_date ?? sub.current_period_end;
      const graceEnd = new Date(pastDueSince);
      graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS);
      if (now > graceEnd) {
        await withTenantContext(
          getServiceContext('job.subscriptionRenewal', { tenantId: sub.tenant_id ?? null }),
          async (dbtx) => {
            const prisma = dbtx;
            await prisma.userSubscription.update({
              where: { id: sub.id },
              data: { status: 'CANCELLED' },
            });
          },
        );
        continue;
      }
      // Still in grace: reschedule one day out (queue-only — no PG tx)
      await scheduleRenewal(sub.id, 24 * 60 * 60 * 1000);
      continue;
    }

    // Renewal runs under the subscription's own tenant GUC (its internal
    // wallet charge + ledger writes are tenant-checked post-FORCE).
    const result = await withTenantContext(
      getServiceContext('job.subscriptionRenewal', { tenantId: sub.tenant_id ?? null }),
      async () => renewSubscription(sub.id),
    );
    if (result.renewed) renewed += 1;
    else if (result.reason === 'insufficient_balance' || result.reason === 'charge_failed') {
      // Retry tomorrow (exponential-ish backoff via daily cadence)
      await scheduleRenewal(sub.id, 24 * 60 * 60 * 1000);
    }
  }

  return { processed: due.length, renewed };
}

export function startSubscriptionWorker(): Worker<SubscriptionRenewalJobPayload> {
  const worker = new Worker<SubscriptionRenewalJobPayload>(
    QUEUES.subscriptions,
    async (job: Job<SubscriptionRenewalJobPayload>) => {
      // Payload carries no tenant: resolve the row (platform-scoped read),
      // then run the renewal under the subscription's own tenant GUC.
      const sub = await withTenantContext(
        getServiceContext('job.subscriptionRenewal', { platformRole: 'SUPER_ADMIN' }),
        async (dbtx) =>
          dbtx.userSubscription.findUnique({
            where: { id: job.data.userSubscriptionId },
            select: { id: true, tenant_id: true },
          }),
      );
      if (!sub) return { renewed: false, reason: 'subscription_not_found' };
      const result = await withTenantContext(
        getServiceContext('job.subscriptionRenewal', { tenantId: sub.tenant_id ?? null }),
        async () => renewSubscription(sub.id),
      );
      return result;
    },
    { connection: getRedisConnection(), concurrency: 5 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[queue] renewal job ${job?.id} failed:`, err.message);
  });

  // Daily sweep
  const sweep = async () => {
    try {
      const result = await processDueRenewals();
      if (result.processed > 0) {
        console.log(`[jobs] subscription sweep: ${result.processed} due, ${result.renewed} renewed`);
      }
    } catch (error) {
      console.error('[jobs] subscription sweep failed:', redactError(error));
    }
  };

  sweep();
  // unref() so a 24h timer cannot hold the event loop open and block a
  // graceful shutdown — every other scheduler in src/jobs and src/queue does
  // this; this one was the sole outlier.
  setInterval(sweep, 24 * 60 * 60 * 1000).unref();
  return worker;
}
