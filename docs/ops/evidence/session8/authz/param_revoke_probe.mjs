// Session 8 — can a privilege restrict SET of the custom placeholder app.platform_role on PostgreSQL 17?
// Rolled-back transaction on the DISPOSABLE clone. Credential from environment; never printed.
import { createRequire } from 'node:module';
const require = createRequire('/home/user/WMPC/backend/package.json');
const pg = require('pg');
const password = process.env.WMPC_DISPOSABLE_DB_PASSWORD;
if (!password) { console.error('WMPC_DISPOSABLE_DB_PASSWORD not set'); process.exit(2); }
const c = new pg.Client({ host: process.env.PG_HOST || '127.0.0.1', port: Number(process.env.PG_PORT || 5433), user: 'wmpc', password, database: process.env.PG_DB || 't_s5_head' });
await c.connect();
const out = {};
await c.query('BEGIN');
try {
  await c.query('REVOKE SET ON PARAMETER "app.platform_role" FROM PUBLIC');
  out.revoke = 'accepted';
} catch (e) { out.revoke = `error ${e.code}: ${e.message.slice(0, 160)}`; }
try {
  await c.query('SET ROLE "wmpc_runtime"');
  await c.query("SET app.platform_role = 'SUPER_ADMIN'");
  out.setAfterRevoke = 'ALLOWED';
} catch (e) { out.setAfterRevoke = `DENIED ${e.code}: ${e.message.slice(0, 160)}`; }
await c.query('ROLLBACK');
out.rolledBack = true;
await c.end();
console.log(JSON.stringify(out, null, 2));
