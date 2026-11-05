// Session 3: execute reconciliation v2 through the real psql client with ON_ERROR_STOP=1 on disposable databases.
// Usage: node psql-path.mjs. Never targets the shared local DB or production.
import { execFileSync, spawnSync } from 'node:child_process';
import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';
const PSQL = '/tmp/pgclient/pgserver/pginstall/bin/psql';
const ENV = { ...process.env, LD_LIBRARY_PATH: '/tmp/pgclient/pgserver.libs:/tmp/pgclient/pgserver/pginstall/lib' };
const V2 = '/home/user/WMPC/docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql';
const LEGACY_SET = 'b3b7bccaa65d986fa91ea7818bc4e9ddc22f2825fdceb5b5c7709594992f1031';
const sup = async (db) => { const c = new pg.Client({ connectionString: `postgresql://postgres@127.0.0.1:5433/${db}` }); await c.connect(); return c; };
const state = (db) => JSON.parse(execFileSync('node', ['state.mjs', db], { cwd: '/tmp/pcli', encoding: 'utf8' }));
const runPsql = (db) => spawnSync(PSQL, ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', V2, `postgresql://wmpc@127.0.0.1:5433/${db}`], { env: ENV, encoding: 'utf8', timeout: 120000 });
async function prep(db, kind, legacy, digest) {
  execFileSync('node', ['clone.mjs', 'pcli_a7p', db], { cwd: '/tmp/pcli' });
  const c = await sup(db);
  if (kind === 'superseded') await c.query(`UPDATE _prisma_migrations SET checksum='${LEGACY_SET}' WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`);
  if (kind === 'unapplied') await c.query(`DELETE FROM _prisma_migrations WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`);
  if (kind === 'unknown') await c.query(`UPDATE _prisma_migrations SET checksum='deadbeef'||repeat('0',56) WHERE migration_name='20261105100000_refresh_token_sha256_lookup'`);
  await c.end();
  execFileSync('node', ['seed-small.mjs', db, String(legacy), String(digest)], { cwd: '/tmp/pcli' });
}
const out = [];
const record = (name, before, rc, stderr, after, expectRc, expectUnchanged) => {
  const ok = (rc === 0) === expectRc && (expectUnchanged ? before.digest_fp === after.digest_fp && before.legacy_live === after.legacy_live && before.refresh_ck === after.refresh_ck : true);
  const postOk = !expectRc ? true : (after.legacy_live === 0 && String(after.refresh_ck).startsWith('8882a840c4b5'));
  out.push({ scenario: name, psqlExit: rc, expectedExit: expectRc ? 0 : 'non-zero', legacyBefore: before.legacy_live, legacyAfter: after.legacy_live, digestFpSame: before.digest_fp === after.digest_fp, recordBefore: before.refresh_ck, recordAfter: after.refresh_ck, pass: ok && postOk, stderrHead: (stderr || '').split('\n').filter(Boolean).slice(0, 2).join(' | ').slice(0, 200) });
};
// P1: superseded + 300 live legacy → must commit
await prep('psql_p1', 'superseded', 300, 200);
{ const b = state('psql_p1'); const r = runPsql('psql_p1'); const a = state('psql_p1'); record('P1 superseded, 300 live legacy (expect commit)', b, r.status, r.stderr, a, true, false); }
// P2: repeat → no-op commit
{ const b = state('psql_p1'); const r = runPsql('psql_p1'); const a = state('psql_p1'); record('P2 repeat run after success (expect no-op commit)', b, r.status, r.stderr, a, true, true); }
// P3: record absent → refusal, nothing changed
await prep('psql_p3', 'unapplied', 50, 30);
{ const b = state('psql_p3'); const r = runPsql('psql_p3'); const a = state('psql_p3'); record('P3 migration record absent (expect refusal)', b, r.status, r.stderr, a, false, true); }
// P4: unknown checksum → refusal
await prep('psql_p4', 'unknown', 25, 30);
{ const b = state('psql_p4'); const r = runPsql('psql_p4'); const a = state('psql_p4'); record('P4 unknown checksum (expect refusal)', b, r.status, r.stderr, a, false, true); }
// P5: writer holds a legacy row lock → lock_timeout 5 s, refusal, nothing changed
await prep('psql_p5', 'superseded', 60, 40);
{
  const w = await sup('psql_p5'); await w.query('BEGIN');
  await w.query(`UPDATE refresh_tokens SET is_revoked = is_revoked WHERE id = (SELECT min(id) FROM refresh_tokens WHERE token_hash !~ '^[0-9a-f]{64}$' AND is_revoked=false)`);
  const b = state('psql_p5'); const t0 = Date.now(); const r = runPsql('psql_p5'); const ms = Date.now() - t0;
  await w.query('COMMIT'); await w.end();
  const a = state('psql_p5'); record(`P5 writer holds legacy row (expect lock refusal, ${ms} ms)`, b, r.status, r.stderr, a, false, true);
}
// P6: refusal with ON_ERROR_STOP must not leave an open transaction for the next session
{ const b = state('psql_p5'); const r = runPsql('psql_p5'); const a = state('psql_p5'); record('P6 same DB after lock refusal, writer released (expect commit)', b, r.status, r.stderr, a, true, false); }
console.log(JSON.stringify(out, null, 2));
