import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

// ---- Step 13 — Wishlist ----

export async function addToWishlist(userId: number, productId: number) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const existing = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  if (existing) throw createError(409, 'ALREADY_IN_WISHLIST', 'Product is already in your wishlist');

  return prisma.wishlistItem.create({
    data: { user_id: userId, product_id: productId },
    include: { product: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } } },
  });
}

export async function removeFromWishlist(userId: number, productId: number) {
  const existing = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  if (!existing) throw createError(404, 'NOT_IN_WISHLIST', 'Product is not in your wishlist');
  await prisma.wishlistItem.delete({ where: { id: existing.id } });
  return { removed: true };
}

export async function getMyWishlist(userId: number, query: { page?: number; limit?: number }) {
  const { page, limit, skip } = getPagination(query);
  const where = { user_id: userId };
  const [items, total] = await Promise.all([
    prisma.wishlistItem.findMany({
      where,
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true } },
            vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
    }),
    prisma.wishlistItem.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function isInWishlist(userId: number, productId: number) {
  const item = await prisma.wishlistItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });
  return Boolean(item);
}
