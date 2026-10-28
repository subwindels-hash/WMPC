// Permanent-failure policy for the notification worker (DB-gated).
//
// A job for a recipient that does not exist, or with a malformed payload, must
// be DISCARDED: one attempt, a failed state with a discard reason, and no
// silent completion. Before this, the worker returned without writing anything
// and the job showed as completed.
import { expect } from 'vitest';
import { getNotificationQueue } from '../src/queue/queue.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, startTestNotificationWorker, uniq } from './dbGate.js';

// Far above any real user id, so it cannot exist in the test database.
const MISSING_USER_ID = 2147483000;

async function waitForTerminal(jobId: string, timeoutMs = 15_000) {
  const queue = getNotificationQueue();
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const job = await queue.getJob(jobId);
    if (job) {
      const state = await job.getState();
      // Re-fetch once terminal: the job object read above may predate the final
      // failedReason write (state and failedReason are not one atomic read).
      if (state === 'completed' || state === 'failed') {
        return { job: (await queue.getJob(jobId)) ?? job, state };
      }
    }
    if (Date.now() > deadline) throw new Error(`job ${jobId} did not reach a terminal state`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

describeDb('notification worker: permanent failures are discarded, not completed', () => {
  let stopWorker: (() => Promise<void>) | null = null;

  beforeAllDb(async () => {
    stopWorker = await startTestNotificationWorker();
  });

  afterAllDb(async () => {
    await stopWorker?.();
  });

  itDb('discards a job whose recipient does not exist, with exactly one attempt', async () => {
    const jobId = `discard-missing-${uniq()}`;
    await getNotificationQueue().add(
      'discard-missing',
      { userId: MISSING_USER_ID, type: 'ORDER', title: 'Missing recipient', body: '', channels: ['IN_APP'] } as never,
      { jobId, attempts: 5, backoff: { type: 'fixed', delay: 50 } },
    );
    const { job, state } = await waitForTerminal(jobId);
    expect(state).toBe('failed');
    expect(job.failedReason).toContain('discarded:recipient_not_found');
    expect(job.attemptsMade).toBe(1);
  });

  itDb('discards a malformed payload instead of retrying it', async () => {
    const jobId = `discard-malformed-${uniq()}`;
    await getNotificationQueue().add(
      'discard-malformed',
      { userId: 'not-a-number', type: 'ORDER', title: '', body: '', channels: ['IN_APP'] } as never,
      { jobId, attempts: 5, backoff: { type: 'fixed', delay: 50 } },
    );
    const { job, state } = await waitForTerminal(jobId);
    expect(state).toBe('failed');
    expect(job.failedReason).toContain('discarded:malformed_payload');
    expect(job.attemptsMade).toBe(1);
  });
});
