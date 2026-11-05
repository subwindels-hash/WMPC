import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { QUEUES, QUEUE_KEYS, serializeDeadLetterJob } from '../src/queue/queue.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('queue operations hardening', () => {
  it('keeps integration delivery isolated from customer event reminders', () => {
    expect(QUEUES.events).not.toBe(QUEUES.windelsEvents);
    const producer = read('backend/src/services/windels/windels.events.service.ts');
    const worker = read('backend/src/queue/windels.events.worker.ts');
    expect(producer).toContain('getWindelsEventQueue()');
    expect(worker).toContain('QUEUES.windelsEvents');
    expect(worker).not.toContain('QUEUES.events,');
  });

  it('registers every operational queue for status and dead-letter tooling', () => {
    expect(QUEUE_KEYS).toEqual([
      'notifications',
      'subscriptions',
      'events',
      'windelsEvents',
      'financialEvents',
      // 2026-10-17 — AI workforce task execution (opt-in async; inline is the default).
      'aiWorkforce',
      // 2026-11-01 — website AI knowledge synchronization (opt-in via
      // KNOWLEDGE_SYNC_QUEUE; the in-process scheduler is the default).
      'knowledgeSync',
    ]);
    expect(new Set(Object.values(QUEUES)).size).toBe(QUEUE_KEYS.length);
  });

  it('keeps every queue name addressable by BullMQ', () => {
    // BullMQ composes keys as `<prefix>:<queue>:<suffix>` and rejects a queue
    // name containing ':' — constructing the queue throws, so the failure
    // surfaces as a 500 on /admin/queue-status and as a dead async path.
    for (const name of Object.values(QUEUES)) {
      expect(name).not.toContain(':');
      expect(name).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('redacts job payloads from dead-letter responses', () => {
    const response = serializeDeadLetterJob({
      id: 'job-9',
      name: 'deliver',
      attemptsMade: 5,
      failedReason: 'provider unavailable',
      finishedOn: 1234,
      timestamp: 1000,
      data: { email: 'private@example.test', token: 'secret' },
    } as any);
    expect(response).toEqual({
      id: 'job-9',
      name: 'deliver',
      attemptsMade: 5,
      failedReason: 'provider unavailable',
      finishedOn: 1234,
      timestamp: 1000,
    });
    expect(response).not.toHaveProperty('data');
  });

  it('ships readiness, draining and bounded worker capacity', () => {
    const entrypoint = read('backend/src/worker.ts');
    const terraform = read('infra/terraform/aws/app.tf');
    const scaling = read('infra/terraform/aws/worker-scaling.tf');
    expect(entrypoint).toContain("req.url === '/ready'");
    expect(entrypoint).toContain('await closeQueueConnection()');
    expect(terraform).toContain('http://127.0.0.1:5001/ready');
    // Container drain window. Alignment padding is formatting; the value 60 is still required.
    expect(terraform).toMatch(/^\s*stopTimeout\s*=\s*60\s*$/m);
    expect(scaling).toContain('resource "aws_appautoscaling_target" "worker"');
    expect(scaling).toContain('worker_no_running_tasks');
  });

  it('restricts dead-letter replay to super administrators', () => {
    const routes = read('backend/src/routes/admin.routes.ts');
    expect(routes).toContain("'/queues/:queue/dead-letter'");
    expect(routes).toContain("'/queues/:queue/dead-letter/:jobId/replay', requireRoles('SUPER_ADMIN')");
  });
});
