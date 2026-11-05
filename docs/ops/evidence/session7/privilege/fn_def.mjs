# Session 7 evidence script. Targets the DISPOSABLE 5433 clone only. That cluster accepts loopback connections as wmpc without a password (trust auth, verified 2026-11-05); WMPC_DISPOSABLE_DB_PASSWORD is used only when set. No password is recorded in this repo.
// Read-only: definition of app_is_super_admin() on the disposable clone.
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/t_s5_head` });
await c.connect();
const r = await c.query(`select p.proname, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='app_is_super_admin'`);
for (const x of r.rows) console.log(x.def.slice(0, 700));
await c.end();
