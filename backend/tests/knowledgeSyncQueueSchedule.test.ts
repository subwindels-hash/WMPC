import { beforeEach, describe, expect, it, vi } from 'vitest';

const { upsertJobScheduler } = vi.hoisted(() => ({
  upsertJobScheduler: vi.fn(),
}));

vi.mock('../src/queue/queueProducers.js', () => ({
  getKnowledgeSyncQueue: () => ({ upsertJobScheduler }),
}));

import {
  KNOWLEDGE_SWEEP_INTERVAL_MS,
  scheduleKnowledgeSyncSweep,
} from '../src/jobs/knowledgeSync.job.js';

describe('knowledge-sync repeat scheduler', () => {
  beforeEach(() => {
    upsertJobScheduler.mockReset().mockResolvedValue(undefined);
  });

  it('upserts the one namespace-scoped sweep schedule using BullMQ 6 scheduler options', async () => {
    await scheduleKnowledgeSyncSweep();

    expect(upsertJobScheduler).toHaveBeenCalledOnce();
    expect(upsertJobScheduler).toHaveBeenCalledWith(
      'knowledge-sync-sweep',
      { every: KNOWLEDGE_SWEEP_INTERVAL_MS },
      {
        name: 'sweep',
        data: { reason: 'schedule' },
        opts: { removeOnComplete: { count: 50 } },
      },
    );
  });
});
