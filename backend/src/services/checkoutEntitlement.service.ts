import { withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { generateQrDataUrl, buildTicketPayload } from '../utils/qr.js';
import crypto from 'node:crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 36 Module 2 — Unified Checkout Entitlement Dispatcher
// (spec §20). ONE idempotent post-payment dispatch, invoked after the
// payment transaction commits from EVERY payment rail (wallet, gateway,
// gift card), grants the per-type entitlement:
//
//   EVENT_TICKET → QR tickets issued + capacity claimed (order-linked)
//   SUBSCRIPTION  → subscription activated (order already paid the period)
//   COURSE        → course enrollment
//   BOOKING       → appointment confirmed at the next available slot
//   BUNDLE        → every included digital/course/community/subscription/
//                   membership item entitled
//   MEMBERSHIP    → membership billing plan activated
//   STREAM        → entitlement recorded (the PAID order is the entitlement)
//   COMMUNITY     → community membership granted
//   SERVICE       → vendor + buyer notified (the PAID order is the service order)
//   INSTALLMENT   → plan + schedule created with the charged amount as deposit
//
// PHYSICAL/ANIMAL fulfil via the existing fulfillment pipeline; DIGITAL is
// granted by the existing grantAccessForOrder hooks on both payment paths;
// GIFT_CARD issuance is handled by issueGiftCardsForPaidOrder.
//
// Idempotency: every grant has an anchor (order_id links, unique constraints,
// existing-row checks) so re-dispatch replays instead of double-granting.
// ============================================================

export const ENTITLEMENT_PRODUCT_TYPES = [
  'EVENT_TICKET', 'SUBSCRIPTION', 'COURSE', 'BOOKING', 'BUNDLE',
  'MEMBERSHIP', 'STREAM', 'COMMUNITY', 'SERVICE', 'INSTALLMENT',
] as const;

export type EntitlementOutcome = 'GRANTED' | 'REPLAYED' | 'NOOP' | 'FAILED';

export interface EntitlementItemResult {
  productId: number;
  productType: string;
  outcome: EntitlementOutcome;
  detail: string;
}

export interface EntitlementDispatchResult {
  orderId: number;
  status: 'SKIPPED' | 'DISPATCHED' | 'PARTIAL';
  reason?: string;
  results: EntitlementItemResult[];
  errors: string[];
}

/** Pure (unit-tested): the initial payment charged at checkout for an INSTALLMENT product. */
export function installmentInitialPayment(
  fullPrice: number,
  cfg: { deposit_amount?: unknown; installment_count?: number | null } | null | undefined,
): number {
  const price = Math.round(fullPrice * 100) / 100;
  if (!cfg || !cfg.installment_count || cfg.installment_count <= 0) return price;
  const deposit = Number(cfg.deposit_amount ?? 0);
  if (Number.isFinite(deposit) && deposit > 0) {
    return Math.min(price, Math.round(deposit * 100) / 100);
  }
  return Math.round((price / cfg.installment_count) * 100) / 100;
}

/** Post-commit dispatch context: the ORDER's tenant (captured at payment time). */
export function checkoutEntitlementContext(tenantId: number | null, userId: number | null): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: 'CUSTOMER',
    tenantRole: 'CUSTOMER',
    serviceIdentity: 'checkoutEntitlement.service',
    requestId: undefined,
  };
}

interface DispatchOrder {
  id: number;
  order_number: string;
  tenant_id: number | null;
  customer_id: number;
  vendor_id: number;
  status: string;
  items: Array<{ product_id: number; quantity: number; total_price: unknown }>;
}

interface DispatchProduct {
  id: number;
  name: string;
  price: unknown;
  product_type: string;
  event_id: number | null;
  ticket_type_id: number | null;
  subscription_plan_id: number | null;
  digital_product: { id: number } | null;
  membership_extension: { billing_plan_id: number | null } | null;
  installment_config: { deposit_amount: unknown; installment_count: number | null; interval_days: number | null } | null;
}

type AnyTx = Prisma.TransactionClient;

async function notifyBuyer(userId: number, title: string, body: string, data: Record<string, unknown>) {
  try {
    const { notify } = await import('./notification.service.js');
    await notify(userId, { type: 'ORDER', title, body, data });
  } catch {
    /* best-effort — never blocks entitlement dispatch */
  }
}

async function dispatchItem(
  prisma: AnyTx,
  order: DispatchOrder,
  item: { product_id: number; quantity: number; total_price: unknown },
  product: DispatchProduct,
): Promise<EntitlementItemResult> {
  switch (product.product_type) {
    case 'EVENT_TICKET': {
      const eventId = product.event_id;
      const ticketId = product.ticket_type_id;
      if (!eventId || !ticketId) {
        throw createError(400, 'TICKET_LINK_MISSING', `Ticket product “${product.name}” is not linked to an event/ticket type`);
      }
      const existing = await prisma.ticketPurchase.count({ where: { order_id: order.id, ticket_id: ticketId } });
      if (existing >= item.quantity) return { productId: product.id, productType: 'EVENT_TICKET', outcome: 'REPLAYED', detail: 'tickets already issued' };
      const toIssue = item.quantity - existing;
      const ticket = await prisma.eventTicket.findFirst({
        where: { id: ticketId, event_id: eventId, listing_status: 'ACTIVE' },
      });
      if (!ticket) {
        throw createError(400, 'INVALID_TICKET_TYPE', 'Ticket type is unavailable for the linked event');
      }
      // Capacity claim is conditional — concurrent orders cannot oversell.
      const claim = await prisma.eventTicket.updateMany({
        where: { id: ticketId, listing_status: 'ACTIVE', quantity_sold: { lte: ticket.quantity_total - toIssue } },
        data: { quantity_sold: { increment: toIssue } },
      });
      if (claim.count === 0) {
        throw createError(409, 'TICKETS_SOLD_OUT', `Only ${ticket.quantity_total - ticket.quantity_sold} ticket(s) of this type remain`);
      }
      for (let i = 0; i < toIssue; i++) {
        const code = `WMPC-${eventId}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
        const qr = await generateQrDataUrl(buildTicketPayload(code, eventId));
        await prisma.ticketPurchase.create({
          data: withTenantId({
            event_id: eventId,
            ticket_id: ticketId,
            user_id: order.customer_id,
            order_id: order.id,
            quantity: 1,
            unit_price: ticket.price,
            total_amount: ticket.price,
            status: 'PAID',
            ticket_code: code,
            qr_code: qr,
          }),
        });
      }
      await notifyBuyer(order.customer_id, 'Your tickets are ready 🎟️', `You have ${toIssue} ticket(s) for order #${order.order_number}.`, { orderId: order.id, eventId });
      return { productId: product.id, productType: 'EVENT_TICKET', outcome: 'GRANTED', detail: `issued ${toIssue} QR ticket(s)` };
    }

    case 'SUBSCRIPTION': {
      if (!product.subscription_plan_id) {
        throw createError(400, 'SUBSCRIPTION_PLAN_MISSING', `Subscription product “${product.name}” has no billing plan`);
      }
      const { subscribe } = await import('./subscription.service.js');
      await subscribe(order.customer_id, product.subscription_plan_id, {
        paymentMethod: 'WALLET',
        skipCharge: true,
        reference: `ORDER-${order.id}`,
      });
      return { productId: product.id, productType: 'SUBSCRIPTION', outcome: 'GRANTED', detail: 'subscription activated (period paid via order)' };
    }

    case 'MEMBERSHIP': {
      const planId = product.membership_extension?.billing_plan_id ?? null;
      if (!planId) {
        throw createError(400, 'MEMBERSHIP_PLAN_MISSING', `Membership product “${product.name}” has no billing plan`);
      }
      const { subscribe } = await import('./subscription.service.js');
      await subscribe(order.customer_id, planId, {
        paymentMethod: 'WALLET',
        skipCharge: true,
        reference: `ORDER-${order.id}`,
      });
      return { productId: product.id, productType: 'MEMBERSHIP', outcome: 'GRANTED', detail: 'membership activated (first period paid via order)' };
    }

    case 'COURSE': {
      const { enrollCourse } = await import('./courseLesson.service.js');
      await enrollCourse(product.id, order.customer_id);
      await notifyBuyer(order.customer_id, 'Your course is unlocked 🎓', `“${product.name}” is ready in your student dashboard.`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'COURSE', outcome: 'GRANTED', detail: 'course enrollment created' };
    }

    case 'BOOKING': {
      const { generateSlotsForDay, bookAppointment } = await import('./appointment.service.js');
      const ext = await prisma.bookingProduct.findUnique({ where: { product_id: product.id } });
      if (!ext) {
        throw createError(400, 'BOOKING_CONFIG_MISSING', `Booking product “${product.name}” has no availability configuration`);
      }
      const availability = (ext.availability ?? {}) as { days?: number[]; slots?: string[]; buffer_min?: number };
      const days: number[] = Array.isArray(availability.days) ? availability.days : [];
      const slots: string[] = Array.isArray(availability.slots) ? availability.slots : [];
      const rule = { days, slots, buffer_min: availability.buffer_min ?? 0 };
      const existing = await prisma.appointment.count({ where: { order_id: order.id, product_id: product.id } });
      if (existing >= item.quantity) return { productId: product.id, productType: 'BOOKING', outcome: 'REPLAYED', detail: 'appointments already confirmed' };
      let booked = 0;
      outer: for (let day = 1; day <= 14; day++) {
        const date = new Date();
        date.setDate(date.getDate() + day);
        date.setHours(0, 0, 0, 0);
        if (days.length > 0 && !days.includes(date.getDay())) continue;
        for (const candidate of generateSlotsForDay(date, rule, 60)) {
          if (candidate.start.getTime() <= Date.now() + 60 * 60 * 1000) continue;
          try {
            await bookAppointment({
              productId: product.id,
              vendorId: order.vendor_id,
              customerId: order.customer_id,
              slotStart: candidate.start,
              slotEnd: candidate.end,
              timezone: ext.timezone ?? 'Africa/Lagos',
              orderId: order.id,
              notes: `Auto-confirmed from order #${order.order_number}`,
            });
            booked++;
            if (booked >= item.quantity) break outer;
          } catch (e) {
            const code = (e as { code?: string }).code;
            if (code === 'P2002') return { productId: product.id, productType: 'BOOKING', outcome: 'REPLAYED', detail: 'appointment already recorded (concurrent replay)' };
            // CONFLICT / SLOT_FULL → try the next candidate slot.
          }
        }
      }
      if (booked === 0) {
        throw createError(409, 'NO_SLOT_AVAILABLE', `No available appointment slots for “${product.name}” in the next 14 days`);
      }
      await notifyBuyer(order.customer_id, 'Appointment confirmed 📅', `Your booking for “${product.name}” is confirmed (${booked} slot(s)).`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'BOOKING', outcome: 'GRANTED', detail: `confirmed ${booked} appointment(s)` };
    }

    case 'BUNDLE': {
      const bundle = await prisma.productBundle.findUnique({
        where: { product_id: product.id },
        include: { items: { include: { product: true } } },
      });
      if (!bundle) {
        throw createError(400, 'BUNDLE_LINK_MISSING', `Bundle product “${product.name}” has no bundle configuration`);
      }
      const granted: string[] = [];
      for (const bi of bundle.items) {
        const inner = bi.product;
        if (inner.product_type === 'DIGITAL') {
          const dp = await prisma.digitalProduct.findUnique({ where: { product_id: inner.id } });
          if (dp) {
            const { grantAccess } = await import('./digitalProduct.service.js');
            await grantAccess(order.customer_id, dp.id, order.id);
            granted.push(`digital:${inner.id}`);
          }
        } else if (inner.product_type === 'COURSE') {
          // Direct enrollment: the dispatcher has already verified the paid
          // bundle order includes this course (enrollCourse's paid-order check
          // cannot see bundle items).
          await prisma.courseEnrollment.upsert({
            where: { product_id_user_id: { product_id: inner.id, user_id: order.customer_id } },
            create: withTenantId({ product_id: inner.id, user_id: order.customer_id }),
            update: {},
          });
          granted.push(`course:${inner.id}`);
        } else if (inner.product_type === 'COMMUNITY') {
          const { joinCommunity } = await import('./communityMember.service.js');
          await joinCommunity(inner.id, order.customer_id, prisma);
          granted.push(`community:${inner.id}`);
        } else if (inner.product_type === 'SUBSCRIPTION' && inner.subscription_plan_id) {
          const { subscribe } = await import('./subscription.service.js');
          await subscribe(order.customer_id, inner.subscription_plan_id, { skipCharge: true, reference: `ORDER-${order.id}` });
          granted.push(`subscription:${inner.id}`);
        } else if (inner.product_type === 'MEMBERSHIP') {
          const mExt = await prisma.membershipProduct.findUnique({ where: { product_id: inner.id } });
          if (mExt?.billing_plan_id) {
            const { subscribe } = await import('./subscription.service.js');
            await subscribe(order.customer_id, mExt.billing_plan_id, { skipCharge: true, reference: `ORDER-${order.id}` });
            granted.push(`membership:${inner.id}`);
          }
        }
      }
      await notifyBuyer(order.customer_id, 'Your bundle is unlocked 🎁', `Included items for “${product.name}” are ready.`, { orderId: order.id, productId: product.id });
      return {
        productId: product.id,
        productType: 'BUNDLE',
        outcome: granted.length > 0 ? 'GRANTED' : 'NOOP',
        detail: granted.length > 0 ? `entitled ${granted.length} included item(s): ${granted.join(', ')}` : 'bundle has no individually grantable items',
      };
    }

    case 'STREAM': {
      // The PAID order IS the streaming entitlement (same pattern as course
      // access); playback access checks resolve against it.
      await notifyBuyer(order.customer_id, 'Your stream is unlocked 📺', `“${product.name}” is ready to watch.`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'STREAM', outcome: 'GRANTED', detail: 'streaming entitlement recorded (paid order)' };
    }

    case 'COMMUNITY': {
      const { joinCommunity } = await import('./communityMember.service.js');
      await joinCommunity(product.id, order.customer_id, prisma);
      await notifyBuyer(order.customer_id, 'Community access granted 👥', `You are now a member of “${product.name}”.`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'COMMUNITY', outcome: 'GRANTED', detail: 'community membership granted' };
    }

    case 'SERVICE': {
      try {
        const { notify } = await import('./notification.service.js');
        await notify(order.vendor_id, {
          type: 'ORDER',
          title: 'New service order 🛠️',
          body: `Order #${order.order_number} is paid — review the intake form and start fulfilment.`,
          data: { orderId: order.id, productId: product.id, entityType: 'order', entityId: order.id },
        });
      } catch {
        /* best-effort */
      }
      await notifyBuyer(order.customer_id, 'Service order confirmed 🛠️', `“${product.name}” — the vendor has been notified and will begin fulfilment.`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'SERVICE', outcome: 'GRANTED', detail: 'service order confirmed with vendor' };
    }

    case 'INSTALLMENT': {
      const existing = await prisma.installmentPlan.findFirst({ where: { order_id: order.id, product_id: product.id } });
      if (existing) return { productId: product.id, productType: 'INSTALLMENT', outcome: 'REPLAYED', detail: 'installment plan already exists' };
      const cfg = product.installment_config;
      if (!cfg) {
        throw createError(400, 'INSTALLMENT_CONFIG_MISSING', `Installment product “${product.name}” has no installment configuration`);
      }
      const fullPrice = Number(product.price);
      const charged = Math.round(Number(item.total_price) * 100) / 100;
      const remaining = Math.round((fullPrice - charged) * 100) / 100;
      const count = cfg.installment_count ?? 1;
      const interval = cfg.interval_days ?? 30;
      if (remaining <= 0) {
        // Initial payment covered the full price — plan records COMPLETED.
        await prisma.installmentPlan.create({
          data: withTenantId({
            product_id: product.id,
            order_id: order.id,
            customer_id: order.customer_id,
            total_amount: fullPrice,
            deposit_amount: charged,
            installments: count,
            interval_days: interval,
            status: 'COMPLETED',
          }),
        });
      } else {
        const { createInstallmentPlan } = await import('./installment.service.js');
        await createInstallmentPlan({
          productId: product.id,
          orderId: order.id,
          customerId: order.customer_id,
          totalAmount: fullPrice,
          depositAmount: charged,
          installments: count,
          intervalDays: interval,
        });
      }
      await notifyBuyer(order.customer_id, 'Installment plan created 💳', `₦${charged} charged — ₦${Math.max(0, remaining)} remaining across ${count} payment(s).`, { orderId: order.id, productId: product.id });
      return { productId: product.id, productType: 'INSTALLMENT', outcome: 'GRANTED', detail: `plan created: ₦${charged} charged, ₦${Math.max(0, remaining)} remaining` };
    }

    default:
      return { productId: product.id, productType: product.product_type, outcome: 'NOOP', detail: 'no entitlement required' };
  }
}

/**
 * Grant every per-type entitlement for a PAID order. Idempotent: re-dispatch
 * replays per-item anchors. Never throws — failures are recorded as PARTIAL
 * with an audit row and the per-item error.
 */
export async function dispatchOrderEntitlements(
  orderId: number,
  opts: { tenantId?: number | null; customerId?: number | null } = {},
): Promise<EntitlementDispatchResult> {
  return withTenantContext(checkoutEntitlementContext(opts.tenantId ?? null, opts.customerId ?? null), async (dbtx) => {
    const prisma = dbtx;
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) return { orderId, status: 'SKIPPED', reason: 'ORDER_NOT_FOUND', results: [], errors: [] };
    if (order.status !== 'PAID') return { orderId, status: 'SKIPPED', reason: `ORDER_${order.status}`, results: [], errors: [] };

    const productIds = order.items.map((i) => i.product_id);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { digital_product: true, membership_extension: true, installment_config: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    const applicable = order.items.filter((it) =>
      (ENTITLEMENT_PRODUCT_TYPES as readonly string[]).includes(byId.get(it.product_id)?.product_type ?? ''),
    );

    const results: EntitlementItemResult[] = [];
    const errors: string[] = [];
    for (const item of applicable) {
      const product = byId.get(item.product_id);
      if (!product) continue;
      try {
        const r = await dispatchItem(
          prisma as never,
          order as unknown as DispatchOrder,
          item as unknown as { product_id: number; quantity: number; total_price: unknown },
          product as unknown as DispatchProduct,
        );
        results.push(r);
        if (r.outcome === 'FAILED') errors.push(r.detail);
      } catch (e) {
        const code = (e as { code?: string }).code;
        const err = e as Error;
        if (code === 'ALREADY_SUBSCRIBED' || code === 'P2002') {
          results.push({ productId: product.id, productType: product.product_type, outcome: 'REPLAYED', detail: 'already entitled (idempotent replay)' });
          continue;
        }
        const msg = `${product.product_type} #${product.id} [${code ?? 'ERR'}]: ${err.message}`;
        errors.push(msg);
        results.push({ productId: product.id, productType: product.product_type, outcome: 'FAILED', detail: msg });
      }
    }

    const finalStatus = errors.length > 0 ? 'PARTIAL' : 'DISPATCHED';
    await prisma.order.update({
      where: { id: orderId },
      data: {
        entitlement_status: finalStatus,
        entitlement_dispatched_at: new Date(),
        entitlement_error: errors.length > 0 ? errors.join('; ') : null,
      },
    });
    if (errors.length > 0) {
      await prisma.auditLog.create({
        data: withTenantId({
          user_id: order.customer_id,
          action_type: 'entitlement_dispatch_partial',
          entity_type: 'order',
          entity_id: orderId,
          metadata: { errors } as never,
        }),
      });
    }
    return { orderId, status: finalStatus, results, errors };
  });
}
