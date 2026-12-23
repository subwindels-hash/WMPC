// ============================================================
// Vehicle reservation / purchase lifecycle.
//
//   RESERVED ─pay balance→ PAID ─seller→ HANDOVER ─buyer→ BUYER_CONFIRMED
//                                                   ─admin→ COMPLETED (funds released)
//
// Buyer money moves wallet balance → pending_balance (the same escrow
// convention orders use) and reaches the seller ONLY on an administrator's
// settlement. Paying never releases anything.
// ============================================================
import { createError } from '../../middleware/errorHandler.js';
import { appendWalletInvalidation, creditWalletInTx, debitWalletInTx, toAmount } from '../wallet.service.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { type Actor, type Tx, assertMarketplaceOpen, inTenant, record, tell } from './common.js';
import { LIVE_ORDER_STATUSES, assertVehicleCategoryOpen } from './listings.service.js';

export type OrderStatus = 'RESERVED' | 'PAID' | 'HANDOVER' | 'BUYER_CONFIRMED' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
export type OrderAction = 'pay_balance' | 'handover' | 'confirm' | 'cancel' | 'dispute';
type Party = 'buyer' | 'seller';

export const ORDER_RULES: Record<OrderAction, { from: OrderStatus[]; by: Party[] }> = {
  pay_balance: { from: ['RESERVED'], by: ['buyer'] },
  handover: { from: ['PAID'], by: ['seller'] },
  confirm: { from: ['HANDOVER'], by: ['buyer'] },
  // Once the seller has handed over, only a dispute (decided by staff) can unwind.
  cancel: { from: ['RESERVED', 'PAID'], by: ['buyer', 'seller'] },
  dispute: { from: ['PAID', 'HANDOVER', 'BUYER_CONFIRMED'], by: ['buyer', 'seller'] },
};

export function depositFor(price: number, depositBps: number): number {
  return Math.min(price, Math.max(1, toAmount((price * depositBps) / 10_000)));
}
export function commissionFor(price: number, bps: number): number {
  return toAmount((price * bps) / 10_000);
}

type OrderRow = NonNullable<Awaited<ReturnType<Tx['autoOrder']['findUnique']>>>;

async function walletOf(tx: Tx, tenantId: number, userId: number) {
  return tx.wallet.upsert({ where: { user_id: userId }, update: {}, create: { user_id: userId, tenant_id: tenantId } });
}

/** balance → pending_balance. Guarded: insufficient or frozen funds roll everything back. */
async function hold(tx: Tx, order: OrderRow, amount: number, step: 'HOLD' | 'BALANCE') {
  const wallet = await walletOf(tx, order.tenant_id, order.buyer_id);
  if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  if (Number(wallet.balance) - Number(wallet.frozen_balance) < amount) {
    throw createError(400, 'INSUFFICIENT_BALANCE', 'Your wallet balance is not enough. Fund your wallet and try again.');
  }
  await debitWalletInTx(tx, wallet.id, amount, `AUTO-${order.id}-${step}`, {
    category: 'ESCROW_HOLD', description: `Vehicle order #${order.id}: funds held`, relatedUserId: order.seller_user_id,
    relatedEntity: 'auto_order', relatedEntityId: order.id, metadata: { contra: 'escrow_payable' },
  });
  await tx.wallet.update({ where: { id: wallet.id }, data: { pending_balance: { increment: amount } } });
  await appendWalletInvalidation(tx, wallet.id);
}

async function takeFromPending(tx: Tx, userId: number, amount: number) {
  const updated = await tx.wallet.updateMany({ where: { user_id: userId, pending_balance: { gte: amount } }, data: { pending_balance: { decrement: amount } } });
  if (updated.count !== 1) throw createError(409, 'HELD_FUNDS_MISMATCH', 'Held funds do not match this order; no money was moved. Contact support.');
  const wallet = await tx.wallet.findUniqueOrThrow({ where: { user_id: userId } });
  await appendWalletInvalidation(tx, wallet.id);
  return wallet;
}

async function refund(tx: Tx, order: OrderRow) {
  const amount = Number(order.amount_held);
  if (amount <= 0) return;
  const wallet = await takeFromPending(tx, order.buyer_id, amount);
  await creditWalletInTx(tx, wallet.id, amount, `AUTO-${order.id}-REFUND`, {
    category: 'REFUND', description: `Vehicle order #${order.id}: refund`, relatedEntity: 'auto_order', relatedEntityId: order.id,
    metadata: { contra: 'escrow_payable_voided' },
  });
}

async function release(tx: Tx, order: OrderRow) {
  const price = Number(order.price);
  if (Number(order.amount_held) !== price) throw createError(409, 'NOT_FULLY_PAID', 'The order is not fully paid');
  await takeFromPending(tx, order.buyer_id, price);
  const commission = commissionFor(price, order.commission_bps);
  const seller = await walletOf(tx, order.tenant_id, order.seller_user_id);
  await creditWalletInTx(tx, seller.id, toAmount(price - commission), `AUTO-${order.id}-RELEASE`, {
    category: 'ESCROW_RELEASE', description: `Vehicle order #${order.id}: settlement`, relatedUserId: order.buyer_id,
    relatedEntity: 'auto_order', relatedEntityId: order.id, metadata: { contra: 'escrow_payable_settled', gross: price, commission },
  });
  return commission;
}

async function lockOrder(tx: Tx, id: number): Promise<OrderRow> {
  // Vehicle first, then order: the same lock order reserve() uses.
  const found = await tx.autoOrder.findUnique({ where: { id } });
  if (!found) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  await tx.$queryRaw`SELECT id FROM "auto_vehicles" WHERE id = ${found.vehicle_id} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "auto_orders" WHERE id = ${id} FOR UPDATE`;
  return tx.autoOrder.findUniqueOrThrow({ where: { id } });
}

/** Terminal refund states free the vehicle for other buyers. */
async function close(tx: Tx, order: OrderRow, status: 'CANCELLED' | 'EXPIRED' | 'REFUNDED', actorId: number | null, note?: string) {
  await refund(tx, order);
  await tx.autoVehicle.update({ where: { id: order.vehicle_id }, data: { availability: 'AVAILABLE' } });
  const updated = await tx.autoOrder.update({ where: { id: order.id }, data: { status, amount_held: 0, resolution_note: note ?? null, expires_at: null } });
  await record(tx, order.tenant_id, 'order', order.id, status.toLowerCase(), actorId, { refunded: Number(order.amount_held), note });
  return updated;
}

/** Reserve (deposit) or buy (full price). Safe to retry with the same key. */
export async function placeOrder(actor: Actor, vehicleId: number, mode: 'reserve' | 'buy', idempotencyKey: string, expectedPrice: number) {
  const result = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const config = await assertMarketplaceOpen(tx, actor.tenantId);
    await tx.$queryRaw`SELECT id FROM "auto_vehicles" WHERE id = ${vehicleId} FOR UPDATE`;
    const replay = await tx.autoOrder.findUnique({ where: { buyer_id_idempotency_key: { buyer_id: actor.userId, idempotency_key: idempotencyKey } } });
    if (replay) {
      if (replay.vehicle_id !== vehicleId) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This request key was used for another vehicle');
      return { order: replay, replay: true, title: '' };
    }
    const vehicle = await tx.autoVehicle.findUnique({ where: { id: vehicleId }, include: { seller: true } });
    if (!vehicle || vehicle.status !== 'APPROVED') throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    if (vehicle.seller.user_id === actor.userId) throw createError(403, 'OWN_VEHICLE', 'You cannot buy your own vehicle');
    if (vehicle.seller.status !== 'VERIFIED') throw createError(409, 'SELLER_NOT_VERIFIED', 'This seller is not currently verified');
    await assertVehicleCategoryOpen(vehicle.category_id);
    if (vehicle.availability !== 'AVAILABLE') throw createError(409, 'VEHICLE_UNAVAILABLE', 'This vehicle has already been reserved or sold');
    if (vehicle.currency !== 'NGN') throw createError(409, 'CURRENCY_NOT_SUPPORTED', 'Online payment is only available for Naira listings. Contact the seller.');
    const price = Number(vehicle.price);
    if (price !== expectedPrice) throw createError(409, 'PRICE_CHANGED', 'The price changed. Review the listing before paying.');
    const amount = mode === 'buy' ? price : depositFor(price, config.deposit_bps);
    const order = await tx.autoOrder.create({
      data: {
        tenant_id: actor.tenantId, vehicle_id: vehicle.id, buyer_id: actor.userId, seller_user_id: vehicle.seller.user_id,
        status: mode === 'buy' ? 'PAID' : 'RESERVED', price, deposit_amount: amount, amount_held: amount,
        commission_bps: config.commission_bps, idempotency_key: idempotencyKey,
        expires_at: mode === 'buy' ? null : new Date(Date.now() + config.reservation_hours * 3_600_000),
      },
    });
    await hold(tx, order, amount, 'HOLD');
    await tx.autoVehicle.update({ where: { id: vehicle.id }, data: { availability: 'RESERVED' } });
    await record(tx, actor.tenantId, 'order', order.id, mode === 'buy' ? 'purchased' : 'reserved', actor.userId, { held: amount, price });
    return { order, replay: false, title: vehicle.title };
  });
  if (!result.replay) {
    const { order, title } = result;
    await tell(order.seller_user_id, 'ORDER', 'New vehicle order', `${title} was ${order.status === 'PAID' ? 'paid for in full' : 'reserved'}.`, { autoOrderId: order.id });
    await tell(actor.userId, 'ESCROW', 'Payment held securely', `Your payment for ${title} is held by WMPC and is not yet released to the seller.`, { autoOrderId: order.id });
  }
  return { ...result.order, idempotentReplay: result.replay };
}

export async function actOnOrder(actor: Actor, orderId: number, action: OrderAction, note?: string) {
  const result = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const order = await lockOrder(tx, orderId);
    const party: Party | null = order.buyer_id === actor.userId ? 'buyer' : order.seller_user_id === actor.userId ? 'seller' : null;
    if (!party) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const rule = ORDER_RULES[action];
    if (!rule.by.includes(party)) throw createError(403, 'NOT_ALLOWED', `Only the ${rule.by.join(' or ')} can do this`);
    if (!rule.from.includes(order.status as OrderStatus)) throw createError(409, 'INVALID_ORDER_STATE', `Not possible while the order is ${order.status.replace('_', ' ').toLowerCase()}`);
    const other = party === 'buyer' ? order.seller_user_id : order.buyer_id;

    if (action === 'cancel') return { order: await close(tx, order, 'CANCELLED', actor.userId, note), other };
    let data: Parameters<Tx['autoOrder']['update']>[0]['data'];
    if (action === 'pay_balance') {
      if (order.expires_at && order.expires_at < new Date()) throw createError(409, 'RESERVATION_EXPIRED', 'This reservation has expired');
      await hold(tx, order, toAmount(Number(order.price) - Number(order.amount_held)), 'BALANCE');
      data = { status: 'PAID', amount_held: order.price, expires_at: null };
    } else if (action === 'handover') {
      data = { status: 'HANDOVER', handover_note: note ?? null };
    } else if (action === 'confirm') {
      data = { status: 'BUYER_CONFIRMED' };
    } else {
      if (!note) throw createError(400, 'REASON_REQUIRED', 'Describe the problem');
      data = { status: 'DISPUTED', dispute_reason: note };
    }
    const updated = await tx.autoOrder.update({ where: { id: order.id }, data });
    await record(tx, order.tenant_id, 'order', order.id, action, actor.userId, { note });
    return { order: updated, other };
  });
  await tell(result.other, 'ORDER', 'Vehicle order updated', `Order #${orderId} is now ${result.order.status.replace('_', ' ').toLowerCase()}.`, { autoOrderId: orderId });
  return result.order;
}

/** Staff decision: release to the seller, or refund the buyer. */
export async function resolveOrder(actor: Actor, orderId: number, decision: 'release' | 'refund', note: string) {
  const result = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.buyer_id === actor.userId || order.seller_user_id === actor.userId) throw createError(403, 'CONFLICT_OF_INTEREST', 'You cannot settle your own order');
    if (!(LIVE_ORDER_STATUSES as readonly string[]).includes(order.status)) throw createError(409, 'INVALID_ORDER_STATE', 'This order is already closed');
    if (decision === 'refund') return close(tx, order, 'REFUNDED', actor.userId, note);
    if (!['BUYER_CONFIRMED', 'DISPUTED'].includes(order.status)) {
      throw createError(409, 'INVALID_ORDER_STATE', 'Funds can be released only after buyer confirmation or a resolved dispute');
    }
    const commission = await release(tx, order);
    const updated = await tx.autoOrder.update({
      where: { id: order.id },
      data: { status: 'COMPLETED', amount_held: 0, commission, settled_by: actor.userId, resolution_note: note, completed_at: new Date() },
    });
    await tx.autoVehicle.update({ where: { id: order.vehicle_id }, data: { availability: 'SOLD', featured: false } });
    await record(tx, order.tenant_id, 'order', order.id, 'settled', actor.userId, { commission, sellerNet: toAmount(Number(order.price) - commission), note });
    return updated;
  });
  await recordAdminAudit(actor.userId, `automotive_order_${decision}`, 'auto_order', orderId, { note });
  for (const userId of [result.buyer_id, result.seller_user_id]) {
    await tell(userId, 'ESCROW', decision === 'release' ? 'Vehicle sale completed' : 'Vehicle order refunded', `Order #${orderId}: ${note}`, { autoOrderId: orderId });
  }
  return result;
}

/** Refund reservations whose window lapsed. Each runs in its own transaction. */
export async function expireReservations(tenantId: number, now = new Date()): Promise<number> {
  const due = await inTenant(tenantId, null, (tx) =>
    tx.autoOrder.findMany({ where: { status: 'RESERVED', expires_at: { lt: now } }, select: { id: true }, take: 100 }));
  let expired = 0;
  for (const { id } of due) {
    try {
      const order = await inTenant(tenantId, null, async (tx) => {
        const current = await lockOrder(tx, id);
        if (current.status !== 'RESERVED' || !current.expires_at || current.expires_at >= now) return null;
        return close(tx, current, 'EXPIRED', null, 'Reservation window ended');
      });
      if (order) {
        expired += 1;
        await tell(order.buyer_id, 'ESCROW', 'Reservation expired', `Your deposit for order #${id} was returned to your wallet.`, { autoOrderId: id });
      }
    } catch (err) {
      console.error(`[automotive] could not expire order ${id}:`, (err as Error).message);
    }
  }
  return expired;
}

export function listOrders(actor: Actor, scope: 'buyer' | 'seller' | 'all') {
  if (scope === 'all' && !actor.staff) throw createError(403, 'FORBIDDEN', 'Staff only');
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const rows = await tx.autoOrder.findMany({
      where: scope === 'buyer' ? { buyer_id: actor.userId } : scope === 'seller' ? { seller_user_id: actor.userId } : {},
      include: { vehicle: { select: { title: true, slug: true, images: true } }, review: { select: { rating: true } } },
      orderBy: { id: 'desc' }, take: 200,
    });
    return rows.map(({ idempotency_key: _k, ...o }) => ({
      ...o, price: Number(o.price), amount_held: Number(o.amount_held), deposit_amount: Number(o.deposit_amount), commission: Number(o.commission),
    }));
  });
}
