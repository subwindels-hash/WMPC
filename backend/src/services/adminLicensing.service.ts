import {products as activityProducts} from './licenseActivity.service.js';
import {products as usageProducts} from './licenseCompliance.service.js';
import { policyProducts } from '../config/licenseRollout.js';
import {hasBrands} from './licenseBrand.service.js';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { redactText } from '../utils/redact.js';
import { audit, change, licenseState, receipt, type Principal } from './licenseActivation.service.js';

type Tx = Prisma.TransactionClient;
const id = z.coerce.number().int().positive().max(2147483647);
export const page = z.object({ before: id.optional() }).strict();
const filters = page.extend({
  pendingUsage:z.literal('1').optional(),
  pendingActivity:z.literal('1').optional(),
  q: z.string().trim().max(100).optional(),
  customerId: id.optional(),
  sellerId: id.optional(),
  productId: id.optional(),
  status: z.enum(['REVOKED', 'SUSPENDED', 'ON_HOLD', 'DISPUTED', 'EXPIRED', 'ASSIGNED']).optional(),
});
const permissions = [
  'read',
  'audit',
  'reconcile',
  'report',
  'reset',
  'suspend',
  'reinstate',
  'revoke',
  'extend_support',
  'review_feedback',
  'review_brand',
  'review_policy',
  'review_compliance',
  'review_activity',
  'allocate_refund',
  'manage_disputes',
  'review_recovery',
];
const missing = () => createError(404, 'NOT_FOUND', 'License or activation not found');

// Inventory is a triage projection. Opening the case rechecks payment proof,
// standing and all clocks under the unit lock before offering interventions.
export async function inventory(
  tx: Tx,
  p: Principal,
  input: unknown,
  reason: string,
  roleId: number,
  superAdmin: boolean,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const { q, before, status, customerId, sellerId, productId, pendingUsage, pendingActivity } = filters.parse(input);
  const match = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const actions = superAdmin
    ? permissions
    : (
        await tx.permission.findMany({
          where: { role_id: roleId, resource: 'licensing', action: { in: permissions } },
          select: { action: true },
        })
      ).map((x) => x.action);
  const monitored=activityProducts(p.tenant);
  const reviewActivity=monitored.length>0&&actions.includes('review_activity')&&p.reviewActivity;
  if(pendingActivity&&!reviewActivity)throw missing();
  const products=usageProducts(p.tenant);
  const reviewUsage=products.length>0 && actions.includes('review_compliance') && p.reviewUsage;
  if(pendingUsage&&!reviewUsage)throw missing();
  const rows = await tx.$queryRaw<{ id: number; licenseId: string; standing: string }[]>`
 SELECT * FROM (
 SELECT k.id,k.public_id "licenseId",k.purchased_at "purchasedAt",k.activation_cap capacity,
 l.customer_id "customerId",l.seller_id "sellerId",o.order_number "orderNumber",pr.id "productId",pr.name product,
 concat_ws(' ',buyer.first_name,buyer.last_name) customer,concat_ws(' ',seller.first_name,seller.last_name) seller,
 coalesce(pl.terms->>'name',pl.terms->>'type') plan,pl.revision,
 (SELECT count(*)::int FROM license_activations a WHERE a.tenant_id=k.tenant_id AND a.license_id=k.id AND a.opened_at IS NOT NULL AND a.closed_at IS NULL) used,
 CASE WHEN k.status='REVOKED' THEN 'REVOKED' WHEN k.suspended_by IS NOT NULL THEN 'SUSPENDED'
 WHEN license_dispute_held(k.tenant_id,k.id) OR o.status IN ('PENDING','CANCELLED','REFUNDED') OR license_refund_state(k.tenant_id,o.id,k.id) IS NOT NULL OR o.cancelled_at IS NOT NULL OR o.paid_at IS NULL
 OR EXISTS (SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.change_order_id IS NOT NULL AND NOT license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id))
 OR EXISTS (SELECT FROM license_changes c LEFT JOIN wallet_ledger w ON w.id=c.wallet_ledger_id AND w.tenant_id=c.tenant_id
 LEFT JOIN payment_transactions g ON g.id=c.payment_transaction_id AND g.tenant_id=c.tenant_id
 WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.sequence=1 AND
 ((c.wallet_ledger_id IS NOT NULL AND (w.status IS DISTINCT FROM 'COMPLETED' OR w.reversed_by IS NOT NULL)) OR
 (c.payment_transaction_id IS NOT NULL AND g.status IS DISTINCT FROM 'SUCCESS'))) THEN 'ON_HOLD'
 WHEN r.ends_at<=now() THEN 'EXPIRED' ELSE 'ASSIGNED' END standing
 FROM license_keys k JOIN license_lines l ON l.tenant_id=k.tenant_id AND l.id=k.base_line_id
    JOIN license_ownership_history holder ON holder.tenant_id=k.tenant_id AND holder.license_id=k.id AND holder.effective_until IS NULL
 JOIN orders o ON o.id=l.order_id AND o.tenant_id=k.tenant_id
 JOIN users buyer ON buyer.id=l.customer_id AND buyer.tenant_id=k.tenant_id
 JOIN users seller ON seller.id=l.seller_id AND seller.tenant_id=k.tenant_id
 JOIN digital_products dp ON dp.id=l.digital_product_id AND dp.tenant_id=k.tenant_id
 JOIN products pr ON pr.id=dp.product_id AND pr.tenant_id=k.tenant_id
 JOIN license_plan_revisions pl ON pl.id=license_current_plan(k.tenant_id,k.id,l.revision_id) AND pl.tenant_id=k.tenant_id
 JOIN license_rights r ON r.license_id=k.id AND r.tenant_id=k.tenant_id AND r.kind='USE'
 WHERE k.tenant_id=${p.tenant} AND k.base_line_id IS NOT NULL
 ${pendingActivity?Prisma.sql`AND holder.epoch=1 AND pr.id IN (${Prisma.join(monitored)}) AND (
   SELECT e.action FROM license_activity_reviews e WHERE e.tenant_id=k.tenant_id AND e.license_id=k.id ORDER BY e.sequence DESC LIMIT 1
 ) IN ('ESCALATE','APPEAL')`:Prisma.empty}
 ${pendingUsage?Prisma.sql`AND holder.epoch=1 AND pr.id IN (${Prisma.join(products)}) AND (
   SELECT e.action FROM license_compliance_events e WHERE e.tenant_id=k.tenant_id AND e.license_id=k.id ORDER BY e.sequence DESC LIMIT 1
 ) IN ('DECLARE','APPEAL')`:Prisma.empty}
 ${before ? Prisma.sql`AND k.id<${before}` : Prisma.empty}
 ${sellerId ? Prisma.sql`AND l.seller_id=${sellerId}` : Prisma.empty}
 ${customerId ? Prisma.sql`AND l.customer_id=${customerId}` : Prisma.empty}
 ${productId ? Prisma.sql`AND pr.id=${productId}` : Prisma.empty}
 ${
   match
     ? Prisma.sql`AND (k.public_id::text ILIKE ${match} OR pr.name ILIKE ${match} OR o.order_number ILIKE ${match}
 OR concat_ws(' ',buyer.first_name,buyer.last_name) ILIKE ${match} OR concat_ws(' ',seller.first_name,seller.last_name) ILIKE ${match}
 OR EXISTS (SELECT FROM license_changes c JOIN orders amendment ON amendment.id=c.change_order_id AND amendment.tenant_id=c.tenant_id
 WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND amendment.order_number ILIKE ${match}))`
     : Prisma.empty
 }
 ) units ${status === 'DISPUTED' ? Prisma.sql`WHERE license_dispute_held(${p.tenant}::int,units.id)` : status ? Prisma.sql`WHERE standing=${status}` : Prisma.empty} ORDER BY id DESC LIMIT 26`;
  await audit(tx, p, 'ADMIN_INVENTORY', undefined, { reason, results: Math.min(rows.length, 25) });
  return {
    tenantId: p.tenant,
    permissions: actions.filter(a=>(a!=='review_policy'||policyProducts(p.tenant).length>0)&&(a!=='review_activity'||reviewActivity)&&(a!=='review_brand'||hasBrands(p.tenant))&&(a!=='review_compliance'||reviewUsage)),
    items: rows.slice(0, 25),
    nextBefore: rows.length > 25 ? rows[24].id : null,
  };
}

export async function events(tx: Tx, p: Principal, publicId: string, reason: string, before?: number) {
  if (p.scope !== 'ADMIN') throw missing();
  const s = await licenseState(tx, p, { publicId });
  const rows = await tx.auditLog.findMany({
    where: {
      tenant_id: p.tenant,
      entity_type: 'license',
      entity_id: s.key.id,
      action_type: { startsWith: 'licensing.' },
      id: { lt: before },
    },
    orderBy: { id: 'desc' },
    take: 26,
    select: { id: true, created_at: true, role: true, user_id: true, action_type: true, metadata: true },
  });
  await audit(tx, p, 'ADMIN_EVENTS', s.key.id, { reason });
  return {
    items: rows.slice(0, 25).map((row) => {
      const meta = row.metadata as { disputeId?: number; reason?: unknown; code?: unknown; revision?: unknown } | null;
      return {
        id: row.id,
        at: row.created_at,
        actorId: row.user_id,
        disputeId: meta?.disputeId,
        role: row.role,
        action: row.action_type.slice(10),
        reason:
          row.role === 'ADMIN' && typeof meta?.reason === 'string' ? redactText(meta.reason).slice(0, 500) : undefined,
        revision: typeof meta?.revision === 'number' ? meta.revision : undefined,
        code: typeof meta?.code === 'string' && /^[A-Z_]{1,64}$/.test(meta.code) ? meta.code : undefined,
      };
    }),
    nextBefore: rows.length > 25 ? rows[24].id : null,
  };
}

export async function payments(
  tx: Tx,
  p: Principal,
  publicId: string,
  reason: string,
  before?: number,
  canReview = false,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const s = await licenseState(tx, p, { publicId });
  const rows = await tx.$queryRaw<{ sequence: number }[]>`
 SELECT c.sequence,c.kind,o.order_number "orderNumber",o.status::text status,o.paid_at "paidAt",o.payment_method::text method,
 o.total_amount::text "orderTotal",o.currency,d.status::text dispute,d.id "disputeId",
 CASE WHEN r.id IS NOT NULL THEN 'RELEASED' WHEN h.id IS NOT NULL THEN 'HELD' ELSE 'NONE' END AS "holdState",
 coalesce(h.dispute_reviewer_id=${p.actor},false) AS "heldByMe",
 license_refund_state(c.tenant_id,o.id,c.license_id) AS "refundState",
 CASE WHEN c.sequence=1 THEN ${s.basePayment && !s.refund} ELSE license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id) END verified
 FROM license_changes c JOIN orders o ON o.tenant_id=c.tenant_id AND o.id=coalesce(c.change_order_id,${s.line.order_id})
 LEFT JOIN disputes d ON d.tenant_id=c.tenant_id AND d.order_id=o.id
 LEFT JOIN license_changes h ON h.tenant_id=c.tenant_id AND h.license_id=c.license_id AND h.dispute_id=d.id AND h.kind='DISPUTE_HOLD'
 LEFT JOIN license_changes r ON r.tenant_id=c.tenant_id AND r.license_id=c.license_id AND r.dispute_id=d.id AND r.kind='DISPUTE_RELEASE'
 WHERE c.tenant_id=${p.tenant} AND c.license_id=${s.key.id} AND (c.sequence=1 OR c.change_order_id IS NOT NULL)
 ${before ? Prisma.sql`AND c.sequence<${before}` : Prisma.empty} ORDER BY c.sequence DESC LIMIT 26`;
  await audit(tx, p, 'ADMIN_PAYMENTS', s.key.id, { reason });
  return {
    validPayment: s.validPayment,
    recovery: canReview && recoveryCase.safeParse(reason).success ? await reviewInfo(tx, p, s, reason) : undefined,
    disputeWrites: disputeWrites(p.tenant),
    revision: s.decision.revision,
    refund: {
      state: s.refund,
      orderItemId: s.line.order_item_id,
      revision: s.decision.revision,
      credits:
        s.refund === 'PARTIAL_REFUND' && s.basePayment && refundsEnabled(p.tenant)
          ? await tx.$queryRaw<{ id: number; amount: string; currency: string }[]>`
        SELECT w.id,w.amount::text amount,o.currency FROM wallet_ledger w JOIN orders o ON o.id=w.related_entity_id AND o.tenant_id=w.tenant_id
        WHERE w.tenant_id=${p.tenant} AND w.related_entity_id=${s.line.order_id} AND w.related_entity='order'
          AND w.type='CREDIT' AND w.category='REFUND' AND w.status='COMPLETED' AND w.reversed_by IS NULL
          AND license_allocatable(w.tenant_id,${s.key.id}::int,w.id) ORDER BY w.id LIMIT 50`
          : [],
      enabled: refundsEnabled(p.tenant),
      unit: (await tx.licenseKey.findUniqueOrThrow({ where: { id: s.key.id }, select: { unit_ordinal: true } }))
        .unit_ordinal,
    },
    items: rows.slice(0, 25),
    nextBefore: rows.length > 25 ? rows[24].sequence : null,
  };
}

export async function reset(
  tx: Tx,
  p: Principal,
  publicId: string,
  activationId: string,
  reason: string,
  revision: number,
  token: string,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const s = await licenseState(tx, p, { publicId });
  if (
    await receipt(tx, p, 'ADMIN_RESET', token, JSON.stringify([publicId, activationId, reason, revision]), activationId)
  )
    return s.decision;
  if (revision !== s.decision.revision) throw createError(412, 'STALE_REVISION', 'Refresh this license first');
  const closed = await tx.licenseActivation.updateMany({
    where: { ...s.open, id: activationId },
    data: { closed_at: s.decision.asOf, close_reason: 'ADMIN_RESET' },
  });
  if (!closed.count) throw missing();
  await tx.licenseActivation.deleteMany({ where: { ...s.base, opened_at: null } });
  await change(tx, p, s, 'ADMIN_RESET', activationId, reason);
  return (await licenseState(tx, p, { publicId })).decision;
}

// Pausing the writer never turns off payment denials or erases existing facts.
export function refundsEnabled(tenant: number) {
  const list = process.env.LICENSE_REFUND_TENANTS?.split(',') ?? [];
  return list.every((v) => /^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647) && list.includes(String(tenant));
}
type State = Awaited<ReturnType<typeof licenseState>>;
async function cancelUnit(
  tx: Tx,
  p: Principal,
  s: State,
  kind: 'UNIT_REFUND' | 'ORDER_REFUND' | 'ORDER_CANCELLED',
  reason: string,
  credit?: number,
) {
  const revision = s.decision.revision + 1;
  const source = credit ? `credit:${credit}` : `order:${s.line.order_id}`;
  const fact = await tx.licenseChange.create({
    data: { ...s.base, kind, sequence: revision, source_fact_id: source, refund_credit_id: credit },
  });
  // Retain any staff suspension and original payment evidence. Reinstatement
  // cannot override a terminal cancellation. A consumed grant stays consumed.
  await tx.licenseKey.update({ where: { tenant_id: p.tenant, id: s.key.id }, data: { status: 'REVOKED' } });
  await tx.licenseActivation.deleteMany({ where: { ...s.base, opened_at: null } });
  await tx.licenseActivation.updateMany({ where: s.open, data: { closed_at: s.decision.asOf, close_reason: kind } });
  await tx.licenseNotice.create({ data: withTenantId({ ...s.base, audience: 'SELLER', kind, event_key: `change:${fact.id}` }) });
  await audit(tx, p, kind, s.key.id, { reason, revision, source, orderItemId: s.line.order_item_id });
}

export const allocation = z.strictObject({
  creditId: z.number().int().positive().max(2147483647),
  orderItemId: z.number().int().positive().max(2147483647),
  unit: z.number().int().min(1).max(50),
  reason: z.string().trim().min(3).max(500),
});
export async function allocateRefund(
  tx: Tx,
  p: Principal,
  publicId: string,
  input: z.infer<typeof allocation>,
  revision: number,
  token: string,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const s = await licenseState(tx, p, { publicId });
  if ([s.ownership.operatorId, s.line.customer_id, s.line.seller_id].includes(p.actor)) throw missing();
  if (await receipt(tx, p, 'ALLOCATE_REFUND', token, JSON.stringify([publicId, input, revision]), publicId))
    return { saved: true };
  if (!refundsEnabled(p.tenant)) throw createError(409, 'REFUND_WRITES_PAUSED', 'License refund allocation is paused');
  if (revision !== s.decision.revision) throw createError(412, 'STALE_REVISION', 'Refresh the license first');
  // Competing units can share an order. Lock the credit and then re-read its
  // allocation in a fresh statement before attempting the unique insert.
  await tx.$queryRaw`SELECT id FROM wallet_ledger WHERE tenant_id=${p.tenant} AND id=${input.creditId}
    AND related_entity='order' AND related_entity_id=${s.line.order_id} AND category='REFUND' AND type='CREDIT' FOR UPDATE`;
  const [match] = await tx.$queryRaw<
    { ok: boolean }[]
  >`SELECT license_allocatable(k.tenant_id,k.id,${input.creditId}::int) ok
    FROM license_keys k WHERE k.id=${s.key.id} AND k.tenant_id=${p.tenant} AND k.unit_ordinal=${input.unit}`;
  if (!match?.ok || input.orderItemId !== s.line.order_item_id || !s.basePayment || s.refund !== 'PARTIAL_REFUND')
    throw createError(
      409,
      'REFUND_NOT_ALLOCATABLE',
      'No matching unallocated unit credit. Refer this case to finance.',
    );
  await cancelUnit(tx, p, s, 'UNIT_REFUND', input.reason, input.creditId);
  return { saved: true };
}

// Only the existing order and settlement records are authoritative. No caller
// can supply a refund amount, tenant override or status to this worker.
export async function reconcileRefunds(tenant: number) {
  if (!refundsEnabled(tenant)) return 0;
  const ctx = {
    tenantId: tenant,
    platformRole: null,
    userId: null,
    tenantRole: null,
    serviceIdentity: 'license.refunds',
  };
  const candidates = await withFreshTenantContext(ctx, async (tx) => {
    if (!(await tx.tenant.findFirst({ where: { id: tenant, status: 'ACTIVE' } }))) return [];
    return tx.$queryRaw<{ id: number }[]>`
      SELECT k.id FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
      JOIN orders o ON o.id=l.order_id AND o.tenant_id=k.tenant_id AND o.vendor_id=l.seller_id AND o.customer_id=l.customer_id
      WHERE k.tenant_id=${tenant} AND k.status='ASSIGNED' AND o.status IN ('REFUNDED','CANCELLED') AND o.paid_at IS NOT NULL
        AND license_refund_state(k.tenant_id,o.id,k.id) IN ('ORDER_REFUND','ORDER_CANCELLED')
      ORDER BY k.id LIMIT 25`;
  });
  let applied = 0;
  for (const { id } of candidates) {
    try {
      applied += await withFreshTenantContext(ctx, async (tx) => {
        const p: Principal = { scope: 'ADMIN', actor: 0, tenant };
        const s = await licenseState(tx, p, { unit: id });
        if (s.key.status !== 'ASSIGNED' || !refundsEnabled(tenant)) return 0;
        if (s.refund !== 'ORDER_REFUND' && s.refund !== 'ORDER_CANCELLED') return 0;
        if (s.refund === 'ORDER_REFUND')
          await tx.$queryRaw`SELECT id FROM wallet_ledger WHERE tenant_id=${tenant}
          AND related_entity='order' AND related_entity_id=${s.line.order_id} AND category='REFUND' AND type='CREDIT' ORDER BY id FOR SHARE`;
        await cancelUnit(tx, p, s, s.refund, 'Automatic settlement reconciliation');
        return 1;
      });
    } catch {
      console.error('[licensing] refund effect failed', tenant, id);
    }
  }
  return applied;
}

export const disputeAction = z.strictObject({
  action: z.enum(['DISPUTE_HOLD', 'DISPUTE_RELEASE']),
  disputeId: z.number().int().positive().max(2147483647),
  reason: z.string().trim().min(3).max(500),
});
function disputeWrites(tenant: number) {
  const ids = process.env.LICENSE_DISPUTE_TENANTS?.split(',') ?? [];
  return ids.every((v) => /^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647) && ids.includes(String(tenant));
}

// The order dispute is evidence, not authority. Lock the unit first, then
// serialize the status check against CRM changes. Release never writes the key.
export async function decideDispute(
  tx: Tx,
  p: Principal,
  publicId: string,
  input: z.infer<typeof disputeAction>,
  revision: number,
  token: string,
) {
  if (p.scope !== 'ADMIN' || !p.actor) throw missing();
  const s = await licenseState(tx, p, { publicId });
  if ([s.ownership.operatorId, s.line.customer_id, s.line.seller_id].includes(p.actor)) throw missing();
  if (await receipt(tx, p, 'DISPUTE_ACTION', token, JSON.stringify([publicId, input, revision]), publicId))
    return s.decision;
  if (!disputeWrites(p.tenant)) throw createError(409, 'DISPUTE_WRITES_PAUSED', 'License dispute actions are paused');
  if (revision !== s.decision.revision) throw createError(412, 'STALE_REVISION', 'Refresh the license first');
  const { action, disputeId, reason } = input;
  const [d] = await tx.$queryRaw<{ status: string }[]>`
    SELECT d.status::text status FROM disputes d JOIN orders o ON o.tenant_id=d.tenant_id AND o.id=d.order_id
    WHERE d.tenant_id=${p.tenant} AND d.id=${disputeId} AND d.opened_by<>${p.actor}
      AND o.customer_id=${s.line.customer_id} AND o.vendor_id=${s.line.seller_id}
      AND (o.id=${s.line.order_id} OR EXISTS (SELECT FROM license_changes c WHERE c.tenant_id=d.tenant_id
        AND c.license_id=${s.key.id} AND c.change_order_id=o.id)) FOR UPDATE OF d`;
  if (!d) throw missing();
  const last = await tx.licenseChange.findFirst({
    where: { ...s.base, dispute_id: disputeId },
    orderBy: { sequence: 'desc' },
  });
  const placing = action === 'DISPUTE_HOLD';
  if (
    placing
      ? last || s.key.status !== 'ASSIGNED' || !['OPEN', 'UNDER_REVIEW', 'ESCALATED'].includes(d.status)
      : last?.kind !== 'DISPUTE_HOLD' || !['RESOLVED', 'CLOSED'].includes(d.status)
  )
    throw createError(409, 'DISPUTE_STATE', 'Refresh the dispute and check the requested transition');
  if (last?.dispute_reviewer_id === p.actor)
    throw createError(403, 'SECOND_REVIEW_REQUIRED', 'A different reviewer must release this hold');
  const fact = await tx.licenseChange.create({
    data: withTenantId({
      ...s.base,
      kind: action,
      sequence: revision + 1,
      source_fact_id: `dispute:${disputeId}`,
      dispute_id: disputeId,
      dispute_reviewer_id: p.actor,
      created_at: s.decision.asOf,
    }),
  });
  if (placing) await tx.licenseActivation.deleteMany({ where: { ...s.base, opened_at: null } });
  await tx.licenseNotice.create({
    data: withTenantId({ ...s.base, audience: 'SELLER', kind: action, event_key: `change:${fact.id}` }),
  });
  await audit(tx, p, action, s.key.id, { disputeId, reason, revision: revision + 1 });
  return (await licenseState(tx, p, { publicId })).decision;
}

// A purchase decision is evidence for identity support, not an account grant.
// Never accept a key, password, one-time code, contact address or attachment.
const recoveryCase = z.string().regex(/^LIC-[A-Z0-9]{6,24}$/);
const purchaseReview = z
  .object({
    action: z.enum(['RECOVERY_OPEN', 'RECOVERY_CONFIRM']),
    reason: recoveryCase,
    orderNumber: z
      .string()
      .regex(/^[a-zA-Z0-9-]{6,48}$/)
      .refine((v) => !/^WIND-/i.test(v)),
    currency: z.string().regex(/^[A-Z]{3}$/),
    total: z.string().regex(/^\d{1,10}\.\d{2}$/),
    paidDate: z.string().regex(/^\d{4}-\d\d-\d\d$/),
    reviewed: z.literal(true),
  })
  .strict();
export const recoveryAction = z.union([
  purchaseReview,
  z.object({ action: z.literal('RECOVERY_DECLINE'), reason: recoveryCase, reviewed: z.literal(true) }).strict(),
]);
function recoveryEnabled(tenant: number) {
  const list = process.env.LICENSE_RECOVERY_TENANTS?.split(',') ?? [];
  return list.every((v) => /^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647) && list.includes(String(tenant));
}
type ReviewState = Awaited<ReturnType<typeof licenseState>>;
async function reviewInfo(tx: Tx, p: Principal, s: ReviewState, reason: string) {
  const latest = await tx.licenseChange.findFirst({
    where: { ...s.base, recovery_proof_id: { not: null } },
    orderBy: { sequence: 'desc' },
    select: { kind: true, source_fact_id: true, recovery_proof_id: true, recovery_reviewer_id: true, created_at: true },
  });
  const now = s.decision.asOf;
  const same = latest?.source_fact_id === reason;
  const proof = same
    ? await tx.supportVerificationChallenge.findFirst({
        where: {
          tenant_id: p.tenant,
          id: latest.recovery_proof_id!,
          case_ref: reason,
          user_id: s.line.customer_id,
          status: 'VERIFIED',
        },
        select: { expires_at: true },
      })
    : null;
  const live = !!proof && proof.expires_at > now;
  const next = latest && new Date(+latest.created_at + 86400000);
  const status = !same
    ? next && next > now
      ? 'COOLDOWN'
      : 'NEW'
    : latest.kind === 'RECOVERY_DECLINE'
      ? 'DECLINED'
      : !live
        ? 'EXPIRED'
        : latest.kind === 'RECOVERY_CONFIRM'
          ? 'CONFIRMED'
          : 'PENDING';
  return {
    status,
    enabled: recoveryEnabled(p.tenant),
    eligible: s.standing,
    openedByMe: !!same && latest.recovery_reviewer_id === p.actor,
    expiresAt: proof?.expires_at ?? null,
    nextReviewAt: next,
  };
}
export async function reviewPurchase(
  tx: Tx,
  p: Principal,
  publicId: string,
  input: z.infer<typeof recoveryAction>,
  revision: number,
  token: string,
) {
  if (p.scope !== 'ADMIN') throw missing();
  const s = await licenseState(tx, p, { publicId });
  if ([s.ownership.operatorId, s.line.customer_id, s.line.seller_id].includes(p.actor)) throw missing();
  const { reason, action } = input;
  const result = { recorded: true, action, revision: revision + 1 };
  if (await receipt(tx, p, 'RECOVERY_REVIEW', token, JSON.stringify([publicId, input, revision]), publicId))
    return result;
  if (!recoveryEnabled(p.tenant)) throw createError(409, 'RECOVERY_PAUSED', 'Purchase review is paused');
  if (revision !== s.decision.revision)
    throw createError(412, 'STALE_REVISION', 'Refresh the license before reviewing it');
  const unavailable = () =>
    createError(409, 'REVIEW_UNAVAILABLE', 'Check the support case, proof validity and purchase evidence');
  const opening = action === 'RECOVERY_OPEN';
  const review = await reviewInfo(tx, p, s, reason);
  if (opening ? review.status !== 'NEW' : review.status !== 'PENDING') throw unavailable();
  if (!opening && review.openedByMe)
    throw createError(403, 'SECOND_REVIEW_REQUIRED', 'A different reviewer must decide this case');
  const original = opening
    ? null
    : await tx.licenseChange.findFirst({
        where: { ...s.base, kind: 'RECOVERY_OPEN', source_fact_id: reason },
        select: { recovery_proof_id: true },
      });
  if (!opening && !original?.recovery_proof_id) throw unavailable();
  // Only the existing identity service verifies the customer. Read no proof secrets.
  const [proof] = await tx.$queryRaw<{ id: number }[]>`SELECT v.id FROM support_verification_challenges v
    JOIN users u ON u.id=v.user_id AND u.tenant_id=v.tenant_id AND u.email_verified AND u.account_status='ACTIVE'
    WHERE v.tenant_id=${p.tenant} AND v.user_id=${s.line.customer_id} AND v.case_ref=${reason}
      AND v.status='VERIFIED' AND v.channel='EMAIL' AND v.purpose='ACCOUNT_VERIFICATION'
      AND v.verified_at<=clock_timestamp() AND v.expires_at>clock_timestamp()
      ${opening ? Prisma.sql`AND v.requested_by=${p.actor}` : Prisma.sql`AND v.id=${original!.recovery_proof_id} AND v.requested_by<>${p.actor}`}
    ORDER BY v.verified_at DESC LIMIT 1 FOR SHARE OF v,u`;
  if (!proof) throw unavailable();
  if (action !== 'RECOVERY_DECLINE') {
    if (!s.standing) throw unavailable();
    const order = await tx.order.findFirst({
      where: { tenant_id: p.tenant, id: s.line.order_id, customer_id: s.line.customer_id, vendor_id: s.line.seller_id },
      select: { order_number: true, total_amount: true, currency: true, paid_at: true },
    });
    if (
      !order?.paid_at ||
      order.order_number !== input.orderNumber ||
      order.currency !== input.currency ||
      !order.total_amount.eq(input.total) ||
      order.paid_at.toISOString().slice(0, 10) !== input.paidDate
    )
      throw unavailable();
    const [blocked] =
      (await tx.$queryRaw`SELECT d.id FROM disputes d WHERE d.tenant_id=${p.tenant} AND d.status IN ('OPEN','UNDER_REVIEW','ESCALATED')
      AND (d.order_id=${s.line.order_id} OR EXISTS(SELECT FROM license_changes c WHERE c.tenant_id=d.tenant_id AND c.license_id=${s.key.id} AND c.change_order_id=d.order_id)) LIMIT 1 FOR SHARE`) as {
        id: number;
      }[];
    if (blocked) throw unavailable();
  }
  const written = await tx.licenseChange.createMany({
    data: [
      {
        ...s.base,
        sequence: revision + 1,
        kind: action,
        source_fact_id: reason,
        recovery_proof_id: proof.id,
        recovery_reviewer_id: p.actor,
        created_at: s.decision.asOf,
      },
    ],
    skipDuplicates: true,
  });
  if (!written.count) throw unavailable();
  await audit(tx, p, action, s.key.id, { reason, revision: revision + 1 });
  return result;
}
