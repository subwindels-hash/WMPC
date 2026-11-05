// Session 8 — connection-pool GUC persistence probe (DISPOSABLE clone only).
// A) transaction-local GUC (what the app uses: set_config(..., true)) — does it survive into the next transaction on the same pooled connection?
// B) session-level GUC (is_local = false) — would it persist? This is the hazard any future non-local set would create.
// Only the test GUC values below are committed; nothing persists (A is committed for its own check; B is rolled back).
// Credential from environment; never printed.
import { createRequire } from 'node:module';
const require = createRequire('/home/user/WMPC/backend/package.json');
const pg = require('pg');

const password = process.env.WMPC_DISPOSABLE_DB_PASSWORD;
if (!password) { console.error('WMPC_DISPOSABLE_DB_PASSWORD not set'); process.exit(2); }
const c = new pg.Client({ host: process.env.PG_HOST || '127.0.0.1', port: Number(process.env.PG_PORT || 5433), user: 'wmpc', password, database: process.env.PG_DB || 't_s5_head' });
await c.connect();
const out = {};
const read = async () => (await c.query("select coalesce(nullif(current_setting('app.platform_role', true),''),'<empty>') pr, coalesce(nullif(current_setting('app.tenant_id', true),''),'<empty>') t")).rows[0];

// A: transaction-local set, committed, then a fresh transaction on the same connection
await c.query('BEGIN');
await c.query("select set_config('app.platform_role', 'SUPER_ADMIN', true)");
out.A_insideTxn = await read();
await c.query('ROLLBACK'); // rollback rather than commit: nothing is written either way
out.A_nextTxnSameConnection = await read();

// B: session-level set (is_local = false) inside a transaction that is rolled back; does it survive the transaction?
await c.query("select set_config('app.platform_role', 'SUPER_ADMIN', false)");
out.B_sessionLevelSetCurrentSession = await read();
out.B_cleanupNote = 'session-level value is reset by the next line';
await c.query("select set_config('app.platform_role', '', false)");
out.B_afterCleanup = await read();

await c.end();
console.log(JSON.stringify(out, null, 2));
