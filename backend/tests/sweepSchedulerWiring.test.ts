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

    // 6 were reachable before the fix; the 5 orphaned ones brought it to 11,
    // the SMM panel status sweep (2026-08-19) made 12, SMM phase 2 added the
    // subscription + average-completion-time sweeps (14), the Nigerian
    // provider-health rollup makes 15, Session 38 gift-card trade/payout
    // reconciliation makes 16, the Public Gift Card API hardening
    // (2026-10-24) developer webhook retry sweep makes 17, and the pharmacy &
    // healthcare compliance sweep (2026-10-25: licence expiry, batch expiry,
    // prescription retention) makes 18, the gift-card exchange-rate +
    // denomination-ladder sweep (2026-10-26) makes 19, and the vendor-invoice
    // overdue sweep (2026-10-27: SENT/VIEWED/PARTIALLY_PAID past due_date ->
    // OVERDUE, both parties reminded once) makes 20, the invoice-payment
    // recovery sweep (2026-10-27: re-apply SUCCESS invoice transactions whose
    // balance update failed) makes 21, and the website content index sweep
    // (2026-10-30: scheduled CMS/builder publish sync + static overlay
    // recovery) makes 22.
    // 22 -> 25 (2026-11-09: Visitor Intelligence expiry (60s), rollup (5m)
    // and retention (24h) schedulers inside startSweepSchedulers()).
    // License notifications, webhooks, monthly mandates and daily observations
    // makes 29; 30 (2026-12-14): unverified registration expiry — the daily
    // cleanupUnverified() pass added with mandatory email verification.
    // 31 (2026-12-18): visual-index backfill — the 5-minute sweep (first pass
    // 20s after boot) that re-probes and re-indexes missing product images so
    // the image-search mode reports coverage honestly instead of "no product
    // images are indexed yet" after an import or a probe outage.
    expect(count).toBe(31);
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
      // Campaign/promotion activation now delegates to runCampaignDispatcher
      // (see the dispatcher test below) rather than inlining the two calls.
      'runCampaignDispatcher',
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
    const timeouts = (src.match(/setTimeout\(/g) ?? []).length;
    const schedulers = intervals + timeouts;
    const unrefs = (src.match(/\.unref\(\)/g) ?? []).length;
    expect(intervals).toBeGreaterThan(0);
    expect(unrefs).toBe(schedulers);
  });

  it('unref()s EVERY scheduler across jobs and queue, with no outlier', () => {
    // subscriptionRenewal.job.ts scheduled a 24h sweep without unref(), so a
    // referenced timer kept the event loop alive and blocked graceful
    // shutdown. It was the only file breaking the convention.
    //
    // A scheduler is a setTimeout as much as a setInterval: instantWithdrawal
    // and vendorPayout prime their first tick with a short setTimeout(...).unref()
    // so a restart does not wait a whole period before catching up. Counting
    // only setInterval made those two correct files look like outliers (1
    // interval against 2 unrefs), while a genuinely referenced setTimeout — the
    // same shutdown-blocking bug the test exists for — would have passed
    // unnoticed. Both handles are counted, so the invariant is the one the test
    // name states: every scheduler in src/jobs and src/queue is unref'd.
    const dirs = ['src/jobs', 'src/queue'];
    const offenders: string[] = [];
    for (const dir of dirs) {
      for (const file of fs.readdirSync(path.resolve(dir))) {
        if (!file.endsWith('.ts')) continue;
        const rel = `${dir}/${file}`;
        const src = fs.readFileSync(path.resolve(rel), 'utf8');
        const intervals = (src.match(/setInterval\(/g) ?? []).length;
        const timeouts = (src.match(/setTimeout\(/g) ?? []).length;
        const schedulers = intervals + timeouts;
        const unrefs = (src.match(/\.unref\(\)/g) ?? []).length;
        if (schedulers > 0 && unrefs !== schedulers) {
          offenders.push(`${rel} (${intervals} setInterval, ${timeouts} setTimeout, ${unrefs} unref)`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('routes campaign/promotion activation through the dispatcher, not a copy', () => {
    // campaignDispatcher.job.ts had an identical body but nothing ever called
    // its startCampaignDispatcher() — dead code shadowing the sweep. The sweep
    // now delegates to it so there is one definition, not two that can drift.
    const sweeps = fs.readFileSync(path.resolve(SWEEPS), 'utf8');
    expect(sweeps).toContain('runCampaignDispatcher');
    // The sweep must not re-implement the pair inline any more.
    expect(sweeps).not.toContain('activateScheduledCampaigns');
    expect(sweeps).not.toContain('activateScheduledPromotions');

    const dispatcher = fs.readFileSync(path.resolve('src/jobs/campaignDispatcher.job.ts'), 'utf8');
    expect(dispatcher).toContain('activateScheduledCampaigns');
    expect(dispatcher).toContain('activateScheduledPromotions');
  });
});
