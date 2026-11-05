import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';
const db = process.argv[2];
const c = new pg.Client({ connectionString: `postgresql://wmpc@127.0.0.1:5433/${db}` }); await c.connect();
const results = [];
async function probe(name, sql, expectDenied) {
  await c.query('BEGIN'); await c.query('SET LOCAL ROLE "wmpc_runtime"');
  let outcome;
  try { await c.query(sql); outcome = 'allowed'; } catch (e) { outcome = e.code === '42501' ? 'denied(42501)' : `error(${e.code})`; }
  await c.query('ROLLBACK');
  results.push({ probe: name, outcome, expected: expectDenied ? 'denied' : 'allowed', ok: expectDenied ? outcome === 'denied(42501)' : outcome === 'allowed' });
}
await probe('SELECT _prisma_migrations', `SELECT count(*) FROM "_prisma_migrations"`, true);
await probe('UPDATE _prisma_migrations', `UPDATE "_prisma_migrations" SET checksum='x'`, true);
await probe('DELETE _prisma_migrations', `DELETE FROM "_prisma_migrations"`, true);
await probe('SELECT tenants', `SELECT count(*) FROM "tenants"`, false);
await probe('SELECT refresh_tokens', `SELECT count(*) FROM "refresh_tokens"`, false);
await probe('INSERT wallets (rolled back)', `INSERT INTO "wallets" SELECT * FROM "wallets" LIMIT 0`, false);
await probe('nextval sequence (rolled back)', `SELECT nextval(pg_get_serial_sequence('tenants','id'))`, false);
console.table(results);
console.log(db, results.every(r => r.ok) ? 'ALL AS EXPECTED' : 'MISMATCH');
await c.end();
