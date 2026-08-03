import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 6 follow-up — Platform monetization (Step 67)
// Featured product placements + banner ads. Pure active-window helpers
// (unit-tested) + thin Prisma CRUD.
// ============================================================

export interface Windowed {
  start_at: Date;
  end_at: Date;
  is_active: boolean;
}

/** Is a placement/ad live right now? Pure (unit-tested). */
export function isWindowLive(item: Windowed, now: Date): boolean {
  return item.is_active && now >= item.start_at && now <= item.end_at;
}

// ---- Featured placements ----

export async function listFeatured(opts: { vendorId?: number; activeOnly?: boolean } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.vendorId) where.vendor_id = opts.vendorId;
  if (opts.activeOnly) {
    where.is_active = true;
    where.start_at = { lte: new Date() };
    where.end_at = { gte: new Date() };
  }
  return prisma.featuredPlacement.findMany({
    where,
    include: { product: { select: { id: true, name: true, price: true, vendor_id: true } } },
    orderBy: { end_at: 'asc' },
  });
}

export async function createFeaturedPlacement(
  vendorId: number,
  input: { productId: number; slot?: string; startAt?: Date; endAt: Date; paidAmount?: number }
) {
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only feature your own products');
  }
  const startAt = input.startAt ?? new Date();
  if (input.endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');
  const existing = await prisma.featuredPlacement.findUnique({ where: { product_id: input.productId } });
  if (existing) {
    return prisma.featuredPlacement.update({
      where: { product_id: input.productId },
      data: { slot: input.slot ?? 'HOMEPAGE', start_at: startAt, end_at: input.endAt, paid_amount: input.paidAmount ?? 0, is_active: true },
    });
  }
  return prisma.featuredPlacement.create({
    data: {
      product_id: input.productId,
      vendor_id: vendorId,
      slot: input.slot ?? 'HOMEPAGE',
      start_at: startAt,
      end_at: input.endAt,
      paid_amount: input.paidAmount ?? 0,
    },
  });
}

// ---- Banner ads ----

export async function listBanners(opts: { activeOnly?: boolean; placement?: string } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.placement) where.placement = opts.placement;
  if (opts.activeOnly) {
    where.is_active = true;
    where.start_at = { lte: new Date() };
    where.end_at = { gte: new Date() };
  }
  return prisma.bannerAd.findMany({ where, orderBy: { created_at: 'desc' } });
}

export async function createBanner(
  creatorId: number,
  input: { title: string; imageUrl: string; targetUrl: string; placement?: string; startAt?: Date; endAt: Date; vendorId?: number }
) {
  const startAt = input.startAt ?? new Date();
  if (input.endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');
  return prisma.bannerAd.create({
    data: {
      title: input.title,
      image_url: input.imageUrl,
      target_url: input.targetUrl,
      placement: input.placement ?? 'STOREFRONT_TOP',
      start_at: startAt,
      end_at: input.endAt,
      vendor_id: input.vendorId ?? null,
      created_by: creatorId,
    },
  });
}

export async function deleteBanner(id: number) {
  try {
    return await prisma.bannerAd.delete({ where: { id } });
  } catch {
    throw createError(404, 'BANNER_NOT_FOUND', 'Banner not found');
  }
}

// Re-export Prisma type for callers that build JSON inputs.
export type { Prisma };
