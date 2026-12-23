import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { type Actor, assertMarketplaceOpen, configFor, inTenant, record, tell } from './common.js';
import type { ConfigInput } from './validation.js';

export async function createInquiry(actor: Actor, vehicleId: number, type: 'QUESTION' | 'MESSAGE' | 'INSPECTION', message: string, preferredAt?: Date) {
  const result = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const config = await assertMarketplaceOpen(tx, actor.tenantId);
    const v = await tx.autoVehicle.findUnique({ where: { id: vehicleId }, include: { seller: true } });
    if (!v || v.status !== 'APPROVED') throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    if (v.seller.user_id === actor.userId) throw createError(403, 'OWN_VEHICLE', 'This is your own listing');
    if (type === 'INSPECTION') {
      if (!config.inspections_enabled) throw createError(403, 'INSPECTIONS_DISABLED', 'Inspection booking is unavailable');
      if (!preferredAt || preferredAt <= new Date()) throw createError(400, 'INVALID_DATE', 'Choose a future date and time');
      if (v.availability === 'SOLD') throw createError(409, 'VEHICLE_UNAVAILABLE', 'This vehicle is sold');
    }
    const recent = await tx.autoInquiry.count({ where: { user_id: actor.userId, created_at: { gt: new Date(Date.now() - 3_600_000) } } });
    if (recent >= 20) throw createError(429, 'INQUIRY_LIMIT', 'Too many enquiries. Try again later.');
    const inquiry = await tx.autoInquiry.create({
      data: { tenant_id: actor.tenantId, vehicle_id: vehicleId, user_id: actor.userId, type, message, preferred_at: type === 'INSPECTION' ? preferredAt : null },
    });
    return { inquiry, sellerUserId: v.seller.user_id, title: v.title };
  });
  await tell(result.sellerUserId, 'MARKETPLACE', type === 'INSPECTION' ? 'Inspection requested' : 'New vehicle enquiry', result.title, { inquiryId: result.inquiry.id });
  return result.inquiry;
}

export function listInquiries(actor: Actor, scope: 'buyer' | 'seller') {
  return inTenant(actor.tenantId, actor.userId, (tx) => tx.autoInquiry.findMany({
    where: scope === 'buyer' ? { user_id: actor.userId } : { vehicle: { seller: { user_id: actor.userId } } },
    include: { vehicle: { select: { title: true, slug: true } } }, orderBy: { id: 'desc' }, take: 200,
  }));
}

export async function updateInquiry(actor: Actor, id: number, status: 'ANSWERED' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED', response?: string) {
  const result = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const row = await tx.autoInquiry.findUnique({ where: { id }, include: { vehicle: { include: { seller: true } } } });
    const isSeller = row?.vehicle.seller.user_id === actor.userId;
    const isAsker = row?.user_id === actor.userId;
    if (!row || (!isSeller && !isAsker)) throw createError(404, 'INQUIRY_NOT_FOUND', 'Enquiry not found');
    if (!isSeller && status !== 'CANCELLED') throw createError(403, 'NOT_ALLOWED', 'Only the seller can respond');
    if (['COMPLETED', 'CANCELLED'].includes(row.status)) throw createError(409, 'INVALID_STATE', 'This enquiry is closed');
    if ((status === 'SCHEDULED' || status === 'COMPLETED') && row.type !== 'INSPECTION') throw createError(409, 'INVALID_STATE', 'Only inspections can be scheduled');
    if (status === 'ANSWERED' && !response) throw createError(400, 'RESPONSE_REQUIRED', 'Write a reply');
    const updated = await tx.autoInquiry.update({ where: { id }, data: { status, response: response ?? row.response, responded_at: new Date() } });
    return { updated, notifyUser: isSeller ? row.user_id : row.vehicle.seller.user_id, title: row.vehicle.title };
  });
  await tell(result.notifyUser, 'MARKETPLACE', `Enquiry ${status.toLowerCase()}`, result.title, { inquiryId: id });
  return result.updated;
}

export function reportVehicle(actor: Actor, vehicleId: number, reason: string) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    if (!(await tx.autoVehicle.findFirst({ where: { id: vehicleId, status: 'APPROVED' } }))) throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    await tx.autoReport.upsert({
      where: { vehicle_id_user_id: { vehicle_id: vehicleId, user_id: actor.userId } },
      create: { tenant_id: actor.tenantId, vehicle_id: vehicleId, user_id: actor.userId, reason },
      update: { reason, resolved: false },
    });
    return { received: true };
  });
}

export async function reviewPurchase(actor: Actor, orderId: number, rating: number, comment?: string) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const order = await tx.autoOrder.findUnique({ where: { id: orderId }, include: { review: true } });
    if (!order || order.buyer_id !== actor.userId) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.status !== 'COMPLETED') throw createError(409, 'INVALID_ORDER_STATE', 'You can review after the sale is completed');
    if (order.review) throw createError(409, 'ALREADY_REVIEWED', 'You already reviewed this purchase');
    return tx.autoReview.create({ data: { tenant_id: actor.tenantId, order_id: orderId, seller_user_id: order.seller_user_id, buyer_id: actor.userId, rating, comment } });
  });
}

// ── Control centre ─────────────────────────────────────────────

export function getConfig(actor: Actor) {
  return inTenant(actor.tenantId, actor.userId, (tx) => configFor(tx, actor.tenantId));
}

export async function updateConfig(actor: Actor, patch: ConfigInput) {
  const config = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const before = await configFor(tx, actor.tenantId);
    const after = await tx.autoConfig.update({ where: { tenant_id: actor.tenantId }, data: { ...patch, updated_by: actor.userId } });
    await record(tx, actor.tenantId, 'config', after.id, 'config_updated', actor.userId, { patch, previousCommissionBps: before.commission_bps });
    return after;
  });
  await recordAdminAudit(actor.userId, 'automotive_config_update', 'auto_config', config.id, patch as Record<string, unknown>);
  return config;
}

export function overview(actor: Actor) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const [listings, orders, sales, sellers, pendingSellers, pendingVehicles, documents, reports, reviews, events, views] = await Promise.all([
      tx.autoVehicle.groupBy({ by: ['status'], _count: { _all: true } }),
      tx.autoOrder.groupBy({ by: ['status'], _count: { _all: true } }),
      tx.autoOrder.aggregate({ where: { status: 'COMPLETED' }, _sum: { price: true, commission: true } }),
      tx.autoSeller.findMany({ orderBy: { id: 'desc' }, take: 100 }),
      tx.autoSeller.count({ where: { status: 'PENDING' } }),
      tx.autoVehicle.findMany({ where: { status: { in: ['PENDING_REVIEW', 'APPROVED', 'SUSPENDED'] } }, include: { seller: { select: { display_name: true, status: true } } }, orderBy: [{ status: 'asc' }, { id: 'desc' }], take: 100 }),
      tx.autoDocument.findMany({ where: { status: 'PENDING' }, take: 100, select: { id: true, seller_id: true, vehicle_id: true, doc_type: true, file_name: true } }),
      tx.autoReport.findMany({ where: { resolved: false }, orderBy: { id: 'desc' }, take: 50 }),
      tx.autoReview.findMany({ orderBy: { id: 'desc' }, take: 50 }),
      tx.autoEvent.findMany({ orderBy: { id: 'desc' }, take: 100 }),
      tx.autoVehicle.aggregate({ _sum: { view_count: true } }),
    ]);
    const count = (rows: Array<{ status: string; _count: { _all: number } }>) => Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
    return {
      analytics: { listings: count(listings), orders: count(orders), completedValue: Number(sales._sum.price ?? 0), commissionEarned: Number(sales._sum.commission ?? 0), views: views._sum.view_count ?? 0, pendingSellers },
      sellers, vehicles: pendingVehicles.map((v) => ({ ...v, price: Number(v.price) })), documents, reports, reviews, events,
    };
  });
}

export async function moderate(actor: Actor, kind: 'report' | 'review', id: number, hidden: boolean) {
  await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const res = kind === 'report'
      ? await tx.autoReport.updateMany({ where: { id }, data: { resolved: true } })
      : await tx.autoReview.updateMany({ where: { id }, data: { hidden } });
    if (!res.count) throw createError(404, 'NOT_FOUND', 'Record not found');
    await record(tx, actor.tenantId, kind, id, kind === 'report' ? 'report_resolved' : hidden ? 'review_hidden' : 'review_restored', actor.userId);
  });
  await recordAdminAudit(actor.userId, `automotive_${kind}_moderated`, `auto_${kind}`, id, { hidden });
  return { id };
}
