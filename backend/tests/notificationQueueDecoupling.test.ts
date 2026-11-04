import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../src');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const importsWorkerAggregator = /(?:from\s*|import\s*\()\s*['"][^'"]*queue\.js['"]/;

describe('queue dependency boundaries', () => {
  it('keeps notification producers off the worker-registration queue aggregator', () => {
    const service = read('services/notification.service.ts');
    expect(service).toContain("from '../queue/notificationQueue.js'");
    expect(service).not.toMatch(importsWorkerAggregator);
  });

  it('keeps service and worker queue consumers on leaf producer, name, and connection modules', () => {
    const consumers = [
      'jobs/eventReminder.job.ts',
      'jobs/knowledgeSync.job.ts',
      'jobs/subscriptionRenewal.job.ts',
      'queue/aiWorkforce.worker.ts',
      'queue/financialEvents.worker.ts',
      'queue/notification.worker.ts',
      'queue/windels.events.worker.ts',
      'services/aiWorkforce.service.ts',
      'services/event.service.ts',
      'services/financialEvents.service.ts',
      'services/subscription.service.ts',
      'services/windels/windels.events.service.ts',
      'socket/index.ts',
    ];
    for (const file of consumers) expect(read(file), file).not.toMatch(importsWorkerAggregator);
  });

  it('preserves compatibility exports while keeping queue producers out of worker registration', () => {
    const queue = read('queue/queue.ts');
    const producers = read('queue/queueProducers.ts');
    const notificationQueue = read('queue/notificationQueue.ts');
    expect(queue).toContain("export { getNotificationQueue } from './notificationQueue.js'");
    expect(queue).toContain("export type { NotificationJobPayload } from './notificationQueue.js'");
    expect(queue).toContain("from './queueProducers.js'");
    expect(queue).toContain("from './queueTypes.js'");
    expect(producers).toContain('new Queue(QUEUES.subscriptions');
    expect(producers).toContain('connection: getRedisConnection()');
    expect(notificationQueue).toContain('new Queue(QUEUES.notifications');
    expect(notificationQueue).toContain('connection: getRedisConnection()');
    expect(producers).not.toMatch(importsWorkerAggregator);
  });

  it('closes producer queue instances before closing their shared Redis connection', () => {
    const queue = read('queue/queue.ts');
    const producers = read('queue/queueProducers.ts');
    const closeStart = queue.indexOf('export async function closeQueueConnection');
    const closeEnd = queue.indexOf('\n}\n', closeStart);
    const closeBody = queue.slice(closeStart, closeEnd);
    const producerCloseStart = producers.indexOf('export async function closeQueueProducers');
    const producerCloseEnd = producers.indexOf('\n}\n', producerCloseStart);
    const producerCloseBody = producers.slice(producerCloseStart, producerCloseEnd);
    expect(closeBody).toContain('closeQueueProducers()');
    expect(closeBody).toContain('closeRedisConnection()');
    expect(closeBody.indexOf('closeRedisConnection()')).toBeGreaterThan(
      closeBody.indexOf('closeQueueProducers()'),
    );
    expect(producerCloseBody).toContain('closeNotificationQueue()');
    expect(producerCloseBody.indexOf('closeNotificationQueue()')).toBeGreaterThan(
      producerCloseBody.indexOf('queues.map((queue) => queue.close())'),
    );
  });
});
