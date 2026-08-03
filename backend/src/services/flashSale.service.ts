import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

// ---- CRUD ----

export async function listFlashSales(opts: { vendorId?: number; activeOnly?: boolean } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.vendorId) {
    where.product = { vendor_id: opts.vendorId };
  }
  if (opts.activeOnly) {
    where.is_active = true;
    where.ends_at = { gt: new Date() };
  }
  return prisma.flashSale.findMany({
    where,
    include: { product: { select: { id: true, name: true, vendor_id: true, price: true } } },
    orderBy: { ends_at: 'asc' },
  });
}

export async function createFlashSale(
  vendorId: number,
  input: { productId: number; salePrice: number; startsAt?: Date; endsAt: Date; stockLimit?: number }
) {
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
    data: {
      product_id: input.productId,
      sale_price: input.salePrice,
      original_price: Number(product.price),
      starts_at: startsAt,
      ends_at: input.endsAt,
      stock_limit: input.stockLimit,
    },
  });
}

export async function stopFlashSale(vendorId: number, productId: number) {
  const sale = await prisma.flashSale.findUnique({ where: { product_id: productId }, include: { product: true } });
  if (!sale) throw createError(404, 'FLASH_SALE_NOT_FOUND', 'Flash sale not found');
  if (sale.product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.flashSale.update({ where: { product_id: productId }, data: { is_active: false } });
}
