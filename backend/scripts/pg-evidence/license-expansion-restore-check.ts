/** Read-only comparison of the frozen local regression clone and its drill copy.
 * The full-catalog drill separately checks byte equality; here we exercise
 * application-visible relationships under each tenant's runtime scope. */
import { Client } from 'pg';
import { createHash } from 'node:crypto';

const checks = `WITH evidence AS (
 SELECT 'activations' kind, EXISTS (
   SELECT FROM license_ownership_history h WHERE h.tenant_id=a.tenant_id
   AND h.license_id=a.license_id AND h.epoch=a.ownership_epoch
 ) valid FROM license_activations a WHERE a.tenant_id=$1
 UNION ALL SELECT 'transfers',EXISTS (
   SELECT FROM license_ownership_history old WHERE old.tenant_id=h.tenant_id AND old.license_id=h.license_id
   AND old.epoch=h.predecessor_epoch AND old.effective_until=h.effective_from AND old.payer_id=h.payer_id
 ) FROM license_ownership_history h WHERE h.tenant_id=$1 AND h.cause='TRANSFER'
 UNION ALL SELECT 'agreements',EXISTS (
   SELECT FROM license_plan_revisions r WHERE r.tenant_id=a.tenant_id AND r.id=a.revision_id
   AND r.digital_product_id=a.digital_product_id AND r.seller_id=a.seller_id
 ) FROM license_agreements a WHERE a.tenant_id=$1
 UNION ALL SELECT 'hookDeliveries',EXISTS (
   SELECT FROM license_hooks h WHERE h.tenant_id=d.tenant_id AND h.id=d.hook_id
   AND (d.topic='VERIFY' OR EXISTS (SELECT FROM license_changes c WHERE c.id=d.change_id AND c.tenant_id=d.tenant_id))
 ) FROM license_hook_deliveries d WHERE d.tenant_id=$1
 UNION ALL SELECT 'paidCycles',EXISTS (
   SELECT FROM license_changes c JOIN orders o ON o.tenant_id=c.tenant_id AND o.id=c.change_order_id
   WHERE c.tenant_id=s.tenant_id AND c.license_id=s.license_id AND c.kind='RENEW_SUPPORT'
   AND c.change_order_id=s.paid_order_id AND o.customer_id=s.owner_id
   AND c.source_fact_id='amend:'||s.id::text
 ) FROM license_support_cycles s WHERE s.tenant_id=$1 AND s.state='PAID'
 UNION ALL SELECT 'brands',EXISTS (
   SELECT FROM products p WHERE p.tenant_id=b.tenant_id AND p.id=b.product_id
 ) FROM license_brand_revisions b WHERE b.tenant_id=$1
 UNION ALL SELECT 'compliance',EXISTS (
   SELECT FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
   WHERE k.tenant_id=e.tenant_id AND k.id=e.license_id AND l.revision_id=e.revision_id
 ) AND e.sequence=row_number() OVER (PARTITION BY e.license_id ORDER BY e.sequence)
 FROM license_compliance_events e WHERE e.tenant_id=$1
 UNION ALL SELECT 'activity',EXISTS (
   SELECT FROM license_keys k WHERE k.tenant_id=r.tenant_id AND k.id=r.license_id
 ) AND r.sequence=row_number() OVER (PARTITION BY r.license_id ORDER BY r.sequence)
 FROM license_activity_reviews r WHERE r.tenant_id=$1
 UNION ALL SELECT 'observations',EXISTS (
   SELECT FROM products p WHERE p.tenant_id=d.tenant_id AND p.id=d.product_id
 ) AND d.day=(d.observed_at AT TIME ZONE 'UTC')::date
 AND (d.holders>=5 OR num_nonnulls(d.active,d.reporting,d.current_release,d.adopted)=0)
 FROM license_daily_observations d WHERE d.tenant_id=$1
) SELECT kind,count(*)::int n,count(*) FILTER(WHERE valid IS NOT TRUE)::int invalid
 FROM evidence GROUP BY kind ORDER BY kind`;

async function snapshot(url: URL) {
  const db = new Client({ connectionString: url.href, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
  try {
    await db.connect();
    await db.query(`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
      SET LOCAL ROLE wmpc_runtime; SET LOCAL search_path=pg_catalog,public;
      SET LOCAL app.platform_role=''; SET LOCAL jit=off`);
    const role = await db.query(
      'SELECT FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND NOT rolbypassrls',
    );
    if (!role.rowCount) throw Error();
    const { rows } = await db.query<{ id: number }>('SELECT id FROM tenants ORDER BY id');
    const totals: Record<string, number> = {};
    const errors: Record<string, number> = {};
    const hash = createHash('sha256');
    for (const { id } of rows) {
      await db.query("SELECT set_config('app.tenant_id',$1,true)", [String(id)]);
      const results = await db.query<{ kind: string; n: number; invalid: number }>({
        name: 'expansion',
        text: checks,
        values: [id],
      });
      hash.update(JSON.stringify([id, results.rows]));
      for (const { kind, n, invalid } of results.rows) {
        totals[kind] = (totals[kind] ?? 0) + n;
        if (invalid) errors[kind] = (errors[kind] ?? 0) + invalid;
      }
    }
    return { tenants: rows.length, totals, errors, digest: hash.digest('hex') };
  } finally {
    await db.end();
  }
}

async function compare() {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/wmpc_drill' || url.search || process.env.NODE_ENV !== 'test')
    throw Error();
  const restored = await snapshot(url);
  url.pathname = '/wmpc_license_recovery';
  const source = await snapshot(url);
  const matching = source.digest === restored.digest;
  const ok = matching && Object.keys(restored.totals).length === 9 && !Object.keys(restored.errors).length;
  console.log(
    JSON.stringify({ ok, matching, tenants: restored.tenants, counts: restored.totals, invalid: restored.errors }),
  );
  if (!ok) process.exitCode = 1;
}
compare().catch(() => {
  console.error('Disposable expansion comparison unavailable');
  process.exitCode = 2;
});
