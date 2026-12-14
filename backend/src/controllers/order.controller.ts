import { displayRateSnapshot, resolveLocalizationContext } from '../localization/displayCurrency.service.js';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as orderService from '../services/order.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { redactError } from '../utils/redact.js';
import { selectedOptionsSchema } from '../utils/variantOptions.js';

const createOrderSchema = z.object({
  vendorId: z.number().int().positive(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    licenseRevisionId: z.number().int().positive().optional(),
    licenseAcceptance: z.literal('PERSONAL_V1').optional(),
    acceptedAgreementDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    acceptedTermsDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    variationId: z.number().int().positive().optional(),
    productName: z.string().min(1),
    quantity: z.number().int().positive(),
    unitPrice: z.number().positive(),
    options: selectedOptionsSchema.optional(),
  })).min(1),
  paymentMethod: z.enum(['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL', 'GIFT_CARD']),
  shippingAddress: z.any().optional(),
  notes: z.string().optional(),
  currency: z.string().length(3).optional(),
  discount: z.number().min(0).optional(),
  couponCode: z.string().optional(),
  giftCardCode: z.string().optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
  affiliateCode: z.string().min(8).max(32).regex(/^[a-f0-9]+$/i).optional(),
  // Pharmacy & Healthcare — opaque reference of the customer's own approved
  // prescription. The server re-reads and re-validates it inside createOrder;
  // prescription-only lines are rejected without it.
  prescriptionRef: z.string().min(6).max(80).optional(),
  // Delivery Service (2026-10-29) — checkout sends the OPAQUE reference of the
  // server-stored quote it displayed. The fee is read from that quote, never
  // from the request body; `deliveryShippingFee` is only used to detect a
  // tampered client total.
  deliveryQuoteRef: z.string().min(6).max(80).optional(),
  deliveryShippingFee: z.number().min(0).optional(),
  deliveryMethod: z.enum(['HOME_DELIVERY', 'PICKUP_POINT', 'VENDOR_PICKUP', 'WAREHOUSE_FULFILMENT']).optional(),
  deliveryProviderCode: z.string().max(40).optional(),
  deliveryInstructions: z.string().max(500).optional(),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED']),
  note: z.string().optional(),
});

export async function createOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createOrderSchema.parse(req.body);

    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined) ?? data.idempotencyKey;
    // Currency isolation: snapshot the display currency and the exact rate the
    // shopper was quoted with, so the order can always reproduce what they saw.
    // The charge itself stays `currency`/`total_amount` (server-computed).
    const visitor = await resolveLocalizationContext(req);
    const fx = await displayRateSnapshot(visitor.currency);
    const order = await orderService.createOrder({
      customerId: req.user.userId,
      vendorId: data.vendorId,
      items: data.items,
      paymentMethod: data.paymentMethod,
      shippingAddress: data.shippingAddress,
      notes: data.notes,
      currency: data.currency,
      discount: data.discount,
      couponCode: data.couponCode,
      giftCardCode: data.giftCardCode,
      idempotencyKey,
      affiliateCode: data.affiliateCode,
      prescriptionRef: data.prescriptionRef ?? null,
      deliveryQuoteRef: data.deliveryQuoteRef ?? null,
      deliveryShippingFee: data.deliveryShippingFee ?? null,
      deliveryMethod: data.deliveryMethod ?? null,
      deliveryProviderCode: data.deliveryProviderCode ?? null,
      deliveryInstructions: data.deliveryInstructions ?? null,
      fxSnapshot: {
        displayCurrency: fx.to,
        fromCurrency: fx.from,
        rate: fx.rate,
        provider: fx.provider,
        retrievedAt: fx.retrievedAt,
        status: fx.status,
        estimated: fx.estimated,
      },
    });

    // Session 6 Deep Batch 2 — coupon redemption moved INSIDE createOrder's
    // transaction (claimCouponUsage): an idempotent replay returns the
    // original order without re-claiming, a conflict on a second parallel
    // checkout rolls back the whole order with 409 COUPON_ALREADY_USED, and
    // used_count increments exactly once per claimed order. No order can
    // carry a discount without its claim row.

    // If paying with wallet, process the payment — ONE atomic unit
    // (Deep Batch 2): guarded debit + order PAID + escrow hold,
    // all-or-nothing; never an orphaned debit or hold.
    if (data.paymentMethod === 'WALLET') {
      const totalAmount = Number(order.total_amount);
      // Skip when this is an idempotent replay of an already-paid order
      const replayedPaid = (order as { idempotency_key?: string | null }).idempotency_key && order.status !== 'PENDING';
      if (!replayedPaid) {
        await orderService.payOrderWithWallet({
          customerId: req.user.userId,
          vendorId: data.vendorId,
          orderId: order.id,
          amount: totalAmount,
        });
      }

      // Session 9 — grant digital access + notify for any digital items (best-effort)
      try {
        const { grantAccessForOrder } = await import('../services/digitalProduct.service.js');
        await grantAccessForOrder(order.id);
      } catch (e) { console.error('[digital] grant failed:', redactError(e)); }

      // Session 6 follow-up — accrue loyalty points (best-effort, idempotent)
      try {
        const loyalty = await import('../services/loyalty.service.js');
        await loyalty.accrueForOrder(req.user.userId, order.id, totalAmount);
      } catch (e) {
        console.error('[loyalty] accrue failed:', redactError(e));
      }
    }

    if (data.paymentMethod === 'GIFT_CARD') {
      const { payOrderWithGiftCard } = await import('../services/giftCardCheckout.service.js');
      await payOrderWithGiftCard({
        customerId: req.user.userId,
        vendorId: data.vendorId,
        orderId: order.id,
      });
    }

    successResponse(res, order, 201);

    // Session 34 — wire legacy checkout to Payment Intent engine (carried item #1)
    if (data.paymentMethod !== 'WALLET' && data.paymentMethod !== 'GIFT_CARD') {
      try {
        const { createPaymentIntentForOrder } = await import('../services/order.service.js');
        await createPaymentIntentForOrder(order);
      } catch (e) {
        console.error('[payment-intent] legacy checkout wiring failed:', redactError(e));
      }
    }
  } catch (error) {
    next(error);
  }
}

export async function getOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = parseInt(req.params.id);
    if (isNaN(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order ID');

    const order = await orderService.getOrder(orderId, req.user.userId, req.user.roleName);
    successResponse(res, order);
  } catch (error) {
    next(error);
  }
}

export async function listOrders(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const query = listOrdersQuerySchema.parse(req.query);
    const result = await orderService.listOrders({
      userId: req.user.userId,
      userRole: req.user.roleName,
      ...query,
    });
    successResponse(res, result.orders, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function updateOrderStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = parseInt(req.params.id);
    if (isNaN(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order ID');

    const data = updateStatusSchema.parse(req.body);
    const order = await orderService.updateOrderStatus(
      orderId,
      data.status,
      req.user.userId,
      data.note
    );

    // Session 38 — the order status machine is one of the verified payout
    // triggers (delivery by an authorised actor, completion, cancellation).
    // The hook never throws: the status change has already committed and the
    // durable worker sweep is the fallback if this fast path fails.
    try {
      const { onOrderStatusChanged } = await import('../services/vendorPayout.service.js');
      await onOrderStatusChanged(orderId, data.status, req.user.userId, data.note);
    } catch (hookError) {
      console.error('[vendor-payout] order status hook failed:', (hookError as Error).message);
    }

    successResponse(res, order);
  } catch (error) {
    next(error);
  }
}

export async function cancelOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = parseInt(req.params.id, 10);
    if (isNaN(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order ID');
    const body = z.object({ reason: z.string().max(500).optional() }).parse(req.body ?? {});
    const order = await orderService.cancelOrderByCustomer(orderId, req.user.userId, body.reason);
    try {
      const { onOrderStatusChanged } = await import('../services/vendorPayout.service.js');
      await onOrderStatusChanged(orderId, order.status, req.user.userId, body.reason);
    } catch (hookError) {
      console.error('[vendor-payout] cancel hook failed:', (hookError as Error).message);
    }
    successResponse(res, order);
  } catch (error) {
    next(error);
  }
}

export async function confirmOrderDelivery(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = parseInt(req.params.id, 10);
    if (isNaN(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order ID');
    const body = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    const order = await orderService.confirmOrderDeliveryByCustomer(orderId, req.user.userId, body.note);
    try {
      const { onOrderStatusChanged } = await import('../services/vendorPayout.service.js');
      await onOrderStatusChanged(orderId, 'COMPLETED', req.user.userId, body.note);
    } catch (hookError) {
      console.error('[vendor-payout] confirm-delivery hook failed:', (hookError as Error).message);
    }
    successResponse(res, order);
  } catch (error) {
    next(error);
  }
}

export async function getOrderReceipt(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = parseInt(req.params.id, 10);
    if (isNaN(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order ID');
    const receipt = await orderService.getOrderReceipt(orderId, req.user.userId, req.user.roleName);
    successResponse(res, receipt);
  } catch (error) {
    next(error);
  }
}
