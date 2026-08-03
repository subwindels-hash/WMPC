import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as orderService from '../services/order.service.js';
import * as escrowService from '../services/escrow.service.js';
import * as walletService from '../services/wallet.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createOrderSchema = z.object({
  vendorId: z.number().int().positive(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    productName: z.string().min(1),
    quantity: z.number().int().positive(),
    unitPrice: z.number().positive(),
  })).min(1),
  paymentMethod: z.enum(['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL']),
  shippingAddress: z.any().optional(),
  notes: z.string().optional(),
  currency: z.string().length(3).optional(),
  discount: z.number().min(0).optional(),
  couponCode: z.string().optional(),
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
    });

    // Session 6 — record coupon redemption (idempotent per user+coupon)
    if (data.couponCode) {
      try {
        const couponSvc = await import('../services/coupon.service.js');
        const { coupon } = await couponSvc.validateCouponForUser(data.couponCode, Number(order.subtotal), req.user.userId);
        await couponSvc.redeemCoupon(coupon.id, req.user.userId, order.id, data.discount ?? 0);
      } catch (e) {
        // Non-fatal: the discount was already applied to total_amount; just log.
        console.error('[coupon] redemption record failed:', e);
      }
    }

    // If paying with wallet, process the payment
    if (data.paymentMethod === 'WALLET') {
      const totalAmount = Number(order.total_amount);
      await walletService.payFromWallet(
        req.user.userId,
        data.vendorId,
        order.id,
        totalAmount
      );

      // Hold funds in escrow
      await escrowService.holdInEscrow(order.id, totalAmount);

      // Update order to PAID
      await orderService.updateOrderStatus(order.id, 'PAID', req.user.userId, 'Payment via wallet');

      // Session 9 — grant digital access + notify for any digital items (best-effort)
      try {
        const { grantAccessForOrder } = await import('../services/digitalProduct.service.js');
        await grantAccessForOrder(order.id);
      } catch (e) { console.error('[digital] grant failed:', e); }

      // Session 6 follow-up — accrue loyalty points (best-effort, idempotent)
      try {
        const loyalty = await import('../services/loyalty.service.js');
        await loyalty.accrueForOrder(req.user.userId, order.id, totalAmount);
      } catch (e) {
        console.error('[loyalty] accrue failed:', e);
      }
    }

    successResponse(res, order, 201);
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

    // If order is now DELIVERED, auto-release escrow after the configured period
    if (data.status === 'DELIVERED') {
      const escrow = await (await import('@prisma/client')).PrismaClient.prototype
        ? null
        : null; // Will be triggered by background job
      // The escrowRelease.job.ts handles auto-release scheduling
    }

    successResponse(res, order);
  } catch (error) {
    next(error);
  }
}
