import { Queue } from 'bullmq';
import { getRedisConnection } from './queueConnection.js';
import { QUEUE_KEYS, QUEUES, type QueueKey } from './queueNames.js';
import { closeNotificationQueue, getNotificationQueue } from './notificationQueue.js';

// Queue instances stay in this leaf module so services and workers do not
// depend on the aggregator that imports and registers every worker.
let subscriptionQueueInstance: Queue | null = null;
let eventQueueInstance: Queue | null = null;
let windelsEventQueueInstance: Queue | null = null;
let knowledgeSyncQueueInstance: Queue | null = null;
let aiWorkforceQueueInstance: Queue | null = null;
let financialEventQueueInstance: Queue | null = null;

/** Dedicated queue for website-AI knowledge synchronization work. */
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

// Session 32 — financial event bus (async-dispatch opt-in; inline dispatch stays the default).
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

/** Close producer queues without closing their shared Redis connection. */
export async function closeQueueProducers(): Promise<void> {
  const queues = [subscriptionQueueInstance, eventQueueInstance, windelsEventQueueInstance, financialEventQueueInstance, aiWorkforceQueueInstance, knowledgeSyncQueueInstance]
    .filter((queue): queue is Queue => Boolean(queue));
  subscriptionQueueInstance = null;
  eventQueueInstance = null;
  windelsEventQueueInstance = null;
  financialEventQueueInstance = null;
  aiWorkforceQueueInstance = null;
  knowledgeSyncQueueInstance = null;
  await Promise.allSettled([
    ...queues.map((queue) => queue.close()),
    closeNotificationQueue(),
  ]);
}

export { getNotificationQueue };
export type { NotificationJobPayload } from './notificationQueue.js';
export { QUEUE_KEYS, QUEUES };
export type { QueueKey };
