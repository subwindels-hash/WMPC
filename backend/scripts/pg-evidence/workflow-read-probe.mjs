#!/usr/bin/env node
// ============================================================
// WMPC — Workflow / Governance read-posture probe (module 48)
//
// Proves the workflow/governance read posture against real PG:
//   1. Owner tenant context reads its OWN workflow + run +
//      policy + body + checklist.
//   2. Admin catalogs span tenants (platform SUPER_ADMIN).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      workflows / workflow_runs / governance_policies /
//      governance_bodies / compliance_checklists.
//      Foundation FORCE tables are NEVER NO FORCE'd.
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

await admin.query(`
  INSERT INTO roles (id, name, created_at, updated_at)
  VALUES (1, 'VENDOR', now(), now())
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('roles seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
    account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (9101, 'wallet-t1@example.com', 'x', 'W', 'One', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9102, 'wallet-t2@example.com', 'x', 'W', 'Two', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('users seed skipped:', e.message.slice(0, 80)));

await admin.query(`
  DELETE FROM workflow_runs WHERE id IN (10361, 10362);
  DELETE FROM workflows WHERE id IN (10351, 10352);
  DELETE FROM governance_policies WHERE id IN (10371, 10372);
  DELETE FROM governance_bodies WHERE id IN (10381, 10382);
  DELETE FROM compliance_checklists WHERE id IN (10391, 10392);
`);

await admin.query(`
  INSERT INTO workflows (id, name, trigger, is_active, nodes, version, created_at, updated_at, tenant_id)
  VALUES (10351, 'm48-wf-t1', 'MANUAL', true, '[]'::jsonb, 1, now(), now(), 1),
         (10352, 'm48-wf-t2', 'MANUAL', true, '[]'::jsonb, 1, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('workflows seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO workflow_runs (id, workflow_id, status, context, current_node, started_at, tenant_id)
  VALUES (10361, 10351, 'RUNNING', '{}'::jsonb, 0, now(), 1),
         (10362, 10352, 'RUNNING', '{}'::jsonb, 0, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('workflow_runs seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO governance_policies (id, name, category, content, version, status, created_at, updated_at, tenant_id)
  VALUES (10371, 'm48-policy-t1', 'compliance', 'M48 T1', 1, 'ENFORCED', now(), now(), 1),
         (10372, 'm48-policy-t2', 'compliance', 'M48 T2', 1, 'ENFORCED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('policies seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO governance_bodies (id, name, body_type, members, status, created_at, tenant_id)
  VALUES (10381, 'm48-body-t1', 'cab', '[]'::jsonb, 'ACTIVE', now(), 1),
         (10382, 'm48-body-t2', 'cab', '[]'::jsonb, 'ACTIVE', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('bodies seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO compliance_checklists (id, name, regulation, items, status, created_at, updated_at, tenant_id)
  VALUES (10391, 'm48-check-t1', 'NDPR', '[]'::jsonb, 'IN_PROGRESS', now(), now(), 1),
         (10392, 'm48-check-t2', 'NDPR', '[]'::jsonb, 'IN_PROGRESS', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('checklists seed skipped:', e.message.slice(0, 90)));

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

const ownWf = `SELECT id FROM workflows WHERE id IN (10351, 10352) AND tenant_id = 1 ORDER BY id`;
const ownRun = `SELECT id FROM workflow_runs WHERE id IN (10361, 10362) AND tenant_id = 1 ORDER BY id`;
const ownPol = `SELECT id FROM governance_policies WHERE id IN (10371, 10372) AND tenant_id = 1 ORDER BY id`;
const ownBody = `SELECT id FROM governance_bodies WHERE id IN (10381, 10382) AND tenant_id = 1 ORDER BY id`;
const ownChk = `SELECT id FROM compliance_checklists WHERE id IN (10391, 10392) AND tenant_id = 1 ORDER BY id`;
const allWf = `SELECT id FROM workflows WHERE id IN (10351, 10352) ORDER BY id`;
const allRun = `SELECT id FROM workflow_runs WHERE id IN (10361, 10362) ORDER BY id`;
const allPol = `SELECT id FROM governance_policies WHERE id IN (10371, 10372) ORDER BY id`;
const allBody = `SELECT id FROM governance_bodies WHERE id IN (10381, 10382) ORDER BY id`;
const allChk = `SELECT id FROM compliance_checklists WHERE id IN (10391, 10392) ORDER BY id`;

let r = await asRole([ownWf, ownRun, ownPol, ownBody, ownChk], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN workflow + run + policy + body + checklist',
  r[0].rows.length === 1 && r[0].rows[0].id === 10351
    && r[1].rows.length === 1 && r[1].rows[0].id === 10361
    && r[2].rows.length === 1 && r[2].rows[0].id === 10371
    && r[3].rows.length === 1 && r[3].rows[0].id === 10381
    && r[4].rows.length === 1 && r[4].rows[0].id === 10391,
  `wf=${JSON.stringify(r[0].rows.map((x) => x.id))} run=${JSON.stringify(r[1].rows.map((x) => x.id))} pol=${JSON.stringify(r[2].rows.map((x) => x.id))} body=${JSON.stringify(r[3].rows.map((x) => x.id))} chk=${JSON.stringify(r[4].rows.map((x) => x.id))}`);

r = await asRole([ownWf, ownRun, ownPol, allWf, allBody, allChk]);
record('NULL-GUC read sees NO workflow/governance rows (guardrail — admin catalogs must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allWf, allRun, allPol, allBody, allChk], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' workflows + runs + policies + bodies + checklists',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `wf=${r[0].rows.length} run=${r[1].rows.length} pol=${r[2].rows.length} body=${r[3].rows.length} chk=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE workflows FORCE ROW LEVEL SECURITY;
  ALTER TABLE workflow_runs FORCE ROW LEVEL SECURITY;
  ALTER TABLE governance_policies FORCE ROW LEVEL SECURITY;
  ALTER TABLE governance_bodies FORCE ROW LEVEL SECURITY;
  ALTER TABLE compliance_checklists FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownWf, ownRun, ownPol, ownBody, ownChk], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN workflow + run + policy + body + checklist',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1
    && r[3].rows.length === 1 && r[4].rows.length === 1,
  `wf=${r[0].rows.length} run=${r[1].rows.length} pol=${r[2].rows.length} body=${r[3].rows.length} chk=${r[4].rows.length}`);

r = await asRole([allWf, allRun, allPol, allBody, allChk], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' workflows + runs + policies + bodies + checklists',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `wf=${r[0].rows.length} run=${r[1].rows.length} pol=${r[2].rows.length} body=${r[3].rows.length} chk=${r[4].rows.length}`);

r = await asRole([ownWf, ownRun, ownPol], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 workflow/run/policy under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `wf=${r[0].rows.length} run=${r[1].rows.length} pol=${r[2].rows.length}`);

r = await asRole([ownWf, ownRun, ownPol, allWf, allBody, allChk]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE workflows NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE workflow_runs NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE governance_policies NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE governance_bodies NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE compliance_checklists NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`WORKFLOW READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
