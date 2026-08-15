import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import * as promotionService from './promotion.service.js';
import * as stackingService from './promotionStacking.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 193 — Checkout Discount Integration
// Unified discount application for cart and checkout.
// Handles promotions, coupons, flash sales with stacking rules.
// ============================================================

export function checkoutDiscountPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'checkoutDiscount.service',
    requestId: undefined,
  };
}

export interface DiscountResult {
  itemDiscounts: Array<{
    productId: number;
    productName: string;
    originalPrice: number;
    discountAmount: number;
    finalPrice: number;
    appliedPromotions: Array<{
      promotionId: number;
      name: string;
      type: string;
      discountAmount: number;
    }>;
  }>;
  subtotalDiscount: number;
  couponDiscount: number;
  promotionDiscount: number;
  flashSaleDiscount: number;
  totalDiscount: number;
  subtotal: number;
  finalSubtotal: number;
}

export interface CartItem {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  vendorId: number;
  categoryId?: number;
}

// ---- Apply all discounts to a cart ----

export async function calculateCartDiscounts(
  userId: number,
  items: CartItem[],
  couponCode?: string,
  promotionIds?: number[]
): Promise<DiscountResult> {
  return withTenantContext(checkoutDiscountPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const itemDiscounts: DiscountResult['itemDiscounts'] = [];
    let totalPromotionDiscount = 0;
    let totalCouponDiscount = 0;
    let totalFlashSaleDiscount = 0;

    // Process each item
    for (const item of items) {
      const itemTotal = item.unitPrice * item.quantity;
      let remaining = itemTotal;
      const appliedPromotions: DiscountResult['itemDiscounts'][0]['appliedPromotions'] = [];

      // 1. Apply flash sale discount (highest priority)
      try {
        const flashSale = await p.flashSale.findUnique({
          where: { product_id: item.productId },
        });
        if (flashSale && flashSale.is_active) {
          const now = new Date();
          if (flashSale.starts_at <= now && flashSale.ends_at >= now) {
            const flashPrice = Number(flashSale.sale_price);
            const flashDiscount = itemTotal - (flashPrice * item.quantity);
            if (flashDiscount > 0) {
              totalFlashSaleDiscount += flashDiscount;
              remaining -= flashDiscount;
              appliedPromotions.push({
                promotionId: -1, // flash sales are not promotions
                name: 'Flash Sale',
                type: 'FLASH_SALE',
                discountAmount: flashDiscount,
              });
            }
          }
        }
      } catch { /* best-effort */ }

      // 2. Apply promotions (if promotionIds provided)
      if (promotionIds && promotionIds.length > 0) {
        const validPromotions = await p.promotion.findMany({
          where: {
            id: { in: promotionIds },
            is_active: true,
          },
        });

        for (const promo of validPromotions) {
          const validation = promotionService.validatePromotion(promo);
          if (!validation.valid) continue;

          // Check if promotion applies to this item
          let appliesToItem = false;
          if (promo.scope === 'GLOBAL') appliesToItem = true;
          else if (promo.scope === 'PRODUCT' && promo.scope_id === item.productId) appliesToItem = true;
          else if (promo.scope === 'CATEGORY' && promo.scope_id === item.categoryId) appliesToItem = true;
          else if (promo.scope === 'VENDOR' && promo.scope_id === item.vendorId) appliesToItem = true;

          if (!appliesToItem) continue;

          const discountAmount = promotionService.calculateDiscount(
            remaining,
            { discount_type: promo.discount_type, discount_value: Number(promo.discount_value), type: promo.type },
            item.quantity
          );

          if (discountAmount > 0) {
            const cappedAmount = Math.min(discountAmount, remaining);
            totalPromotionDiscount += cappedAmount;
            remaining -= cappedAmount;
            appliedPromotions.push({
              promotionId: promo.id,
              name: promo.name,
              type: promo.type,
              discountAmount: cappedAmount,
            });
          }
        }
      }

      // 3. Apply coupon code (if provided)
      if (couponCode) {
        try {
          const coupon = await p.coupon.findUnique({ where: { code: couponCode } });
          if (coupon && coupon.is_active && coupon.used_count < (coupon.usage_limit ?? Infinity)) {
            const now = new Date();
            if (coupon.valid_from <= now && (!coupon.valid_until || coupon.valid_until >= now)) {
              let couponDiscount = 0;
              if (coupon.type === 'PERCENT') {
                couponDiscount = Math.min(
                  remaining * (Number(coupon.value) / 100),
                  Number(coupon.max_discount ?? Infinity)
                );
              } else {
                couponDiscount = Math.min(Number(coupon.value), remaining);
              }
              totalCouponDiscount += couponDiscount;
              remaining -= couponDiscount;
              appliedPromotions.push({
                promotionId: -2,
                name: `Coupon: ${couponCode}`,
                type: 'COUPON',
                discountAmount: couponDiscount,
              });
            }
          }
        } catch { /* best-effort */ }
      }

      itemDiscounts.push({
        productId: item.productId,
        productName: item.productName,
        originalPrice: itemTotal,
        discountAmount: itemTotal - remaining,
        finalPrice: remaining,
        appliedPromotions,
      });
    }

    const totalDiscount = totalPromotionDiscount + totalCouponDiscount + totalFlashSaleDiscount;
    const finalSubtotal = Math.max(0, subtotal - totalDiscount);

    // Log the discount calculation for audit
    try {
      await p.auditLog.create({
        data: {
          user_id: userId,
          action_type: 'discount_calculation',
          entity_type: 'cart',
          metadata: {
            itemCount: items.length,
            subtotal,
            flashSaleDiscount: totalFlashSaleDiscount,
            promotionDiscount: totalPromotionDiscount,
            couponDiscount: totalCouponDiscount,
            totalDiscount,
            finalSubtotal,
            couponCode: couponCode || null,
            promotionCount: promotionIds?.length || 0,
          } as any,
        } as any,
      });
    } catch { /* best-effort audit */ }

    return {
      itemDiscounts,
      subtotalDiscount: totalDiscount,
      couponDiscount: totalCouponDiscount,
      promotionDiscount: totalPromotionDiscount,
      flashSaleDiscount: totalFlashSaleDiscount,
      totalDiscount,
      subtotal,
      finalSubtotal,
    };
  });
}

// ---- Record promotion/coupon usage after order placement ----

export async function recordDiscountUsage(
  orderId: number,
  userId: number,
  promotions: Array<{ promotionId: number; discountAmount: number }>,
  couponCode?: string
) {
  return withTenantContext(getServiceContext('checkoutDiscount.service'), async (dbtx) => {
    const p = dbtx;

    // Record promotion usage
    for (const promo of promotions) {
      await p.promotionUsage.create({
        data: {
          promotion_id: promo.promotionId,
          user_id: userId,
          order_id: orderId,
          discount_applied: promo.discountAmount,
          metadata: { recorded_at: new Date().toISOString() } as any,
        } as any,
      });

      // Increment promotion usage count
      await p.promotion.update({
        where: { id: promo.promotionId },
        data: { used_count: { increment: 1 } },
      });
    }

    // Record coupon usage
    if (couponCode) {
      const coupon = await p.coupon.findUnique({ where: { code: couponCode } });
      if (coupon) {
        await p.couponUsage.create({
          data: {
            coupon_id: coupon.id,
            user_id: userId,
            order_id: orderId,
            amount: promotions.reduce((sum, p) => sum + p.discountAmount, 0),
          } as any,
        });
        await p.coupon.update({
          where: { id: coupon.id },
          data: { used_count: { increment: 1 } },
        });
      }
    }
  });
}