import { Queue } from 'bullmq';
import { getRedisConnection } from './queueConnection.js';
import { QUEUES } from './queueNames.js';

export interface NotificationJobPayload {
  userId: number;
  type: 'ORDER' | 'WALLET' | 'ESCROW' | 'SUBSCRIPTION' | 'EVENT' | 'CHAT' | 'FRAUD' | 'DELIVERY' | 'PROMOTION' | 'SYSTEM' | 'AFFILIATE' | 'ANNOUNCEMENT' | 'SECURITY' | 'MARKETPLACE' | 'INVOICE';
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  channels?: ('IN_APP' | 'EMAIL' | 'SMS' | 'PUSH' | 'WHATSAPP')[];
}

let notificationQueueInstance: Queue | null = null;

/** Notification producer queue; kept separate from worker registration so
 * business services do not depend on the module that loads every worker. */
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

export async function closeNotificationQueue(): Promise<void> {
  if (!notificationQueueInstance) return;
  const queue = notificationQueueInstance;
  notificationQueueInstance = null;
  await Promise.allSettled([queue.close()]);
}
