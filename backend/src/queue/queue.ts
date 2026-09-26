import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';

// ---- BullMQ connection (Redis) ----
// Per spec §16: Redis + Bull queue for background jobs with
// retry + dead-letter. The connection is shared across all queues.
// Connections are created lazily so importing this module never
// opens sockets (important for tests and health checks).

let redisConnectionInstance: IORedis | null = null;

export function getRedisConnection(): IORedis {
  if (!redisConnectionInstance) {
    redisConnectionInstance = new IORedis(env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    redisConnectionInstance.on('error', (err) => {
      // Redis may be absent in some dev environments; log but don't crash the API.
      console.warn('[queue] Redis connection error:', err.message);
    });
    redisConnectionInstance.connect().catch((err) => {
      console.warn('[queue] Redis connect failed (workers will retry):', err.message);
    });
  }
  return redisConnectionInstance;
}

export const QUEUES = {
  notifications: 'wmpc-notifications',
  subscriptions: 'wmpc-subscriptions',
  events: 'wmpc-events',
  financialEvents: 'wmpc:financial-events',
} as const;

// ---- Queue instances (lazy) ----

let notificationQueueInstance: Queue | null = null;
let subscriptionQueueInstance: Queue | null = null;
let eventQueueInstance: Queue | null = null;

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
      },
    });
  }
  return eventQueueInstance;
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
  type: 'ORDER' | 'WALLET' | 'ESCROW' | 'SUBSCRIPTION' | 'EVENT' | 'CHAT' | 'FRAUD' | 'DELIVERY' | 'PROMOTION' | 'SYSTEM' | 'AFFILIATE' | 'ANNOUNCEMENT' | 'SECURITY' | 'MARKETPLACE';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  channels?: ('IN_APP' | 'EMAIL' | 'SMS' | 'PUSH' | 'WHATSAPP')[];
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

export async function closeQueueConnection(): Promise<void> {
  if (redisConnectionInstance) {
    const connection = redisConnectionInstance;
    redisConnectionInstance = null;
    await connection.quit().catch(() => connection.disconnect());
  }
}

export function startWorkers(): void {
  // Imported lazily to avoid circular deps at module load.
  import('../queue/notification.worker.js').then(({ startNotificationWorker }) => {
    startNotificationWorker();
  }).catch((err) => {
    console.warn('[queue] notification worker failed to start:', err.message);
  });
  import('../queue/financialEvents.worker.js').then(({ startFinancialEventsWorker }) => {
    startFinancialEventsWorker();
  }).catch((err) => {
    console.warn('[queue] financial-events worker failed to start:', err.message);
  });
  import('../jobs/subscriptionRenewal.job.js').then(({ startSubscriptionWorker }) => {
    startSubscriptionWorker();
  }).catch((err) => {
    console.warn('[queue] subscription worker failed to start:', err.message);
  });
  import('../jobs/eventReminder.job.js').then(({ startEventWorker }) => {
    startEventWorker();
  }).catch((err) => {
    console.warn('[queue] event worker failed to start:', err.message);
  });
  // Session 2 Deep Batch 2 — escrow lifecycle (release + failed-delivery
  // refund trigger) and fraud scan schedulers; previously dead code.
  import('../jobs/escrowRelease.job.js').then(({ startEscrowReleaseWorker }) => {
    startEscrowReleaseWorker();
  }).catch((err) => {
    console.warn('[queue] escrow-release worker failed to start:', err.message);
  });
  import('../jobs/fraudScan.job.js').then(({ startFraudScanWorker }) => {
    startFraudScanWorker();
  }).catch((err) => {
    console.warn('[queue] fraud-scan worker failed to start:', err.message);
  });
  // Session 11 — automated sweep schedulers (abandoned-cart recovery + auto-
  // delete out-of-stock). Previously manual-only admin endpoints.
  import('../jobs/sweeps.job.js').then(({ startSweepSchedulers }) => {
    startSweepSchedulers();
  }).catch((err) => {
    console.warn('[queue] sweep schedulers failed to start:', err.message);
  });
  // Session 34 — WINDELS integration event delivery (WMPC → WINDELS).
  import('../queue/windels.events.worker.js').then(({ startWindelsEventsWorker }) => {
    startWindelsEventsWorker();
  }).catch((err) => {
    console.warn('[queue] windels-events worker failed to start:', err.message);
  });
}
