// The only input is a fresh launcher-owned cluster. No backup import/export API.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { expect } from 'vitest';
import type { Client } from 'pg';
import { transaction, lab, localEvidence, type Seed, type RegistryApp } from './applicationRegistry.js';
import { reconcile } from './registryAudit.js';

export const checksum = (bytes: string) => createHash('sha256').update(bytes).digest('hex');
const marker = process.env.WMPC_RECOVERY_STAGE;
function stage(name: string) {
  if (
    !marker ||
    marker !== `${process.env.HOME}/recovery-stage` ||
    !/^\/tmp\/windels-sandbox-[a-zA-Z0-9]+\/recovery-stage$/.test(marker)
  )
    throw Error('Missing private workspace');
  return writeFile(marker, name, { mode: 0o600 });
}

// Use fresh processes, not a thrown JS exception, on both sides of COMMIT.
async function writer(
  job: { tenant: number; id: string; seller: number; token: string },
  stop: 'staged' | 'committed' | 'replayed',
) {
  const child = fork(new URL('./registryWriter.mjs', import.meta.url), [], {
    execArgv: [],
    stdio: 'ignore',
    env: { NODE_ENV: 'test', WMPC_REGISTRY_LAB: 'disposable', DATABASE_URL: process.env.DATABASE_URL },
    timeout: 10000,
  });
  const exited = once(child, 'exit');
  try {
    const ready = Promise.race([once(child, 'message'), exited.then(() => [])]);
    child.send({ ...job, stop });
    expect((await ready)[0]).toBe(stop);
    if (stop !== 'replayed') child.kill('SIGKILL');
    expect(await exited).toEqual(stop === 'replayed' ? [0, null] : [null, 'SIGKILL']);
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
  }
}

// Stable ordering and database timestamp precision. One repeatable snapshot
// across both tenant views; restore replays triggers rather than loading heads.
export async function capture(db: Client, tenants: number[]) {
  const views = [];
  for (const tenant of tenants) {
    await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
    const {
      rows: [view],
    } = await db.query(`SELECT
    (SELECT jsonb_agg(a ORDER BY id) FROM registry_lab.apps a) apps,
    (SELECT jsonb_agg(r ORDER BY app_id, revision) FROM registry_lab.revisions r) revisions,
    (SELECT jsonb_agg(e ORDER BY app_id, seq) FROM registry_lab.events e) events`);
    views.push(view);
  }
  return JSON.stringify(views);
}
export function backup(tenants: number[]) {
  return transaction(null, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return capture(db, tenants);
  });
}
export async function restore(
  tenants: number[],
  bytes: string,
  pin: string,
  interrupt = false,
  finalize?: (db: Client) => Promise<void>,
) {
  if (checksum(bytes) !== pin) throw Error('Snapshot mismatch');
  const views = JSON.parse(bytes);
  await transaction(null, async (db) => {
    for (const [index, tenant] of tenants.entries()) {
      await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
      const view = views[index];
      await db.query(
        `INSERT INTO registry_lab.apps SELECT tenant_id,id,slug,environment,owner_id,org_id,product_id,1 FROM jsonb_populate_recordset(NULL::registry_lab.apps,$1)`,
        [JSON.stringify(view.apps)],
      );
      await db.query(
        `INSERT INTO registry_lab.revisions SELECT * FROM jsonb_populate_recordset(NULL::registry_lab.revisions,$1)`,
        [JSON.stringify(view.revisions)],
      );
      await db.query(
        `INSERT INTO registry_lab.events SELECT * FROM jsonb_populate_recordset(NULL::registry_lab.events,$1) ORDER BY app_id,seq`,
        [JSON.stringify(view.events)],
      );
      if (interrupt && index === 1) throw Error('Interrupted restore');
      // Deferred triggers run under the current RLS scope. Flush before switching tenants.
      await db.query('SET CONSTRAINTS ALL IMMEDIATE');
      await db.query('SET CONSTRAINTS ALL DEFERRED');
    }
    if (checksum(await capture(db, tenants)) !== pin) throw Error('Restored ledger mismatch');
    await finalize?.(db);
  });
}

export async function recoverRegistry(app: RegistryApp, neighbor: Seed) {
  await stage('setup');
  const ddl = await readFile(new URL('./applicationRegistry.sql', import.meta.url), 'utf8');
  await transaction(null, (db) => db.query(ddl), true);
  let offset = 0;
  const a = await lab(app.f, () => offset),
    b = await lab(neighbor);
  const tenants = [app.f.tenant, neighbor.tenant];
  const { tx, act, dev, seller, reviewer, ops, runner, register } = a;
  const id = await register('recovery');
  const job = { tenant: app.f.tenant, id, seller: seller.id, token: randomUUID() };
  const head = () =>
    tx(async (db) => (await db.query('SELECT seq FROM registry_lab.apps WHERE id=$1', [id])).rows[0].seq);
  await stage('worker');
  await writer(job, 'staged');
  expect(await head()).toBe(1);
  await writer(job, 'committed');
  expect(await head()).toBe(2);
  await writer(job, 'replayed');
  expect(await head()).toBe(2);
  await stage('capacity');
  const other = await b.register('recovery');
  await b.act(other, b.seller, 'CONSENT', 1);
  const ids = await Promise.all(Array.from({ length: 4 }, (_, i) => register(`batch-${i}`, i % 2 === 0)));
  const results = await Promise.allSettled(
    ids.flatMap((root) => [act(root, seller, 'CONSENT', 1), act(root, seller, 'CONSENT', 1)]),
  );
  for (let i = 0; i < results.length; i += 2) {
    const pair = results.slice(i, i + 2);
    expect(pair.find((r) => r.status === 'fulfilled')).toMatchObject({
      value: { state: 'CONSENTED', seq: 2 },
    });
    expect(pair.find((r) => r.status === 'rejected')).toMatchObject({ reason: Error('Stale') });
  }
  const retired = await register('retired', true);
  await act(retired, ops, 'SUSPEND', 1);
  await act(retired, ops, 'REOPEN', 2);
  const extra = await register('reserve');
  // A blocked writer should time out instead of committing after a long wait.
  await tx(async (db) => {
    await db.query('SELECT seq FROM registry_lab.apps WHERE id=$1 FOR UPDATE', [extra]);
    await expect(
      tx(async (waiting) => {
        await waiting.query("SET LOCAL lock_timeout='100ms'");
        await waiting.query('SELECT seq FROM registry_lab.apps WHERE id=$1 FOR UPDATE', [extra]);
      }),
    ).rejects.toMatchObject({ code: '55P03' });
  });
  await act(extra, seller, 'CONSENT', 1);
  await stage('evidence');
  const evidence = await localEvidence(app, 'typescript', a.job(id));
  await act(id, runner, 'ATTEST', 2, { job: evidence });
  offset = 86401000;
  await expect(act(id, dev, 'SUBMIT', 3)).rejects.toThrow('Refused');
  offset = 0;
  await act(id, dev, 'SUBMIT', 3);
  await act(id, reviewer, 'APPROVE', 4);
  expect(await act(id, dev, 'CHECK', 5)).toMatchObject({ state: 'APPROVED' });
  await stage('snapshot');
  const stale = await backup(tenants);
  await act(retired, ops, 'REVOKE', 3);
  const bytes = await backup(tenants);
  const pin = checksum(bytes);
  // No CASCADE, no public tables and no connections outside the disposable lab.
  await transaction(
    null,
    (db) => db.query('TRUNCATE registry_lab.events,registry_lab.revisions,registry_lab.apps'),
    true,
  );
  await stage('restore');
  await expect(restore(tenants, stale, pin)).rejects.toThrow('Snapshot mismatch');
  await expect(restore(tenants, bytes.replace('APPROVED', 'REVOKED'), pin)).rejects.toThrow(
    'Snapshot mismatch',
  );
  // Even a well-formed snapshot with a matching checksum must reproduce every head.
  const incomplete = JSON.parse(bytes);
  incomplete[1].events.pop();
  const truncated = JSON.stringify(incomplete);
  await expect(restore(tenants, truncated, checksum(truncated))).rejects.toThrow('Restored ledger mismatch');
  await expect(restore(tenants, bytes, pin, true)).rejects.toThrow('Interrupted restore');
  expect(JSON.parse(await backup(tenants))).toEqual(
    tenants.map(() => ({ apps: null, revisions: null, events: null })),
  );
  await restore(tenants, bytes, pin);
  expect(checksum(await backup(tenants))).toBe(pin);
  await stage('reconcile');
  const totals = { applications: 0, events: 0 };
  for (const [scope, tenant, count] of [
    [a, app.f.tenant, 7],
    [b, neighbor.tenant, 1],
  ] as const) {
    const roles = new Map([
      [scope.dev.id, 'developer'],
      [scope.seller.id, 'seller'],
      [scope.reviewer.id, 'reviewer'],
      [scope.ops.id, 'operator'],
      [scope.runner.id, 'runner'],
    ]);
    await scope.tx(async (db) => {
      const { rows: apps } = await db.query('SELECT * FROM registry_lab.apps');
      expect(apps).toHaveLength(count);
      for (const root of apps) {
        expect(root.tenant_id).toBe(tenant);
        const { rows } = await db.query(
          `SELECT e.*,r.digest,r.sdk FROM registry_lab.events e JOIN registry_lab.revisions r USING(tenant_id,app_id,revision) WHERE e.app_id=$1 ORDER BY e.seq`,
          [root.id],
        );
        for (const row of rows)
          expect(row.digest).toBe(scope.scope(root.id, row.revision, row.sdk, root.org_id !== null));
        const audit = reconcile(
          rows.map((r) => ({ ...r, role: roles.get(r.actor_id) })),
          root.seq,
        );
        expect(audit?.reconciled).toBe(true);
        totals.applications++;
        totals.events += rows.length;
      }
    });
  }
  expect(totals).toEqual({ applications: 8, events: 21 });
  expect(await act(id, seller, 'CONSENT', 1, { token: job.token })).toEqual({ seq: 2, state: 'CONSENTED' });
  expect(await head()).toBe(5);
  await expect(act(retired, ops, 'REOPEN', 4)).rejects.toThrow('Refused');
  await stage('authority');
  expect(await act(id, dev, 'CHECK', 5)).toMatchObject({ state: 'APPROVED' });
  offset = 86401000;
  await expect(act(id, dev, 'CHECK', 5)).rejects.toThrow('Refused');
  offset = 0;
  await tx((db) => db.query('UPDATE users SET email_verified=false WHERE id=$1', [reviewer.id]));
  await expect(act(id, dev, 'CHECK', 5)).rejects.toThrow('Refused');
  await act(id, ops, 'SUSPEND', 5);
  await tx((db) => db.query('UPDATE users SET email_verified=true WHERE id=$1', [reviewer.id]));
  await expect(act(id, dev, 'CHECK', 6)).rejects.toThrow('Refused');
  await stage(
    JSON.stringify({
      tenants: tenants.length,
      ...totals,
      concurrentWriters: results.length,
      staleWriters: results.filter((r) => r.status === 'rejected').length,
      workerRestarts: 2,
      restored: true,
      reconciled: true,
      expiredDenied: true,
      authorityLossDenied: true,
      lockTimeoutRecovered: true,
    }),
  );
}
