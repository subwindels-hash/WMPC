import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { applyDepartmentWhere, normalizeDepartment, productDepartmentFilter } from './department.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 33 (2026-08-12) — Coupons / Flash Sales / Promotions read posture.
// GET /flash-sales is PUBLIC (active deals across the mall). Vendor
// `mine=true` still filters by vendor_id inside the platform scope.
// Checkout claim/release helpers stay caller-scoped (InTx).
// ------------------------------------------------------------------
export function flashSalePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'flashSale.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 6 — Flash sales (Step 52)
// Scheduled price override on a product (1:1) with an active window and an
// optional per-sale claimed-stock cap.
// ============================================================

export interface FlashSaleWindow {
  starts_at: Date;
  ends_at: Date;
  is_active: boolean;
  stock_limit: number | null;
  claimed_count: number;
}

/** Is a flash sale currently live (active + within window + stock remaining)? Pure (unit-tested). */
export function isLive(sale: FlashSaleWindow, now: Date): boolean {
  if (!sale.is_active) return false;
  if (now < sale.starts_at) return false;
  if (now > sale.ends_at) return false;
  if (sale.stock_limit !== null && sale.claimed_count >= sale.stock_limit) return false;
  return true;
}

/** Effective price for a product given an optional live flash sale. Pure. */
export function effectivePrice(basePrice: number, sale: { sale_price: Prisma.Decimal } | null, live: boolean): number {
  if (!sale || !live) return basePrice;
  const salePrice = Number(sale.sale_price);
  return salePrice < basePrice ? salePrice : basePrice;
}

// ---- Deep Batch 2 (Session 6): checkout wiring ----
// `resolveFlashPrice` is the single pricing decision consumed by
// order.service's resolveOrderPricing; the claim/release helpers run inside
// the order transaction as raw conditional SQL (column-vs-column guards are
// beyond Prisma's updateMany, and S2 doctrine forbids read→compute→write).

export interface FlashSaleRowLike extends FlashSaleWindow {
  product_id: number;
  sale_price: Prisma.Decimal | number | string;
}

export interface FlashPriceDecision {
  /** Sale actually applies to this purchase right now. */
  applies: boolean;
  /** Active + within window, but the claimed-stock cap is reached (hard-fail at checkout). */
  exhausted: boolean;
  /** Unit price to charge (kobo-rounded). */
  unitPrice: number;
  /** True when the applying sale has a stock cap → caller must claim atomically. */
  requiresClaim: boolean;
}

/**
 * Decide the flash-sale effect on one product line. Pure (unit-tested).
 * - No sale / not started / expired / inactive → base price, no claim.
 * - Live sale whose price is below base → sale price (+claim when capped).
 * - Sale price >= base (self-defeating config) → base price, no claim.
 * - In-window active sale with exhausted cap → `exhausted` (checkout hard-fails
 *   with FLASH_STOCK_EXHAUSTED instead of silently charging the base price —
 *   the customer was shown the flash price).
 */
export function resolveFlashPrice(
  basePrice: number,
  sale: FlashSaleRowLike | null | undefined,
  now: Date
): FlashPriceDecision {
  const base = { unitPrice: basePrice, applies: false, exhausted: false, requiresClaim: false };
  if (!sale || !sale.is_active) return base;
  if (now < sale.starts_at || now > sale.ends_at) return base;
  const capped = sale.stock_limit !== null && sale.claimed_count >= sale.stock_limit;
  if (capped) return { ...base, exhausted: true };
  const salePrice = Number(sale.sale_price);
  if (!(salePrice > 0) || salePrice >= basePrice) return base;
  const unitPrice = Math.round(salePrice * 100) / 100;
  return { unitPrice, applies: true, exhausted: false, requiresClaim: sale.stock_limit !== null };
}

/** Stock still claimable for `quantity` units under this sale right now? Pure. */
export function flashStockAvailable(sale: FlashSaleRowLike, quantity: number, now: Date): boolean {
  if (!sale.is_active || now < sale.starts_at || now > sale.ends_at) return false;
  if (sale.stock_limit === null) return true;
  return sale.claimed_count + quantity <= sale.stock_limit;
}

/**
 * Atomically claim `quantity` units of a flash sale's stock cap.
 * Runs inside the caller's transaction. Returns true when the claim landed;
 * false when the window/stock guard rejected it (caller decides: 409).
 */
export async function claimFlashStock(
  tx: { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<number> },
  productId: number,
  quantity: number
): Promise<boolean> {
  const n = await tx.$executeRaw`
    UPDATE "flash_sales"
    SET "claimed_count" = "claimed_count" + ${quantity}, "updated_at" = NOW()
    WHERE "product_id" = ${productId}
      AND "is_active" = true
      AND "starts_at" <= NOW()
      AND "ends_at" >= NOW()
      AND "stock_limit" IS NOT NULL
      AND "claimed_count" + ${quantity} <= "stock_limit"`;
  return n === 1;
}

/**
 * Release a previously landed claim (order cancelled). GREATEST-guarded so a
 * duplicated release path can never drive the counter negative.
 */
export async function releaseFlashStock(
  tx: { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<number> },
  productId: number,
  quantity: number
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "flash_sales"
    SET "claimed_count" = GREATEST("claimed_count" - ${quantity}, 0)
    WHERE "product_id" = ${productId} AND "stock_limit" IS NOT NULL`;
}

/** Which flash sales from a set are live right now (for display enrichment). */
export function liveFlashBadge(
  sale: FlashSaleRowLike | null | undefined,
  now: Date
): { price: number; ends_at: Date; stock_remaining: number | null } | null {
  if (!sale || !isLive(sale, now)) return null;
  const price = Number(sale.sale_price);
  if (!(price > 0)) return null;
  return {
    price: Math.round(price * 100) / 100,
    ends_at: sale.ends_at,
    stock_remaining: sale.stock_limit === null ? null : Math.max(0, sale.stock_limit - sale.claimed_count),
  };
}

// ---- CRUD ----

export async function listFlashSales(opts: { vendorId?: number; activeOnly?: boolean; department?: string } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.vendorId) {
    where.product = { vendor_id: opts.vendorId };
  }
  if (opts.activeOnly) {
    where.is_active = true;
    where.ends_at = { gt: new Date() };
  }
  // Module 33 — public deals page spans the mall.
  return withTenantContext(flashSalePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    // Department scoping (2026-10-31): the public deals feed defaults to the
    // general marketplace department — food promotions and service offers are
    // excluded at the query level and surface on their department pages.
    // Vendor-scoped reads (mine=true) stay unrestricted.
    const department = opts.vendorId ? 'all' : normalizeDepartment(opts.department, 'marketplace');
    const departmentFilter = await productDepartmentFilter(prisma as never, department as never);
    const productWhere = applyDepartmentWhere(
      (where.product as Record<string, unknown> | undefined) ?? {},
      departmentFilter,
    );
    return prisma.flashSale.findMany({
      where: { ...where, product: productWhere },
      include: { product: { select: { id: true, name: true, vendor_id: true, price: true } } },
      orderBy: { ends_at: 'asc' },
    });
  });
}

export async function createFlashSale(
  vendorId: number,
  input: { productId: number; salePrice: number; startsAt?: Date; endsAt: Date; stockLimit?: number }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('flashSale.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only flash-sale your own products');
  }
  if (Number(product.price) <= input.salePrice) {
    throw createError(400, 'INVALID_PRICE', 'Sale price must be below the regular price');
  }
  const startsAt = input.startsAt ?? new Date();
  if (input.endsAt <= startsAt) {
    throw createError(400, 'INVALID_WINDOW', 'endsAt must be after startsAt');
  }

  const existing = await prisma.flashSale.findUnique({ where: { product_id: input.productId } });
  if (existing) {
    return prisma.flashSale.update({
      where: { product_id: input.productId },
      data: {
        sale_price: input.salePrice,
        original_price: Number(product.price),
        starts_at: startsAt,
        ends_at: input.endsAt,
        stock_limit: input.stockLimit,
        claimed_count: 0,
        is_active: true,
      },
    });
  }

  return prisma.flashSale.create({
    data: withTenantId({
      product_id: input.productId,
      sale_price: input.salePrice,
      original_price: Number(product.price),
      starts_at: startsAt,
      ends_at: input.endsAt,
      stock_limit: input.stockLimit,
    }),
  });
  });}

export async function stopFlashSale(vendorId: number, productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('flashSale.service'), async (dbtx) => {
  const prisma = dbtx;

  const sale = await prisma.flashSale.findUnique({ where: { product_id: productId }, include: { product: true } });
  if (!sale) throw createError(404, 'FLASH_SALE_NOT_FOUND', 'Flash sale not found');
  if (sale.product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.flashSale.update({ where: { product_id: productId }, data: { is_active: false } });
  });}
