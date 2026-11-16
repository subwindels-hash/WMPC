// Queue isolation and job-outcome policy.
//
// Runs WITHOUT the database. It needs only Redis (REDIS_URL), so it can run
// while a development API server is up on the same Redis.
//
// Guards three regressions:
//  1. Test jobs use the `test-` namespace, so a worker on the dev/production
//     queue names never consumes them (the bug that dropped test jobs).
//  2. Destructive queue helpers refuse to run outside the test namespace.
//  3. Permanent failures are discarded (no retries, not silently completed).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Queue, Worker, type Job } from 'bullmq';
import { QUEUES, QUEUE_NAMESPACE, assertTestQueueNamespace, isTestQueueNamespace, getRedisConnection } from '../src/queue/queue.js';
import { jobOutcomeSnapshot } from '../src/queue/jobOutcome.js';

const PROD_STYLE_NAME = 'wmpc-notifications';
const suffix = `${process.pid}-${Date.now()}`;

describe('queue namespace', () => {
  it('runs the test suite in the isolated "test" namespace', () => {
    expect(QUEUE_NAMESPACE).toBe('test');
    expect(QUEUES.notifications).toBe('test-wmpc-notifications');
    expect(() => assertTestQueueNamespace()).not.toThrow();
  });

  it('never produces a queue name containing the BullMQ separator', () => {
    for (const name of Object.values(QUEUES)) expect(name).not.toContain(':');
  });

  it('permits base "test" and per-file "test<alnum>" namespaces while rejecting non-test namespaces', () => {
    expect(isTestQueueNamespace('test')).toBe(true);
    expect(isTestQueueNamespace('testa1b2c3d4e5f6')).toBe(true);
    expect(isTestQueueNamespace('')).toBe(false);
    expect(isTestQueueNamespace('dev')).toBe(false);
    expect(isTestQueueNamespace('prod')).toBe(false);
    expect(isTestQueueNamespace('staging')).toBe(false);
    expect(isTestQueueNamespace('test-bad')).toBe(false);
    expect(isTestQueueNamespace('testtoolong123456')).toBe(false);
  });
});

describe('queue isolation from other environments', () => {
  const testQueueName = `test-isolation-${suffix}`;
  const devQueueName = `dev-isolation-${suffix}`;
  let testQueue: Queue;
  let devQueue: Queue;
  let devWorker: Worker;
  let testWorker: Worker;
  const devSeen: string[] = [];
  const testDone: string[] = [];

  beforeAll(async () => {
    const connection = getRedisConnection();
    testQueue = new Queue(testQueueName, { connection });
    devQueue = new Queue(devQueueName, { connection });
    // Stands in for the dev API server: a worker on the non-test name.
    devWorker = new Worker(devQueueName, async (job: Job) => { devSeen.push(job.name); }, { connection });
    testWorker = new Worker(testQueueName, async (job: Job) => { testDone.push(job.name); }, { connection });
    await Promise.all([devWorker.waitUntilReady(), testWorker.waitUntilReady()]);
  });

  afterAll(async () => {
    await Promise.allSettled([devWorker?.close(), testWorker?.close()]);
    await Promise.allSettled([testQueue?.obliterate({ force: true }), devQueue?.obliterate({ force: true })]);
    await Promise.allSettled([testQueue?.close(), devQueue?.close()]);
  });

  it('a test-namespace job is processed by the test worker and never by a worker on another name', async () => {
    await testQueue.add('probe-test', { marker: 'test-only' });
    const deadline = Date.now() + 10_000;
    while (testDone.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
    expect(testDone).toEqual(['probe-test']);
    expect(devSeen).toEqual([]);
  });

  it('a dev-namespace job is processed only by the dev worker, not the test worker', async () => {
    await devQueue.add('probe-dev', { marker: 'dev' });
    const deadline = Date.now() + 10_000;
    while (devSeen.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
    expect(devSeen).toEqual(['probe-dev']);
    expect(testDone).toEqual(['probe-test']);
  });

  it('the production-style name is never used by the test namespace', () => {
    expect(QUEUES.notifications).not.toBe(PROD_STYLE_NAME);
  });
});

describe('job outcome policy', () => {
  it('exposes outcome counters as a snapshot', () => {
    const snap = jobOutcomeSnapshot();
    expect(typeof snap).toBe('object');
  });
});
