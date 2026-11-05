# Session 7 evidence script. Targets the DISPOSABLE 5433 clone only. That cluster accepts loopback connections as wmpc without a password (trust auth, verified 2026-11-05); WMPC_DISPOSABLE_DB_PASSWORD is used only when set. No password is recorded in this repo.
// Session 7 read-only: which audit/ledger tables block UPDATE/DELETE for the runtime role, via RLS or triggers?
// Catalog SELECTs only, on a DISPOSABLE 5433 clone.
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const db = process.argv[2];
if (!db || !/^t_[a-z0-9_]+$/.test(db)) { console.error('bad db'); process.exit(2); }
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/${db}` });
await c.connect();
const tables = (await c.query(`
  select c.relname, c.relrowsecurity, c.relforcerowsecurity
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and (c.relname ~* '(audit|ledger|log|event|migration)')
  order by c.relname`)).rows;
const policies = (await c.query(`
  select tablename, policyname, cmd, permissive, roles::text as roles, qual, with_check
  from pg_policies where schemaname='public' and (tablename ~* '(audit|ledger|log|event|migration)')`)).rows;
const triggers = (await c.query(`
  select c.relname as table_name, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) as def
  from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and not t.tgisinternal and (c.relname ~* '(audit|ledger|log|event|migration)')`)).rows;
const byTable = {};
for (const t of tables) byTable[t.relname] = { rls: t.relrowsecurity, forceRls: t.relforcerowsecurity, policies: [], triggers: [] };
for (const p of policies) (byTable[p.tablename] ??= { policies: [], triggers: [] }).policies.push({ name: p.policyname, cmd: p.cmd, roles: p.roles, qual: (p.qual || '').slice(0, 120), withCheck: (p.with_check || '').slice(0, 120) });
for (const t of triggers) (byTable[t.table_name] ??= { policies: [], triggers: [] }).triggers.push({ name: t.tgname, enabled: t.tgenabled, def: t.def.slice(0, 200) });
// Summarise the runtime's effective ability to UPDATE/DELETE each table.
const summary = [];
for (const [name, v] of Object.entries(byTable)) {
  const upd = v.policies.filter((p) => ['UPDATE', 'ALL'].includes(p.cmd));
  const del = v.policies.filter((p) => ['DELETE', 'ALL'].includes(p.cmd));
  const immutTrig = v.triggers.filter((t) => /RAISE|immutable|append|prevent/i.test(t.def) || /immutable|append|prevent|guard/i.test(t.name));
  summary.push({ table: name, rls: v.rls ?? null, forceRls: v.forceRls ?? null, updatePolicies: upd.length, deletePolicies: del.length, guardTriggers: immutTrig.map((t) => t.name), triggerCount: v.triggers.length });
}
const out = { database: db, tablesMatched: summary.length, summary };
await c.end();
console.log(JSON.stringify(out, null, 2));
