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
  notifications: 'wmpc:notifications',
  subscriptions: 'wmpc:subscriptions',
  events: 'wmpc:events',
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

// ---- Typed job payloads ----

export interface NotificationJobPayload {
  userId: number;
  type: 'ORDER' | 'WALLET' | 'ESCROW' | 'SUBSCRIPTION' | 'EVENT' | 'CHAT' | 'FRAUD' | 'DELIVERY' | 'PROMOTION' | 'SYSTEM' | 'AFFILIATE';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  channels?: ('IN_APP' | 'EMAIL' | 'SMS')[];
}

export interface SubscriptionRenewalJobPayload {
  userSubscriptionId: number;
}

export interface EventReminderJobPayload {
  eventId: number;
  hoursBefore: number;
}

export function startWorkers(): void {
  // Imported lazily to avoid circular deps at module load.
  import('../queue/notification.worker.js').then(({ startNotificationWorker }) => {
    startNotificationWorker();
  }).catch((err) => {
    console.warn('[queue] notification worker failed to start:', err.message);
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
}
