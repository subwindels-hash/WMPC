import { Worker, Job } from 'bullmq';
import { QUEUES } from './queueNames.js';
import { getRedisConnection } from './queueConnection.js';
import type { AiWorkforceJobPayload } from './queueTypes.js';
import { env } from '../config/env.js';

// ============================================================
// AI workforce task worker (BullMQ)
//
// Opt-in async execution (AI_WORKFORCE_ASYNC=true). The orchestrator stays the
// source of truth: the job only carries a task id, and `runTask` re-reads the
// row, re-plans, re-applies policy and claims it with an atomic updateMany.
// A duplicate delivery therefore cannot execute the same task twice, and a
// lost job is recoverable from the admin surface (POST /tasks/:id/run).
//
// The worker never calls the language model. Inference is confined to the
// on-demand summariser, so a provider outage cannot strand queued work.
// ============================================================

export function startAiWorkforceWorker(): Worker<AiWorkforceJobPayload> | null {
  if (env.AI_WORKFORCE_ASYNC !== 'true') {
    console.log('[ai-workforce] async execution disabled (AI_WORKFORCE_ASYNC!=true) — inline execution active');
    return null;
  }

  const worker = new Worker<AiWorkforceJobPayload>(
    QUEUES.aiWorkforce,
    async (job: Job<AiWorkforceJobPayload>) => {
      // Imported lazily: the orchestrator pulls in the whole service graph.
      // Phase 2 payloads: {sweep:true} runs one autonomous monitoring sweep;
      // {goalId} runs/resumes a whole goal; the default runs a single task.
      if (job.data.sweep === true) {
        const { runScheduledAutonomousSweeps } = await import('../services/aiAgentAutonomy.service.js');
        await runScheduledAutonomousSweeps();
        return;
      }
      if (typeof job.data.goalId === 'number' && job.data.goalId > 0) {
        const { runQueuedGoal } = await import('../services/aiAgentAutonomy.service.js');
        await runQueuedGoal(job.data.goalId);
        return;
      }
      if (typeof job.data.taskId === 'number' && job.data.taskId > 0) {
        const { runQueuedTask } = await import('../services/aiWorkforce.service.js');
        await runQueuedTask(job.data.taskId);
        return;
      }
      console.warn(`[ai-workforce] job ${job?.id ?? '?'} had no runnable payload (taskId/goalId/sweep) — skipped`);
    },
    {
      connection: getRedisConnection(),
      concurrency: 3,
    },
  );

  worker.on('failed', (job, error) => {
    // Retry accounting lives on the task row. This log is for operators.
    console.error(`[ai-workforce] job ${job?.id ?? '?'} (task ${job?.data?.taskId ?? '?'}) failed:`, error.message);
  });

  return worker;
}
