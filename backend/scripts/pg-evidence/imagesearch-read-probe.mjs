#!/usr/bin/env node
// ============================================================
// WMPC — Image / Voice Search read-posture probe (module 45)
//
// Proves the visual-search read posture against real PG:
//   1. product_visual_index rows are product-owned mall data.
//   2. Owner tenant sees its OWN index + product.
//   3. NULL-GUC reads return zero. Platform sees both tenants.
//   4. FORCE simulation on product_visual_index / products.
//      Foundation FORCE tables are NEVER NO FORCE'd.
// Voice STT has no Prisma — it feeds searchProducts (module 14).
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
  DELETE FROM product_visual_index WHERE id IN (10261, 10262);
  DELETE FROM products WHERE id IN (10251, 10252);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES
    (10251, 9101, 'M45 Visual T1', 'm45-visual-t1', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (10252, 9102, 'M45 Visual T2', 'm45-visual-t2', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO product_visual_index (id, product_id, hash, hash_bits, created_at, updated_at, tenant_id)
  VALUES (10261, 10251, 'aaaaaaaaaaaaaaaa', 64, now(), now(), 1),
         (10262, 10252, 'bbbbbbbbbbbbbbbb', 64, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('visual index seed skipped:', e.message.slice(0, 90)));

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

const ownIdx = `SELECT id FROM product_visual_index WHERE id IN (10261, 10262) AND tenant_id = 1 ORDER BY id`;
const ownProd = `SELECT id FROM products WHERE id IN (10251, 10252) AND tenant_id = 1 ORDER BY id`;
const allIdx = `SELECT id FROM product_visual_index WHERE id IN (10261, 10262) ORDER BY id`;
const allProd = `SELECT id FROM products WHERE id IN (10251, 10252) ORDER BY id`;
const byHash = `SELECT id FROM product_visual_index WHERE hash = 'aaaaaaaaaaaaaaaa'`;

let r = await asRole([ownIdx, ownProd], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN visual index + product',
  r[0].rows.length === 1 && r[0].rows[0].id === 10261
    && r[1].rows.length === 1 && r[1].rows[0].id === 10251,
  `idx=${JSON.stringify(r[0].rows.map((x) => x.id))} prod=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

r = await asRole([ownIdx, ownProd, allIdx, allProd, byHash]);
record('NULL-GUC read sees NO visual-index/product rows (guardrail — public image search must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allIdx, allProd, byHash], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' visual indexes + products (public image search)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 1,
  `idx=${r[0].rows.length} prod=${r[1].rows.length} hash=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE product_visual_index FORCE ROW LEVEL SECURITY;
  ALTER TABLE products FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownIdx, ownProd], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN visual index + product',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `idx=${r[0].rows.length} prod=${r[1].rows.length}`);

r = await asRole([allIdx, allProd], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' visual indexes + products',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `idx=${r[0].rows.length} prod=${r[1].rows.length}`);

r = await asRole([ownIdx, ownProd], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 visual index/product under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `idx=${r[0].rows.length} prod=${r[1].rows.length}`);

r = await asRole([ownIdx, ownProd, allIdx, byHash]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE product_visual_index NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE products NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`IMAGE-SEARCH READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
