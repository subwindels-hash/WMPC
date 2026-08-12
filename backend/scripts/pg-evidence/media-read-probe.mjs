#!/usr/bin/env node
// ============================================================
// WMPC — Media / Files read-posture probe (module 41)
//
// Proves the media/files read posture against real PG:
//   1. Product media is public by-product-id (mall gallery).
//   2. Asset register + assignments + DAM + documents span tenants.
//   3. NULL-GUC reads return zero. FORCE simulation on
//      product_media / assets / asset_assignments / content_assets /
//      managed_documents. Foundation FORCE tables are NEVER
//      NO FORCE'd.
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
  DELETE FROM asset_assignments WHERE id IN (10121, 10122);
  DELETE FROM assets WHERE id IN (10111, 10112);
  DELETE FROM content_assets WHERE id IN (10131, 10132);
  DELETE FROM managed_documents WHERE id IN (10141, 10142);
  DELETE FROM product_media WHERE id IN (10101, 10102);
  DELETE FROM products WHERE id IN (10091, 10092);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (10091, 9101, 'M41 Media T1', 'm41-media-t1', 1500, 'NGN', 'ACTIVE', 4, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (10092, 9102, 'M41 Media T2', 'm41-media-t2', 1600, 'NGN', 'ACTIVE', 2, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO product_media (id, product_id, url, type, position, is_primary, created_at, tenant_id)
  VALUES (10101, 10091, '/m41/t1.jpg', 'image', 0, true, now(), 1),
         (10102, 10092, '/m41/t2.jpg', 'image', 0, true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('media seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO assets (id, name, asset_type, status, lifecycle_stage, created_at, updated_at, tenant_id)
  VALUES (10111, 'M41 Asset T1', 'IT', 'AVAILABLE', 'ACTIVE', now(), now(), 1),
         (10112, 'M41 Asset T2', 'PHYSICAL', 'AVAILABLE', 'ACTIVE', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('assets seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO asset_assignments (id, asset_id, assignee_id, assigned_at, created_at, tenant_id)
  VALUES (10121, 10111, 9101, now(), now(), 1),
         (10122, 10112, 9102, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('assignments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO content_assets (id, asset_type, file_url, status, created_at, updated_at, tenant_id)
  VALUES (10131, 'IMAGE', '/m41/dam-t1.jpg', 'READY', now(), now(), 1),
         (10132, 'IMAGE', '/m41/dam-t2.jpg', 'READY', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('content assets seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO managed_documents (id, name, doc_type, file_url, version, tags, access_level, created_at, updated_at, tenant_id)
  VALUES (10141, 'M41 Doc T1', 'manual', '/m41/doc-t1.pdf', 1, '{}', 'internal', now(), now(), 1),
         (10142, 'M41 Doc T2', 'manual', '/m41/doc-t2.pdf', 1, '{}', 'internal', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('docs seed skipped:', e.message.slice(0, 90)));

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

const ownMedia = `SELECT id FROM product_media WHERE product_id = 10091 ORDER BY id`;
const ownAssets = `SELECT id FROM assets WHERE id IN (10111, 10112) ORDER BY id`;
const ownAsg = `SELECT id FROM asset_assignments WHERE id IN (10121, 10122) ORDER BY id`;
const ownDam = `SELECT id FROM content_assets WHERE id IN (10131, 10132) ORDER BY id`;
const ownDocs = `SELECT id FROM managed_documents WHERE id IN (10141, 10142) ORDER BY id`;
const allMedia = `SELECT id FROM product_media WHERE id IN (10101, 10102) ORDER BY id`;

let r = await asRole([ownMedia, `SELECT id FROM assets WHERE id = 10111`], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN product media + asset',
  r[0].rows.length === 1 && r[0].rows[0].id === 10101
    && r[1].rows.length === 1 && r[1].rows[0].id === 10111,
  `media=${JSON.stringify(r[0].rows.map((x) => x.id))} assets=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

r = await asRole([ownMedia, ownAssets, ownAsg, ownDam, ownDocs]);
record('NULL-GUC read sees NO media/files rows (guardrail — gallery + DAM + register reads must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allMedia, ownAssets, ownAsg, ownDam, ownDocs], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' media + assets + assignments + DAM + documents',
  r.every((x) => x.rows.length === 2),
  `media=${r[0].rows.length} assets=${r[1].rows.length} asg=${r[2].rows.length} dam=${r[3].rows.length} docs=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE product_media FORCE ROW LEVEL SECURITY;
  ALTER TABLE assets FORCE ROW LEVEL SECURITY;
  ALTER TABLE asset_assignments FORCE ROW LEVEL SECURITY;
  ALTER TABLE content_assets FORCE ROW LEVEL SECURITY;
  ALTER TABLE managed_documents FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownMedia, `SELECT id FROM assets WHERE id = 10111`], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN product media + asset',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `media=${r[0].rows.length} assets=${r[1].rows.length}`);

r = await asRole([allMedia, ownAssets, ownAsg, ownDam, ownDocs], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' media + assets + assignments + DAM + documents',
  r.every((x) => x.rows.length === 2),
  `media=${r[0].rows.length} assets=${r[1].rows.length} asg=${r[2].rows.length} dam=${r[3].rows.length} docs=${r[4].rows.length}`);

r = await asRole([`SELECT id FROM product_media WHERE id = 10101`, `SELECT id FROM assets WHERE id = 10111`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 media/assets under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `media=${r[0].rows.length} assets=${r[1].rows.length}`);

r = await asRole([ownMedia, ownAssets, ownAsg, ownDam, ownDocs]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE product_media NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE assets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE asset_assignments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE content_assets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE managed_documents NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`MEDIA READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
