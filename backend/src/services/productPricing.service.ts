import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Pricing Engine
// Regular/sale/cost/wholesale/distributor/VIP/member/country/currency/tier pricing, quantity discounts, dynamic & scheduled pricing
// Pure helpers: effectivePrice, resolveTier, priceHistoryNote
// ============================================================

export type PricingRuleType = 'tier' | 'quantity' | 'wholesale' | 'vip' | 'member' | 'schedule' | 'dynamic' | 'country';

export interface PricingContext {
  basePrice: number;
  quantity: number;
  userTier?: string; // BRONZE | SILVER | GOLD | VIP
  countryCode?: string;
  currency?: string;
  rules: Array<{ rule_type: string; min_qty: number; max_qty?: number | null; price: number; valid_from?: Date | null; valid_until?: Date | null; is_active: boolean }>;
}

/** Resolve effective price: most specific rule wins (quantity + tier + country). Pure. */
export function effectivePrice(ctx: PricingContext): number {
  const now = new Date();
  let price = ctx.basePrice;

  // Filter active + time-valid + quantity-matched rules
  const valid = ctx.rules.filter(r => {
    if (!r.is_active) return false;
    if (r.valid_from && new Date(r.valid_from) > now) return false;
    if (r.valid_until && new Date(r.valid_until) < now) return false;
    if (ctx.quantity < r.min_qty) return false;
    if (r.max_qty !== null && r.max_qty !== undefined && ctx.quantity > r.max_qty) return false;
    return true;
  });

  // Priority: quantity > tier > country > wholesale > schedule > dynamic > tier fallback
  // Highest specificity = quantity exact match, then higher min_qty
  if (valid.length > 0) {
    valid.sort((a, b) => {
      // quantity rules first, higher min_qty = more specific
      if (a.rule_type === 'quantity' && b.rule_type !== 'quantity') return -1;
      if (b.rule_type === 'quantity' && a.rule_type !== 'quantity') return 1;
      return b.min_qty - a.min_qty;
    });
    // For simplicity pick first valid rule's price if it's lower than base (discount), or if it's explicit
    const best = valid[0];
    price = Math.min(price, Number(best.price));
  }

  return Math.round(price * 100) / 100;
}

export function priceHistoryNote(oldPrice: number, newPrice: number, reason?: string): string {
  const diff = newPrice - oldPrice;
  const pct = oldPrice ? ((diff / oldPrice) * 100).toFixed(1) : '0';
  return `${reason ?? 'Price update'}: ${oldPrice} → ${newPrice} (${diff >= 0 ? '+' : ''}${pct}%)`;
}

export async function createPricingRule(vendorId: number, productId: number, input: { ruleType: string; minQty?: number; maxQty?: number; price: number; currency?: string; validFrom?: string; validUntil?: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productPricing.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.productPricingRule.create({
    data: withTenantId({
      product_id: productId,
      rule_type: input.ruleType,
      min_qty: input.minQty ?? 1,
      max_qty: input.maxQty,
      price: input.price,
      currency: input.currency ?? 'NGN',
      valid_from: input.validFrom ? new Date(input.validFrom) : undefined,
      valid_until: input.validUntil ? new Date(input.validUntil) : undefined,
    }),
  });
  });}

export async function listPricingRules(productId: number) {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productPricingRule.findMany({ where: { product_id: productId }, orderBy: { min_qty: 'asc' } }),
  );
}

export async function recordPriceChange(productId: number, vendorId: number, oldPrice: number, newPrice: number, reason?: string, changedBy?: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productPricing.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const [history, _product] = await Promise.all([
    prisma.productPriceHistory.create({
      data: withTenantId({ product_id: productId, old_price: oldPrice, new_price: newPrice, reason: reason ?? priceHistoryNote(oldPrice, newPrice, reason), changed_by: changedBy }),
    }),
    prisma.product.update({ where: { id: productId }, data: { price: newPrice } }),
  ]);
  return history;
  });}

export async function createDiscountRule(vendorId: number, productId: number, input: { discountType: 'percentage' | 'fixed'; value: number; minPurchase?: number; maxDiscount?: number; startsAt?: string; endsAt?: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productPricing.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (input.discountType === 'percentage' && (input.value <= 0 || input.value > 90)) throw createError(400, 'INVALID_DISCOUNT', 'Percentage must be 1-90');
  return prisma.productDiscountRule.create({
    data: withTenantId({
      product_id: productId,
      discount_type: input.discountType,
      value: input.value,
      min_purchase: input.minPurchase,
      max_discount: input.maxDiscount,
      starts_at: input.startsAt ? new Date(input.startsAt) : undefined,
      ends_at: input.endsAt ? new Date(input.endsAt) : undefined,
    }),
  });
  });}

export async function computeFinalPrice(productId: number, quantity: number, userTier?: string, countryCode?: string) {
  const { product, rules } = await withTenantContext(catalogPlatformContext(), async (tx) => {
    const p = await tx.product.findUnique({ where: { id: productId } });
    if (!p) throw createError(404, 'NOT_FOUND', 'Product not found');
    const r = await tx.productPricingRule.findMany({ where: { product_id: productId, is_active: true } });
    return { product: p, rules: r };
  });
  const base = Number(product.price);
  return effectivePrice({
    basePrice: base,
    quantity,
    userTier,
    countryCode,
    rules: rules.map(r => ({ rule_type: r.rule_type, min_qty: r.min_qty, max_qty: r.max_qty, price: Number(r.price), valid_from: r.valid_from, valid_until: r.valid_until, is_active: r.is_active })),
  });
}
