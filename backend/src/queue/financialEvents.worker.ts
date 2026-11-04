import { Worker, Job } from 'bullmq';
import { QUEUES } from './queueNames.js';
import { getRedisConnection } from './queueConnection.js';
import type { FinancialEventJobPayload } from './queueTypes.js';
import { dispatchFinancialEvent } from '../services/financialEvents.service.js';
import { env } from '../config/env.js';

// ============================================================
// Session 32 — Financial event bus worker (BullMQ)
// Opt-in async dispatch (FINANCIAL_EVENTS_ASYNC=true): emissions
// enqueue { eventId } here instead of dispatching inline; the
// worker delivers to consumers + records deliveries (same code
// path as inline dispatch — the event row is the source of truth).
// BullMQ attempts (3, exponential) cover transient consumer errors;
// terminal failures stay DEAD on the event row for ADMIN replay.
// ============================================================

export function startFinancialEventsWorker(): Worker<FinancialEventJobPayload> | null {
  if (env.FINANCIAL_EVENTS_ASYNC !== 'true') {
    console.log('[financial-events] async dispatch disabled (FINANCIAL_EVENTS_ASYNC!=true) — inline dispatch active');
    return null;
  }
  const worker = new Worker<FinancialEventJobPayload>(
    QUEUES.financialEvents,
    async (job: Job<FinancialEventJobPayload>) => {
      await dispatchFinancialEvent(job.data.eventId);
    },
    {
      connection: getRedisConnection(),
      concurrency: 5,
    }
  );
  worker.on('failed', (job, err) => {
    console.error(`[financial-events] job ${job?.id} (event ${job?.data?.eventId}) failed:`, err.message);
  });
  worker.on('error', (err) => {
    console.warn('[financial-events] worker error:', err.message);
  });
  console.log('[financial-events] worker started (async dispatch)');
  return worker;
}
