// One poll, one private checkpoint. Never sends notifications or performs remediation.
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { databaseCheck } from './license-check.js';
import { findings, healthSnapshot, signals, type Signal, type Severity } from './license-health.js';

const minute = 60_000;
const timestamp = z.int().nonnegative();
// A fixed subset for aggregate monitoring. Old checkpoints acquire these on the next poll.
const telemetry = z.strictObject({
  notices: z.int().nonnegative(),
  hooks: z.int().nonnegative(),
  support: z.int().nonnegative(),
  busy: z.int().nonnegative(),
  unavailable: z.int().nonnegative(),
});
const incident = z.strictObject({
  signal: z.enum(signals),
  severity: z.enum(['warning', 'critical']),
  opened: timestamp,
  emitted: timestamp,
  cleanSince: timestamp.nullable(),
});
type Incident = z.infer<typeof incident>;
const state = z
  .strictObject({
    version: z.literal(1),
    tenantId: z.int().positive().max(2147483647),
    checked: timestamp,
    telemetry: telemetry.nullable().optional(),
    active: z.array(incident).max(signals.length),
  })
  .refine(
    (s) =>
      new Set(s.active.map((i) => i.signal)).size === s.active.length &&
      s.active.every(
        (i) =>
          i.opened <= i.emitted &&
          i.emitted <= s.checked &&
          (i.cleanSince === null || (i.cleanSince >= i.emitted && i.cleanSince <= s.checked)),
      ),
  );
type State = z.infer<typeof state>;
type Event = Pick<Incident, 'signal' | 'severity' | 'opened'> & {
  action: 'open' | 'escalate' | 'remind' | 'resolve';
};

function classify(input: unknown, tenantId: number) {
  const unavailable = { current: new Map<Signal, Severity>([['probe', 'critical']]), sample: null };
  if (!input || typeof input !== 'object' || !('ok' in input)) return unavailable;
  const { ok, ...metrics } = input;
  try {
    const snapshot = healthSnapshot(metrics);
    if (snapshot.tenantId !== tenantId || snapshot.ok !== ok) return unavailable;
    const current = findings(snapshot);
    if (current.has('probe')) return unavailable;
    return {
      current,
      sample: {
        notices: snapshot.dueNotices,
        hooks: snapshot.dueHooks,
        support: snapshot.dueSupportCycles,
        busy: snapshot.deliveryBusy15m,
        unavailable: snapshot.fileUnavailable15m,
      },
    };
  } catch {
    return unavailable;
  }
}

function evaluate(previous: State, input: unknown, now: number) {
  if (previous.checked > now) throw Error('clock regression');
  const { current, sample } = classify(input, previous.tenantId);
  const available = !current.has('probe');
  const active: Incident[] = [];
  const events: Event[] = [];
  for (const signal of signals) {
    const old = previous.active.find((i) => i.signal === signal);
    const severity = current.get(signal);
    if (!old && !severity) continue;
    if (!severity && old) {
      // Missing observations break the recovery streak, never clear an incident.
      const cleanSince = !available ? null : now - previous.checked > 2 * minute ? now : (old.cleanSince ?? now);
      if (cleanSince !== null && now - cleanSince >= minute) {
        events.push({ action: 'resolve', signal, severity: old.severity, opened: old.opened });
      } else active.push({ ...old, cleanSince });
      continue;
    }
    const opened = old?.opened ?? now;
    const level =
      severity === 'critical' || old?.severity === 'critical' || now - opened >= 15 * minute
        ? 'critical'
        : 'warning';
    const action = !old
      ? 'open'
      : level !== old.severity
        ? 'escalate'
        : now - old.emitted >= 30 * minute
          ? 'remind'
          : null;
    if (action) events.push({ action, signal, severity: level, opened });
    active.push({
      signal,
      severity: level,
      opened,
      emitted: action || !old ? now : old.emitted,
      cleanSince: null,
    });
  }
  const next = state.parse({ ...previous, checked: now, active, telemetry: sample });
  return {
    next,
    report: { ok: active.length === 0, available, tenantId: next.tenantId, checked: now, events, active },
  };
}

function load(path: string, tenantId: number, required = false): State {
  let stats;
  try {
    stats = lstatSync(path);
  } catch (error) {
    if (required || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return { version: 1, tenantId, checked: 0, active: [] };
  }
  if (!stats.isFile() || stats.size > 16384 || stats.mode & 0o077) throw Error('invalid checkpoint');
  const previous = state.parse(JSON.parse(readFileSync(path, 'utf8')));
  if (previous.tenantId !== tenantId) throw Error('tenant mismatch');
  return previous;
}

function privateDirectory(directory: string) {
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || dir.mode & 0o077 || dir.uid !== process.getuid?.())
    throw Error('private directory required');
}

export function readCheckpoint(directory: string, tenantId: number) {
  privateDirectory(directory);
  return load(join(directory, `license-${tenantId}.json`), tenantId, true);
}

export async function poll(tenantId: number, directory: string, probe: () => Promise<unknown>, clock = Date.now) {
  privateDirectory(directory);
  const path = join(directory, `license-${tenantId}.json`);
  const lock = path + '.lock';
  const temp = path + '.' + randomUUID();
  mkdirSync(lock, { mode: 0o700 });
  try {
    const previous = load(path, tenantId);
    let input: unknown;
    try {
      input = await probe();
    } catch {
      input = null;
    }
    const { next, report } = evaluate(previous, input, clock());
    writeFileSync(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600, flush: true });
    renameSync(temp, path);
    return report;
  } finally {
    rmSync(temp, { force: true });
    rmdirSync(lock);
  }
}

async function main() {
  const [tenant, directory, ...extra] = process.argv.slice(2);
  if (!/^[1-9]\d{0,9}$/.test(tenant) || +tenant > 2147483647 || !directory || extra.length)
    throw Error('arguments');
  const report = await poll(+tenant, directory, () => databaseCheck('health', tenant));
  console.log(JSON.stringify(report));
  process.exitCode = !report.available ? 2 : report.ok ? 0 : 1;
}
if (require.main === module)
  main().catch(() => {
    console.error(JSON.stringify({ ok: false, available: false, issue: 'alert_check_unavailable' }));
    process.exitCode = 2;
  });
