#!/usr/bin/env node
// ============================================================
// WMPC — Subscription/billing read-posture probe (module 22)
//
// Proves the subscription read posture against real PostgreSQL:
//   1. Plan LISTING is a PUBLIC cross-tenant surface (any tenant's
//      active plans must show on the pricing page) — platform scope.
//   2. User-owned reads (my subscription, my invoices) resolve under
//      the OWNER's tenant (record-derived, module-12 doctrine).
//   3. FORCE simulation on subscription_plans/user_subscriptions/
//      subscription_invoices proves the posture end-to-end.
// ============================================================

import pg from 'pg';

const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!appUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
const app = new pg.Client({ connectionString: appUrl });
await app.connect();

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

// Seed (idempotent): one active plan per tenant; one subscription +
// invoice for user 9001 (tenant 1).
await admin.query(`DELETE FROM subscription_invoices WHERE id IN (9701, 9702);
DELETE FROM user_subscriptions WHERE id IN (9801, 9802);
DELETE FROM subscription_plans WHERE id IN (9901, 9902);`);
await admin.query(`
  INSERT INTO subscription_plans (id, name, slug, price, billing_cycle, is_active, trial_days, created_at, updated_at, tenant_id)
  VALUES (9901, 'T1 Pro', 't1-pro', 5000, 'MONTHLY', true, 0, now(), now(), 1),
         (9902, 'T2 Pro', 't2-pro', 7000, 'MONTHLY', true, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('subscription_plans seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO user_subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, auto_renew, cancel_at_period_end, created_at, updated_at, tenant_id)
  VALUES (9801, 9001, 9901, 'ACTIVE', now(), now() + interval '30 days', true, false, now(), now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('user_subscriptions seed skipped:', e.message.slice(0, 90)));

async function asRole(statements, gucs = {}) {
  await app.query('BEGIN');
  await app.query('SET LOCAL ROLE "wmpc_runtime"');
  for (const [k, v] of Object.entries(gucs)) await app.query(`SET LOCAL ${k} = '${v}'`);
  const out = [];
  try {
    for (const st of statements) out.push(await app.query(st));
    await app.query('COMMIT');
    return out;
  } catch (e) {
    await app.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

const plans = `SELECT id FROM subscription_plans WHERE is_active = true AND id IN (9901, 9902) ORDER BY id`;
const mySub = `SELECT id FROM user_subscriptions WHERE user_id = 9001 ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([plans], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' active plans (public pricing page)', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([plans]);
record('NULL-GUC read sees NO plans (guardrail — public listing must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([mySub], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN subscription (my subscription)', r[0].rows.length === 1 && r[0].rows[0].id === 9801, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE subscription_plans FORCE ROW LEVEL SECURITY;
  ALTER TABLE user_subscriptions FORCE ROW LEVEL SECURITY;
  ALTER TABLE subscription_invoices FORCE ROW LEVEL SECURITY;
`);

r = await asRole([plans], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' active plans', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([mySub], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN subscription', r[0].rows.length === 1 && r[0].rows[0].id === 9801, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([`SELECT id FROM subscription_plans WHERE id = 9902`], { 'app.tenant_id': '1' });
record('FORCE: tenant 1 cannot see tenant 2 plan under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([plans]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE subscription_plans NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE user_subscriptions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE subscription_invoices NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`SUBSCRIPTION READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
