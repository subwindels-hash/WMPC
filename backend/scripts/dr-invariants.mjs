// ============================================================
// WMPC — Post-restore business integrity invariants.
//
// Plain ESM on purpose: the hosted drill runs `node scripts/dr-hosted-verify.mjs`
// inside the production container, with no TypeScript runtime available. The
// verifier and the unit tests import this same module, so the invariants that
// are tested are literally the invariants that run against the restored
// database — not a re-typed copy of them.
//
// The hosted DR drill already proves STRUCTURAL fidelity: every table
// restored, row-hash manifests, validated constraints, migration
// checksums, measured RTO/RPO. All of that can pass against a database
// that is financially incoherent.
//
// A restore is not successful because the rows came back. It is successful
// because the business came back: wallet balances still agree with their
// ledgers, paid orders still have payments behind them, settlements marked
// complete were actually paid, and tenant isolation is still enforced by
// the database rather than merely described by the schema.
//
// PostgreSQL will happily restore a snapshot taken mid-incident, or one
// whose RLS was disabled during a maintenance window. Constraints cannot
// catch either case — they are satisfied by corrupt-but-well-shaped data.
//
// These invariants are declarative and PURE: each carries its SQL and an
// `evaluate` function over the returned rows, so the decision logic is unit
// tested without a database while the SQL runs inside the restored VPC.
// ============================================================

function num(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

/** Most invariants are "this query must return no rows". */
function expectNoRows(label) {
  return (rows) => {
    if (rows.length === 0) return { passed: true, detail: `no ${label}` };
    const sample = rows.slice(0, 5).map((row) => JSON.stringify(row)).join('; ');
    return { passed: false, detail: `${rows.length} ${label}: ${sample}${rows.length > 5 ? ' …' : ''}` };
  };
}

/** @type {Array<{id:string,title:string,category:'financial'|'commerce'|'tenancy',severity:'CRITICAL'|'WARNING',rationale:string,sql:string,evaluate:(rows:any[])=>{passed:boolean,detail:string}}>} */
export const DR_INVARIANTS = [
  // ---------- financial coherence ----------
  {
    id: 'wallet.balance-matches-ledger',
    title: 'Wallet balances reconcile with their ledger history',
    category: 'financial',
    severity: 'CRITICAL',
    rationale:
      'A restore that lands a wallet row from one moment and its ledger from another produces money that exists in the balance but not in the history, or vice versa. No foreign key can detect this.',
    sql: `
      SELECT w.id AS wallet_id,
             w.balance::text AS balance,
             COALESCE(SUM(CASE WHEN l.type = 'CREDIT' THEN l.amount ELSE -l.amount END), 0)::text AS ledger_sum
      FROM wallets w
      LEFT JOIN wallet_ledger l ON l.wallet_id = w.id AND l.status = 'COMPLETED'
      GROUP BY w.id, w.balance
      HAVING ABS(w.balance - COALESCE(SUM(CASE WHEN l.type = 'CREDIT' THEN l.amount ELSE -l.amount END), 0)) > 0.005
      LIMIT 50
    `,
    evaluate: expectNoRows('wallet(s) whose balance disagrees with their completed ledger'),
  },
  {
    id: 'wallet.no-negative-balances',
    title: 'No wallet holds a negative balance',
    category: 'financial',
    severity: 'CRITICAL',
    rationale: 'A negative balance after restore means the platform owes money it never recorded receiving.',
    sql: `SELECT id AS wallet_id, balance::text AS balance FROM wallets WHERE balance < 0 OR pending_balance < 0 OR frozen_balance < 0 LIMIT 50`,
    evaluate: expectNoRows('wallet(s) with a negative balance component'),
  },
  {
    id: 'wallet.ledger-continuity',
    title: 'Ledger entries carry a coherent before/after balance',
    category: 'financial',
    severity: 'WARNING',
    rationale:
      'Each completed entry should move the balance by exactly its amount. Breaks indicate a partially restored or interleaved ledger.',
    sql: `
      SELECT id AS ledger_id, wallet_id, amount::text AS amount, balance_before::text AS balance_before, balance_after::text AS balance_after
      FROM wallet_ledger
      WHERE status = 'COMPLETED'
        AND ABS((CASE WHEN type = 'CREDIT' THEN balance_before + amount ELSE balance_before - amount END) - balance_after) > 0.005
      LIMIT 50
    `,
    evaluate: expectNoRows('ledger entr(ies) whose before/after balances do not match the amount'),
  },
  {
    id: 'settlement.completed-has-payment-timestamp',
    title: 'Completed settlements record when the vendor was paid',
    category: 'financial',
    severity: 'CRITICAL',
    rationale:
      'A settlement marked COMPLETED with no paid_at cannot be reconciled against the bank after a restore, and is the exact shape of a double-payment risk.',
    sql: `SELECT id, settlement_ref FROM vendor_settlements WHERE status = 'COMPLETED' AND paid_at IS NULL LIMIT 50`,
    evaluate: expectNoRows('completed settlement(s) with no payment timestamp'),
  },
  {
    id: 'settlement.net-amount-arithmetic',
    title: 'Settlement net amounts equal gross minus recorded deductions',
    category: 'financial',
    severity: 'CRITICAL',
    rationale: 'Restored settlement rows must still compute. A mismatch means the vendor would be paid an amount the platform cannot justify.',
    sql: `
      SELECT id, settlement_ref, gross_amount::text AS gross_amount, net_amount::text AS net_amount
      FROM vendor_settlements
      WHERE ABS(net_amount - (gross_amount - wmpc_fee - processing_fee - affiliate_commission - tax - refund_adjustment - other_fees)) > 0.005
      LIMIT 50
    `,
    evaluate: expectNoRows('settlement(s) whose net amount does not equal gross minus deductions'),
  },
  {
    id: 'refund.not-exceeding-order-total',
    title: 'Refunds never exceed the order they belong to',
    category: 'financial',
    severity: 'CRITICAL',
    rationale: 'Over-refunding is unrecoverable money loss and is trivially introduced by restoring refunds newer than their orders.',
    sql: `
      SELECT r.order_id, SUM(r.amount)::text AS refunded, o.total_amount::text AS order_total
      FROM refunds r
      JOIN orders o ON o.id = r.order_id
      WHERE r.status IN ('APPROVED', 'PROCESSING', 'COMPLETED')
      GROUP BY r.order_id, o.total_amount
      HAVING SUM(r.amount) > o.total_amount + 0.005
      LIMIT 50
    `,
    evaluate: expectNoRows('order(s) refunded beyond their total'),
  },

  // ---------- commerce coherence ----------
  {
    id: 'order.paid-has-payment-record',
    title: 'Paid orders have a successful payment behind them',
    category: 'commerce',
    severity: 'CRITICAL',
    rationale:
      'An order restored as PAID with no successful payment transaction will be fulfilled for free. This is the classic point-in-time restore hazard.',
    sql: `
      SELECT o.id AS order_id, o.status
      FROM orders o
      WHERE o.status IN ('PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED')
        AND NOT EXISTS (
          SELECT 1 FROM payment_transactions p
          WHERE p.order_id = o.id AND p.status = 'SUCCESS'
        )
        AND NOT EXISTS (
          SELECT 1 FROM wallet_ledger l
          WHERE l.related_entity = 'order' AND l.related_entity_id = o.id AND l.status = 'COMPLETED'
        )
      LIMIT 50
    `,
    evaluate: expectNoRows('paid/fulfilled order(s) with no successful payment or wallet debit'),
  },
  {
    id: 'order.no-future-timestamps',
    title: 'No record is dated after the restore point',
    category: 'commerce',
    severity: 'WARNING',
    rationale:
      'Rows newer than the recovery point mean the restore target was misconfigured — the drill would otherwise report success for the wrong database.',
    sql: `SELECT count(*)::bigint AS future_orders FROM orders WHERE created_at > now() + interval '1 minute'`,
    evaluate: (rows) => {
      const count = num(rows[0]?.future_orders);
      return count === 0
        ? { passed: true, detail: 'no orders dated in the future' }
        : { passed: false, detail: `${count} order(s) dated after the restore point` };
    },
  },

  // ---------- tenancy ----------
  {
    id: 'tenancy.rls-forced-on-tenant-tables',
    title: 'Row-level security is still ENABLED and FORCED after restore',
    category: 'tenancy',
    severity: 'CRITICAL',
    rationale:
      'RLS state travels with the table definition, but a restore into a differently configured cluster, or one performed by a superuser-owned role, can leave isolation unenforced. Tenant data would then be readable across tenants with no error anywhere.',
    sql: `
      SELECT c.relname AS table_name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN information_schema.columns col
        ON col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'tenant_id'
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND (c.relrowsecurity = false OR c.relforcerowsecurity = false)
      LIMIT 100
    `,
    evaluate: expectNoRows('tenant-scoped table(s) without RLS enabled and forced'),
  },
  {
    id: 'tenancy.isolation-policy-present',
    title: 'Every tenant-scoped table still carries an isolation policy',
    category: 'tenancy',
    severity: 'CRITICAL',
    rationale: 'FORCE RLS with no policy denies everything; FORCE RLS with a missing policy on one table silently exposes it.',
    sql: `
      SELECT col.table_name
      FROM information_schema.columns col
      JOIN pg_class c ON c.relname = col.table_name AND c.relkind = 'r'
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      WHERE col.table_schema = 'public' AND col.column_name = 'tenant_id'
        AND NOT EXISTS (
          SELECT 1 FROM pg_policies p
          WHERE p.schemaname = 'public' AND p.tablename = col.table_name
        )
      LIMIT 100
    `,
    evaluate: expectNoRows('tenant-scoped table(s) with no row-level security policy'),
  },
  {
    id: 'tenancy.no-orphan-tenant-references',
    title: 'Tenant-scoped orders reference a tenant that exists',
    category: 'tenancy',
    severity: 'WARNING',
    rationale: 'An order attributed to a deleted or unrestored tenant is invisible to its owner and unreachable by support.',
    sql: `
      SELECT count(*)::bigint AS orphans
      FROM orders o
      WHERE o.tenant_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = o.tenant_id)
    `,
    evaluate: (rows) => {
      const count = num(rows[0]?.orphans);
      return count === 0
        ? { passed: true, detail: 'no orders reference a missing tenant' }
        : { passed: false, detail: `${count} order(s) reference a tenant that does not exist` };
    },
  },
];

/**
 * Fold individual invariant outcomes into the drill verdict.
 *
 * A query that could not be executed is recorded as a FAILURE, never skipped.
 * "We could not check whether the money is intact" must never read the same
 * as "the money is intact".
 */
export function summarizeIntegrity(results) {
  const failed = results.filter((result) => !result.passed);
  const criticalFailures = failed.filter((result) => result.severity === 'CRITICAL').map((result) => result.id);
  const warnings = failed.filter((result) => result.severity === 'WARNING').map((result) => result.id);
  return {
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    criticalFailures,
    warnings,
    results,
    overallPassed: criticalFailures.length === 0,
  };
}

/** Builds the failure result used when an invariant query itself errors. */
export function invariantExecutionFailure(invariant, error) {
  return {
    id: invariant.id,
    title: invariant.title,
    category: invariant.category,
    severity: invariant.severity,
    passed: false,
    detail: `query failed: ${error instanceof Error ? error.message : String(error)}`,
  };
}
