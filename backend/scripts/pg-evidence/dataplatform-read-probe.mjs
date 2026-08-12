#!/usr/bin/env node
// ============================================================
// WMPC — Data Platform / Mesh read-posture probe (module 49)
//
// Proves the data-platform read posture against real PG:
//   1. Owner tenant context reads its OWN catalog + product +
//      twin + graph node + network.
//   2. Admin catalogs span tenants (platform SUPER_ADMIN).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      data_catalogs / data_products / digital_twin_assets /
//      knowledge_graph_nodes / digital_twin_networks.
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
  DELETE FROM data_catalogs WHERE id IN (10401, 10402);
  DELETE FROM data_products WHERE id IN (10411, 10412);
  DELETE FROM digital_twin_assets WHERE id IN (10421, 10422);
  DELETE FROM knowledge_graph_nodes WHERE id IN (10431, 10432);
  DELETE FROM digital_twin_networks WHERE id IN (10441, 10442);
`);

await admin.query(`
  INSERT INTO data_catalogs (id, name, type, location, classification, pii_fields, created_at, tenant_id)
  VALUES (10401, 'm49-cat-t1', 'table', 'schema.t1', 'internal', ARRAY[]::text[], now(), 1),
         (10402, 'm49-cat-t2', 'table', 'schema.t2', 'internal', ARRAY[]::text[], now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('catalogs seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO data_products (id, name, domain, schema, quality, status, created_at, updated_at, tenant_id)
  VALUES (10411, 'm49-dp-t1', 'commerce', '{}'::jsonb, 80, 'PUBLISHED', now(), now(), 1),
         (10412, 'm49-dp-t2', 'commerce', '{}'::jsonb, 80, 'PUBLISHED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_twin_assets (id, asset_type, name, properties, status, created_at, tenant_id)
  VALUES (10421, 'marketplace', 'm49-twin-t1', '{}'::jsonb, 'HEALTHY', now(), 1),
         (10422, 'marketplace', 'm49-twin-t2', '{}'::jsonb, 'HEALTHY', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('twins seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO knowledge_graph_nodes (id, node_type, properties, created_at, tenant_id)
  VALUES (10431, 'product', '{"name":"m49-node-t1"}'::jsonb, now(), 1),
         (10432, 'product', '{"name":"m49-node-t2"}'::jsonb, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('nodes seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_twin_networks (id, name, network_type, nodes, edges, health_score, is_active, created_at, updated_at, tenant_id)
  VALUES (10441, 'm49-net-t1', 'marketplace', '[]'::jsonb, '[]'::jsonb, 90, true, now(), now(), 1),
         (10442, 'm49-net-t2', 'marketplace', '[]'::jsonb, '[]'::jsonb, 90, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('networks seed skipped:', e.message.slice(0, 90)));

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

const ownCat = `SELECT id FROM data_catalogs WHERE id IN (10401, 10402) AND tenant_id = 1 ORDER BY id`;
const ownDp = `SELECT id FROM data_products WHERE id IN (10411, 10412) AND tenant_id = 1 ORDER BY id`;
const ownTwin = `SELECT id FROM digital_twin_assets WHERE id IN (10421, 10422) AND tenant_id = 1 ORDER BY id`;
const ownNode = `SELECT id FROM knowledge_graph_nodes WHERE id IN (10431, 10432) AND tenant_id = 1 ORDER BY id`;
const ownNet = `SELECT id FROM digital_twin_networks WHERE id IN (10441, 10442) AND tenant_id = 1 ORDER BY id`;
const allCat = `SELECT id FROM data_catalogs WHERE id IN (10401, 10402) ORDER BY id`;
const allDp = `SELECT id FROM data_products WHERE id IN (10411, 10412) ORDER BY id`;
const allTwin = `SELECT id FROM digital_twin_assets WHERE id IN (10421, 10422) ORDER BY id`;
const allNode = `SELECT id FROM knowledge_graph_nodes WHERE id IN (10431, 10432) ORDER BY id`;
const allNet = `SELECT id FROM digital_twin_networks WHERE id IN (10441, 10442) ORDER BY id`;

let r = await asRole([ownCat, ownDp, ownTwin, ownNode, ownNet], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN catalog + product + twin + node + network',
  r[0].rows.length === 1 && r[0].rows[0].id === 10401
    && r[1].rows.length === 1 && r[1].rows[0].id === 10411
    && r[2].rows.length === 1 && r[2].rows[0].id === 10421
    && r[3].rows.length === 1 && r[3].rows[0].id === 10431
    && r[4].rows.length === 1 && r[4].rows[0].id === 10441,
  `cat=${JSON.stringify(r[0].rows.map((x) => x.id))} dp=${JSON.stringify(r[1].rows.map((x) => x.id))} twin=${JSON.stringify(r[2].rows.map((x) => x.id))} node=${JSON.stringify(r[3].rows.map((x) => x.id))} net=${JSON.stringify(r[4].rows.map((x) => x.id))}`);

r = await asRole([ownCat, ownDp, ownTwin, allCat, allNode, allNet]);
record('NULL-GUC read sees NO data-platform rows (guardrail — admin catalogs must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allCat, allDp, allTwin, allNode, allNet], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' catalogs + products + twins + nodes + networks',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cat=${r[0].rows.length} dp=${r[1].rows.length} twin=${r[2].rows.length} node=${r[3].rows.length} net=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE data_catalogs FORCE ROW LEVEL SECURITY;
  ALTER TABLE data_products FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_twin_assets FORCE ROW LEVEL SECURITY;
  ALTER TABLE knowledge_graph_nodes FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_twin_networks FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownCat, ownDp, ownTwin, ownNode, ownNet], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN catalog + product + twin + node + network',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1
    && r[3].rows.length === 1 && r[4].rows.length === 1,
  `cat=${r[0].rows.length} dp=${r[1].rows.length} twin=${r[2].rows.length} node=${r[3].rows.length} net=${r[4].rows.length}`);

r = await asRole([allCat, allDp, allTwin, allNode, allNet], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' catalogs + products + twins + nodes + networks',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `cat=${r[0].rows.length} dp=${r[1].rows.length} twin=${r[2].rows.length} node=${r[3].rows.length} net=${r[4].rows.length}`);

r = await asRole([ownCat, ownDp, ownTwin], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 catalog/product/twin under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `cat=${r[0].rows.length} dp=${r[1].rows.length} twin=${r[2].rows.length}`);

r = await asRole([ownCat, ownDp, ownTwin, allCat, allNode, allNet]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE data_catalogs NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE data_products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_twin_assets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE knowledge_graph_nodes NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_twin_networks NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`DATA-PLATFORM READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
