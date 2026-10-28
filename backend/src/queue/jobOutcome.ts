// Job outcome policy for every BullMQ worker.
//
// Three outcomes, applied consistently:
//   completed   — the job's processing contract was satisfied.
//   retried     — a transient error (DB/network/provider). BullMQ retries with
//                 backoff until `attempts` is exhausted.
//   discarded   — a PERMANENT problem that retrying cannot fix (recipient does
//                 not exist, malformed payload). Thrown as UnrecoverableError:
//                 no further attempts, the job lands in the failed set (the
//                 dead-letter store, inspectable and re-runnable from the queue
//                 dashboard) and is logged with a DISCARD line.
//
// Silent completion for an invalid job is never allowed: that was the defect
// that hid unknown-user jobs. Logs carry ids and a reason only — never payload
// bodies, tokens, PINs or contact details.

import { UnrecoverableError, type Job } from 'bullmq';

export type JobOutcomeKind = 'completed' | 'retried' | 'discarded' | 'dead_lettered';

const counters = new Map<string, number>();

function bump(queue: string, outcome: JobOutcomeKind): void {
  const key = `${queue}:${outcome}`;
  counters.set(key, (counters.get(key) ?? 0) + 1);
}

/** Snapshot of outcome counters, keyed `<queue>:<outcome>`. In-process only. */
export function jobOutcomeSnapshot(): Record<string, number> {
  return Object.fromEntries([...counters.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export function recordJobCompleted(queue: string): void {
  bump(queue, 'completed');
}

/**
 * Throw from a processor when the job can never succeed. Logs, counts, and
 * returns the error for the caller to throw (`throw discardJob(...)`).
 */
export function discardJob(
  queue: string,
  job: Pick<Job, 'id' | 'name'>,
  reason: string,
  detail: Record<string, string | number | boolean | null | undefined> = {},
): UnrecoverableError {
  bump(queue, 'discarded');
  const fields = Object.entries(detail)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(' ');
  console.error(`[queue] DISCARD queue=${queue} job=${job.id ?? '?'} name=${job.name} reason=${reason}${fields ? ` ${fields}` : ''}`);
  return new UnrecoverableError(`discarded:${reason}`);
}

/**
 * Call from a worker's `failed` listener. Classifies the terminal failure so
 * dead-lettering is visible in metrics. Transient failures that still have
 * attempts left are counted as retried.
 */
export function classifyFailedJob(queue: string, job: Job | undefined, err: Error): void {
  if (err instanceof UnrecoverableError) return; // already counted by discardJob
  const attempts = job?.opts?.attempts ?? 1;
  if (job && job.attemptsMade < attempts) bump(queue, 'retried');
  else bump(queue, 'dead_lettered');
}
