// Aggregate only the approved checkpoint roster. Never enumerate unrelated files.
import { randomUUID } from 'node:crypto';
import { chmodSync, lstatSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { readCheckpoint } from './license-alerts.js';
import { signals } from './license-health.js';

export function exposition(directory: string, roster: string, now = Date.now()) {
  const ids = roster.split(',');
  if (
    ids.length > 1000 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)
  )
    throw Error('invalid roster');
  const states = ids.map((id) => readCheckpoint(directory, Number(id)));
  if (states.some((s) => !s.checked || s.checked > now)) throw Error('invalid checkpoint time');
  const incidents = states.flatMap((s) => s.active);
  const lines: string[] = [];
  function gauge(key: string, value: number) {
    lines.push(`# TYPE wmpc_license_${key} gauge`, `wmpc_license_${key} ${value}`);
  }
  gauge('monitored', states.length);
  gauge('affected', states.filter((s) => s.active.length).length);
  gauge('published_seconds', Math.floor(now / 1000));
  gauge('oldest_poll_seconds', Math.floor(Math.min(...states.map((s) => s.checked)) / 1000));
  gauge('recovering', incidents.filter((i) => i.cleanSince !== null).length);
  // Do not report partial totals as a drop in backlog during a probe outage.
  const samples = states.flatMap((s) => (s.telemetry ? [s.telemetry] : []));
  gauge('reporting', samples.length);
  if (samples.length === states.length) {
    lines.push('# TYPE wmpc_license_due gauge');
    for (const queue of ['notices', 'hooks', 'support'] as const)
      lines.push(`wmpc_license_due{queue="${queue}"} ${samples.reduce((total, s) => total + s[queue], 0)}`);
    lines.push('# TYPE wmpc_license_delivery_errors_15m gauge');
    for (const reason of ['busy', 'unavailable'] as const)
      lines.push(
        `wmpc_license_delivery_errors_15m{reason="${reason}"} ${samples.reduce((total, s) => total + s[reason], 0)}`,
      );
  }
  lines.push('# TYPE wmpc_license_incidents gauge');
  for (const signal of signals)
    for (const severity of ['warning', 'critical']) {
      const count = incidents.filter((i) => i.signal === signal && i.severity === severity).length;
      lines.push(`wmpc_license_incidents{signal="${signal}",severity="${severity}"} ${count}`);
    }
  return lines.join('\n') + '\n';
}

export function publish(directory: string, output: string, roster: string, now = Date.now()) {
  const data = exposition(directory, roster, now);
  const dest = realpathSync(output),
    source = realpathSync(directory);
  if (
    !lstatSync(output).isDirectory() ||
    dest === source ||
    dest.startsWith(source + sep) ||
    source.startsWith(dest + sep)
  )
    throw Error('separate output required');
  const path = join(dest, 'wmpc-license.prom');
  const temp = path + '.' + randomUUID();
  try {
    writeFileSync(temp, data, { flag: 'wx', mode: 0o600, flush: true });
    chmodSync(temp, 0o644);
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

if (require.main === module) {
  try {
    const [directory, output, ...extra] = process.argv.slice(2);
    if (!directory || !output || extra.length) throw Error('arguments');
    publish(directory, output, process.env.LICENSE_MONITOR_TENANTS ?? '');
    console.log(JSON.stringify({ ok: true }));
  } catch {
    console.error(JSON.stringify({ ok: false, issue: 'metrics_unavailable' }));
    process.exitCode = 2;
  }
}
