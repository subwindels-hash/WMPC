# Session 7 evidence script. Targets the DISPOSABLE 5433 clone only. That cluster accepts loopback connections as wmpc without a password (trust auth, verified 2026-11-05); WMPC_DISPOSABLE_DB_PASSWORD is used only when set. No password is recorded in this repo.
// Session 7 read-only: broad privilege inventory for wmpc_runtime on a DISPOSABLE 5433 clone.
// Only catalog SELECTs. No DDL, no DML, no role changes.
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const pg = req('pg');
const db = process.argv[2];
if (!db || !/^t_[a-z0-9_]+$/.test(db)) { console.error('bad db'); process.exit(2); }
const c = new pg.Client({ connectionString: `postgresql://wmpc:${process.env.WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/${db}` });
await c.connect();
const out = { database: db, generatedAt: new Date().toISOString() };
out.role = (await c.query(`select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolinherit, rolcanlogin from pg_roles where rolname='wmpc_runtime'`)).rows[0] ?? null;
out.schemaPublicCreate = (await c.query(`select has_schema_privilege('wmpc_runtime','public','CREATE') as create_on_public, has_schema_privilege('wmpc_runtime','public','USAGE') as usage_on_public`)).rows[0];
const priv = await c.query(`
  select c.relname as table_name, c.relkind,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'SELECT')) as select_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'INSERT')) as insert_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'UPDATE')) as update_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'DELETE')) as delete_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'TRUNCATE')) as truncate_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'REFERENCES')) as references_p,
    bool_or(has_table_privilege('wmpc_runtime', c.oid, 'TRIGGER')) as trigger_p
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r','p','v','m')
  group by c.relname, c.relkind
  order by c.relname`);
out.tableCount = priv.rows.length;
const rows = priv.rows;
out.tablesWith = {
  select: rows.filter((r) => r.select_p).length,
  insert: rows.filter((r) => r.insert_p).length,
  update: rows.filter((r) => r.update_p).length,
  delete: rows.filter((r) => r.delete_p).length,
  truncate: rows.filter((r) => r.truncate_p).length,
  references: rows.filter((r) => r.references_p).length,
  trigger: rows.filter((r) => r.trigger_p).length,
};
out.truncateTables = rows.filter((r) => r.truncate_p).map((r) => r.table_name);
out.deleteOnAuditOrLedgerLike = rows.filter((r) => r.delete_p && /audit|ledger|migration|event|log/i.test(r.table_name)).map((r) => r.table_name);
out.updateOnAuditOrLedgerLike = rows.filter((r) => r.update_p && /audit|ledger|migration|event|log/i.test(r.table_name)).map((r) => r.table_name);
out.prismaMigrationsLedger = rows.filter((r) => r.table_name === '_prisma_migrations').map((r) => ({ select: r.select_p, insert: r.insert_p, update: r.update_p, delete: r.delete_p, truncate: r.truncate_p }));
out.fnExecute = (await c.query(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('wmpc_runtime', p.oid, 'EXECUTE')`)).rows[0].n;
out.sequencesWithUsage = (await c.query(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='S' and has_sequence_privilege('wmpc_runtime', quote_ident(n.nspname)||'.'||quote_ident(c.relname), 'USAGE')`)).rows[0].n;
out.forceRlsTables = (await c.query(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relforcerowsecurity`)).rows[0].n;
out.rlsEnabledTables = (await c.query(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity`)).rows[0].n;
await c.end();
console.log(JSON.stringify(out, null, 2));
