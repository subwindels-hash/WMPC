import { createHash, randomUUID } from 'node:crypto';
import { authIdentityContext } from './authContext.js';
import { getServiceContext, withFreshTenantContext } from '../config/database.js';
import { packageRules } from '../config/licenseRollout.js';
import { scanStates } from './licensing.service.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { audit, type Principal } from './licenseActivation.service.js';
import { ownedProduct } from './licensePlan.service.js';
import { createError } from '../middleware/errorHandler.js';

const id = z.coerce.number().int().positive().max(2147483647);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
const query = z
  .object({
    from: date,
    to: date,
    sellerId: id.optional(),
    productId: id.optional(),
    format: z.literal('json').optional(),
  })
  .strict()
  .refine((v) => {
    const delta = Date.parse(v.to) - Date.parse(v.from);
    return delta >= 0 && delta < 366 * 86400000;
  }, 'Choose 1–366 calendar days');

function unitScope(tenant: number, seller: number | undefined, productId: number | undefined, vendor: boolean) {
  return Prisma.sql` units AS MATERIALIZED (
  SELECT k.id,k.digital_product_id,holder.epoch,issue.wallet_ledger_id,k.status,k.suspended_by,license_dispute_held(k.tenant_id,k.id) disputed,k.purchased_at,k.seller_id,l.customer_id,holder.holder_id,holder.holder_type,holder.operator_active,l.order_id,dp.product_id,
   (u.starts_at<=now() AND (u.ends_at IS NULL OR u.ends_at>now())) usable,
   (s.starts_at<=now() AND (s.ends_at IS NULL OR s.ends_at>now())) supported,
   (v.starts_at<=now() AND (v.ends_at IS NULL OR v.ends_at>now())) updated,
   (license_refund_state(k.tenant_id,o.id,k.id) IS NULL AND o.paid_at IS NOT NULL AND o.cancelled_at IS NULL AND o.status NOT IN ('PENDING','CANCELLED','REFUNDED')
   AND o.customer_id=l.customer_id AND o.vendor_id=l.seller_id AND
   (EXISTS(SELECT FROM wallet_ledger w JOIN wallets a ON a.id=w.wallet_id AND a.tenant_id=k.tenant_id
      WHERE w.tenant_id=k.tenant_id AND w.id=issue.wallet_ledger_id AND a.user_id=l.customer_id AND a.currency=o.currency
      AND o.payment_method='WALLET' AND w.amount=o.total_amount AND w.related_entity='order' AND w.related_entity_id=o.id
      AND w.category='PURCHASE' AND w.type='DEBIT' AND w.status='COMPLETED' AND w.reversed_by IS NULL)
   OR EXISTS(SELECT FROM payment_transactions g WHERE g.tenant_id=k.tenant_id AND g.id=issue.payment_transaction_id
      AND g.status='SUCCESS' AND g.user_id=l.customer_id AND g.order_id=o.id AND g.amount=o.total_amount AND g.currency=o.currency
      AND g.gateway::text=o.payment_method::text AND g.gateway_reference=o.payment_reference AND g.metadata->>'verified_at' IS NOT NULL))
   AND NOT EXISTS(SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.change_order_id IS NOT NULL
     AND NOT license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id))) funded
  FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
    JOIN license_ownership_history holder ON holder.tenant_id=k.tenant_id AND holder.license_id=k.id AND holder.effective_until IS NULL
  JOIN digital_products dp ON dp.id=k.digital_product_id AND dp.tenant_id=k.tenant_id
  JOIN products pr ON pr.id=dp.product_id AND pr.tenant_id=k.tenant_id
  JOIN orders o ON o.id=l.order_id AND o.tenant_id=k.tenant_id
  JOIN license_changes issue ON issue.license_id=k.id AND issue.tenant_id=k.tenant_id AND issue.sequence=1
  JOIN license_rights u ON u.tenant_id=k.tenant_id AND u.license_id=k.id AND u.kind='USE'
  JOIN license_rights s ON s.tenant_id=k.tenant_id AND s.license_id=k.id AND s.kind='SUPPORT'
  JOIN license_rights v ON v.tenant_id=k.tenant_id AND v.license_id=k.id AND v.kind='UPDATE'
  WHERE k.tenant_id=${tenant} AND k.base_line_id IS NOT NULL
  ${seller ? Prisma.sql`AND k.seller_id=${seller}` : Prisma.empty}
  ${productId ? Prisma.sql`AND dp.product_id=${productId}` : Prisma.empty}
  ${vendor ? Prisma.sql`AND pr.vendor_id=${seller!}` : Prisma.empty}
 )`;
}

// One statement snapshot. The legacy revenue series uses amendment orders only: a base
// order may contain other products, so never attribute its gross to each unit.
export async function report(tx: Prisma.TransactionClient, p: Principal, input: unknown, reason?: string) {
  const filters = query.parse(input);
  const seller = p.scope === 'VENDOR' ? p.actor : filters.sellerId;
  if (p.scope === 'VENDOR') {
    if (filters.sellerId && filters.sellerId !== p.actor) throw createError(403, 'FORBIDDEN', 'Seller scope mismatch');
    if (filters.productId) await ownedProduct(tx, p, filters.productId);
  } else if (p.scope !== 'ADMIN' || !reason) throw createError(403, 'FORBIDDEN', 'Staff reason required');
  const start = new Date(filters.from),
    end = new Date(Date.parse(filters.to) + 86400000);
  const tenant = p.tenant;
  const product = filters.productId;
  const extended = product && historyRules().includes(`${tenant}:${product}`);
  const exporting = filters.format === 'json';
  const permitted = Boolean(product && extended && p.exportReports && exportEnabled(tenant, product));
  if (exporting && !permitted) throw createError(403, 'EXPORT_DISABLED', 'This product is not available for export');
  if (extended) await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
  const [result] = await tx.$queryRaw<
    {
      insights: Prisma.JsonValue;
      asOf: Date;
      balances: Prisma.JsonValue;
      activity: Prisma.JsonValue;
      revenue: Prisma.JsonValue;
    }[]
  >`
 WITH ${unitScope(tenant, seller, filters.productId, p.scope === 'VENDOR')}, periods AS (SELECT ${start}::timestamptz a,${end}::timestamptz b),
 amendments AS MATERIALIZED (
  SELECT o.id,c.license_id,c.wallet_ledger_id,c.kind,(c.purchase->>'paidAt')::timestamptz paid_at,(c.purchase->>'total')::numeric total_amount,c.purchase->>'currency' currency,license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id) valid
  FROM units k JOIN license_changes c ON c.license_id=k.id AND c.tenant_id=${tenant} JOIN orders o ON o.id=c.change_order_id AND o.tenant_id=c.tenant_id
 ), money AS (
  SELECT currency,kind,count(*) orders,sum(total_amount)::text gross,
   coalesce(sum(total_amount) FILTER(WHERE valid),0)::text verified,
   coalesce(sum(total_amount) FILTER(WHERE NOT valid),0)::text excluded
  FROM amendments,periods WHERE paid_at>=a AND paid_at<b GROUP BY currency,kind
 ), standing AS (
  SELECT *,operator_active AND status='ASSIGNED' AND suspended_by IS NULL AND funded AND NOT disputed eligible FROM units
 )
 SELECT statement_timestamp() "asOf",
 ${extended ? insights(tenant, product, seller) : Prisma.sql`NULL::jsonb`} insights,
 (SELECT jsonb_build_object('units',count(*),'customers',count(DISTINCT (holder_type,holder_id)),'sellers',count(DISTINCT seller_id),'products',count(DISTINCT product_id),
 'usable',count(*) FILTER(WHERE eligible AND usable),'expired',count(*) FILTER(WHERE eligible AND NOT usable),
 'suspended',count(*) FILTER(WHERE suspended_by IS NOT NULL),'revoked',count(*) FILTER(WHERE status='REVOKED'),
 'holds',count(*) FILTER(WHERE NOT funded),'disputeHolds',count(*) FILTER(WHERE disputed),'support',count(*) FILTER(WHERE eligible AND supported),'updates',count(*) FILTER(WHERE eligible AND updated),
 'installations',(SELECT count(*) FROM units k JOIN license_activations x ON x.tenant_id=${tenant} AND x.license_id=k.id WHERE x.opened_at IS NOT NULL AND x.closed_at IS NULL)) FROM standing) balances,
 jsonb_build_object(
 'issued',(SELECT count(*) FROM units WHERE purchased_at>=a AND purchased_at<b),
 'buyers',(SELECT count(DISTINCT customer_id) FROM units WHERE purchased_at>=a AND purchased_at<b),
 'activations',(SELECT count(*) FROM units k JOIN license_activations x ON x.tenant_id=${tenant} AND x.license_id=k.id WHERE x.opened_at>=a AND x.opened_at<b),
 'denials',(SELECT count(*) FROM units k JOIN audit_logs x ON x.tenant_id=${tenant} AND x.entity_id=k.id WHERE x.entity_type='license' AND x.action_type='licensing.ACTIVATE_DENIED' AND x.created_at>=a AND x.created_at<b),
 'downloads',(SELECT count(*) FROM units k JOIN product_download_records x ON x.tenant_id=${tenant} AND x.license_id=k.id WHERE x.consumed_at>=a AND x.consumed_at<b),
 'tickets',(SELECT count(*) FROM units k JOIN support_tickets x ON x.tenant_id=${tenant} AND x.license_id=k.id WHERE x.created_at>=a AND x.created_at<b),
 'disputes',(SELECT count(*) FROM disputes x WHERE x.tenant_id=${tenant} AND x.created_at>=a AND x.created_at<b AND x.order_id IN (SELECT order_id FROM units UNION SELECT id FROM amendments)),
 'changes',(SELECT count(*) FROM amendments WHERE paid_at>=a AND paid_at<b)) activity,
 coalesce((SELECT jsonb_agg(money ORDER BY currency,kind) FROM money),'[]'::jsonb) revenue FROM periods`;
  const data = { ...result, from: filters.from, to: filters.to };
  const scope = { ...filters, ...(seller ? { sellerId: seller } : {}) };
  const metadata = { ...scope, ...(reason ? { reason } : {}) };
  if (!exporting) {
    await audit(tx, p, 'REPORT', undefined, metadata);
    return { view: { ...data, canExport: permitted && result.insights !== null } };
  }
  if (!result.insights) throw createError(404, 'NOT_FOUND', 'Report unavailable');
  // Serialize once: the committed audit record describes the exact attachment,
  // not a later read. Never include the case reason or a raw transaction list.
  const exportId = randomUUID();
  const bytes = Buffer.from(
    JSON.stringify({ schema: 'license-report.v1', exportId, tenantId: tenant, filters: scope, data }),
  );
  if (bytes.length > 512 * 1024) throw createError(413, 'EXPORT_TOO_LARGE', 'Choose a shorter date range');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await audit(tx, p, 'REPORT_EXPORT', undefined, {
    ...metadata,
    exportId,
    asOf: result.asOf.toISOString(),
    bytes: bytes.length,
    sha256,
  });
  return { attachment: { exportId, bytes } };
}

function exportEnabled(tenant: number, product: number) {
  const pairs = packageRules(process.env.LICENSE_REPORT_EXPORT_V1);
  return Boolean(pairs && pairs.length <= 50 && pairs.includes(`${tenant}:${product}`));
}

// Resolve fresh identity before the reporting transaction, including for staff
// with no home tenant. Report access alone is not an export grant.
export async function canExport(p: Principal, product: unknown) {
  const parsed = id.safeParse(product);
  if (
    !parsed.success ||
    !historyRules().includes(`${p.tenant}:${parsed.data}`) ||
    !exportEnabled(p.tenant, parsed.data)
  )
    return false;
  const actor = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: p.actor },
      select: {
        tenant_id: true,
        account_status: true,
        role: {
          select: {
            name: true,
            permissions: {
              where: { resource: 'licensing', action: { in: ['report', 'export_report'] } },
              select: { action: true },
            },
          },
        },
      },
    }),
  );
  if (!actor || actor.account_status !== 'ACTIVE' || (actor.tenant_id !== null && actor.tenant_id !== p.tenant))
    return false;
  if (p.scope === 'ADMIN' && actor.role.name === 'SUPER_ADMIN') return true;
  const permissions = actor.role.permissions.map((row) => row.action);
  return actor.role.name === p.scope && permissions.includes('report') && permissions.includes('export_report');
}

// The pilot is product-scoped. Never silently return a partially enrolled
// tenant portfolio as though it were complete.
export function historyRules() {
  if (!['test', 'development'].includes(process.env.NODE_ENV ?? '')) return [];
  const rules = packageRules(process.env.LICENSE_HISTORY_V1);
  return rules && rules.length <= 50 ? [...new Set(rules)] : [];
}

// Run once per observed UTC day. A missing day remains a gap. The unique
// insert also fences simultaneous workers after both have read the same day.
export async function captureDaily() {
  let inserted = 0;
  for (const rule of historyRules()) {
    const [tenant, product] = rule.split(':').map(Number);
    const ctx = { ...getServiceContext('license-history'), tenantId: tenant, platformRole: null, userId: null };
    try {
      inserted += await withFreshTenantContext(ctx, async (tx) => {
        await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
        const [scope] = await tx.$queryRaw<{ seller: number }[]>`SELECT p.vendor_id AS seller FROM products p
 JOIN digital_products d ON d.tenant_id=p.tenant_id AND d.product_id=p.id
 WHERE p.tenant_id=${tenant} AND p.id=${product} AND p.product_type='DIGITAL' AND NOT p.is_demo AND d.managed_licensing
 AND NOT EXISTS(SELECT FROM license_daily_observations WHERE tenant_id=${tenant} AND product_id=${product} AND day=(statement_timestamp() AT TIME ZONE 'UTC')::date) FOR SHARE OF p,d`;
        if (!scope) return 0;
        const { seller } = scope;
        return tx.$executeRaw`WITH ${unitScope(tenant, seller, product, true)},
 stable AS (SELECT v.version FROM product_versions v JOIN digital_products d ON d.tenant_id=v.tenant_id AND d.id=v.digital_product_id
 WHERE v.tenant_id=${tenant} AND d.product_id=${product} AND v.seller_id=${seller} AND v.channel='stable' AND v.withdrawn_at IS NULL
 AND v.scan_state IN (${Prisma.join(scanStates())}) AND v.published_at<=now() ORDER BY v.sequence DESC LIMIT 1),
 eligible AS (SELECT *,operator_active AND status='ASSIGNED' AND suspended_by IS NULL AND funded AND NOT disputed AND usable allowed FROM units),
 deployments AS (
 SELECT k.id,bool_or(a.installed_version IS NOT NULL) reporting,bool_or(a.installed_version=(SELECT version FROM stable)) adopted
 FROM eligible k JOIN license_activations a ON a.tenant_id=${tenant} AND a.license_id=k.id AND a.ownership_epoch=k.epoch
 WHERE k.allowed AND a.opened_at IS NOT NULL AND a.closed_at IS NULL AND a.environment='PRODUCTION' GROUP BY k.id),
 counts AS (SELECT count(*) units,count(DISTINCT (k.holder_type,k.holder_id)) holders,count(*) FILTER(WHERE k.allowed) usable,
 count(d.id) active,count(DISTINCT (k.holder_type,k.holder_id)) FILTER(WHERE d.reporting) reporters,count(*) FILTER(WHERE d.reporting) reporting,count(*) FILTER(WHERE d.adopted) adopted FROM eligible k LEFT JOIN deployments d ON d.id=k.id)
 INSERT INTO license_daily_observations(tenant_id,seller_id,product_id,day,observed_at,units,holders,usable,active,reporting,current_release,adopted)
 SELECT ${tenant},${seller},${product},(statement_timestamp() AT TIME ZONE 'UTC')::date,statement_timestamp(),units,holders,usable,
 CASE WHEN holders>=5 THEN active END,CASE WHEN holders>=5 THEN reporting END,CASE WHEN holders>=5 THEN (SELECT version FROM stable) END,
 CASE WHEN reporters>=5 AND EXISTS(SELECT FROM stable) THEN adopted END FROM counts ON CONFLICT DO NOTHING`;
      });
    } catch {
      console.error('[sweep] license observation failed', { tenant, product });
    }
  }
  return inserted;
}

// The selected payment cohort is restated using refund evidence at report
// time. Mixed baskets and uncertain credits are not attributed to a product.
function insights(tenant: number, product: number, seller?: number) {
  return Prisma.sql`(SELECT (
 WITH observations AS (
 SELECT day,observed_at,units,holders,usable,active,reporting,current_release,adopted
 FROM license_daily_observations d,periods WHERE tenant_id=${tenant} AND product_id=${product}
 AND seller_id=pr.vendor_id AND day>=(a AT TIME ZONE 'UTC')::date AND day<(b AT TIME ZONE 'UTC')::date
 ), support AS (
 SELECT t.user_id,t.was_resolved,extract(epoch FROM (reply.first_at-t.created_at))/3600 AS hours
 FROM units k JOIN support_tickets t ON t.tenant_id=${tenant} AND t.license_id=k.id
 LEFT JOIN LATERAL (SELECT min(created_at) first_at FROM ticket_replies WHERE tenant_id=t.tenant_id AND ticket_id=t.public_id AND author_id=k.seller_id) reply ON true,periods
 WHERE k.seller_id=pr.vendor_id AND t.created_at>=a AND t.created_at<b
 ), deadlines AS (
 SELECT DISTINCT ON (c.license_id,c.coverage_end) c.license_id,c.owner_id,c.coverage_end,c.state,m.valid
 FROM units k JOIN license_support_cycles c ON c.tenant_id=${tenant} AND c.license_id=k.id
 LEFT JOIN amendments m ON m.id=c.paid_order_id AND m.license_id=k.id,periods
 WHERE k.seller_id=pr.vendor_id AND c.coverage_end>=a AND c.coverage_end<b AND c.coverage_end<=statement_timestamp()
 ORDER BY c.license_id,c.coverage_end,c.notified_at DESC,c.cycle DESC,c.id DESC
 ), cohorts AS (
 SELECT to_char(coverage_end AT TIME ZONE 'UTC','YYYY-MM') AS month,count(*) deadlines,count(DISTINCT license_id) units,count(DISTINCT owner_id) buyers,
 count(*) FILTER(WHERE state='PAID' AND valid) renewed,count(*) FILTER(WHERE state='CANCELLED') cancelled,
 count(*) FILTER(WHERE state IN ('UNFUNDED','EXPIRED')) lapsed,
 count(*) FILTER(WHERE state IN ('SCHEDULED','RETRY','REVIEW') OR (state='PAID' AND valid IS NOT TRUE)) unresolved
 FROM deadlines GROUP BY 1 HAVING count(DISTINCT owner_id)>=5
 ), candidates AS (
 SELECT DISTINCT ON (k.order_id) k.order_id id,k.id unit,k.wallet_ledger_id debit,'BASE' kind,o.total_amount amount,o.currency
 FROM units k JOIN orders o ON o.tenant_id=${tenant} AND o.id=k.order_id,periods WHERE k.seller_id=pr.vendor_id AND o.paid_at>=a AND o.paid_at<b
 UNION ALL
 SELECT id,license_id,wallet_ledger_id,'CHANGE',total_amount,currency FROM amendments,periods WHERE license_id IN (SELECT id FROM units WHERE seller_id=pr.vendor_id) AND paid_at>=a AND paid_at<b
 ), checked AS (
 SELECT c.*,license_refund_state(${tenant}::int,o.id,c.unit) refund,o.status,
 (o.vendor_id=pr.vendor_id AND o.payment_method='WALLET' AND o.total_amount=c.amount AND o.currency=c.currency AND o.total_amount>0
 AND NOT o.is_demo AND o.cancelled_at IS NULL AND o.gift_card_id IS NULL AND o.shipping_fee=0
 AND NOT EXISTS(SELECT FROM wallet_ledger w JOIN license_changes mapped ON mapped.tenant_id=w.tenant_id AND mapped.refund_credit_id=w.id
 WHERE w.tenant_id=o.tenant_id AND w.related_entity='order' AND w.related_entity_id=o.id)
 AND o.status NOT IN ('PENDING','CANCELLED') AND (SELECT count(*) FROM order_items i WHERE i.tenant_id=o.tenant_id AND i.order_id=o.id)=1
 AND EXISTS(SELECT FROM order_items i WHERE i.tenant_id=o.tenant_id AND i.order_id=o.id AND i.product_id=pr.id AND i.total_price=o.subtotal)
 AND EXISTS(SELECT FROM wallet_ledger w JOIN wallets wa ON wa.tenant_id=w.tenant_id AND wa.id=w.wallet_id
 WHERE w.tenant_id=o.tenant_id AND w.id=c.debit AND w.related_entity='order' AND w.related_entity_id=o.id AND w.type='DEBIT' AND w.category='PURCHASE'
 AND w.amount=c.amount AND w.status='COMPLETED' AND w.reversed_by IS NULL AND wa.user_id=o.customer_id AND wa.currency=o.currency)) backed
 FROM candidates c JOIN orders o ON o.tenant_id=${tenant} AND o.id=c.id
 ), attributable AS MATERIALIZED (
 SELECT * FROM checked WHERE backed AND (refund='ORDER_REFUND' OR (refund IS NULL AND status<>'REFUNDED'))
 ), settlement_links AS (
 -- Collapse each one-to-many link before joining the next. Duplicates must
 -- invalidate a match, never multiply sales or be resolved by picking a row.
 SELECT c.id,count(s.id) records,min(s.id) settlement_id FROM attributable c
 LEFT JOIN vendor_settlements s ON s.tenant_id=${tenant} AND s.order_id=c.id GROUP BY c.id
 ), transfers AS (
 SELECT b.settlement_id,count(*) n,min(b.transfer_ref) ref,
 bool_and(b.vendor_id=pr.vendor_id AND b.status='COMPLETED' AND b.completed_at IS NOT NULL
  AND b.amount=s.net_amount AND b.currency=s.currency) valid
 FROM settlement_links l JOIN vendor_settlements s ON s.id=l.settlement_id AND s.tenant_id=${tenant}
 JOIN bank_transfer_instructions b ON b.tenant_id=s.tenant_id AND b.settlement_id=s.id
 WHERE l.records=1 GROUP BY b.settlement_id
 ), debits AS (
 SELECT s.id,count(*) n,bool_and(a.user_id=pr.vendor_id AND a.currency=s.currency AND d.type='DEBIT' AND d.category='MERCHANT_SETTLEMENT'
  AND d.status='COMPLETED' AND d.reversed_by IS NULL AND d.reference='PAY-'||t.ref AND d.amount=s.net_amount
  AND d.balance_before-d.balance_after=d.amount) valid
 FROM settlement_links l JOIN vendor_settlements s ON s.id=l.settlement_id AND s.tenant_id=${tenant}
 JOIN wallet_ledger d ON d.tenant_id=s.tenant_id AND d.related_entity='vendor_settlement' AND d.related_entity_id=s.id
 LEFT JOIN wallets a ON a.tenant_id=d.tenant_id AND a.id=d.wallet_id
 LEFT JOIN transfers t ON t.settlement_id=s.id
 WHERE l.records=1 GROUP BY s.id
 ), evidence AS (
 SELECT c.*,s.net_amount,
 CASE WHEN l.records=0 THEN CASE WHEN c.refund='ORDER_REFUND' THEN 'REFUNDED' ELSE 'MISSING' END
 WHEN l.records<>1 OR s.vendor_id<>pr.vendor_id OR s.currency<>c.currency OR s.settlement_currency<>c.currency
  OR s.gross_amount<>c.amount OR coalesce(s.exchange_rate,1)<>1 THEN 'REVIEW'
 -- Refund scheduling may leave an existing bank hold in place after
 -- reducing the payable to zero. A transfer or debit still needs review.
 WHEN c.refund='ORDER_REFUND' THEN CASE WHEN s.status IN ('CANCELLED','ON_HOLD')
  AND s.refund_adjustment=c.amount AND s.net_amount=0 AND s.paid_at IS NULL
  AND t.n IS NULL AND w.n IS NULL THEN 'REFUNDED' ELSE 'REVIEW' END
 WHEN s.refund_adjustment<>0 OR least(s.wmpc_fee,s.processing_fee,s.affiliate_commission,s.tax,s.other_fees)<0
  OR s.net_amount<=0 OR s.net_amount<>c.amount-s.wmpc_fee-s.processing_fee-s.affiliate_commission-s.tax-s.other_fees
  OR s.hold_code IS NOT NULL OR s.review_flag IS NOT NULL THEN 'REVIEW'
 WHEN s.status IN ('PENDING','ELIGIBLE','APPROVED') AND s.paid_at IS NULL AND t.n IS NULL AND w.n IS NULL THEN 'PENDING'
 WHEN s.status='COMPLETED' AND s.paid_at IS NOT NULL AND t.n=1 AND t.valid AND w.n=1 AND w.valid THEN 'MATCHED'
 ELSE 'REVIEW' END outcome
 FROM attributable c JOIN settlement_links l ON l.id=c.id
 LEFT JOIN vendor_settlements s ON s.tenant_id=${tenant} AND s.id=l.settlement_id AND l.records=1
 LEFT JOIN transfers t ON t.settlement_id=s.id
 LEFT JOIN debits w ON w.id=s.id
 ), reconciliation AS (
 SELECT currency,count(*) orders,count(*) FILTER(WHERE outcome='MISSING') missing,
 count(*) FILTER(WHERE outcome='PENDING') pending,count(*) FILTER(WHERE outcome='REFUNDED') refunded,
 count(*) FILTER(WHERE outcome='REVIEW') review,count(*) FILTER(WHERE outcome='MATCHED') matched,
 coalesce(sum(net_amount) FILTER(WHERE outcome='MATCHED'),0)::text AS "matchedPayout"
 FROM evidence GROUP BY currency
 ), allocated AS (
 SELECT currency,kind,count(*) orders,sum(amount)::text gross,
 coalesce(sum(amount) FILTER(WHERE refund='ORDER_REFUND'),0)::text refunded,
 coalesce(sum(amount) FILTER(WHERE refund IS NULL),0)::text net
 FROM attributable GROUP BY currency,kind
 )
 SELECT jsonb_build_object(
 'daily',coalesce((SELECT jsonb_agg(jsonb_build_object('day',day,'observedAt',observed_at,'units',units,'holders',holders,'usable',usable,'active',active,'reporting',reporting,'release',current_release,'adopted',adopted) ORDER BY day DESC) FROM observations),'[]'::jsonb),
 'cohorts',coalesce((SELECT jsonb_agg(cohorts ORDER BY month DESC) FROM cohorts),'[]'::jsonb),
 'support',(SELECT CASE WHEN count(DISTINCT user_id)>=5 THEN jsonb_build_object('tickets',count(*),'resolved',count(*) FILTER(WHERE was_resolved),'answered',count(hours),'averageHours',round(avg(hours),2)) END FROM support),
 'reconciliation',coalesce((SELECT jsonb_agg(reconciliation ORDER BY currency) FROM reconciliation),'[]'::jsonb),
 'sales',coalesce((SELECT jsonb_agg(allocated ORDER BY currency,kind) FROM allocated),'[]'::jsonb),
 'unallocated',(SELECT count(*) FROM checked)-(SELECT coalesce(sum(orders),0) FROM allocated))
 ) FROM products pr JOIN digital_products current_dp ON current_dp.tenant_id=pr.tenant_id AND current_dp.product_id=pr.id
 WHERE pr.tenant_id=${tenant} AND pr.id=${product} AND current_dp.managed_licensing AND NOT pr.is_demo ${seller ? Prisma.sql`AND pr.vendor_id=${seller}` : Prisma.empty})`;
}
