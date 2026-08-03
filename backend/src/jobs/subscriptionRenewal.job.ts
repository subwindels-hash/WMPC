import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { QUEUES, getRedisConnection, SubscriptionRenewalJobPayload } from '../queue/queue.js';
import { renewSubscription, scheduleRenewal } from '../services/subscription.service.js';

const prisma = new PrismaClient();

// ---- Step 11 — Recurring billing sweep ----
// Runs on an interval: finds subscriptions whose next_billing_date has passed,
// attempts renewal (wallet charge). Failures → PAST_DUE + retried daily;
// subscriptions stay PAST_DUE for a 7-day grace period, then are cancelled.

const GRACE_PERIOD_DAYS = 7;

export async function processDueRenewals(): Promise<{ processed: number; renewed: number }> {
  const now = new Date();
  const due = await prisma.userSubscription.findMany({
    where: {
      status: { in: ['ACTIVE', 'PAST_DUE'] },
      next_billing_date: { lte: now },
    },
  });

  let renewed = 0;
  for (const sub of due) {
    if (sub.status === 'PAST_DUE') {
      const pastDueSince = sub.next_billing_date ?? sub.current_period_end;
      const graceEnd = new Date(pastDueSince);
      graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS);
      if (now > graceEnd) {
        await prisma.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'CANCELLED' },
        });
        continue;
      }
      // Still in grace: reschedule one day out
      await scheduleRenewal(sub.id, 24 * 60 * 60 * 1000);
      continue;
    }

    const result = await renewSubscription(sub.id);
    if (result.renewed) renewed += 1;
    else if (result.reason === 'insufficient_balance' || result.reason === 'charge_failed') {
      // Retry tomorrow (exponential-ish backoff via daily cadence)
      await scheduleRenewal(sub.id, 24 * 60 * 60 * 1000);
    }
  }

  return { processed: due.length, renewed };
}

export function startSubscriptionWorker(): void {
  const worker = new Worker<SubscriptionRenewalJobPayload>(
    QUEUES.subscriptions,
    async (job: Job<SubscriptionRenewalJobPayload>) => {
      const result = await renewSubscription(job.data.userSubscriptionId);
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
      console.error('[jobs] subscription sweep failed:', error);
    }
  };

  sweep();
  setInterval(sweep, 24 * 60 * 60 * 1000);
}
