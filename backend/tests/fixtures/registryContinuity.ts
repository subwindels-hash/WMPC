// A single test client survives a physical standby promotion. Only the private
// launcher controls the nodes. A lost connection is not permission to promote.
import { connect } from 'node:net';
import { readFile, writeFile } from 'node:fs/promises';
import { Client } from 'pg';
import { expect, vi } from 'vitest';
import { lab, transaction, localEvidence, type RegistryApp, type Seed } from './applicationRegistry.js';
import { backup, capture, checksum } from './registryRecovery.js';
import { reconcile } from './registryAudit.js';

async function signal(command: 'pause' | 'resume' | 'fail' | 'promote' | 'rejoin') {
  return new Promise<string>((resolve, reject) => {
    const socket = connect(`${process.env.HOME}/continuity.sock`);
    let reply = '';
    socket.setTimeout(25000, () => socket.destroy(Error('Controller timeout')));
    socket.once('connect', () => socket.write(command + '\n'));
    socket.on('data', (chunk) => (reply += chunk));
    socket.once('error', reject);
    socket.once('end', () => resolve(reply));
  });
}

async function checkFollower(connectionString: string, tenants: number[], expected: string) {
  const db = new Client({ connectionString });
  await db.connect();
  try {
    await expect
      .poll(
        async () => {
          await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
          try {
            await db.query('SET LOCAL ROLE wmpc_runtime');
            return checksum(await capture(db, tenants));
          } finally {
            await db.query('ROLLBACK');
          }
        },
        { timeout: 10000 },
      )
      .toBe(expected);
    expect((await db.query('SELECT pg_is_in_recovery() AS replica')).rows[0].replica).toBe(true);
    await db.query('BEGIN');
    await db.query('SET LOCAL ROLE wmpc_runtime');
    await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenants[0]]);
    await expect(db.query('UPDATE registry_lab.apps SET seq=seq')).rejects.toMatchObject({ code: '25006' });
  } finally {
    await db.end();
  }
}

export async function switchRegistry(app: RegistryApp, neighbor: Seed) {
  const home = process.env.HOME,
    port = process.env.WMPC_FOLLOWER_PORT;
  if (!home || !/^\/tmp\/windels-sandbox-[A-Za-z0-9]+$/.test(home) || !port || !/^\d{1,5}$/.test(port))
    throw Error('Not a continuity lab');
  const source = process.env.DATABASE_URL!,
    destination = new URL(source);
  destination.port = port;
  expect(destination.href).not.toBe(source);
  const ddl = await readFile(new URL('./applicationRegistry.sql', import.meta.url), 'utf8');
  await transaction(null, (db) => db.query(ddl), true);
  const tenants = [app.f.tenant, neighbor.tenant];
  const a = await lab(app.f),
    b = await lab(neighbor);
  const id = await a.register('continuity', true),
    other = await b.register('continuity');
  await a.act(id, a.seller, 'CONSENT', 1);
  await a.act(id, a.runner, 'ATTEST', 2, { job: await localEvidence(app, 'typescript', a.job(id, true)) });
  await a.act(id, a.dev, 'SUBMIT', 3);
  await a.act(id, a.reviewer, 'APPROVE', 4);
  expect(await a.act(id, a.dev, 'CHECK', 5)).toMatchObject({ state: 'APPROVED' });
  await b.act(other, b.seller, 'CONSENT', 1);
  const previous = checksum(await backup(tenants));
  expect(await signal('pause')).toBe('paused');
  await b.act(other, b.ops, 'REVOKE', 2);
  await a.tx((db) => db.query('UPDATE users SET email_verified=false WHERE id=$1', [a.reviewer.id]));
  await expect(a.act(id, a.dev, 'CHECK', 5)).rejects.toThrow('Refused');
  const before = checksum(await backup(tenants));
  expect(before).not.toBe(previous);
  await checkFollower(destination.href, tenants, previous);
  expect(await signal('fail')).toBe('lagging');
  expect(await signal('promote')).toBe('refused');
  expect(checksum(await backup(tenants))).toBe(before);
  expect(await signal('resume')).toBe('ready');
  await checkFollower(destination.href, tenants, before);
  expect(await signal('promote')).toBe('refused');
  expect(await signal('rejoin')).toBe('refused');
  // Simulate an uncommitted attempt to restore reviewer eligibility. It must
  // never become visible on the promoted node, even if its WAL was received.
  const client = new Client({ connectionString: source });
  const loss = new Promise<number>((resolve) => client.on('error', () => resolve(performance.now())));
  await client.connect();
  const { start, detectedMs } = await (async () => {
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE wmpc_runtime');
      await client.query("SELECT set_config('app.tenant_id',$1,true)", [app.f.tenant]);
      expect(
        (await client.query('UPDATE users SET email_verified=true WHERE id=$1', [a.reviewer.id])).rowCount,
      ).toBe(1);
      const at = performance.now();
      expect(await signal('fail')).toBe('fenced');
      let timeout: NodeJS.Timeout | undefined;
      try {
        const observed = await Promise.race([
          loss,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(Error('Disconnect not detected')), 3000);
          }),
        ]);
        return { start: at, detectedMs: Math.ceil(observed - at) };
      } finally {
        clearTimeout(timeout);
      }
    } finally {
      await client.end();
    }
  })();
  await expect(a.act(id, a.ops, 'SUSPEND', 5)).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  expect(await signal('promote')).toBe('promoted');
  expect(await signal('promote')).toBe('refused');
  // Redirect just the disposable registry's fresh-connection factory.
  vi.stubEnv('DATABASE_URL', destination.href);
  expect(checksum(await backup(tenants))).toBe(before);
  await expect(a.act(id, a.dev, 'CHECK', 5)).rejects.toThrow('Refused');
  await expect(b.act(other, b.ops, 'REOPEN', 3)).rejects.toThrow('Refused');
  expect(await a.act(id, a.ops, 'SUSPEND', 5)).toEqual({ seq: 6, state: 'SUSPENDED' });
  const interruptionMs = Math.ceil(performance.now() - start);
  await a.tx((db) => db.query('UPDATE users SET email_verified=true WHERE id=$1', [a.reviewer.id]));
  await expect(a.act(id, a.dev, 'CHECK', 6)).rejects.toThrow('Refused');
  expect(await signal('rejoin')).toBe('following');
  await checkFollower(source, tenants, checksum(await backup(tenants)));
  expect(await a.act(id, a.ops, 'REOPEN', 6)).toEqual({ seq: 7, state: 'DRAFT' });
  await expect(a.act(id, a.dev, 'CHECK', 7)).rejects.toThrow('Refused');
  const final = await backup(tenants);
  await checkFollower(source, tenants, checksum(final));
  let committedEvents = 0;
  for (const [index, scope] of [a, b].entries()) {
    const roles = new Map([
      [scope.dev.id, 'developer'],
      [scope.seller.id, 'seller'],
      [scope.ops.id, 'operator'],
      [scope.runner.id, 'runner'],
      [scope.reviewer.id, 'reviewer'],
    ]);
    await scope.tx(async (db) => {
      const { rows } = await db.query('SELECT * FROM registry_lab.events ORDER BY seq');
      const audit = reconcile(
        rows.map((r) => ({ ...r, role: roles.get(r.actor_id) })),
        index ? 3 : 7,
      );
      expect(audit).toMatchObject({ state: index ? 'REVOKED' : 'DRAFT', checks: 0, reconciled: true });
      committedEvents += rows.length;
    });
  }
  await writeFile(
    `${home}/continuity.json`,
    JSON.stringify({
      tenants: tenants.length,
      committedEvents,
      lostEvents: 10 - committedEvents,
      detectedMs,
      interruptionMs,
      lagRefused: true,
      fenced: true,
      revocationPreserved: true,
      authorityRechecked: true,
      formerPrimaryReadOnly: true,
      reconciled: true,
    }),
    { mode: 0o600, flag: 'wx' },
  );
}
