import {brandGrant} from './licenseBrand.service.js';
import {pilot,webhookGrant} from './licenseWebhook.service.js';
import {packagesEnabled,upgradesEnabled} from '../config/licenseRollout.js';
import { stableRelease } from './licensing.service.js';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, type Principal } from './licenseActivation.service.js';
import { ownedProduct } from './licensePlan.service.js';

// Lists are read projections only; neither their counters nor their dates
// authorize an installation. All mutations recheck the purchase under lock.
type Tx = Prisma.TransactionClient;
const id = z.coerce.number().int().positive().max(2147483647);
const paging = z.object({ before: id.optional(), q: z.string().trim().max(100).optional() }).strict();
const actor = (p: Principal) => ({ tenant_id: p.tenant, seller_id: p.actor });

export async function workspace(tx: Tx, p: Principal, input: unknown) {
  const { before, q, productId } = paging.extend({ productId: id.optional() }).parse(input);
  const tenant_id = p.tenant;
  const user = await tx.user.findFirstOrThrow({ where: { tenant_id, id: p.actor },
    select: { role: { select: { permissions: { where: { resource: 'licensing' }, select: { action: true } } } } } });
  const permissions = user.role.permissions.map(x => x.action);
  const where = { tenant_id, vendor_id: p.actor, product_type: 'DIGITAL' as const, digital_product: { is: { tenant_id } } };
  const select = { id: true, name: true, currency: true, price: true, digital_product: { select: { id: true, managed_licensing: true } } };
  const rows = await tx.product.findMany({ where: { ...where, id: { lt: before }, name: { contains: q, mode: 'insensitive' } },
    select, orderBy: { id: 'desc' }, take: 26 });
  const current = productId ? await tx.product.findFirst({ where: { ...where, id: productId }, select }) : rows[0];
  if (productId && !current) throw createError(404,'NOT_FOUND','Digital product not found');
  const format = (r: typeof rows[number]) => ({ productId: r.id, name: r.name, price: r.price.toFixed(2), upgrades: r.digital_product!.managed_licensing && upgradesEnabled(tenant_id,r.id), packages: r.digital_product!.managed_licensing && packagesEnabled(tenant_id,r.id), currency: r.currency, managed: r.digital_product!.managed_licensing });
  const list = { items: rows.slice(0,25).map(format), nextBefore: rows.length > 25 ? rows[24].id : null, permissions };
  if (!current) return { ...list, selected: null, counts: null };
  const d = current.digital_product!.id;
  const [counts] = await tx.$queryRaw<{plans:number;issued:number;installations:number;tickets:number}[]>`
    WITH units AS (SELECT id FROM license_keys WHERE tenant_id=${tenant_id} AND seller_id=${p.actor}
      AND digital_product_id=${d} AND base_line_id IS NOT NULL)
    SELECT (SELECT count(*)::int FROM license_plan_revisions WHERE tenant_id=${tenant_id} AND seller_id=${p.actor}
      AND digital_product_id=${d} AND retired_at IS NULL AND published_at<=now()) plans,
      (SELECT count(*)::int FROM units) issued,
      (SELECT count(*)::int FROM license_activations a JOIN units u ON u.id=a.license_id
        WHERE a.tenant_id=${tenant_id} AND a.opened_at IS NOT NULL AND a.closed_at IS NULL) installations,
      (SELECT count(*)::int FROM support_tickets t JOIN units u ON u.id=t.license_id
        WHERE ${permissions.includes('support')} AND t.tenant_id=${tenant_id} AND t.status IN ('OPEN','IN_PROGRESS')) tickets`;
  const webhooks = pilot() && permissions.includes('publish') && (Boolean(webhookGrant(tenant_id,p.actor,current.id)) ||
    !!await tx.licenseHook.findFirst({where:{tenant_id,seller_id:p.actor,product_id:current.id,state:{not:'DISABLED'}},select:{id:true}}));
  return { ...list, selected: {...format(current),...(webhooks?{webhooks:true}:{}),...(current.digital_product!.managed_licensing && permissions.includes('publish') && brandGrant(tenant_id,p.actor,current.id)?{branding:true}:{})}, counts };
}

export async function issued(tx: Tx,p: Principal,input: unknown) {
  const { before, productId, q } = paging.extend({ productId: id }).parse(input);
  const dp = await ownedProduct(tx,p,productId);
  const match = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const rows = await tx.$queryRaw<Array<{id:number;licenseId:string;customer:string;orderNumber:string;plan:string;
    purchasedAt:Date;standing:string;capacity:number|null;used:number;supportMode:string;supportEnd:Date|null}>>`
    SELECT k.id, k.public_id "licenseId", concat_ws(' ',u.first_name,u.last_name) customer, o.order_number "orderNumber",
      coalesce(pl.terms->>'name',pl.terms->>'type') plan, k.purchased_at "purchasedAt", k.activation_cap capacity,
      CASE WHEN k.status='REVOKED' THEN 'REVOKED' WHEN k.suspended_by IS NOT NULL THEN 'SUSPENDED'
           WHEN NOT holder.operator_active OR license_dispute_held(k.tenant_id,k.id) OR license_refund_state(k.tenant_id,o.id,k.id) IS NOT NULL OR o.cancelled_at IS NOT NULL OR o.status IN ('PENDING','CANCELLED','REFUNDED') OR EXISTS (
              SELECT FROM license_changes c WHERE c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.change_order_id IS NOT NULL
                AND NOT license_amendment_clear(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id)
           ) THEN 'ON_HOLD'
           WHEN usage.ends_at<=now() THEN 'EXPIRED' ELSE 'ASSIGNED' END standing,
      (SELECT count(*)::int FROM license_activations a WHERE a.tenant_id=k.tenant_id AND a.license_id=k.id
        AND a.opened_at IS NOT NULL AND a.closed_at IS NULL) used, s.mode "supportMode", s.ends_at "supportEnd"
    FROM license_keys k JOIN license_lines l ON l.id=k.base_line_id AND l.tenant_id=k.tenant_id
    JOIN license_ownership_history holder ON holder.tenant_id=k.tenant_id AND holder.license_id=k.id AND holder.effective_until IS NULL
    JOIN orders o ON o.id=l.order_id AND o.tenant_id=k.tenant_id
    JOIN users u ON u.id=holder.operator_id AND u.tenant_id=k.tenant_id
    JOIN license_plan_revisions pl ON pl.id=license_current_plan(k.tenant_id,k.id,l.revision_id) AND pl.tenant_id=k.tenant_id
    JOIN license_rights s ON s.license_id=k.id AND s.tenant_id=k.tenant_id AND s.kind='SUPPORT'
    JOIN license_rights usage ON usage.license_id=k.id AND usage.tenant_id=k.tenant_id AND usage.kind='USE'
    WHERE k.tenant_id=${p.tenant} AND k.seller_id=${p.actor} AND k.digital_product_id=${dp}
    ${before ? Prisma.sql`AND k.id<${before}` : Prisma.empty}
    ${match ? Prisma.sql`AND (o.order_number ILIKE ${match} OR concat_ws(' ',u.first_name,u.last_name) ILIKE ${match} OR k.public_id::text ILIKE ${match})` : Prisma.empty}
    ORDER BY k.id DESC LIMIT 26`;
  await audit(tx,p,'VENDOR_LIST',undefined,{ productId });
  return { items: rows.slice(0,25), nextBefore: rows.length > 25 ? rows[24].id : null };
}

export async function versionList(tx: Tx,p: Principal,productId: number,cursor?: string) {
  const dp = await ownedProduct(tx,p,productId);
  const where = { ...actor(p), digital_product_id: dp };
  if (cursor && !await tx.productVersion.findFirst({ where: { ...where, id: cursor }, select: { id: true } })) throw createError(404,'NOT_FOUND','Version not found');
  const rows = await tx.productVersion.findMany({ where, orderBy: [{ created_at: 'desc' },{ id: 'desc' }], take: 26,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, version: true, channel: true, kind: true, changelog: true, size: true, minimum_version: true, compatibility:true,
      published_at: true, withdrawn_at: true, scan_state: true, sha256: true } });
  const stable = await stableRelease(tx,p.tenant,dp,p.actor);
  return { stable, items: rows.slice(0,25), nextCursor: rows.length>25 ? rows[24].id : null };
}

export async function events(tx: Tx,p: Principal,publicId: string,before?: number) {
  const state = await licenseState(tx,p,{ publicId });
  await audit(tx,p,'INSPECT_EVENTS',state.key.id);
  const rows = await tx.auditLog.findMany({ where: { tenant_id: p.tenant, entity_type: 'license', entity_id: state.key.id,
    id: { lt: before }, action_type: { in: ['ACTIVATE','ACTIVATE_DENIED','DEACTIVATE','SUSPEND','REINSTATE','REVOKE','EXTEND_SUPPORT','TICKET_OPENED'].map(kind => `licensing.${kind}`) } },
    orderBy: { id: 'desc' }, take: 26, select: { id: true, action_type: true, created_at: true, metadata: true } });
  return { items: rows.slice(0,25).map(row => ({ id: row.id, at: row.created_at, action: row.action_type.slice(10),
    code: row.action_type === 'licensing.ACTIVATE_DENIED' ? (row.metadata as { code?: string } | null)?.code : undefined })),
    nextBefore: rows.length > 25 ? rows[24].id : null };
}
