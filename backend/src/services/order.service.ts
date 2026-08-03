import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ---- Create Order ----

/**
 * Merge customer notes with the Session 4 seams (gift card code + detected
 * customer location) into a single auditable notes string. Pure helper
 * (unit-tested). Gift card redemption itself lands with the Gift Card
 * Platform (Session 25); until then we preserve the code on the order.
 */
export function composeOrderNotes(
  notes?: string,
  giftCardCode?: string,
  customerLocation?: string
): string | null {
  const parts: string[] = [];
  if (notes && notes.trim()) parts.push(notes.trim());
  if (giftCardCode && giftCardCode.trim()) parts.push(`gift_card_code=${giftCardCode.trim()}`);
  if (customerLocation && customerLocation.trim()) parts.push(`customer_location=${customerLocation.trim()}`);
  return parts.length ? parts.join(' | ') : null;
}

interface CreateOrderInput {
  customerId: number;
  vendorId: number;
  items: {
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
  }[];
  paymentMethod: string;
  shippingAddress?: any;
  notes?: string;
  currency?: string;
  // Session 4 seams (no payment-enum change):
  //  - giftCardCode: captured for the future Gift Card Platform (Session 25);
  //    recorded on the order so redemption can be reconciled later.
  //  - customerLocation: detected/manual location used by the geo-filter
  //    (Session 10); stored in notes for audit, never as PII-heavy IP data.
  giftCardCode?: string;
  customerLocation?: string;
  // Session 6 — coupon discount applied at checkout (reduces total_amount,
  // which the wallet/escrow flow then charges). couponCode triggers a
  // CouponUsage redemption record (idempotent per user+coupon).
  discount?: number;
  couponCode?: string;
}

export async function createOrder(input: CreateOrderInput) {
  // Calculate totals
  const subtotal = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  const shippingFee = 0; // TODO: shipping zone calculation (Session 10)
  const taxAmount = 0; // TODO: tax engine (Session 7)
  // Session 6 — coupon discount (floor at 0, never below subtotal)
  const discount = Math.min(Math.max(0, input.discount ?? 0), subtotal);
  const totalAmount = Math.max(0, subtotal + shippingFee + taxAmount - discount);

  // Step 21 seam (Session 4 wiring): validate the shipping address against the
  // vendor's shipping zone. The full Location Control Module (Session 10) plugs
  // into this single function. A non-shippable address blocks checkout with a
  // clear error rather than silently creating an undeliverable order.
  if (input.shippingAddress) {
    const { validateShippingZone } = await import('./shipment.service.js');
    const zone = await validateShippingZone(input.vendorId, input.shippingAddress);
    if (!zone.allowed) {
      throw createError(400, 'SHIPPING_ZONE_DENIED', zone.note || 'Address is outside the vendor shipping zone');
    }
  }

  // Generate order number
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  const orderNumber = `WMPC-${dateStr}-${randomSuffix}`;

  const order = await prisma.order.create({
    data: {
      order_number: orderNumber,
      customer_id: input.customerId,
      vendor_id: input.vendorId,
      subtotal,
      total_amount: totalAmount,
      shipping_fee: shippingFee,
      tax_amount: taxAmount,
      currency: input.currency || 'NGN',
      payment_method: input.paymentMethod as any,
      shipping_address: input.shippingAddress || null,
      discount_amount: discount,
      notes: composeOrderNotes(input.notes, input.giftCardCode, input.customerLocation),
      items: {
        create: input.items.map((item) => ({
          product_id: item.productId,
          product_name: item.productName,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          total_price: item.quantity * item.unitPrice,
        })),
      },
      status_history: {
        create: {
          status: 'PENDING',
          changed_by: input.customerId,
          note: 'Order created',
        },
      },
    },
    include: {
      items: true,
      status_history: true,
    },
  });

  // Step 22 — record platform commission at checkout (real-time per spec §16)
  try {
    const { recordCommission } = await import('./commission.service.js');
    const firstItem = input.items[0];
    const product = firstItem
      ? await prisma.product.findUnique({ where: { id: firstItem.productId } }).catch(() => null)
      : null;
    await recordCommission({
      orderId: order.id,
      vendorId: input.vendorId,
      orderAmount: totalAmount,
      categoryId: product?.category_id ?? null,
    });
  } catch (error) {
    console.error('[commission] record failed at order creation:', error);
  }

  // Step 21 — auto-create a shipment record for shippable orders
  try {
    const { createShipment } = await import('./shipment.service.js');
    await createShipment({
      orderId: order.id,
      notes: input.notes,
    });
  } catch {
    // Digital/instant orders may not need a shipment; vendor can create one later.
  }

  return order;
}

// ---- Get Order ----

export async function getOrder(orderId: number, userId: number, userRole: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      escrow: true,
      status_history: { orderBy: { created_at: 'desc' } },
      customer: { select: { id: true, first_name: true, last_name: true, email: true } },
      vendor: { select: { id: true, first_name: true, last_name: true, email: true } },
    },
  });

  if (!order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  // RBAC: customers see own orders, vendors see own orders, admins see all
  if (userRole === 'CUSTOMER' && order.customer_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'Not your order');
  }
  if (userRole === 'VENDOR' && order.vendor_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'Not your order');
  }

  return order;
}

// ---- List Orders ----

interface ListOrdersInput {
  userId: number;
  userRole: string;
  page?: number;
  limit?: number;
  status?: string;
}

export async function listOrders(input: ListOrdersInput) {
  const page = input.page || 1;
  const limit = Math.min(input.limit || 20, 100);
  const skip = (page - 1) * limit;

  const where: any = {};
  if (input.userRole === 'CUSTOMER') {
    where.customer_id = input.userId;
  } else if (input.userRole === 'VENDOR') {
    where.vendor_id = input.userId;
  }
  // ADMIN/SUPER_ADMIN see all

  if (input.status) {
    where.status = input.status;
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        items: { take: 3 }, // Preview items
        customer: { select: { id: true, first_name: true, last_name: true } },
        vendor: { select: { id: true, first_name: true, last_name: true } },
        escrow: { select: { status: true, amount_held: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ---- Update Order Status ----

export async function updateOrderStatus(
  orderId: number,
  newStatus: string,
  changedBy: number,
  note?: string
) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  // Validate status transition
  const validTransitions: Record<string, string[]> = {
    PENDING: ['PAID', 'CANCELLED'],
    PAID: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
    PROCESSING: ['SHIPPED', 'CANCELLED'],
    SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
    OUT_FOR_DELIVERY: ['DELIVERED'],
    DELIVERED: ['COMPLETED'],
    COMPLETED: ['REFUNDED'],
  };

  const allowed = validTransitions[order.status as string] || [];
  if (!allowed.includes(newStatus)) {
    throw createError(400, 'INVALID_STATUS_TRANSITION', `Cannot go from ${order.status} to ${newStatus}`);
  }

  const statusUpdates: any = { status: newStatus as any };
  if (newStatus === 'PAID') statusUpdates.paid_at = new Date();
  if (newStatus === 'DELIVERED') statusUpdates.delivered_at = new Date();
  if (newStatus === 'CANCELLED') statusUpdates.cancelled_at = new Date();

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      ...statusUpdates,
      status_history: {
        create: {
          status: newStatus as any,
          changed_by: changedBy,
          note: note || `Status changed to ${newStatus}`,
        },
      },
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      user_id: changedBy,
      action_type: 'update_order_status',
      entity_type: 'order',
      entity_id: orderId,
      metadata: { oldStatus: order.status, newStatus },
    },
  });

  return updated;
}
