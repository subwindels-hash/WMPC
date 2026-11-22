import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { closeRedisConnection, getRedisConnection } from './queueConnection.js';
import { QUEUE_KEYS, QUEUES, type QueueKey } from './queueNames.js';
import { closeQueueProducers, getQueue } from './queueProducers.js';

export {
  assertTestQueueNamespace,
  isTestQueueNamespace,
  QUEUE_KEYS,
  QUEUE_NAMESPACE,
  QUEUES,
} from './queueNames.js';
export type { QueueKey } from './queueNames.js';
export { getRedisConnection } from './queueConnection.js';
export { getNotificationQueue } from './notificationQueue.js';
export type { NotificationJobPayload } from './notificationQueue.js';
export {
  getAiWorkforceQueue,
  getEventQueue,
  getFinancialEventQueue,
  getKnowledgeSyncQueue,
  getQueue,
  getSubscriptionQueue,
  getWindelsEventQueue,
} from './queueProducers.js';
export type {
  AiWorkforceJobPayload,
  EventReminderJobPayload,
  FinancialEventJobPayload,
  SubscriptionRenewalJobPayload,
} from './queueTypes.js';

export interface DeadLetterJob {
  id: string;
  name: string;
  attemptsMade: number;
  failedReason: string | null;
  finishedOn: number | null;
  timestamp: number;
}

export function serializeDeadLetterJob(job: {
  id?: string;
  name: string;
  attemptsMade: number;
  failedReason?: string;
  finishedOn?: number;
  timestamp: number;
}): DeadLetterJob {
  return {
    id: String(job.id ?? ''),
    name: job.name,
    attemptsMade: job.attemptsMade,
    failedReason: job.failedReason ?? null,
    finishedOn: job.finishedOn ?? null,
    timestamp: job.timestamp,
  };
}

// Redis is optional in local/CI environments and `maxRetriesPerRequest: null`
// (required by BullMQ workers) means a command issued while the server is down
// is queued forever instead of failing. Without this deadline the admin
// operations dashboard and the queue page hung on a pending HTTP request
// instead of reporting the queue as unavailable.
const QUEUE_COMMAND_TIMEOUT_MS = Number(process.env.QUEUE_COMMAND_TIMEOUT_MS ?? 2500);

function withDeadline<T>(promise: Promise<T>, label: string, timeoutMs = QUEUE_COMMAND_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
    if (typeof timer.unref === 'function') timer.unref();
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

export async function getQueueOperationsSnapshot() {
  await withDeadline(getRedisConnection().ping(), 'redis ping');
  const entries = await Promise.all(QUEUE_KEYS.map(async (key) => {
    const queue = getQueue(key);
    const counts = await withDeadline(
      queue.getJobCounts('active', 'waiting', 'delayed', 'failed', 'completed'),
      `job counts for ${key}`,
    );
    const oldestWaiting = (await withDeadline(queue.getJobs(['waiting', 'delayed'], 0, 0, true), `waiting jobs for ${key}`))[0];
    return [key, {
      name: QUEUES[key],
      counts,
      oldestWaitingAgeMs: oldestWaiting ? Math.max(0, Date.now() - oldestWaiting.timestamp) : 0,
    }] as const;
  }));
  return Object.fromEntries(entries);
}

export async function listDeadLetterJobs(queueKey: QueueKey, limit = 50): Promise<DeadLetterJob[]> {
  const jobs = await withDeadline(
    getQueue(queueKey).getJobs(['failed'], 0, Math.max(0, limit - 1), false),
    `dead-letter jobs for ${queueKey}`,
  );
  return jobs.map(serializeDeadLetterJob);
}

export async function replayDeadLetterJob(queueKey: QueueKey, jobId: string): Promise<DeadLetterJob> {
  const job = await withDeadline(getQueue(queueKey).getJob(jobId), `job ${jobId}`);
  if (!job) throw new Error('QUEUE_JOB_NOT_FOUND');
  const state = await withDeadline(job.getState(), `job state ${jobId}`);
  if (state !== 'failed') throw new Error(`QUEUE_JOB_NOT_FAILED:${state}`);
  await withDeadline(job.retry('failed'), `job retry ${jobId}`);
  return serializeDeadLetterJob(job);
}

const workerRegistry = new Map<string, Worker>();
let workerStartupPromise: Promise<Worker[]> | null = null;
let stopSmsDispatch: (() => void) | null = null;

function registerWorker(name: string, worker: Worker | null | void): void {
  if (worker) workerRegistry.set(name, worker);
}

export function getWorkerRuntimeStatus() {
  return {
    started: workerStartupPromise !== null,
    workers: [...workerRegistry.keys()].sort(),
    count: workerRegistry.size,
  };
}

export async function closeQueueConnection(): Promise<void> {
  stopSmsDispatch?.();
  stopSmsDispatch = null;
  const workers = [...workerRegistry.values()];
  workerRegistry.clear();
  workerStartupPromise = null;
  await Promise.allSettled(workers.map((worker) => worker.close(false)));

  await closeQueueProducers();
  await closeRedisConnection();
}

export function startWorkers(): Promise<Worker[]> {
  if (workerStartupPromise) return workerStartupPromise;
  workerStartupPromise = (async () => {
    // Imported lazily to avoid circular dependencies at module load. A failed
    // import rejects startup: a hosted worker must never report ready with a
    // silently missing processor.
    const [notification, financial, aiWorkforce, subscription, event, escrow, fraud, sweeps, windels, auction, eventTicketCleanup, vendorPayout, instantWithdrawal, smsDispatch] = await Promise.all([
      import('../queue/notification.worker.js'),
      import('../queue/financialEvents.worker.js'),
      import('../queue/aiWorkforce.worker.js'),
      import('../jobs/subscriptionRenewal.job.js'),
      import('../jobs/eventReminder.job.js'),
      import('../jobs/escrowRelease.job.js'),
      import('../jobs/fraudScan.job.js'),
      import('../jobs/sweeps.job.js'),
      import('../queue/windels.events.worker.js'),
      // Session 37 — auction lifecycle sweep (activation, closing,
      // winner determination, payment deadlines). Same scheduler
      // shape as the escrow release job.
      import('../jobs/auctionLifecycle.job.js'),
      // Durable event-ticket retention sweep (30 days after official end;
      // separate cancellation policy). PostgreSQL, not Redis, is its source
      // of truth, so due work survives process and queue outages.
      import('../jobs/eventTicketCleanup.job.js'),
      // Session 38 — automatic vendor payout sweep (durable, PostgreSQL-backed
      // eligibility scan + idempotent provider submission + retry schedule).
      import('../jobs/vendorPayout.job.js'),
      // Session 39 — instant gift-card wallet withdrawals: funding repair,
      // in-flight provider confirmation, automatic queued submission.
      import('../jobs/instantWithdrawal.job.js'),
      import('../jobs/smsDispatch.job.js'),
    ]);

    registerWorker('notifications', notification.startNotificationWorker());
    registerWorker('financialEvents', financial.startFinancialEventsWorker());
    registerWorker('aiWorkforce', aiWorkforce.startAiWorkforceWorker());
    registerWorker('subscriptions', subscription.startSubscriptionWorker());
    registerWorker('events', event.startEventWorker());
    escrow.startEscrowReleaseWorker();
    fraud.startFraudScanWorker();
    sweeps.startSweepSchedulers();
    auction.startAuctionLifecycleWorker();
    eventTicketCleanup.startEventTicketCleanupWorker();
    vendorPayout.startVendorPayoutWorker();
    instantWithdrawal.startInstantWithdrawalWorker();
    // Barcode & Label Studio — CSV bulk jobs larger than the inline limit.
    const barcodeStudio = await import('../jobs/barcodeStudioBulk.job.js');
    barcodeStudio.startBarcodeBulkWorker();
    // Website AI knowledge sync worker (§9). The repeatable sweep is only
    // scheduled when KNOWLEDGE_SYNC_QUEUE=true; the in-process scheduler stays
    // the default so existing deployments keep behaving exactly as before.
    if (process.env.KNOWLEDGE_SYNC_QUEUE === 'true') {
      const knowledge = await import('../jobs/knowledgeSync.job.js');
      registerWorker('knowledgeSync', knowledge.startKnowledgeSyncWorker());
      await knowledge.scheduleKnowledgeSyncSweep();
    }
    // AI Agent Ecosystem — opt-in recurring autonomous sweep. Requires the
    // async workforce worker (the job runs on the same queue) and an explicit
    // cadence (AI_AUTONOMY_SWEEP_MINUTES); unset disables/removes the schedule.
    if (env.AI_WORKFORCE_ASYNC === 'true' && process.env.AI_AUTONOMY_SWEEP_MINUTES) {
      const autonomy = await import('../jobs/aiAgentAutonomy.job.js');
      await autonomy.scheduleAiAutonomySweep();
    }
    registerWorker('windelsEvents', windels.startWindelsEventsWorker());
    // Start only after all existing worker startup steps have succeeded.
    smsDispatch.startSmsDispatchWorker();
    stopSmsDispatch = smsDispatch.stopSmsDispatchWorker;
    return [...workerRegistry.values()];
  })().catch((error) => {
    workerStartupPromise = null;
    throw error;
  });
  return workerStartupPromise;
}
