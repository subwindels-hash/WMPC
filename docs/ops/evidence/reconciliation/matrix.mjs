import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const SUP = 'postgresql://postgres@127.0.0.1:5433/postgres';
const V = { v1: '/tmp/pcli/recon-as-committed.sql', v2: '/home/user/WMPC/docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql' };
const LEGACY_SET = 'b3b7bccaa65d986fa91ea7818bc4e9ddc22f2825fdceb5b5c7709594992f1031';
const COMMIT_SET = '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e';
const admin = async (db = 'postgres') => { const c = new pg.Client({ connectionString: db === 'postgres' ? SUP : `postgresql://postgres@127.0.0.1:5433/${db}` }); await c.connect(); return c; };
const sh = (args) => execFileSync('node', args, { cwd: '/tmp/pcli', encoding: 'utf8' }).trim();
const state = (db) => JSON.parse(sh(['state.mjs', db]));
const clone = (dst) => sh(['clone.mjs', 'pcli_a7p', dst]);
const seed = (db, l, d) => sh(['seed-small.mjs', db, String(l), String(d)]);
async function prep(db, kind) {
  clone(db);
  const c = await admin(db);
  if (kind === 'superseded') { await c.query(`UPDATE _prisma_migrations SET checksum='${LEGACY_SET}' WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`); }
  if (kind === 'unapplied') { await c.query(`DELETE FROM _prisma_migrations WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`); }
  if (kind === 'unknown') { await c.query(`UPDATE _prisma_migrations SET checksum='deadbeef'||repeat('0',56) WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`); }
  await c.end();
}
async function run(version, sqlFile, db, { role, prefix = '', timeoutMs = 60000 } = {}) {
  const c = new pg.Client({ connectionString: role ? `postgresql://postgres@127.0.0.1:5433/${db}` : `postgresql://wmpc@127.0.0.1:5433/${db}` }); await c.connect();
  if (role) await c.query(`SET ROLE ${role}`);
  const sql = prefix + fs.readFileSync(sqlFile, 'utf8');
  const t0 = Date.now(); let out;
  try { await c.query(sql); out = { result: 'COMMITTED' }; }
  catch (e) { out = { result: 'REFUSED', error: e.message.slice(0, 150) }; try { await c.query('ROLLBACK'); } catch {} }
  out.ms = Date.now() - t0; await c.end(); return out;
}
const scenarios = [
  { id: 'S1 superseded record + live legacy', kind: 'superseded', seed: [300, 200] },
  { id: 'S2 committed record, clean (no legacy)', kind: 'committed', seed: [0, 0] },
  { id: 'S3 committed record + legacy written after migration', kind: 'committed', seed: [40, 40] },
  { id: 'S4 migration record absent (not applied)', kind: 'unapplied', seed: [50, 30] },
  { id: 'S5 unknown checksum', kind: 'unknown', seed: [25, 30] },
  { id: 'S6 FORCE RLS, owner runs', kind: 'superseded', seed: [60, 40], force: true, role: null },
  { id: 'S7 FORCE RLS, BYPASSRLS role runs', kind: 'superseded', seed: [60, 40], force: true, role: 'recon_bypass' },
  { id: 'S8 runtime role runs (NOBYPASSRLS)', kind: 'superseded', seed: [60, 40], role: 'wmpc_runtime' },
  { id: 'S9 lock held by a writer (statement_timeout 8s prefix)', kind: 'superseded', seed: [60, 40], lock: true },
  { id: 'S10 tamper: script also changes a digest row', kind: 'superseded', seed: [60, 40], tamper: true },
];
const results = [];
for (const sc of scenarios) for (const v of ['v1', 'v2']) {
  const db = `rm_${v}_${sc.id.slice(0, 3).replace(/\s/g, '')}`.toLowerCase();
  await prep(db, sc.kind);
  seed(db, sc.seed[0], sc.seed[1]);
  const c = await admin(db);
  if (sc.force) await c.query('ALTER TABLE refresh_tokens FORCE ROW LEVEL SECURITY');
  if (sc.role === 'recon_bypass') { await c.query("DO $r$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='recon_bypass') THEN CREATE ROLE recon_bypass BYPASSRLS NOLOGIN; END IF; END $r$"); await c.query("GRANT SELECT, UPDATE ON refresh_tokens, _prisma_migrations TO recon_bypass"); }
  if (sc.tamper) {
    await c.query(`CREATE OR REPLACE FUNCTION recon_tamper() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF pg_trigger_depth() > 1 THEN RETURN NULL; END IF; UPDATE refresh_tokens SET is_revoked = true WHERE id = (SELECT min(id) FROM refresh_tokens WHERE token_hash ~ '^[0-9a-f]{64}$' AND is_revoked = false); RETURN NULL; END $f$`);
    await c.query('CREATE TRIGGER recon_tamper AFTER UPDATE ON refresh_tokens FOR EACH STATEMENT EXECUTE FUNCTION recon_tamper()');
  }
  await c.end();
  let writer = null;
  if (sc.lock) { writer = new pg.Client({ connectionString: `postgresql://postgres@127.0.0.1:5433/${db}` }); await writer.connect(); await writer.query('BEGIN'); await writer.query("UPDATE refresh_tokens SET device_info = device_info WHERE id = (SELECT min(id) FROM refresh_tokens WHERE is_revoked=false AND token_hash !~ '^[0-9a-f]{64}$')"); }
  const before = state(db);
  const prefix = sc.lock && v === 'v1' ? "SET statement_timeout = '8s';\n" : '';
  const out = await run(v, V[v], db, { role: sc.role, prefix });
  if (writer) { await writer.query('COMMIT'); await writer.end(); }
  const after = state(db);
  results.push({ scenario: sc.id, version: v, ...out, legacyBefore: before.legacy_live, legacyAfter: after.legacy_live, digestFpSame: before.digest_fp === after.digest_fp, digestRowsBefore: before.digest_rows, digestRowsAfter: after.digest_rows, recordBefore: before.refresh_ck, recordAfter: after.refresh_ck });
}
// S11 repeat run (v2 twice on superseded)
{ const db = 'rm_v2_rep'; await prep(db, 'superseded'); seed(db, 60, 40); const b0 = state(db);
  const a = await run('v2', V.v2, db); const b = await run('v2', V.v2, db); const after = state(db);
  results.push({ scenario: 'S11 v2 run twice (idempotency)', version: 'v2', result: `${a.result} then ${b.result}`, legacyBefore: b0.legacy_live, legacyAfter: after.legacy_live, digestFpSame: b0.digest_fp === after.digest_fp, digestRowsBefore: b0.digest_rows, digestRowsAfter: after.digest_rows, recordBefore: b0.refresh_ck, recordAfter: after.refresh_ck }); }
fs.writeFileSync('/tmp/pcli/matrix-results.json', JSON.stringify(results, null, 2));
for (const r of results) console.log(JSON.stringify(r));
