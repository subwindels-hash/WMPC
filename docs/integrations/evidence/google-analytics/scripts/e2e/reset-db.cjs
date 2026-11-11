// Recreates the verification database as a fresh copy of the clean local demo database.
// Touches only wmpc_verify; wmpc_local is used read-only as the template.
// The API under test must be stopped while this runs, and started afterwards with DATABASE_URL
// pointing at wmpc_verify (see ../../README.md).
const { pg, adminPassword } = require('./db.cjs');
(async () => {
  const c = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', database: 'postgres', password: adminPassword() });
  await c.connect();
  const busy = await c.query("select count(*)::int n from pg_stat_activity where datname = 'wmpc_local'");
  if (busy.rows[0].n !== 0) throw new Error('wmpc_local has open connections; not cloning');
  await c.query('DROP DATABASE IF EXISTS wmpc_verify WITH (FORCE)');
  await c.query('CREATE DATABASE wmpc_verify TEMPLATE wmpc_local OWNER wmpc');
  const dbs = await c.query("select datname from pg_database where datname like 'wmpc%' order by 1");
  console.log('databases:', dbs.rows.map((row) => row.datname).join(', '));
  await c.end();
})().catch((error) => { console.error(error.message); process.exit(1); });
