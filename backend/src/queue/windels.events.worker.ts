import { Worker, Job } from 'bullmq';
import { QUEUES } from './queueNames.js';
import { getRedisConnection } from './queueConnection.js';
import { getWindelsEventQueue } from './queueProducers.js';
import { deliverWindelsEvent } from '../services/windels/windels.events.service.js';

/**
 * WINDELS integration event delivery worker.
 * Runs on a dedicated integration-delivery queue. Sharing the reminder queue
 * allowed an unrelated worker to claim and acknowledge these jobs.
 * A temporary WINDELS outage does not silently drop a critical commerce event —
 * BullMQ retries, and undelivered rows stay PENDING in the audit table for replay.
 */
export function startWindelsEventsWorker(): Worker | null {
  const worker = new Worker<{ deliveryId: number }>(
    QUEUES.windelsEvents,
    async (job: Job<{ deliveryId: number }>) => {
      // Only process WINDELS jobs on this queue.
      if (!job.name.startsWith('windels:event:')) return;
      await deliverWindelsEvent(job.data.deliveryId);
    },
    {
      connection: getRedisConnection(),
      concurrency: 5,
    }
  );
  worker.on('completed', (job) => {
    if (job.name.startsWith('windels:event:')) {
      // No-op success log kept minimal to avoid noise.
    }
  });
  worker.on('failed', (job, err) => {
    if (job?.name.startsWith('windels:event:')) {
      console.error(`[windels-events] delivery ${job.data?.deliveryId} failed (attempt ${job.attemptsMade}):`, err.message);
    }
  });
  worker.on('error', (err) => {
    console.warn('[windels-events] worker error:', err.message);
  });
  console.log('[windels-events] worker started (delivers WMPC → WINDELS events)');
  return worker;
}

/** Ensure the shared events queue exists (no-op initializer for tests). */
export function ensureWindelsQueue() {
  return getWindelsEventQueue();
}
