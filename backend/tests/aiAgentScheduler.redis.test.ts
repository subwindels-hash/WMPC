import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import { Queue, QueueEvents } from 'bullmq';
import { AI_SWEEP_SCHEDULER_ID, scheduleAiAutonomySweep } from '../src/jobs/aiAgentAutonomy.job.js';
import * as producers from '../src/queue/queueProducers.js';
import { getRedisConnection, closeRedisConnection } from '../src/queue/queueConnection.js';
import { QUEUES, assertTestQueueNamespace } from '../src/queue/queueNames.js';
import { startAiWorkforceWorker } from '../src/queue/aiWorkforce.worker.js';

const describeEvidence = process.env.WMPC_RUN_AI_EVIDENCE === '1' ? describe : describe.skip;

describeEvidence('AI sweep real Redis scheduler evidence', () => {
  const queues: Queue[] = [];
  afterAll(async () => {
    assertTestQueueNamespace();
    await Promise.all(queues.map(queue => queue.close()));
    await producers.closeQueueProducers();
    await closeRedisConnection();
  });

  it('converges independent replica registrations and removes the schedule when disabled', async () => {
    assertTestQueueNamespace();
    const connection = getRedisConnection();
    const a = new Queue(QUEUES.aiWorkforce, { connection });
    const b = new Queue(QUEUES.aiWorkforce, { connection });
    queues.push(a, b);
    // Only select the replica's real queue instance; Redis itself is never mocked.
    const selectQueue = vi.spyOn(producers, 'getAiWorkforceQueue');
    try {
      selectQueue.mockReturnValueOnce(a).mockReturnValueOnce(b);
      await Promise.all([scheduleAiAutonomySweep('60'), scheduleAiAutonomySweep('60')]);
      const schedulers = await a.getJobSchedulers();
      expect(schedulers.filter(row => row.key === AI_SWEEP_SCHEDULER_ID)).toHaveLength(1);
      selectQueue.mockReturnValue(b);
      await scheduleAiAutonomySweep('0');
      expect(await a.getJobSchedulers()).toHaveLength(0);
      await scheduleAiAutonomySweep('15');
      await scheduleAiAutonomySweep(undefined);
      expect(await a.getJobSchedulers()).toHaveLength(0);
    } finally {
      selectQueue.mockRestore();
      await a.removeJobScheduler(AI_SWEEP_SCHEDULER_ID);
      await a.drain(true);
    }
  });

  it('dispatches a sweep through the actual workforce worker against PostgreSQL', async () => {
    assertTestQueueNamespace();
    const directoryContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test.ai-scheduler-evidence' };
    const marker = `ai-scheduler-${randomUUID()}`;
    const tenant = await withTenantContext(directoryContext, db => db.tenant.create({ data: { name: marker, slug: marker, status: 'ACTIVE' } }));
    const queue = producers.getAiWorkforceQueue();
    const events = new QueueEvents(QUEUES.aiWorkforce, { connection: getRedisConnection() });
    const worker = startAiWorkforceWorker();
    expect(worker, 'Run evidence with AI_WORKFORCE_ASYNC=true').not.toBeNull();
    try {
      await events.waitUntilReady();
      const job = await queue.add('evidence-sweep', { sweep: true });
      await job.waitUntilFinished(events, 15000);
      expect(await job.getState()).toBe('completed');
      await withTenantContext({ ...directoryContext, tenantId: tenant.id, platformRole: null }, async db => {
        const audit = await db.auditLog.findFirst({ where: { tenant_id: tenant.id, action_type: 'ai_agent_ecosystem.sweep_completed' } });
        expect(audit?.tenant_id).toBe(tenant.id);
        expect(audit?.metadata).toMatchObject({ goalsAutoCreated: 0, findingsCount: 0, goalsPurged: 0 });
      });
    } finally {
      await worker?.close();
      await events.close();
    }
  });
});
