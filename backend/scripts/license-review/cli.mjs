import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { tasks, schemas } from './evidence.mjs';
import { snapshot, backend, fingerprint } from './store.mjs';
import { releaseReview } from './report.mjs';

function collect() {
  if (
    process.platform !== 'linux' ||
    process.arch !== 'x64' ||
    !process.getuid() ||
    ['.env', '.env.test', '.env.local', '.env.test.local'].some((name) => existsSync(resolve(backend, name)))
  )
    throw Error();
  const record = {
    profile: 'licensing-inputs-v1',
    startedAt: new Date().toISOString(),
    source: fingerprint(),
    results: {},
  };
  mkdirSync(dirname(snapshot), { recursive: true });
  const publish = () => {
    const temp = `${snapshot}.${process.pid}.tmp`;
    try {
      writeFileSync(temp, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
      renameSync(temp, snapshot);
    } finally {
      rmSync(temp, { force: true });
    }
  };
  // Replace earlier evidence before collecting. Interrupted or unrun checks stay pending.
  publish();
  for (const [key, args] of Object.entries(tasks)) {
    const child = spawnSync(process.execPath, args, {
      cwd: backend,
      encoding: 'utf8',
      env: { NODE_ENV: 'test', PATH: '/usr/bin:/bin' },
      timeout: key === 'sdk' ? 1150000 : 200000,
      maxBuffer: 65536,
    });
    let evidence = null;
    if (child.status === 0) {
      try {
        const input =
          key === 'baseline'
            ? { migrations: Number(/^History: (\d+) migrations\./m.exec(child.stdout)?.[1]) }
            : JSON.parse(child.stdout);
        evidence = schemas[key].parse(input);
      } catch {
        /* Do not persist child diagnostics. */
      }
    }
    record.results[key] = evidence;
    publish();
  }
}
try {
  const args = process.argv.slice(2);
  if (
    args.length > 1 ||
    (args.length === 1 && args[0] !== '--collect') ||
    [process.env.NODE_ENV, process.env.DEPLOYMENT_ENVIRONMENT].some(
      (v) => v && !['test', 'development'].includes(v),
    )
  )
    throw Error();
  if (args.length) collect();
  const report = releaseReview();
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.counts.fail ? 1 : 2;
} catch {
  console.log(
    JSON.stringify({
      environment: 'SANDBOX',
      productionAuthorized: false,
      decision: 'BLOCKED',
      error: 'REVIEW_UNAVAILABLE',
    }),
  );
  process.exitCode = 1;
}
