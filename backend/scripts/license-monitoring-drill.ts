// Isolated loopback stack. Uses only synthetic checkpoints and temporary storage.
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { parse, stringify } from 'yaml';
import { healthyCounts } from '../tests/fixtures/licenseHealth.js';
import { healthSnapshot } from './license-health.js';
import { poll } from './license-alerts.js';
import { publish } from './license-metrics.js';

const loopback = '127.0.0.1';
async function address(server: Server) {
  server.listen(0, loopback);
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw Error('listen failed');
  return `${loopback}:${addr.port}`;
}

let stage = 'setup';
async function drill() {
  const dir = mkdtempSync(join(tmpdir(), 'license-monitor-'));
  const children: ChildProcess[] = [];
  const receipts: string[] = [];
  const receiver = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || req.url !== '/critical') throw Error();
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65536) throw Error();
      }
      const payload = JSON.parse(body);
      for (const alert of payload.alerts) {
        const l = alert.labels;
        if (
          payload.receiver === 'wmpc-critical' &&
          l.alertname === 'WmpcLicenseIncident' &&
          l.signal === 'integrity' &&
          l.severity === 'critical' &&
          l.service === 'licensing'
        )
          receipts.push(alert.status);
      }
      res.writeHead(200).end();
    } catch {
      res.writeHead(400).end();
    }
  });
  const ports = [createServer(), createServer(), createServer()];
  let failure = false;
  function run(bin: string, args: string[]) {
    const child = spawn(bin, args, { cwd: dir, env: { PATH: process.env.PATH }, stdio: 'ignore' });
    children.push(child);
    child.on('error', () => {
      failure = true;
    });
    child.on('exit', () => {
      failure = true;
    });
  }
  async function until(done: () => boolean) {
    const end = Date.now() + 50000;
    while (!done()) {
      if (failure || Date.now() > end) throw Error('stack unavailable');
      await delay(250);
    }
  }
  try {
    const sink = await address(receiver);
    const [node, am, prom] = await Promise.all(ports.map(address));
    const base = join(__dirname, '../../infra/observability');
    const config = parse(readFileSync(join(base, 'alertmanager/alertmanager.yml'), 'utf8'));
    // Retain the actual route matchers and inhibition. Replace every receiver.
    config.route.group_wait = '1s';
    config.route.group_interval = '2s';
    config.receivers = [
      { name: 'wmpc-operations' },
      { name: 'wmpc-critical', webhook_configs: [{ url: `http://${sink}/critical`, send_resolved: true }] },
    ];
    writeFileSync(join(dir, 'am.yml'), stringify(config));
    writeFileSync(
      join(dir, 'prom.yml'),
      stringify({
        global: { scrape_interval: '1s', scrape_timeout: '900ms', evaluation_interval: '1s' },
        rule_files: [join(base, 'prometheus/licensing/alerts.yml')],
        alerting: { alertmanagers: [{ static_configs: [{ targets: [am] }] }] },
        scrape_configs: [{ job_name: 'node', static_configs: [{ targets: [node] }] }],
      }),
    );
    const state = join(dir, 'state'),
      output = join(dir, 'output');
    mkdirSync(state, { mode: 0o700 });
    mkdirSync(output);
    const observe = (invalidRights: number, now: number) =>
      poll(
        1,
        state,
        async () => healthSnapshot({ ...healthyCounts, invalidRights }),
        () => now,
      );
    // Backdate synthetic samples to exercise the real 60-second clean window.
    await observe(1, Date.now() - 90000);
    publish(state, output, '1');
    for (const port of ports) port.close();
    run('node_exporter', [
      `--web.listen-address=${node}`,
      '--collector.disable-defaults',
      '--collector.textfile',
      `--collector.textfile.directory=${output}`,
    ]);
    run('alertmanager', [
      `--web.listen-address=${am}`,
      '--cluster.listen-address=',
      '--config.file=am.yml',
      '--storage.path=am',
    ]);
    run('prometheus', [`--web.listen-address=${prom}`, '--config.file=prom.yml', '--storage.tsdb.path=prom']);
    stage = 'firing';
    await until(() => receipts.includes('firing'));
    stage = 'dashboard';
    // Query each provisioned panel against the running Prometheus instance.
    const dashboard = JSON.parse(readFileSync(join(base, 'grafana/dashboards/wmpc-licensing.json'), 'utf8'));
    let queries = 0;
    for (const panel of dashboard.panels) {
      for (const target of panel.targets) {
        const url = new URL(`http://${prom}/api/v1/${target.range ? 'query_range' : 'query'}`);
        if (target.range) {
          const end = Math.floor(Date.now() / 1000);
          url.searchParams.set('end', String(end));
          url.searchParams.set('start', String(end - 15));
          url.searchParams.set('step', '1');
        }
        url.searchParams.set('query', target.expr);
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3000) });
        const result = (await response.json()) as { status: string; data: { result: unknown[] } };
        if (!response.ok || result.status !== 'success' || !result.data.result.length)
          throw Error('panel query failed');
        queries++;
      }
    }
    if (queries !== 11 || receipts.join(',') !== 'firing') throw Error('incomplete dashboard or early recovery');
    stage = 'recovery';
    const pending = await observe(0, Date.now() - 61000);
    if (pending.ok) throw Error('premature recovery');
    const clean = await observe(0, Date.now());
    if (!clean.ok) throw Error('recovery failed');
    publish(state, output, '1');
    stage = 'resolution';
    await until(() => receipts.includes('resolved'));
    if (receipts.join(',') !== 'firing,resolved') throw Error('receipt order');
    return { ok: true, scope: 'loopback-synthetic', queries, receipts };
  } finally {
    for (const port of [...ports, receiver]) if (port.listening) port.close();
    await Promise.all(
      children.map(async (child) => {
        if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
        const stopped = once(child, 'exit');
        child.kill();
        const timer = setTimeout(() => child.kill('SIGKILL'), 4000);
        try {
          await stopped;
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    rmSync(dir, { recursive: true, force: true });
  }
}

drill()
  .then((result) => console.log(JSON.stringify(result)))
  .catch(() => {
    console.error(JSON.stringify({ ok: false, stage, issue: 'check_stack_binaries_or_receipts' }));
    process.exitCode = 2;
  });
