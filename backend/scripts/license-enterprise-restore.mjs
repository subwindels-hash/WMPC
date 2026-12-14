// Only called by the disposable launcher. A stopped physical image, never
// an import of a user-provided backup or connection to an external database.
import { chmodSync, cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { z } from 'zod';

const tables = [
  'license_agreements',
  'license_lines',
  'license_changes',
  'license_ownership_history',
  'license_rights',
  'license_keys',
  'license_plan_revisions',
  'organization_members',
  'organizations',
  'orders',
  'order_items',
  'wallets',
  'wallet_ledger',
];
const millis = (start) => Math.ceil(performance.now() - start);
function ensure(ok) {
  if (!ok) throw Error('Enterprise verification failed');
}
// Probe the same reconciliation query with one missing debit or one extra
// refund in its input projection. Neither probe changes the restored ledger.
async function reconciles(db, tenant, fault = 'none') {
  const {
    rows: [r],
  } = await db.query(
    `WITH entries AS (
   SELECT * FROM wallet_ledger WHERE tenant_id=$1 AND NOT ($2='missing' AND type='DEBIT')
   UNION ALL SELECT * FROM wallet_ledger WHERE tenant_id=$1 AND $2='duplicate' AND type='CREDIT'
 ), effects AS (
   SELECT e.*, w.user_id, w.currency FROM entries e JOIN wallets w ON w.id=e.wallet_id AND w.tenant_id=e.tenant_id
 ), expected AS (
   SELECT o.id,o.total_amount,o.customer_id,o.currency,o.status,
    (SELECT sum(i.total_price) FROM order_items i WHERE i.order_id=o.id AND i.tenant_id=$1) subtotal,
    (SELECT count(*) FROM license_changes c JOIN license_keys k ON k.id=c.license_id AND k.tenant_id=$1 JOIN license_lines l ON l.id=k.base_line_id
     WHERE c.tenant_id=$1 AND l.tenant_id=$1 AND l.order_id=o.id AND c.kind='UNIT_REFUND') refunds
   FROM orders o WHERE o.tenant_id=$1
 ) SELECT count(*)::int orders, bool_and(status='PAID' AND subtotal=total_amount AND
   (SELECT count(*) FROM effects e WHERE e.related_entity='order' AND e.related_entity_id=o.id AND e.type='DEBIT' AND e.category='PURCHASE' AND e.status='COMPLETED' AND e.reversed_by IS NULL AND e.amount=o.total_amount AND e.currency=o.currency AND e.user_id=o.customer_id)=1 AND
   (SELECT count(*) FROM effects e JOIN license_changes c ON c.tenant_id=$1 AND c.refund_credit_id=e.id
     JOIN license_keys k ON k.tenant_id=$1 AND k.id=c.license_id JOIN license_lines l ON l.tenant_id=$1 AND l.id=k.base_line_id
     JOIN order_items i ON i.tenant_id=$1 AND i.id=l.order_item_id
     WHERE e.related_entity='order' AND e.related_entity_id=o.id AND l.order_id=o.id AND e.type='CREDIT' AND e.category='REFUND' AND e.status='COMPLETED' AND e.reversed_by IS NULL AND e.amount=i.unit_price AND e.currency=o.currency AND e.user_id=o.customer_id)=refunds) ok,
   (SELECT count(*) FROM entries)=count(*)+sum(refunds) balanced FROM expected o`,
    [tenant, fault],
  );
  return r.orders > 0 && r.ok === true && r.balanced === true;
}
export async function checkpoint(connectionString, tenants, probe, phase, revoked = false) {
  const db = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  const digest = createHash('sha256');
  const totals = {
    agreements: 0,
    ownership: 0,
    handovers: 0,
    orders: 0,
    debits: 0,
    credits: 0,
    allocations: 0,
    reservations: 0,
    ...(revoked ? { revocations: 0 } : {}),
  };
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query('SET LOCAL ROLE wmpc_runtime');
    for (const [cohort, tenant] of Object.entries(tenants)) {
      await db.query(
        "SELECT set_config('app.tenant_id',$1,true), set_config('app.platform_role','',true), set_config('TimeZone','UTC',true)",
        [String(tenant)],
      );
      phase('ledger');
      ensure(await reconciles(db, tenant));
      if (probe && cohort === 'basket') {
        phase('negative-controls');
        ensure(!(await reconciles(db, tenant, 'missing')));
        ensure(!(await reconciles(db, tenant, 'duplicate')));
      }
      if (revoked && cohort === 'delegation') {
        // Paused targets cannot take the application's FOR SHARE locks.
        // Check the latest event per invitation here and call teamSeats after promotion.
        phase('billing-revocation');
        const { rows } = await db.query(
          `SELECT kind FROM (
          SELECT DISTINCT ON (seat_contract,source_fact_id) kind,seat_scope
          FROM license_changes WHERE tenant_id=$1 AND seat_contract IS NOT NULL
          ORDER BY seat_contract,source_fact_id,sequence DESC
        ) latest WHERE seat_scope='BILLING_REVIEW'`,
          [tenant],
        );
        ensure(rows.length === 1 && rows[0].kind === 'SEAT_REVOKE');
      }
      phase('inventory');
      const {
        rows: [counts],
      } = await db.query(
        `SELECT
    (SELECT count(*) FROM license_agreements WHERE tenant_id=$1 AND decision='ACCEPTED' AND offer_en_v1 IS NOT NULL)::int agreements,
    (SELECT count(*) FROM license_ownership_history WHERE tenant_id=$1 AND operator_active AND effective_until IS NULL)::int ownership,
    (SELECT count(*) FROM license_ownership_history WHERE tenant_id=$1 AND operator_changed_at IS NOT NULL AND operator_id<>payer_id)::int handovers,
    (SELECT count(*) FROM license_changes WHERE tenant_id=$1 AND kind='SEAT_REVOKE' AND seat_scope='BILLING_REVIEW')::int revocations,
    (SELECT count(*) FROM orders WHERE tenant_id=$1)::int orders,
    (SELECT count(*) FROM wallet_ledger WHERE tenant_id=$1 AND type='DEBIT')::int debits,
    (SELECT count(*) FROM wallet_ledger WHERE tenant_id=$1 AND type='CREDIT')::int credits,
    (SELECT count(*) FROM (SELECT DISTINCT ON (seat_contract,source_fact_id) kind,seat_until
     FROM license_changes WHERE tenant_id=$1 AND seat_contract IS NOT NULL AND seat_scope IS DISTINCT FROM 'SUCCESSOR'
     ORDER BY seat_contract,source_fact_id,sequence DESC) seats WHERE kind IN ('SEAT_ACCEPT','SEAT_INVITE') AND seat_until>now())::int reservations,
    (SELECT count(*) FROM license_changes WHERE tenant_id=$1 AND kind='UNIT_REFUND')::int allocations`,
        [tenant],
      );
      for (const key of Object.keys(totals)) totals[key] += counts[key];
      for (const table of tables) {
        // Hash in PostgreSQL so no key, document or amount leaves the server.
        phase(`pin:${table}`);
        const {
          rows: [row],
        } = await db.query(
          `SELECT encode(sha256(convert_to(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t))::text,'UTF8')),'hex') pin FROM ${table} t WHERE tenant_id=$1`,
          [tenant],
        );
        if (
          cohort !== 'basket' ||
          !['license_agreements', 'organization_members', 'organizations'].includes(table)
        )
          ensure(row.pin);
        digest.update(JSON.stringify([cohort, table, row.pin]));
      }
    }
    await db.query('COMMIT');
    phase('counts');
    ensure(
      totals.agreements === 2 &&
        totals.ownership === 6 &&
        totals.handovers === 1 &&
        totals.orders === 5 &&
        totals.debits === 5 &&
        totals.credits === 1 &&
        totals.allocations === 1 &&
        totals.reservations === (revoked ? 2 : 3) &&
        (!revoked || totals.revocations === 1),
    );
    return { pin: digest.digest('hex'), totals };
  } finally {
    await db.end();
  }
}
export function guard(dir, primary) {
  ensure(
    /^\/tmp\/windels-sandbox-[a-zA-Z0-9]{6}$/.test(dir) &&
      new URL(primary).hostname === '127.0.0.1' &&
      new URL(primary).pathname === '/wmpc_license_sandbox',
  );
}
export function tenantIds(dir) {
  const tenants = Object.fromEntries(
    ['succession', 'delegation', 'basket'].map((name) => [
      name,
      z.coerce
        .number()
        .int()
        .positive()
        .parse(readFileSync(`${dir}/${name}`, 'utf8')),
    ]),
  );
  ensure(new Set(Object.values(tenants)).size === 3);
  return tenants;
}
export async function restoreEnterprise({ dir, primary, run, stop, port, scenariosOn, phase }) {
  guard(dir, primary);
  const tenants = tenantIds(dir);
  const before = await checkpoint(primary, tenants, false, phase);
  const source = `${dir}/pg`,
    backup = `${dir}/cold`,
    target = `${dir}/target`;
  phase('backup');
  const start = performance.now();
  stop(source);
  ensure(!existsSync(`${source}/postmaster.pid`));
  cpSync(source, backup, { recursive: true, errorOnExist: true, force: false });
  chmodSync(backup, 0o700);
  const backupMs = millis(start);
  phase('loss');
  rmSync(source, { recursive: true });
  ensure(!existsSync(source));
  const restoreStart = performance.now();
  phase('restore');
  cpSync(backup, target, { recursive: true, errorOnExist: true, force: false });
  chmodSync(target, 0o700);
  const url = new URL(primary);
  let listen = await port();
  if (String(listen) === url.port) listen = await port();
  ensure(String(listen) !== url.port);
  url.port = String(listen);
  run('pg_ctl', [
    '-D',
    target,
    '-l',
    `${dir}/restored.log`,
    '-o',
    `-h 127.0.0.1 -k ${dir} -p ${listen}`,
    '-w',
    'start',
  ]);
  const restoreMs = millis(restoreStart);
  const after = await checkpoint(url.href, tenants, true, phase);
  phase('checkpoint');
  ensure(before.pin === after.pin);
  phase('access');
  await scenariosOn(url.href, 'restored', tenants);
  const final = await checkpoint(url.href, tenants, false, phase);
  phase('final');
  ensure(final.pin === before.pin);
  return {
    profile: 'enterprise-cold-v1',
    tenants: 3,
    ...before.totals,
    checkpointMatched: true,
    accessVerified: true,
    missingRejected: true,
    duplicateRejected: true,
    sourceRemoved: true,
    backupMs,
    restoreMs,
    recoveryMs: millis(restoreStart),
  };
}
