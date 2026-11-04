import { Queue, Worker, Job } from 'bullmq';
import { QUEUES } from '../queue/queueNames.js';
import { getRedisConnection } from '../queue/queueConnection.js';
import { getKnowledgeSyncQueue } from '../queue/queueProducers.js';

/**
 * Website AI knowledge synchronization worker (docs/AI_KNOWLEDGE_SYSTEM.md §9).
 *
 * The index has always been synchronized by an in-process scheduler that holds a
 * PostgreSQL advisory lease, which is safe but ties the work to whichever API
 * process happens to be alive. This worker moves that work onto the shared Redis
 * queue layer, so:
 *
 *   • a deploy/restart no longer skips a sweep;
 *   • retries and dead-lettering come from BullMQ instead of the in-house
 *     failure registry (which still backs the admin console);
 *   • one queue namespace covers every replica.
 *
 * Both paths run the SAME `runWebsiteContentSyncSweep()` implementation, which
 * takes a Postgres advisory lock and respects `minSweepIntervalMs`. Running the
 * worker alongside the in-process scheduler therefore cannot double-index: the
 * second caller returns `skipped`.
 *
 * Enabled with `KNOWLEDGE_SYNC_QUEUE=true`. Off by default so existing
 * deployments keep their current behaviour unchanged.
 */

export type KnowledgeSyncJobName = 'sweep' | 'reindex' | 'retry-failed';

export interface KnowledgeSyncJobPayload {
  /** Force a full rebuild instead of a sweep (job name 'reindex'). */
  fullReindex?: boolean;
  /** Force retrying failed operations even if their backoff has not elapsed. */
  force?: boolean;
  reason?: string;
}

/** Repeatable sweep: same 2-minute cadence the in-process scheduler uses. */
export const KNOWLEDGE_SWEEP_INTERVAL_MS = 2 * 60 * 1000;

export async function scheduleKnowledgeSyncSweep(): Promise<void> {
  const queue: Queue = getKnowledgeSyncQueue();
  // One scheduler ID per queue namespace means replicas agreeing on the
  // schedule upsert the same cadence rather than creating duplicate timers.
  await queue.upsertJobScheduler(
    'knowledge-sync-sweep',
    { every: KNOWLEDGE_SWEEP_INTERVAL_MS },
    {
      name: 'sweep',
      data: { reason: 'schedule' } satisfies KnowledgeSyncJobPayload,
      opts: { removeOnComplete: { count: 50 } },
    },
  );
  console.log(`[knowledge-sync] repeatable sweep scheduled every ${KNOWLEDGE_SWEEP_INTERVAL_MS / 1000}s`);
}

/** Enqueue a one-off rebuild (admin console / CLI). Returns the job id. */
export async function enqueueKnowledgeReindex(reason = 'manual'): Promise<string | undefined> {
  const job = await getKnowledgeSyncQueue().add('reindex', { fullReindex: true, reason } satisfies KnowledgeSyncJobPayload, {
    jobId: `knowledge-reindex-${Date.now()}`,
  });
  return job.id;
}

/** Enqueue a retry pass for failed indexing operations. */
export async function enqueueKnowledgeRetry(force = true): Promise<string | undefined> {
  const job = await getKnowledgeSyncQueue().add('retry-failed', { force, reason: 'manual' } satisfies KnowledgeSyncJobPayload, {
    jobId: `knowledge-retry-${Date.now()}`,
  });
  return job.id;
}

async function processKnowledgeJob(job: Job<KnowledgeSyncJobPayload>): Promise<Record<string, unknown>> {
  const { runWebsiteContentSyncSweep, reindexAllWebsiteContent, retryFailedWebsiteIndexOps } = await import(
    '../services/websiteContentIndex.service.js'
  );

  if (job.name === 'reindex') {
    const result = await reindexAllWebsiteContent();
    console.log(
      `[knowledge-sync] full rebuild (job ${job.id}): indexed=${result.indexed} unchanged=${result.unchanged} deactivated=${result.deactivated}`,
    );
    return { kind: 'reindex', ...result };
  }

  if (job.name === 'retry-failed') {
    const result = await retryFailedWebsiteIndexOps({ force: Boolean(job.data?.force) });
    console.log(
      `[knowledge-sync] retry (job ${job.id}): attempted=${result.attempted} succeeded=${result.succeeded} failing=${result.stillFailing}`,
    );
    return { kind: 'retry', ...result };
  }

  // Default: the same sweep the in-process scheduler runs. The advisory lease
  // makes a duplicate trigger harmless.
  const result = await runWebsiteContentSyncSweep({ minSweepIntervalMs: 90_000 });
  if (result.skipped) return { kind: 'sweep', skipped: result.skipReason };
  if (
    result.fullReindexRan ||
    result.overlayIndexed > 0 ||
    result.scheduled.promoted > 0 ||
    result.scheduled.deactivated > 0 ||
    result.retried.succeeded > 0
  ) {
    console.log(
      `[knowledge-sync] sweep: fullReindex=${result.fullReindexRan} overlay=${result.overlayIndexed} promoted=${result.scheduled.promoted} deactivated=${result.scheduled.deactivated} retried=${result.retried.succeeded}`,
    );
  }
  return { kind: 'sweep', ...result };
}

let knowledgeWorker: Worker<KnowledgeSyncJobPayload> | null = null;

export function startKnowledgeSyncWorker(): Worker<KnowledgeSyncJobPayload> {
  if (knowledgeWorker) return knowledgeWorker;
  knowledgeWorker = new Worker<KnowledgeSyncJobPayload>(QUEUES.knowledgeSync, processKnowledgeJob, {
    connection: getRedisConnection(),
    // One sweep at a time per worker; the database lease coordinates replicas.
    concurrency: 1,
  });

  knowledgeWorker.on('failed', (job, error) => {
    console.error(
      `[knowledge-sync] job ${job?.id ?? 'unknown'} (${job?.name ?? 'unknown'}) failed after ${job?.attemptsMade ?? 0} attempt(s): ${error.message}`,
    );
  });
  return knowledgeWorker;
}

export async function stopKnowledgeSyncWorker(): Promise<void> {
  if (!knowledgeWorker) return;
  await knowledgeWorker.close();
  knowledgeWorker = null;
}
