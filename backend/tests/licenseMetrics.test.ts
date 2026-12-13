import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { poll } from '../scripts/license-alerts.js';
import { healthSnapshot, signals } from '../scripts/license-health.js';
import { exposition, publish } from '../scripts/license-metrics.js';
import { healthyCounts } from './fixtures/licenseHealth.js';

let root: string, state: string, out: string;
const now = 1_800_000_000_000;
const check = (tenantId: number, patch: Partial<typeof healthyCounts>, at = now) =>
  poll(
    tenantId,
    state,
    async () => healthSnapshot({ ...healthyCounts, tenantId, ...patch }),
    () => at,
  );
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'license-metrics-'));
  state = join(root, 'state');
  out = join(root, 'out');
  mkdirSync(state, { mode: 0o700 });
  mkdirSync(out);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('aggregates only approved tenants and keeps all labels bounded', async () => {
  await check(92345, { dueNotices: 5, deadHooks: 1, deliveryBusy15m: 2 }, now - 120000);
  await check(82829, { dueNotices: 3, deadHooks: 1, invalidRights: 1 });
  await check(333, { dueNotices: 99 });
  const data = exposition(state, '92345,82829', now);
  expect(data).toContain('wmpc_license_monitored 2\n');
  expect(data).toContain('wmpc_license_affected 2\n');
  expect(data).toContain('wmpc_license_oldest_poll_seconds 1799999880');
  expect(data).toContain('wmpc_license_incidents{signal="hooks",severity="warning"} 2');
  expect(data).toContain('wmpc_license_incidents{signal="integrity",severity="critical"} 1');
  expect(data).toContain('wmpc_license_due{queue="notices"} 8');
  expect(data).toContain('wmpc_license_delivery_errors_15m{reason="busy"} 2');
  expect(data.match(/^wmpc_license_incidents\{/gm)).toHaveLength(signals.length * 2);
  expect(data).not.toMatch(/tenant|92345|82829|333/);
});
it('retains recovering incidents, then zeros the same series on confirmed recovery', async () => {
  await check(1, { invalidRights: 1 }, now - 120000);
  await check(1, {}, now - 60000);
  expect(exposition(state, '1', now)).toContain('wmpc_license_recovering 1');
  await check(1, {});
  expect(exposition(state, '1', now)).toContain(
    'wmpc_license_incidents{signal="integrity",severity="critical"} 0',
  );
});
it('does not publish partial queue totals on a probe outage', async () => {
  await check(1, { dueHooks: 1 });
  await poll(
    2,
    state,
    async () => null,
    () => now,
  );
  const data = exposition(state, '1,2', now);
  expect(data).toContain('wmpc_license_reporting 1');
  expect(data).toContain('wmpc_license_incidents{signal="probe",severity="critical"} 1');
  expect(data).not.toMatch(/wmpc_license_due|delivery_errors/);
});
it('preserves the last file on incomplete, invalid or untrusted input, without refreshing timestamps', async () => {
  await check(1, {});
  publish(state, out, '1', now);
  const snapshot = readFileSync(join(out, 'wmpc-license.prom'), 'utf8');
  for (const roster of ['', '1,', '1,2', '1,1', '01', '0', '1.0', '../1'])
    expect(() => publish(state, out, roster, now + 1000)).toThrow();
  expect(() => publish(state, out, '1', now - 1)).toThrow();
  expect(() => publish(state, state, '1', now)).toThrow();
  writeFileSync(join(state, 'license-1.json'), 'broken');
  expect(() => publish(state, out, '1', now + 60000)).toThrow();
  expect(readdirSync(out)).toEqual(['wmpc-license.prom']);
  expect(readFileSync(join(out, 'wmpc-license.prom'), 'utf8')).toBe(snapshot);
});
