import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';
import { tenantContextStorage } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

// ---- BullMQ connection (Redis) ----
// Per spec §16: Redis + Bull queue for background jobs with
// retry + dead-letter. The connection is shared across all queues.
// Connections are created lazily so importing this module never
// opens sockets (important for tests and health checks).

let redisConnectionInstance: IORedis | null = null;

export function getRedisConnection(): IORedis {
  if (!redisConnectionInstance) {
    redisConnectionInstance = tenantContextStorage.run(
      undefined as unknown as RequestContext,
      () => {
        const conn = new IORedis(env.REDIS_URL || 'redis://localhost:6379', {
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          lazyConnect: true,
        });
        conn.on('error', (err) => {
          // Redis may be absent in some dev environments; log but don't crash the API.
          console.warn('[queue] Redis connection error:', err.message);
        });
        conn.connect().catch((err) => {
          console.warn('[queue] Redis connect failed (workers will retry):', err.message);
        });
        return conn;
      },
    );
  }
  return redisConnectionInstance;
}

// Queue names must not contain ':'. BullMQ builds every Redis key as
// `<prefix>:<queueName>:<suffix>`, and v6 rejects a name containing the
// separator outright ("Queue name cannot contain :"). Two queues were named
// `wmpc:financial-events` and `wmpc:ai-workforce`, so constructing either one
// threw — taking down the admin queue dashboard and every async dispatch to
// those queues. Names are now hyphenated, and `queueNames()` below (plus its
// regression test) keeps the separator out.
// Production queue names. The docs generator (scripts/generate-event-catalog.mjs)
// reads this literal block, so keep the names here as plain strings.
const QUEUE_BASE_NAMES = {
  notifications: 'wmpc-notifications',
  subscriptions: 'wmpc-subscriptions',
  events: 'wmpc-events',
  windelsEvents: 'wmpc-windels-events',
  financialEvents: 'wmpc-financial-events',
  aiWorkforce: 'wmpc-ai-workforce',
  // Website AI knowledge synchronization (docs/AI_KNOWLEDGE_SYSTEM.md §9).
  knowledgeSync: 'wmpc-knowledge-sync',
} as const;

// Environment namespace: `<ns>-` prefix when WMPC_QUEUE_NAMESPACE is set. Every
// producer, consumer, scheduler and dashboard reads QUEUES, so one prefix isolates
// the whole queue layer. Unset = the production names above, unchanged.
// BullMQ forbids ':' in names, so the separator is a hyphen.
const QUEUE_NS = env.WMPC_QUEUE_NAMESPACE ? `${env.WMPC_QUEUE_NAMESPACE}-` : '';

export const QUEUE_NAMESPACE = env.WMPC_QUEUE_NAMESPACE ?? '';

export type QueueKey = keyof typeof QUEUE_BASE_NAMES;

export const QUEUES: Readonly<Record<QueueKey, string>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(QUEUE_BASE_NAMES) as QueueKey[]).map((key) => [key, `${QUEUE_NS}${QUEUE_BASE_NAMES[key]}`]),
  ) as Record<QueueKey, string>,
);

/**
 * Destructive queue operations (drain, obliterate) are only allowed inside the
 * isolated test namespace. Throws otherwise, so a cleanup helper can never
 * empty the development or production queues.
 */
export function assertTestQueueNamespace(): void {
  if (QUEUE_NAMESPACE !== 'test') {
    throw new Error(`refusing destructive queue operation: WMPC_QUEUE_NAMESPACE must be "test" (is "${QUEUE_NAMESPACE || 'unset'}")`);
  }
}

export const QUEUE_KEYS = Object.freeze(Object.keys(QUEUES) as QueueKey[]);

// ---- Queue instances (lazy) ----

let notificationQueueInstance: Queue | null = null;
let subscriptionQueueInstance: Queue | null = null;
let eventQueueInstance: Queue | null = null;
let windelsEventQueueInstance: Queue | null = null;

/** Dedicated queue for website-AI knowledge synchronization work. */
let knowledgeSyncQueueInstance: Queue | null = null;

export function getKnowledgeSyncQueue(): Queue {
  if (!knowledgeSyncQueueInstance) {
    knowledgeSyncQueueInstance = new Queue(QUEUES.knowledgeSync, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        // Indexing is idempotent, so retrying is always safe; three attempts is
        // enough to ride out a transient database or filesystem hiccup before the
        // job lands in the failed set for the admin console to surface.
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 100 },
      },
    });
  }
  return knowledgeSyncQueueInstance;
}

export function getNotificationQueue(): Queue {
  if (!notificationQueueInstance) {
    notificationQueueInstance = new Queue(QUEUES.notifications, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 200 },
      },
    });
  }
  return notificationQueueInstance;
}

export function getSubscriptionQueue(): Queue {
  if (!subscriptionQueueInstance) {
    subscriptionQueueInstance = new Queue(QUEUES.subscriptions, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return subscriptionQueueInstance;
}

export function getEventQueue(): Queue {
  if (!eventQueueInstance) {
    eventQueueInstance = new Queue(QUEUES.events, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return eventQueueInstance;
}

/**
 * Integration deliveries must not share a queue with event reminders. BullMQ
 * dispatches a job to one arbitrary worker subscribed to a queue; job-name
 * checks inside processors do not provide routing and can silently acknowledge
 * work in the wrong worker.
 */
export function getWindelsEventQueue(): Queue {
  if (!windelsEventQueueInstance) {
    windelsEventQueueInstance = new Queue(QUEUES.windelsEvents, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 1000 },
      },
    });
  }
  return windelsEventQueueInstance;
}

let aiWorkforceQueueInstance: Queue | null = null;

// 2026-10-17 — AI workforce task execution.
// Opt-in async (AI_WORKFORCE_ASYNC=true). Inline execution stays the default so
// a deployment without Redis keeps working; the task row is the source of truth
// either way, and an un-enqueued task can always be run from the admin surface.
export function getAiWorkforceQueue(): Queue {
  if (!aiWorkforceQueueInstance) {
    aiWorkforceQueueInstance = new Queue(QUEUES.aiWorkforce, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 1, // the orchestrator owns retry accounting, not BullMQ
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return aiWorkforceQueueInstance;
}

let financialEventQueueInstance: Queue | null = null;

// Session 32 — financial event bus (async dispatch opt-in; inline dispatch stays the default)
export function getFinancialEventQueue(): Queue {
  if (!financialEventQueueInstance) {
    financialEventQueueInstance = new Queue(QUEUES.financialEvents, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 500 },
      },
    });
  }
  return financialEventQueueInstance;
}

// ---- Typed job payloads ----

export interface NotificationJobPayload {
  userId: number;
  type: 'ORDER' | 'WALLET' | 'ESCROW' | 'SUBSCRIPTION' | 'EVENT' | 'CHAT' | 'FRAUD' | 'DELIVERY' | 'PROMOTION' | 'SYSTEM' | 'AFFILIATE' | 'ANNOUNCEMENT' | 'SECURITY' | 'MARKETPLACE' | 'INVOICE';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  channels?: ('IN_APP' | 'EMAIL' | 'SMS' | 'PUSH' | 'WHATSAPP')[];
}

export interface AiWorkforceJobPayload {
  taskId: number;
}

export interface SubscriptionRenewalJobPayload {
  userSubscriptionId: number;
}

export interface EventReminderJobPayload {
  eventId: number;
  hoursBefore: number;
}

// Session 32 — financial event bus async-dispatch payload (opt-in via FINANCIAL_EVENTS_ASYNC=true)
export interface FinancialEventJobPayload {
  eventId: number;
}

export function getQueue(queueKey: QueueKey): Queue {
  switch (queueKey) {
    case 'notifications': return getNotificationQueue();
    case 'subscriptions': return getSubscriptionQueue();
    case 'events': return getEventQueue();
    case 'windelsEvents': return getWindelsEventQueue();
    case 'financialEvents': return getFinancialEventQueue();
    case 'aiWorkforce': return getAiWorkforceQueue();
    case 'knowledgeSync': return getKnowledgeSyncQueue();
  }
}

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

  const queues = [notificationQueueInstance, subscriptionQueueInstance, eventQueueInstance, windelsEventQueueInstance, financialEventQueueInstance, aiWorkforceQueueInstance].filter((queue): queue is Queue => Boolean(queue));
  notificationQueueInstance = null;
  subscriptionQueueInstance = null;
  eventQueueInstance = null;
  windelsEventQueueInstance = null;
  financialEventQueueInstance = null;
  aiWorkforceQueueInstance = null;
  await Promise.allSettled(queues.map((queue) => queue.close()));

  if (redisConnectionInstance) {
    const connection = redisConnectionInstance;
    redisConnectionInstance = null;
    await connection.quit().catch(() => connection.disconnect());
  }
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
    // Website AI knowledge sync worker (§9). The repeatable sweep is only
    // scheduled when KNOWLEDGE_SYNC_QUEUE=true; the in-process scheduler stays
    // the default so existing deployments keep behaving exactly as before.
    if (process.env.KNOWLEDGE_SYNC_QUEUE === 'true') {
      const knowledge = await import('../jobs/knowledgeSync.job.js');
      registerWorker('knowledgeSync', knowledge.startKnowledgeSyncWorker());
      await knowledge.scheduleKnowledgeSyncSweep();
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
