// Verification-database helper (wmpc_verify only). Superuser connection: bypasses row-level security,
// for test set-up and for reading back what the server wrote. Uses the local development PostgreSQL
// started by `npm run db:local` in backend/ (127.0.0.1:55433); its administrator password is generated
// on that machine and is never committed.
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '..', '..', '..', '..', '..', '..');
const pg = require(path.join(REPO, 'backend', 'node_modules', 'pg'));
const adminPassword = () => process.env.WMPC_VERIFY_PGPASSWORD || fs.readFileSync(path.join(REPO, 'backend', '.cache', 'local-db-admin-password'), 'utf8');
async function connect() {
  const c = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', database: 'wmpc_verify', password: adminPassword() });
  await c.connect();
  const { rows } = await c.query('select current_database() db');
  if (rows[0].db !== 'wmpc_verify') throw new Error('refusing: not the verification database');
  return c;
}
module.exports = { connect, adminPassword, pg, REPO };
