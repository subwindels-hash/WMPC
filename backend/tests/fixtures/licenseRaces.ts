import { fork } from 'node:child_process';
import { resolve } from 'node:path';
import { once } from 'node:events';

export async function startReplica() {
  const child = fork(resolve('tests/fixtures/licenseReplica.ts'), [], {
    execArgv: ['--import', 'tsx'],
    env: { ...process.env, NODE_ENV: 'test' },
  });
  const close = async () => {
    if (child.exitCode !== null || child.signalCode) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  };
  try {
    const port = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Replica startup timed out')), 20000);
      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('exit', () => {
        clearTimeout(timer);
        reject(Error('Replica stopped before listening'));
      });
      child.once('message', ({ port }: { port: number }) => {
        clearTimeout(timer);
        resolve(port);
      });
    });
    return { port, close };
  } catch (err) {
    await close();
    throw err;
  }
}

// Start every client from one barrier; timings include all middleware and 429s.
export async function burst<T extends { status: number }>(label: string, run: (index: number) => Promise<T>) {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const timings: number[] = [];
  const clients = Array.from({ length: 100 }, async (_, i) => {
    await barrier;
    const start = performance.now();
    const result = await run(i);
    timings.push(performance.now() - start);
    return result;
  });
  release();
  const rows = await Promise.all(clients);
  timings.sort((a, b) => a - b);
  const statuses: Record<number, number> = {};
  for (const row of rows) statuses[row.status] = (statuses[row.status] ?? 0) + 1;
  console.info(
    'LICENSE_RACE',
    JSON.stringify({
      label,
      requests: rows.length,
      statuses,
      p50: Math.round(timings[49]),
      p95: Math.round(timings[94]),
      p99: Math.round(timings[98]),
    }),
  );
  return rows;
}

export async function interruptDelivery(tenant: number) {
  const child = fork(resolve('tests/fixtures/licenseInterruptedWorker.ts'), [String(tenant)], {
    execArgv: ['--import', 'tsx'],
    env: { ...process.env, NODE_ENV: 'test', LICENSE_EMAIL_ENABLED: 'true' },
  });
  const timer = setTimeout(() => child.kill(), 20000);
  try {
    const [code] = await once(child, 'exit');
    if (code !== 87) throw Error('Worker did not reach the email handoff');
  } finally {
    clearTimeout(timer);
  }
}
