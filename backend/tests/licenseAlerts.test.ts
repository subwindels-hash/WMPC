import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { poll } from '../scripts/license-alerts.js';
import { healthSnapshot } from '../scripts/license-health.js';
import { healthyCounts } from './fixtures/licenseHealth.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'licensing-alerts-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const check = (seconds: number, patch: Partial<typeof healthyCounts> = {}) => {
  const snapshot = healthSnapshot({ ...healthyCounts, ...patch });
  return poll(
    snapshot.tenantId,
    dir,
    async () => snapshot,
    () => seconds * 1000,
  );
};

it.each([
  [{ invalidRights: 1 }, 'integrity', 'critical'],
  [{ ownershipGaps: 1 }, 'integrity', 'critical'],
  [{ duplicateOrdinals: 1 }, 'integrity', 'critical'],
  [{ overCap: 1 }, 'integrity', 'critical'],
  [{ pendingCancellations: 1 }, 'refunds', 'warning'],
  [{ refundReviewUnits: 1 }, 'refunds', 'warning'],
  [{ failedNotices: 1 }, 'notices', 'warning'],
  [{ dueNotices: 1, oldestDueSeconds: 301 }, 'notices', 'warning'],
  [{ deadHooks: 1 }, 'hooks', 'warning'],
  [{ dueHooks: 1, oldestHookSeconds: 301 }, 'hooks', 'warning'],
  [{ dueSupportCycles: 1, oldestSupportSeconds: 301 }, 'support', 'warning'],
  [{ deliveryBusy15m: 1 }, 'delivery', 'warning'],
  [{ fileUnavailable15m: 1 }, 'delivery', 'warning'],
] as const)('routes %j to %s', async (patch, signal, severity) => {
  expect(await check(0, patch)).toMatchObject({
    ok: false,
    available: true,
    events: [{ action: 'open', signal, severity }],
  });
});
it('deduplicates across polls, escalates once, reminds and independently resolves', async () => {
  const gap = { paidOrderGaps: 1, oldestGapSeconds: 300 };
  expect((await check(0, gap)).events).toMatchObject([{ signal: 'issuance', severity: 'warning' }]);
  expect((await check(1, gap)).events).toEqual([]);
  expect((await check(2, { ...gap, oldestGapSeconds: 301, deadHooks: 1 })).events).toMatchObject([
    { action: 'escalate', signal: 'issuance', severity: 'critical' },
    { action: 'open', signal: 'hooks' },
  ]);
  expect((await check(62, { deadHooks: 1 })).ok).toBe(false);
  expect((await check(122, { deadHooks: 2 })).events).toMatchObject([{ action: 'resolve', signal: 'issuance' }]);
  expect((await check(901, { deadHooks: 2 })).events).toEqual([]);
  expect((await check(902, { deadHooks: 2 })).events).toMatchObject([
    { action: 'escalate', signal: 'hooks', severity: 'critical' },
  ]);
  expect((await check(2701, { deadHooks: 2 })).events).toEqual([]);
  expect((await check(2702, { deadHooks: 2 })).events).toMatchObject([{ action: 'remind', signal: 'hooks' }]);
});
it('requires spaced, recent healthy checks and resets on recurrence, outage and missed polls', async () => {
  await check(0, { deadHooks: 1 });
  await check(60);
  expect((await check(119)).ok).toBe(false);
  expect((await check(120, { deadHooks: 1 })).events).toEqual([]);
  await check(180);
  const down = await poll(
    1,
    dir,
    async () => {
      throw Error('private database details');
    },
    () => 240000,
  );
  expect(JSON.stringify(down)).not.toContain('private');
  expect(down).toMatchObject({ available: false, events: [{ signal: 'probe', action: 'open' }] });
  expect((await check(300)).active).toHaveLength(2);
  expect((await check(421)).events).toEqual([]);
  expect(await check(481)).toMatchObject({
    ok: true,
    active: [],
    events: [
      { action: 'resolve', signal: 'probe' },
      { action: 'resolve', signal: 'hooks' },
    ],
  });
  expect((await check(541)).events).toEqual([]);
});
it('rejects mismatched, inconsistent, malformed and forged readings without clearing prior alerts', async () => {
  await check(0, { deadHooks: 1 });
  for (const input of [
    null,
    { ok: true },
    { ...healthyCounts, tenantId: 2, ok: true },
    { ...healthyCounts, deadHooks: 1, ok: true },
    { ...healthyCounts, expiredHookLeases: 1, ok: false },
    { ...healthyCounts, ok: true, extra: 'private' },
  ]) {
    const result = await poll(
      1,
      dir,
      async () => input,
      () => 60000,
    );
    expect(result.available).toBe(false);
    expect(result.active.map((a) => a.signal)).toEqual(['probe', 'hooks']);
  }
});
it('keeps state private and isolated per tenant and refuses corrupt or time-reversed checkpoints', async () => {
  await check(100, { deliveryBusy15m: 1 });
  expect((await check(0, { tenantId: 2, grantConflicts15m: 3, supportReviews: 2 })).ok).toBe(true);
  const path = join(dir, 'license-1.json');
  expect(statSync(path).mode & 0o777).toBe(0o600);
  const before = readFileSync(path, 'utf8');
  await expect(check(99)).rejects.toThrow();
  expect(readFileSync(path, 'utf8')).toBe(before);
  writeFileSync(path, 'broken');
  await expect(check(101)).rejects.toThrow();
  expect(readFileSync(path, 'utf8')).toBe('broken');
  chmodSync(dir, 0o755);
  await expect(check(101, { tenantId: 2 })).rejects.toThrow('private');
});
it('serializes the probe and checkpoint without stealing an existing lock', async () => {
  const other = vi.fn();
  const first = poll(1, dir, async () => {
    await expect(poll(1, dir, other)).rejects.toMatchObject({ code: 'EEXIST' });
    return healthSnapshot(healthyCounts);
  });
  expect((await first).ok).toBe(true);
  expect(other).not.toHaveBeenCalled();
  expect(readdirSync(dir)).toEqual(['license-1.json']);
});

it('fails closed without printing arguments or creating state for invalid CLI scope', () => {
  const run = (tenant: string) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'scripts/license-alerts.ts', tenant, dir], {
      env: { ...process.env, DATABASE_URL: '' },
      encoding: 'utf8',
      timeout: 5000,
    });
  const invalid = run('private-input');
  expect(invalid.status).toBe(2);
  expect(invalid.stdout).toBe('');
  expect(JSON.parse(invalid.stderr)).toEqual({ ok: false, available: false, issue: 'alert_check_unavailable' });
  expect(readdirSync(dir)).toEqual([]);
  const missing = run('1');
  expect(missing.status).toBe(2);
  expect(JSON.parse(missing.stdout)).toMatchObject({
    available: false,
    events: [{ signal: 'probe', action: 'open' }],
  });
  expect(JSON.parse(run('1').stdout).events).toEqual([]);
}, 20000);
