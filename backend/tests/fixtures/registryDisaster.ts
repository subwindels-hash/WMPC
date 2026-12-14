// A cold, two-cluster drill. The launcher destroys the source before it starts
// the destination. Never accept an external archive, path, tenant or database.
import { fork } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { expect } from 'vitest';
import type { Client } from 'pg';
import { lab, transaction, localEvidence, type Seed, type RegistryApp } from './applicationRegistry.js';
import { capture, checksum, restore } from './registryRecovery.js';
import { reconcile } from './registryAudit.js';

function file(name: 'base' | 'delta' | 'checkpoint' | 'metrics') {
  const home = process.env.HOME;
  if (
    !home ||
    !/^\/tmp\/windels-sandbox-[A-Za-z0-9]+$/.test(home) ||
    process.env.WMPC_REGISTRY_LAB !== 'disposable'
  )
    throw Error('Missing private workspace');
  return `${home}/${name}`;
}
async function install() {
  const ddl = await readFile(new URL('./applicationRegistry.sql', import.meta.url), 'utf8');
  await transaction(null, (db) => db.query(ddl), true);
}
// Fixed scope only: no payment, license, key, permission or session tables.
const columns = {
  tenants: 'id,name,slug,status',
  roles: 'id,name',
  users: 'id,tenant_id,email,first_name,last_name,role_id,email_verified,account_status,is_demo,updated_at',
  organizations: 'id,tenant_id,name,status,updated_at',
  organization_members: 'id,tenant_id,org_id,user_id,role',
  products: 'id,tenant_id,vendor_id,name,slug,price,status,product_type,is_demo,updated_at',
  digital_products: 'id,tenant_id,product_id,file_url,managed_licensing',
};
async function parents(db: Client, tenants: number[]) {
  const views = [];
  for (const tenant of tenants) {
    await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
    const view: Record<string, unknown[]> = {};
    for (const [table, fields] of Object.entries(columns)) {
      const filter =
        table === 'tenants'
          ? 'id=$1'
          : table === 'roles'
            ? 'id IN (SELECT role_id FROM users WHERE tenant_id=$1)'
            : 'tenant_id=$1';
      const { rows } = await db.query(`SELECT ${fields} FROM public.${table} WHERE ${filter} ORDER BY id`, [
        tenant,
      ]);
      expect(rows.length).toBeGreaterThan(0);
      view[table] = rows;
    }
    views.push(view);
  }
  return JSON.stringify(views);
}
async function seed(tenants: number[], snapshot: string) {
  const views = JSON.parse(snapshot);
  await transaction(
    null,
    async (db) => {
      for (const [i, tenant] of tenants.entries()) {
        await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
        for (const [table, fields] of Object.entries(columns)) {
          const disabled = table === 'users';
          await db.query(
            `INSERT INTO public.${table}(${fields}${disabled ? ',password_hash' : ''}) SELECT ${fields}${disabled ? ",'disabled'" : ''} FROM jsonb_populate_recordset(NULL::public.${table},$1) ${table === 'roles' ? 'ON CONFLICT(id) DO NOTHING' : ''}`,
            [JSON.stringify(views[i][table])],
          );
        }
      }
      expect(checksum(await parents(db, tenants))).toBe(checksum(snapshot));
      // Explicit IDs must not collide with the next synthetic insert.
      for (const table of Object.keys(columns))
        await db.query(
          `SELECT setval(pg_get_serial_sequence('public.${table}','id'),max(id)) FROM public.${table}`,
        );
    },
    true,
  );
}

type Job = { tenant: number; id: string; seller: number; token: string };
async function exercise(jobs: Job[]) {
  const pool = Array.from({ length: 4 }, () => {
    const child = fork(new URL('./registryWriter.mjs', import.meta.url), [], {
      execArgv: [],
      stdio: 'ignore',
      timeout: 30000,
      env: {
        NODE_ENV: 'test',
        WMPC_REGISTRY_LAB: 'disposable',
        WMPC_WRITER_BATCH: '1',
        DATABASE_URL: process.env.DATABASE_URL,
      },
    });
    const exit = once(child, 'exit');
    const receive = async () => (await Promise.race([once(child, 'message'), exit.then(() => [])]))[0];
    return { child, exit, receive, ready: receive() };
  });
  const times: number[] = [];
  let writes = 0,
    replays = 0;
  try {
    expect(await Promise.all(pool.map((p) => p.ready))).toEqual(Array(4).fill('ready'));
    const sessionsNow = () =>
      transaction(
        null,
        async (db) =>
          (
            await db.query(
              "SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name='registry-disaster-writer' AND datname=current_database()",
            )
          ).rows[0].n,
      );
    const sessions = await sessionsNow();
    expect(sessions).toBe(pool.length);
    const start = performance.now();
    const rounds = jobs.length * 10;
    for (let round = 0; round < rounds; round++) {
      if (round) await wait(40);
      const job = jobs[Math.floor(round / 10)];
      // All workers use the same receipt each round. Hold the next job until
      // all four responses arrive; no unbounded queues or database connections.
      const replies = await Promise.all(
        pool.map(async (p) => {
          const at = performance.now(),
            result = p.receive();
          p.child.send(job);
          const reply = await result;
          times.push(performance.now() - at);
          return reply;
        }),
      );
      expect(replies.sort()).toEqual(
        round % 10 === 0 ? ['replay', 'replay', 'replay', 'write'] : Array(4).fill('replay'),
      );
      writes += replies.filter((x) => x === 'write').length;
      replays += replies.filter((x) => x === 'replay').length;
    }
    const loadMs = Math.ceil(performance.now() - start);
    for (const worker of pool) expect(await worker.exit).toEqual([0, null]);
    await expect.poll(sessionsNow, { timeout: 3000 }).toBe(0);
    times.sort((a, b) => a - b);
    return {
      workers: pool.length,
      sessions,
      rounds,
      attempts: times.length,
      writes,
      replays,
      p95Ms: Math.ceil(times[Math.ceil(times.length * 0.95) - 1]),
      loadMs,
    };
  } finally {
    for (const { child } of pool) if (child.exitCode === null && !child.signalCode) child.kill();
    await Promise.allSettled(pool.map((p) => p.exit));
  }
}

export async function source(app: RegistryApp, neighbor: Seed) {
  await install();
  const a = await lab(app.f),
    b = await lab(neighbor);
  const tenants = [app.f.tenant, neighbor.tenant];
  const id = await a.register('approved', true);
  await a.act(id, a.seller, 'CONSENT', 1);
  const evidence = await localEvidence(app, 'typescript', a.job(id, true));
  await a.act(id, a.runner, 'ATTEST', 2, { job: evidence });
  await a.act(id, a.dev, 'SUBMIT', 3);
  await a.act(id, a.reviewer, 'APPROVE', 4);
  expect(await a.act(id, a.dev, 'CHECK', 5)).toMatchObject({ state: 'APPROVED' });
  const jobs: Job[] = [];
  for (let i = 0; i < 24; i++) {
    const scope = i % 2 ? b : a;
    jobs.push({
      id: await scope.register(`batch-${i}`, i % 4 < 2),
      seller: scope.seller.id,
      tenant: tenants[i % 2],
      token: randomUUID(),
    });
  }
  const metrics = await exercise(jobs);
  const actors = [a, b].map((s) => ({
    developer: s.dev.id,
    seller: s.seller.id,
    reviewer: s.reviewer.id,
    operator: s.ops.id,
    runner: s.runner.id,
  }));
  const base = await transaction(null, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return JSON.stringify({
      tenants,
      actors,
      metrics,
      parents: await parents(db, tenants),
      registry: await capture(db, tenants),
    });
  });
  await writeFile(file('base'), base, { mode: 0o600, flag: 'wx' });
  // The backup is now closed. Record subsequent stops separately and pin the
  // complete post-stop projection outside both databases before loss.
  await a.act(id, a.ops, 'REVOKE', 5);
  await b.act(jobs[1].id, b.ops, 'REVOKE', 2);
  const { latest, delta } = await transaction(null, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const stops = [];
    for (const tenant of tenants) {
      await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
      const { rows } = await db.query(
        "SELECT to_jsonb(e) AS stop FROM registry_lab.events e WHERE action='REVOKE'",
      );
      expect(rows).toHaveLength(1);
      stops.push(rows[0].stop);
    }
    return { latest: checksum(await capture(db, tenants)), delta: JSON.stringify(stops) };
  });
  await writeFile(file('delta'), delta, { mode: 0o600, flag: 'wx' });
  await writeFile(
    file('checkpoint'),
    JSON.stringify({ base: checksum(base), latest, delta: checksum(delta), tenants }),
    { mode: 0o600, flag: 'wx' },
  );
}

export async function target() {
  const start = performance.now();
  const pins = JSON.parse(process.env.WMPC_DISASTER_PINS!);
  const base = await readFile(file('base'), 'utf8'),
    delta = await readFile(file('delta'), 'utf8');
  expect(checksum(base)).toBe(pins.base);
  expect(checksum(delta)).toBe(pins.delta);
  const { registry, parents: bindings, actors, metrics, tenants } = JSON.parse(base);
  expect(tenants).toEqual(pins.tenants);
  const stops = JSON.parse(delta);
  await seed(tenants, bindings);
  await install();
  const snapshotEvents = JSON.parse(registry).reduce(
    (n: number, v: { events: unknown[] }) => n + v.events.length,
    0,
  );
  const rebuild = (tail: typeof stops, drift = false) =>
    restore(tenants, registry, checksum(registry), false, async (db) => {
      for (const event of tail) {
        if (event.action !== 'REVOKE' || !tenants.includes(event.tenant_id)) throw Error('Invalid stop');
        await db.query("SELECT set_config('app.tenant_id',$1,true)", [event.tenant_id]);
        await db.query(
          'INSERT INTO registry_lab.events SELECT * FROM jsonb_populate_record(NULL::registry_lab.events,$1)',
          [JSON.stringify(event)],
        );
        await db.query('SET CONSTRAINTS ALL IMMEDIATE');
        await db.query('SET CONSTRAINTS ALL DEFERRED');
      }
      if (checksum(await capture(db, tenants)) !== pins.latest) throw Error('Missing checkpoint');
      if (drift) {
        await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenants[0]]);
        await db.query('UPDATE users SET email_verified=false WHERE id=$1', [actors[0].reviewer]);
      }
      if (checksum(await parents(db, tenants)) !== checksum(bindings)) throw Error('Parent mismatch');
    });
  await expect(rebuild(stops.slice(0, 1))).rejects.toThrow('Missing checkpoint');
  await expect(rebuild(stops, true)).rejects.toThrow('Parent mismatch');
  await rebuild(stops);
  let applications = 0,
    recoveredEvents = 0;
  for (const [index, tenant] of tenants.entries()) {
    await transaction(tenant, async (db) => {
      const roles = new Map(Object.entries(actors[index]).map(([role, value]) => [value, role]));
      const { rows } = await db.query('SELECT * FROM registry_lab.apps');
      expect(rows.length).toBe(index === 0 ? 13 : 12);
      for (const root of rows) {
        expect(root.tenant_id).toBe(tenant);
        const { rows: events } = await db.query(
          'SELECT * FROM registry_lab.events WHERE app_id=$1 ORDER BY seq',
          [root.id],
        );
        const audit = reconcile(
          events.map((e) => ({ ...e, role: roles.get(e.actor_id) })),
          root.seq,
        );
        expect(audit?.state).toBe(stops[index].app_id === root.id ? 'REVOKED' : 'CONSENTED');
        applications++;
        recoveredEvents += events.length;
      }
    });
  }
  await writeFile(
    file('metrics'),
    JSON.stringify({
      ...metrics,
      applications,
      tenants: tenants.length,
      snapshotEvents,
      revocationsReplayed: stops.length,
      recoveredEvents,
      missingEvents: snapshotEvents + stops.length - recoveredEvents,
      parentsMatched: true,
      restoreMs: Math.ceil(performance.now() - start),
    }),
    { mode: 0o600, flag: 'wx' },
  );
}
