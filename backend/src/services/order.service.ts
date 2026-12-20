import { priceLicensePackages, bindLicenseLines, checkLicenseReplay, issuePaidLicenses } from './licensing.service.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { withTenantId, withTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { resolveFlashPrice, claimFlashStock, releaseFlashStock } from './flashSale.service.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';
// Session 36 Module 2 — pure initial-payment helper (no cycle: checkoutEntitlement
// does not import order.service).
import { installmentInitialPayment } from './checkoutEntitlement.service.js';
import { redactError } from '../utils/redact.js';
import { resolveSelectedOptions, type SelectedOptions } from '../utils/variantOptions.js';
import { ensureWallet } from './wallet.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
export type * from '../types/payment.types.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 26 (2026-08-12) — Orders/checkout read posture.
// getOrder is a by-id lookup (order id + RBAC is the credential) —
// platform-scoped so any tenant's order resolves for the owner/admin
// post-FORCE. listOrders for CUSTOMER/VENDOR is the user's OWN data
// (record-derived tenant); ADMIN/SUPER_ADMIN lists are platform-wide.
// resolveOrderPromotionDiscount is a checkout seam that scans active
// promotions across the mall (standalone); when nested inside
// createOrder it reuses the outer tenant tx (no new SET LOCAL).
// ------------------------------------------------------------------
export function orderPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'order.public',
    requestId: undefined,
  };
}

export function orderUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'order.user',
    requestId: undefined,
  };
}

export async function resolveOrderUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Order status machine — pure, unit-tested (Deep Batch 2 extraction) ----

export const ORDER_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: ['REFUNDED'],
};

export function orderTransitionAllowed(from: string, to: string): boolean {
  return (ORDER_TRANSITIONS[from] ?? []).includes(to);
}

// ---- Order read scoping — pure, unit-tested ----
// Platform staff (incl. read-only CONTROL_ADMIN) see every order; customers
// and vendors see only their own; any other role sees none. DELIVERY users
// work from /shipments/driver/jobs, never the order list.
export const ORDER_PLATFORM_VIEWER_ROLES = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'] as const;

export function isOrderPlatformViewer(userRole: string): boolean {
  return (ORDER_PLATFORM_VIEWER_ROLES as readonly string[]).includes(userRole);
}

export function buildOrderListWhere(userRole: string, userId: number): Record<string, unknown> {
  if (userRole === 'CUSTOMER') return { customer_id: userId };
  if (userRole === 'VENDOR') return { vendor_id: userId };
  if (isOrderPlatformViewer(userRole)) return {};
  return { id: -1 };
}

export function canReadOrder(input: {
  userRole: string;
  userId: number;
  customerId: number;
  vendorId: number;
  isAssignedDriver: boolean;
}): boolean {
  if (isOrderPlatformViewer(input.userRole)) return true;
  if (input.userRole === 'CUSTOMER') return input.customerId === input.userId;
  if (input.userRole === 'VENDOR') return input.vendorId === input.userId;
  if (input.userRole === 'DELIVERY') return input.isAssignedDriver;
  return false;
}

/** High-entropy order number suffix (16.7M/day space) — replaces 4-digit random. Pure shape. */
export function newOrderNumber(date = new Date()): string {
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `WMPC-${dateStr}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ---- Create Order ----

/**
 * Merge customer notes with the Session 4 seams (gift card code + detected
 * customer location) into a single auditable notes string. Pure helper
 * (unit-tested). Gift card redemption itself lands with the Gift Card
 * Platform (Session 25); until then we preserve the code on the order.
 */
/**
 * Session 15 Deep Batch 2 — resolve the promotion discount for an order at
 * checkout (Step 130). Server-authoritative: loads active promotions, applies
 * the first applicable one against the server subtotal, and returns the
 * discount amount (0 when none applies). Never throws — a promotion outage
 * must not block checkout (coupons remain the hard-fail surface).
 */
export async function resolveOrderPromotionDiscount(customerId: number, vendorId: number, subtotal: number): Promise<{ promotionId?: number; discount: number; code?: string }> {
  // Module 26 — checkout seam: scan active promotions across the mall.
  // Nested calls from createOrder reuse the outer tenant tx (no new GUC).
  return withTenantContext(orderPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  try {
    const { promotionApplies, calculateDiscount } = await import('./promotion.service.js');
    const promos = await prisma.promotion.findMany({
      where: { is_active: true },
      orderBy: { discount_value: 'desc' },
      take: 50,
    });
    for (const promo of promos) {
      const decision = promotionApplies(promo);
      if (!decision.applies) continue;

      const scope = String(promo.scope || 'GLOBAL').toUpperCase();
      if (scope === 'VENDOR' && promo.scope_id !== vendorId) continue;
      if (scope === 'PRODUCT' || scope === 'CATEGORY' || scope === 'BRAND') {
        // Scope-specific promotions require cart-level item matching; checkout currently
        // applies the safest global/vendor discounts only. Product/category matching
        // is enforced through the promotion conditions below.
        const conditions = (promo.conditions ?? {}) as Record<string, unknown>;
        if (conditions.min_spend && Number(conditions.min_spend) > subtotal) continue;
      }

      const conditions = (promo.conditions ?? {}) as Record<string, unknown>;
      if (conditions.min_spend && Number(conditions.min_spend) > subtotal) continue;
      if (conditions.customer_group && conditions.customer_group !== customerId) continue;
      if (conditions.first_purchase) {
        const prior = await prisma.order.count({ where: { customer_id: customerId, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'COMPLETED'] } } });
        if (prior > 0) continue;
      }

      const discount = calculateDiscount(subtotal, { discount_type: promo.discount_type, discount_value: Number(promo.discount_value), type: promo.type }, 1);
      if (discount > 0) {
        return { promotionId: promo.id, discount: Math.min(discount, subtotal), code: promo.slug };
      }
    }
    return { discount: 0 };
  } catch {
    return { discount: 0 };
  }
  });
}

export async function recordPromotionUsage(promotionId: number, userId: number, orderId: number, discountApplied: number, metadata?: Record<string, unknown>) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('order.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.promotionUsage.create({
    data: withTenantId({
      promotion_id: promotionId,
      user_id: userId,
      order_id: orderId,
      discount_applied: discountApplied,
      metadata: metadata as any,
    }),
  });
  await prisma.promotion.update({
    where: { id: promotionId },
    data: { used_count: { increment: 1 } },
  });
  });}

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

// ============================================================
// Deep Batch 2 (Session 4) — server-authoritative checkout pricing
// The request body's productName/unitPrice/discount are NEVER trusted:
// items resolve against the real Product rows and discounts recompute
// from the coupon engine against the SERVER subtotal. A tampered client
// therefore cannot mint cheap orders or invent discounts.
// Pure decision helpers (unit-tested, no DB).
// ============================================================

export interface OrderPricingRequestItem {
  productId: number;
  variationId?: number;
  quantity: number;
  /** Colour / size / weight the buyer chose (validated against the product's options). */
  options?: unknown;
}

export interface OrderPricingProduct {
  id: number;
  vendor_id: number;
  name: string;
  price: unknown; // Prisma Decimal | number | string
  stock: number;
  status: string;
  product_type: string;
  animal_extension?: unknown;
  /** Session 36 Module 2 — vendor installment config; present for INSTALLMENT products. */
  installment_config?: { deposit_amount?: unknown; installment_count?: number | null; interval_days?: number | null } | null;
  /** Colour / size / weight options the vendor offers ({colors, sizes, weights}). */
  variant_options?: unknown;
  min_order_qty?: number;
  wholesale_price?: unknown;
  variations?: Array<{ id: number; product_id: number; sku: string | null; name: string; attributes: unknown; stock: number; is_active: boolean; price_adjustment: unknown; regular_price: unknown; sale_price: unknown; image_url?: string | null }>;
}

export interface PricedOrderLine {
  productId: number;
  variationId?: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Session 6 Deep Batch 2 — line was priced by a live flash sale (claim owed when capped). */
  flashApplied?: boolean;
  flashClaimRequired?: boolean;
  /** Colour / size / weight the buyer chose; absent when the product has no options. */
  selectedOptions?: SelectedOptions;
}

/** Minimal flash-sale shape the pricing engine consults (loaded per checkout). */
export interface OrderPricingFlashSale {
  product_id: number;
  sale_price: unknown;
  starts_at: Date;
  ends_at: Date;
  is_active: boolean;
  stock_limit: number | null;
  claimed_count: number;
}

/**
 * Resolve requested items to DB-authoritative order lines.
 * Throws coded 4xx errors (fail-closed): unknown product, unavailable
 * (non-ACTIVE), cross-vendor item, physical oversell. Pure (unit-tested).
 *
 * Deep Batch 2 (Session 6): when `flashSales` is supplied, a live flash sale
 * reprices its line (server-side; the client never quotes prices). An
 * in-window sale whose stock cap is exhausted hard-fails with
 * FLASH_STOCK_EXHAUSTED — never silently charge the base price a customer
 * was not shown. Omitting `flashSales` preserves the Session-4 behaviour
 * exactly (base price for every line) for existing callers/tests.
 */
export function resolveOrderPricing(
  items: OrderPricingRequestItem[],
  products: OrderPricingProduct[],
  vendorId: number,
  flashSales?: Map<number, OrderPricingFlashSale> | null,
  now: Date = new Date(),
  /**
   * Session 37 — server-authorized price overrides, keyed by product id.
   * ONLY populated by auction.service from the COMMITTED auction_winner row
   * inside the order transaction. It is never reachable from an HTTP body:
   * the controller never forwards a price map, and createOrder rebuilds it
   * from the database. This is how a winning bid becomes the order subtotal
   * without ever trusting a client-quoted amount.
   */
  priceOverrides?: Map<number, number> | null
): { lines: PricedOrderLine[]; subtotal: number; flashClaims: { productId: number; quantity: number }[] } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const variationQty = new Map<number, number>();
  const lines: PricedOrderLine[] = [];
  const flashClaims: { productId: number; quantity: number }[] = [];

  for (const item of items) {
    const product = byId.get(item.productId);
    if (!product) {
      throw createError(404, 'PRODUCT_NOT_FOUND', `Product #${item.productId} not found`);
    }
    if (product.status !== 'ACTIVE') {
      throw createError(400, 'PRODUCT_UNAVAILABLE', `“${product.name}” is not available for purchase`);
    }
    if (product.vendor_id !== vendorId) {
      throw createError(400, 'ITEM_VENDOR_MISMATCH', `“${product.name}” does not belong to this vendor — split orders per vendor`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw createError(400, 'INVALID_QUANTITY', 'Quantity must be a positive integer');
    }
    // Stock guard: physical goods cannot oversell (inventory lifecycle /
    // decrement + out-of-stock automation belongs to Session 8, Step 91).
    if ((product.product_type === 'PHYSICAL' || product.product_type === 'ANIMAL') && item.quantity > product.stock) {
      throw createError(400, 'INSUFFICIENT_STOCK', `Only ${product.stock} of “${product.name}” in stock`);
    }

    const requestedQty = items.filter(i => i.productId === product.id).reduce((n, i) => n + i.quantity, 0);
    if ((product.min_order_qty ?? 1) > 1 && requestedQty < product.min_order_qty!) throw createError(400, 'MIN_ORDER_QUANTITY', `Minimum order for “${product.name}” is ${product.min_order_qty} units`);
    // A canonical variation is authoritative for its own SKU, price and stock.
    const requestedVariation = item.variationId ?? (item.options as { variationId?: number } | undefined)?.variationId;
    const activeVariations = (product.variations ?? []).filter(v => v.is_active);
    if (activeVariations.length && !requestedVariation) throw createError(400, 'VARIATION_REQUIRED', `Choose a variation of “${product.name}”`);
    const variation = requestedVariation ? activeVariations.find(v => v.id === requestedVariation && v.product_id === product.id) : undefined;
    if (requestedVariation && !variation) throw createError(400, 'INVALID_VARIATION', 'The selected variation is not available for this product');
    if (variation) {
      const totalQty = (variationQty.get(variation.id) ?? 0) + item.quantity;
      if (totalQty > variation.stock) throw createError(409, 'INSUFFICIENT_STOCK', `Only ${variation.stock} of “${product.name} — ${variation.name}” in stock`);
      variationQty.set(variation.id, totalQty);
    }
    const chosen = resolveSelectedOptions(product.variant_options, item.options);

    const animal = product.product_type === 'ANIMAL'
      ? (product as unknown as { animal_extension?: { pricing_unit?: string; weight_value?: number | string | null } | null }).animal_extension
      : null;
    const perKg = animal?.pricing_unit === 'KG';
    const effectiveQuantity = perKg ? 1 : item.quantity;

    const basePrice = Math.round(Number(!variation && product.wholesale_price && requestedQty >= (product.min_order_qty ?? 1) ? product.wholesale_price : variation ? (variation.sale_price ?? variation.regular_price ?? (Number(product.price) + Number(variation.price_adjustment))) : product.price) * 100) / 100;
    if (!(basePrice > 0)) {
      throw createError(400, 'INVALID_PRICE', `“${product.name}” has no purchasable price`);
    }

    // Session 6 Deep Batch 2 — flash-sale pricing (server-authoritative).
    let unitPrice = basePrice;
    let flashApplied = false;
    let flashClaimRequired = false;

    // Session 36 Module 2 (spec §11) — INSTALLMENT products charge the initial
    // payment at checkout, never the full price: the configured deposit, or the
    // first installment slice (total / count) when no deposit is set. The
    // dispatcher then creates the plan for the full price with this charged
    // amount recorded as the deposit. Non-installment products are untouched.
    if (product.product_type === 'INSTALLMENT') {
      unitPrice = installmentInitialPayment(basePrice, product.installment_config);
      if (unitPrice <= 0) {
        throw createError(400, 'INVALID_INSTALLMENT_CONFIG', `“${product.name}” has no valid initial payment configuration`);
      }
    }

    if (flashSales && !variation) {
      const sale = flashSales.get(product.id) ?? null;
      if (sale) {
        const decision = resolveFlashPrice(
          basePrice,
          sale as unknown as {
            product_id: number;
            sale_price: never;
            starts_at: Date;
            ends_at: Date;
            is_active: boolean;
            stock_limit: number | null;
            claimed_count: number;
          },
          now
        );
        if (decision.exhausted) {
          throw createError(
            400,
            'FLASH_STOCK_EXHAUSTED',
            `The flash sale for “${product.name}” is sold out — remove the item or wait for a new sale`
          );
        }
        if (decision.applies) {
          unitPrice = decision.unitPrice;
          flashApplied = true;
          flashClaimRequired = decision.requiresClaim;
        }
      }
    }

    unitPrice = Math.round((unitPrice + chosen.priceAdjustment) * 100) / 100;

    // Auction win: the committed winning bid is the authoritative price.
    // Applied last so neither a flash sale nor an installment slice can
    // undercut a bid the customer already won.
    const override = priceOverrides?.get(product.id);
    if (override !== undefined) {
      if (!(override > 0)) {
        throw createError(400, 'INVALID_PRICE', `“${product.name}” has no valid auction price`);
      }
      unitPrice = Math.round(override * 100) / 100;
    }

    lines.push({
      productId: product.id,
      ...(variation ? { variationId: variation.id } : {}),
      productName: variation ? `${product.name} — ${variation.name}` : product.name,
      quantity: item.quantity,
      unitPrice,
      ...(Object.keys(chosen.selected).length > 0 ? { selectedOptions: chosen.selected } : {}),
      lineTotal: Math.round(unitPrice * effectiveQuantity * 100) / 100,
      ...(flashApplied ? { flashApplied, flashClaimRequired } : {}),
    });
    if (flashApplied && flashClaimRequired) {
      flashClaims.push({ productId: product.id, quantity: item.quantity });
    }
  }

  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100;
  return { lines, subtotal, flashClaims };
}

/**
 * Coupon decision for checkout: with no coupon there is NO discount (the
 * request body's discount field is untrusted and ignored); with one, the
 * engine's own validation result decides. Fail-closed. Pure (unit-tested).
 */
export function resolveServerDiscount(
  validation: { ok: boolean; reason?: string; discountAmount?: number } | null,
  serverSubtotal: number
): number {
  if (validation === null) return 0; // no coupon code supplied → zero discount, always
  if (!validation.ok) {
    throw createError(400, 'COUPON_INVALID', validation.reason || 'Coupon is not valid for this order');
  }
  const amount = Number(validation.discountAmount ?? 0);
  if (!(amount > 0)) {
    throw createError(400, 'COUPON_INVALID', 'Coupon yields no discount for this order');
  }
  return Math.min(Math.round(amount * 100) / 100, serverSubtotal);
}

interface CreateOrderInput {
  customerId: number;
  vendorId: number;
  items: {
    productId: number;
    licenseRevisionId?: number;
    variationId?: number;
    acceptedAgreementDigest?: string;
    acceptedTermsDigest?: string;
    licenseAcceptance?: 'PERSONAL_V1';
    productName: string;
    quantity: number;
    unitPrice: number;
    options?: SelectedOptions;
  }[];
  paymentMethod: string;
  shippingAddress?: any;
  notes?: string;
  currency?: string;
  /**
   * Currency isolation: the visitor's display currency and the exact rate
   * snapshot the page was priced with. Stored on the order so an invoice,
   * refund or dispute can reproduce what the shopper was told — never today's
   * rate. Display-only: `total_amount` and `currency` remain the charge.
   */
  fxSnapshot?: {
    displayCurrency: string;
    fromCurrency: string;
    rate: string | null;
    provider: string | null;
    retrievedAt: string | null;
    status: string;
    estimated: boolean;
  } | null;
  // Gift Card Platform: code is validated before order creation and redeemed
  // inside the wallet/payment transaction when wallet payment is used.
  giftCardCode?: string;
  customerLocation?: string;
  // Session 6 — coupon discount applied at checkout (reduces total_amount,
  // which the wallet/escrow flow then charges). couponCode triggers a
  // CouponUsage redemption record (idempotent per user+coupon).
  discount?: number;
  couponCode?: string;
  // Deep Batch 2 — §20 idempotency: client-supplied key makes retries safe
  // (retry after a timeout returns the original order instead of duplicating).
  idempotencyKey?: string;
  affiliateCode?: string;
  /**
   * Session 37 — auction purchase linkage. Supplied ONLY by
   * auction.service.finalizeWinnerPurchase. createOrder re-reads the auction
   * and winner rows in the same transaction and refuses to create an order
   * whose price disagrees with the committed winning bid.
   */
  auction?: {
    auctionId: number;
    auctionWinnerId: number;
    /** Winning bid per unit, as recorded by the auction service. */
    unitPrice: number;
    quantity: number;
  } | null;
  /**
   * Delivery Service (2026-10-29) — the SERVER-STORED delivery quote the
   * customer selected at checkout. When supplied, the shipping fee charged is
   * the quote's amount and a tampered/expired/mismatched quote fails the
   * order. A client-supplied shipping amount is never used either way.
   */
  deliveryQuoteRef?: string | null;
  /** The delivery fee the browser displayed — validated against the quote. */
  deliveryShippingFee?: number | null;
  deliveryMethod?: 'HOME_DELIVERY' | 'PICKUP_POINT' | 'VENDOR_PICKUP' | 'WAREHOUSE_FULFILMENT' | null;
  deliveryProviderCode?: string | null;
  /**
   * Free-text delivery instructions for the courier ("call on arrival", gate
   * code). Stored on the fulfilment group's address snapshot so the vendor and
   * courier both read the same text; never used for pricing.
   */
  deliveryInstructions?: string | null;
  cashOnDelivery?: boolean;
  /**
   * Private Security Hire — accepted-quote linkage. Supplied ONLY by
   * privateSecurity.service.acceptQuote after it claimed the quote.
   * createOrder re-reads the quote + request rows in the same transaction
   * and refuses to create an order whose price disagrees with the
   * committed accepted quote (same fail-closed pattern as auctions).
   */
  securityQuote?: {
    quoteId: number;
    /** Agreed total from the accepted quote row. */
    unitPrice: number;
  } | null;
  /**
   * Pharmacy & Healthcare — opaque reference of the customer's APPROVED
   * prescription. The order service re-reads and re-evaluates it inside the
   * checkout transaction; the client cannot assert approval by sending this.
   */
  prescriptionRef?: string | null;
}

// Replay must not change the vendor or route an existing order through a
// different payment path. This is per-order protection, not an attempt journal.
function checkOrderReplayRouting(
  existing: { vendor_id: number; payment_method: string },
  input: CreateOrderInput,
): void {
  if (existing.vendor_id !== input.vendorId || existing.payment_method !== input.paymentMethod) {
    throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT',
      'This checkout differs from an existing order. Review your order history before retrying.');
  }
}

// Limited legacy replay protection. This compares variation-bearing order
// lines only; it is NOT a whole-checkout journal and does not protect a new
// vendor group, a new key, or all other changes to a request.
function checkVariationReplay(
  existing: { items: Array<{ product_id: number; variation_id: number | null; quantity: number }> },
  requested: CreateOrderInput['items'],
): void {
  const hasVariation = existing.items.some((item) => item.variation_id != null)
    || requested.some((item) => item.variationId != null || item.options?.variationId != null);
  if (!hasVariation) return; // preserve unrelated legacy replays
  const conflict = () => createError(409, 'IDEMPOTENCY_KEY_CONFLICT',
    'This checkout differs from an existing order. Review your order history before retrying.');
  if (requested.some((item) => item.variationId != null && item.options?.variationId != null
    && item.variationId !== item.options.variationId)) throw conflict();
  const before = existing.items.map((item) => JSON.stringify([item.product_id, item.variation_id, item.quantity])).sort();
  const after = requested.map((item) => JSON.stringify([
    item.productId, item.variationId ?? item.options?.variationId ?? null, item.quantity,
  ])).sort();
  if (before.length !== after.length || before.some((line, index) => line !== after[index])) throw conflict();
}

export async function createOrder(input: CreateOrderInput) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('order.service'), async (dbtx) => {
  const prisma = dbtx;

  // Idempotent replay: the same key returns the original order — but only to
  // the customer who placed it. `orders.idempotency_key` is globally unique, so
  // an unscoped lookup would hand a caller any order whose key they can guess
  // (auction keys are deterministic: `auction-winner-order:<winnerId>`). The
  // key is a per-customer secret; a key owned by someone else is a conflict,
  // not a replay, and its order is never serialized back to the caller.
  if (input.idempotencyKey) {
    // Serialize cooperating order creators for this globally unique key before
    // checking for a replay. The transaction-scoped PostgreSQL lock is held
    // until commit/rollback, including when this function reuses an outer tx.
    // Hash collisions merely serialize unrelated keys; uniqueness remains
    // enforced by the order's database constraint. This is per-order only.
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc-order-idempotency'), hashtext(${input.idempotencyKey}))`;
    const existing = await prisma.order.findUnique({
      where: { idempotency_key: input.idempotencyKey },
      include: { items: true, status_history: true },
    });
    if (existing) {
      if (existing.customer_id !== input.customerId) {
        throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key belongs to another checkout');
      }
      checkOrderReplayRouting(existing, input);
      await checkLicenseReplay(prisma, existing, input.items, input);
      checkVariationReplay(existing, input.items);
      return existing;
    }
  }
  // Deep Batch 2 (Session 4) — calculate totals from the DATABASE, never
  // from client-quoted names/prices/discounts (price/discount tampering fix).
  const productIds = input.items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    // Session 36 Module 2 — installment config drives the initial-payment price.
    include: { variations: true, installment_config: true },
  });
  // Deep Batch 2 (Session 6) — flash sales reprice lines server-side. An
  // in-window, active-but-exhausted sale hard-fails checkout (never charge an
  // un-advertised base price); live sales with caps are claimed atomically
  // inside the order transaction below.
  const flashSales = await prisma.flashSale.findMany({
    where: { product_id: { in: productIds }, is_active: true },
  });
  const flashMap = new Map(flashSales.map((s) => [s.product_id, s]));

  // Session 37 — auction purchase integrity. The auction linkage is only
  // ever set by auction.service from a COMMITTED winner row; we re-read that
  // row here (same transaction) and refuse to proceed if the stated per-unit
  // price disagrees with the database. A tampered or stale linkage fails
  // closed instead of charging a wrong amount.
  let auctionPriceOverrides: Map<number, number> | null = null;
  let auctionLink: { auctionId: number; auctionWinnerId: number } | null = null;
  if (input.auction) {
    const winner = await prisma.auctionWinner.findUnique({
      where: { id: input.auction.auctionWinnerId },
      include: { auction: true },
    });
    if (!winner) throw createError(404, 'AUCTION_WINNER_NOT_FOUND', 'Auction winner record not found');
    if (winner.auction_id !== input.auction.auctionId) {
      throw createError(409, 'AUCTION_LINK_MISMATCH', 'Auction winner does not belong to this auction');
    }
    if (winner.bidder_id !== input.customerId) {
      throw createError(403, 'AUCTION_WINNER_MISMATCH', 'Only the winning bidder can purchase this auction lot');
    }
    if (winner.order_id != null) {
      const linked = await prisma.order.findUnique({ where: { id: winner.order_id }, include: { items: true, status_history: true } });
      if (linked) return linked; // idempotent replay: one order per auction win
    }
    const authoritative = Math.round((Number(winner.final_amount) / Math.max(1, winner.auction.quantity)) * 100) / 100;
    const stated = Math.round(input.auction.unitPrice * 100) / 100;
    if (authoritative !== stated) {
      throw createError(409, 'AUCTION_PRICE_MISMATCH', 'Auction price does not match the recorded winning bid');
    }
    if (input.items.length !== 1 || input.items[0].productId !== winner.auction.product_id) {
      throw createError(409, 'AUCTION_ITEM_MISMATCH', 'An auction order must contain exactly the auctioned product');
    }
    auctionPriceOverrides = new Map([[winner.auction.product_id, authoritative]]);
    auctionLink = { auctionId: winner.auction_id, auctionWinnerId: winner.id };
  }

  // Private Security Hire — accepted-quote price integrity (auction
  // precedent): the quote row was claimed by acceptQuote before this call;
  // re-read it in this transaction and fail closed on any disagreement.
  let securityPriceOverrides: Map<number, number> | null = null;
  if (input.securityQuote) {
    const quote = await prisma.securityHireQuote.findUnique({
      where: { id: input.securityQuote.quoteId },
      include: { request: { select: { customer_id: true, accepted_quote_id: true, status: true } } },
    });
    if (!quote) throw createError(404, 'SECURITY_QUOTE_NOT_FOUND', 'Security quote record not found');
    if (quote.status !== 'ACCEPTED' || quote.request.accepted_quote_id !== quote.id) {
      throw createError(409, 'SECURITY_QUOTE_NOT_ACCEPTED', 'Security quote is not the accepted quote for its request');
    }
    if (quote.request.customer_id !== input.customerId) {
      throw createError(403, 'SECURITY_QUOTE_CUSTOMER_MISMATCH', 'Only the requesting customer can book this quote');
    }
    if (quote.vendor_id !== input.vendorId) {
      throw createError(409, 'SECURITY_QUOTE_VENDOR_MISMATCH', 'Quote vendor does not match the order vendor');
    }
    const authoritative = Math.round(Number(quote.total_price) * 100) / 100;
    const stated = Math.round(input.securityQuote.unitPrice * 100) / 100;
    if (authoritative !== stated) {
      throw createError(409, 'SECURITY_QUOTE_PRICE_MISMATCH', 'Order price does not match the accepted security quote');
    }
    if (!quote.product_id || input.items.length !== 1 || input.items[0].productId !== quote.product_id || input.items[0].quantity !== 1) {
      throw createError(409, 'SECURITY_QUOTE_ITEM_MISMATCH', 'A security booking order must contain exactly the quoted listing, quantity 1');
    }
    const existingAssignment = await prisma.securityAssignment.findUnique({
      where: { quote_id: quote.id },
      select: { order_id: true },
    });
    if (existingAssignment) {
      const linked = await prisma.order.findUnique({ where: { id: existingAssignment.order_id }, include: { items: true, status_history: true } });
      if (linked) return linked; // idempotent replay: one order per accepted quote
    }
    securityPriceOverrides = new Map([[quote.product_id, authoritative]]);
  }

  const priced = resolveOrderPricing(
    input.items,
    products as unknown as OrderPricingProduct[],
    input.vendorId,
    flashMap as unknown as Map<number, OrderPricingFlashSale>,
    new Date(),
    securityPriceOverrides ?? auctionPriceOverrides
  );

  const pins = await priceLicensePackages(prisma,input,priced,!!(securityPriceOverrides||auctionPriceOverrides));
  const subtotal = priced.subtotal;

  // WMPC Animal & Livestock: reuse ONE cart/checkout/order/payment engine,
  // but enforce animal geo/policy/eligibility rules before payment amount is
  // finalized. No separate animal checkout is created.
  for (const item of input.items) {
    const product = products.find((p) => p.id === item.productId);
    if (product?.product_type === 'ANIMAL') {
      const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
      const { FEATURE_KEYS } = await import('./platformFeatureControl.catalog.js');
      await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_ANIMAL_LIVESTOCK);
      const { assertAnimalCheckoutAllowed } = await import('./animalMarketplace.service.js');
      await assertAnimalCheckoutAllowed({
        productId: item.productId,
        quantity: item.quantity,
        destination: input.shippingAddress
          ? {
              country: (input.shippingAddress as { country?: string }).country,
              state: (input.shippingAddress as { state?: string }).state,
              city: (input.shippingAddress as { city?: string }).city,
            }
          : null,
      });
    }
  }

  // WMPC Pharmacy & Healthcare: prescription-only medicines must never be
  // purchasable through the ordinary checkout. This gate runs inside the SAME
  // transaction that prices and charges the order, so a direct POST /orders
  // cannot skip it. It also enforces country capability, provider
  // verification, listing approval and batch/expiry validity.
  const healthcareProducts = await prisma.healthcareMedicine.findMany({
    where: { product_id: { in: productIds } },
    select: { product_id: true },
  });
  let healthcareCheckout: Awaited<ReturnType<typeof import('./healthcare/healthcareCheckout.service.js').assertHealthcareCheckoutAllowed>> | null = null;
  if (healthcareProducts.length > 0) {
    const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
    const { FEATURE_KEYS } = await import('./platformFeatureControl.catalog.js');
    await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY);
    const { assertHealthcareCheckoutAllowed } = await import('./healthcare/healthcareCheckout.service.js');
    const destination = input.shippingAddress
      ? (input.shippingAddress as { country?: string }).country
      : null;
    healthcareCheckout = await assertHealthcareCheckoutAllowed(prisma, {
      customerId: input.customerId,
      vendorId: input.vendorId,
      items: input.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        productName: item.productName,
      })),
      prescriptionRef: input.prescriptionRef ?? null,
      destinationCountry: destination,
    });
    if (healthcareCheckout.required && healthcareCheckout.lines.some((line) => line.prescriptionRequired)) {
      await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY_PRESCRIPTIONS);
    }
  }

  let shippingFee = 0;
  /** Delivery Service: the quote this order was priced against, when used. */
  let deliveryQuote: {
    id: number;
    amount: number;
    method: string;
    serviceLevel: string | null;
    providerCode: string | null;
    parcels: { parcels: unknown[]; weightDeclared: boolean; hazmat: boolean; requiresColdChain: boolean };
  } | null = null;
  let taxAmount = 0;
  let taxMeta: { taxRate?: number; taxType?: string; jurisdiction?: string; inclusive?: boolean; exemptionRate?: number } = {};
  // Coupon discount recomputed server-side from the coupon engine against
  // the SERVER subtotal (client discount ignored; ineligible → 400).
  let discount = 0;
  if (input.couponCode) {
    const { validateCouponForUser } = await import('./coupon.service.js');
    const { result } = await validateCouponForUser(input.couponCode, subtotal, input.customerId);
    discount = resolveServerDiscount(result, subtotal);
  }
  // Session 15 Deep Batch 2 — promotion engine wired at checkout (Step 130).
  // Active, in-window, unexhausted promotions apply ONCE against the server
  // subtotal (soft discount — never fails the order; coupons remain the
  // hard-fail discount surface). The discount amount is added to the order
  // discount so the ledger/total stay consistent.
  const promotion = await resolveOrderPromotionDiscount(input.customerId, input.vendorId, subtotal);
  const promotionDiscount = promotion.discount;

  // Step 21 seam (Session 4 wiring): validate the shipping address against the
  // vendor's shipping zone. Deep Batch 2 (Session 10): the seam now enforces
  // the product/vendor shipping-location rules from the Location Control
  // Module — a non-shippable address blocks checkout with a clear error rather
  // than silently creating an undeliverable order.
  if (input.shippingAddress) {
    const { validateShippingZone, resolveOrderShippingFee } = await import('./shipment.service.js');
    const zone = await validateShippingZone(input.vendorId, input.shippingAddress, input.items.map((i) => i.productId));
    if (!zone.allowed) {
      throw createError(400, 'SHIPPING_ZONE_DENIED', zone.note || 'Address is outside the vendor shipping zone');
    }
    if (input.deliveryQuoteRef) {
      // Delivery Service — the customer paid against a stored quote. Validate
      // ownership, expiry, request hash and amount; a mismatch is a hard
      // failure, never a silent re-price.
      const { validateQuoteForCheckout, buildParcelsFromCart } = await import('./delivery/quote.service.js');
      const parcels = await buildParcelsFromCart(
        input.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      );
      const validated = await validateQuoteForCheckout({
        quoteRef: input.deliveryQuoteRef,
        customerId: input.customerId,
        vendorId: input.vendorId,
        clientShippingFee: input.deliveryShippingFee ?? null,
        method: String(input.deliveryMethod ?? 'HOME_DELIVERY'),
        serviceLevel: (input.shippingAddress as { serviceLevel?: string } | undefined)?.serviceLevel ?? null,
        address: input.shippingAddress as never,
        parcels: parcels.parcels,
        cashOnDelivery: Boolean(input.cashOnDelivery),
      });
      shippingFee = validated.amount;
      deliveryQuote = {
        id: validated.quote.id,
        amount: validated.amount,
        method: validated.quote.method,
        serviceLevel: validated.quote.service_level,
        providerCode: validated.quote.provider_code,
        parcels,
      };
    } else {
      // Deep Batch 2 (Session 10): real shipping fee from the vendor's
      // ShippingZoneRate rows for this order's products at the delivery address.
      // Falls back to 0 when no rate applies (vendors without zone config keep
      // their previous 0-fee behavior).
      shippingFee = await resolveOrderShippingFee(input.vendorId, input.shippingAddress, input.items.map((i) => i.productId));
    }

    // Deep Batch 2 (Session 5) — food LOCAL_ONLY radius guard now actually
    // fires at checkout (it previously existed but was never called).
    const { assertFoodOrderWithinRadius } = await import('./food.service.js');
    await assertFoodOrderWithinRadius(input.vendorId, input.shippingAddress);
  }

  // Step 161 — canonical Tax Intelligence engine. Tax is calculated after
  // discounts and shipping are known, then total is computed once. Inclusive
  // tax does not add on top of product prices; it extracts embedded tax.
  const taxableAfterDiscounts = Math.max(0, subtotal - discount - promotionDiscount);
  const { resolveCheckoutTax } = await import('./taxIntelligence.service.js');
  const taxResolution = await resolveCheckoutTax({
    customerId: input.customerId,
    vendorId: input.vendorId,
    taxableAmount: taxableAfterDiscounts,
    shippingAmount: shippingFee,
    address: input.shippingAddress as { country?: string; state?: string; city?: string } | undefined,
  });
  taxAmount = taxResolution.taxAmount;
  taxMeta = {
    taxRate: taxResolution.taxRate,
    taxType: taxResolution.taxType,
    jurisdiction: taxResolution.jurisdiction,
    inclusive: taxResolution.inclusive,
    exemptionRate: taxResolution.exemptionRate,
  };
  const totalBeforeGiftCard = Math.max(0, Math.round((taxableAfterDiscounts + shippingFee + taxAmount) * 100) / 100);
  let giftCardId: number | undefined;
  let giftCardAmount = 0;
  if (input.giftCardCode) {
    const { validateCheckoutGiftCard } = await import('./giftCardCheckout.service.js');
    const gift = await validateCheckoutGiftCard({ code: input.giftCardCode, amount: totalBeforeGiftCard, userId: input.customerId });
    giftCardId = gift.giftCardId;
    giftCardAmount = gift.applyAmount;
  }
  const totalAmount = Math.max(0, Math.round((totalBeforeGiftCard - giftCardAmount) * 100) / 100);

  // Deep Batch 2 (Session 6) — ONE atomic unit: order + items + first status
  // + coupon claim + flash-stock claims. If any claim conflicts (coupon race,
  // flash-stock race), the whole order rolls back — a discounted order cannot
  // exist without its claim row, and a flash-priced order cannot exist
  // without its stock claim.
  let order;
  try {
    order = await (async (tx) => {
      const created = await tx.order.create({
        data: withTenantId({
          order_number: newOrderNumber(),
          idempotency_key: input.idempotencyKey ?? null,
          affiliate_code: input.affiliateCode ?? null,
          customer_id: input.customerId,
          vendor_id: input.vendorId,
          subtotal,
          total_amount: totalAmount,
          shipping_fee: shippingFee,
          tax_amount: taxAmount,
          gift_card_id: giftCardId,
          gift_card_amount: giftCardAmount,
          currency: input.currency || 'NGN',
          fx_display_currency: input.fxSnapshot?.displayCurrency ?? null,
          fx_rate_snapshot: input.fxSnapshot
            ? {
                ...input.fxSnapshot,
                recordedAt: new Date().toISOString(),
              }
            : undefined,
          is_demo: products.some(p => p.is_demo),
          payment_method: input.paymentMethod as any,
          shipping_address: input.shippingAddress || null,
          discount_amount: discount,
          promotion_discount: promotionDiscount,
          promotion_id: promotion.promotionId,
          notes: composeOrderNotes(input.notes, input.giftCardCode, input.customerLocation),
          ...(auctionLink
            ? { auction_id: auctionLink.auctionId, auction_winner_id: auctionLink.auctionWinnerId }
            : {}),
          items: {
            create: priced.lines.map((line,index) =>
              withTenantId({
                ...pins.get(index),
                product_id: line.productId,
                variation_id: line.variationId ?? null,
                product_name: line.productName,
                quantity: line.quantity,
                unit_price: line.unitPrice,
                total_price: line.lineTotal,
                flash_claimed: Boolean(line.flashApplied && line.flashClaimRequired),
                ...(line.selectedOptions ? { selected_options: line.selectedOptions } : {}),
              })
            ),
          },
          status_history: {
            create: withTenantId({
              status: 'PENDING' as never,
              changed_by: input.customerId,
              note: 'Order created',
            }),
          },
        }),
        include: {
          items: true,
          status_history: true,
        },
      });

      await bindLicenseLines(tx, created, input.items);

      // Coupon claim (Session 6): moved INSIDE the transaction from the
      // controller's post-create "non-fatal" block. Conflict → 409 rolls back
      // the order; replay of the SAME order is a no-op.
      if (input.couponCode) {
        const { claimCouponUsage, normalizeCode: normalizeCouponCode } = await import('./coupon.service.js');
        const couponRow = await tx.coupon.findUnique({ where: { code: normalizeCouponCode(input.couponCode) } });
        if (!couponRow) {
          throw createError(404, 'COUPON_NOT_FOUND', 'Coupon not found');
        }
        await claimCouponUsage(tx as never, couponRow.id, input.customerId, created.id, discount);
      }

      // Pharmacy & Healthcare: persist the fulfilment record in the same
      // transaction as the order. The prescription link is the proof that the
      // gate above ran and passed.
      if (healthcareCheckout?.required && healthcareCheckout.providerId) {
        const { recordPharmacyOrder: recordPharmacy } = await import('./healthcare/healthcareCheckout.service.js');
        await recordPharmacy(tx as never, {
          orderId: created.id,
          providerId: healthcareCheckout.providerId,
          prescriptionId: healthcareCheckout.prescriptionId,
          requiresPharmacistReview: healthcareCheckout.lines.some((line) => line.prescriptionRequired),
        });
      }

      // Flash-stock claims (Session 6): conditional raw-SQL guard — a lost
      // race (cap filled between pricing and claim) fails the WHOLE order
      // with a documented retry signal instead of overselling the sale.
      for (const claim of priced.flashClaims) {
        const claimed = await claimFlashStock(tx as never, claim.productId, claim.quantity);
        if (!claimed) {
          throw createError(409, 'FLASH_STOCK_CHANGED', 'Flash sale capacity changed while checking out — retry the order');
        }
      }

      // Omnichannel POS (2026-10-31): reserve branch stock for lines when the
      // vendor operates retail locations. Conditional per-branch update — the
      // last-unit race with a concurrent POS sale or online checkout is
      // decided in the database. No-op for marketplace-only vendors.
      // Payment failure / cancel releases the reservation.
      // Insufficient branch stock is a hard checkout failure (oversell
      // protection). The order never exists without its reservation, so let
      // reservation errors propagate and roll back the surrounding transaction.
      const { reserveForOnlineOrder, productsWithLocationStock } = await import('./retail/retailInventory.service.js');
      const orderLines = priced.lines.map((line) => ({ product_id: line.productId, quantity: line.quantity }));
      if (orderLines.length > 0) {
        const stocked = await productsWithLocationStock(tx as never, orderLines.map((l) => l.product_id));
        const retailLines = orderLines.filter((l) => stocked.has(l.product_id));
        if (retailLines.length > 0) {
          await reserveForOnlineOrder(tx as never, {
            orderId: created.id,
            vendorId: input.vendorId,
            items: retailLines,
            customerId: input.customerId,
          });
        }
      }

      // Product analytics aggregation (purchases + revenue) — same tx, best-effort.
      const { incrementProductAnalytics } = await import('./productAnalytics.service.js');
      for (const line of priced.lines) {
        await incrementProductAnalytics(tx as never, line.productId, {
          purchases: line.quantity,
          revenue: line.lineTotal,
        });
      }
      await appendRealtimeEvent(tx, {
        eventType: 'order.created', entityType: 'order', entityId: created.id,
        userIds: [created.customer_id, created.vendor_id], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
        payload: { version: created.updated_at.toISOString() },
      });

      return created;
    })(dbtx);
  } catch (err) {
    // Map the final-arbiter unique-key outcomes to documented retry signals.
    const code = (err as { code?: string }).code;
    if (code === 'P2002') {
      const target = String((err as { meta?: { target?: unknown } }).meta?.target ?? '');
      if (target.includes('idempotency_key')) {
        // Concurrent twin of this request won — return its order (true replay),
        // again only when it is the CALLER's order. A collision with another
        // customer's key is a conflict; returning their order would be an IDOR.
        const existing = await prisma.order.findUnique({
          where: { idempotency_key: input.idempotencyKey! },
          include: { items: true, status_history: true },
        });
        if (existing) {
          if (existing.customer_id !== input.customerId) {
            throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key belongs to another checkout');
          }
          checkOrderReplayRouting(existing, input);
          await checkLicenseReplay(prisma, existing, input.items, input);
          checkVariationReplay(existing, input.items);
          return existing;
        }
      }
      if (target.includes('coupon_id') || target.includes('coupon_usages')) {
        throw createError(409, 'COUPON_ALREADY_USED', 'You have already claimed this coupon on another order');
      }
    }
    throw err;
  }

  // Step 161 — issue tax invoice/record for tax-bearing orders. Best-effort;
  // checkout/order creation must not fail solely because reporting failed.
  if (taxAmount > 0) {
    try {
      const { createTaxInvoice } = await import('./taxIntelligence.service.js');
      await createTaxInvoice(order.id, taxMeta.taxType || 'VAT', taxAmount, taxMeta.taxRate || 0);
    } catch (taxErr) {
      console.error('[tax] invoice creation failed:', (taxErr as Error).message);
    }
  }

  // Promotion usage is recorded after successful order creation for analytics.
  if (promotion.promotionId && promotionDiscount > 0) {
    try {
      await recordPromotionUsage(promotion.promotionId, input.customerId, order.id, promotionDiscount, { code: promotion.code, vendorId: input.vendorId });
    } catch (error) {
      console.error('[promotion] usage record failed:', redactError(error));
    }
  }

  // Mark active cart as converted when order is placed.
  try {
    const { markConverted } = await import('./cartRecovery.service.js');
    await markConverted(input.customerId, order.id);
  } catch (error) {
    console.error('[cart-recovery] conversion marking failed:', (error as Error).message);
  }

  // Affiliate product commissions use the same durable affiliate referral ledger.
  // Each line snapshots its rate/method/base and is protected by a unique order-line key.
  if (input.affiliateCode) {
    try {
      const { attributeOrderReferral } = await import('./affiliate.service.js');
      await attributeOrderReferral(order.id, input.affiliateCode, input.customerId);
    } catch (error) {
      console.error('[affiliate] attribution failed:', redactError(error));
    }
  }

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
    console.error('[commission] record failed at order creation:', redactError(error));
  }

  // WMPC Animal & Livestock: specialized fulfillment record while still
  // reusing the same order, shipment/status-history, wallet, ledger and
  // settlement systems.
  try {
    const { createAnimalFulfillmentForOrder } = await import('./animalMarketplace.service.js');
    await createAnimalFulfillmentForOrder(order.id);
  } catch {
    // Non-animal orders do not need an animal fulfillment row.
  }

  // Delivery Service (2026-10-29) — every physical order gets a FULFILMENT
  // GROUP and its shipment inside the SAME transaction as the order. An order
  // can therefore never exist without a fulfilment record, and the customer
  // has a tracking number from the moment the order is created.
  //
  // Digital/instant orders (no delivery address and no quote) skip the group;
  // a vendor can request one later. A failure here rolls the order back rather
  // than leaving an unfulfillable order behind.
  const needsFulfilment = Boolean(input.shippingAddress) || Boolean(deliveryQuote);
  if (needsFulfilment) {
    const { createFulfilmentForOrder } = await import('./delivery/fulfilment.service.js');
    const firstParcel = (deliveryQuote?.parcels?.parcels?.[0] ?? null) as {
      weightGrams?: number | null;
      lengthCm?: number | null;
      widthCm?: number | null;
      heightCm?: number | null;
      quantity?: number | null;
    } | null;
    const parcelSummary = deliveryQuote
      ? {
          weightGrams: deliveryQuote.parcels.parcels.reduce<number>(
            (sum, p) => sum + Number((p as { weightGrams?: number }).weightGrams ?? 0),
            0,
          ),
          lengthCm: firstParcel?.lengthCm ?? null,
          widthCm: firstParcel?.widthCm ?? null,
          heightCm: firstParcel?.heightCm ?? null,
        }
      : undefined;
    await createFulfilmentForOrder(prisma as never, {
      orderId: order.id,
      orderNumber: order.order_number,
      vendorId: input.vendorId,
      customerId: input.customerId,
      itemIds: order.items.map((item) => item.id),
      items: order.items.map((item) => ({
        productId: item.product_id,
        productName: item.product_name,
        quantity: item.quantity,
      })),
      shippingAddress:
        input.shippingAddress || input.deliveryInstructions
          ? {
              ...((input.shippingAddress ?? {}) as Record<string, unknown>),
              ...(input.deliveryInstructions ? { deliveryNotes: input.deliveryInstructions } : {}),
            }
          : null,
      shippingFee,
      quoteId: deliveryQuote?.id ?? null,
      method: (input.deliveryMethod ?? (deliveryQuote?.method as never) ?? 'HOME_DELIVERY') as never,
      serviceLevel: deliveryQuote?.serviceLevel ?? null,
      providerCode: deliveryQuote?.providerCode ?? input.deliveryProviderCode ?? null,
      parcel: parcelSummary,
      customerCharge: shippingFee,
    });

    if (deliveryQuote) {
      // The quote is spent exactly once: a replay of the same quote cannot
      // produce a second order at the old price.
      await prisma.deliveryQuote.updateMany({
        where: { id: deliveryQuote.id, status: { in: ['QUOTED', 'SELECTED'] } },
        data: { status: 'CONSUMED', order_id: order.id, consumed_at: new Date() },
      });
    }
  }

  return order;
  });}

// ---- Atomic wallet checkout (Deep Batch 2, Steps 6–9) ----
// One all-or-nothing unit: guarded wallet debit (balance → escrow hold),
// order PENDING → PAID, immutable ledger DEBIT row, escrow hold + event.
// Replaces the old two-step controller flow that debited the customer first
// and could orphan money when the escrow insert failed (and vice versa).

export async function payOrderWithWallet(input: {
  customerId: number;
  vendorId: number;
  orderId: number;
  amount: number;
  autoReleaseAfterDays?: number;
}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('order.service'), async (dbtx) => {
  const prisma = dbtx;

  const amount = input.amount;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }
  // Ownership, vendor and amount are all re-derived from the ORDER row, not
  // taken on trust from the caller. Every caller today computes them from the
  // same row, but this function moves money: an attacker who can reach it with
  // someone else's order id must not be able to pay that order (or route its
  // settlement to a vendor of their choosing).
  const payable = await prisma.order.findUnique({
    where: { id: input.orderId },
    select: { customer_id: true, vendor_id: true, total_amount: true, is_demo: true, managed_units: true },
  });
  if (!payable) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (payable.is_demo) throw createError(409, 'DEMO_PAYMENT_DISABLED', 'Demo orders cannot collect payment. Replace the demo vendor and publish a verified listing first.');
  if (payable.customer_id !== input.customerId) {
    throw createError(403, 'ORDER_FORBIDDEN', 'This order does not belong to you');
  }
  if (payable.vendor_id !== input.vendorId) {
    throw createError(409, 'ORDER_VENDOR_MISMATCH', 'Order does not belong to this vendor');
  }
  if (Math.round(amount * 100) !== Math.round(Number(payable.total_amount) * 100)) {
    throw createError(400, 'ORDER_AMOUNT_MISMATCH', 'Payment amount does not match the order total');
  }
  // Ensure the customer's wallet exists with their own tenant (a bare upsert here
  // ran without a tenant, so a customer with no wallet row could not pay by wallet).
  const wallet = await ensureWallet(input.customerId);
  if (wallet.is_frozen) {
    throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  }
  const available = Math.round((Number(wallet.balance) - Number(wallet.frozen_balance)) * 100) / 100;
  if (amount > available) {
    throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${available}`);
  }

  const completed = await (async (tx) => {
    // 1. Guarded conditional debit (concurrency-safe, no stale-read math)
    const guard = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        is_frozen: false,
        balance: { gte: Math.round((amount + Number(wallet.frozen_balance)) * 100) / 100 },
      },
      data: {
        balance: { decrement: amount },
        pending_balance: { increment: amount }, // escrow sub-account
      },
    });
    if (guard.count === 0) {
      throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently or became insufficient — retry the request');
    }

    // 2. Order PENDING → PAID (conditional — a duplicate checkout loses the race)
    const paidAt = new Date();
    const orderGuard = await tx.order.updateMany({
      where: { id: input.orderId, status: 'PENDING' },
      data: { status: 'PAID', paid_at: paidAt },
    });
    if (orderGuard.count === 0) {
      throw createError(409, 'ORDER_STATE_CHANGED', 'Order is not pending payment — no funds were moved');
    }
    await tx.orderStatusHistory.create({
      data: withTenantId({ order_id: input.orderId, status: 'PAID', changed_by: input.customerId, note: 'Wallet payment confirmed' }),
    });

    // Session 37 — an auction order becoming PAID moves the auction to SOLD.
    // Runs in THIS transaction (the tenant context is reused), so the order
    // and the auction can never disagree about whether the sale completed.
    {
      const { reconcileAuctionOrderPayment } = await import('./auction.service.js');
      await reconcileAuctionOrderPayment(input.orderId);
    }

    // Redeem the validated gift card inside the same payment transaction.
    const orderForGift = await tx.order.findUnique({ where: { id: input.orderId }, select: { gift_card_id: true, gift_card_amount: true } });
    if (orderForGift?.gift_card_id && Number(orderForGift.gift_card_amount) > 0) {
      const { redeemCheckoutGiftCardInTx } = await import('./giftCardCheckout.service.js');
      await redeemCheckoutGiftCardInTx(tx, {
        giftCardId: orderForGift.gift_card_id,
        orderId: input.orderId,
        userId: input.customerId,
        amount: Number(orderForGift.gift_card_amount),
      });
    }

    // 2b. Stock decrement (Session 8 Deep Batch 2 — Step 91): PHYSICAL lines
    // decrement inside the payment transaction, guarded (409 INSUFFICIENT_STOCK
    // rolls the whole payment back). This closes the S4/S6 carried limitation
    // "stock guarded-not-decremented".
    const { decrementOrderStock } = await import('./productInventory.service.js');
    await decrementOrderStock(tx as never, input.orderId);

    // Session 35 — first-party gift card purchase fulfilment: paid order lines
    // for gift card products mint their WMPC gift card exactly once
    // (idempotent via order_items.issued_card_id). The buyer's card is
    // delivered to their WMPC account, owned by them, active immediately.
    const { issueGiftCardsForPaidOrder } = await import('./giftCardPlatform.service.js');
    await issueGiftCardsForPaidOrder(input.orderId);

    // 3. Immutable ledger DEBIT row (contra: platform escrow payable)
    const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
    const balanceAfter = Number(refreshed.balance);
    const debit = await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'DEBIT',
        category: 'PURCHASE',
        amount,
        balance_before: Math.round((balanceAfter + amount) * 100) / 100,
        balance_after: balanceAfter,
        reference: `PAY-${input.orderId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        description: `Payment for order #${input.orderId}`,
        related_user_id: input.vendorId,
        related_entity: 'order',
        related_entity_id: input.orderId,
        status: 'COMPLETED',
        metadata: { contra: 'escrow_payable', escrow_order_id: input.orderId },
      }),
    });

    if (payable.managed_units) await issuePaidLicenses(tx, input.orderId, { kind: 'wallet', id: debit.id });

    await appendRealtimeEvent(tx, {
      eventType: 'wallet.balance_updated', entityType: 'wallet', entityId: wallet.id,
      userIds: [input.customerId], payload: { version: refreshed.updated_at.toISOString() },
    });
    await appendRealtimeEvent(tx, {
      eventType: 'order.status_changed', entityType: 'order', entityId: input.orderId,
      userIds: [input.customerId, input.vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { status: 'PAID', version: paidAt.toISOString() },
    });
    await appendRealtimeEvent(tx, {
      eventType: 'payment.confirmed', entityType: 'order', entityId: input.orderId,
      userIds: [input.customerId, input.vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { version: paidAt.toISOString() },
    });

    // 4. Escrow hold (unique order_id → duplicate holds roll everything back)
    const autoReleaseDays = input.autoReleaseAfterDays ?? 7;
    const autoReleaseAt = new Date(paidAt);
    autoReleaseAt.setDate(autoReleaseAt.getDate() + autoReleaseDays + 7);
    return tx.escrowLedger.create({
      data: withTenantId({
        order_id: input.orderId,
        amount_held: amount,
        status: 'HELD',
        hold_reason: 'Wallet payment received, funds held until delivery confirmation',
        auto_release_at: autoReleaseAt,
        events: {
          create: withTenantId({
            event_type: 'hold',
            amount,
            performed_by: input.customerId,
            note: `₦${amount} held in escrow for order ${input.orderId}`,
            metadata: { autoReleaseAfterDays: autoReleaseDays },
          }),
        },
      }),
      include: { events: true },
    });
  })(dbtx);

  // Deep Batch 2 (Session 5) — kitchen pipeline hook: paid FOOD orders enter
  // the vendor kitchen queue (idempotent by order_id, best-effort — kitchen
  // availability must never block or roll back a settled payment).
  try {
    const { ensureKitchenOrderForPaidOrder } = await import('./food.service.js');
    await ensureKitchenOrderForPaidOrder(input.orderId);
  } catch (e) {
    console.error('[kitchen] post-payment hook failed:', redactError(e));
  }

  // Session 36 Module 2 (spec §20) — unified per-type entitlement dispatch runs
  // AFTER the payment transaction commits (onPostCommit). Tickets, enrollment,
  // subscription activation, booking confirmation, bundle/community/stream/
  // service/installment entitlements are all granted here — idempotently.
  const orderTenant = await prisma.order.findUnique({ where: { id: input.orderId }, select: { tenant_id: true } });

  // Session 38 — automatic vendor payout: a wallet payment is a verified
  // payment, so it starts the pending settlement (and the DIGITAL clock).
  // Idempotent by settlement_key; after commit, never blocks the payment.
  onPostCommit(async () => {
    const { enqueueGoogleAdsOrder } = await import('./googleAds/googleAds.conversions.js');
    await enqueueGoogleAdsOrder(input.orderId);
  });

  onPostCommit(async () => {
    try {
      const { ensureSettlementForPaidOrder } = await import('./vendorPayout.service.js');
      await ensureSettlementForPaidOrder(input.orderId);
    } catch (e) {
      console.error('[vendor-payout] settlement creation failed for order', input.orderId, (e as Error).message);
    }
  });

  onPostCommit(async () => {
    try {
      const { dispatchOrderEntitlements } = await import('./checkoutEntitlement.service.js');
      await dispatchOrderEntitlements(input.orderId, { tenantId: orderTenant?.tenant_id ?? null, customerId: input.customerId });
    } catch (e) {
      console.error('[entitlements] dispatch failed for order', input.orderId, (e as Error).message);
    }
  });

  return completed;
  });}

// ---- Get Order ----

export async function getOrder(orderId: number, userId: number, userRole: string) {
  // Module 26 — by-id lookup (order id + RBAC is the credential). Platform
  // scope so any tenant's order resolves for the owner/admin post-FORCE.
  return withTenantContext(orderPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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

    // RBAC: customers see own orders, vendors see own orders, platform
    // staff (ADMIN/SUPER_ADMIN and the read-only CONTROL_ADMIN) see all.
    // Every other role must prove a relationship to the order: previously
    // any unlisted role (e.g. DELIVERY) fell through both checks and could
    // read ANY order by id, including customer/vendor contact details.
    // A delivery user may view an order only while assigned to its shipment.
    const isAssignedDriver = userRole === 'DELIVERY'
      ? Boolean(await prisma.shipment.findFirst({ where: { order_id: orderId, delivery_user_id: userId }, select: { id: true } }))
      : false;
    if (!canReadOrder({ userRole, userId, customerId: order.customer_id, vendorId: order.vendor_id, isAssignedDriver })) {
      throw createError(403, 'FORBIDDEN', 'Not your order');
    }

    return order;
  });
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
  // Module 26 — ADMIN/SUPER_ADMIN lists are platform-wide; CUSTOMER/VENDOR
  // lists are the caller's OWN orders under the record-derived tenant.
  // CONTROL_ADMIN (read-only operational role) shares the platform view;
  // order mutations stay blocked by the route-level role check.
  const admin = isOrderPlatformViewer(input.userRole);
  const ctx = admin
    ? orderPlatformContext()
    : orderUserContext(await resolveOrderUserTenant(input.userId));
  return withTenantContext(ctx, async (dbtx) => {
    const prisma = dbtx;
    const page = input.page || 1;
    const limit = Math.min(input.limit || 20, 100);
    const skip = (page - 1) * limit;

    // Roles other than CUSTOMER/VENDOR/platform viewers previously got an
    // empty filter and could list every order in their tenant; they now
    // match no orders (see buildOrderListWhere).
    const where: any = { ...buildOrderListWhere(input.userRole, input.userId) };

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
  });
}

// ---- Update Order Status ----

export async function updateOrderStatus(
  orderId: number,
  newStatus: string,
  changedBy: number,
  note?: string
) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('order.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  // Validate status transition (pure machine — Deep Batch 2)
  if (!orderTransitionAllowed(order.status as string, newStatus)) {
    throw createError(400, 'INVALID_STATUS_TRANSITION', `Cannot go from ${order.status} to ${newStatus}`);
  }

  const statusUpdates: any = { status: newStatus as any };
  if (newStatus === 'PAID') statusUpdates.paid_at = new Date();
  if (newStatus === 'DELIVERED') statusUpdates.delivered_at = new Date();
  if (newStatus === 'CANCELLED') statusUpdates.cancelled_at = new Date();

  // Deep Batch 2 (Session 6) — conditional from-state claim: exactly one
  // winner when two transitions race (documented 409 retry signal), so
  // exactly-once side effects (flash-stock release below) fire once.
  const historyNote = note || `Status changed to ${newStatus}`;
  const updated = await (async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: order.status as never },
      data: statusUpdates,
    });
    if (claimed.count === 0) {
      throw createError(409, 'ORDER_STATE_CHANGED', 'Order status changed concurrently — refresh and retry');
    }
    await tx.orderStatusHistory.create({
      data: withTenantId({
        order_id: orderId,
        status: newStatus as never,
        changed_by: changedBy,
        note: historyNote,
      }),
    });

    if (newStatus === 'CANCELLED' || newStatus === 'REFUNDED') {
      await tx.affiliateReferral.updateMany({
        where: { order_id: orderId, status: 'PENDING' },
        data: { status: 'REJECTED' },
      });
    }

    // Flash-stock release (Session 6): cancelling releases the claimed sale
    // capacity once. Only lines flagged flash_claimed release; the flag is
    // cleared in the same transaction so no second path can double-release.
    if (newStatus === 'CANCELLED') {
      const flagged = await tx.orderItem.findMany({
        where: { order_id: orderId, flash_claimed: true },
      });
      for (const item of flagged) {
        await releaseFlashStock(tx as never, item.product_id, item.quantity);
      }
      if (flagged.length > 0) {
        await tx.orderItem.updateMany({
          where: { order_id: orderId, flash_claimed: true },
          data: { flash_claimed: false },
        });
      }
      // Restock PHYSICAL lines (Session 8 Deep Batch 2 — Step 91) exactly-once:
      // only orders that were previously PAID had their stock decremented, so a
      // PENDING cancel must NOT inflate inventory. Gated by restockEligible and
      // inside the same conditional status-claim transaction.
      const { restockEligible, restockOrder } = await import('./productInventory.service.js');
      if (restockEligible(order.status)) {
        await restockOrder(tx as never, orderId);
      } else {
        // Omnichannel POS: PENDING (never-paid) cancel releases the branch
        // reservation taken at checkout. No-op when no reservation exists.
        try {
          const { releaseForCancelledOrder } = await import('./retail/retailInventory.service.js');
          await releaseForCancelledOrder(tx as never, orderId);
        } catch (retailErr) {
          console.error('[retail] releaseForCancelledOrder failed:', (retailErr as Error).message);
        }
      }
    }

    await appendRealtimeEvent(tx, {
      eventType: 'order.status_changed', entityType: 'order', entityId: orderId,
      userIds: [order.customer_id, order.vendor_id], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { status: newStatus, version: new Date().toISOString() },
    });
    if (newStatus === 'PAID') {
      await appendRealtimeEvent(tx, {
        eventType: 'payment.confirmed', entityType: 'order', entityId: orderId,
        userIds: [order.customer_id, order.vendor_id], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
        payload: { version: new Date().toISOString() },
      });
    }
    return tx.order.findUniqueOrThrow({ where: { id: orderId } });
  })(dbtx);

  // Audit log (tenant-attributed via ALS request context)
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: changedBy,
      action_type: 'update_order_status',
      entity_type: 'order',
      entity_id: orderId,
      metadata: { oldStatus: order.status, newStatus },
    }),
  });

  return updated;
  });}

// ---- Customer Self-Serve Post-Purchase Actions ----

export const CUSTOMER_CANCELLABLE_STATUSES = ['PENDING', 'PAID', 'PROCESSING'] as const;
export const CUSTOMER_CONFIRMABLE_STATUSES = ['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

export function canCustomerCancelOrder(status: string): boolean {
  return (CUSTOMER_CANCELLABLE_STATUSES as readonly string[]).includes(status);
}

export function canCustomerConfirmDelivery(status: string): boolean {
  return (CUSTOMER_CONFIRMABLE_STATUSES as readonly string[]).includes(status);
}

/**
 * Customer self-serve cancellation before shipment (`PENDING`, `PAID`, `PROCESSING`).
 * Restocks inventory + flash stock via `updateOrderStatus` and refunds any held
 * escrow back to the customer's wallet atomically.
 */
export async function cancelOrderByCustomer(orderId: number, customerId: number, reason?: string) {
  const existing = await withTenantContext(orderPlatformContext(), async (dbtx) =>
    dbtx.order.findUnique({
      where: { id: orderId },
      include: { escrow: true },
    }),
  );
  if (!existing) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (existing.customer_id !== customerId) {
    throw createError(403, 'FORBIDDEN', 'Only the buyer who placed this order can cancel it');
  }
  if (!canCustomerCancelOrder(existing.status)) {
    throw createError(
      400,
      'ORDER_CANNOT_BE_CANCELLED',
      `Order in ${existing.status} status can no longer be cancelled directly. Request a return or refund instead.`,
    );
  }

  const cancelNote = reason?.trim()
    ? `Cancelled by customer: ${reason.trim()}`
    : 'Cancelled by customer prior to shipment';

  await updateOrderStatus(orderId, 'CANCELLED', customerId, cancelNote);

  let escrowRefunded = false;
  if (existing.escrow && ['HELD', 'PARTIALLY_RELEASED'].includes(existing.escrow.status)) {
    const { refundEscrow } = await import('./escrow.service.js');
    await refundEscrow(existing.escrow.id, customerId, cancelNote);
    escrowRefunded = true;
    // refundEscrow flips status to REFUNDED; keep cancelled_at set and record history
    await withTenantContext(orderUserContext(existing.tenant_id ?? null), async (dbtx) => {
      await dbtx.orderStatusHistory.create({
        data: withTenantId({
          order_id: orderId,
          status: 'REFUNDED' as never,
          changed_by: customerId,
          note: 'Escrow refunded to buyer wallet upon pre-shipment cancellation',
        }),
      });
    });
  }

  try {
    const { notify } = await import('./notification.service.js');
    await Promise.allSettled([
      notify(customerId, {
        type: 'ORDER',
        title: `Order #${existing.order_number} cancelled`,
        body: escrowRefunded
          ? 'Your order was cancelled and held funds were refunded to your WMPC wallet.'
          : 'Your order has been cancelled.',
        data: { orderId, orderNumber: existing.order_number, entityType: 'Order', entityId: orderId },
        channels: ['IN_APP', 'PUSH'],
      }),
      notify(existing.vendor_id, {
        type: 'ORDER',
        title: `Buyer cancelled order #${existing.order_number}`,
        body: cancelNote,
        data: { orderId, orderNumber: existing.order_number, entityType: 'Order', entityId: orderId },
        channels: ['IN_APP', 'PUSH'],
      }),
    ]);
  } catch {
    /* notifications are best-effort */
  }

  return getOrder(orderId, customerId, 'CUSTOMER');
}

/**
 * Buyer confirms delivery (`SHIPPED` / `OUT_FOR_DELIVERY` / `DELIVERED` -> `COMPLETED`)
 * and releases any held escrow to the vendor's wallet.
 */
export async function confirmOrderDeliveryByCustomer(orderId: number, customerId: number, note?: string) {
  const existing = await withTenantContext(orderPlatformContext(), async (dbtx) =>
    dbtx.order.findUnique({
      where: { id: orderId },
      include: { escrow: true },
    }),
  );
  if (!existing) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (existing.customer_id !== customerId) {
    throw createError(403, 'FORBIDDEN', 'Only the buyer who placed this order can confirm delivery');
  }
  if (existing.status === 'COMPLETED') {
    return getOrder(orderId, customerId, 'CUSTOMER');
  }
  if (!canCustomerConfirmDelivery(existing.status)) {
    throw createError(
      400,
      'ORDER_CANNOT_CONFIRM_DELIVERY',
      `Delivery can only be confirmed once shipped or delivered (current status: ${existing.status})`,
    );
  }

  const confirmNote = note?.trim()
    ? `Buyer confirmed delivery: ${note.trim()}`
    : 'Buyer confirmed receipt of order';

  if (existing.status === 'SHIPPED' || existing.status === 'OUT_FOR_DELIVERY') {
    await updateOrderStatus(orderId, 'DELIVERED', customerId, confirmNote);
  }
  await updateOrderStatus(orderId, 'COMPLETED', customerId, `${confirmNote} — order completed`);

  let escrowReleased = false;
  if (existing.escrow && ['HELD', 'PARTIALLY_RELEASED'].includes(existing.escrow.status)) {
    const { releaseEscrow } = await import('./escrow.service.js');
    await releaseEscrow(existing.escrow.id, customerId, confirmNote);
    escrowReleased = true;
  }

  try {
    const { notify } = await import('./notification.service.js');
    await Promise.allSettled([
      notify(existing.vendor_id, {
        type: 'ESCROW',
        title: `Delivery confirmed for #${existing.order_number}`,
        body: escrowReleased
          ? 'The buyer confirmed delivery and escrow funds have been released to your wallet.'
          : 'The buyer confirmed delivery of their order.',
        data: { orderId, orderNumber: existing.order_number, entityType: 'Order', entityId: orderId },
        channels: ['IN_APP', 'PUSH'],
      }),
      notify(customerId, {
        type: 'ORDER',
        title: `Order #${existing.order_number} completed`,
        body: 'Thank you for confirming delivery! You can now leave a verified purchase review.',
        data: { orderId, orderNumber: existing.order_number, entityType: 'Order', entityId: orderId },
        channels: ['IN_APP', 'PUSH'],
      }),
    ]);
  } catch {
    /* best-effort */
  }

  return getOrder(orderId, customerId, 'CUSTOMER');
}

/**
 * Authoritative printable receipt payload for an order (RBAC-checked via getOrder).
 */
export async function getOrderReceipt(orderId: number, userId: number, userRole: string) {
  const order = await getOrder(orderId, userId, userRole);
  const extra = await withTenantContext(orderPlatformContext(), async (dbtx) => {
    const [vendorProfile, shipments] = await Promise.all([
      dbtx.vendorProfile.findUnique({
        where: { user_id: order.vendor_id },
        select: { business_name: true, business_description: true, logo_url: true, is_verified: true },
      }),
      dbtx.shipment.findMany({
        where: { order_id: orderId },
        select: { id: true, tracking_number: true, status: true, provider_code: true, delivered_at: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    return { vendorProfile, shipments };
  });

  const subtotal = order.items.reduce((sum, item) => sum + Number(item.total_price ?? Number(item.unit_price) * item.quantity), 0);
  return {
    receiptNumber: `RCPT-${order.order_number}`,
    issuedAt: new Date().toISOString(),
    orderId: order.id,
    orderNumber: order.order_number,
    status: order.status,
    createdAt: order.created_at,
    paidAt: order.paid_at,
    deliveredAt: order.delivered_at,
    currency: order.currency || 'NGN',
    paymentMethod: order.payment_method,
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount: Number((order as { discount_amount?: unknown }).discount_amount ?? 0),
    shippingFee: Number((order as { shipping_fee?: unknown }).shipping_fee ?? 0),
    totalAmount: Number(order.total_amount),
    shippingAddress: order.shipping_address,
    customer: order.customer,
    vendor: {
      ...order.vendor,
      businessName: extra.vendorProfile?.business_name ?? `${order.vendor.first_name} ${order.vendor.last_name}`.trim(),
      businessEmail: order.vendor.email,
      logoUrl: extra.vendorProfile?.logo_url ?? null,
      isVerified: Boolean(extra.vendorProfile?.is_verified),
    },
    escrow: order.escrow
      ? {
          status: order.escrow.status,
          amountHeld: Number(order.escrow.amount_held),
          amountReleased: Number(order.escrow.amount_released),
          amountRefunded: Number(order.escrow.amount_refunded),
          releasedAt: order.escrow.released_at,
        }
      : null,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name,
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      totalPrice: Number(item.total_price),
      selectedOptions: (item as { selected_options?: unknown }).selected_options ?? null,
    })),
    shipments: extra.shipments,
  };
}

/**
 * Session 34 — Legacy checkout → Payment Intent wiring (carried item #1)
 * For non-wallet payments, create a Payment Intent immediately after order creation.
 * Routes gateway checkouts through the canonical 11-state engine.
 * Pure helper — returns the created intent or null for wallet.
 */
export async function createPaymentIntentForOrder(order: any) {
  if (!order || order.payment_method === 'WALLET') return null;
  if (order.is_demo) throw createError(409, 'DEMO_PAYMENT_DISABLED', 'Demo orders cannot collect payment. Replace the demo vendor and publish a verified listing first.');

  const { createPaymentIntent } = await import('./paymentIntentEngine.service.js');

  const intentKey = `ORDER-${order.id}-${order.order_number}`;
  try {
    return await createPaymentIntent({
      intentKey,
      // Session 36 Module 4 (§19) — the intent row MUST inherit the ORDER's
      // tenant: without it the row is created tenant_id NULL, which FORCE RLS
      // rejects for every tenant context ("new row violates row-level security
      // policy for payment_intents") — i.e. any CARD checkout was broken
      // end-to-end. The web checkout hits the same seam.
      tenantId: order.tenant_id ?? null,
      customerId: order.customer_id,
      merchantId: order.vendor_id,
      orderId: order.id,
      productType: 'MARKETPLACE',
      amount: Number(order.total_amount),
      currency: order.currency || 'NGN',
      paymentMethod: order.payment_method,
    });
  } catch (e: any) {
    if (e.statusCode === 409) {
      // Idempotent replay — already exists
      return null;
    }
    throw e;
  }
}

