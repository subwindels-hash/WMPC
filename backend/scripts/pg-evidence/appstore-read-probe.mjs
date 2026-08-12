#!/usr/bin/env node
// ============================================================
// WMPC — App Store / Theme Studio read-posture probe (module 39)
//
// Proves the app-store / theme catalog read posture against real PG:
//   1. App catalog + versions + theme packages/themes span the mall.
//   2. NULL-GUC reads return zero.
//   3. FORCE simulation on app_store_apps / app_store_versions /
//      themes / theme_packages.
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
  DELETE FROM app_store_versions WHERE id IN (9871, 9872);
  DELETE FROM app_store_apps WHERE id IN (9861, 9862);
  DELETE FROM theme_packages WHERE id IN (9891, 9892);
  DELETE FROM themes WHERE id IN (9881, 9882);
`);

await admin.query(`
  INSERT INTO app_store_apps (id, name, slug, app_type, developer, version, is_verified, is_active, created_at, updated_at, tenant_id)
  VALUES (9861, 'M39 App T1', 'm39-app-t1', 'marketplace', 'Dev One', '1.0.0', true, true, now(), now(), 1),
         (9862, 'M39 App T2', 'm39-app-t2', 'payment', 'Dev Two', '1.0.0', true, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('apps seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO app_store_versions (id, app_id, version, changelog, is_active, created_at, tenant_id)
  VALUES (9871, 9861, '1.0.0', 't1', true, now(), 1),
         (9872, 9862, '1.0.0', 't2', true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('versions seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO themes (id, name, config, is_active, is_default, created_at, updated_at, tenant_id)
  VALUES (9881, 'M39 Theme T1', '{}', true, false, now(), now(), 1),
         (9882, 'M39 Theme T2', '{}', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('themes seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO theme_packages (id, theme_id, name, slug, config, is_active, created_at, tenant_id)
  VALUES (9891, 9881, 'M39 Pack T1', 'm39-pack-t1', '{}', true, now(), 1),
         (9892, 9882, 'M39 Pack T2', 'm39-pack-t2', '{}', true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('packages seed skipped:', e.message.slice(0, 90)));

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

const apps = `SELECT id FROM app_store_apps WHERE id IN (9861, 9862) ORDER BY id`;
const versions = `SELECT id FROM app_store_versions WHERE id IN (9871, 9872) ORDER BY id`;
const themes = `SELECT id FROM themes WHERE id IN (9881, 9882) ORDER BY id`;
const packs = `SELECT id FROM theme_packages WHERE id IN (9891, 9892) ORDER BY id`;
const ownApps = `SELECT id FROM app_store_apps WHERE id = 9861`;

let r = await asRole([ownApps, packs], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN app + theme package',
  r[0].rows.length === 1 && r[0].rows[0].id === 9861
    && r[1].rows.length === 1 && r[1].rows[0].id === 9891,
  `apps=${JSON.stringify(r[0].rows.map((x) => x.id))} packs=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

r = await asRole([apps, versions, themes, packs]);
record('NULL-GUC read sees NO app/theme rows (guardrail — catalog reads must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([apps, versions, themes, packs], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' apps + versions + themes + packages',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `apps=${r[0].rows.length} vers=${r[1].rows.length} themes=${r[2].rows.length} packs=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE app_store_apps FORCE ROW LEVEL SECURITY;
  ALTER TABLE app_store_versions FORCE ROW LEVEL SECURITY;
  ALTER TABLE themes FORCE ROW LEVEL SECURITY;
  ALTER TABLE theme_packages FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownApps], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN app', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([apps, versions, themes, packs], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' app-store + theme catalogs',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `apps=${r[0].rows.length} vers=${r[1].rows.length} themes=${r[2].rows.length} packs=${r[3].rows.length}`);

r = await asRole([`SELECT id FROM app_store_apps WHERE id = 9861`, `SELECT id FROM themes WHERE id = 9881`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 apps/themes under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `apps=${r[0].rows.length} themes=${r[1].rows.length}`);

r = await asRole([apps, versions, themes, packs]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE app_store_apps NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE app_store_versions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE themes NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE theme_packages NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`APP STORE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
