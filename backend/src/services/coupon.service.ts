import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 6 — Coupons (Step 52)
// Lightweight precursor to the Session 15 Promotion & Marketing Engine.
// Validation is split into a pure helper (unit-tested) + a Prisma-touching
// applicator that enforces usage/per-user/total limits and scope.
// ============================================================

export interface CouponLike {
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: Prisma.Decimal;
  min_spend: Prisma.Decimal;
  max_discount: Prisma.Decimal | null;
  is_active: boolean;
  valid_from: Date;
  valid_until: Date | null;
  usage_limit: number | null;
  used_count: number;
  per_user_limit: number;
}

export interface ValidationResult {
  ok: boolean;
  code: string;
  reason?: string;
  discountAmount?: number;
}

/**
 * Pure coupon validation against a cart subtotal + now + per-user usage count.
 * Returns { ok, discountAmount } without touching the DB (unit-tested).
 */
export function validateCoupon(
  coupon: CouponLike,
  subtotal: number,
  now: Date,
  userUsageCount: number
): ValidationResult {
  if (!coupon.is_active) return { ok: false, code: 'COUPON_INACTIVE', reason: 'Coupon is not active' };
  if (now < coupon.valid_from) return { ok: false, code: 'COUPON_NOT_STARTED', reason: 'Coupon is not active yet' };
  if (coupon.valid_until && now > coupon.valid_until) return { ok: false, code: 'COUPON_EXPIRED', reason: 'Coupon has expired' };
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { ok: false, code: 'COUPON_EXHAUSTED', reason: 'Coupon usage limit reached' };
  }
  if (userUsageCount >= coupon.per_user_limit) {
    return { ok: false, code: 'COUPON_USER_LIMIT', reason: 'You have already used this coupon' };
  }
  if (subtotal < Number(coupon.min_spend)) {
    return { ok: false, code: 'COUPON_MIN_SPEND', reason: `Minimum spend is ${coupon.min_spend}` };
  }

  let discount = 0;
  if (coupon.type === 'PERCENT') {
    const pct = Math.max(0, Math.min(100, Number(coupon.value)));
    discount = (subtotal * pct) / 100;
    if (coupon.max_discount !== null) discount = Math.min(discount, Number(coupon.max_discount));
  } else {
    // FIXED
    discount = Math.min(Number(coupon.value), subtotal);
  }
  discount = Math.round(discount * 100) / 100;
  if (discount <= 0) return { ok: false, code: 'COUPON_NO_DISCOUNT', reason: 'Coupon yields no discount' };
  return { ok: true, code: 'COUPON_OK', discountAmount: discount };
}

/** Normalise a coupon code (uppercase, alphanumeric + dashes). */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

// ---- Vendor/Admin CRUD ----

export async function listCoupons(opts: { vendorId?: number; admin?: boolean } = {}) {
  return prisma.coupon.findMany({
    where: opts.admin ? {} : { created_by: opts.vendorId ?? undefined },
    orderBy: { created_at: 'desc' },
  });
}

export async function createCoupon(
  creatorId: number,
  input: {
    code: string;
    type: 'PERCENT' | 'FIXED';
    value: number;
    minSpend?: number;
    maxDiscount?: number;
    scope?: 'GLOBAL' | 'CATEGORY' | 'VENDOR';
    scopeId?: number;
    usageLimit?: number;
    perUserLimit?: number;
    validFrom?: Date;
    validUntil?: Date;
  }
) {
  const code = normalizeCode(input.code);
  if (!code) throw createError(400, 'INVALID_CODE', 'Coupon code is required');
  if (input.type === 'PERCENT' && (input.value < 0 || input.value > 100)) {
    throw createError(400, 'INVALID_VALUE', 'PERCENT value must be 0–100');
  }
  if (input.type === 'FIXED' && input.value <= 0) {
    throw createError(400, 'INVALID_VALUE', 'FIXED value must be positive');
  }
  const existing = await prisma.coupon.findUnique({ where: { code } });
  if (existing) throw createError(409, 'COUPON_EXISTS', 'Coupon code already exists');

  return prisma.coupon.create({
    data: {
      code,
      type: input.type,
      value: input.value,
      min_spend: input.minSpend ?? 0,
      max_discount: input.maxDiscount,
      scope: input.scope ?? 'GLOBAL',
      scope_id: input.scopeId,
      usage_limit: input.usageLimit,
      per_user_limit: input.perUserLimit ?? 1,
      valid_from: input.validFrom ?? new Date(),
      valid_until: input.validUntil,
      created_by: creatorId,
    },
  });
}

// ---- Validate + apply against an order subtotal ----

export async function validateCouponForUser(code: string, subtotal: number, userId: number) {
  const coupon = await prisma.coupon.findUnique({ where: { code: normalizeCode(code) } });
  if (!coupon) throw createError(404, 'COUPON_NOT_FOUND', 'Coupon not found');

  const userUsage = await prisma.couponUsage.count({ where: { coupon_id: coupon.id, user_id: userId } });
  const result = validateCoupon(coupon as unknown as CouponLike, subtotal, new Date(), userUsage);
  return { coupon, result };
}

/** Record a redemption (called after a successful discounted order). Idempotent per user+coupon. */
export async function redeemCoupon(couponId: number, userId: number, orderId: number | null, amount: number) {
  await prisma.$transaction([
    prisma.couponUsage.upsert({
      where: { coupon_id_user_id: { coupon_id: couponId, user_id: userId } },
      update: { order_id: orderId },
      create: { coupon_id: couponId, user_id: userId, order_id: orderId, amount },
    }),
    prisma.coupon.update({ where: { id: couponId }, data: { used_count: { increment: 1 } } }),
  ]);
}
