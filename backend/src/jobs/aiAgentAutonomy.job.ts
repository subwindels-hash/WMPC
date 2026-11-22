import type { Queue } from 'bullmq';
import { getAiWorkforceQueue } from '../queue/queueProducers.js';

// ============================================================
// AI Agent Ecosystem — autonomous sweep scheduler (2026-11-21)
//
// The command center can always run a sweep manually (POST
// /ai-workforce/sweep). This job makes the ecosystem genuinely
// self-monitoring: one repeatable BullMQ job on the EXISTING
// ai-workforce queue runs `runAutonomousSweep(null)` on a fixed
// cadence, following the knowledgeSync.job.ts pattern
// (upsertJobScheduler — replicas converge on one schedule, never
// duplicate timers).
//
// Opt-in and operator-controlled:
//   AI_WORKFORCE_ASYNC=true              the worker must be running
//   AI_AUTONOMY_SWEEP_MINUTES=<1..1440>  the sweep cadence; unset,
//                                        0 or invalid disables it
//
// The job payload is handled by aiWorkforce.worker.ts ({sweep:true});
// a sweep is halt-gated and read-only over marketplace data — writes
// are confined to findings, goals (plan-approval-gated) and memory.
// ============================================================

export const AI_SWEEP_SCHEDULER_ID = 'ai-autonomy-sweep';

/** Hard ceiling: one day. Sweeps are monitoring, not a busy loop. */
export const AI_SWEEP_MAX_MINUTES = 1440;

/**
 * Parse the cadence env value. Pure so the operator contract is
 * unit-testable: unset / empty / '0' / negative / non-numeric / above
 * the ceiling all mean "disabled" (null) rather than a guess.
 */
export function sweepIntervalMinutes(value: string | undefined): number | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const minutes = Math.floor(parsed);
  if (minutes < 1 || minutes > AI_SWEEP_MAX_MINUTES) return null;
  return minutes;
}

/**
 * Schedule the repeatable sweep. Safe to call on every boot: the fixed
 * scheduler id means every replica upserts the SAME cadence instead of
 * creating duplicate timers, and disabling the sweep later (unset env)
 * is done by removing the scheduler, not leaving a stale timer behind.
 */
export async function scheduleAiAutonomySweep(envValue: string | undefined = process.env.AI_AUTONOMY_SWEEP_MINUTES): Promise<'scheduled' | 'removed' | 'disabled'> {
  const minutes = sweepIntervalMinutes(envValue);
  const queue = getAiWorkforceQueue() as Queue & {
    removeJobScheduler?: (id: string) => Promise<boolean>;
  };
  if (minutes == null) {
    // Environment opted out: make sure a previously scheduled repeatable
    // sweep (e.g. left over from an older config) is not still firing.
    if (typeof queue.removeJobScheduler === 'function') {
      await queue.removeJobScheduler(AI_SWEEP_SCHEDULER_ID).catch(() => false);
    }
    return 'disabled';
  }
  await queue.upsertJobScheduler(
    AI_SWEEP_SCHEDULER_ID,
    { every: minutes * 60 * 1000 },
    {
      name: 'autonomous-sweep',
      data: { sweep: true, taskId: 0 },
      opts: { removeOnComplete: { count: 20 }, removeOnFail: { count: 50 } },
    },
  );
  console.log(`[ai-autonomy] repeatable sweep scheduled every ${minutes} min`);
  return 'scheduled';
}
