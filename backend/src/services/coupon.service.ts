import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 33 (2026-08-12) — Coupons / Flash Sales / Promotions read posture.
// validateCouponForUser is a by-code checkout seam (code is the
// credential, redeemed across tenants). listCoupons for ADMIN is
// platform-wide; vendor lists are the vendor's OWN data (record-derived
// tenant). Nested validate from createOrder reuses the outer tenant tx.
// ------------------------------------------------------------------
export function couponPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'coupon.public',
    requestId: undefined,
  };
}

export function couponUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'coupon.user',
    requestId: undefined,
  };
}

export async function resolveCouponUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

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
  if (opts.admin || !opts.vendorId) {
    // Module 33 — admin console (or unscoped list) is platform-wide.
    return withTenantContext(couponPlatformContext(), async (dbtx) => {
      const prisma = dbtx;
      return prisma.coupon.findMany({
        where: opts.admin ? {} : { created_by: opts.vendorId ?? undefined },
        orderBy: { created_at: 'desc' },
      });
    });
  }
  // Module 33 — vendor lists are the vendor's OWN coupons under the vendor's tenant.
  return withTenantContext(couponUserContext(await resolveCouponUserTenant(opts.vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.coupon.findMany({
      where: { created_by: opts.vendorId },
      orderBy: { created_at: 'desc' },
    });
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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('coupon.service'), async (dbtx) => {
  const prisma = dbtx;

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
    data: withTenantId({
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
    }),
  });
  });}

// ---- Validate + apply against an order subtotal ----

export async function validateCouponForUser(code: string, subtotal: number, userId: number) {
  // Module 33 — by-code checkout seam (code is the credential). Nested
  // calls from createOrder reuse the outer tenant tx (no new SET LOCAL).
  return withTenantContext(couponPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const coupon = await prisma.coupon.findUnique({ where: { code: normalizeCode(code) } });
    if (!coupon) throw createError(404, 'COUPON_NOT_FOUND', 'Coupon not found');

    const userUsage = await prisma.couponUsage.count({ where: { coupon_id: coupon.id, user_id: userId } });
    const result = validateCoupon(coupon as unknown as CouponLike, subtotal, new Date(), userUsage);
    return { coupon, result };
  });
}

// ---- Deep Batch 2 (Session 6): atomic coupon claim ----
// The claim seam owns the truth about "who consumed this coupon". The old
// upsert-based redeem inflator is replaced by create-first semantics with a
// pure decision table, called INSIDE the order-creation transaction.

export type CouponClaim = 'CLAIM' | 'REPLAY' | 'CONFLICT';

/**
 * Decide what to do with an existing (coupon_id, user_id) usage row when a
 * checkout wants to claim. Pure (unit-tested).
 * - No row → CLAIM (fresh redemption).
 * - Row for the SAME order → REPLAY (idempotent retry; never re-increment).
 * - Row for a different order → CONFLICT (the unique row design grants one
 *   claimed order per user; per_user_limit controls the validation preview,
 *   the claimed-row seam enforces the one-order claim — see SESSION_6_AUDIT).
 */
export function couponClaimDecision(
  existing: { order_id: number | null } | null | undefined,
  orderId: number | null
): CouponClaim {
  if (!existing) return 'CLAIM';
  if (orderId !== null && existing.order_id === orderId) return 'REPLAY';
  return 'CONFLICT';
}

/**
 * Claim a coupon for a user+order INSIDE the caller's transaction.
 * - CLAIM: insert usage row + increment used_count atomically (same tx).
 * - REPLAY: no-op (idempotent replay of the same order).
 * - CONFLICT: throw 409 COUPON_ALREADY_USED — rolls the caller's transaction
 *   back so no discounted order can exist without its claim row.
 * The unique key remains the final arbiter under concurrency; a P2002 must
 * be mapped by the caller to this same 409 (tx aborts, order rolls back).
 */
export async function claimCouponUsage(
  tx: {
    couponUsage: {
      findUnique: (args: unknown) => Promise<{ order_id: number | null } | null>;
      create: (args: unknown) => Promise<unknown>;
    };
    coupon: { update: (args: unknown) => Promise<unknown> };
  },
  couponId: number,
  userId: number,
  orderId: number,
  amount: number
) {
  const existing = await tx.couponUsage.findUnique({
    where: { coupon_id_user_id: { coupon_id: couponId, user_id: userId } },
  });
  const decision = couponClaimDecision(existing, orderId);
  if (decision === 'REPLAY') return { decision };
  if (decision === 'CONFLICT') {
    throw createError(409, 'COUPON_ALREADY_USED', 'You have already claimed this coupon on another order');
  }
  await tx.couponUsage.create({
    data: withTenantId({ coupon_id: couponId, user_id: userId, order_id: orderId, amount }),
  });
  await tx.coupon.update({ where: { id: couponId }, data: { used_count: { increment: 1 } } });
  return { decision };
}

/**
 * Legacy shim — kept for any out-of-band caller, now with non-inflating
 * semantics: fresh claim increments once; replay is a no-op; conflict 409s.
 */
export async function redeemCoupon(couponId: number, userId: number, orderId: number | null, amount: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('coupon.service'), async (dbtx) => {
  const prisma = dbtx;

  return (async (tx) => {
    const existing = await tx.couponUsage.findUnique({
      where: { coupon_id_user_id: { coupon_id: couponId, user_id: userId } },
    });
    const decision = couponClaimDecision(existing, orderId);
    if (decision === 'REPLAY') return { decision };
    if (decision === 'CONFLICT') {
      throw createError(409, 'COUPON_ALREADY_USED', 'You have already claimed this coupon on another order');
    }
    await tx.couponUsage.create({
      data: withTenantId({ coupon_id: couponId, user_id: userId, order_id: orderId, amount }),
    });
    await tx.coupon.update({ where: { id: couponId }, data: { used_count: { increment: 1 } } });
    return { decision };
  })(dbtx);
  });}
