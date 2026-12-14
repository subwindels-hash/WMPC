// Disposable storage exercise, not an API. Actors and runner assurance are
// synthetic test inputs; never accept these values from a browser or SDK.
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { reconcile } from './registryAudit.js';
import { Client } from 'pg';
import { expect } from 'vitest';
import { sdkSteps } from './licenseSdk.js';
import { sandbox } from '../../src/config/licenseProfile.js';
import { transition, type Action, type Facts } from './applicationGovernance.js';

export type Seed = {
  tenant: number;
  productId: number;
  buyer: { id: number };
  other: { id: number };
  vendor: { id: number };
  reviewer: { id: number };
  outsider: { id: number };
};
type Actor = Facts['actor'];
const hash = (...values: unknown[]) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const deny = () => {
  throw Error('Refused');
};
export async function transaction<T>(
  tenant: number | null,
  work: (db: Client) => Promise<T>,
  install = false,
) {
  if (!sandbox || process.env.WMPC_REGISTRY_LAB !== 'disposable') throw Error('Not a disposable registry');
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout='5s'");
    if (install) await db.query("SET LOCAL app.registry_lab='disposable'");
    else await db.query('SET LOCAL ROLE wmpc_runtime');
    if (tenant !== null) await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    await db.end();
  }
}

async function prepare(f: Seed) {
  const t = f.tenant;
  return transaction(t, async (db) => {
    // Dedicated synthetic principals. No permissions are seeded in the marketplace.
    const ids = [f.buyer.id, f.vendor.id, f.reviewer.id, f.other.id, f.outsider.id];
    await db.query('UPDATE users SET email_verified=true WHERE tenant_id=$1 AND id=ANY($2)', [t, ids]);
    await db.query("UPDATE products SET status='ACTIVE' WHERE tenant_id=$1 AND id=$2", [t, f.productId]);
    const {
      rows: [operator],
    } = await db.query(
      `INSERT INTO users(tenant_id,email,first_name,last_name,password_hash,role_id,email_verified,updated_at)
      SELECT tenant_id,$2,'Lab','Operator','disabled',role_id,true,now() FROM users WHERE id=$1 RETURNING id`,
      [f.reviewer.id, `${randomUUID()}@example.test`],
    );
    const {
      rows: [org],
    } = await db.query(
      "INSERT INTO organizations(tenant_id,name,updated_at) VALUES ($1,'Lab',now()) RETURNING id",
      [t],
    );
    const {
      rows: [member],
    } = await db.query(
      "INSERT INTO organization_members(tenant_id,org_id,user_id,role) VALUES ($1,$2,$3,'OWNER') RETURNING id",
      [t, org.id, f.buyer.id],
    );
    return { operator: operator.id as number, org: org.id as number, member: member.id as number };
  });
}

export async function lab(f: Seed, clockOffset = () => 0) {
  const t = f.tenant;
  const { operator, org, member } = await prepare(f);
  const actor = (id: number, role: Actor['role'], ...permissions: string[]): Actor => ({
    id,
    tenant: t,
    active: true,
    role,
    permissions,
    stepUp: true,
  });
  const dev = actor(f.buyer.id, 'DEVELOPER', 'manage_application');
  const seller = actor(f.vendor.id, 'VENDOR', 'link_application');
  const runner = actor(f.other.id, 'RUNNER', 'attest_application');
  const reviewer = actor(f.reviewer.id, 'ADMIN', 'read', 'review_application');
  const ops = actor(operator, 'ADMIN', 'read', 'suspend_application');
  const wrongSeller = actor(f.outsider.id, 'VENDOR', 'link_application');
  const tx = <T>(work: (db: Client) => Promise<T>) => transaction(t, work);
  const scope = (id: string, revision: number, sdk: string, organization: boolean) =>
    hash(
      'lab-v1',
      t,
      id,
      revision,
      'SANDBOX',
      dev.id,
      organization ? [org, member] : null,
      f.productId,
      seller.id,
      sdk,
    );
  async function revisionRow(
    db: Client,
    id: string,
    revision: number,
    author: number,
    sdk: string,
    organization: boolean,
  ) {
    await db.query(
      `INSERT INTO registry_lab.revisions(tenant_id,app_id,revision,author_id,representative_id,member_id,seller_id,sdk,digest)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        t,
        id,
        revision,
        author,
        dev.id,
        organization ? member : null,
        seller.id,
        sdk,
        scope(id, revision, sdk, organization),
      ],
    );
  }
  // Lock live parent facts before the application. Missing membership is a
  // denial of positive authority, not a reason to suppress a staff stop.
  async function authority(db: Client, actor: Actor) {
    const { rows: people } = await db.query(
      `SELECT u.id,r.name FROM users u JOIN roles r ON r.id=u.role_id
      WHERE u.tenant_id=$1 AND u.id=ANY($2) AND u.account_status='ACTIVE' AND u.email_verified AND NOT u.is_demo
      ORDER BY u.id FOR SHARE OF u`,
      [t, [dev.id, seller.id, actor.id, reviewer.id]],
    );
    const live = (id: number, role: string) => people.some((p) => p.id === id && p.name === role);
    const expectedRole = ['RUNNER', 'DEVELOPER'].includes(actor.role) ? 'CUSTOMER' : actor.role;
    if (actor.tenant !== t || !actor.stepUp || !actor.active || !live(actor.id, expectedRole)) deny();
    const { rows: members } = await db.query(
      `SELECT m.id,m.user_id,m.role FROM organizations o JOIN organization_members m
      ON o.id=m.org_id AND o.tenant_id=m.tenant_id WHERE o.tenant_id=$1 AND o.id=$2 AND o.status='ACTIVE' ORDER BY m.id FOR SHARE OF o,m`,
      [t, org],
    );
    const {
      rows: [product],
    } = await db.query(
      `SELECT p.vendor_id, (p.status='ACTIVE' AND p.product_type='DIGITAL' AND NOT p.is_demo AND d.managed_licensing) eligible
      FROM products p JOIN digital_products d ON p.tenant_id=d.tenant_id AND d.product_id=p.id
      WHERE p.tenant_id=$1 AND p.id=$2 FOR SHARE OF p,d`,
      [t, f.productId],
    );
    const owner = members.some((m) => m.id === member && m.user_id === dev.id && m.role === 'OWNER');
    const personal = { ...dev, active: live(dev.id, 'CUSTOMER') };
    return {
      personal,
      owner,
      members,
      reviewerActive: live(reviewer.id, 'ADMIN'),
      product: {
        tenant: t,
        id: f.productId,
        eligible: product?.eligible === true,
        seller: { tenant: t, id: product?.vendor_id, active: live(seller.id, 'VENDOR') },
      },
    };
  }
  async function register(
    slug: string,
    organization = false,
    token: string = randomUUID(),
    sdk = 'typescript',
  ) {
    return tx(async (db) => {
      const a = await authority(db, dev);
      if (
        !a.personal.active ||
        (organization && !a.owner) ||
        !a.product.eligible ||
        a.product.seller.id !== seller.id ||
        !a.product.seller.active
      )
        deny();
      // Serialize an absent root for concurrent registration retries.
      const request = hash(t, dev.id, f.productId, slug, sdk, organization ? [org, member] : null);
      await db.query('SELECT pg_advisory_xact_lock($1::integer,hashtext($2))', [t, token]);
      const {
        rows: [prior],
      } = await db.query(
        `SELECT app_id,request_digest FROM registry_lab.events
        WHERE tenant_id=$1 AND actor_id=$2 AND action='REGISTER' AND token=$3`,
        [t, dev.id, token],
      );
      if (prior) {
        if (prior.request_digest !== request) deny();
        return prior.app_id as string;
      }
      const id = randomUUID();
      await db.query(
        `INSERT INTO registry_lab.apps(tenant_id,id,slug,owner_id,org_id,product_id) VALUES($1,$2,$3,$4,$5,$6)`,
        [t, id, slug, organization ? null : dev.id, organization ? org : null, f.productId],
      );
      await revisionRow(db, id, 1, dev.id, sdk, organization);
      await db.query(
        `INSERT INTO registry_lab.events(tenant_id,app_id,seq,revision,actor_id,action,state,token,request_digest)
        VALUES($1,$2,1,1,$3,'REGISTER','DRAFT',$4,$5)`,
        [t, id, dev.id, token, request],
      );
      return id;
    });
  }
  type Input = {
    token?: string;
    sdk?: string;
    job?: { run: string; digest: string; passed: boolean; reset: boolean; profile: string };
    abort?: boolean;
  };
  async function act(id: string, actor: Actor, action: Action, seq: number, input: Input = {}) {
    const token = input.token ?? randomUUID();
    const request = hash(t, id, actor.id, action, seq, input.sdk, input.job);
    return tx(async (db) => {
      const a = await authority(db, actor);
      // Acquire the root first: after waiting for a concurrent writer the next
      // statement must see its committed event and receipt (READ COMMITTED).
      await db.query('SELECT id FROM registry_lab.apps WHERE tenant_id=$1 AND id=$2 FOR UPDATE', [t, id]);
      const {
        rows: [head],
      } = await db.query(
        `SELECT x.*,e.state,r.revision,r.sdk,r.seller_id,r.digest,r.member_id,r.representative_id FROM registry_lab.apps x
        JOIN registry_lab.events e ON (e.tenant_id,e.app_id,e.seq)=(x.tenant_id,x.id,x.seq)
        JOIN registry_lab.revisions r ON (r.tenant_id,r.app_id,r.revision)=(e.tenant_id,e.app_id,e.revision)
        WHERE x.tenant_id=$1 AND x.id=$2`,
        [t, id],
      );
      if (
        !head ||
        head.product_id !== f.productId ||
        head.seller_id !== seller.id ||
        head.representative_id !== dev.id
      )
        deny();
      const organization = head.org_id !== null;
      if (organization ? head.org_id !== org || head.member_id !== member : head.owner_id !== dev.id) deny();
      if (head.digest !== scope(id, head.revision, head.sdk, organization)) deny();
      const {
        rows: [prior],
      } = await db.query(
        `SELECT app_id,request_digest,state,seq FROM registry_lab.events
        WHERE tenant_id=$1 AND actor_id=$2 AND action=$3 AND token=$4`,
        [t, actor.id, action, token],
      );
      if (prior) {
        if (
          prior.app_id !== id ||
          prior.request_digest !== request ||
          (organization && !a.owner) ||
          a.product.seller.id !== seller.id
        )
          deny();
        return { seq: prior.seq, state: prior.state };
      }
      if (head.seq !== seq) throw Error('Stale');
      const { rows: history } = await db.query(
        `SELECT actor_id,action,run_id,recorded_at,passed_checks,worker_closed FROM registry_lab.events WHERE tenant_id=$1 AND app_id=$2 AND revision=$3 ORDER BY seq`,
        [t, id, head.revision],
      );
      const event = (kind: string) => history.find((row) => row.action === kind);
      const now =
        clockOffset() +
        Number((await db.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000) AS ms')).rows[0].ms);
      const digest = head.digest;
      const attested = event('ATTEST'),
        submitted = event('SUBMIT'),
        approved = event('APPROVE');
      const job =
        action === 'ATTEST'
          ? input.job
          : attested
            ? {
                run: attested.run_id,
                digest,
                passed: attested.passed_checks === 9,
                reset: attested.worker_closed,
              }
            : null;
      const finished = attested ? +attested.recorded_at : now;
      const facts: Facts = {
        app: {
          tenant: t,
          id,
          revision: head.revision,
          seq: head.seq,
          state: head.state,
          environment: head.environment,
          digest,
          product: head.product_id,
          seller: head.seller_id,
        },
        actor,
        expectedSeq: seq,
        product: a.product,
        now,
        sandboxEnabled: true,
        holder: organization
          ? { kind: 'organization', tenant: t, active: a.owner, member: a.personal, role: 'OWNER' }
          : { kind: 'personal', user: a.personal },
        conflicts: [dev.id, ...(organization ? a.members.map((m) => m.user_id) : [])],
        consent: event('CONSENT') ? { digest, valid: event('CONSENT').actor_id === seller.id } : null,
        evidence: job
          ? { ...job, source: 'CONTROLLED_RUNNER', finished, expires: finished + 86400000 }
          : null,
        submission: submitted ? { run: submitted.run_id, digest } : null,
        approval: approved
          ? {
              digest,
              run: approved.run_id,
              reviewer: approved.actor_id,
              valid: a.reviewerActive && approved.actor_id === reviewer.id,
            }
          : null,
      };
      const state = transition(facts, action);
      if (!state) deny();
      if (action === 'CHECK') return { seq, state };
      const revision = head.revision + (state === 'DRAFT' ? 1 : 0);
      if (state === 'DRAFT')
        await revisionRow(db, id, revision, actor.id, action === 'EDIT' ? input.sdk : head.sdk, organization);
      const run = ['ATTEST', 'SUBMIT', 'APPROVE'].includes(action) ? job?.run : null;
      await db.query(
        `INSERT INTO registry_lab.events(tenant_id,app_id,seq,revision,actor_id,action,state,token,request_digest,run_id,profile,passed_checks,worker_closed)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          t,
          id,
          seq + 1,
          revision,
          actor.id,
          action,
          state,
          token,
          request,
          run,
          action === 'ATTEST' ? input.job?.profile : null,
          action === 'ATTEST' && input.job?.passed ? 9 : null,
          action === 'ATTEST' ? input.job?.reset : null,
        ],
      );
      if (input.abort) throw Error('Injected rollback');
      return { seq: seq + 1, state };
    });
  }
  const job = (id: string, organization = false, revision = 1, sdk = 'typescript') => ({
    run: randomUUID(),
    digest: scope(id, revision, sdk, organization),
    profile: 'MODELED',
    passed: true,
    reset: true,
  });
  return { scope, tx, register, act, dev, seller, runner, reviewer, ops, wrongSeller, job, org, member };
}

export type RegistryApp = Parameters<typeof sdkSteps>[1] & { f: Seed };
const languages = z.enum(['typescript', 'python', 'php', 'java', 'dotnet']);
export async function localEvidence(
  app: RegistryApp,
  language: z.infer<typeof languages>,
  binding: ReturnType<Awaited<ReturnType<typeof lab>>['job']>,
) {
  const address = app.server.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw Error('Not loopback');
  const checkpoints: string[] = [];
  for await (const checkpoint of sdkSteps(language, app, address.port, true)) checkpoints.push(checkpoint);
  expect(checkpoints).toEqual([
    'activate',
    'expire',
    'renew',
    'coverage',
    'updates',
    'download',
    'release',
    'recover',
  ]);
  return { ...binding, profile: 'LOCAL_HTTPS', passed: true, reset: true };
}

export async function registryDesk(app: RegistryApp, slug: string, holder: string, sdk: string) {
  const language = languages.parse(sdk);
  const organization = z.enum(['organization', 'personal']).parse(holder) === 'organization';
  const ddl = await readFile(new URL('./applicationRegistry.sql', import.meta.url), 'utf8');
  await transaction(null, (db) => db.query(ddl), true);
  const { tx, register, act, dev, seller, runner, reviewer, ops, job, scope, org, member } = await lab(app.f);
  const id = await register(slug, organization, randomUUID(), language);
  const roles = { developer: dev, seller, runner, reviewer, operator: ops };
  const assignments = new Map(Object.entries(roles).map(([role, user]) => [user.id, role]));
  let attempted = false;
  // Every read opens a new connection, with a single statement snapshot for the
  // root, all revisions and their events. Only a verified projection is sent.
  async function read() {
    const rows = await tx(
      async (db) =>
        (
          await db.query(
            `SELECT a.seq AS head,a.slug,a.product_id,a.org_id,a.owner_id,r.sdk,r.digest,r.seller_id,r.member_id,r.representative_id,
      e.seq,e.revision,e.actor_id,e.action,e.state,e.run_id,e.profile,e.passed_checks,e.worker_closed,e.recorded_at
      FROM registry_lab.apps a JOIN registry_lab.events e ON (a.tenant_id,a.id)=(e.tenant_id,e.app_id)
      JOIN registry_lab.revisions r ON (e.tenant_id,e.app_id,e.revision)=(r.tenant_id,r.app_id,r.revision)
      WHERE a.tenant_id=$1 AND a.id=$2 ORDER BY e.seq`,
            [app.f.tenant, id],
          )
        ).rows,
    );
    if (
      !rows.length ||
      rows.some(
        (r) =>
          r.slug !== slug ||
          r.sdk !== language ||
          r.product_id !== app.f.productId ||
          r.owner_id !== (organization ? null : dev.id) ||
          r.org_id !== (organization ? org : null) ||
          r.seller_id !== seller.id ||
          r.representative_id !== dev.id ||
          r.member_id !== (organization ? member : null) ||
          r.digest !== scope(id, r.revision, language, organization),
      )
    )
      throw Error('Audit mismatch');
    const audit = reconcile(
      rows.map((r) => ({ ...r, role: assignments.get(r.actor_id) })),
      rows[0].head,
    );
    if (!audit) throw Error('Audit mismatch');
    const effective =
      audit.state === 'APPROVED' &&
      (await act(id, dev, 'CHECK', audit.sequence).then(
        () => true,
        () => false,
      ));
    return { ...audit, slug, language, holder, effective, attempted };
  }
  const operations = {
    consent: [seller, 'CONSENT'],
    submit: [dev, 'SUBMIT'],
    interrupt: [dev, 'SUBMIT'],
    withdraw: [dev, 'WITHDRAW'],
    approve: [reviewer, 'APPROVE'],
    return: [reviewer, 'RETURN'],
    suspend: [ops, 'SUSPEND'],
    reopen: [ops, 'REOPEN'],
    revoke: [ops, 'REVOKE'],
  } as const;
  return async (command: string) => {
    const before = await read();
    if (command === 'read') return { ledger: before };
    if (command === 'consent' && attempted) return { ledger: before, error: 'RUN_UNAVAILABLE' };
    if (command === 'test') {
      if (attempted || before.state !== 'CONSENTED') return { ledger: before, error: 'RUN_UNAVAILABLE' };
      attempted = true;
      try {
        const result = await localEvidence(app, language, job(id, organization, before.version, language));
        await act(id, runner, 'ATTEST', before.sequence, { job: result });
      } catch {
        return { ledger: await read(), error: 'CHECK_FAILED' };
      }
    } else {
      if (!Object.hasOwn(operations, command)) throw Error('Unknown operation');
      const [actor, action] = operations[command as keyof typeof operations];
      try {
        await act(id, actor, action, before.sequence, { abort: command === 'interrupt' });
      } catch (err) {
        const ledger = await read();
        if (
          command === 'interrupt' &&
          err instanceof Error &&
          err.message === 'Injected rollback' &&
          ledger.sequence === before.sequence
        )
          return { ledger, rolledBack: true };
        return { ledger, error: 'ACTION_REFUSED' };
      }
    }
    return { ledger: await read() };
  };
}

export async function rehearse(app: Parameters<typeof sdkSteps>[1] & { f: Seed }, second: Seed) {
  const first = app.f;
  const ddl = await readFile(new URL('./applicationRegistry.sql', import.meta.url), 'utf8');

  // Exercise rollback of a complete DDL batch, not just individual writes.
  await expect(
    transaction(
      null,
      async (db) => {
        await db.query(ddl);
        throw Error('Rollback DDL');
      },
      true,
    ),
  ).rejects.toThrow('Rollback DDL');
  await transaction(null, (db) => db.query(ddl), true);
  const a = await lab(first),
    b = await lab(second);
  const { tx, register, act, dev, seller, runner, reviewer, ops, wrongSeller, job } = a;
  const registration = randomUUID();
  const [id, retry] = await Promise.all([
    register('studio', false, registration),
    register('studio', false, registration),
  ]);
  expect(retry).toBe(id);
  await expect(register('changed', false, registration)).rejects.toThrow('Refused');
  await b.register('studio');
  await expect(register('studio')).rejects.toMatchObject({ code: '23505' });
  for (const table of ['apps', 'revisions', 'events']) {
    const read = (tenant: number | null) =>
      transaction(tenant, async (db) => (await db.query(`SELECT tenant_id FROM registry_lab.${table}`)).rows);
    expect(await read(null)).toEqual([]);
    expect(await read(first.tenant)).toEqual([{ tenant_id: first.tenant }]);
    expect(await read(second.tenant)).toEqual([{ tenant_id: second.tenant }]);
    await expect(tx((db) => db.query(`DELETE FROM registry_lab.${table}`))).rejects.toMatchObject({
      code: '42501',
    });
  }
  await expect(
    tx((db) =>
      db.query(
        `INSERT INTO registry_lab.revisions
    SELECT tenant_id,app_id,2,author_id,representative_id,member_id,seller_id,sdk,digest
    FROM registry_lab.revisions WHERE app_id=$1`,
        [id],
      ),
    ),
  ).rejects.toThrow('Unbound revision');
  await expect(tx((db) => db.query(`UPDATE registry_lab.events SET state='REVOKED'`))).rejects.toMatchObject({
    code: '42501',
  });
  await expect(tx((db) => db.query(`UPDATE registry_lab.revisions SET sdk='java'`))).rejects.toMatchObject({
    code: '42501',
  });
  const insert = (tenant: number, product: number, env = 'SANDBOX') =>
    tx((db) =>
      db.query(
        `INSERT INTO registry_lab.apps(tenant_id,id,slug,environment,owner_id,product_id) VALUES ($1,$2,'invalid',$3,$4,$5)`,
        [tenant, randomUUID(), env, dev.id, product],
      ),
    );
  await expect(insert(second.tenant, second.productId)).rejects.toMatchObject({ code: '42501' });
  await expect(insert(first.tenant, second.productId)).rejects.toMatchObject({ code: '23503' });
  await expect(insert(first.tenant, first.productId, 'PRODUCTION')).rejects.toMatchObject({ code: '23514' });
  await expect(insert(first.tenant, first.productId)).rejects.toMatchObject({ code: '23503' });
  await expect(b.act(id, b.seller, 'CONSENT', 1)).rejects.toThrow('Refused');
  await expect(act(id, wrongSeller, 'CONSENT', 1)).rejects.toThrow('Refused');
  await expect(act(id, dev, 'PROMOTE', 1)).rejects.toThrow('Refused');
  const token = randomUUID();
  const duplicates = await Promise.all(
    Array.from({ length: 4 }, () => act(id, seller, 'CONSENT', 1, { token })),
  );
  expect(duplicates).toEqual(Array(4).fill({ seq: 2, state: 'CONSENTED' }));
  await expect(act(id, seller, 'CONSENT', 2, { token })).rejects.toThrow('Refused');
  // The personal run uses the same tenant, product and synthetic seller as
  // the registry. Finish the SDK generator (including worker and TLS cleanup)
  // before writing its local result. Cluster teardown is checked separately.
  const evidence = await localEvidence(app, 'typescript', job(id));
  for (const invalid of [{ reset: false }, { passed: false }, { digest: job(randomUUID()).digest }])
    await expect(act(id, runner, 'ATTEST', 2, { job: { ...evidence, ...invalid } })).rejects.toThrow(
      'Refused',
    );
  await act(id, runner, 'ATTEST', 2, { job: evidence });
  await act(id, dev, 'SUBMIT', 3);
  await expect(act(id, reviewer, 'APPROVE', 4, { abort: true })).rejects.toThrow('Injected rollback');
  await act(id, reviewer, 'APPROVE', 4);
  expect(await act(id, dev, 'CHECK', 5)).toEqual({ state: 'APPROVED', seq: 5 });
  await expect(tx((db) => db.query('UPDATE registry_lab.apps SET seq=1 WHERE id=$1', [id]))).rejects.toThrow(
    'Invalid registry head',
  );
  // Loss of reviewer eligibility invalidates the decision without altering the ledger.
  await tx((db) => db.query('UPDATE users SET email_verified=false WHERE id=$1', [reviewer.id]));
  await expect(act(id, dev, 'CHECK', 5)).rejects.toThrow('Refused');
  await act(id, ops, 'SUSPEND', 5);
  await tx((db) => db.query('UPDATE users SET email_verified=true WHERE id=$1', [reviewer.id]));
  await expect(act(id, dev, 'CHECK', 6)).rejects.toThrow('Refused');
  await act(id, ops, 'REOPEN', 6);
  await expect(act(id, dev, 'EDIT', 7, { sdk: 'java', abort: true })).rejects.toThrow('Injected rollback');
  await act(id, dev, 'EDIT', 7, { sdk: 'java' });
  await act(id, seller, 'CONSENT', 8);
  await expect(act(id, runner, 'ATTEST', 9, { job: evidence })).rejects.toThrow('Refused');
  const history = await tx(
    async (db) =>
      (
        await db.query('SELECT seq,revision,state FROM registry_lab.events WHERE app_id=$1 ORDER BY seq', [
          id,
        ])
      ).rows,
  );
  expect(history.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(history.map((r) => r.revision)).toEqual([1, 1, 1, 1, 1, 1, 2, 3, 3]);
  const profile = await tx((db) =>
    db.query(
      "SELECT profile,passed_checks,worker_closed FROM registry_lab.events WHERE app_id=$1 AND action='ATTEST'",
      [id],
    ),
  );
  expect(profile.rows).toEqual([{ profile: 'LOCAL_HTTPS', passed_checks: 9, worker_closed: true }]);
  // Additional race branches use synthetic checks to isolate database behavior.
  const concurrent = await register('revocation');
  await act(concurrent, seller, 'CONSENT', 1);
  await act(concurrent, runner, 'ATTEST', 2, { job: job(concurrent) });
  await act(concurrent, dev, 'SUBMIT', 3);
  await act(concurrent, reviewer, 'APPROVE', 4);
  // A read may serialize before the stop, but never after it at sequence 5.
  const [stop, check] = await Promise.allSettled([
    act(concurrent, ops, 'REVOKE', 5),
    act(concurrent, dev, 'CHECK', 5),
  ]);
  expect(stop).toMatchObject({ status: 'fulfilled', value: { seq: 6, state: 'REVOKED' } });
  if (check.status === 'fulfilled') expect(check.value).toEqual({ seq: 5, state: 'APPROVED' });
  else expect(check.reason).toMatchObject({ message: 'Stale' });
  await expect(act(concurrent, dev, 'CHECK', 6)).rejects.toThrow('Refused');
  const team = await register('team', true);
  await act(team, seller, 'CONSENT', 1);
  await expect(
    act(team, runner, 'ATTEST', 2, { job: { ...job(team, true), run: evidence.run } }),
  ).rejects.toMatchObject({ code: '23505' });
  await act(team, runner, 'ATTEST', 2, { job: job(team, true) });
  await act(team, dev, 'SUBMIT', 3);
  const race = await Promise.allSettled([
    act(team, reviewer, 'APPROVE', 4),
    act(team, reviewer, 'RETURN', 4),
  ]);
  expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(race.find((r) => r.status === 'rejected')).toMatchObject({ reason: Error('Stale') });
  await tx(async (db) => {
    await db.query('DELETE FROM organization_members WHERE tenant_id=$1 AND id=$2', [first.tenant, a.member]);
    await db.query(
      "INSERT INTO organization_members(tenant_id,org_id,user_id,role) VALUES ($1,$2,$3,'OWNER')",
      [first.tenant, a.org, dev.id],
    );
  });
  await expect(act(team, dev, 'EDIT', 5, { sdk: 'java' })).rejects.toThrow('Refused');
  await act(team, ops, 'REVOKE', 5);
  await expect(act(team, ops, 'REOPEN', 6)).rejects.toThrow('Refused');
  // Seller loss must block new approvals without blocking the stop path.
  await tx((db) =>
    db.query('UPDATE products SET vendor_id=$1 WHERE id=$2', [wrongSeller.id, first.productId]),
  );
  await expect(act(id, runner, 'ATTEST', 9, { job: job(id, false, 3, 'java') })).rejects.toThrow('Refused');
  await act(id, ops, 'REVOKE', 9);
}
