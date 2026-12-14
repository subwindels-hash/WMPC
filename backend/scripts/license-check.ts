// Run from the backend workspace. Never print driver errors or environment values.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { reviewEvidence } from './license-evidence.js';
import { healthSnapshot } from './license-health.js';
import { productionIssues, salesRules } from '../src/config/licenseRollout.js';

const migrations = [
  '20261213120000_managed_licensing',
  '20261213123000_license_integrity',
  '20261213140000_license_activations',
  '20261213160000_license_support_versions',
  '20261213163000_license_plan_publication',
  '20261213164500_ticket_attachments',
  '20261213173000_seller_licensing_indexes',
  '20261213190000_license_delivery',
  '20261213200000_license_changes',
  '20261213210000_license_admin_index',
  '20261213220000_license_notices',
  '20261213230000_release_compatibility',
  '20261213233000_product_guides',
  '20261213234500_support_ratings',
  '20261213235500_license_refund_effects',
  '20261213235900_license_dispute_holds',
  '20261213235930_license_packages',
  '20261213235940_license_upgrades',
  '20261213235950_license_recovery_reviews',
  '20261213235955_license_ownership',
  '20261213235958_license_team_seats',
  '20261213235959_license_team_scope',
  '20261213235959_license_team_scope_billing',
  '20261213235959_license_team_terms',
  '20261213235959_license_team_wallet',
  '20261213235959_license_team_wallet_steward',
  '20261213235959_license_team_wallet_succession',
  '20261213235959_license_transfer',
  '20261213235959_license_transfer_receipts',
  '20261213235959_license_webhooks',
  '20261213235959_license_wallet_support',
  '20261213235959_license_white_label',
  '20261213235959_license_workflow_compliance',
  '20261213235959_license_workflow_signals',
  '20261213235959_license_workflow_snapshots',
  '20261214000000_license_acceptance',
  '20261214001000_license_policy_review',
  '20261214002000_license_archive',
  '20261214003000_license_enterprise_archive',
];
const tables = [
  'license_daily_observations',
  'license_activity_reviews',
  'license_compliance_events',
  'license_brand_revisions',
  'license_support_cycles',
  'license_hooks',
  'license_hook_deliveries',
  'license_agreements',
  'license_keys',
  'license_plan_revisions',
  'license_lines',
  'license_rights',
  'license_changes',
  'license_requests',
  'license_activations',
  'product_versions',
  'ticket_replies',
  'ticket_attachments',
  'product_download_records',
  'license_notices',
  'product_guide_revisions',
  'support_ratings',
];
const guards = [
  'license_daily_observations.immutable_observation',
  'license_activity_reviews.activity_review_scope',
  'license_activity_reviews.immutable_activity_review',
  'license_compliance_events.compliance_scope',
  'license_compliance_events.immutable_compliance',
  'license_brand_revisions.brand_guard',
  'license_support_cycles.support_cycle_guard',
  'license_changes.license_hook_outbox',
  'license_agreements.preserve_agreement',
  'license_agreements.enterprise_archive',
  'license_keys.complete_license',
  'license_keys.preserve_license_unit',
  'license_changes.require_payment',
  'license_changes.verify_amendment',
  'license_changes.immutable_change',
  'license_changes.transfer_guard',
  'license_requests.current_request_epoch',
  'license_requests.preserve_request_epoch',
  'license_activations.current_activation_epoch',
  'product_download_records.current_delivery_epoch',
  'license_changes.seat_transition',
  'license_changes.seat_scope_guard',
  'license_changes.seat_steward_guard',
  'license_changes.successor_guard',
  'license_lines.immutable_line',
  'license_plan_revisions.policy_draft_only',
  'license_plan_revisions.immutable_revision',
  'license_activations.activation_integrity',
  'product_download_records.preserve_delivery',
  'license_changes.enqueue_license_change',
  'license_rights.enqueue_license_deadlines',
  'product_versions.enqueue_license_release',
  'product_versions.preserve_compatibility',
  'product_guide_revisions.guide_owner',
  'product_guide_revisions.preserve_guide',
  'support_ratings.guard_rating',
  'support_tickets.record_resolution',
  'license_changes.validate_refund',
  'license_changes.dispute_action',
  'license_lines.check_package_price',
  'license_lines.check_agreement_price',
  'license_changes.verify_upgrade',
  'license_changes.recovery_review',
  'order_items.immutable_license_price',
];

async function schema(db: Client) {
  const { rows } = await db.query(
    `SELECT migration_name,checksum,finished_at FROM _prisma_migrations
    WHERE rolled_back_at IS NULL AND (migration_name=ANY($1) OR finished_at IS NULL)`,
    [migrations],
  );
  const drift = migrations.filter((name) => {
    const matched = rows.filter((r) => r.migration_name === name);
    const hash = createHash('sha256')
      .update(readFileSync(`prisma/migrations/${name}/migration.sql`))
      .digest('hex');
    return matched.length !== 1 || !matched[0].finished_at || matched[0].checksum !== hash;
  });
  const unfinished = rows.filter((r) => !r.finished_at).length;
  const secured = await db.query(
    `SELECT c.relname FROM pg_class c JOIN pg_policy p ON p.polrelid=c.oid
    WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND c.relrowsecurity AND c.relforcerowsecurity
    AND ((c.relname='license_keys' AND p.polname='managed_key_scope' AND NOT p.polpermissive)
      OR (c.relname<>'license_keys' AND p.polname='license_tenant'))`,
    [tables],
  );
  const missingScopes = tables.filter((t) => !secured.rows.some((r) => r.relname === t));
  const triggers =
    await db.query(`SELECT c.relname||'.'||t.tgname guard FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    WHERE c.relnamespace='public'::regnamespace AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal`);
  const ownership = await db.query(`SELECT 1 FROM pg_class c WHERE c.relnamespace='public'::regnamespace
    AND c.relname='license_ownership_history' AND c.relkind='v' AND 'security_invoker=true'=ANY(c.reloptions)
    AND pg_relation_is_updatable(c.oid,true)=0 AND has_table_privilege('wmpc_runtime',c.oid,'SELECT')`);
  const pins = await db.query(`SELECT 1 FROM pg_constraint WHERE connamespace='public'::regnamespace
    AND convalidated AND confrelid='license_changes'::regclass AND conname IN ('activation_owner_epoch','delivery_owner_epoch','request_owner_epoch')`);
  const missingGuards = guards.filter((g) => !triggers.rows.some((r) => r.guard === g));
  if (!ownership.rowCount || pins.rowCount !== 3) missingGuards.push('license_ownership_history');
  return {
    ok: !(drift.length || unfinished || missingScopes.length || missingGuards.length),
    drift,
    unfinished,
    missingScopes,
    missingGuards,
  };
}

async function runtimeScope(db: Client, tenant: string) {
  await db.query('SET LOCAL ROLE wmpc_runtime');
  await db.query(`SELECT set_config('app.tenant_id',$1,true), set_config('app.platform_role','',true)`, [tenant]);
  const role = await db.query(
    `SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND NOT rolbypassrls`,
  );
  if (!role.rowCount) return { ok: false, issue: 'runtime_role' };
  const scope = await db.query('SELECT 1 FROM tenants WHERE id=$1', [tenant]);
  if (!scope.rowCount) return { ok: false, issue: 'tenant_not_visible' };
}

export async function health(db: Client, tenant: string) {
  const issue = await runtimeScope(db, tenant);
  if (issue) return issue;
  const {
    rows: [metrics],
  } = await db.query(
    `WITH units AS MATERIALIZED (
    SELECT id,status,base_line_id,unit_ordinal,activation_cap,assigned_to_user_id FROM license_keys WHERE tenant_id=$1 AND base_line_id IS NOT NULL
  ), paid AS (
    SELECT o.id,o.paid_at,o.managed_units FROM orders o WHERE o.tenant_id=$1 AND o.managed_units>0
      AND o.paid_at IS NOT NULL AND o.status NOT IN ('CANCELLED','REFUNDED')
  ), lines AS (
    SELECT l.order_id,l.id,l.units,count(k.id)::int issued,count(DISTINCT k.unit_ordinal)::int ordinals
    FROM license_lines l LEFT JOIN units k ON k.base_line_id=l.id WHERE l.tenant_id=$1 GROUP BY l.id
  ), gaps AS (
    SELECT p.id,p.paid_at FROM paid p LEFT JOIN lines l ON l.order_id=p.id GROUP BY p.id,p.managed_units,p.paid_at
    HAVING coalesce(sum(l.units),0)<>p.managed_units OR bool_or(l.units<>l.issued)
  ), rights AS (
    SELECT license_id,count(DISTINCT kind) kinds,count(*) n FROM license_rights WHERE tenant_id=$1 GROUP BY license_id
  ), seats AS (
    SELECT license_id,count(*) n FROM license_activations WHERE tenant_id=$1 AND opened_at IS NOT NULL AND closed_at IS NULL GROUP BY license_id
  ), refunds AS MATERIALIZED (
    SELECT license_refund_state(l.tenant_id,l.order_id,k.id) AS state
    FROM units k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=$1 WHERE k.status='ASSIGNED'
  ), active_disputes AS (
    SELECT d.status FROM license_changes h JOIN disputes d ON d.tenant_id=h.tenant_id AND d.id=h.dispute_id
    WHERE h.tenant_id=$1 AND h.kind='DISPUTE_HOLD' AND NOT EXISTS (
      SELECT FROM license_changes r WHERE r.tenant_id=h.tenant_id AND r.license_id=h.license_id
      AND r.dispute_id=h.dispute_id AND r.kind='DISPUTE_RELEASE')
  ), notices AS (
    SELECT due_at,outcome,lease_until FROM license_notices WHERE tenant_id=$1 AND (outcome='FAILED' OR (outcome IS NULL AND due_at<=now() AND (lease_until IS NULL OR lease_until<now())))
  ), hooks AS (
    SELECT d.state,d.due_at FROM license_hook_deliveries d
    JOIN license_hooks h ON h.tenant_id=d.tenant_id AND h.id=d.hook_id
    WHERE d.tenant_id=$1 AND h.state<>'DISABLED' AND
      (d.state='DEAD' OR (d.state IN ('QUEUED','SENDING') AND d.due_at<=now()))
  ), cycles AS (
    SELECT state,due_at FROM license_support_cycles WHERE tenant_id=$1 AND
      (state='REVIEW' OR (state IN ('SCHEDULED','RETRY') AND due_at<=now()))
  ), delivery AS (
    SELECT action_type,metadata->>'code' code FROM audit_logs WHERE tenant_id=$1 AND entity_type='license'
      AND action_type IN ('licensing.DOWNLOAD_STARTED','licensing.DOWNLOAD_CONSUME_DENIED')
      AND created_at >= (now() AT TIME ZONE 'UTC') - interval '15 minutes' AND created_at <= (now() AT TIME ZONE 'UTC')
  ) SELECT json_build_object(
    'tenantId',$1::integer,
    'expiredNoticeLeases',(SELECT count(*) FROM notices WHERE outcome IS NULL AND lease_until<=now()),
    'dueHooks',(SELECT count(*) FROM hooks WHERE state<>'DEAD'),
    'expiredHookLeases',(SELECT count(*) FROM hooks WHERE state='SENDING'),
    'deadHooks',(SELECT count(*) FROM hooks WHERE state='DEAD'),
    'oldestHookSeconds',(SELECT greatest(0,extract(epoch FROM now()-min(due_at))::int) FROM hooks WHERE state<>'DEAD'),
    'dueSupportCycles',(SELECT count(*) FROM cycles WHERE state<>'REVIEW'),
    'oldestSupportSeconds',(SELECT greatest(0,extract(epoch FROM now()-min(due_at))::int) FROM cycles WHERE state<>'REVIEW'),
    'supportReviews',(SELECT count(*) FROM cycles WHERE state='REVIEW'),
    'downloadStarts15m',(SELECT count(*) FROM delivery WHERE action_type='licensing.DOWNLOAD_STARTED'),
    'grantConflicts15m',(SELECT count(*) FROM delivery WHERE action_type='licensing.DOWNLOAD_CONSUME_DENIED' AND code IN ('GRANT_IN_PROGRESS','GRANT_USED')),
    'deliveryBusy15m',(SELECT count(*) FROM delivery WHERE action_type='licensing.DOWNLOAD_CONSUME_DENIED' AND code='DELIVERY_BUSY'),
    'fileUnavailable15m',(SELECT count(*) FROM delivery WHERE action_type='licensing.DOWNLOAD_CONSUME_DENIED' AND code='FILE_UNAVAILABLE'),
    'units',(SELECT count(*) FROM units), 'paidOrderGaps',(SELECT count(*) FROM gaps),
    'oldestGapSeconds',coalesce((SELECT greatest(0,extract(epoch FROM now()-min(paid_at))::int) FROM gaps),0),
    'ownershipGaps',(SELECT count(*) FROM units k WHERE 1<>(SELECT count(*) FROM license_ownership_history h
      WHERE h.tenant_id=$1 AND h.license_id=k.id AND h.line_id=k.base_line_id AND h.effective_until IS NULL
       AND h.payer_id=k.assigned_to_user_id AND ((h.epoch=1 AND (h.payer_id=h.operator_id OR (h.holder_type='ORGANIZATION' AND h.operator_changed_at IS NOT NULL))) OR (h.cause='TRANSFER' AND h.predecessor_epoch=1 AND h.holder_type='USER' AND h.holder_id=h.operator_id AND h.operator_id<>h.payer_id)))),
    'organizationAccessHolds',(SELECT count(*) FROM license_ownership_history WHERE tenant_id=$1 AND holder_type='ORGANIZATION' AND NOT operator_active),
    'duplicateOrdinals',(SELECT count(*) FROM lines WHERE issued<>ordinals),
    'invalidRights',(SELECT count(*) FROM units k LEFT JOIN rights r ON r.license_id=k.id WHERE r.n IS DISTINCT FROM 3 OR r.kinds<>3),
    'overCap',(SELECT count(*) FROM units k JOIN seats s ON s.license_id=k.id WHERE s.n>k.activation_cap),
    'activeDisputeHolds',(SELECT count(*) FROM active_disputes),
    'disputeReviewsDue',(SELECT count(*) FROM active_disputes WHERE status IN ('CLOSED','RESOLVED')),
    'pendingCancellations',(SELECT count(*) FROM refunds WHERE state IN ('ORDER_REFUND','ORDER_CANCELLED','UNIT_REFUND')),
    'refundReviewUnits',(SELECT count(*) FROM refunds WHERE state IN ('PARTIAL_REFUND','REFUND_REVIEW')),
    'failedNotices',(SELECT count(*) FROM notices WHERE outcome='FAILED'),
    'dueNotices',(SELECT count(*) FROM notices WHERE outcome IS NULL),
    'oldestDueSeconds',(SELECT greatest(0,extract(epoch FROM now()-min(due_at))::int) FROM notices WHERE outcome IS NULL)
  ) AS counts`,
    [tenant],
  );
  return healthSnapshot(metrics.counts);
}

function config() {
  const issues = productionIssues(process.env);
  return {
    ok: !issues.length,
    issues,
    configuredRules: salesRules(process.env.LICENSE_SALES_ALLOWLIST)?.length ?? 0,
  };
}

// Local preflight and offline evidence are separate checks. Never replace a
// captured staging snapshot with a fresh reading or authorize a deployment.
export async function readiness(db: Client, tenant: string, product: string, directory: string) {
  const scope = { tenantId: Number(tenant), productId: Number(product) };
  const evidence = reviewEvidence(directory, process.env, Date.now(), scope);
  const configuration = config();
  const structure = await schema(db);
  const current = await health(db, tenant);
  const blockers: string[] = [];
  if (!configuration.ok) blockers.push('config');
  if (!structure.ok) blockers.push('schema');
  if (!current.ok) blockers.push('health');
  if (
    !salesRules(process.env.LICENSE_SALES_ALLOWLIST)?.some(
      (r) =>
        r.tenant === scope.tenantId && r.product === scope.productId && r.channel === process.env.LICENSE_CHANNEL,
    )
  )
    blockers.push('sales_scope');
  if (!process.env.STAGING_DOMAIN || process.env.LICENSE_PUBLIC_ORIGIN !== `https://${process.env.STAGING_DOMAIN}`)
    blockers.push('origin_scope');
  const issued =
    'issue' in current
      ? null
      : await db.query(
          `SELECT 1 FROM products p
    JOIN digital_products d ON d.product_id=p.id AND d.tenant_id=p.tenant_id
    JOIN license_keys k ON k.tenant_id=d.tenant_id AND k.digital_product_id=d.id AND k.seller_id=p.vendor_id
    WHERE p.tenant_id=$1 AND p.id=$2 AND NOT p.is_demo AND d.managed_licensing AND k.base_line_id IS NOT NULL LIMIT 1`,
          [tenant, product],
        );
  if (!issued?.rowCount) blockers.push('issued_product');
  blockers.push(...evidence.blockers.map((b) => `evidence.${b}`));
  const ok = blockers.length === 0;
  return {
    ok,
    status: ok ? 'READY_FOR_HUMAN_REVIEW' : 'BLOCKED',
    productionAuthorized: false,
    checkedAt: new Date().toISOString(),
    ...scope,
    blockers,
    config: configuration,
    schema: structure,
    health: current,
    artifactHashes: evidence.hashes,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const [mode, tenant, product, directory] = args;
  const validId = (value: string) => /^[1-9]\d{0,9}$/.test(value ?? '') && Number(value) <= 2147483647;
  if (
    mode === 'readiness'
      ? args.length !== 4 || !validId(tenant) || !validId(product) || !directory?.trim()
      : mode === 'health' || mode === 'contracts'
        ? args.length !== 2 || !validId(tenant)
        : args.length !== 1
  )
    return { ok: false, issue: 'arguments' };
  if (mode === 'config') return config();
  if (mode !== 'schema' && mode !== 'health' && mode !== 'contracts' && mode !== 'readiness')
    return { ok: false, issue: 'unknown_mode' };
  if (!process.env.DATABASE_URL) return { ok: false, issue: 'database_url_required' };
  return databaseCheck(mode, tenant, product, directory);
}

export async function databaseCheck(
  mode: 'health' | 'schema' | 'readiness' | 'contracts',
  tenant: string,
  product = '',
  directory = '',
) {
  if (!process.env.DATABASE_URL) throw Error('database_url_required');
  const db = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  try {
    await db.connect();
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query('SET LOCAL search_path = pg_catalog, public');
    if (mode === 'contracts') {
      const issue = await runtimeScope(db, tenant);
      if (issue) return issue;
      const { contractInventory } = await import('./license-contracts.js');
      return await contractInventory(db, Number(tenant));
    }
    if (mode === 'readiness') return await readiness(db, tenant, product, directory);
    return mode === 'schema' ? await schema(db) : await health(db, tenant);
  } finally {
    await db.end();
  } // disconnect rolls back the read-only snapshot and local role
}
if (require.main === module)
  main()
    .then((result) => {
      console.log(JSON.stringify(result));
      if (!result.ok) process.exitCode = 1;
    })
    .catch(() => {
      console.error(JSON.stringify({ ok: false, issue: 'check_unavailable' }));
      process.exitCode = 2;
    });
