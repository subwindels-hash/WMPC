import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Sweep scheduler wiring.
 *
 * A stray `}` closed `startSweepSchedulers()` early, so the last five
 * scheduler blocks sat at MODULE TOP LEVEL instead of inside the function.
 * Consequences, both verified before the fix:
 *
 *  1. Importing the module for any reason started 5 `setInterval` loops —
 *     including under `NODE_ENV=test`, defeating the `NODE_ENV !== 'test'`
 *     guard in `src/index.ts` that keeps background work out of tests.
 *  2. Those five sweeps (campaign/promotion activation, gift-card expiry
 *     reminders, gift-card merchant authorization expiry + webhook delivery,
 *     gift-card expiration) were never started by the intended entry point,
 *     so `startSweepSchedulers()` registered 6 loops where it should have
 *     registered 11.
 *
 * These tests assert the BEHAVIOUR (timer registration), not the presence of
 * a substring — a grep-style assertion passes happily while the code is
 * orphaned at module scope, which is exactly how this survived.
 */

const SWEEPS = 'src/jobs/sweeps.job.ts';

// The module pulls in the Prisma-backed service graph at import time.
process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

/** Import the module with `setInterval` stubbed, counting timers created. */
async function timersStartedByImport(): Promise<number> {
  let count = 0;
  const spy = vi.spyOn(globalThis, 'setInterval').mockImplementation(((): unknown => {
    count += 1;
    return { unref: () => undefined } as unknown as NodeJS.Timeout;
  }) as typeof setInterval);
  vi.resetModules();
  await import('../src/jobs/sweeps.job.js');
  // Let any floating dynamic import() chains settle.
  await new Promise((resolve) => setTimeout(resolve, 250));
  spy.mockRestore();
  return count;
}

describe('sweep schedulers are wired to the entry point, not to module import', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('starts NO background timers merely by importing the module', async () => {
    // Before the fix this was 5.
    expect(await timersStartedByImport()).toBe(0);
  });

  it('honours the NODE_ENV=test guard that src/index.ts relies on', async () => {
    const prior = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      // src/index.ts only calls startWorkers() when NODE_ENV !== 'test'. That
      // guard is worthless if importing the module schedules work anyway.
      expect(await timersStartedByImport()).toBe(0);
    } finally {
      process.env.NODE_ENV = prior;
    }
  });

  it('registers every sweep when startSweepSchedulers() is called', async () => {
    let count = 0;
    const spy = vi.spyOn(globalThis, 'setInterval').mockImplementation(((): unknown => {
      count += 1;
      return { unref: () => undefined } as unknown as NodeJS.Timeout;
    }) as typeof setInterval);
    vi.resetModules();
    const mod = await import('../src/jobs/sweeps.job.js');
    count = 0; // ignore anything import-time (asserted to be 0 above)
    mod.startSweepSchedulers();
    await new Promise((resolve) => setTimeout(resolve, 250));
    spy.mockRestore();

    // 6 were reachable before the fix; the 5 orphaned ones bring it to 11.
    expect(count).toBe(11);
  });

  it('keeps the previously orphaned sweeps inside the function body', () => {
    const src = fs.readFileSync(path.resolve(SWEEPS), 'utf8');
    const start = src.indexOf('export function startSweepSchedulers');
    expect(start).toBeGreaterThanOrEqual(0);
    const after = src.slice(start);

    // The function must close exactly once...
    const closingBraces = [...after.matchAll(/^\}/gm)];
    expect(closingBraces).toHaveLength(1);

    // ...and every sweep must live BEFORE that close. Counting braces alone is
    // not enough: the broken version also had exactly one `^}` — it was just
    // in the wrong place, with the remaining sweeps stranded after it.
    const body = after.slice(0, closingBraces[0].index);
    const stranded = after.slice(closingBraces[0].index);

    for (const sweep of [
      'activateScheduledCampaigns',
      'activateScheduledPromotions',
      'sendExpiryReminders',
      'expireAuthorizationsSweep',
      'processWebhookQueue',
      'expireGiftCardsSweep',
    ]) {
      expect(body).toContain(sweep);
    }
    // Nothing executable may trail the function.
    expect(stranded).not.toContain('setInterval(');
  });

  it('leaves every scheduler unref()d so it cannot hold the process open', () => {
    const src = fs.readFileSync(path.resolve(SWEEPS), 'utf8');
    const intervals = (src.match(/setInterval\(/g) ?? []).length;
    const unrefs = (src.match(/\.unref\(\)/g) ?? []).length;
    expect(intervals).toBeGreaterThan(0);
    expect(unrefs).toBe(intervals);
  });
});
